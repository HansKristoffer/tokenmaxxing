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

type Router = "omniroute" | "9router";
type Send = (events: TokenEvent[]) => Promise<IngestResponse & { skipped: number }>;
interface Window {
  from?: string;
  until?: string;
}

// Only project usage fields. These databases also hold credentials and request logs.
const query = {
  omniroute: `SELECT id, timestamp, model, tokens_input AS prompt, tokens_output AS completion,
    tokens_cache_read AS cached, tokens_cache_creation AS created, tokens_reasoning AS reasoning
    FROM usage_history WHERE success = 1 ORDER BY id`,
  "9router": `SELECT id, timestamp, model, promptTokens AS prompt, completionTokens AS completion,
    tokens
    FROM usageHistory WHERE status IN ('ok', 'success') ORDER BY id`,
};

function instant(value: unknown): number {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) {
    const ms = Date.parse(value);
    if (ms >= 0 && new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19)) return ms;
  }
  throw new Error("Expected a UTC timestamp like 2025-01-01T00:00:00Z.");
}

function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000)
    throw new Error("Invalid router token count.");
  return value;
}

function event(source: Router, r: Record<string, unknown>, timestamp: number): TokenEvent | null {
  if (!Number.isSafeInteger(r.id) || typeof r.model !== "string" || !r.model || r.model.length > 256)
    throw new Error("Invalid router row identity or model.");
  // Router aliases can include a reasoning suffix in parentheses or a tilde between names.
  const label = r.model.replace(/[~()[\]]+/g, "-").replace(/-+$/, "");
  const model = /^[\w.:/@<>+-]{1,128}$/.test(label) ? label : "unknown";
  const prompt = count(r.prompt);
  const output = count(r.completion);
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
  if (!prompt && !output) return null;

  // Row IDs survive a snapshot/restore, unlike filenames. Neither schema records a chat session.
  const key = createHash("sha256")
    .update(JSON.stringify([source, r.id, timestamp, r.model]))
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
export async function importRouter(source: Router, path: string, window: Window, send?: Send) {
  const start = window.from === undefined ? 0 : instant(window.from);
  const end = window.until === undefined ? Infinity : instant(window.until);
  if (start >= end) throw new Error("The start must precede the end.");
  const db = new Database(path, { readonly: true });
  const events: TokenEvent[] = [];
  const now = Date.now();
  let requests = 0;
  let tokens = 0;
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON");
    for (const r of db.query<Record<string, unknown>, []>(query[source]).iterate()) {
      const time = instant(r.timestamp);
      if (time < start || time >= end) continue;
      if (time > now) throw new Error("Router event in the future. Check the router clock.");
      const e = event(source, r, time);
      if (!e) continue;
      tokens += e.inputTokens + e.outputTokens + e.cacheReadTokens + e.cacheCreationTokens;
      requests++;
      if (!Number.isSafeInteger(tokens)) throw new Error("Use a smaller time window.");
      if (send) {
        if (requests > MAX_IMPORT) throw new Error("Split the import with --from and --until.");
        events.push(e);
      }
    }
  } finally {
    db.close();
  }

  // Validate the entire selection and close SQLite before making any network request.
  let inserted = 0;
  if (send) {
    for (let i = 0; i < events.length; i += MAX_EVENTS_PER_REQUEST) {
      const batch = events.slice(i, i + MAX_EVENTS_PER_REQUEST);
      if (i) await Bun.sleep(BATCH_DELAY_MS);
      const ack = await send(batch);
      if (
        ack.skipped !== 0 ||
        !Number.isSafeInteger(ack.inserted) ||
        ack.inserted < 0 ||
        !Number.isSafeInteger(ack.duplicates) ||
        ack.duplicates < 0 ||
        ack.inserted + ack.duplicates !== batch.length
      )
        throw new Error(
          "The server did not acknowledge every router event. Check server support before retrying.",
        );
      inserted += ack.inserted;
    }
  }
  return { source, requests, tokens, inserted };
}
