/**
 * Every car in town as last heard of (`cars` and the town's snapshot), and where each is a moment ago: a short buffer
 * of what arrived, when it arrived, so the cars of others move smoothly however unevenly the word of them comes.
 */
import { type Car, type CarReport, readCars } from "@tokenmaxxing/core/cars.ts";
import { TICK_MS } from "@tokenmaxxing/core/world.ts";
import { angleDelta, approach, turnToward } from "../render3d/people/motion.ts";

export const fleet = new Map<number, Car>();
/** When each car's horn was last heard (epoch ms). */
export const honked = new Map<number, number>();

/**
 * How far behind the latest word the others are shown, ms: one tick. With `followSample` this is as close to now as
 * a line that wavers by tens of ms stays smooth.
 */
export const BEHIND_MS = TICK_MS;
/** How fast what is shown is pulled to what the buffer says: it goes on at its own speed meanwhile. */
const SMOOTH_MS = 120;
/** A report later than this is made up for by carrying on as the car was going, for so long and no longer. */
export const EXTRAPOLATE_MS = 250;
/** Heard of after longer than this, the car was standing: it moves from where it stood over the last tick. */
const QUIET_MS = TICK_MS * 2.5;
/** Further than this between two words nobody drove: it was put there. */
export const JUMPED = 4;
const KEPT = 12;

export interface Sample extends CarReport {
  t: number;
}

const turnTo = (a: number, b: number, k: number): number => a + angleDelta(a, b) * k;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** How much of a word's lateness is believed: the town sends on a steady beat, and the rest is the line's. */
const TRUST = 0.15;

/** When a word that came at `arrived` was said: on the town's beat since the one before, leaning towards what was seen. */
function onBeat(last: number, arrived: number): number {
  const beat = last + Math.max(1, Math.round((arrived - last) / TICK_MS)) * TICK_MS;
  return beat + (arrived - beat) * TRUST;
}

/** Takes `next` into a car's buffer. */
export function push(past: Sample[], next: Sample): void {
  const last = past.at(-1);
  if (last) {
    if (Math.hypot(next.x - last.x, next.y - last.y) > JUMPED) past.length = 0;
    else if (next.t - last.t > QUIET_MS) past.push({ ...last, t: next.t - TICK_MS, speed: 0 });
    else next = { ...next, t: onBeat(last.t, next.t) };
  }
  past.push(next);
  while (past.length > KEPT) past.shift();
}

/** Where the car was at `at`: between two words, or a little past the last as it was going. */
export function sampleAt(past: readonly Sample[], at: number): CarReport {
  let i = past.length - 1;
  while (i > 0 && past[i]!.t > at) i--;
  const a = past[i]!;
  const b = past[i + 1];
  if (b) {
    const k = Math.min(1, Math.max(0, (at - a.t) / Math.max(1, b.t - a.t)));
    return {
      x: mix(a.x, b.x, k),
      y: mix(a.y, b.y, k),
      a: turnTo(a.a, b.a, k),
      speed: mix(a.speed, b.speed, k),
      steer: mix(a.steer, b.steer, k),
      flags: b.flags,
    };
  }
  const before = past[i - 1];
  const late = Math.min(EXTRAPOLATE_MS, Math.max(0, at - a.t));
  if (!before || late === 0 || a.speed === 0) return a;
  // By how it really moved, so a slide carries on sideways, and no faster than it said it was going.
  const span = Math.max(TICK_MS / 2, a.t - before.t);
  const moved = Math.hypot(a.x - before.x, a.y - before.y);
  const share = Math.min(late / span, moved > 0 ? (Math.abs(a.speed) * late) / 1000 / moved : 0);
  return {
    ...a,
    x: a.x + (a.x - before.x) * share,
    y: a.y + (a.y - before.y) * share,
    a: turnTo(a.a, before.a, -Math.min(1, late / span)),
  };
}

/**
 * What to show `dtMs` after showing `was`, the buffer now saying `at`: on by its speed, and pulled towards that. The
 * word of a car comes in uneven steps (two reports in one tick, none in the next), which this irons out.
 */
export function followSample(was: CarReport, at: CarReport, dtMs: number): CarReport {
  if (Math.hypot(at.x - was.x, at.y - was.y) > JUMPED) return at;
  const on = (at.speed * dtMs) / 1000;
  return {
    ...at,
    x: approach(was.x + Math.cos(at.a) * on, at.x, dtMs, SMOOTH_MS),
    y: approach(was.y + Math.sin(at.a) * on, at.y, dtMs, SMOOTH_MS),
    a: turnToward(was.a, at.a, dtMs, SMOOTH_MS / 2),
  };
}

const tracks = new Map<number, Sample[]>();
/** What each was last shown as, and when. */
const shown = new Map<number, { t: number; pose: CarReport }>();
/** Not shown for longer than this, it starts from where the buffer has it. */
const UNSEEN_MS = 300;

const sampleOf = ({ x, y, a, speed, steer, flags }: CarReport, t: number): Sample => ({
  t,
  x,
  y,
  a,
  speed,
  steer,
  flags,
});

/** Where to show car `id` at `now` (the frame clock), asked once a frame; null for one not heard of. */
export function shownAt(id: number, now: number): CarReport | null {
  const past = tracks.get(id);
  if (!past?.length) return null;
  const at = sampleAt(past, now - BEHIND_MS);
  const was = shown.get(id);
  const pose = was && now - was.t < UNSEEN_MS ? followSample(was.pose, at, now - was.t) : at;
  shown.set(id, { t: now, pose });
  return pose;
}

export function applyCars(wire: string, now = performance.now()): void {
  const { cars, gone } = readCars(wire);
  for (const news of cars) {
    const car = fleet.get(news.id);
    if (car) Object.assign(car, news);
    // Only a whole car can be new; anything else is of one not heard of yet.
    else if (news.model !== undefined) fleet.set(news.id, news as Car);
    else continue;
    let past = tracks.get(news.id);
    if (!past) {
      past = [];
      tracks.set(news.id, past);
    }
    push(past, sampleOf(news, now));
  }
  for (const id of gone) {
    fleet.delete(id);
    tracks.delete(id);
    shown.delete(id);
    honked.delete(id);
  }
}

/** A car as the server's answer gives it: who sits where, before the next tick says it. */
export function takeCarNews(car: Car, now = performance.now()): void {
  fleet.set(car.id, car);
  tracks.set(car.id, [sampleOf(car, now)]);
  shown.delete(car.id);
}

/** Puts a car down here at once: where I left it, before the server's word of that. */
export function place(id: number, at: CarReport, now = performance.now()): void {
  const car = fleet.get(id);
  if (!car) return;
  Object.assign(car, at);
  tracks.set(id, [sampleOf(at, now)]);
  shown.delete(id);
}

/** The town's snapshot: these cars and no others (none outside town). */
export function loadCars(wire: string): void {
  fleet.clear();
  tracks.clear();
  shown.clear();
  applyCars(wire);
}

export function applyHorn(id: number): void {
  honked.set(id, Date.now());
}
