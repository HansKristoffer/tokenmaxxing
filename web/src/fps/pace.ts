/**
 * Keeps the shooter smooth by drawing fewer pixels, never by changing how the town looks: losing the 3D in the middle
 * of a fight is the one thing it must not do. It gives way within a second and comes back slowly.
 */
import { percentile } from "../settings/governor.ts";

/** What it holds the picture to. A faster screen shows more when it can, but nothing is given up for that. */
const TARGET_MS = 1000 / 60;
const LOOK_EVERY_MS = 900;
const SLOW = 1.22;
const CALM_FOR_MS = 9000;
const STEP = 0.1;
export const LEAST_SCALE = 0.45;

export class Pace {
  scale = 1;
  private gaps: number[] = [];
  private lookAt = 0;
  private calmSince = 0;
  /** It was slow at this scale not long ago: no going back up to it. */
  private ceiling = 1;

  /** From the start, at `scale`: another picture, or another player. */
  reset(scale: number): void {
    this.scale = this.ceiling = Math.max(LEAST_SCALE, Math.min(1, scale));
    this.gaps.length = 0;
    this.lookAt = this.calmSince = 0;
  }

  /** A frame `gap` ms after the last, at `now`. Returns whether the scale changed. */
  push(gap: number, now: number): boolean {
    // A hidden tab, a stall on the server's machine: not what this is for.
    if (gap > 400) {
      this.gaps.length = 0;
      return false;
    }
    this.gaps.push(gap);
    if (now < this.lookAt || this.gaps.length < 20) return false;
    this.lookAt = now + LOOK_EVERY_MS;
    const p75 = percentile(
      [...this.gaps].sort((a, b) => a - b),
      0.75,
    );
    this.gaps.length = 0;
    const was = this.scale;
    if (p75 > TARGET_MS * SLOW) {
      this.calmSince = now;
      this.ceiling = Math.max(LEAST_SCALE, this.scale - STEP / 2);
      // Far too slow goes down two steps at once.
      this.scale = Math.max(LEAST_SCALE, this.scale - (p75 > TARGET_MS * 1.8 ? 2 : 1) * STEP);
    } else if (now - this.calmSince > CALM_FOR_MS) {
      this.calmSince = now;
      this.ceiling = Math.min(1, this.ceiling + STEP / 4);
      this.scale = Math.min(this.ceiling, this.scale + STEP / 2);
    }
    this.scale = Math.round(this.scale * 100) / 100;
    return this.scale !== was;
  }
}
