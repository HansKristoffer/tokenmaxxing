/**
 * How a pair of eyes rides on a body: the bob of a step, the give of a landing, the lean of a sidestep, the flinch of
 * a hit. None of it moves where a shot goes. All of it stands still for whoever asked for less motion.
 */
import { still } from "./live.ts";

/** How far a stride carries the picture up and down, tiles, and rolls it, radians. */
const BOB = 0.011;
const ROLL = 0.0035;
const LEAN = 0.011;
const STRIDES_A_TILE = 0.52;

export interface Riding {
  /** Tiles a second over the ground, and how much of it is to your right. */
  speed: number;
  side: number;
  onGround: boolean;
  /** 0 to 1: aiming keeps the head still. */
  aim: number;
}

export class Head {
  /** What to add to the eye's height, and its roll. */
  lift = 0;
  roll = 0;
  /** A knock to where you look, radians: it comes back by itself. */
  yaw = 0;
  pitch = 0;
  private stride = 0;
  private going = 0;
  private lean = 0;
  private sink = 0;
  private sinking = 0;
  private knockYaw = 0;
  private knockPitch = 0;
  private knockRoll = 0;

  /** Landed, this hard (tiles a second). */
  land(hard: number): void {
    this.sinking -= Math.min(1.5, Math.max(0, hard - 1.5) * 0.28);
  }

  /** Hit from `angle` (0 ahead, positive to the left), this badly (0 to 1). */
  flinch(angle: number, bad: number): void {
    this.knockYaw += Math.sin(angle) * 0.022 * bad;
    this.knockPitch += Math.cos(angle) * 0.02 * bad;
    this.knockRoll += (Math.sin(angle) >= 0 ? 1 : -1) * 0.035 * bad;
  }

  step(r: Riding, dtMs: number): void {
    const dt = dtMs / 1000;
    const ease = (tau: number) => 1 - Math.exp(-dt / tau);
    this.stride += r.speed * STRIDES_A_TILE * dt;
    this.going += ((r.onGround ? Math.min(1.3, r.speed / 4.3) : 0) - this.going) * ease(0.09);
    this.lean += (r.side / 4.3 - this.lean) * ease(0.1);
    // A landing is a weight on a spring.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.sinking += (-this.sink * 170 - this.sinking * 19) * h;
      this.sink += this.sinking * h;
    }
    for (const k of ["knockYaw", "knockPitch", "knockRoll"] as const) this[k] -= this[k] * ease(0.1);
    if (still.reduceMotion) {
      this.lift = this.roll = this.yaw = this.pitch = 0;
      return;
    }
    const steady = 1 - 0.8 * r.aim;
    const a = this.stride * Math.PI * 2;
    this.lift = (Math.abs(Math.cos(a)) - 0.6) * BOB * this.going * steady + this.sink;
    this.roll = Math.sin(a) * ROLL * this.going * steady - this.lean * LEAN * steady + this.knockRoll;
    this.yaw = this.knockYaw;
    this.pitch = this.knockPitch;
  }

  reset(): void {
    this.sink = this.sinking = this.lean = this.going = 0;
    this.knockYaw = this.knockPitch = this.knockRoll = 0;
  }
}

/** A picture's height in degrees from its width on a 16 by 9 screen, narrowed by `zoom` (1 is not at all). */
export function heightOf(width: number, zoom: number): number {
  const half = Math.tan((width * Math.PI) / 360) * (9 / 16) * zoom;
  return (Math.atan(half) * 360) / Math.PI;
}
