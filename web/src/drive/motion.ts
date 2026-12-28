/**
 * The pure sums of the picture of a car: what its body does as it speeds up and turns, how a bycykel or a motorcycle is
 * leant into it, a correction eased away, the tiles a parked car covers, and somebody out of the way of one, moving or
 * parked. No state of the game, so it is tested.
 */
import {
  type CarBuild,
  type CarModel,
  type CarReport,
  onTwoWheels,
  STANDS,
  STEP_OUT_SPEED,
  TILE_SPILL,
} from "@tokenmaxxing/core/cars.ts";
import { clamp } from "hanzio";
import { BODY } from "../game/stroll.ts";
import { angleDelta, approach } from "../render3d/people/motion.ts";

/** How far the body leans and dives at most, radians, per tile a second every second, and how fast it follows. */
const LEAN_MOST = 0.09;
const LEAN_PER = 0.0045;
const DIVE_MOST = 0.07;
const DIVE_PER = 0.0028;
const BODY_MS = 110;

export interface Sway {
  lean: number;
  dive: number;
  speed: number;
  a: number;
  /** On two wheels: how fast it is falling over, and its nose coming up, radians a second. */
  falling?: number;
  rearing?: number;
}

/** The body after `dtMs`, from how the speed and heading changed since the last frame. */
export function sway(was: Sway, speed: number, a: number, dtMs: number): Sway {
  if (dtMs <= 0) return was;
  const s = 1000 / dtMs;
  const gain = (speed - was.speed) * s;
  const turn = angleDelta(was.a, a) * s;
  // Thrown outwards: turning right (`a` growing) rolls the roof left.
  const lean = clamp(-speed * turn * LEAN_PER, -LEAN_MOST, LEAN_MOST);
  const dive = clamp(-gain * DIVE_PER, -DIVE_MOST, DIVE_MOST);
  return {
    lean: approach(was.lean, lean, dtMs, BODY_MS),
    dive: approach(was.dive, dive, dtMs, BODY_MS),
    speed,
    a,
  };
}

/** How far over one goes at most, radians. A bycykel has somebody's shopping on the back. */
const OVER: Partial<Record<CarBuild, number>> = { bicycle: 0.36, moped: 0.5, motorcycle: 0.6 };
/** The gravity leant against, tiles a second every second. The town corners at several times the real one. */
const GRAVITY = 26;
/** How hard it corners at full lock (`drive.ts`, near enough for a picture): by its length when slow, its grip when fast. */
const TIGHT = 0.5;
const HOLDS = 12;
const HOLDS_GRIP = 18;
/** What pulls harder than this (tiles a second, every second) lifts its nose, so much per what is over it, to here. */
const REARS_FROM = 10;
const REARS_PER = 0.066;
const REARS_MOST = 0.35;
/** How quickly it falls in and picks up again, and its nose up and down, per second. */
const FALL = 14;
const REAR = 8;

/** A weight on a spring with no bounce in it, on its way to `goal`: where it is `dtS` on, and how fast it still moves. */
function settle(at: number, pace: number, goal: number, dtS: number, stiff: number): [number, number] {
  const off = at - goal;
  const push = pace + stiff * off;
  const left = Math.exp(-stiff * dtS);
  return [goal + (off + push * dtS) * left, (pace - stiff * push * dtS) * left];
}

/** How hard `model` is pushed to its right in a turn, tiles a second every second. */
export const cornering = (model: CarModel, speed: number, steer: number): number =>
  steer * Math.min(speed ** 2 / (TIGHT + model.length * TIGHT), HOLDS + HOLDS_GRIP * model.grip);

/**
 * The same on two wheels: leant into the turn as far as it asks for, upright at walking pace and backwards, and a
 * motorcycle's nose up as it is given all of it. By where the handlebars are and not by how the heading changed: that
 * comes in fits for anybody but me, and it would shake.
 */
export function ride(
  was: Sway,
  now: Pick<CarReport, "speed" | "steer" | "a">,
  dtMs: number,
  model: CarModel,
): Sway {
  if (dtMs <= 0) return was;
  const { speed, steer, a } = now;
  const dtS = dtMs / 1000;
  const most = OVER[model.build] ?? 0;
  const rolling = clamp((speed - STANDS) / (STEP_OUT_SPEED - STANDS), 0, 1);
  const lean = rolling * most * Math.tanh(cornering(model, speed, steer) / GRAVITY / most);
  const gain = (speed - was.speed) / dtS;
  // Reports in fits make a gain no engine has.
  const over = Math.min(gain, model.pull) - REARS_FROM;
  const fork = model.build === "bicycle" ? 0 : clamp(-gain * DIVE_PER, 0, DIVE_MOST);
  const dive = over > 0 ? -Math.min(REARS_MOST, over * REARS_PER) : fork;
  const [leant, falling] = settle(was.lean, was.falling ?? 0, lean, dtS, FALL);
  const [nose, rearing] = settle(was.dive, was.rearing ?? 0, dive, dtS, REAR);
  return { lean: leant, dive: nose, speed, a, falling, rearing };
}

/** What `model`'s body does, on however many wheels. */
export const swayOf = (
  was: Sway,
  now: Pick<CarReport, "speed" | "steer" | "a">,
  dtMs: number,
  model: CarModel,
): Sway => (onTwoWheels(model) ? ride(was, now, dtMs, model) : sway(was, now.speed, now.a, dtMs));

/** Off by more than this (tiles) is being moved, not being a little wrong: no easing over it. */
const SNAP = 2.5;
/** How long a correction takes to fade out of the picture. */
const CORRECT_MS = 130;

export interface Slip {
  x: number;
  y: number;
  a: number;
}

/**
 * The server has the car somewhere else: how far the picture is still to be moved after jumping to `truth`, from
 * where it was drawn. Nothing when that is far: then it is simply there.
 */
export function slipOf(slip: Slip, from: Pick<CarReport, "x" | "y" | "a">, truth: typeof from): Slip {
  const next = {
    x: slip.x + from.x - truth.x,
    y: slip.y + from.y - truth.y,
    a: slip.a + angleDelta(truth.a, from.a),
  };
  return Math.hypot(next.x, next.y) > SNAP ? { x: 0, y: 0, a: 0 } : next;
}

export const fadeSlip = (slip: Slip, dtMs: number): Slip => ({
  x: approach(slip.x, 0, dtMs, CORRECT_MS),
  y: approach(slip.y, 0, dtMs, CORRECT_MS),
  a: approach(slip.a, 0, dtMs, CORRECT_MS),
});

export interface Box {
  x: number;
  y: number;
  a: number;
  length: number;
  width: number;
}

/** How far along and across a car the point (x, y) is, from its middle. */
export function inCar(
  car: Pick<Box, "x" | "y" | "a">,
  x: number,
  y: number,
): { along: number; across: number } {
  const cos = Math.cos(car.a);
  const sin = Math.sin(car.a);
  return {
    along: (x - car.x) * cos + (y - car.y) * sin,
    across: (y - car.y) * cos - (x - car.x) * sin,
  };
}

/** How far (x, y) is from a car's body, tiles. */
export function reachTo(car: Box, x: number, y: number): number {
  const { along, across } = inCar(car, x, y);
  return Math.hypot(
    Math.max(0, Math.abs(along) - car.length / 2),
    Math.max(0, Math.abs(across) - car.width / 2),
  );
}

/** Where somebody of `body` tiles' reach at (x, y) ends up once clear of `car`: the shortest way out of it. */
export function outOf(car: Box, x: number, y: number, body: number): [number, number] {
  const { along, across } = inCar(car, x, y);
  const [long, wide] = [car.length / 2, car.width / 2];
  // The nearest of the car to them, in its own directions.
  const [px, py] = [Math.max(-long, Math.min(long, along)), Math.max(-wide, Math.min(wide, across))];
  let [dx, dy] = [along - px, across - py];
  let far = Math.hypot(dx, dy);
  if (far >= body) return [x, y];
  if (far < 1e-6) {
    // Right inside it: out through the nearer side.
    if (long - Math.abs(along) < wide - Math.abs(across))
      [dx, dy, far] = [Math.sign(along) || 1, 0, -(long - Math.abs(along))];
    else [dx, dy, far] = [0, Math.sign(across) || 1, -(wide - Math.abs(across))];
  } else [dx, dy] = [dx / far, dy / far];
  const push = body - far;
  const [cos, sin] = [Math.cos(car.a), Math.sin(car.a)];
  return [x + (dx * cos - dy * sin) * push, y + (dx * sin + dy * cos) * push];
}

export const covers = (car: Box, tx: number, ty: number): boolean =>
  reachTo(car, tx + 0.5, ty + 0.5) < TILE_SPILL;

/** How far ahead of its nose it is moved from, in seconds of its going, and the room left beside it. */
const AHEAD_S = 0.35;
const BESIDE = 0.55;
const MOST_ASIDE = 1.2;
/** The same of something no wider than this: one lets a bycykel by with half a step, as it gets there. */
const SLIM = 0.6;
const SLIM_AHEAD_S = 0.2;
const SLIM_BESIDE = 0.3;

/**
 * Where somebody standing at (x, y) goes to be out of the way of `cars`, how far from where they stand: well to the side
 * of one that is coming, and just out of the body of one that has stopped on them.
 */
export function asideOf(x: number, y: number, cars: Iterable<Box & { speed: number }>): [number, number] {
  let dx = 0;
  let dy = 0;
  for (const car of cars) {
    const speed = Math.abs(car.speed);
    if (speed < STANDS) {
      const [ox, oy] = outOf(car, x + dx, y + dy, BODY);
      [dx, dy] = [ox - x, oy - y];
      continue;
    }
    const { along, across } = inCar(car, x, y);
    const ahead = along * Math.sign(car.speed);
    const [soon, beside] = car.width > SLIM ? [AHEAD_S, BESIDE] : [SLIM_AHEAD_S, SLIM_BESIDE];
    const clear = car.width / 2 + beside;
    if (ahead < -car.length / 2 - 0.2 || ahead > car.length / 2 + speed * soon) continue;
    if (Math.abs(across) >= clear) continue;
    const side = across < 0 ? -1 : 1;
    const push = Math.min(MOST_ASIDE, clear - Math.abs(across)) * side;
    dx -= Math.sin(car.a) * push;
    dy += Math.cos(car.a) * push;
  }
  const far = Math.hypot(dx, dy);
  return far > MOST_ASIDE ? [(dx / far) * MOST_ASIDE, (dy / far) * MOST_ASIDE] : [dx, dy];
}
