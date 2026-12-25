/**
 * Everybody else in the shooter, between the server's words: where each was and when, and from that where each is a
 * moment ago, which is the latest that is known for sure. How long ago that moment is follows the line: as little as
 * keeps anybody on the move from standing still for want of word.
 */
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { Seen, SeenShot, Tick } from "@tokenmaxxing/core/fps/wire.ts";
import { approach } from "../render3d/people/motion.ts";

/** Where somebody was, kept: over a second of it. */
const KEPT = 40;
const SHOTS_MOST = 100;
/** The least and the most the others are shown behind, ms. */
const LEAST_BEHIND = 70;
const MOST_BEHIND = 260;
/** What is added to the longest wait seen lately for word of somebody, and how long that is remembered. */
const SPARE_MS = 14;
const FORGET_MS = 9000;
/** Moved less than this (tiles) between two words, they stood still, and their silence says nothing of the line. */
const STILL = 0.01;
/** Further than this between two ticks nobody ran: they came back to life, or were put somewhere. */
const JUMPED = 2.2;
/** How slowly ducking and speed ease to what the server says (`approach`). */
const EASE_MS = 39;

export interface Ghost {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  duck: number;
  gun: GunId;
  aiming: boolean;
  onGround: boolean;
  sprinting: boolean;
  reloading: boolean;
  shielded: boolean;
  /** Tiles a second over the ground, for the legs, and which way relative to where they look. */
  speed: number;
  heading: number;
}

const turnTo = (a: number, b: number, k: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

/** One of them: where they were, moment by moment, and when they were last there at all. */
interface Track {
  past: { t: number; seen: Seen }[];
  goneAt: number | null;
}

export class Others {
  private readonly tracks = new Map<number, Track>();
  /** The server's clock less ours: the largest seen lately, which is the word that came quickest. */
  private skew: number | null = null;
  private lastT = 0;
  /** The longest anybody on the move was without word, lately, and when that was. */
  private wait = 0;
  private waitAt = 0;
  private shown = LEAST_BEHIND;
  private updatedAt = 0;
  readonly ghosts = new Map<number, Ghost>();
  /** Shots on their way to the picture: each is shown when the moment it was fired in is. */
  private shots: { t: number; shot: SeenShot }[] = [];

  /** The server spoke, and we heard it at `now` (our clock, ms). */
  hear(tick: Tick, now: number): void {
    const skew = tick.t - now;
    if (this.skew === null || skew > this.skew) this.skew = skew;
    // The clocks drift apart by a hair a minute: let the best one age.
    else this.skew += (skew - this.skew) * 0.002;
    if (tick.t <= this.lastT) return;
    this.lastT = tick.t;

    const here = new Set<number>();
    for (const seen of tick.seen) {
      here.add(seen.id);
      const t = tick.t - seen.age;
      let track = this.tracks.get(seen.id);
      // Back from the dead, or their clock was set anew: what was before is nothing to go on from.
      if (!track || track.goneAt !== null || t < (track.past.at(-1)?.t ?? 0) - 100) {
        track = { past: [], goneAt: null };
        this.tracks.set(seen.id, track);
      }
      const last = track.past.at(-1);
      if (last && t <= last.t + 0.5) {
        // The same moment as before, though a shield may have gone since.
        last.seen = { ...seen, age: last.seen.age };
        continue;
      }
      if (last && Math.hypot(seen.x - last.seen.x, seen.z - last.seen.z) > STILL)
        this.waited(this.serverNow(now) - last.t, now);
      track.past.push({ t, seen });
      if (track.past.length > KEPT) track.past.shift();
    }
    for (const [id, track] of this.tracks) if (!here.has(id)) track.goneAt ??= tick.t;
    for (const shot of tick.shots) this.shots.push({ t: tick.t, shot });
    // A tab nobody looks at hears them and shows none.
    if (this.shots.length > SHOTS_MOST) this.shots.splice(0, this.shots.length - SHOTS_MOST);
  }

  private waited(ms: number, now: number): void {
    if (ms < this.wait && now - this.waitAt < FORGET_MS) return;
    // A stall of the whole line is not how it usually is.
    this.wait = now - this.waitAt < FORGET_MS ? Math.max(this.wait, Math.min(ms, this.wait + 40)) : ms;
    this.waitAt = now;
  }

  /** The shots fired up to the moment being shown, once each. */
  takeShots(now: number): SeenShot[] {
    if (this.shots.length === 0) return [];
    const at = this.shownAt(now);
    const due = this.shots.filter((s) => s.t <= at);
    if (due.length > 0) this.shots = this.shots.filter((s) => s.t > at);
    return due.map((s) => s.shot);
  }

  /** The server's clock now, as near as we know. */
  serverNow(now: number): number {
    return now + (this.skew ?? 0);
  }

  /** How far behind the server the others are shown, ms. */
  get behind(): number {
    return this.shown;
  }

  /** The moment being shown, on the server's clock: what a shot is judged by. */
  shownAt(now: number): number {
    return this.serverNow(now) - this.shown;
  }

  /** Puts everybody where they were at the moment being shown. `gone` hears of each who isn't there any more. */
  update(now: number, gone?: (ghost: Ghost) => void): ReadonlyMap<number, Ghost> {
    // As far behind as the line asks for, but got to slowly: a jump in time is a jump in everybody.
    const want = Math.min(MOST_BEHIND, Math.max(LEAST_BEHIND, this.wait + SPARE_MS));
    const dt = now - this.updatedAt;
    const most = Math.min(100, dt) * 0.08;
    this.updatedAt = now;
    this.shown += Math.min(most, Math.max(-most, want - this.shown));
    const at = this.shownAt(now);

    for (const [id, track] of this.tracks) {
      const ghost = this.ghosts.get(id);
      if (track.goneAt !== null && at >= track.goneAt) {
        this.tracks.delete(id);
        this.ghosts.delete(id);
        if (ghost) gone?.(ghost);
        continue;
      }
      const { past } = track;
      let i = past.length - 1;
      while (i > 0 && past[i]!.t > at) i--;
      const a = past[i]!;
      // They come back a moment from now.
      if (a.t > at && !ghost) continue;
      this.place(a, past[i + 1], at, dt, ghost);
    }
    return this.ghosts;
  }

  /** Puts one of them between two moments, `b` being the next if it is known. */
  private place(
    { t, seen: p }: Track["past"][number],
    b: Track["past"][number] | undefined,
    at: number,
    dt: number,
    old: Ghost | undefined,
  ): void {
    const q = b?.seen ?? p;
    const span = b ? b.t - t : 1;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const far = Math.hypot(dx, dz);
    const jumped = far > JUMPED;
    const f = jumped || !b ? 0 : Math.min(1, Math.max(0, (at - t) / span));
    const speed = jumped ? 0 : (far / span) * 1000;
    const smooth = (was: number | undefined, is: number) =>
      was === undefined ? is : approach(was, is, dt, EASE_MS);
    const yaw = turnTo(p.yaw, q.yaw, f);
    const next: Ghost = {
      ...p,
      x: p.x + dx * f,
      y: p.y + (q.y - p.y) * f,
      z: p.z + dz * f,
      yaw,
      pitch: p.pitch + (q.pitch - p.pitch) * f,
      // Ducking comes as yes or no: eased, or they would snap.
      duck: smooth(old?.duck, q.duck),
      speed: smooth(old?.speed, speed),
      heading: far > 0.01 ? Math.atan2(dx, dz) - yaw : (old?.heading ?? 0),
    };
    if (old) Object.assign(old, next);
    else this.ghosts.set(p.id, next);
  }

  clear(): void {
    this.tracks.clear();
    this.shots.length = 0;
    this.ghosts.clear();
    this.skew = null;
    this.lastT = this.wait = this.waitAt = 0;
  }
}
