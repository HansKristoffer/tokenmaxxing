import { beforeEach, expect, test } from "bun:test";
import { BUY_IN } from "@tokenmaxxing/core/poker.ts";
import type { TxSql } from "../src/actors/shared.ts";
import { deleteUser } from "../src/town/admin.ts";
import { hold, setBalance, tossCoin, treatPet } from "../src/town/coins.ts";
import { pokerSettle, pokerSit } from "../src/town/poker.ts";
import { addUser, townDb } from "./memory-sql.ts";

const NOW = Date.UTC(2026, 9, 24, 10);
let sql: TxSql;

beforeEach(async () => {
  sql = (await townDb()).sql;
  for (const id of [1, 2]) {
    await addUser(sql, id);
    await setBalance(sql, id, 5000, NOW);
  }
});

const isGone = async (id: number) => (await sql.execute("SELECT 1 FROM users WHERE id = ?", id)).length === 0;

test("coins spent for good don't keep an account: a fountain toss, a pet's treat", async () => {
  await tossCoin(sql, 1, NOW);
  await treatPet(sql, 1, NOW);
  await deleteUser(sql, 1, NOW);
  expect(await isGone(1)).toBe(true);
});

test("a stake still held refuses it", async () => {
  await hold(sql, "table:1", "stake", [{ userId: 1, amount: 10 }], {}, NOW);
  await expect(deleteUser(sql, 1, NOW)).rejects.toMatchObject({ code: "playing" });
  await deleteUser(sql, 2, NOW);
});

test("a poker seat refuses its own player, not one who stood up", async () => {
  await pokerSit(sql, 1, NOW);
  await pokerSit(sql, 2, NOW);
  await pokerSettle(sql, { stacks: [], out: [{ userId: 1, stack: BUY_IN }] }, NOW);
  await expect(deleteUser(sql, 2, NOW)).rejects.toMatchObject({ code: "playing" });
  await deleteUser(sql, 1, NOW);
  expect(await isGone(1)).toBe(true);
});

test("every table with a user_id loses their rows, but the ones deleteUser says it keeps", async () => {
  // `poker_seats` refuses the delete instead (above).
  const kept = ["ledger", "company_ledger", "match_players", "loot", "fastelavn_king", "poker_seats"];
  const tables = (await sql.execute(
    `SELECT m.name FROM sqlite_master m, pragma_table_info(m.name) c
     WHERE m.type = 'table' AND c.name = 'user_id' ORDER BY m.name`,
  )) as { name: string }[];
  const wiped = tables.map((t) => t.name).filter((t) => !kept.includes(t));
  expect(wiped).toContain("trophy_awards");
  for (const t of wiped) {
    const cols = (await sql.execute(`SELECT name FROM pragma_table_info('${t}')`)) as { name: string }[];
    await sql.execute(
      `INSERT INTO ${t} (${cols.map((c) => c.name)}) VALUES (${cols.map((c) => (c.name === "user_id" ? 2 : 1))})`,
    );
  }
  await deleteUser(sql, 2, NOW);
  for (const t of wiped)
    expect({ t, left: await sql.execute(`SELECT 1 FROM ${t} WHERE user_id = 2`) }).toEqual({ t, left: [] });
});
