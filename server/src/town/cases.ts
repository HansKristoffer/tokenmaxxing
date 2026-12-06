import { caseById, MAX_OPEN, nextDry, rollCase, VENDOR_COINS } from "@tokenmaxxing/core/cases.ts";
import { rarityOf } from "@tokenmaxxing/core/rarity.ts";
import type { Item } from "@tokenmaxxing/core/shop.ts";
import { UserError } from "rivetkit";
import { all, one, type Sql, type TxSql } from "../actors/shared.ts";
import { giveItem, type Kept, ledgerAdd, type Wallet, wallet } from "./coins.ts";

/** Openings in a row below rare, per player per case: what the guarantee counts (`rollCase`). */
export async function migrateCases(sql: Sql): Promise<void> {
  await sql.execute(`CREATE TABLE IF NOT EXISTS case_dry (
    user_id INTEGER NOT NULL, case_id TEXT NOT NULL, dry INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, case_id)) WITHOUT ROWID`);
  await sql.execute(`CREATE INDEX IF NOT EXISTS ledger_cases ON ledger (user_id, ref)
    WHERE kind = 'case' AND amount < 0`);
}

export interface CaseLeader {
  userId: number;
  name: string;
  spent: number;
  opened: number;
  cases: Record<string, number>;
}

/** All-time top 100 by coins actually charged, independent of items later sold or traded. */
export async function caseLeaderboard(sql: Sql): Promise<CaseLeader[]> {
  const rows = await all<Omit<CaseLeader, "cases"> & { cases: string }>(
    sql,
    `WITH openings AS (
      SELECT user_id, SUBSTR(ref, 6) AS case_id, COUNT(*) AS opened, -SUM(amount) AS spent
      FROM ledger WHERE kind = 'case' AND amount < 0 AND ref LIKE 'case:%'
      GROUP BY user_id, ref
    )
    SELECT u.id AS userId, u.name, SUM(o.spent) AS spent, SUM(o.opened) AS opened,
      json_group_object(o.case_id, o.opened) AS cases
    FROM openings o JOIN users u ON u.id = o.user_id
    GROUP BY u.id
    ORDER BY spent DESC, opened DESC, u.id ASC LIMIT 100`,
  );
  return rows.map((row) => ({ ...row, cases: JSON.parse(row.cases) as Record<string, number> }));
}

/** A uniform number in [0, 1) with 53 random bits, from the system's secure source. */
export function secureRandom(): number {
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2)) as Uint32Array;
  // 21 bits from one word and 32 from the other: 53 bits, the most a double holds exactly.
  return (hi! * 2 ** 21 + (lo! >>> 11)) / 2 ** 53;
}

/**
 * `userId` opens `count` (1 to `MAX_OPEN`) of `caseId` at once: every key's coins out, each roll, the items
 * in the bag and the dry counter, all in one transaction. Too few coins for all of them opens none. Each roll
 * sees the ones before it (the dry counter and the dupe rerolls), exactly as if they were opened one by one.
 * Run it serialized, like `buy`. `rand` is the server's own; tests pass a seeded one.
 */
export async function openCases(
  sql: TxSql,
  userId: number,
  caseId: unknown,
  count: unknown,
  now: number,
  kept?: Kept,
  rand: () => number = secureRandom,
): Promise<{ items: Item[]; wallet: Wallet }> {
  const def = caseById(caseId);
  if (!def) throw new UserError("There's no such case.", { code: "not_found" });
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > MAX_OPEN)
    throw new UserError(`Open 1 to ${MAX_OPEN} cases at a time.`, { code: "bad_count" });
  const cost = def.keyPrice * count;
  const won = await sql.transaction(
    async (tx) => {
      if ((await wallet(tx, userId, now, kept)).balance < cost)
        throw new UserError(
          count === 1
            ? `A key is ${def.keyPrice} coins. Not enough coins yet.`
            : `${count} keys are ${cost} coins. Not enough coins yet.`,
          { code: "too_poor" },
        );
      await tx.execute(
        "INSERT INTO case_dry (user_id, case_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
        userId,
        def.id,
      );
      // The insert above makes the row when it is missing, so the select always finds it.
      let dry = (await one<{ dry: number }>(
        tx,
        "SELECT dry FROM case_dry WHERE user_id = ? AND case_id = ?",
        userId,
        def.id,
      ))!.dry;

      const ownedRows = await all<{ item: string }>(
        tx,
        "SELECT DISTINCT item FROM items WHERE owner_id = ?",
        userId,
      );
      const owned = new Set(ownedRows.map((r) => r.item));
      const items: Item[] = [];
      for (let n = 0; n < count; n++) {
        const { item, tier } = rollCase(def, rand, owned, dry);
        await ledgerAdd(tx, userId, -def.keyPrice, "case", `case:${def.id}`, now);
        await giveItem(tx, userId, item.id, now);
        owned.add(item.id);
        dry = nextDry(dry, tier);
        items.push(item);
      }
      await tx.execute("UPDATE case_dry SET dry = ? WHERE user_id = ? AND case_id = ?", dry, userId, def.id);
      return items;
    },
    { name: "case-open" },
  );
  return { items: won, wallet: await wallet(sql, userId, now, kept) };
}

/** Every copy past the first of each item of `caseId`, sold. Returns the wallet and how many went. */
export async function sellDuplicates(
  sql: TxSql,
  userId: number,
  caseId: unknown,
  now: number,
  kept?: Kept,
): Promise<{ wallet: Wallet; sold: number }> {
  const def = caseById(caseId);
  if (!def) throw new UserError("There's no such case.", { code: "not_found" });
  const sold = await sql.transaction(
    async (tx) => {
      let n = 0;
      for (const item of def.items) {
        const have = (await one<{ n: number }>(
          tx,
          "SELECT COUNT(*) AS n FROM items WHERE owner_id = ? AND item = ?",
          userId,
          item.id,
        ))!.n;
        if (have < 2) continue;
        // Newest copies go; the first stays.
        await tx.execute(
          "DELETE FROM items WHERE id IN (SELECT id FROM items WHERE owner_id = ? AND item = ? ORDER BY id DESC LIMIT ?)",
          userId,
          item.id,
          have - 1,
        );
        await ledgerAdd(
          tx,
          userId,
          (have - 1) * VENDOR_COINS[rarityOf(item)],
          "vendor",
          `vendor:${item.id}`,
          now,
        );
        n += have - 1;
      }
      return n;
    },
    { name: "case-sell-duplicates" },
  );
  return { wallet: await wallet(sql, userId, now, kept), sold };
}
