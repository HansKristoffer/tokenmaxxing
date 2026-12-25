/** Lines of fire: what a bullet meets first, of the town and of a person. */
import { TALL, tallOf } from "./body.ts";
import type { Zone } from "./guns.ts";
import type { Solid, Solids, Stuff } from "./solids.ts";

export interface Ray {
  x: number;
  y: number;
  z: number;
  /** The way it goes; one long. */
  dx: number;
  dy: number;
  dz: number;
}

export interface Hit {
  /** How far along the ray. */
  at: number;
  stuff: Stuff;
}

/** The way a yaw and a pitch look, pitch up. */
export function lookOf(yaw: number, pitch: number): [number, number, number] {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
}

/** The first thing in town `ray` meets within `reach`: a solid, the ground, or nothing. */
export function castTown(ray: Ray, solids: Solids, reach: number): Hit | null {
  let best: Hit | null = null;
  let limit = reach;
  if (ray.dy < 0) {
    const t = -ray.y / ray.dy;
    if (t >= 0 && t < limit) {
      limit = t;
      best = { at: t, stuff: "dirt" };
    }
  }
  // Tile by tile along the line, so only what it passes is looked at.
  let tx = Math.floor(ray.x);
  let tz = Math.floor(ray.z);
  const sx = ray.dx > 0 ? 1 : -1;
  const sz = ray.dz > 0 ? 1 : -1;
  const perX = ray.dx === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / ray.dx);
  const perZ = ray.dz === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / ray.dz);
  let nextX = ray.dx === 0 ? Number.POSITIVE_INFINITY : (ray.dx > 0 ? tx + 1 - ray.x : ray.x - tx) * perX;
  let nextZ = ray.dz === 0 ? Number.POSITIVE_INFINITY : (ray.dz > 0 ? tz + 1 - ray.z : ray.z - tz) * perZ;
  for (let from = 0; from < limit;) {
    for (const s of solids.at(tx, tz)) {
      if (s.clip) continue;
      const at = castSolid(ray, s, limit);
      if (at !== null) {
        best = { at, stuff: s.stuff };
        limit = at;
      }
    }
    if (nextX < nextZ) {
      from = nextX;
      nextX += perX;
      tx += sx;
    } else {
      from = nextZ;
      nextZ += perZ;
      tz += sz;
    }
    if (from === Number.POSITIVE_INFINITY) break;
  }
  return best;
}

function castSolid(ray: Ray, s: Solid, limit: number): number | null {
  if (s.r === undefined) return castBox(ray, s, limit);
  return castPost(ray, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.r, s.y0, s.y1, limit);
}

function castBox(ray: Ray, s: Solid, limit: number): number | null {
  let near = 0;
  let far = limit;
  let isOutside = false;
  const o = [ray.x, ray.y, ray.z];
  const d = [ray.dx, ray.dy, ray.dz];
  const lo = [s.x0, s.y0, s.z0];
  const hi = [s.x1, s.y1, s.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]!) < 1e-9) {
      if (o[i]! < lo[i]! || o[i]! > hi[i]!) return null;
      continue;
    }
    let a = (lo[i]! - o[i]!) / d[i]!;
    let b = (hi[i]! - o[i]!) / d[i]!;
    if (a > b) [a, b] = [b, a];
    if (a > near) {
      near = a;
      isOutside = true;
    }
    far = Math.min(far, b);
    if (near > far) return null;
  }
  // Starting inside it, it is no obstacle: nobody shoots from inside a wall.
  return isOutside ? near : null;
}

/** How far off `ray` meets an upright post of radius `r` round (x, z), from outside it: its side, or down onto its top. */
export function castPost(
  ray: Ray,
  x: number,
  z: number,
  r: number,
  y0: number,
  y1: number,
  limit: number,
): number | null {
  const [ox, oz] = [ray.x - x, ray.z - z];
  const a = ray.dx * ray.dx + ray.dz * ray.dz;
  const b = ox * ray.dx + oz * ray.dz;
  const c = ox * ox + oz * oz - r * r;
  if (a > 1e-12) {
    const root = b * b - a * c;
    if (root < 0) return null;
    const t = (-b - Math.sqrt(root)) / a;
    const y = ray.y + ray.dy * t;
    if (t > 0 && t < limit && y >= y0 && y <= y1) return t;
  }
  if (ray.dy < 0) {
    const t = (y1 - ray.y) / ray.dy;
    if (t > 0 && t < limit) {
      const [px, pz] = [ox + ray.dx * t, oz + ray.dz * t];
      if (px * px + pz * pz <= r * r) return t;
    }
  }
  return null;
}

/** Somebody as a target: their feet, and how far they are ducked. */
export interface Target {
  x: number;
  y: number;
  z: number;
  duck: number;
}

/** A head is a ball, chest and legs two posts under it: as big as the voxel people are drawn, and a hair over. */
const HEAD_R = 0.205;
const HEAD_AT = 0.945;
const CHEST_R = 0.24;
const CHEST_TOP = 0.78;
const HIPS = 0.4;
const LEGS_R = 0.2;

/** Where on `t` the ray lands first, and how far off, within `limit`. */
export function castPerson(ray: Ray, t: Target, limit: number): { at: number; zone: Zone } | null {
  const k = tallOf(t.duck) / TALL;
  let best: { at: number; zone: Zone } | null = null;
  const take = (at: number | null, zone: Zone) => {
    if (at !== null && at < (best?.at ?? limit)) best = { at, zone };
  };
  take(castBall(ray, t.x, t.y + HEAD_AT * k, t.z, HEAD_R), "head");
  const trunk = (r: number, y0: number, y1: number) =>
    castPost(ray, t.x, t.z, r, t.y + y0 * k, t.y + y1 * k, limit);
  take(trunk(CHEST_R, HIPS, CHEST_TOP), "body");
  take(trunk(LEGS_R, 0, HIPS), "leg");
  return best;
}

function castBall(ray: Ray, x: number, y: number, z: number, r: number): number | null {
  const [ox, oy, oz] = [ray.x - x, ray.y - y, ray.z - z];
  const b = ox * ray.dx + oy * ray.dy + oz * ray.dz;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const root = b * b - c;
  if (root < 0) return null;
  const at = -b - Math.sqrt(root);
  return at > 0 ? at : null;
}

/** Whether (a) can see (b) past the town. */
export function canSee(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  solids: Solids,
): boolean {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (far < 0.01) return true;
  const hit = castTown({ ...a, dx: dx / far, dy: dy / far, dz: dz / far }, solids, far);
  return hit === null || hit.at >= far - 0.05;
}
