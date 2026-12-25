import { countdown } from "@tokenmaxxing/core/format.ts";
import type { RungBoss } from "@tokenmaxxing/core/raid.ts";
import { pad2 } from "@tokenmaxxing/core/range.ts";
import type { Raid } from "@tokenmaxxing/server/registry";

/**
 * The raid's pure rules over the server's raid state (`Raid`), for the dungeon and the town's gate in both
 * renderers, so a hit, a kill or a shut gate reads the same in either.
 */

/** HP left on the current rung. */
export const hpLeft = (r: Pick<Raid, "hp" | "damage">): number => Math.max(0, r.hp - r.damage);

/** The share of the rung's HP that is left, 0 to 1. */
export const hpShare = (r: Pick<Raid, "hp" | "damage">): number => (r.hp > 0 ? hpLeft(r) / r.hp : 0);

/** `hpShare` for the terminals that follow the fight: null while there is none. */
export const fightShare = (r: Raid | null): number | null =>
  r && !r.prelaunch && !r.closed && r.hp > 0 ? hpShare(r) : null;

type HpTone = "ok" | "low" | "dire";

/** Green above half the HP, amber above a fifth, red below that. */
export function hpTone(share: number): HpTone {
  if (share > 0.5) return "ok";
  if (share > 0.2) return "low";
  return "dire";
}

/** The HP bar over the boss, and the one on the green terminals. */
export const BOSS_HP: Record<HpTone, string> = { ok: "#72bf52", low: "#e9b73d", dire: "#e06c5f" };
export const TERMINAL_HP: Record<HpTone, string> = { ok: "#3ddc84", low: "#f5d14a", dire: "#e8584f" };

/** Missiles a second from a laptop burning `burn` tokens a minute: 1 at 100k, ~3 at 1M, at most 6. */
export const fireRate = (burn: number): number => (burn > 0 ? Math.min(6, Math.sqrt(burn / 1e5)) : 0);
/** Agents running with nothing synced lately: the odd sputter. */
export const SPUTTER = 0.08;

/** A raider's missiles a second: a closed week fires none; a quiet laptop only sputters. */
export const raiderRate = (burn: number, closed: boolean): number => (closed ? 0 : fireRate(burn) || SPUTTER);

/** Nobody fires: the gate isn't open yet, the week is over, or the whole ladder has fallen. */
export const resting = (r: Pick<Raid, "prelaunch" | "closed"> & { cleared?: boolean }): boolean =>
  r.prelaunch || r.closed || r.cleared === true;

/** Where a raider's body sits: the height of the chair's seat, in the war desks' rows. */
export const RAID_SEAT_Y = 0.33;

/** Your pet fires a quarter as fast as you, at least one every five seconds, and sputters when you do. */
export function petRate(burn: number, rate: number): number {
  if (rate === 0) return 0;
  return fireRate(burn) ? Math.max(0.2, rate / 4) : rate / 2;
}

/** A minion fires a third as fast as its raider, and sputters when its raider does. */
export function minionRate(burn: number, rate: number): number {
  if (rate === 0) return 0;
  return fireRate(burn) ? Math.max(0.25, rate / 3) : rate / 2;
}

/** Shots due after `dtMs` at `rate` a second, given the fraction already `owed`: whole shots fired, the rest carried. */
export function owedShots(owed: number, rate: number, dtMs: number): { owed: number; shots: number } {
  if (rate <= 0) return { owed, shots: 0 };
  const due = owed + (rate * dtMs) / 1000;
  const shots = Math.floor(due);
  return { owed: due - shots, shots };
}

/** What a hit on the raid boss between two polls looks like. */
interface RaidEvents {
  /** The gate's boards burst off (the first raid launched). */
  launch: boolean;
  /** The boss that fell since `before`, if one did. */
  kill: RungBoss | null;
  /** Damage that landed, and how much of it was the viewer's. */
  hit: number;
  mine: number;
}

/** What `after` did since `before`. `damage` starts again on each rung: the week's total is what landed. */
export function raidEvents(before: Raid | null, after: Raid): RaidEvents {
  const none: RaidEvents = { launch: false, kill: null, hit: 0, mine: 0 };
  if (before?.prelaunch && !after.prelaunch) return { ...none, launch: true };
  if (!before || before.week !== after.week) return none;
  const newKills = after.kills.slice(before.kills.length);
  const kill = newKills.at(-1)?.boss ?? null;
  const hit = Math.max(0, after.totalDamage - before.totalDamage);
  const mine = hit > 0 ? Math.max(0, (after.me?.damage ?? 0) - (before.me?.damage ?? 0)) : 0;
  return { launch: false, kill, hit, mine };
}

/** How many minions to draw for a raider with `agents` running: the first agent is them. */
export const minionsOf = (agents: number, perRaider: number): number =>
  Math.max(0, Math.min(perRaider, agents - 1));

/** What the dungeon draws at once, by how much the machine can take (the raid is the busiest room in the game). */
export interface Caps {
  /** Raiders drawn as people at their desks (the rest keep the glowing laptop). */
  people: number;
  /** Minions per raider, and in all. */
  minions: number;
  minionsTotal: number;
  /** Missiles in flight. */
  missiles: number;
  sparks: number;
}

/** `lean` is drawn when `geometryDetail()` is 0, `full` otherwise (`room-dungeon.ts`). */
export const CAPS: Record<"lean" | "full", Caps> = {
  lean: { people: 14, minions: 2, minionsTotal: 24, missiles: 28, sparks: 40 },
  full: { people: 40, minions: 4, minionsTotal: 100, missiles: 80, sparks: 120 },
};

/** The raiders to draw as people, the busiest first, never more than `cap`. */
export function peopleShown<T extends { id: number; burn: number }>(raiders: readonly T[], cap: number): T[] {
  if (raiders.length <= cap) return [...raiders];
  return [...raiders].sort((a, b) => b.burn - a.burn || a.id - b.id).slice(0, cap);
}

/** The gate in town: open, boarded up before the first raid, or shut (a portcullis) till the week opens. */
export type GateState = "open" | "boarded" | "shut";

export function gateState(r: Pick<Raid, "prelaunch" | "closed"> | null): GateState {
  if (!r) return "open";
  if (r.prelaunch) return "boarded";
  return r.closed ? "shut" : "open";
}

/** "08:00": when a closed week's next ladder opens. */
export const opensAt = (r: Pick<Raid, "rules">): string => `${pad2(r.rules.opensHour)}:00`;

/** The words over the gate, or null when there is no raid yet. A shut week reads as shut even when cleared. */
export function gateText(r: Raid | null): string | null {
  if (!r) return null;
  if (r.prelaunch)
    return Date.now() < r.launchAt
      ? `⚠️ Something is coming… ${countdown(r.launchAt)}`
      : "⚔️ The gate is opening…";
  if (r.closed) return `⚔️ Raid Dungeon · shut · opens ${opensAt(r)}`;
  if (r.cleared) return `⚔️ Raid Dungeon · cleared · back Monday ${opensAt(r)}`;
  const pct = r.hp > 0 ? Math.ceil((hpLeft(r) / r.hp) * 100) : 0;
  return `⚔️ Raid Dungeon · ${r.boss.emoji} ${r.boss.name} · rung ${r.boss.rung} · ${pct}%`;
}

/** The boss plate's line when the week is over, else null. */
export function weekOverText(
  r: Pick<Raid, "closed" | "kills" | "rules"> & { cleared?: boolean },
): string | null {
  return r.closed || r.cleared
    ? `🏁 ${r.cleared ? "Ladder cleared" : "Week over"} · ${r.kills.length} fell · opens ${opensAt(r)} Mon`
    : null;
}

/** How long a killed boss takes to fall, and how long the next one's banner stays up, in seconds. */
export const FALL_S = 2.2;
export const BANNER_S = 3.5;

/** Loot animation phases, in seconds: the beam's pop, the flight, then the landing (`dungeon-live.ts`). */
export const LOOT_POP_S = 0.7;
export const LOOT_FLY_S = 1.1;
export const LOOT_LAND_S = 1.4;
/** After the news, while the boss slumps: then the loot comes out; one after another. */
export const LOOT_DELAY_S = 1.3;
export const LOOT_STAGGER_S = 0.35;

/** The rarity beam's width in world units: wider for rarer drops. */
export const beamWidth = (rank: number): number => 0.05 + rank * 0.03;

/** A quadratic bezier along a missile's arc, `t` of the way (0 to 1). */
export function arc(from: number, control: number, to: number, t: number): number {
  const u = 1 - t;
  return u * u * from + 2 * u * t * control + t * t * to;
}
