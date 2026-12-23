/**
 * Street life: small things in town that run on the world's clock (Copenhagen) and nothing else, so
 * every client sees them in the same place without the server keeping any state. The paperboy at
 * 07:00, the pølsevogn from 11 to 14, and the build snail crossing the square all day.
 */
import { lerp, normalize } from "hanzio";
import { type GameMap, stepOf } from "./maps.ts";
import { COBBLE, CROSSING, ROAD } from "./old-town.ts";
import { worldWall } from "./range.ts";
import { AVENUE } from "./town-plan.ts";
import { DIRS, type Facing } from "./world.ts";

/** Minutes since midnight on the world's clock, with the seconds as a fraction (0 to 1440). */
export function clockMinutes(ms: number): number {
  const { hour, minute, second } = worldWall(ms);
  return hour * 60 + minute + (second + (ms % 1000) / 1000) / 60;
}

/** `HH:MM` or `HH:MM:SS` as minutes since midnight; null for anything else. */
export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const [h, min, sec] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  return h < 24 && min < 60 && sec < 60 ? h * 60 + min + sec / 60 : null;
}

const facingTile = (x: number, y: number, facing: Facing): [number, number] => [
  x + DIRS[facing][0],
  y + DIRS[facing][1],
];

/** The hot dog cart: a rød pølse is on the house. How long it lasts, how much quicker you walk, and its hours. */
export const POLSE = {
  ms: 10 * 60_000,
  /** Step time is multiplied by this while it lasts: 0.8 is a quarter faster. */
  pace: 0.8,
  opens: 11 * 60,
  closes: 14 * 60,
} as const;

/** The cart's two tiles, on the square's east side with open paving all round it. Nobody walks through it. */
export const CART: readonly [number, number][] = [
  [16, 10],
  [17, 10],
];

export const isCart = (x: number, y: number): boolean => CART.some(([cx, cy]) => cx === x && cy === y);

export const facesCart = (x: number, y: number, facing: Facing): boolean =>
  isCart(...facingTile(x, y, facing));

export function cartOpen(ms: number): boolean {
  const m = clockMinutes(ms);
  return m >= POLSE.opens && m < POLSE.closes;
}

export const hasPolse = (until: number, now: number): boolean => until > now;

/** How much a step takes, times the usual: quicker with a pølse in you. */
export const stepPace = (polseUntil: number, now: number): number =>
  hasPolse(polseUntil, now) ? POLSE.pace : 1;

/** It leaves at 07:00 from the left of the square and reaches the goal flag at 17:00, along row `y`. */
export const SNAIL = { y: 13, from: 4, to: 14, leaves: 7 * 60, arrives: 17 * 60 } as const;

type SnailPhase = "queued" | "deploying" | "deployed";

/** Where the snail is (a fractional tile) and how its build is going, at `ms`. */
export function snailAt(ms: number): { x: number; y: number; phase: SnailPhase; progress: number } {
  const m = clockMinutes(ms);
  const progress = normalize(m, SNAIL.leaves, SNAIL.arrives);
  let phase: SnailPhase = "deployed";
  if (m < SNAIL.leaves) phase = "queued";
  else if (m < SNAIL.arrives) phase = "deploying";
  return { x: lerp(SNAIL.from, SNAIL.to, progress), y: SNAIL.y, phase, progress };
}

/** The tile the snail is on, for E. */
export const snailTile = (ms: number): [number, number] => {
  const s = snailAt(ms);
  return [Math.round(s.x), s.y];
};

/** When the paperboy sets off, and how fast he bikes (tiles a second). */
export const PAPER = { at: 7 * 60, tilesPerSecond: 4 } as const;

/** Where the paper lands for a door: on the grass beside its step. */
export const paperSpot = ([x, y]: readonly [number, number]): [number, number] => stepOf(x, y).right;

/** The paperboy's round: the tiles he rides over, in order, and how far along it he passes each door. */
export interface Round {
  way: readonly (readonly [number, number])[];
  /** By the door's tile, "x,y": the number of tiles ridden when he passes. */
  passes: ReadonlyMap<string, number>;
}

/** What a bike rides on. */
const RIDDEN = new Set([",", ":", COBBLE, ROAD, CROSSING]);

/**
 * The round in `map` (the town), past the step of every one of `doors`: in from the west along the avenue, always on
 * to the nearest door left, and out the way he came. A door he can't ride to gets no paper.
 */
export function paperRound(
  map: Pick<GameMap, "at" | "contains" | "width" | "x0" | "y0">,
  doors: readonly (readonly [number, number])[],
): Round {
  const slot = (x: number, y: number) => (y - map.y0) * map.width + (x - map.x0);
  const start: [number, number] = [AVENUE.from, AVENUE.y];
  const way: [number, number][] = [start];
  const passes = new Map<string, number>();
  const left = new Map(
    doors.map((d) => {
      const [x, y] = stepOf(...d).out;
      return [slot(x, y), d] as const;
    }),
  );
  const home = slot(...start);

  /** Rides on from the end of the way to the nearest tile `goal` holds; the tile, or null when there is no road to one. */
  const ride = (goal: (i: number) => boolean): number | null => {
    const [sx, sy] = way.at(-1)!;
    const from = slot(sx, sy);
    const prev = new Map<number, number>([[from, -1]]);
    const queue: [number, number][] = [[sx, sy]];
    for (let k = 0; k < queue.length; k++) {
      const [x, y] = queue[k]!;
      const i = slot(x, y);
      if (goal(i)) {
        const back: number[] = [];
        for (let j = i; j !== from; j = prev.get(j)!) back.push(j);
        for (const j of back.reverse())
          way.push([(j % map.width) + map.x0, Math.floor(j / map.width) + map.y0]);
        return i;
      }
      for (const [dx, dy] of Object.values(DIRS)) {
        const [nx, ny] = [x + dx, y + dy];
        const j = slot(nx, ny);
        if (prev.has(j) || !map.contains(nx, ny) || !RIDDEN.has(map.at(nx, ny))) continue;
        prev.set(j, i);
        queue.push([nx, ny]);
      }
    }
    return null;
  };

  while (left.size > 0) {
    const i = ride((j) => left.has(j));
    if (i === null) break;
    passes.set(left.get(i)!.join(","), way.length - 1);
    left.delete(i);
  }
  ride((j) => j === home);
  return { way, passes };
}

/** Where the paperboy is at minute `m` of the day and which way he looks, or null when he isn't out. */
export function paperboyAt(round: Round, m: number): { x: number; y: number; right: boolean } | null {
  const along = (m - PAPER.at) * PAPER.tilesPerSecond * 60;
  const i = Math.floor(along);
  const [a, b] = [round.way[i], round.way[i + 1]];
  if (!a || !b) return null;
  // Up and down a lane he keeps looking the way he last turned.
  let turn = i;
  while (turn > 0 && round.way[turn]![0] === round.way[turn + 1]![0]) turn--;
  const right = round.way[turn + 1]![0] >= round.way[turn]![0];
  return { x: lerp(a[0], b[0], along - i), y: lerp(a[1], b[1], along - i), right };
}

/** When the paper for a door lands: as the paperboy passes it. Null if his round never comes by. */
export function deliveredAt(round: Round, door: readonly [number, number]): number | null {
  const tiles = round.passes.get(door.join(","));
  return tiles === undefined ? null : PAPER.at + tiles / PAPER.tilesPerSecond / 60;
}
