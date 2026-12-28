/**
 * The camera behind and above whoever it follows, for walking the town at eye height and for driving. It swings in
 * behind as they go, orbits when dragged, and never goes through a wall or a roof: it pulls in, and when that brings
 * it too close it rises.
 */
import type { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import * as THREE from "three";
import { angleDelta, approach, turnToward } from "../people/motion.ts";
import { WALL_H } from "../rooms/walls.ts";
import type { Bounds } from "./rig.ts";
import type { Viewpoint } from "./stage3d.ts";

export interface ChaseTarget {
  x: number;
  z: number;
  /** Where it points, radians: 0 is +x, a quarter turn is +z. The camera swings round behind this. */
  a: number;
  /** World units a second: it swings only while there is some, and the lens widens at speed. */
  speed: number;
  /** The height the camera looks at. */
  eye: number;
  /** How far back it wants to be, and how far above `eye`. */
  distance: number;
  rise: number;
  /** How far ahead of the followed point it looks. */
  lead: number;
  /** Who is followed: a new one is come in behind at once. */
  id?: number;
  /** How smoothly the followed point moves, ms; `FOLLOW_MS` when not said (something fast is followed closer). */
  followMs?: number;
  /** Looks exactly where the target points, as from its own bonnet, unless dragged. */
  locked?: boolean;
  /** How far to the right of what it follows the camera stands: over the shoulder. */
  side?: number;
  /** How slowly it swings in behind, ms. */
  swingMs?: number;
  /** How much the lens opens, 0 to 1, when that is not the speed's to say. */
  wide?: number;
  /** Nearer than this it rises; `CLOSE` when not said. */
  close?: number;
  /** As low as it tilts, radians: indoors, so the open top of a room hardly shows. */
  lowest?: number;
}

/** Whether a ball of radius `r` at (x, y, z) is inside something. */
export type Obstructed = (x: number, y: number, z: number, r: number) => boolean;

const FOV = 55;
/** The lens opens this much more, from `WIDEN_FROM` units a second over the next `WIDEN_OVER`. */
const WIDEN = 16;
const WIDEN_FROM = 5.6;
const WIDEN_OVER = 9.8;
const NEAR = 0.1;
const FAR = 240;
/** How slowly it swings in behind (ms), and the speed below which it stays put. */
const SWING_MS = 550;
const SWING_SPEED = 0.5;
/** After a drag or a turn it leaves the view alone this long. */
const HELD_MS = 1500;
/** Radians a pixel of drag turns and tilts it. */
const ORBIT = 0.006;
/** How far it tilts, radians above level. */
const LOWEST = 0.02;
const HIGHEST = 1.35;
const ZOOM_STEP = 0.85;
const ZOOM_MIN = 0.55;
const ZOOM_MAX = 2.2;
/** How smoothly the followed point moves (not the figure), so the steps from tile to tile don't shake the view. */
const FOLLOW_MS = 110;
/** A point that moved further than this was put somewhere else: go there at once. */
const JUMPED = 6;
/** A change of what is followed (into a car, out of it) is glided over this long. */
const GLIDE_MS = 500;
/** As far up as looking past level goes, radians. */
const LOOK_UP = 0.8;
/** The size of the camera as walls see it, and how finely the way out to it is felt. */
const BODY = 0.25;
const FEEL = 0.2;
/** Closer than this and it rises for a clear view instead. */
const CLOSE = 2.4;
const TILT_STEP = 0.15;
/** It comes back out slowly, so a post passing behind doesn't pump the view. */
const OUT_MS = 400;
const TILT_MS = 160;
/** The turns tried for a clear start, the smallest first. */
const ASIDE = [0, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5].map((eighths) => (eighths * Math.PI) / 4);
/** The arm starts at no more than this height: under an arch the eye's own may be in the masonry. */
const ARM_FROM = 1.15;
const GROUND = 0.35;
/** A narrower window than this sees as much across as this one does. */
const WIDE_ENOUGH = 1.1;

/**
 * What stands in the way of the camera among the town's solids (`townSolids`), whose tiles are `offset` from the
 * world's units. Water stops people, not eyes.
 */
export function obstructedBy(solids: Solids, offset: readonly [number, number]): Obstructed {
  return (wx, y, wz, r) => {
    const x = wx - offset[0];
    const z = wz - offset[1];
    for (let tz = Math.floor(z - r); tz <= Math.floor(z + r); tz++)
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++)
        for (const s of solids.at(tx, tz)) {
          if (s.stuff === "water" || y < s.y0 - r || y > s.y1 + r) continue;
          const near = s.r
            ? Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) - s.r
            : Math.hypot(x - Math.max(s.x0, Math.min(s.x1, x)), z - Math.max(s.z0, Math.min(s.z1, z)));
          if (near < r) return true;
        }
    return false;
  };
}

/** How high what stands on a tile of a room goes: walls to the top, tall pieces to the head, the rest to the waist. */
export function heightOn(map: GameMap, x: number, y: number): number {
  const kind = map.kind(x, y);
  const edge = x === map.x0 || y === map.y0 || x === map.x0 + map.width - 1 || y === map.y0 + map.height - 1;
  if (kind.name === "wall" || (edge && !kind.walk) || kind.portal) return WALL_H;
  if (kind.walk) return 0;
  if (TALL.has(kind.name)) return 1.9;
  return kind.seat ? 0.7 : 1;
}
const TALL = new Set([
  "shelf",
  "jukebox",
  "hearth",
  "quest board",
  "hall of fame",
  "plaque",
  "bar tab",
  "board",
]);

/** A tile of a room's outer wall, or beyond it: nothing but wall from here to the edge of the map one way or another. */
export function isOuter(map: GameMap, tx: number, ty: number): boolean {
  if (!map.contains(tx, ty)) return true;
  return OUTWARD.some(([dx, dy]) => {
    for (let x = tx, y = ty; map.contains(x, y); x += dx, y += dy)
      if (heightOn(map, x, y) < WALL_H) return false;
    return true;
  });
}
const OUTWARD = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

/**
 * What stands in the way of the camera in a room, from its map as it is now (furniture put down counts at once).
 * `toTile` is the room's. The outer walls do not: with one at your back the camera steps out through it, and the room
 * lowers it (`outOf`), or it would hang over your head whenever you come in at a door.
 */
export function roomObstructed(map: GameMap, toTile: (x: number, z: number) => [number, number]): Obstructed {
  return (x, y, z, r) => {
    for (const [dx, dz] of CORNERS) {
      const [tx, ty] = toTile(x + dx * r, z + dz * r);
      const height = heightOn(map, tx, ty);
      if (height > 0 && y - r <= height && !isOuter(map, tx, ty)) return true;
    }
    return false;
  };
}
/** The walls start down this far before the camera is at them, world units. */
const WALL_NEAR = 0.7;

/** Out of which sides of a room the camera is, or nearly: what `RoomView.tick` lowers the walls by. */
export function outOf(at: { x: number; z: number }, b: Bounds, into: THREE.Vector3): THREE.Vector3 {
  const side = (v: number, min: number, max: number) =>
    v > max - WALL_NEAR ? 1 : v < min + WALL_NEAR ? -1 : 0;
  return into.set(side(at.x, b.minX, b.maxX), 0, side(at.z, b.minZ, b.maxZ));
}
const CORNERS = [
  [0, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

export class ChaseCamera implements Viewpoint {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1.6, NEAR, FAR);
  readonly focus = new THREE.Vector2();
  readonly viewShown = 14;
  readonly detailView = 14;
  readonly wholeRoom = true;
  private heading = 0;
  private tilt = 0;
  private reachScale = 1;
  private held = 0;
  /** Of a turn by Q or R, what is still to go. */
  private turning = 0;
  private back = false;
  private fresh = true;
  private followed: number | undefined;
  private readonly at = new THREE.Vector2();
  private reach = 0;
  private elevation = 0;
  private widen = 0;
  private side = 0;
  /** 1 at the start of a glide, to 0; where it glided from. */
  private glide = 0;
  private readonly fromAt = new THREE.Vector3();
  private readonly fromLook = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly toward = new THREE.Vector3();

  /** Where it looks (radians, as `ChaseTarget.a`), looking back aside: for turning keys into directions. */
  get yaw(): number {
    return this.heading;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
  }

  orbitBy(dx: number, dy: number): void {
    this.heading += dx * ORBIT;
    this.tilt = Math.max(-1, Math.min(1, this.tilt + dy * ORBIT));
    this.turning = 0;
    this.held = HELD_MS;
  }

  /** An eighth of a turn, the same way round the town view's Q and R go. */
  turn(step: 1 | -1): void {
    this.turning -= (step * Math.PI) / 4;
    this.held = HELD_MS;
  }

  /** Steps in (+) or out (-), or back to where it was (0). */
  zoom(step: number): void {
    this.reachScale =
      step === 0 ? 1 : Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.reachScale * ZOOM_STEP ** step));
  }

  lookBack(on: boolean): void {
    this.back = on;
  }

  /** The next update starts behind the target, with no gliding there. */
  snap(): void {
    this.fresh = true;
    this.turning = 0;
    this.tilt = 0;
    this.held = 0;
  }

  update(dtMs: number, target: ChaseTarget, obstructed: Obstructed, calm: boolean): void {
    const jump = this.fresh || Math.hypot(target.x - this.at.x, target.z - this.at.y) > JUMPED;
    const still = jump || calm;
    if (this.fresh || (target.id !== undefined && target.id !== this.followed)) this.heading = target.a;
    if (!this.fresh && !calm && target.id !== this.followed) {
      this.glide = 1;
      this.fromAt.copy(this.camera.position);
      this.fromLook.copy(this.look);
    }
    this.followed = target.id;
    this.held = Math.max(0, this.held - dtMs);

    const turn = still ? this.turning : this.turning - approach(this.turning, 0, dtMs, 90);
    this.heading += turn;
    this.turning -= turn;
    if (this.held === 0 && target.locked) this.heading = target.a;
    else if (this.held === 0 && target.speed > SWING_SPEED)
      this.heading = calm ? target.a : turnToward(this.heading, target.a, dtMs, target.swingMs ?? SWING_MS);
    this.heading = angleDelta(0, this.heading);

    if (still) this.at.set(target.x, target.z);
    else
      this.at.set(
        approach(this.at.x, target.x, dtMs, target.followMs ?? FOLLOW_MS),
        approach(this.at.y, target.z, dtMs, target.followMs ?? FOLLOW_MS),
      );

    const wanted = Math.hypot(target.distance, target.rise) * this.reachScale;
    const asked = Math.atan2(target.rise, target.distance) + this.tilt;
    const lowest = target.lowest ?? LOWEST;
    const tilt = Math.max(lowest, Math.min(HIGHEST, asked));
    const from = Math.min(target.eye, ARM_FROM);
    // Out of a door in town there is a house at one's back: start to one side of it, where there is room to see from.
    if (this.fresh && target.close !== undefined) {
      const isFree = (yaw: number) => {
        const [flat, up] = [Math.cos(tilt), Math.sin(tilt)];
        for (let d = FEEL; d <= wanted; d += FEEL)
          if (
            obstructed(
              target.x - Math.cos(yaw) * flat * d,
              from + (target.eye - from) * (d / wanted) + up * d,
              target.z - Math.sin(yaw) * flat * d,
              BODY,
            )
          )
            return false;
        return true;
      };
      this.heading += ASIDE.find((turn) => isFree(this.heading + turn)) ?? 0;
    }
    const yaw = this.heading + (this.back ? Math.PI : 0);
    const fx = Math.cos(yaw);
    const fz = Math.sin(yaw);
    // Over the shoulder, unless the shoulder is in a wall.
    const rx = -fz;
    const rz = fx;
    const shoulder = target.side ?? 0;
    const room = obstructed(this.at.x + rx * shoulder, from, this.at.y + rz * shoulder, BODY) ? 0 : shoulder;
    this.side = still ? room : approach(this.side, room, dtMs, TILT_MS);
    const cx = this.at.x + rx * this.side;
    const cz = this.at.y + rz * this.side;

    /** How far out along the arm at `e` radians of tilt the camera can be before it is in something. */
    const clear = (e: number): number => {
      const flat = Math.cos(e);
      const up = Math.sin(e);
      for (let d = FEEL; d <= wanted; d += FEEL) {
        const y = from + (target.eye - from) * (d / wanted) + up * d;
        if (obstructed(cx - fx * flat * d, y, cz - fz * flat * d, BODY)) return d - FEEL;
      }
      return wanted;
    };
    let elevation = tilt;
    let free = clear(tilt);
    const close = Math.min(target.close ?? CLOSE, wanted);
    // Too close: the first tilt upwards that sees from far enough, else whichever sees furthest.
    for (let e = tilt + TILT_STEP; free < close && e <= HIGHEST; e += TILT_STEP) {
      const d = clear(e);
      if (d > free) {
        free = d;
        elevation = e;
      }
    }

    // In at once, out slowly.
    this.reach = still || free < this.reach ? free : approach(this.reach, free, dtMs, OUT_MS);
    this.elevation = still ? elevation : approach(this.elevation, elevation, dtMs, TILT_MS);

    const flat = Math.cos(this.elevation);
    const up = Math.sin(this.elevation);
    const share = this.reach / wanted;
    const { camera } = this;
    camera.position.set(
      cx - fx * flat * this.reach,
      Math.max(GROUND, from + (target.eye - from) * share + up * this.reach),
      cz - fz * flat * this.reach,
    );
    // Pulled right in, it looks less far ahead, or the figure would drop out of the picture.
    const lead = target.lead * share;
    // Past the lowest it can tilt, it looks up instead.
    const above = Math.tan(Math.min(LOOK_UP, Math.max(0, lowest - asked))) * (this.reach + lead);
    this.look.set(cx + fx * lead, target.eye + above, cz + fz * lead);
    if (this.glide > 0) {
      this.glide = jump ? 0 : Math.max(0, this.glide - dtMs / GLIDE_MS);
      const k = this.glide * this.glide * (3 - 2 * this.glide);
      camera.position.lerp(this.fromAt, k);
      this.look.lerp(this.fromLook, k);
    }
    camera.lookAt(this.look);

    const fast = target.wide ?? Math.max(0, Math.min(1, (target.speed - WIDEN_FROM) / WIDEN_OVER));
    this.widen = still ? fast : approach(this.widen, fast, dtMs, 300);
    const narrow = Math.max(1, WIDE_ENOUGH / camera.aspect);
    camera.fov =
      (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV + WIDEN * this.widen) / 2) * narrow) * 180) /
      Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.focus.set(camera.position.x, camera.position.z);
    this.fresh = false;
  }

  /** The direction from what is seen to the camera, on the ground. */
  towardCamera(): THREE.Vector3 {
    return this.toward.set(-Math.cos(this.heading), 0, -Math.sin(this.heading));
  }
}
