import { describe, expect, test } from "bun:test";
import { caseById, MAX_OPEN, VENDOR_COINS } from "@tokenmaxxing/core/cases.ts";
import { rarityOf } from "@tokenmaxxing/core/rarity.ts";
import { UserError } from "rivetkit";
import { caseLeaderboard, openCase, openCases, sellDuplicates, sellItem } from "../src/town/cases.ts";
import { bag, wallet } from "../src/town/coins.ts";
import { migrate } from "../src/town/schema.ts";
import { memorySql } from "./memory-sql.ts";

const night = caseById("night-market")!;
const nus = caseById("nusantara")!;
const eve = caseById("ragnarok-eve")!;
const jul = caseById("julemarked")!;
const now = Date.now();
/** The look a new account starts with: nothing worn beyond the defaults. */
const DEFAULT_LOOK = { style: 0, skin: 0, hair: 0, outfit: 0, glasses: 0, hat: 0, pet: 0, petVariant: 0 };

/** A small seeded generator, so a run of openings is repeatable. */
const seededRand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

async function setup(coins: number) {
  const { sql } = memorySql();
  await migrate(sql);
  await sql.execute(
    "INSERT INTO users (id, name, look, created_at) VALUES (7, 'u7', ?, ?)",
    JSON.stringify(DEFAULT_LOOK),
    now,
  );
  await sql.execute(
    "INSERT INTO ledger (user_id, amount, kind, ref, at) VALUES (7, ?, 'admin', 'admin', 0)",
    coins,
  );
  return sql;
}
type Db = Awaited<ReturnType<typeof setup>>;
const balance = async (sql: Db) => (await wallet(sql, 7, now)).balance;
/** Sets account 7's look to the defaults with `patch` worn on top. */
const wear = (sql: Db, patch: Record<string, number>) =>
  sql.execute("UPDATE users SET look = ? WHERE id = 7", JSON.stringify({ ...DEFAULT_LOOK, ...patch }));
const give = (sql: Db, item: string, n = 1) =>
  Promise.all(
    Array.from({ length: n }, () =>
      sql.execute("INSERT INTO items (owner_id, item, at) VALUES (7, ?, 0)", item),
    ),
  );
const rejects = async (p: Promise<unknown>, code: string) => {
  const e = await p.then(
    () => null,
    (err) => err,
  );
  expect(e).toBeInstanceOf(UserError);
  expect((e as UserError).code).toBe(code);
};

describe("openCase", () => {
  test("charges the key and grants one case item", async () => {
    const sql = await setup(200);
    const before = await balance(sql);
    const out = await openCase(sql, 7, "night-market", now);
    expect(night.items.some((i) => i.id === out.item.id)).toBe(true);
    expect(before - out.wallet.balance).toBe(night.keyPrice);
    expect(await bag(sql, 7)).toEqual([{ item: out.item.id, count: 1 }]);
  });

  test("too few coins or an unknown case: refused, nothing charged or granted", async () => {
    const sql = await setup(night.keyPrice - 1);
    const before = await balance(sql);
    await rejects(openCase(sql, 7, "night-market", now), "too_poor");
    await rejects(openCase(sql, 7, "nope", now), "not_found");
    await rejects(openCase(sql, 7, { x: 1 }, now), "not_found");
    expect(await balance(sql)).toBe(before);
    expect(await bag(sql, 7)).toEqual([]);
  });

  test("the dry counter makes the tenth opening a rare or better", async () => {
    const sql = await setup(5000);
    const rand = () => 0; // always the commonest roll
    for (let i = 0; i < 9; i++)
      expect(rarityOf((await openCase(sql, 7, "night-market", now, undefined, rand)).item)).toBe("common");
    const tenth = await openCase(sql, 7, "night-market", now, undefined, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    // And it starts over.
    expect(rarityOf((await openCase(sql, 7, "night-market", now, undefined, rand)).item)).toBe("common");
  });
});

describe("openCases", () => {
  test("opens up to five at once: every key charged, every item granted", async () => {
    const sql = await setup(jul.keyPrice * MAX_OPEN);
    const out = await openCases(sql, 7, "julemarked", MAX_OPEN, now, undefined, seededRand(3));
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
    const ra = seededRand(11);
    const rb = seededRand(11);
    for (let i = 0; i < 4; i++)
      batched.push(...(await openCases(a, 7, "night-market", 5, now, undefined, ra)).items.map((x) => x.id));
    for (let i = 0; i < 20; i++)
      single.push((await openCase(b, 7, "night-market", now, undefined, rb)).item.id);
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
    await rejects(openCases(sql, 7, "night-market", 3, now), "too_poor");
    for (const n of [0, MAX_OPEN + 1, 2.5, "3", null])
      await rejects(openCases(sql, 7, "night-market", n, now), "bad_count");
    await rejects(openCases(sql, 7, "nope", 2, now), "not_found");
    expect(await balance(sql)).toBe(before);
    expect(await bag(sql, 7)).toEqual([]);
    expect((await openCases(sql, 7, "night-market", 2, now)).items).toHaveLength(2);
  });
});

describe("selling", () => {
  test("pays by rarity and removes exactly one row", async () => {
    const sql = await setup(0);
    for (const rarity of ["common", "uncommon", "rare", "epic"] as const) {
      const item = night.items.find((i) => rarityOf(i) === rarity)!;
      await give(sql, item.id, 2);
      const before = await balance(sql);
      const { wallet: after } = await sellItem(sql, 7, item.id, now);
      expect(after.balance - before).toBe(VENDOR_COINS[rarity]);
      expect((await bag(sql, 7)).find((r) => r.item === item.id)?.count).toBe(1);
    }
  });

  test("refuses non-case items and items you do not hold", async () => {
    const sql = await setup(0);
    await give(sql, "glasses.1");
    await rejects(sellItem(sql, 7, "glasses.1", now), "not_sellable");
    await rejects(sellItem(sql, 7, "nope", now), "not_sellable");
    await rejects(sellItem(sql, 7, night.items[0]!.id, now), "not_owned");
    expect(await balance(sql)).toBe(0);
    expect(await bag(sql, 7)).toEqual([{ item: "glasses.1", count: 1 }]);
  });

  test("selling the last worn copy takes it off the look", async () => {
    const sql = await setup(0);
    const hat = night.items.find((i) => i.slot === "hat")!;
    await give(sql, hat.id);
    await wear(sql, { hat: hat.index });
    expect((await sellItem(sql, 7, hat.id, now)).unworn).toBe(true);
    const [row] = await sql.execute("SELECT look FROM users WHERE id = 7");
    expect(JSON.parse((row as { look: string }).look).hat).toBe(0);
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
    await rejects(sellDuplicates(sql, 7, "nope", now), "not_found");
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
      const out = await openCase(sql, 7, id, now, undefined, seededRand(i + 1));
      expect(def.items.some((it) => it.id === out.item.id)).toBe(true);
      expect(nightIds.has(out.item.id)).toBe(false);
      expect(before - out.wallet.balance).toBe(def.keyPrice);
    }
    expect((await bag(sql, 7)).reduce((n, r) => n + r.count, 0)).toBe(6);
  });

  test("too few coins for its key refuses it, nothing charged", async () => {
    const sql = await setup(def.keyPrice - 1);
    await rejects(openCase(sql, 7, id, now), "too_poor");
    expect(await balance(sql)).toBe(def.keyPrice - 1);
    expect(await bag(sql, 7)).toEqual([]);
  });

  test("it keeps its own dry counter, apart from the Night Market's", async () => {
    const sql = await setup(5000);
    // Nine dry Night Market openings do not make its first opening a hit.
    for (let i = 0; i < 9; i++) await openCase(sql, 7, "night-market", now, undefined, rand);
    expect(rarityOf((await openCase(sql, 7, id, now, undefined, rand)).item)).toBe("common");
    // The tenth Night Market opening is still the guaranteed one, whatever this case did in between.
    const tenth = await openCase(sql, 7, "night-market", now, undefined, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    const rows = await sql.execute("SELECT case_id, dry FROM case_dry WHERE user_id = 7 ORDER BY case_id");
    expect(rows).toEqual(
      [
        { case_id: "night-market", dry: 0 },
        { case_id: id, dry: 1 },
      ].sort((x, y) => x.case_id.localeCompare(y.case_id)),
    );
    // And its own counter reaches the guarantee on its tenth.
    for (let i = 0; i < 8; i++)
      expect(rarityOf((await openCase(sql, 7, id, now, undefined, rand)).item)).toBe("common");
    expect(["rare", "epic", "legendary"]).toContain(
      rarityOf((await openCase(sql, 7, id, now, undefined, rand)).item),
    );
  });

  test("the vendor buys its items by rarity, furniture included", async () => {
    const sql = await setup(0);
    const items = [
      ...(["common", "uncommon", "rare", "epic", "legendary"] as const).map((r) =>
        def.items.find((i) => i.slot !== "furniture" && rarityOf(i) === r)!,
      ),
      def.items.find((i) => i.slot === "furniture")!,
    ];
    for (const item of items) {
      await give(sql, item.id, 2);
      const before = await balance(sql);
      expect((await sellItem(sql, 7, item.id, now)).wallet.balance - before).toBe(
        VENDOR_COINS[rarityOf(item)],
      );
    }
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

  test("selling the last worn copy of a pet or an aura takes it off the look", async () => {
    const sql = await setup(0);
    const pet = def.items.find((i) => i.slot === "pet")!;
    const aura = def.items.find((i) => i.slot === "aura")!;
    await give(sql, pet.id);
    await give(sql, aura.id, 2);
    await wear(sql, { pet: pet.index, aura: aura.index });
    expect((await sellItem(sql, 7, pet.id, now)).unworn).toBe(true);
    expect((await sellItem(sql, 7, aura.id, now)).unworn).toBeFalsy();
    expect((await sellItem(sql, 7, aura.id, now)).unworn).toBe(true);
    const [row] = (await sql.execute("SELECT look FROM users WHERE id = 7")) as { look: string }[];
    const look = JSON.parse(row!.look);
    expect([look.pet, look.aura ?? 0]).toEqual([0, 0]);
  });
});

describe("case leaderboard", () => {
  test("counts historical openings per case and actual spending, even after rewards are sold", async () => {
    const sql = await setup(5000);
    expect(await caseLeaderboard(sql)).toEqual([]);
    const won = await openCase(sql, 7, night.id, now);
    await openCase(sql, 7, night.id, now);
    await openCase(sql, 7, nus.id, now);
    await openCase(sql, 7, eve.id, now);
    await sellItem(sql, 7, won.item.id, now);
    await rejects(openCase(sql, 7, "nope", now), "not_found");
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
    for (const id of [8, 9, 10])
      await sql.execute(
        "INSERT INTO users (id, name, look, created_at) VALUES (?, ?, '{}', 0)",
        id,
        `u${id}`,
      );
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
      await sql.execute(
        "INSERT INTO users (id, name, look, created_at) VALUES (?, ?, '{}', 0)",
        id,
        `u${id}`,
      );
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
