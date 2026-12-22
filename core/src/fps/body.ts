/**
 * A body in the shooter: where it is, how it moves, what it walks into. One call is one tick, the same on the server
 * that decides and in the client that shows it to you before the server has heard: only plain arithmetic, so both get
 * the same numbers. A person is a post `RADIUS` round and `TALL` high.
 */
import type { Solid, Solids } from "./solids.ts";

/** Ticks a second: every command a client sends is one of these long. */
export const TICK_RATE = 60;
export const TICK = 1 / TICK_RATE;
export const ticksOf = (ms: number): number => Math.round((ms * TICK_RATE) / 1000);

export const RADIUS = 0.24;
export const TALL = 1.13;
export const DUCKED = 0.78;
/** Where the eyes are, standing and ducked. */
export const EYE = 1;
export const EYE_DUCKED = 0.66;

/** Tiles a second. */
export const RUN = 4.3;
export const SPRINT = 5.9;
export const DUCK_WALK = 2.1;
/** Speed while aiming down a sight, times the rest. */
export const AIM_PACE = 0.62;
const JUMP = 4.15;
const GRAVITY = 14.5;
const FRICTION = 9;
const STOP = 1.6;
const ACCEL = 12;
const AIR_ACCEL = 3.2;
/** What a foot steps up onto without a jump, and what it still finds at the end of one. */
const STEP = 0.24;
const AIR_STEP = 0.16;
/** Seconds it takes to duck, or to get up. */
const DUCK_TIME = 0.13;
/** Hit, you stagger: this much of your speed is left, for `STAGGER` ticks. */
export const STAGGER_PACE = 0.62;
export const STAGGER = ticksOf(260);

/** What is held down, as bits: a command's `keys`. */
export const KEY = {
  forward: 1,
  back: 2,
  left: 4,
  right: 8,
  jump: 16,
  duck: 32,
  sprint: 64,
  fire: 128,
  aim: 256,
  reload: 512,
} as const;

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 0 standing, 1 ducked. */
  duck: number;
  onGround: boolean;
  sprinting: boolean;
  /** Ticks of staggering left. */
  stagger: number;
  /** The jump key was already down: holding it is one jump. */
  jumpHeld: boolean;
}

export const newBody = (x: number, z: number): Body => ({
  x,
  y: 0,
  z,
  vx: 0,
  vy: 0,
  vz: 0,
  duck: 0,
  onGround: true,
  sprinting: false,
  stagger: 0,
  jumpHeld: false,
});

export const tallOf = (duck: number): number => TALL + (DUCKED - TALL) * duck;
export const eyeOf = (duck: number): number => EYE + (EYE_DUCKED - EYE) * duck;

/** The way a yaw looks, on the ground: 0 is down the map (+z), a quarter turn to the left of that +x. */
export const forwardOf = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)];

export interface Wish {
  keys: number;
  yaw: number;
  /** What the gun in hand does to one's speed. */
  pace: number;
  /** Aiming, 0 to 1. */
  aim: number;
  /** Shooting or reloading: no sprinting meanwhile. */
  busy: boolean;
}

/** One tick of moving. Changes `b`. */
export function moveBody(b: Body, w: Wish, solids: Solids): void {
  const { keys } = w;
  const has = (k: number) => (keys & k) !== 0;
  const ahead = (has(KEY.forward) ? 1 : 0) - (has(KEY.back) ? 1 : 0);
  // To the right, as you look: a quarter turn clockwise from ahead.
  const side = (has(KEY.right) ? 1 : 0) - (has(KEY.left) ? 1 : 0);

  // Down at once, up only where there is room for a head.
  const wantsDuck = has(KEY.duck) || (b.duck > 0 && !hasHeadroom(b, solids));
  b.duck = Math.min(1, Math.max(0, b.duck + (wantsDuck ? 1 : -1) * (TICK / DUCK_TIME)));

  b.sprinting = has(KEY.sprint) && ahead > 0 && b.duck < 0.3 && w.aim < 0.2 && !w.busy;
  let speed = b.sprinting ? SPRINT : RUN;
  speed += (DUCK_WALK - speed) * (b.onGround ? b.duck : 0);
  speed *= w.pace * (1 - (1 - AIM_PACE) * w.aim);
  if (b.stagger > 0) {
    b.stagger--;
    speed *= STAGGER_PACE;
  }

  const [fx, fz] = forwardOf(w.yaw);
  let wx = fx * ahead - fz * side;
  let wz = fz * ahead + fx * side;
  const long = Math.sqrt(wx * wx + wz * wz);
  if (long > 0) {
    wx /= long;
    wz /= long;
  } else speed = 0;

  if (b.onGround) {
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (v > 0) {
      const left = Math.max(0, v - Math.max(v, STOP) * FRICTION * TICK) / v;
      b.vx *= left;
      b.vz *= left;
    }
  }
  const gain = speed - (b.vx * wx + b.vz * wz);
  if (gain > 0) {
    const by = Math.min(gain, (b.onGround ? ACCEL : AIR_ACCEL) * speed * TICK);
    b.vx += wx * by;
    b.vz += wz * by;
  }

  const jump = has(KEY.jump);
  if (jump && !b.jumpHeld && b.onGround) {
    b.vy = JUMP;
    b.onGround = false;
  }
  b.jumpHeld = jump;

  slide(b, solids);
  fall(b, solids);
}

/** Moves along the ground, sliding off whatever is in the way. */
function slide(b: Body, solids: Solids): void {
  b.x += b.vx * TICK;
  b.z += b.vz * TICK;
  const top = b.y + tallOf(b.duck);
  // A push out of one thing may be a push into the next: a corner takes two goes.
  for (let pass = 0; pass < 3; pass++) {
    let clear = true;
    eachNear(b.x, b.z, RADIUS, solids, (s) => {
      if (s.y0 >= top || s.y1 <= b.y + (b.onGround ? STEP : AIR_STEP)) return;
      const out = pushOut(b.x, b.z, RADIUS, s);
      if (!out) return;
      clear = false;
      b.x += out[0];
      b.z += out[1];
      // What went into the wall is gone; what went along it stays.
      const n = Math.sqrt(out[0] * out[0] + out[1] * out[1]);
      if (n < 1e-9) return;
      const into = (b.vx * out[0] + b.vz * out[1]) / n;
      if (into < 0) {
        b.vx -= (into * out[0]) / n;
        b.vz -= (into * out[1]) / n;
      }
    });
    if (clear) break;
  }
  const g = solids.ground;
  b.x = Math.min(g.x1 - RADIUS, Math.max(g.x0 + RADIUS, b.x));
  b.z = Math.min(g.z1 - RADIUS, Math.max(g.z0 + RADIUS, b.z));
}

/** Up and down: a jump, a drop off a wall, a step up onto a kerb. */
function fall(b: Body, solids: Solids): void {
  b.vy -= GRAVITY * TICK;
  const wasOnGround = b.onGround;
  const y = b.y + b.vy * TICK;
  const tall = tallOf(b.duck);
  // The highest thing underfoot, and the lowest overhead. A foot counts a little inside the body's own edge, or
  // brushing a wall would be standing on it.
  let floor = 0;
  let roof = Number.POSITIVE_INFINITY;
  eachNear(b.x, b.z, RADIUS * 0.8, solids, (s) => {
    if (s.clip || !touches(b.x, b.z, RADIUS * 0.8, s)) return;
    if (s.y1 <= b.y + (b.onGround ? STEP : AIR_STEP) + 0.001) floor = Math.max(floor, s.y1);
    else if (s.y0 >= b.y + tall - 0.02) roof = Math.min(roof, s.y0);
  });
  if (y <= floor || (wasOnGround && b.vy <= 0 && b.y - floor <= STEP)) {
    b.y = floor;
    b.vy = 0;
    b.onGround = true;
    return;
  }
  b.onGround = false;
  b.y = y;
  if (b.y + tall > roof) {
    b.y = roof - tall;
    b.vy = Math.min(0, b.vy);
  }
}

function hasHeadroom(b: Body, solids: Solids): boolean {
  let ok = true;
  eachNear(b.x, b.z, RADIUS, solids, (s) => {
    if (s.y0 > b.y + 0.1 && s.y0 < b.y + TALL && !s.clip && touches(b.x, b.z, RADIUS, s)) ok = false;
  });
  return ok;
}

/** Every solid that may be within `r` of (x, z). One that lies over several tiles may come more than once. */
function eachNear(x: number, z: number, r: number, solids: Solids, fn: (s: Solid) => void): void {
  for (let tz = Math.floor(z - r); tz <= Math.floor(z + r); tz++)
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) for (const s of solids.at(tx, tz)) fn(s);
}

function touches(x: number, z: number, r: number, s: Solid): boolean {
  if (s.r !== undefined) {
    const [dx, dz] = [x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2];
    return dx * dx + dz * dz < (r + s.r) * (r + s.r);
  }
  const dx = x - Math.min(s.x1, Math.max(s.x0, x));
  const dz = z - Math.min(s.z1, Math.max(s.z0, z));
  return dx * dx + dz * dz < r * r;
}

/** The shortest way out of `s` for a post of radius `r` at (x, z), or null when it isn't in it. */
function pushOut(x: number, z: number, r: number, s: Solid): [number, number] | null {
  if (s.r !== undefined) {
    const [dx, dz] = [x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2];
    const d = Math.sqrt(dx * dx + dz * dz);
    const deep = r + s.r - d;
    if (deep <= 0) return null;
    return d > 1e-6 ? [(dx / d) * deep, (dz / d) * deep] : [deep, 0];
  }
  const nx = Math.min(s.x1, Math.max(s.x0, x));
  const nz = Math.min(s.z1, Math.max(s.z0, z));
  const [dx, dz] = [x - nx, z - nz];
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return [(dx / d) * (r - d), (dz / d) * (r - d)];
  }
  // Right inside: out by the nearest side.
  const sides: [number, number, number][] = [
    [x - s.x0 + r, -1, 0],
    [s.x1 - x + r, 1, 0],
    [z - s.z0 + r, 0, -1],
    [s.z1 - z + r, 0, 1],
  ];
  const [by, ux, uz] = sides.reduce((a, c) => (c[0] < a[0] ? c : a));
  return [ux * by, uz * by];
}

/** Whether somebody could stand at (x, z), on the ground, with nothing in them. */
export function isClear(x: number, z: number, solids: Solids, r = RADIUS + 0.05): boolean {
  const g = solids.ground;
  if (x < g.x0 + r || x > g.x1 - r || z < g.z0 + r || z > g.z1 - r) return false;
  let ok = true;
  eachNear(x, z, r, solids, (s) => {
    if (s.y0 < TALL && s.y1 > 0.02 && touches(x, z, r, s)) ok = false;
  });
  return ok;
}
