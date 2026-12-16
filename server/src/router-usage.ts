import type { Source, TokenEvent } from "@tokenmaxxing/core/types.ts";
import { chunkArray } from "hanzio";
import { UserError } from "rivetkit";
import type { Sql } from "./actors/shared.ts";

const ROUTERS = "'omniroute', '9router'";
const CHECK_CHUNK = 100;

export const isRouterSource = (source: Source) => source === "omniroute" || source === "9router";

/** An indexed existence check at actor startup. Ordinary ingests skip router reconciliation. */
export async function hasRouterUsage(sql: Sql): Promise<boolean> {
  return (await sql.execute(`SELECT 1 FROM events WHERE source IN (${ROUTERS}) LIMIT 1`)).length > 0;
}

const counters = (e: TokenEvent) => [
  e.inputTokens,
  e.outputTokens,
  e.cacheCreationTokens,
  e.cacheReadTokens,
  e.reasoningTokens,
];

function conflict(): never {
  throw new UserError(
    "Router usage conflict: an existing router event ID has different token counts. This batch was not imported.",
    { code: "router_usage_conflict" },
  );
}

/** Compare all counters for the same key, including copies suppressed from the totals. */
export async function requireUnchangedRouterUsage(sql: Sql, events: TokenEvent[]): Promise<void> {
  const seen = new Map<string, string>();
  for (const e of events) {
    const key = JSON.stringify([e.source, e.messageId, e.requestId ?? "", e.messageType]);
    const value = JSON.stringify(counters(e));
    const previous = seen.get(key);
    if (previous !== undefined && previous !== value) conflict();
    seen.set(key, value);
  }
  for (const batch of chunkArray(events, CHECK_CHUNK)) {
    const changed = await sql.execute(
      `WITH incoming (source, message_id, request_id, message_type, input, output, creation, read, reasoning)
       AS (VALUES ${batch.map(() => "(?,?,?,?,?,?,?,?,?)").join(",")})
       SELECT 1 FROM incoming i CROSS JOIN events e
       WHERE e.source = i.source AND e.message_id = i.message_id AND COALESCE(e.request_id, '') = i.request_id
         AND e.message_type = i.message_type
         AND (e.input_tokens, e.output_tokens, e.cache_creation_tokens, e.cache_read_tokens, e.reasoning_tokens)
             IS NOT (i.input, i.output, i.creation, i.read, i.reasoning)
       LIMIT 1`,
      ...batch.flatMap((e) => [e.source, e.messageId, e.requestId ?? "", e.messageType, ...counters(e)]),
    );
    if (changed.length) conflict();
  }
}

interface RouterVisibilityChange {
  id: number;
  timestamp: number;
  router_suppressed: number;
}

/**
 * At each exact usage tuple, pair the nth row of each router with the nth native row, then with
 * each other by ordinal. Native rows always count. For an ordinal with only router rows, keep the
 * first one seen. Hidden rows keep their identity and can count again if a native estimate is revised.
 */
export async function reconcileRouterUsage(
  sql: Sql,
  timestamps: number[],
): Promise<RouterVisibilityChange[]> {
  const changes: RouterVisibilityChange[] = [];
  for (const chunk of chunkArray([...new Set(timestamps)], CHECK_CHUNK)) {
    // Read only indexed assistant timestamps touched by ingest. The old Cursor tags below are
    // removed by cleanExcludedEvents; new ones are already normalized before they reach this query.
    const rows = (await sql.execute(
      `WITH observations AS (
         SELECT id, source, timestamp, model, output_tokens,
                input_tokens + cache_creation_tokens + cache_read_tokens AS prompt,
                source IN (${ROUTERS}) AS router
         FROM events
         WHERE message_type = 'assistant' AND timestamp IN (${chunk.map(() => "?").join(",")})
           AND model NOT IN ('', 'unknown', '<synthetic>')
           AND input_tokens + cache_creation_tokens + cache_read_tokens + output_tokens > 0
           AND NOT (source = 'cursor_local' AND (model = 'grok-bot' OR model GLOB 'grok-bot-*'))
       ), ranked AS (
         SELECT *,
                SUM(1 - router) OVER (PARTITION BY timestamp, model, prompt, output_tokens) AS native_count,
                ROW_NUMBER() OVER (PARTITION BY timestamp, model, prompt, output_tokens, source ORDER BY id) AS ordinal
         FROM observations
       ), visibility AS (
         SELECT id, ordinal <= native_count OR
                ROW_NUMBER() OVER (PARTITION BY timestamp, model, prompt, output_tokens, ordinal ORDER BY id) > 1
                AS suppressed
         FROM ranked WHERE router
       )
       UPDATE events SET router_suppressed = visibility.suppressed FROM visibility
       WHERE events.id = visibility.id AND events.router_suppressed != visibility.suppressed
       RETURNING id, timestamp, router_suppressed`,
      ...chunk,
    )) as RouterVisibilityChange[];
    changes.push(...rows);
  }
  return changes;
}
