/**
 * The follow camera's arm (`chase.ts`). Try a shift across the shoulders, a lower angle under a ceiling or a higher
 * one over a roof. Keep that pose until another gives a noticeably clearer view, so walking along a wall is steady.
 * Look ahead along the walk and the turn to start easing in early. Check the actual pose again each frame, since
 * the arm can still be moving when it reaches the wall. A post can pass through the sightline if it clears the lens.
 */
import { angleDelta, approach } from "../people/motion.ts";
import type { Obstructed } from "./chase.ts";

/** As low and as high as it tilts, radians above level. */
export const LOWEST = 0.02;
export const HIGHEST = 1.5;

/** Leave a margin around the near plane when choosing a path, so the lens can ease along it past corners. */
export const CLEARANCE = 0.2;
/** Hard limits at the lens and along the narrower line of sight to the figure. */
const LENS = 0.15;
const SIGHT = 0.1;
/** Distance between samples along the arm and refinements of the final step. */
const FEEL = 0.2;
const HALVINGS = 4;
/** Something slim within this of the lens is in the picture's way. */
const LENS_ROOM = 0.5;

/** How long it takes: in (ahead of a wall), back out, up or down, aside, and to follow a tilt by hand; ms. */
const IN_MS = 140;
const OUT_MS = 400;
const LIFT_MS = 300;
const SIDE_MS = 150;
const TILT_MS = 160;

/** Predict obstacles this many ms ahead at the current pace and turn. Use the longest lookahead to choose a pose. */
const AHEAD_MS = [500, 125, 250] as const;
/** Extra room allowed per ms before the predicted contact. */
const AHEAD_SLACK = 0.002;
/** How smoothly the turn is taken: a mouse moves in fits. */
const TURN_MS = 60;

/** The steps aside tried, in shoulders: closer in behind, over the other one, further out. */
const ASIDE = [0.5, 0, -0.5, -1, 1.5, 2];
const LIFT_STEP = 0.15;
/** How far the lens can tip up at once to clear an edge, in radians. */
const TIP = 0.1;
/** What a pose costs, in units of room: a radian up or down, a unit aside, and each unit nearer than `NEARLY`. */
const LIFT_COST = 1.6;
const ASIDE_COST = 1;
const NEARLY = 1.6;
const NEAR_COST = 3;
/** Another pose has to be this much better than the one it has. */
const STAY = 0.3;

/** The arm: from `from` high over (x, z), `length` out, where it stands level with `eye` but for its tilt. */
export interface Arm {
  x: number;
  z: number;
  from: number;
  eye: number;
  length: number;
  obstructed: Obstructed;
}

/** Eases with no kick at either end: critically damped, and never past where it is going. */
class Spring {
  at = 0;
  private pace = 0;

  set(at: number): void {
    this.at = at;
    this.pace = 0;
  }

  /** Where it is `dtMs` on, if it goes to `goal`. */
  after(goal: number, dtMs: number, ms: number): number {
    const w = 2 / ms;
    const off = this.at - goal;
    const at = goal + (off + (this.pace + w * off) * dtMs) * Math.exp(-w * dtMs);
    return (at - goal) * off < 0 ? goal : at;
  }

  toward(goal: number, dtMs: number, ms: number): void {
    const w = 2 / ms;
    const push = this.pace + w * (this.at - goal);
    this.at = this.after(goal, dtMs, ms);
    this.pace = this.at === goal ? 0 : (this.pace - w * push * dtMs) * Math.exp(-w * dtMs);
  }

  /** Out to `goal` slowly and in quickly, and an end to coming in is quick too. */
  toReach(goal: number, dtMs: number): void {
    this.toward(goal, dtMs, goal < this.at || this.pace < 0 ? IN_MS : OUT_MS);
    if (this.at < 0) this.set(0);
  }

  cap(most: number): void {
    if (this.at <= most) return;
    this.at = most;
    this.pace = Math.min(0, this.pace);
  }
}

const spot = { x: 0, y: 0, z: 0 };
/** Where the arm is `d` out, `up` radians above level and `side` to the right at full length. Reuses `spot`. */
export function along(arm: Arm, yaw: number, up: number, side: number, d: number): Readonly<typeof spot> {
  const fx = Math.cos(yaw);
  const fz = Math.sin(yaw);
  const share = d / arm.length;
  const flat = Math.cos(up) * d;
  spot.x = arm.x - fx * flat - fz * side * share;
  spot.y = arm.from + (arm.eye - arm.from) * share + Math.sin(up) * d;
  spot.z = arm.z - fz * flat + fx * side * share;
  return spot;
}

/** How far out along the arm the lens has room and sees the figure. What is slim counts from `slimFrom` out. */
export function clear(
  arm: Arm,
  yaw: number,
  up: number,
  side: number,
  slimFrom = Infinity,
  radius = CLEARANCE,
): number {
  const end = along(arm, yaw, up, side, arm.length);
  const dx = (end.x - arm.x) / arm.length;
  const dy = (end.y - arm.from) / arm.length;
  const dz = (end.z - arm.z) / arm.length;
  const hit = (d: number) =>
    arm.obstructed(arm.x + dx * d, arm.from + dy * d, arm.z + dz * d, radius, d < slimFrom);
  for (let d = FEEL; d < arm.length; d += FEEL) if (hit(d)) return backOff(d, hit);
  return hit(arm.length) ? backOff(arm.length, hit) : arm.length;
}

/** Back up just enough to clear the near plane, refining the last step. */
function backOff(seen: number, hit: (d: number) => boolean): number {
  let fits = seen;
  do fits = Math.max(0, fits - FEEL);
  while (fits > 0 && hit(fits));
  return firstFit(Math.min(seen, fits + FEEL), fits, (d) => !hit(d));
}

/** Refine a known safe distance or angle toward the obstructed one. */
function firstFit(blocked: number, safe: number, fits: (n: number) => boolean): number {
  for (let i = 0; i < HALVINGS; i++) {
    const mid = (blocked + safe) / 2;
    if (fits(mid)) safe = mid;
    else blocked = mid;
  }
  return safe;
}

export class Boom {
  /** Radians above level, how far out, and how far to the right it would be at its full length. */
  up = 0;
  get out(): number {
    return this.reach.at;
  }
  get aside(): number {
    return this.side.at;
  }
  private tilt = 0;
  private readonly lift = new Spring();
  private readonly side = new Spring();
  private readonly reach = new Spring();
  /** What it picked: how far above the tilt asked for, and how far aside. */
  private readonly pick = { lift: 0, side: 0 };
  private readonly last = { x: 0, z: 0, yaw: 0 };
  /** Radians a ms. */
  private turn = 0;

  /**
   * A frame of `arm` behind `yaw`, asked to be `tilt` up and `shoulder` to the right. Shorter than `enough` it looks for
   * a better pose, no lower than `lowest`. `still`: there at once.
   */
  update(
    dtMs: number,
    arm: Arm,
    yaw: number,
    tilt: number,
    shoulder: number,
    enough: number,
    lowest: number,
    still: boolean,
  ): void {
    const rate = still || dtMs <= 0 ? 0 : 1 / dtMs;
    const dx = (arm.x - this.last.x) * rate;
    const dz = (arm.z - this.last.z) * rate;
    this.turn = rate ? approach(this.turn, angleDelta(this.last.yaw, yaw) * rate, dtMs, TURN_MS) : 0;
    Object.assign(this.last, { x: arm.x, z: arm.z, yaw });
    /** The arm in `ms`, as things go; null when that is where it is, or in something. */
    const soon = (ms: number): (Arm & { yaw: number }) | null => {
      if (!rate || (Math.hypot(dx, dz) + Math.abs(this.turn)) * ms < 0.02) return null;
      const x = arm.x + dx * ms;
      const z = arm.z + dz * ms;
      return arm.obstructed(x, arm.from, z, LENS, true) ? null : { ...arm, x, z, yaw: yaw + this.turn * ms };
    };
    const ahead = soon(AHEAD_MS[0]);
    // Well past something slim, the lens looks past it; short of it, it stays so.
    const slimFrom = (still ? arm.length : this.reach.at) - LENS_ROOM;
    this.choose(arm, ahead, yaw, tilt, shoulder, enough, lowest, slimFrom);
    const { lift, side, reach, pick } = this;
    if (still) {
      this.tilt = tilt;
      lift.set(pick.lift);
      side.set(pick.side);
    } else {
      this.tilt = approach(this.tilt, tilt, dtMs, TILT_MS);
      lift.toward(pick.lift, dtMs, LIFT_MS);
      side.toward(pick.side, dtMs, SIDE_MS);
    }
    const up = Math.max(lowest, Math.min(HIGHEST, this.tilt + lift.at));
    let goal = clear(arm, yaw, up, side.at, slimFrom);
    if (still) reach.set(goal);
    else {
      for (const ms of AHEAD_MS) {
        const then = ms === AHEAD_MS[0] ? ahead : soon(ms);
        if (!then) continue;
        // By then it is this far into the pose it picked.
        const by = tilt + lift.after(pick.lift, ms, LIFT_MS);
        goal = Math.min(
          goal,
          clear(then, then.yaw, by, side.after(pick.side, ms, SIDE_MS), slimFrom) + ms * AHEAD_SLACK,
        );
      }
      reach.toReach(goal, dtMs);
    }
    this.up = this.fit(arm, yaw, up, shoulder, goal);
  }

  /** After easing, correct only actual contact. The lens can be beside a post the full arm would see past. */
  private fit(arm: Arm, yaw: number, up: number, shoulder: number, goal: number): number {
    const { reach, side, lift, pick } = this;
    const blocked = (d: number, angle = up, across = side.at) => {
      const { x, y, z } = along(arm, yaw, angle, across, d);
      return arm.obstructed(x, y, z, LENS);
    };
    const room = (angle: number, across: number) => clear(arm, yaw, angle, across, Infinity, SIGHT);
    const out = reach.at;
    let free = goal < out ? Math.min(out, room(up, side.at)) : out;
    if (blocked(free)) free = backOff(free, blocked);
    if (free >= out) return up;

    // Let the arm finish coming in before lowering it past a roof. A small lift can also clear a post.
    const fits = (angle: number, across: number) =>
      !blocked(out, angle, across) && room(angle, across) >= out;
    const high = Math.min(HIGHEST, Math.max(this.up, up + Math.min(TIP, (out - free) / out)));
    if (fits(high, side.at)) {
      const raised = firstFit(up, high, (angle) => fits(angle, side.at));
      lift.set(raised - this.tilt);
      return raised;
    }
    // Change shoulders only if it moves the lens less than pulling in.
    const to = Math.abs(pick.side - side.at) < 0.01 ? 0 : pick.side;
    if (shoulder && fits(up, to)) {
      const across = firstFit(side.at, to, (s) => fits(up, s));
      if ((Math.abs(across - side.at) * out) / arm.length < out - free) {
        side.set(across);
        return up;
      }
    }
    reach.cap(free);
    return up;
  }

  private choose(
    arm: Arm,
    ahead: (Arm & { yaw: number }) | null,
    yaw: number,
    tilt: number,
    shoulder: number,
    enough: number,
    lowest: number,
    slimFrom: number,
  ): void {
    const worth = (lift: number, side: number) => {
      let room = Math.min(enough, clear(arm, yaw, tilt + lift, side, slimFrom));
      if (ahead && room > 0) room = Math.min(room, clear(ahead, ahead.yaw, tilt + lift, side));
      const near = Math.max(0, Math.min(enough, NEARLY) - room);
      return room - NEAR_COST * near - LIFT_COST * Math.abs(lift) - ASIDE_COST * Math.abs(shoulder - side);
    };
    const { pick } = this;
    const kept = {
      lift: Math.max(lowest - tilt, Math.min(HIGHEST - tilt, pick.lift)),
      side: shoulder ? pick.side : 0,
    };
    // Out of the way of something, it goes back only once there is room for all of it: `enough` would do to stay.
    if (pick.lift || pick.side !== shoulder) enough = arm.length;
    Object.assign(pick, { lift: 0, side: shoulder });
    let most = worth(0, shoulder);
    if (most >= enough) return;
    const consider = (lift: number, side: number) => {
      const w = worth(lift, side);
      if (w <= most) return;
      most = w;
      Object.assign(pick, { lift, side });
    };
    if (shoulder) for (const k of ASIDE) consider(0, shoulder * k);
    const sides = pick.side ? [pick.side, 0] : [0];
    // No further than could still be worth it.
    for (let step = LIFT_STEP; enough - LIFT_COST * step > most; step += LIFT_STEP) {
      // Through a low doorway line up behind the figure, clear of the sides of the arch.
      if (tilt - step > lowest - LIFT_STEP && tilt > lowest) consider(Math.max(lowest - tilt, -step), 0);
      if (tilt + step < HIGHEST + LIFT_STEP && tilt < HIGHEST)
        for (const side of sides) consider(Math.min(HIGHEST - tilt, step), side);
    }
    if (worth(kept.lift, kept.side) + STAY > most) Object.assign(pick, kept);
  }
}
