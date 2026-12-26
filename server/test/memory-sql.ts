import { Database, type SQLQueryBindings } from "bun:sqlite";
import type { TxSql } from "../src/actors/shared.ts";
import type { Trade } from "../src/town/coins.ts";
import { migrate } from "../src/town/schema.ts";
import { drainUsageReports } from "../src/usage-reports.ts";

/** An in-memory SQLite behind the same `Sql` the actors use, for testing SQL without a server. */
export function memorySql(): { db: Database; sql: TxSql } {
  const db = new Database(":memory:");
  const sql: TxSql = {
    execute: async (q: string, ...args: unknown[]) => db.query(q).all(...(args as SQLQueryBindings[])),
    transaction: async (fn) => {
      db.run("BEGIN");
      try {
        const out = await fn(sql);
        db.run("COMMIT");
        return out;
      } catch (err) {
        db.run("ROLLBACK");
        throw err;
      }
    },
  };
  return { db, sql };
}

/** `memorySql` with the town's tables. */
export async function townDb(): Promise<{ db: Database; sql: TxSql }> {
  const town = memorySql();
  await migrate(town.sql);
  return town;
}

/** A player: `u<id>` unless named, no look, signed up at 0 and in no company unless told otherwise. */
export const addUser = (
  sql: TxSql,
  id: number,
  {
    name = `u${id}`,
    look = "{}",
    createdAt = 0,
    companyId = null,
    joinedAt = null,
  }: {
    name?: string;
    look?: string;
    createdAt?: number;
    companyId?: number | null;
    joinedAt?: number | null;
  } = {},
) =>
  sql.execute(
    "INSERT INTO users (id, name, look, created_at, company_id, joined_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    name,
    look,
    createdAt,
    companyId,
    joinedAt,
  );

/** `tokens` input tokens of `model` that `userId` used on `day`. */
export const addUsage = (sql: TxSql, userId: number, day: string, tokens: number, model = "m") =>
  sql.execute(
    "INSERT INTO usage_daily (user_id, day, model, input, output, cache_creation, cache_read, turns) VALUES (?, ?, ?, ?, 0, 0, 0, 1)",
    userId,
    day,
    model,
    tokens,
  );

/** Puts `t` in the trades table, as an offer waiting to be settled, and returns it. */
export async function addTrade(sql: TxSql, t: Trade): Promise<Trade> {
  await sql.execute(
    "INSERT OR REPLACE INTO trades (from_id, to_id, give, want, at) VALUES (?, ?, ?, ?, ?)",
    t.fromId,
    t.toId,
    JSON.stringify(t.give),
    JSON.stringify(t.want),
    t.at,
  );
  return t;
}

/** An answer of one token in a player's own database (`migrateEvents`), from Claude Code unless told otherwise. */
export const addEvent = (
  db: Database,
  {
    id = null,
    source = "claude_code",
    message,
    at = 1,
    day,
    model = "a",
    input = 1,
  }: {
    id?: number | null;
    source?: string;
    message: string;
    at?: number;
    day: string;
    model?: string;
    input?: number;
  },
) =>
  db.run(
    `INSERT INTO events (id, source, session_id, message_id, timestamp, day, model, message_type,
       input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens)
     VALUES (?, ?, 's', ?, ?, ?, ?, 'assistant', ?, 0, 0, 0)`,
    [id, source, message, at, day, model, input],
  );

/** Every pending day reported, in one go (`drainUsageReports` without a lock or an abort). */
export const flushUsageReports = (sql: TxSql, report: (days: string[]) => Promise<void>) =>
  drainUsageReports(sql, (fn) => fn(), new AbortController().signal, report);
