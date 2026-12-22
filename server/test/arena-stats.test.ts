import { expect, test } from "bun:test";
import { STATS_TABLE, Tally } from "../src/actors/arena-stats.ts";
import { memorySql } from "./memory-sql.ts";

const table = async () => {
  const { sql } = memorySql();
  await sql.execute(STATS_TABLE);
  return sql;
};

test("today is counted apart from all the days before it, and best first", async () => {
  const sql = await table();
  const t = new Tally();
  t.add("2026-12-20", 1, { kills: 50, deaths: 10, heads: 20, wins: 2 });
  t.add("2026-12-21", 1, { kills: 1 });
  t.add("2026-12-21", 2, { kills: 3, deaths: 1 });
  t.add("2026-12-21", 2, { kills: 2, heads: 2, royales: 1 });
  // Yesterday's best, not seen today.
  t.add("2026-12-20", 3, { kills: 99 });
  const board = await t.standings(sql, "2026-12-21", [4]);
  expect(board.map((r) => r.id)).toEqual([2, 1, 4]);
  expect(board[0]).toEqual({
    id: 2,
    today: { kills: 5, deaths: 1, heads: 2, wins: 0, royales: 1 },
    ever: { kills: 5, deaths: 1, heads: 2, wins: 0, royales: 1 },
  });
  expect(board[1]!.today.kills).toBe(1);
  expect(board[1]!.ever).toEqual({ kills: 51, deaths: 10, heads: 20, wins: 2, royales: 0 });
  // Written once, however often it is asked.
  expect((await t.standings(sql, "2026-12-21", []))[0]!.ever.kills).toBe(5);
});

test("what can't be written is not lost, and a deleted account is", async () => {
  const sql = await table();
  const t = new Tally();
  t.add("2026-12-21", 7, { kills: 2 });
  const broken = { execute: sql.execute, transaction: () => Promise.reject(new Error("disk full")) };
  await expect(t.flush(broken)).rejects.toThrow("disk full");
  t.add("2026-12-21", 7, { kills: 1 });
  await t.flush(sql);
  expect((await t.standings(sql, "2026-12-21", []))[0]!.today.kills).toBe(3);
  t.add("2026-12-21", 7, { kills: 1 });
  await t.forget(sql, 7);
  expect(await t.standings(sql, "2026-12-21", [])).toEqual([]);
});
