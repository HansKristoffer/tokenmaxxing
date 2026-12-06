import { describe, expect, test } from "bun:test";
import { caseById, MAX_OPEN, VENDOR_COINS } from "@tokenmaxxing/core/cases.ts";
import { rarityOf } from "@tokenmaxxing/core/rarity.ts";
import { UserError } from "rivetkit";
import { caseLeaderboard, openCases, sellDuplicates } from "../src/town/cases.ts";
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
const give = (sql: Db, item: string, n = 1) =>
  Promise.all(
    Array.from({ length: n }, () =>
      sql.execute("INSERT INTO items (owner_id, item, at) VALUES (7, ?, 0)", item),
    ),
  );
/** One opening: `openCases` with a count of one. */
const openCase = async (sql: Db, userId: number, caseId: unknown, at: number, rand?: () => number) => {
  const { items, wallet } = await openCases(sql, userId, caseId, 1, at, undefined, rand);
  return { item: items[0]!, wallet };
};
/** Two copies of `item` in the bag, then the spare sold: the coins the vendor paid for one. */
const vendorPays = async (sql: Db, item: { id: string }, caseId: string) => {
  await give(sql, item.id, 2);
  const before = await balance(sql);
  return (await sellDuplicates(sql, 7, caseId, now)).wallet.balance - before;
};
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
      expect(rarityOf((await openCase(sql, 7, "night-market", now, rand)).item)).toBe("common");
    const tenth = await openCase(sql, 7, "night-market", now, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    // And it starts over.
    expect(rarityOf((await openCase(sql, 7, "night-market", now, rand)).item)).toBe("common");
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
    for (let i = 0; i < 20; i++) single.push((await openCase(b, 7, "night-market", now, rb)).item.id);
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
    await rejects(sellDuplicates(sql, 7, "nope", now), "not_found");
  });
});

describe("a second case", () => {
  test("opening the Nusantara case charges its key and grants one of its own items, never a Night Market one", async () => {
    const sql = await setup(5000);
    const nightIds = new Set(night.items.map((i) => i.id));
    for (let i = 0; i < 12; i++) {
      const before = await balance(sql);
      const out = await openCase(sql, 7, "nusantara", now, seededRand(i + 1));
      expect(nus.items.some((it) => it.id === out.item.id)).toBe(true);
      expect(nightIds.has(out.item.id)).toBe(false);
      expect(before - out.wallet.balance).toBe(nus.keyPrice);
    }
    expect((await bag(sql, 7)).reduce((n, r) => n + r.count, 0)).toBe(12);
  });

  test("each case keeps its own dry counter", async () => {
    const sql = await setup(5000);
    const low = () => 0; // always the commonest roll
    // Nine dry Nusantara openings, then a Night Market one: it is still on its own first, so common.
    for (let i = 0; i < 9; i++)
      expect(rarityOf((await openCase(sql, 7, "nusantara", now, low)).item)).toBe("common");
    expect(rarityOf((await openCase(sql, 7, "night-market", now, low)).item)).toBe("common");
    // The Nusantara's tenth is the guaranteed hit.
    expect(["rare", "epic", "legendary"]).toContain(
      rarityOf((await openCase(sql, 7, "nusantara", now, low)).item),
    );
    const rows = (await sql.execute(
      "SELECT case_id, dry FROM case_dry WHERE user_id = 7 ORDER BY case_id",
    )) as {
      case_id: string;
      dry: number;
    }[];
    expect(rows).toEqual([
      { case_id: "night-market", dry: 1 },
      { case_id: "nusantara", dry: 0 },
    ]);
  });

  test("too few coins for the Nusantara key refuses it, nothing charged", async () => {
    const sql = await setup(nus.keyPrice - 1);
    await rejects(openCase(sql, 7, "nusantara", now), "too_poor");
    expect(await balance(sql)).toBe(nus.keyPrice - 1);
    expect(await bag(sql, 7)).toEqual([]);
  });

  test("the vendor buys a Nusantara item by its rarity, furniture included", async () => {
    const sql = await setup(0);
    for (const rarity of ["common", "uncommon", "rare", "epic", "legendary"] as const) {
      const item = nus.items.find((i) => rarityOf(i) === rarity)!;
      expect(await vendorPays(sql, item, nus.id)).toBe(VENDOR_COINS[rarity]);
    }
    const piece = nus.items.find((i) => i.slot === "furniture")!;
    expect(await vendorPays(sql, piece, nus.id)).toBe(VENDOR_COINS[rarityOf(piece)]);
  });

  test("sellDuplicates sells only the asked case's spares", async () => {
    const sql = await setup(0);
    const [a, b] = nus.items;
    const n = night.items[0]!;
    await give(sql, a!.id, 3);
    await give(sql, b!.id, 1);
    await give(sql, n.id, 4);
    const out = await sellDuplicates(sql, 7, "nusantara", now);
    expect(out.sold).toBe(2);
    expect(out.wallet.balance).toBe(2 * VENDOR_COINS[rarityOf(a!)]);
    const held = Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]));
    expect(held).toEqual({ [a!.id]: 1, [b!.id]: 1, [n.id]: 4 });
  });

  test("a Nusantara item never counts as a Night Market spare", async () => {
    const sql = await setup(0);
    await give(sql, nus.items[0]!.id, 3);
    expect((await sellDuplicates(sql, 7, "night-market", now)).sold).toBe(0);
    expect((await bag(sql, 7))[0]!.count).toBe(3);
  });

  test("Ragnarok Eve charges its key and grants only its own items", async () => {
    const sql = await setup(1000);
    const nightIds = new Set(night.items.map((i) => i.id));
    for (let i = 0; i < 6; i++) {
      const before = await balance(sql);
      const out = await openCase(sql, 7, "ragnarok-eve", now);
      expect(eve.items.some((it) => it.id === out.item.id)).toBe(true);
      expect(nightIds.has(out.item.id)).toBe(false);
      expect(before - out.wallet.balance).toBe(eve.keyPrice);
    }
  });

  test("Ragnarok Eve keeps its own dry counter", async () => {
    const sql = await setup(5000);
    const rand = () => 0;
    // Nine dry Night Market openings do not make the first Ragnarok one a hit.
    for (let i = 0; i < 9; i++) await openCase(sql, 7, "night-market", now, rand);
    expect(rarityOf((await openCase(sql, 7, "ragnarok-eve", now, rand)).item)).toBe("common");
    // The tenth Night Market opening is still the guaranteed one, whatever Ragnarok did in between.
    const tenth = await openCase(sql, 7, "night-market", now, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
    const rows = await sql.execute("SELECT case_id, dry FROM case_dry WHERE user_id = 7 ORDER BY case_id");
    expect(rows).toEqual([
      { case_id: "night-market", dry: 0 },
      { case_id: "ragnarok-eve", dry: 1 },
    ]);
    // And Ragnarok's own counter reaches its guarantee on its tenth.
    for (let i = 0; i < 8; i++)
      expect(rarityOf((await openCase(sql, 7, "ragnarok-eve", now, rand)).item)).toBe("common");
    const eveTenth = await openCase(sql, 7, "ragnarok-eve", now, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(eveTenth.item));
  });

  test("the vendor buys Ragnarok items by rarity, wearable or furniture", async () => {
    const sql = await setup(0);
    for (const item of [
      eve.items.find((i) => rarityOf(i) === "common" && i.slot === "hat")!,
      eve.items.find((i) => rarityOf(i) === "legendary")!,
      eve.items.find((i) => i.slot === "furniture")!,
    ])
      expect(await vendorPays(sql, item, eve.id)).toBe(VENDOR_COINS[rarityOf(item)]);
  });

  test("sellDuplicates sells one case's spares only", async () => {
    const sql = await setup(0);
    const [a, b] = eve.items;
    await give(sql, a!.id, 3);
    await give(sql, b!.id, 2);
    await give(sql, night.items[0]!.id, 4);
    const out = await sellDuplicates(sql, 7, "ragnarok-eve", now);
    expect(out.sold).toBe(3);
    expect(out.wallet.balance).toBe(2 * VENDOR_COINS[rarityOf(a!)] + VENDOR_COINS[rarityOf(b!)]);
    const held = Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]));
    expect(held).toEqual({ [a!.id]: 1, [b!.id]: 1, [night.items[0]!.id]: 4 });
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
    await give(sql, won.item.id);
    await sellDuplicates(sql, 7, night.id, now);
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

describe("a fourth case", () => {
  test("Julemarked charges its key and grants only its own items", async () => {
    const sql = await setup(1000);
    const others = new Set([...night.items, ...eve.items].map((i) => i.id));
    for (let i = 0; i < 6; i++) {
      const before = await balance(sql);
      const out = await openCase(sql, 7, "julemarked", now);
      expect(jul.items.some((it) => it.id === out.item.id)).toBe(true);
      expect(others.has(out.item.id)).toBe(false);
      expect(before - out.wallet.balance).toBe(jul.keyPrice);
    }
  });

  test("Julemarked keeps its own dry counter", async () => {
    const sql = await setup(5000);
    const rand = () => 0;
    for (let i = 0; i < 9; i++) await openCase(sql, 7, "ragnarok-eve", now, rand);
    expect(rarityOf((await openCase(sql, 7, "julemarked", now, rand)).item)).toBe("common");
    const rows = await sql.execute("SELECT case_id, dry FROM case_dry WHERE user_id = 7 ORDER BY case_id");
    expect(rows).toEqual([
      { case_id: "julemarked", dry: 1 },
      { case_id: "ragnarok-eve", dry: 9 },
    ]);
    for (let i = 0; i < 8; i++)
      expect(rarityOf((await openCase(sql, 7, "julemarked", now, rand)).item)).toBe("common");
    const tenth = await openCase(sql, 7, "julemarked", now, rand);
    expect(["rare", "epic", "legendary"]).toContain(rarityOf(tenth.item));
  });

  test("the vendor buys Julemarked items by rarity, wearable or furniture", async () => {
    const sql = await setup(0);
    for (const item of [
      jul.items.find((i) => rarityOf(i) === "common" && i.slot === "hat")!,
      jul.items.find((i) => rarityOf(i) === "legendary")!,
      jul.items.find((i) => i.slot === "furniture")!,
    ])
      expect(await vendorPays(sql, item, jul.id)).toBe(VENDOR_COINS[rarityOf(item)]);
  });

  test("sellDuplicates sells one case's spares only", async () => {
    const sql = await setup(0);
    const [a, b] = jul.items;
    await give(sql, a!.id, 3);
    await give(sql, b!.id, 2);
    await give(sql, eve.items[0]!.id, 4);
    const out = await sellDuplicates(sql, 7, "julemarked", now);
    expect(out.sold).toBe(3);
    expect(out.wallet.balance).toBe(2 * VENDOR_COINS[rarityOf(a!)] + VENDOR_COINS[rarityOf(b!)]);
    const held = Object.fromEntries((await bag(sql, 7)).map((r) => [r.item, r.count]));
    expect(held).toEqual({ [a!.id]: 1, [b!.id]: 1, [eve.items[0]!.id]: 4 });
  });
});
