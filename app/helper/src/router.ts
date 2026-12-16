import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import {
  type IngestResponse,
  MAX_EVENTS_PER_REQUEST,
  type TokenEvent,
  tokenEvent,
} from "@tokenmaxxing/core/types.ts";

// Keep memory bounded during preflight. Split larger histories with --from and --until.
const MAX_IMPORT = 250_000;
const BATCH_DELAY_MS = 1_100;

export type Router = "omniroute" | "9router";
type Send = (events: TokenEvent[]) => Promise<IngestResponse & { skipped: number }>;
interface Window {
  from?: string;
  until?: string;
}

export interface RouterTotals {
  source: Router;
  from: string;
  until: string | null;
  requests: number;
  tokens: number;
  nonSuccessRequests: number;
  nonSuccessTokens: number;
  nonSuccessUnknownTokens: number;
  excludedUnknownTimestamps: number;
  zeroTokenRequests: number;
  potentialDuplicates: number;
}

export interface RouterProgress {
  batches: number;
  acknowledgedBatches: number;
  inserted: number;
  duplicates: number;
  routerOverlaps: number;
}

interface Report {
  ready: (totals: RouterTotals, batches: number) => void;
  acknowledged: (progress: RouterProgress) => void;
}

// Only project usage fields. These databases also hold credentials and request logs.
const query = {
  omniroute: `SELECT id, timestamp, model, success = 1 AS successful,
    tokens_input AS prompt, tokens_output AS completion,
    tokens_cache_read AS cached, tokens_cache_creation AS created, tokens_reasoning AS reasoning
    FROM usage_history ORDER BY id`,
  "9router": `SELECT id, timestamp, model, status IN ('ok', 'success') AS successful,
    promptTokens AS prompt, completionTokens AS completion, tokens
    FROM usageHistory ORDER BY id`,
};

function parseInstant(value: unknown): number | null {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) {
    const ms = Date.parse(value);
    if (ms >= 0 && new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19)) return ms;
  }
  return null;
}

function instant(value: unknown): number {
  const ms = parseInstant(value);
  if (ms !== null) return ms;
  throw new Error("Expected a UTC timestamp like 2025-01-01T00:00:00Z.");
}

function tokenCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000
    ? value
    : null;
}

function count(value: unknown): number {
  const n = tokenCount(value);
  if (n === null) throw new Error("Invalid router token count.");
  return n;
}

function event(
  source: Router,
  r: Record<string, unknown>,
  id: number,
  rawModel: string,
  timestamp: number,
  prompt: number,
  output: number,
): TokenEvent {
  // Router aliases can include a reasoning suffix in parentheses or a tilde between names.
  const label = rawModel.replace(/[~()[\]]+/g, "-").replace(/-+$/, "");
  const model = /^[\w.:/@<>+-]{1,128}$/.test(label) ? label : "unknown";
  let { cached, created, reasoning: detail } = r;
  if (source === "9router") {
    let usage: unknown;
    try {
      usage = typeof r.tokens === "string" ? JSON.parse(r.tokens) : null;
    } catch {
      throw new Error("Invalid 9Router token data.");
    }
    if (!usage || typeof usage !== "object" || Array.isArray(usage))
      throw new Error("Invalid 9Router token data.");
    const t = usage as Record<string, unknown>;
    cached = t.cached_tokens;
    created = t.cache_creation_input_tokens;
    detail = t.reasoning_tokens;
  }
  const read = count(cached ?? 0);
  const write = count(created ?? 0);
  const reasoning = count(detail ?? 0);
  if (read + write > prompt) throw new Error("Router cache counts exceed prompt tokens.");

  // Row IDs survive a snapshot/restore, unlike filenames. Neither schema records a chat session.
  const key = createHash("sha256")
    .update(JSON.stringify([source, id, timestamp, rawModel]))
    .digest("hex");
  return tokenEvent({
    source,
    timestamp,
    model,
    sessionId: source,
    messageId: key,
    messageType: "assistant",
    inputTokens: prompt - read - write,
    outputTokens: output,
    cacheReadTokens: read,
    cacheCreationTokens: write,
    // Some gateways report reasoning above the completion total. Never add it to output.
    reasoningTokens: detail == null || reasoning > output ? null : reasoning,
  });
}

/** Explicit, one-shot import. No discovery or background sync: clients can log the same requests. */
export async function importRouter(
  source: Router,
  path: string,
  window: Window,
  send?: Send,
  report?: Report,
) {
  const start = window.from === undefined ? 0 : instant(window.from);
  const end = window.until === undefined ? Infinity : instant(window.until);
  if (start >= end) throw new Error("The start must precede the end.");
  const db = new Database(path, { readonly: true });
  const events: TokenEvent[] = [];
  const now = Date.now();
  const totals: RouterTotals = {
    source,
    from: new Date(start).toISOString(),
    until: Number.isFinite(end) ? new Date(end).toISOString() : null,
    requests: 0,
    tokens: 0,
    nonSuccessRequests: 0,
    nonSuccessTokens: 0,
    nonSuccessUnknownTokens: 0,
    excludedUnknownTimestamps: 0,
    zeroTokenRequests: 0,
    potentialDuplicates: 0,
  };
  const candidates = new Map<string, number>();
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON");
    for (const r of db.query<Record<string, unknown>, []>(query[source]).iterate()) {
      const time = parseInstant(r.timestamp);
      const successful = r.successful === 1;
      const prompt = tokenCount(r.prompt);
      const output = tokenCount(r.completion);
      const empty = prompt === 0 && output === 0;
      if (time === null) {
        if (successful && !empty) instant(r.timestamp);
        totals.excludedUnknownTimestamps++;
        continue;
      }
      if (time < start || time >= end) continue;
      if (!successful) {
        totals.nonSuccessRequests++;
        if (prompt === null || output === null) totals.nonSuccessUnknownTokens++;
        else totals.nonSuccessTokens += prompt + output;
        if (!Number.isSafeInteger(totals.nonSuccessTokens)) throw new Error("Use a smaller time window.");
        continue;
      }
      if (empty) {
        totals.zeroTokenRequests++;
        continue;
      }
      if (time > now) throw new Error("Router event in the future. Check the router clock.");
      if (prompt === null || output === null) throw new Error("Invalid router token count.");
      const { id, model } = r;
      if (
        typeof id !== "number" ||
        !Number.isSafeInteger(id) ||
        typeof model !== "string" ||
        !model ||
        model.length > 256
      )
        throw new Error("Invalid router row identity or model.");
      const e = event(source, r, id, model, time, prompt, output);
      totals.tokens += prompt + output;
      totals.requests++;
      if (totals.requests > MAX_IMPORT) throw new Error("Split the selection with --from and --until.");
      const fingerprint = JSON.stringify([time, model, prompt, output]);
      const previous = candidates.get(fingerprint);
      if (previous !== undefined && previous !== id) totals.potentialDuplicates++;
      candidates.set(fingerprint, id);
      if (send) events.push(e);
    }
  } finally {
    db.close();
  }

  // Validate the entire selection and close SQLite before making any network request.
  const progress: RouterProgress = {
    batches: Math.ceil(events.length / MAX_EVENTS_PER_REQUEST),
    acknowledgedBatches: 0,
    inserted: 0,
    duplicates: 0,
    routerOverlaps: 0,
  };
  report?.ready(totals, progress.batches);
  if (send) {
    for (let i = 0; i < events.length; i += MAX_EVENTS_PER_REQUEST) {
      const batch = events.slice(i, i + MAX_EVENTS_PER_REQUEST);
      if (i) await Bun.sleep(BATCH_DELAY_MS);
      const ack = await send(batch);
      const overlaps = ack?.routerOverlaps === undefined ? 0 : ack.routerOverlaps;
      if (
        ack?.skipped !== 0 ||
        !Number.isSafeInteger(ack.inserted) ||
        ack.inserted < 0 ||
        !Number.isSafeInteger(ack.duplicates) ||
        ack.duplicates < 0 ||
        ack.inserted + ack.duplicates !== batch.length ||
        !Number.isSafeInteger(overlaps) ||
        overlaps < 0 ||
        overlaps > ack.duplicates
      )
        throw new Error(
          "The server did not acknowledge every router event. Check server support before retrying.",
        );
      progress.inserted += ack.inserted;
      progress.duplicates += ack.duplicates - overlaps;
      progress.routerOverlaps += overlaps;
      progress.acknowledgedBatches++;
      report?.acknowledged({ ...progress });
    }
  }
  return { ...totals, ...progress };
}
