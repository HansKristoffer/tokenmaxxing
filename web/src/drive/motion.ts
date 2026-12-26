/**
 * The pure sums of the picture of a car: what its body does as it speeds up and turns, a correction eased away, the
 * tiles a parked car covers, and somebody out of the way of one, moving or parked. No state of the game, so it is tested.
 */
import { type CarReport, STANDS, TILE_SPILL } from "@tokenmaxxing/core/cars.ts";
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
    const clear = car.width / 2 + BESIDE;
    if (ahead < -car.length / 2 - 0.2 || ahead > car.length / 2 + speed * AHEAD_S) continue;
    if (Math.abs(across) >= clear) continue;
    const side = across < 0 ? -1 : 1;
    const push = Math.min(MOST_ASIDE, clear - Math.abs(across)) * side;
    dx -= Math.sin(car.a) * push;
    dy += Math.cos(car.a) * push;
  }
  const far = Math.hypot(dx, dy);
  return far > MOST_ASIDE ? [(dx / far) * MOST_ASIDE, (dy / far) * MOST_ASIDE] : [dx, dy];
}
