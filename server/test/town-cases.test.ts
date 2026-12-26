import { describe, expect, test } from "bun:test";
import { caseById, MAX_OPEN, VENDOR_COINS } from "@tokenmaxxing/core/cases.ts";
import { random } from "@tokenmaxxing/core/games/random.ts";
import { rarityOf } from "@tokenmaxxing/core/rarity.ts";
import { caseLeaderboard, openCases, sellDuplicates } from "../src/town/cases.ts";
import { bag, skinsHeld, wallet } from "../src/town/coins.ts";
import { addUser, townDb } from "./memory-sql.ts";

const night = caseById("night-market")!;
const nus = caseById("nusantara")!;
const eve = caseById("ragnarok-eve")!;
const jul = caseById("julemarked")!;
const ship = caseById("ship-it")!;
const now = Date.now();

async function setup(coins: number) {
  const { sql } = await townDb();
  await addUser(sql, 7, { createdAt: now });
  await sql.execute(
    "INSERT INTO ledger (user_id, amount, kind, ref, at) VALUES (7, ?, 'admin', 'admin', 0)",
    coins,
  );
  return sql;
}
type Db = Awaited<ReturnType<typeof setup>>;
const balance = async (sql: Db) => (await wallet(sql, 7, now)).balance;
const give = (sql: Db, item: string, n = 1) =>
  Promise.all(
    Array.from({ length: n }, () =>
      sql.execute("INSERT INTO items (owner_id, item, at) VALUES (7, ?, 0)", item),
    ),
  );
/** One opening: `openCases` with a count of one. */
const openCase = async (sql: Db, caseId: unknown, rand?: () => number) => {
  const { items, wallet } = await openCases(sql, 7, caseId, 1, now, undefined, rand);
  return { item: items[0]!, wallet };
};
/** Two copies of `item` in the bag, then the spare sold: the coins the vendor paid for one. */
const vendorPays = async (sql: Db, item: { id: string }, caseId: string) => {
  await give(sql, item.id, 2);
  const before = await balance(sql);
  return (await sellDuplicates(sql, 7, caseId, now)).wallet.balance - before;
};

describe("openCase", () => {
  test("charges the key and grants one case item", async () => {
    const sql = await setup(200);
    const before = await balance(sql);
    const out = await openCase(sql, "night-market");
    expect(night.items.some((i) => i.id === out.item.id)).toBe(true);
    expect(before - out.wallet.balance).toBe(night.keyPrice);
    expect(await bag(sql, 7)).toEqual([{ item: out.item.id, count: 1 }]);
  });

  test("too few coins or an unknown case: refused, nothing charged or granted", async () => {
    const sql = await setup(night.keyPrice - 1);
    const before = await balance(sql);
    await expect(openCase(sql, "night-market")).rejects.toMatchObject({ code: "too_poor" });
    await expect(openCase(sql, "nope")).rejects.toMatchObject({ code: "not_found" });
    await expect(openCase(sql, { x: 1 })).rejects.toMatchObject({ code: "not_found" });
    expect(await balance(sql)).toBe(before);
    expect(await bag(sql, 7)).toEqual([]);
  });

  test("the dry counter makes the tenth opening a rare or better", async () => {
    const sql = await setup(5000);
    const rand = () => 0; // always the commonest roll
    for (let i = 0; i < 9; i++)
      expect(rarityOf((await openCase(sql, "night-market", rand)).item)).toBe("common");
    const tenth = await openCase(sql, "night-market", rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    // And it starts over.
    expect(rarityOf((await openCase(sql, "night-market", rand)).item)).toBe("common");
  });
});

describe("openCases", () => {
  test("opens up to five at once: every key charged, every item granted", async () => {
    const sql = await setup(jul.keyPrice * MAX_OPEN);
    const out = await openCases(sql, 7, "julemarked", MAX_OPEN, now, undefined, random(3));
    expect(out.items).toHaveLength(MAX_OPEN);
    expect(out.items.every((it) => jul.items.some((i) => i.id === it.id))).toBe(true);
    expect(out.wallet.balance).toBe(0);
    const held = (await bag(sql, 7)).reduce((a, r) => a + r.count, 0);
    expect(held).toBe(MAX_OPEN);
    const [row] = await sql.execute("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'case'");
    expect((row as { n: number }).n).toBe(MAX_OPEN);
  });

  test("rolls exactly like the same number of single openings", async () => {
    const a = await setup(night.keyPrice * 20);
    const b = await setup(night.keyPrice * 20);
    const batched: string[] = [];
    const single: string[] = [];
    const ra = random(11);
    const rb = random(11);
    for (let i = 0; i < 4; i++)
      batched.push(...(await openCases(a, 7, "night-market", 5, now, undefined, ra)).items.map((x) => x.id));
    for (let i = 0; i < 20; i++) single.push((await openCase(b, "night-market", rb)).item.id);
    expect(batched).toEqual(single);
  });

  test("the dry counter carries across a batch", async () => {
    const sql = await setup(night.keyPrice * 10);
    const rand = () => 0;
    const items = [
      ...(await openCases(sql, 7, "night-market", 5, now, undefined, rand)).items,
      ...(await openCases(sql, 7, "night-market", 5, now, undefined, rand)).items,
    ];
    expect(items.slice(0, 9).every((i) => rarityOf(i) === "common")).toBe(true);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(items[9]!));
  });

  test("not enough for all of them opens none; a bad count is refused", async () => {
    const sql = await setup(night.keyPrice * 3 - 1);
    const before = await balance(sql);
    await expect(openCases(sql, 7, "night-market", 3, now)).rejects.toMatchObject({ code: "too_poor" });
    for (const n of [0, MAX_OPEN + 1, 2.5, "3", null])
      await expect(openCases(sql, 7, "night-market", n, now)).rejects.toMatchObject({ code: "bad_count" });
    await expect(openCases(sql, 7, "nope", 2, now)).rejects.toMatchObject({ code: "not_found" });
    expect(await balance(sql)).toBe(before);
    expect(await bag(sql, 7)).toEqual([]);
    expect((await openCases(sql, 7, "night-market", 2, now)).items).toHaveLength(2);
  });
});

describe("selling", () => {
  test("pays by rarity and keeps exactly one row", async () => {
    const sql = await setup(0);
    for (const rarity of ["common", "uncommon", "rare", "epic"] as const) {
      const item = night.items.find((i) => rarityOf(i) === rarity)!;
      expect(await vendorPays(sql, item, night.id)).toBe(VENDOR_COINS[rarity]);
      expect((await bag(sql, 7)).find((r) => r.item === item.id)?.count).toBe(1);
    }
  });

  test("sellDuplicates keeps one of each and pays for the rest", async () => {
    const sql = await setup(0);
    const [a, b, c] = night.items;
    await give(sql, a!.id, 3);
    await give(sql, b!.id, 1);
    await give(sql, c!.id, 2);
    await give(sql, "glasses.1", 4);
    const owed = 2 * VENDOR_COINS[rarityOf(a!)] + VENDOR_COINS[rarityOf(c!)];
    const out = await sellDuplicates(sql, 7, "night-market", now);
    expect(out.sold).toBe(3);
    expect(out.wallet.balance).toBe(owed);
    const held = Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]));
    expect(held).toEqual({ [a!.id]: 1, [b!.id]: 1, [c!.id]: 1, "glasses.1": 4 });
    await expect(sellDuplicates(sql, 7, "nope", now)).rejects.toMatchObject({ code: "not_found" });
  });
});

describe.each(["nusantara", "ragnarok-eve", "julemarked"])("the %s case", (id) => {
  const def = caseById(id)!;
  const rand = () => 0; // always the commonest roll

  test("opening charges its key and grants one of its own items, never a Night Market one", async () => {
    const sql = await setup(5000);
    const nightIds = new Set(night.items.map((i) => i.id));
    for (let i = 0; i < 6; i++) {
      const before = await balance(sql);
      const out = await openCase(sql, id, random(i + 1));
      expect(def.items.some((it) => it.id === out.item.id)).toBe(true);
      expect(nightIds.has(out.item.id)).toBe(false);
      expect(before - out.wallet.balance).toBe(def.keyPrice);
    }
    expect((await bag(sql, 7)).reduce((n, r) => n + r.count, 0)).toBe(6);
  });

  test("it keeps its own dry counter, apart from the Night Market's", async () => {
    const sql = await setup(5000);
    // Nine dry Night Market openings do not make its first opening a hit.
    for (let i = 0; i < 9; i++) await openCase(sql, "night-market", rand);
    expect(rarityOf((await openCase(sql, id, rand)).item)).toBe("common");
    // The tenth Night Market opening is still the guaranteed one, whatever this case did in between.
    const tenth = await openCase(sql, "night-market", rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    const rows = await sql.execute("SELECT case_id, dry FROM case_dry WHERE user_id = 7 ORDER BY case_id");
    expect(rows).toEqual(
      [
        { case_id: "night-market", dry: 0 },
        { case_id: id, dry: 1 },
      ].sort((x, y) => x.case_id.localeCompare(y.case_id)),
    );
    // And its own counter reaches the guarantee on its tenth.
    for (let i = 0; i < 8; i++) expect(rarityOf((await openCase(sql, id, rand)).item)).toBe("common");
    expect(["rare", "epic", "legendary"]).toContain(rarityOf((await openCase(sql, id, rand)).item));
  });

  test("the vendor buys its items by rarity, furniture included", async () => {
    const sql = await setup(0);
    const items = [
      ...(["common", "uncommon", "rare", "epic", "legendary"] as const).map((r) =>
        def.items.find((i) => i.slot !== "furniture" && rarityOf(i) === r)!,
      ),
      def.items.find((i) => i.slot === "furniture")!,
    ];
    for (const item of items) expect(await vendorPays(sql, item, def.id)).toBe(VENDOR_COINS[rarityOf(item)]);
  });

  test("sellDuplicates sells only this case's spares", async () => {
    const sql = await setup(0);
    const [a, b] = def.items;
    const n = night.items[0]!;
    await give(sql, a!.id, 3);
    await give(sql, b!.id, 2);
    await give(sql, n.id, 4);
    const out = await sellDuplicates(sql, 7, id, now);
    expect(out.sold).toBe(3);
    expect(out.wallet.balance).toBe(2 * VENDOR_COINS[rarityOf(a!)] + VENDOR_COINS[rarityOf(b!)]);
    const held = Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]));
    expect(held).toEqual({ [a!.id]: 1, [b!.id]: 1, [n.id]: 4 });
    // Its items are never a Night Market spare.
    expect((await sellDuplicates(sql, 7, "night-market", now)).sold).toBe(3);
    expect(Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]))[a!.id]).toBe(1);
  });
});

describe("case leaderboard", () => {
  test("counts historical openings per case and actual spending, even after rewards are sold", async () => {
    const sql = await setup(5000);
    expect(await caseLeaderboard(sql)).toEqual([]);
    const won = await openCase(sql, night.id);
    await openCase(sql, night.id);
    await openCase(sql, nus.id);
    await openCase(sql, eve.id);
    await give(sql, won.item.id);
    await sellDuplicates(sql, 7, night.id, now);
    await expect(openCase(sql, "nope")).rejects.toMatchObject({ code: "not_found" });
    expect(await caseLeaderboard(sql)).toEqual([
      {
        userId: 7,
        name: "u7",
        spent: 2 * night.keyPrice + nus.keyPrice + eve.keyPrice,
        opened: 4,
        cases: { [night.id]: 2, [nus.id]: 1, [eve.id]: 1 },
      },
    ]);
    await sql.execute("DELETE FROM users WHERE id = 7");
    // Deleted accounts' financial history stays, but their identity is not on the board.
    expect(await caseLeaderboard(sql)).toEqual([]);
  });

  test("ranks by recorded spending, then openings and id; ignores unrelated ledger entries", async () => {
    const sql = await setup(0);
    for (const id of [8, 9, 10]) await addUser(sql, id);
    for (const [id, amount, kind, ref] of [
      [7, -100, "case", "case:night-market"],
      [8, -50, "case", "case:nusantara"],
      [8, -50, "case", "case:nusantara"],
      [9, -200, "case", "case:ragnarok-eve"],
      [10, -100, "case", "case:night-market"],
      [7, 500, "vendor", "vendor:hat"],
      [7, -900, "trade", "trade:1"],
      [7, 100, "case", "case:night-market"],
    ] as const)
      await sql.execute(
        "INSERT INTO ledger (user_id, amount, kind, ref, at) VALUES (?, ?, ?, ?, 0)",
        id,
        amount,
        kind,
        ref,
      );
    const board = await caseLeaderboard(sql);
    expect(board.map((r) => r.userId)).toEqual([9, 8, 7, 10]);
    expect(board.map((r) => r.spent)).toEqual([200, 100, 100, 100]);
    expect(board[1]!.cases).toEqual({ nusantara: 2 });
  });

  test("bounds the public board to the top 100", async () => {
    const sql = await setup(0);
    for (let id = 100; id <= 200; id++) {
      await addUser(sql, id);
      await sql.execute(
        "INSERT INTO ledger (user_id, amount, kind, ref, at) VALUES (?, ?, 'case', 'case:night-market', 0)",
        id,
        -id,
      );
    }
    const board = await caseLeaderboard(sql);
    expect(board).toHaveLength(100);
    expect(board[0]!.userId).toBe(200);
    expect(board[99]!.userId).toBe(101);
  });
});

describe("the Ship It case", () => {
  test("gives skins, which are then yours in the shooter, and spares go to the vendor", async () => {
    const sql = await setup(ship.keyPrice * MAX_OPEN);
    expect(await skinsHeld(sql, 7)).toEqual([]);
    const { items } = await openCases(sql, 7, "ship-it", MAX_OPEN, now, undefined, random(5));
    expect(items.every((i) => i.slot === "paint")).toBe(true);
    const held = [...new Set(items.map((i) => i.index))].sort((a, b) => a - b);
    expect(await skinsHeld(sql, 7)).toEqual(held);
    // One of each kind is kept, whatever the vendor takes.
    const [first] = items;
    expect(await vendorPays(sql, first!, "ship-it")).toBeGreaterThanOrEqual(VENDOR_COINS[rarityOf(first!)]);
    expect(await skinsHeld(sql, 7)).toEqual(held);
  });
});
