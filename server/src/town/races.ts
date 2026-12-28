/**
 * Street races, from the wallet's side (`core/races.ts` has the rules, `world` the races). A race holds its racers'
 * stakes under one ledger ref and the bets on it under another; both sum to zero once it is settled. Also each
 * player's best time on every course.
 */
import type { SideBet } from "@tokenmaxxing/core/games/payouts.ts";
import { type Coins, RACE_GAME, type RaceTime, type Tune } from "@tokenmaxxing/core/races.ts";
import { all, one, type Sql, type TxSql } from "../actors/shared.ts";
import { type Entry, heldIn, type PayKind, pay, refund } from "./coins.ts";
import { recordMatch } from "./games.ts";

export const raceRef = (id: number): string => `race:${id}`;
export const raceBetsRef = (id: number): string => `racebets:${id}`;

export async function migrateRaces(sql: Sql): Promise<void> {
  await sql.execute(`CREATE TABLE IF NOT EXISTS course_times (
    lay TEXT NOT NULL, tune TEXT NOT NULL, user_id INTEGER NOT NULL, ms INTEGER NOT NULL,
    car TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (lay, tune, user_id)) WITHOUT ROWID`);
}

/** A race that was run, as `world` tells it. */
export interface RaceSettle {
  id: number;
  /** The course as it was laid (`layOf`): times are of that, and no other. */
  lay: string;
  tune: Tune;
  stake: number;
  /** Everybody who raced: their place (1 for the winners), their car, and their time if they got home. */
  racers: { id: number; place: number; car: string; ms: number | null }[];
  pot: Coins[];
  bets: SideBet[];
  winnings: Coins[];
  isBetsBack: boolean;
}

/** The best anybody has done a course in such cars. */
const recordOf = async (sql: Sql, lay: string, tune: Tune): Promise<number | null> => {
  const row = await one<{ ms: number }>(
    sql,
    "SELECT ms FROM course_times WHERE lay = ? AND tune = ? ORDER BY ms LIMIT 1",
    lay,
    tune,
  );
  return row?.ms ?? null;
};

/**
 * Pays `out` from `ref`, which `owed` put their coins in. What is over goes back to whoever's it is: a stake whose
 * refund failed when they pulled out. A ref that is paid already holds nothing, and is left alone.
 */
async function payFrom(
  sql: Sql,
  ref: string,
  owed: Map<number, number>,
  kind: PayKind,
  out: readonly Coins[],
  now: number,
): Promise<void> {
  const held = await heldIn(sql, ref);
  if (held.size === 0) return;
  const over: Entry[] = [...held].map(([userId, n]) => ({ userId, amount: n - (owed.get(userId) ?? 0) }));
  await pay(sql, ref, "refund", over, now);
  await pay(
    sql,
    ref,
    kind,
    out.map(({ id, coins }) => ({ userId: id, amount: coins })),
    now,
  );
}

/**
 * Hands out a race's coins and writes down its times and places, all or nothing; told twice, it pays once. Returns
 * whose time is the new best of the course, if one is.
 */
export async function settleRace(
  sql: TxSql,
  race: RaceSettle,
  now: number,
): Promise<{ id: number; ms: number } | null> {
  return sql.transaction(
    async (tx) => {
      const { id, lay, tune, stake, racers } = race;
      const stakes = new Map(racers.map((r) => [r.id, stake]));
      await payFrom(tx, raceRef(id), stakes, "payout", race.pot, now);
      const bets = new Map(race.bets.map((b) => [b.userId, b.amount]));
      const kind = race.isBetsBack ? "refund" : "winnings";
      await payFrom(tx, raceBetsRef(id), bets, kind, race.winnings, now);

      // Alone against the clock is no game won.
      if (racers.length > 1) {
        const won = new Map(race.pot.map((c) => [c.id, c.coins]));
        const placed = racers.map((r) => ({ userId: r.id, place: r.place, won: won.get(r.id) ?? 0 }));
        await recordMatch(tx, id, RACE_GAME, stake, placed, now);
      }

      const best = await recordOf(tx, lay, tune);
      let record: { id: number; ms: number } | null = null;
      for (const r of racers) {
        if (r.ms === null) continue;
        await tx.execute(
          `INSERT INTO course_times (lay, tune, user_id, ms, car, at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (lay, tune, user_id) DO UPDATE SET ms = excluded.ms, car = excluded.car, at = excluded.at
           WHERE excluded.ms < course_times.ms`,
          lay,
          tune,
          r.id,
          r.ms,
          r.car,
          now,
        );
        if (r.ms < (record?.ms ?? best ?? Number.POSITIVE_INFINITY)) record = { id: r.id, ms: r.ms };
      }
      return record;
    },
    { name: "race-settle" },
  );
}

/** The world woke without its races: every coin still in one goes back. Returns how many there were. */
export async function releaseRaces(sql: TxSql, now: number): Promise<number> {
  return sql.transaction(
    async (tx) => {
      const refs = await all<{ ref: string }>(
        tx,
        // `;` comes right after `:`, so these are ranges of the ledger's index.
        `SELECT ref FROM ledger
         WHERE (ref >= 'race:' AND ref < 'race;') OR (ref >= 'racebets:' AND ref < 'racebets;')
         GROUP BY ref HAVING SUM(amount) < 0`,
      );
      for (const { ref } of refs) await refund(tx, ref, now);
      return refs.length;
    },
    { name: "race-release" },
  );
}

/** How many times of each course are on its board, and how many courses one may ask for at once. */
const BOARD = 10;
const LAYS = 12;

/** The best times of the courses as they are laid now (`layOf`), in cars alike and as bought, best first. */
export async function raceTimes(sql: Sql, rawLays: unknown): Promise<RaceTime[]> {
  const lays = Array.isArray(rawLays) ? rawLays.filter((l) => typeof l === "string").slice(0, LAYS) : [];
  return all<RaceTime>(
    sql,
    `SELECT lay, tune, user_id AS userId, name, ms, car, at FROM (
       SELECT t.*, u.name, ROW_NUMBER() OVER (PARTITION BY t.lay, t.tune ORDER BY t.ms, t.at) AS place
       FROM course_times t JOIN users u ON u.id = t.user_id
       WHERE t.lay IN (SELECT value FROM json_each(?)))
     WHERE place <= ? ORDER BY ms, at`,
    JSON.stringify(lays),
    BOARD,
  );
}
