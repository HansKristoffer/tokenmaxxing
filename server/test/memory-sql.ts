import { Database, type SQLQueryBindings } from "bun:sqlite";
import type { TxSql } from "../src/actors/shared.ts";
import { migrate } from "../src/town/schema.ts";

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
