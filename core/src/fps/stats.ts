/** What the shooter keeps of anybody: how they did, a day at a time, and how the scoreboard ranks them. */
import type { Look } from "../world.ts";

/** A day's worth, or a lifetime's. */
export interface FpsStats {
  kills: number;
  deaths: number;
  /** Kills to the head. */
  heads: number;
  /** Rounds their side won with them in it. */
  wins: number;
  /** Battle Royales they were the last one standing in. */
  royales: number;
  /** Breakouts they had a hand in ending: the boss fell. */
  bosses: number;
}

export const noStats = (): FpsStats => ({ kills: 0, deaths: 0, heads: 0, wins: 0, royales: 0, bosses: 0 });
export const STAT_KEYS = [
  "kills",
  "deaths",
  "heads",
  "wins",
  "royales",
  "bosses",
] as const satisfies (keyof FpsStats)[];

export const addStats = (a: FpsStats, b: Partial<FpsStats>): FpsStats => {
  const out = { ...a };
  for (const k of STAT_KEYS) out[k] += b[k] ?? 0;
  return out;
};

/** A row of the scoreboard. */
export interface BoardRow {
  id: number;
  name: string;
  look: Look;
  today: FpsStats;
  ever: FpsStats;
}

/** Kills to a death: with none yet, as many as there are kills. */
export const ratioOf = (s: FpsStats): number => s.kills / Math.max(1, s.deaths);

/** Today's kills first; even, whoever died less, then who has done more in all. */
export const byToday = (a: BoardRow, b: BoardRow): number =>
  b.today.kills - a.today.kills ||
  a.today.deaths - b.today.deaths ||
  b.ever.kills - a.ever.kills ||
  a.id - b.id;
