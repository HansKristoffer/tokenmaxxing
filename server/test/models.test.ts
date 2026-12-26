import { expect, test } from "bun:test";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import { modelBoard } from "../src/town/models.ts";
import { addUsage, addUser, townDb } from "./memory-sql.ts";

test("lists the biggest and the lightest spenders, never the same person twice", async () => {
  const { sql } = await townDb();
  const now = Date.parse("2026-12-10T12:00:00Z");
  // Seven people, 1M tokens apart: the five biggest, then the two lightest.
  for (let id = 1; id <= 7; id++) {
    await addUser(sql, id);
    await addUsage(sql, id, dayKey(now), id * 1_000_000, "claude-opus-5");
  }
  const { spenders } = await modelBoard(sql, "today", now);
  expect(spenders.most.map((s) => s.userId)).toEqual([7, 6, 5, 4, 3]);
  expect(spenders.least.map((s) => s.userId)).toEqual([1, 2]);
  expect(spenders.most[0]!.costUsd).toBeGreaterThan(spenders.least[0]!.costUsd);
});
