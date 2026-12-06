import { beforeEach, describe, expect, test } from "bun:test";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import { houseTier } from "@tokenmaxxing/core/world.ts";
import type { TxSql } from "../src/actors/shared.ts";
import { companyInfos } from "../src/town/companies.ts";
import { addUsage, addUser, townDb } from "./memory-sql.ts";

let sql: TxSql;

beforeEach(async () => {
  sql = (await townDb()).sql;
  await sql.execute(
    "INSERT INTO companies (id, name, owner_id, plot, created_at) VALUES (1, 'Acme', 1, 1, 0)",
  );
});

/** A user in company 1 who made `tokens` today. */
async function member(id: number, tokens: number) {
  await addUser(sql, id, { companyId: 1, joinedAt: 0 });
  await addUsage(sql, id, dayKey(Date.now()), tokens);
}

describe("a company's house", () => {
  test("is built from its five heaviest users, not dragged down by the rest", async () => {
    for (const [id, tokens] of [1e9, 1e9, 1e9, 1e9, 1e9].entries()) await member(id + 1, tokens);
    const [five] = await companyInfos(sql, [1]);
    expect(five?.topTokens30d).toBe(5e9);
    expect(houseTier(five?.topTokens30d ?? 0, five?.members ?? 0)).toBe(2);

    for (let id = 6; id <= 25; id++) await member(id, 1);
    const [crowd] = await companyInfos(sql, [1]);
    expect(crowd?.members).toBe(25);
    expect(crowd?.topTokens30d).toBe(5e9); // twenty light users change nothing
    expect(crowd?.tokens30d).toBeGreaterThan(5e9); // the plain total still counts them
  });

  test("a sixth heavy user doesn't count, and a smaller company averages over the people it has", async () => {
    await member(1, 1e9);
    const [solo] = await companyInfos(sql, [1]);
    expect(houseTier(solo?.topTokens30d ?? 0, solo?.members ?? 0)).toBe(2); // their own 1B: a cottage
    await member(2, 1e9);
    await member(3, 13e9);
    const [three] = await companyInfos(sql, [1]);
    expect(houseTier(three?.topTokens30d ?? 0, three?.members ?? 0)).toBe(3); // 15B over three: 5B each, a house
    for (let id = 4; id <= 6; id++) await member(id, 1e9);
    const [six] = await companyInfos(sql, [1]);
    expect(six?.topTokens30d).toBe(17e9); // the top five: 13B and four of the 1B
    expect(six?.tokens30d).toBe(18e9);
  });
});
