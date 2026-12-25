/**
 * A breakout's boss, its robots and their orbs, between the server's words. Where a foe stands is shown a moment ago, as
 * the other players are (`others.ts`): a shot is judged by that. What it is about to do is shown as it will be when your
 * next step reaches the server, and so is every orb: those are to get out of the way of, and what you do counts then.
 */
import {
  type FoeAct,
  type FoeKind,
  ORB_MS,
  type SeenFoe,
  type SeenOrb,
} from "@tokenmaxxing/core/fps/breakout.ts";
import { castTown } from "@tokenmaxxing/core/fps/rays.ts";
import type { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import type { Tick } from "@tokenmaxxing/core/fps/wire.ts";
import { approach } from "../render3d/people/motion.ts";

/** Words kept: over a second of them. */
const KEPT = 40;
/** Further than this between two ticks nobody walked: it is simply somewhere else now. */
const BLINKED = 2;
/** The most an orb is shown ahead for a slow line, ms: past this it would leap out of nowhere. */
const AHEAD_MOST = 220;
/** How slowly the speed of its feet eases to the latest (`approach`). */
const EASE_MS = 75;

export interface Foe {
  id: number;
  kind: FoeKind;
  x: number;
  z: number;
  yaw: number;
  /** Tiles a second, for its feet. */
  speed: number;
  act: FoeAct;
  /** How long it has been at that, ms, as it will be when you are heard. */
  since: number;
  /** What is left of its health, 0 to 1. */
  hp: number;
  /** When it was last hit, as far as we know (the frame clock). */
  hitAt: number;
  /** It vanished and stood here at this moment (the frame clock). */
  blinkedAt: number;
}
export interface Orb {
  id: number;
  kind: FoeKind;
  x: number;
  y: number;
  z: number;
}

interface Flight extends SeenOrb {
  /** When it meets a wall, or is out: the server's clock. */
  till: number;
}

const turnTo = (a: number, b: number, k: number): number => {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * k;
};

export class Foes {
  private past: { t: number; foes: SeenFoe[] }[] = [];
  private flights: Flight[] = [];
  private placedAt = 0;
  readonly foes = new Map<number, Foe>();
  /** Where the orbs are now. */
  orbs: Orb[] = [];

  hear(tick: Tick, solids: Solids | null): void {
    const last = this.past.at(-1);
    if (last && tick.t <= last.t) return;
    if (tick.foes.length > 0 || this.past.length > 0) this.past.push({ t: tick.t, foes: tick.foes });
    if (this.past.length > KEPT) this.past.shift();
    // Nothing of it left to show.
    if (this.past.every((p) => p.foes.length === 0)) this.past = [];
    for (const orb of tick.orbs) this.flights.push({ ...orb, till: orb.t + flightOf(orb, solids) });
  }

  /**
   * Puts everything where it is at `shownAt` (the server's clock, a moment ago) and the orbs at `now`, `ping` ahead.
   * `burst` hears of each orb that came to an end, and where.
   */
  update(
    shownAt: number,
    serverNow: number,
    ping: number,
    now: number,
    popped: ReadonlySet<number>,
    burst: (orb: Orb) => void,
  ): void {
    const ahead = serverNow + Math.min(AHEAD_MOST, ping);
    this.place(shownAt, ahead, now);
    this.orbs = [];
    this.flights = this.flights.filter((f) => {
      const s = (Math.min(ahead, f.till) - f.t) / 1000;
      const orb = { id: f.id, kind: f.kind, x: f.x + f.vx * s, y: f.y + f.vy * s, z: f.z + f.vz * s };
      const isOut = popped.has(f.id) || ahead >= f.till;
      if (isOut) burst(orb);
      else if (s >= 0) this.orbs.push(orb);
      return !isOut;
    });
  }

  private place(at: number, ahead: number, now: number): void {
    const dt = now - this.placedAt;
    this.placedAt = now;
    let i = this.past.length - 1;
    while (i > 0 && this.past[i]!.t > at) i--;
    const a = this.past[i];
    const b = this.past[i + 1];
    const latest = this.past.at(-1);
    const here = new Set<number>();
    for (const p of a?.foes ?? []) {
      here.add(p.id);
      const q = b?.foes.find((f) => f.id === p.id) ?? p;
      const newest = latest?.foes.find((f) => f.id === p.id) ?? p;
      const far = Math.hypot(q.x - p.x, q.z - p.z);
      const span = b ? b.t - a!.t : 1;
      const k = !b || far > BLINKED ? 0 : Math.min(1, Math.max(0, (at - a!.t) / span));
      const speed = far > BLINKED ? 0 : (far / span) * 1000;
      const old = this.foes.get(p.id);
      const x = p.x + (q.x - p.x) * k;
      const z = p.z + (q.z - p.z) * k;
      const next: Foe = {
        id: p.id,
        kind: p.kind,
        x,
        z,
        yaw: turnTo(p.yaw, q.yaw, k),
        speed: old ? approach(old.speed, speed, dt, EASE_MS) : speed,
        act: newest.act,
        since: newest.since + Math.max(0, ahead - latest!.t),
        hp: newest.hp,
        // Somebody else's shot: seen by what it took.
        hitAt: old && newest.hp < old.hp - 1e-6 ? now : (old?.hitAt ?? Number.NEGATIVE_INFINITY),
        blinkedAt:
          old && Math.hypot(x - old.x, z - old.z) > BLINKED
            ? now
            : (old?.blinkedAt ?? Number.NEGATIVE_INFINITY),
      };
      if (old) Object.assign(old, next);
      else this.foes.set(p.id, next);
    }
    for (const id of this.foes.keys()) if (!here.has(id)) this.foes.delete(id);
  }

  clear(): void {
    this.past = [];
    this.flights = [];
    this.orbs = [];
    this.foes.clear();
  }
}

/** How long an orb is on its way before the town is in it, ms. */
function flightOf(o: SeenOrb, solids: Solids | null): number {
  const speed = Math.hypot(o.vx, o.vy, o.vz);
  if (!solids || speed < 1e-6) return ORB_MS;
  const ray = { x: o.x, y: o.y, z: o.z, dx: o.vx / speed, dy: o.vy / speed, dz: o.vz / speed };
  const wall = castTown(ray, solids, (speed * ORB_MS) / 1000);
  return wall ? (wall.at / speed) * 1000 : ORB_MS;
}
