/**
 * You, before the server has heard: every tick you press is carried out here at once, by the server's own rules, and
 * kept until the server says where it left you. Where that is not where you thought, you are put right and what you
 * have pressed since is done again on top; the picture eases over the difference.
 */

import type { Handled } from "@tokenmaxxing/core/fps/arms.ts";
import { eyeOf, TICK } from "@tokenmaxxing/core/fps/body.ts";
import { type Command, type Fighter, newFighter, stepFighter } from "@tokenmaxxing/core/fps/fighter.ts";
import type { Loadout } from "@tokenmaxxing/core/fps/guns.ts";
import type { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import type { Truth } from "@tokenmaxxing/core/fps/wire.ts";

/** Commands kept to do again: two seconds, longer than any line that can still be played on. */
const KEPT = 120;
/** Off by more than this (tiles) is being moved, not being wrong: no easing over it. */
const JUMPED = 1.6;
/** Closer than this the guess was right; the wire carries whole numbers of a double, so it nearly always is. */
const NEAR = 1e-4;
/** How long a correction takes to fade out of the picture. */
const EASE_MS = 90;

export interface Eye {
  x: number;
  y: number;
  z: number;
}

/** What the gun does to the view: its climb in radians, and how far it is raised, 0 to 1. */
export interface Swing {
  yaw: number;
  pitch: number;
  aim: number;
}
const NOTHING: Handled = { shot: null, dry: false, reloaded: false, startedReload: false, swapped: false };

export class Predictor {
  fighter: Fighter;
  private readonly past: Command[] = [];
  /** The eye a tick ago and now, to show the picture between the two. */
  private before: Eye = { x: 0, y: 0, z: 0 };
  private after: Eye = { x: 0, y: 0, z: 0 };
  /** What a correction moved you by, still to be eased away. */
  private readonly slip: Eye = { x: 0, y: 0, z: 0 };
  /** The server has said where you are at least once. */
  placed = false;
  /** Corrections so far, for the meter and the tests. */
  corrections = 0;
  /** Dead, nothing you press moves you; it is kept, for the tick you come back in. */
  alive = true;
  /** How the gun has climbed and how far it is raised, a tick ago and now. */
  private swingBefore: Swing = { yaw: 0, pitch: 0, aim: 0 };
  private swingAfter: Swing = { yaw: 0, pitch: 0, aim: 0 };

  constructor(
    public solids: Solids,
    guns: Loadout,
  ) {
    this.fighter = newFighter(0, 0, guns);
  }

  private eyeNow(): Eye {
    const { x, y, z, duck } = this.fighter.body;
    return { x, y: y + eyeOf(duck), z };
  }

  /** One tick of what is pressed. */
  press(cmd: Command): Handled {
    this.past.push(cmd);
    if (this.past.length > KEPT) this.past.shift();
    this.before = this.after;
    this.swingBefore = this.swingAfter;
    if (!this.alive) return NOTHING;
    const done = stepFighter(this.fighter, cmd, this.solids);
    this.after = this.eyeNow();
    const { kickYaw, kickPitch, aim } = this.fighter.arms;
    this.swingAfter = { yaw: kickYaw, pitch: kickPitch, aim };
    return done;
  }

  /** The gun `share` of a tick past the last one. */
  swing(share: number): Swing {
    const { swingBefore: a, swingAfter: b } = this;
    const at = (k: keyof Swing) => a[k] + (b[k] - a[k]) * share;
    return { yaw: at("yaw"), pitch: at("pitch"), aim: at("aim") };
  }

  /** Where the server had you after command `seq`. Returns whether you had to be put right. */
  settle(truth: Truth, guns: Loadout): boolean {
    while (this.past.length > 0 && this.past[0]!.seq <= truth.seq) this.past.shift();
    const was = this.eyeNow();
    const guess = this.fighter;
    const fixed: Fighter = {
      body: { ...truth.body },
      arms: { ...truth.arms, guns, rounds: [...truth.arms.rounds] },
    };
    this.alive = truth.hp > 0;
    if (this.alive) for (const cmd of this.past) stepFighter(fixed, cmd, this.solids);
    const off = Math.hypot(
      fixed.body.x - guess.body.x,
      fixed.body.y - guess.body.y,
      fixed.body.z - guess.body.z,
    );
    const same =
      off < NEAR &&
      fixed.arms.slot === guess.arms.slot &&
      fixed.arms.reload === guess.arms.reload &&
      fixed.arms.rounds.every((n, i) => n === guess.arms.rounds[i]);
    this.fighter = fixed;
    const is = this.eyeNow();
    if (!this.placed || off > JUMPED) {
      this.placed = true;
      Object.assign(this.slip, { x: 0, y: 0, z: 0 });
      this.before = this.after = is;
      return !same;
    }
    if (off >= NEAR) {
      this.slip.x += was.x - is.x;
      this.slip.y += was.y - is.y;
      this.slip.z += was.z - is.z;
      this.before = {
        x: this.before.x + is.x - was.x,
        y: this.before.y + is.y - was.y,
        z: this.before.z + is.z - was.z,
      };
      this.after = is;
      this.corrections++;
    }
    return !same;
  }

  /** The eye `share` (0 to 1) of a tick past the last one, `dtMs` after the picture before. */
  eye(share: number, dtMs: number): Eye {
    const fade = Math.exp(-dtMs / EASE_MS);
    for (const k of ["x", "y", "z"] as const) this.slip[k] *= fade;
    const at = (k: keyof Eye) => this.before[k] + (this.after[k] - this.before[k]) * share + this.slip[k];
    return { x: at("x"), y: at("y"), z: at("z") };
  }

  /** How fast you are going over the ground, tiles a second. */
  get speed(): number {
    const { vx, vz } = this.fighter.body;
    return Math.hypot(vx, vz);
  }
}

/** Turns time gone by into whole ticks, and what is left over into a share of the next. */
export class TickClock {
  private left = 0;
  /** Ticks to do for `dtMs` more. After a stall at most a quarter of a second's worth: the server allows no more. */
  take(dtMs: number): number {
    this.left = Math.min(this.left + dtMs / 1000, 0.25);
    const n = Math.floor(this.left / TICK + 1e-9);
    this.left -= n * TICK;
    return n;
  }
  get share(): number {
    return Math.min(1, Math.max(0, this.left / TICK));
  }
}
