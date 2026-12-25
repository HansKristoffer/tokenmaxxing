/**
 * The raid breaks out: this week's boss (`raid.ts`) comes up through its gate into the town, robots and all, and whoever
 * is in the shooter fights it side by side. It is the raid's own boss both ways: what the town has already burned off it
 * this week it comes out without, and what is shot off it out here stays off in the raid (`RAID_SHOTS_MOST`). So its
 * health and every hit on it are in tokens; its robots and the players are in ordinary points.
 *
 * Here are the numbers, the shapes a bullet can hit and what goes over the line. What it does with them, tick by tick, is
 * `breakout-sim.ts`; `arena.ts` runs that in place of the usual rounds, as it does a Battle Royale.
 */
import { compact } from "../format.ts";
import { BACKSTAB, damageOf, GUNS, type Gun, type GunId } from "./guns.ts";
import type { Ray } from "./rays.ts";

/** From somebody opening the gate until it comes out. */
export const BREAKOUT_LOBBY_MS = 15_000;
/** The town has this long; then it has had enough, and goes home. */
export const BREAKOUT_MS = 5 * 60_000;
/** After it is over: who did what, before everyone is back to the usual. */
export const BREAKOUT_PAUSE_MS = 12_000;
/** After one is over the gate holds this long. */
export const BREAKOUT_REST_MS = 5 * 60_000;
/** What everyone who hurt it gets when it is driven back, once a world day. */
export const BREAKOUT_COINS = 30;

/** At most this share of its health is off before it begins, for a boss the town has all but killed in the raid. */
export const SOFTEN_MOST = 0.6;
/** What the town's tokens have done to it this week, 0 to 1 (`damage` of `hp` on the raid's rung), as the share it lacks. */
export const softenedBy = (raidShare: number): number => SOFTEN_MOST * Math.min(1, Math.max(0, raidShare));

/** How it fights. Every boss has a row: the numbers are the character. */
export interface BossWays {
  /** Times the usual health. */
  tough: number;
  /** Tiles a second. */
  pace: number;
  /** Between two attacks, ms: at full health, and with none left. */
  restMs: readonly [number, number];
  /** A volley: so many orbs, over a fan this wide (degrees), this fast (tiles a second), so many times in a row. */
  orbs: number;
  fan: number;
  orbSpeed: number;
  bursts: number;
  /** How far round it the slam reaches, tiles. */
  slamR: number;
  /** Robots a wave, for each who fights; and the most there are at a time. */
  minions: number;
  minionsMost: number;
  /** Now and then it isn't where it was, ms between: The Hallucination's way. 0 for never. */
  blinkMs: number;
}

// A table reads best a line each.
// prettier-ignore
export const BOSS_WAYS: Record<string, BossWays> = {
  "rate-limit":     { tough: 1,    pace: 1.3, restMs: [3000, 1700], orbs: 3,  fan: 24,  orbSpeed: 7,   bursts: 1, slamR: 3.6, minions: 1,   minionsMost: 6,  blinkMs: 0 },
  "context-window": { tough: 1.1,  pace: 1.4, restMs: [2900, 1600], orbs: 9,  fan: 110, orbSpeed: 5.6, bursts: 1, slamR: 3.2, minions: 1,   minionsMost: 6,  blinkMs: 0 },
  "merge-conflict": { tough: 1.2,  pace: 1.7, restMs: [2700, 1400], orbs: 3,  fan: 20,  orbSpeed: 9,   bursts: 3, slamR: 3.4, minions: 1.5, minionsMost: 8,  blinkMs: 0 },
  hallucination:    { tough: 1.15, pace: 2,   restMs: [2500, 1300], orbs: 6,  fan: 360, orbSpeed: 6.4, bursts: 1, slamR: 3,   minions: 1,   minionsMost: 6,  blinkMs: 14_000 },
  invoice:          { tough: 1.4,  pace: 1.4, restMs: [2600, 1200], orbs: 5,  fan: 50,  orbSpeed: 7.6, bursts: 2, slamR: 3.8, minions: 2,   minionsMost: 10, blinkMs: 0 },
};
export const waysOf = (boss: string): BossWays => BOSS_WAYS[boss] ?? BOSS_WAYS["rate-limit"]!;

/** Its health out here, in tokens, when `players` stand against it, before what the raid has taken off. */
export const bossHp = (boss: string, players: number): number =>
  Math.round((5e6 + 28e6 * Math.max(1, players)) * waysOf(boss).tough);

// MARK: What it does

/** Swinging its fists down round itself, and throwing orbs. Both are drawn back first, for all to see. */
export const SLAM_MS = 1500;
export const VOLLEY_MS = 1100;
/** How far through either the blow lands, or the orbs are off: as the sculpture moves (`wind` in `bossvox.ts`). */
export const STRIKE_AT = 0.62;
export const SLAM_DAMAGE = 45;
/** Between the volleys of one throw, ms. */
export const BURST_GAP_MS = 260;
/**
 * Nobody kills it out here: it is driven back. Out of health it reels this long, then runs home by the streets, at least
 * this fast (tiles a second) and as much faster as it takes to be there in `FLEE_MS`, and in through the gate. Out of
 * time it goes the same way with its head up. All of it fits in `BREAKOUT_PAUSE_MS`.
 */
export const REEL_MS = 1100;
export const FLEE_PACE = 4.5;
export const FLEE_MS = 6500;
export const HOME_MS = 1300;
/** A robot shot down lies there this long; one that got home is as long about going in. */
export const MINION_FALL_MS = 450;
/** Coming up out of the gate: nothing hurts it, and it hurts nobody. */
export const EMERGE_MS = 3500;

export const ORB = {
  boss: { r: 0.3, damage: 22 },
  minion: { r: 0.14, damage: 8 },
} as const;
/** An orb that meets nothing is out after this. */
export const ORB_MS = 6000;

export const MINION = {
  hp: 55,
  pace: 2.7,
  /** It stops this far from whoever it is after, and shoots. */
  keeps: 5,
  shotMs: 1900,
  orbSpeed: 9,
  /** From one wave to the next. */
  waveMs: 17_000,
} as const;

// MARK: What a bullet can hit

/** Times its sculpture's own size: it looks over the eaves. (`foes3d.ts` draws it by the same number.) */
export const BOSS_SCALE = 1.7;
/** Room it wants to walk through, and what it takes up for people and bullets, tiles. */
export const BOSS_CLEAR = 0.9;
export const MINION_CLEAR = 0.32;

/** Posts, bottom to top, measured off the sculptures; the head is where it hurts. */
interface Shape {
  posts: readonly { r: number; y0: number; y1: number; head: boolean }[];
}
export const BOSS_SHAPE: Shape = {
  posts: [
    { r: 0.95, y0: 0, y1: 2.35, head: false },
    { r: 0.85, y0: 2.35, y1: 3.75, head: true },
  ],
};
export const MINION_SHAPE: Shape = {
  posts: [
    { r: 0.25, y0: 0, y1: 0.45, head: false },
    { r: 0.24, y0: 0.45, y1: 0.82, head: true },
  ],
};
/** What a hit up there is times the usual: less than on a person, as it is as big as a door. */
export const BOSS_HEAD = 1.5;
export const MINION_HEAD = 2;
/** And a knife from behind: it has its back to all of you but one, so that is no feat. A robot is a person here. */
export const BOSS_BACKSTAB = 1.5;

/**
 * What a whole shot from close by does to the boss's body, in tokens. Not what the gun does to people: that is about who
 * falls first, and here nothing falls for a minute, so what counts is what it does a second, reloads and all. By that
 * whatever costs coins does better than the free pistol: the SMG and the M4 for whoever holds the trigger down, the
 * shotgun for whoever dares stand under its fists, the sniper rifle for whoever finds its head.
 */
export const BOSS_HIT: Record<GunId, number> = {
  knife: 350_000,
  pistol: 130_000,
  revolver: 560_000,
  smg: 100_000,
  shotgun: 1_200_000,
  m4: 140_000,
  sniper: 1_300_000,
};

/** What a pellet does to a foe, before the whole shot is rounded: to the boss in tokens, to a robot in points. */
export function foeDamage(gun: Gun, kind: FoeKind, head: boolean, distance: number, behind = false): number {
  const usual = damageOf(gun, "body", distance);
  if (kind === "minion") return usual * (head ? MINION_HEAD : 1) * (behind ? BACKSTAB : 1);
  const close = BOSS_HIT[gun.id] / gun.pellets;
  return close * (usual / gun.damage) * (head ? BOSS_HEAD : 1) * (behind ? BOSS_BACKSTAB : 1);
}
/** What a whole shot with `gun` does to the boss from close by. */
export const bossShot = (gun: GunId, head: boolean): number =>
  Math.round(foeDamage(GUNS[gun], "boss", head, 0) * GUNS[gun].pellets);

/** One player's damage to the boss in this breakout, by weapon, in tokens. */
export type BossDamage = Partial<Record<GunId, number>>;
export const damageTotal = (byGun: BossDamage): number => Object.values(byGun).reduce((a, b) => a + b, 0);

/** Damage to the boss as people read it: "350K", "1.95M", "24.4M". */
export function bossSays(tokens: number): string {
  const n = Math.round(tokens / 5000) * 5000;
  if (n < 1e6) return n === 0 ? "0" : `${n / 1e3}K`;
  return n < 1e7 ? `${+(n / 1e6).toFixed(2)}M` : compact(n).replace(".0", "");
}

export const shapeOf = (kind: FoeKind): Shape => (kind === "boss" ? BOSS_SHAPE : MINION_SHAPE);

/** Where `ray` first meets a foe standing at (x, z), within `limit`; null when it goes by. */
export function castFoe(
  ray: Ray,
  foe: { kind: FoeKind; x: number; z: number },
  limit: number,
): { at: number; head: boolean } | null {
  let best: { at: number; head: boolean } | null = null;
  const [ox, oz] = [ray.x - foe.x, ray.z - foe.z];
  const a = ray.dx * ray.dx + ray.dz * ray.dz;
  const b = ox * ray.dx + oz * ray.dz;
  for (const { r, y0, y1, head } of shapeOf(foe.kind).posts) {
    const within = best?.at ?? limit;
    const c = ox * ox + oz * oz - r * r;
    if (a > 1e-12) {
      const root = b * b - a * c;
      if (root < 0) continue;
      const t = (-b - Math.sqrt(root)) / a;
      const y = ray.y + ray.dy * t;
      if (t > 0 && t < within && y >= y0 && y <= y1) {
        best = { at: t, head };
        continue;
      }
    }
    // Down onto the top of it, or up from below.
    if (ray.dy === 0) continue;
    const t = ((ray.dy < 0 ? y1 : y0) - ray.y) / ray.dy;
    if (t <= 0 || t >= within) continue;
    const [px, pz] = [ox + ray.dx * t, oz + ray.dz * t];
    if (px * px + pz * pz <= r * r) best = { at: t, head };
  }
  return best;
}

/** Whether a ray starts within the foe's trunk. */
function isInside(ray: Ray, foe: { kind: FoeKind; x: number; z: number }): boolean {
  const trunk = shapeOf(foe.kind).posts[0]!;
  return Math.hypot(ray.x - foe.x, ray.z - foe.z) < trunk.r && ray.y >= trunk.y0 && ray.y <= trunk.y1;
}

/**
 * Where a shot along `ray` hits a foe standing at (x, z), within `limit`: the server's word and the shooter's own
 * picture of it. Nothing hits one that is down or going in at its gate.
 */
export function shootFoe(
  ray: Ray,
  foe: { kind: FoeKind; act: FoeAct; x: number; z: number },
  limit: number,
): { at: number; head: boolean } | null {
  if (foe.act === "fall" || foe.act === "home") return null;
  // From inside it (nothing keeps one out) there is no missing it.
  return isInside(ray, foe) ? { at: 0, head: false } : castFoe(ray, foe, limit);
}

// MARK: Over the line

export type FoeKind = "boss" | "minion";
/**
 * What a foe is at. `rise`: coming up out of the gate. `fall`: a robot, done for. `reel`, `flee` and `home`: beaten, on
 * its way back, and going in at the gate. Append only: its place is on the wire.
 */
export const FOE_ACTS = ["walk", "rise", "slam", "volley", "fall", "reel", "flee", "home"] as const;
export type FoeAct = (typeof FOE_ACTS)[number];
/** No longer in the fight: nothing hurts it, and it hurts nobody. */
export const isLeaving = (act: FoeAct): boolean => act === "reel" || act === "flee" || act === "home";

/** A foe as everybody sees it, in every tick. Ids are their own, not players'. */
export interface SeenFoe {
  id: number;
  kind: FoeKind;
  x: number;
  z: number;
  yaw: number;
  act: FoeAct;
  /** How long it has been at that, ms. */
  since: number;
  /** What is left of its health, 0 to 1. */
  hp: number;
}

/** An orb thrown: told once. It goes straight on, so everyone can work out the rest (walls included) for themselves. */
export interface SeenOrb {
  id: number;
  kind: FoeKind;
  /** When it left (the server's clock), from where, and its way: tiles a second along each. */
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/** A breakout as everybody in the shooter is told of it: sent when something about it is new, not as its health goes. */
export interface Breakout {
  /** `soon`: the gate rattles; `on`; `over`: it was driven back, or went home. */
  phase: "soon" | "on" | "over";
  /** Who opened the gate. */
  by: number;
  /** Which boss (`BOSSES` in `raid.ts`), and what this week's ladder calls it ("Merge Conflict II"). */
  boss: string;
  name: string;
  emoji: string;
  /** What the raid had taken off it before it came out, 0 to `SOFTEN_MOST`. */
  softened: number;
  /** All the health it could have had; it came out with `1 - softened` of it. */
  hp: number;
  startsAt: number;
  /** `on`: when it has had enough. `over`: when everyone is back to the usual. */
  endsAt: number;
  /** `over`: whether the town won. */
  won: boolean | null;
  /** `over`: what each did to it, most first. */
  tally: BossTally;
  /** `over`: what that did in the raid; null until the town has said, and when it did nothing. */
  raid: RaidDent | null;
}
/** What a breakout took off the boss in the raid, and what it has left there, in tokens. 0 left: that finished it. */
export interface RaidDent {
  off: number;
  left: number;
}
/** What each did to the boss, in tokens. */
export type BossTally = { id: number; damage: number }[];

/** What the rest of the town hears of it, for the box at the side. */
export interface BreakoutNews {
  phase: Breakout["phase"];
  by: string;
  boss: string;
  name: string;
  emoji: string;
  startsAt: number;
  won: boolean | null;
}

/** What the arena is told of the raid when a gate is opened: whose turn it is, and how the town has done. */
export interface RaidStanding {
  boss: string;
  name: string;
  emoji: string;
  /** How much of its rung's health is gone, 0 to 1. */
  share: number;
}
