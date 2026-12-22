/**
 * A breakout, tick by tick: the boss, its robots and their orbs. Pure, with the time passed in and chance handed to
 * it, so a whole fight can be played in a test. What it does to a player it only says; `arena.ts` does it, and keeps
 * the rest of the round (`breakout.ts` has the numbers).
 *
 * ponytail: nothing here stands in a player's way. One can walk into the boss (and shoot it from there); push people
 * out of it in `body.ts` if that turns out to be a way to play.
 */
import type { GameMap } from "../maps.ts";
import { isClear, RADIUS, TALL, tallOf } from "./body.ts";
import {
  BOSS_CLEAR,
  type BossDamage,
  type BossTally,
  BURST_GAP_MS,
  bossHp,
  castFoe,
  damageTotal,
  EMERGE_MS,
  FLEE_MS,
  FLEE_PACE,
  type FoeAct,
  type FoeKind,
  HOME_MS,
  isLeaving,
  MINION,
  MINION_CLEAR,
  MINION_FALL_MS,
  ORB,
  ORB_MS,
  REEL_MS,
  type SeenFoe,
  type SeenOrb,
  SLAM_DAMAGE,
  SLAM_MS,
  STRIKE_AT,
  shapeOf,
  VOLLEY_MS,
  waysOf,
} from "./breakout.ts";
import type { GunId } from "./guns.ts";
import { Paths, type Spot } from "./paths.ts";
import { canSee, castTown, type Ray, type Target } from "./rays.ts";
import type { Solids } from "./solids.ts";

/** Somebody on their feet in the fight: where they are, and whether anything can hurt them just now. */
export interface FoeTarget extends Target {
  id: number;
  shielded: boolean;
}

/** A blow or an orb that landed: on whom, how hard, and where it came from. */
export interface FoeHurt {
  id: number;
  damage: number;
  kind: FoeKind;
  x: number;
  z: number;
}

/** What one step did. */
export interface Stepped {
  hurts: FoeHurt[];
  orbs: SeenOrb[];
  /** Orbs that burst, on somebody or because the boss was beaten. */
  popped: number[];
  /** The boss has just been beaten: said once. */
  fell: boolean;
}

/** What a shot met of the foes: which, how far off, and the way it faced, for a knife in the back. */
export interface FoeMet {
  id: number;
  kind: FoeKind;
  at: number;
  head: boolean;
  yaw: number;
}

/** When somebody is near enough to slam and it can also see to throw, it slams this often. */
const SLAM_ODDS = 0.7;
/** How often a walker looks again for its way, and for something to do, ms. */
const THINK_MS = 200;
/** How fast they turn, radians a second. */
const TURN = 5;
/** The boss comes no nearer than this: right up against whoever it is after. */
const STANDS = BOSS_CLEAR + RADIUS + 0.2;
/** How high a foe's eyes are. */
const EYES: Record<FoeKind, number> = { boss: 3, minion: 0.65 };
/** Where its orbs leave it: how high, and how far in front of its middle. */
const MUZZLE: Record<FoeKind, { y: number; out: number }> = {
  boss: { y: 2.2, out: 1 },
  minion: { y: 0.6, out: 0.3 },
};
/** Where on somebody standing an orb is aimed. */
const CHEST = 0.6;
/** Off the ground by this much, a slam goes under one. */
const JUMPED = 0.35;
/** Blinking, it comes this near to somebody and no nearer to anybody, and no further off than the second. */
const BLINK_NEAR = 6;
const BLINK_FAR = 12;
const BLINK_TRIES = 30;
/** Past places kept of each, to judge a shot by where the foe was when it was fired. */
const HISTORY = 16;
/** Between two robots of a wave as they come out, tiles. */
const APART = 0.75;

interface Foe {
  id: number;
  kind: FoeKind;
  x: number;
  z: number;
  yaw: number;
  act: FoeAct;
  actAt: number;
  hp: number;
  past: { t: number; x: number; z: number }[];
  /** Where it is walking to, straight, and when it thinks again. */
  way: Spot | null;
  thinkAt: number;
  /** A robot's: when it next looks for who it is after and next shoots, and what it saw. */
  lookAt: number;
  sees: boolean;
  shotAt: number;
}

interface Orb {
  seen: SeenOrb;
  /** When it meets a wall, or is spent. */
  until: number;
}

/** Where it comes out: a step and a half in front of the dungeon's door. Null in a town without one. */
export function gateOf(map: GameMap): Spot | null {
  const door = map.find("G")[0];
  return door ? { x: door[0] + 0.5, z: door[1] + 2 } : null;
}

export class BreakoutSim {
  /** All the health the boss could have had. */
  readonly maxHp: number;
  /** How many are in the shooter: a wave of robots is as big as that. */
  fighters: number;
  private readonly ways;
  private readonly gate: Spot;
  private solids: Solids;
  private readonly random: () => number;
  private readonly boss: Foe;
  private minions: Foe[] = [];
  private orbs: Orb[] = [];
  private readonly damage = new Map<number, BossDamage>();
  private at: number;
  private lastId = 0;
  private lastOrb = 0;
  private restUntil = 0;
  private waveAt = 0;
  private blinkAt = 0;
  /** The attack in hand: whether the slam has landed, whom the volley is for, and how many bursts are off. */
  private struck = false;
  private aim = 0;
  private thrown = 0;
  /** On its way back, it is at its gate by then at the latest; and in at it, it is no longer anywhere. */
  private homeBy = 0;
  private isGone = false;
  private hasToldFall = false;

  constructor(opts: {
    boss: string;
    /** Share of its health the raid has taken off already. */
    softened: number;
    players: number;
    gate: Spot;
    solids: Solids;
    now: number;
    random?: () => number;
  }) {
    this.ways = waysOf(opts.boss);
    this.maxHp = bossHp(opts.boss, opts.players);
    this.fighters = opts.players;
    this.gate = opts.gate;
    this.solids = opts.solids;
    this.at = opts.now;
    this.random = opts.random ?? Math.random;
    const hp = Math.round(this.maxHp * (1 - opts.softened));
    this.boss = this.newFoe("boss", opts.gate, "rise", hp, opts.now);
  }

  private newFoe(kind: FoeKind, at: Spot, act: FoeAct, hp: number, now: number): Foe {
    return {
      id: ++this.lastId,
      kind,
      x: at.x,
      z: at.z,
      // Out of the gate, facing down the town.
      yaw: 0,
      act,
      actAt: now,
      hp,
      past: [],
      way: null,
      thinkAt: 0,
      lookAt: 0,
      sees: false,
      shotAt: 0,
    };
  }

  /** The boss's health, as it stands. */
  get hp(): number {
    return this.boss.hp;
  }

  private foes(): Foe[] {
    return this.isGone ? this.minions : [this.boss, ...this.minions];
  }

  /** Where the live ones are, on the ground: nobody comes back to life beside one. */
  about(): { x: number; y: number; z: number }[] {
    return this.foes()
      .filter((f) => f.act !== "fall")
      .map((f) => ({ x: f.x, y: 0, z: f.z }));
  }

  /** The town's walls have moved. */
  rebuild(solids: Solids): void {
    this.solids = solids;
    for (const o of this.orbs) o.until = this.spentAt(o.seen);
  }

  // MARK: Time

  step(now: number, targets: readonly FoeTarget[]): Stepped {
    const out: Stepped = { hurts: [], orbs: [], popped: [], fell: false };
    const since = this.at;
    const dt = Math.min(0.1, Math.max(0, (now - since) / 1000));
    this.at = now;
    this.clearFallen(now);
    if (isLeaving(this.boss.act)) {
      if (this.boss.hp <= 0 && !this.hasToldFall) {
        this.hasToldFall = out.fell = true;
        out.popped = this.burstAll();
      }
      this.leave(now, dt);
    } else {
      this.fly(since, now, targets, out);
      this.lead(now, dt, targets, out);
      for (const m of this.minions) if (m.act === "walk") this.chase(m, now, dt, targets, out);
      this.keepApart();
      if (this.boss.act !== "rise" && now >= this.waveAt) this.wave(now);
    }
    this.remember(now);
    return out;
  }

  private clearFallen(now: number): void {
    this.minions = this.minions.filter(
      (m) => (m.act !== "fall" && m.act !== "home") || now - m.actAt < MINION_FALL_MS,
    );
    if (this.boss.act === "home" && now - this.boss.actAt >= HOME_MS) this.isGone = true;
  }

  /** It has had enough and goes home, robots and all. Answers with the orbs that were still in the air. */
  retreat(now: number): number[] {
    this.flee(now);
    return this.burstAll();
  }

  /** Off home, whoever is still up. */
  private flee(now: number): void {
    this.homeBy = now + FLEE_MS;
    for (const f of [this.boss, ...this.minions]) {
      if (f.act === "fall") continue;
      this.begin(f, "flee", now);
      f.thinkAt = 0;
    }
  }

  /** Beaten or bored: a moment on its heels, home by the streets, and in at the gate. */
  private leave(now: number, dt: number): void {
    const { boss } = this;
    if (boss.act === "reel" && now - boss.actAt >= REEL_MS) this.flee(now);
    const leftS = Math.max(0.1, (this.homeBy - now) / 1000);
    for (const f of this.foes()) {
      if (f.act !== "flee") continue;
      const room = f.kind === "boss" ? BOSS_CLEAR : MINION_CLEAR;
      const pace = Math.max(FLEE_PACE, Paths.of(this.solids, room).length(f, this.gate) / leftS);
      this.walk(f, this.gate, pace, room, now, dt);
      if (distance(f, this.gate) > 0.05 && now < this.homeBy) continue;
      Object.assign(f, { x: this.gate.x, z: this.gate.z, yaw: Math.PI });
      this.begin(f, "home", now);
    }
  }

  private burstAll(): number[] {
    const ids = this.orbs.map((o) => o.seen.id);
    this.orbs = [];
    return ids;
  }

  private remember(now: number): void {
    for (const f of this.foes()) {
      f.past.push({ t: now, x: f.x, z: f.z });
      if (f.past.length > HISTORY) f.past.shift();
    }
  }

  seen(now: number): SeenFoe[] {
    return this.foes().map((f) => ({
      id: f.id,
      kind: f.kind,
      x: f.x,
      z: f.z,
      yaw: f.yaw,
      act: f.act,
      since: now - f.actAt,
      hp: Math.max(0, f.hp) / (f.kind === "boss" ? this.maxHp : MINION.hp),
    }));
  }

  // MARK: Being shot at

  /** The first foe `ray` meets within `limit`, each where it was at `seenAt`. */
  meet(ray: Ray, seenAt: number, limit: number): FoeMet | null {
    let best: FoeMet | null = null;
    for (const f of this.foes()) {
      if (f.act === "fall" || f.act === "home") continue;
      const was = { kind: f.kind, ...rewound(f, seenAt) };
      // From inside it (nothing keeps one out) there is no missing it.
      const within: number = best?.at ?? limit;
      const hit: { at: number; head: boolean } | null = isInside(ray, was)
        ? { at: 0, head: false }
        : castFoe(ray, was, within);
      if (hit && hit.at < within) best = { id: f.id, kind: f.kind, yaw: f.yaw, ...hit };
    }
    return best;
  }

  damageBy(id: number): Readonly<BossDamage> {
    return this.damage.get(id) ?? {};
  }

  /** `by` did this to a foe. Null when it takes no harm: coming up, done for, or on its way home. */
  hit(
    foeId: number,
    damage: number,
    by: number,
    gun: GunId,
    now: number,
  ): { kind: FoeKind; damage: number; killed: boolean } | null {
    const f = this.foes().find((o) => o.id === foeId);
    if (!f || f.act === "fall" || f.act === "rise" || isLeaving(f.act)) return null;
    const dealt = Math.min(f.hp, Math.round(damage));
    f.hp -= dealt;
    if (f.kind === "boss") {
      const byGun = this.damageBy(by);
      this.damage.set(by, { ...byGun, [gun]: (byGun[gun] ?? 0) + dealt });
    }
    const killed = f.hp <= 0;
    if (killed) this.fall(f, now);
    return { kind: f.kind, damage: dealt, killed };
  }

  /** A robot falls. The boss is only beaten, but its robots go with it all the same. */
  private fall(f: Foe, now: number): void {
    f.hp = 0;
    this.begin(f, f.kind === "boss" ? "reel" : "fall", now);
    if (f.kind !== "boss") return;
    for (const m of this.minions) if (m.act !== "fall") this.fall(m, now);
  }

  /** What each has done to the boss, most first. */
  tally(): BossTally {
    return [...this.damage]
      .map(([id, byGun]) => ({ id, damage: damageTotal(byGun) }))
      .sort((a, b) => b.damage - a.damage || a.id - b.id);
  }

  // MARK: The boss

  private begin(f: Foe, act: FoeAct, now: number): void {
    f.act = act;
    f.actAt = now;
  }

  private lead(now: number, dt: number, targets: readonly FoeTarget[], out: Stepped): void {
    const b = this.boss;
    if (b.act === "rise") {
      if (now - b.actAt < EMERGE_MS) return;
      this.rest(now);
      // The first wave comes with its first steps.
      this.waveAt = now;
      this.blinkAt = now + this.ways.blinkMs;
    } else if (b.act === "slam") this.slam(now, targets, out);
    else if (b.act === "volley") this.volley(now, dt, targets, out);
    if (b.act !== "walk") return;
    const target = nearest(b, targets);
    if (!target) return;
    if (this.ways.blinkMs > 0 && now >= this.blinkAt) this.blink(now, targets);
    if (now >= this.restUntil && this.attack(now, targets)) return;
    if (distance(b, target) > STANDS) this.walk(b, target, this.ways.pace, BOSS_CLEAR, now, dt);
    else turn(b, target, dt);
  }

  /** On its feet again, and so long until the next attack: less the less there is left of it. */
  private rest(now: number): void {
    this.begin(this.boss, "walk", now);
    const [fresh, spent] = this.ways.restMs;
    this.restUntil = now + spent + (fresh - spent) * (this.boss.hp / this.maxHp);
  }

  /** A slam for whoever is at its feet, or a volley at whoever it sees. False when there is nobody for either. */
  private attack(now: number, targets: readonly FoeTarget[]): boolean {
    const b = this.boss;
    const isNear = targets.some((t) => distance(b, t) <= this.ways.slamR);
    const seen = [...targets].sort((a, c) => distance(b, a) - distance(b, c)).find((t) => this.sees(b, t));
    if (isNear && (!seen || this.random() < SLAM_ODDS)) {
      this.begin(b, "slam", now);
      this.struck = false;
      return true;
    }
    if (!seen) {
      this.restUntil = now + THINK_MS;
      return false;
    }
    this.begin(b, "volley", now);
    this.aim = seen.id;
    this.thrown = 0;
    return true;
  }

  private slam(now: number, targets: readonly FoeTarget[], out: Stepped): void {
    const b = this.boss;
    const since = now - b.actAt;
    if (!this.struck && since >= SLAM_MS * STRIKE_AT) {
      this.struck = true;
      const reach = this.ways.slamR;
      for (const t of targets) {
        const far = distance(b, t);
        if (far > reach || t.y >= JUMPED || t.shielded) continue;
        // Half as hard out at the rim.
        const damage = Math.round(SLAM_DAMAGE * (1 - far / reach / 2));
        out.hurts.push({ id: t.id, damage, kind: "boss", x: b.x, z: b.z });
      }
    }
    if (since >= SLAM_MS) this.rest(now);
  }

  private volley(now: number, dt: number, targets: readonly FoeTarget[], out: Stepped): void {
    const b = this.boss;
    const { bursts, orbs, fan, orbSpeed } = this.ways;
    const since = now - b.actAt;
    const first = VOLLEY_MS * STRIKE_AT;
    const target = targets.find((t) => t.id === this.aim) ?? nearest(b, targets);
    if (target) turn(b, target, dt);
    while (this.thrown < bursts && since >= first + this.thrown * BURST_GAP_MS) {
      this.thrown++;
      if (target) this.throwAt(b, target, orbs, fan, orbSpeed, now, out);
    }
    // Longer when the bursts need it.
    if (since >= Math.max(VOLLEY_MS, first + bursts * BURST_GAP_MS)) this.rest(now);
  }

  /** It was there; now it is here, with room to stand and somebody to go for. */
  private blink(now: number, targets: readonly FoeTarget[]): void {
    const b = this.boss;
    const paths = Paths.of(this.solids, BOSS_CLEAR);
    for (let i = 0; i < BLINK_TRIES; i++) {
      const t = targets[Math.floor(this.random() * targets.length)]!;
      const way = this.random() * Math.PI * 2;
      const far = BLINK_NEAR + this.random() * (BLINK_FAR - BLINK_NEAR);
      const spot = { x: t.x + Math.sin(way) * far, z: t.z + Math.cos(way) * far };
      if (!isClear(spot.x, spot.z, this.solids, BOSS_CLEAR)) continue;
      if (targets.some((o) => distance(spot, o) < BLINK_NEAR) || !paths.joins(spot, this.gate)) continue;
      // Nobody shoots it where it was.
      Object.assign(b, spot, { past: [], way: null, thinkAt: 0 });
      b.yaw = Math.atan2(t.x - b.x, t.z - b.z);
      this.blinkAt = now + this.ways.blinkMs;
      return;
    }
    this.blinkAt = now + THINK_MS;
  }

  // MARK: The robots

  private wave(now: number): void {
    this.waveAt = now + MINION.waveMs;
    const up = this.minions.filter((m) => m.act !== "fall").length;
    const n = Math.min(Math.ceil(this.fighters * this.ways.minions), this.ways.minionsMost - up);
    for (let i = 0; i < n; i++) {
      // Three abreast.
      const spot = {
        x: this.gate.x + ((i % 3) - 1) * APART,
        z: this.gate.z + Math.floor(i / 3) * APART,
      };
      const at = isClear(spot.x, spot.z, this.solids, MINION_CLEAR) ? spot : this.gate;
      const m = this.newFoe("minion", at, "walk", MINION.hp, now);
      // Not all of them shooting at once.
      m.shotAt = now + MINION.shotMs * (0.5 + this.random());
      this.minions.push(m);
    }
  }

  private chase(m: Foe, now: number, dt: number, targets: readonly FoeTarget[], out: Stepped): void {
    const target = nearest(m, targets);
    if (!target) return;
    if (now >= m.lookAt) {
      m.lookAt = now + THINK_MS;
      m.sees = this.sees(m, target);
    }
    if (m.sees && distance(m, target) <= MINION.keeps) turn(m, target, dt);
    else this.walk(m, target, MINION.pace, MINION_CLEAR, now, dt);
    if (now < m.shotAt) return;
    if (!this.sees(m, target)) {
      m.shotAt = now + THINK_MS;
      return;
    }
    m.shotAt = now + MINION.shotMs;
    this.throwAt(m, target, 1, 0, MINION.orbSpeed, now, out);
  }

  /** Robots don't stand in one another. */
  private keepApart(): void {
    const up = this.minions.filter((m) => m.act !== "fall");
    for (let i = 0; i < up.length; i++)
      for (let j = i + 1; j < up.length; j++) {
        const [a, b] = [up[i]!, up[j]!];
        const far = distance(a, b);
        const push = MINION_CLEAR - far / 2;
        if (push <= 0) continue;
        // Right on top of each other, any way will do.
        const [ux, uz] = far > 1e-6 ? [(b.x - a.x) / far, (b.z - a.z) / far] : [Math.sin(i), Math.cos(i)];
        this.nudge(a, -ux * push, -uz * push);
        this.nudge(b, ux * push, uz * push);
      }
  }

  private nudge(f: Foe, dx: number, dz: number): void {
    if (!isClear(f.x + dx, f.z + dz, this.solids, MINION_CLEAR)) return;
    f.x += dx;
    f.z += dz;
  }

  // MARK: Getting about

  private walk(f: Foe, to: Spot, pace: number, room: number, now: number, dt: number): void {
    if (now >= f.thinkAt) {
      f.way = Paths.of(this.solids, room).towards(f, to);
      f.thinkAt = now + THINK_MS;
    }
    const { way } = f;
    if (!way) return;
    const far = distance(f, way);
    // Right onto it, however little is left: a way on is only looked for from there.
    if (far < 1e-6) return;
    turn(f, way, dt);
    const step = Math.min(far, pace * dt);
    f.x += ((way.x - f.x) / far) * step;
    f.z += ((way.z - f.z) / far) * step;
    // There already: on to the next without waiting.
    if (step === far) f.thinkAt = now;
  }

  private sees(f: Foe, t: Target): boolean {
    return canSee({ x: f.x, y: EYES[f.kind], z: f.z }, { x: t.x, y: chestOf(t), z: t.z }, this.solids);
  }

  // MARK: Orbs

  /** `n` orbs over a fan `fan` degrees wide, the middle of it at `t`'s chest. */
  private throwAt(f: Foe, t: Target, n: number, fan: number, speed: number, now: number, out: Stepped): void {
    const muzzle = MUZZLE[f.kind];
    const way = Math.atan2(t.x - f.x, t.z - f.z);
    const run = Math.max(0.5, distance(f, t) - muzzle.out);
    const drop = chestOf(t) - muzzle.y;
    const long = Math.hypot(run, drop);
    for (let i = 0; i < n; i++) {
      // All round, the last is not the first again.
      let off = 0;
      if (fan >= 360) off = (i / n) * Math.PI * 2;
      else if (n > 1) off = ((i / (n - 1) - 0.5) * fan * Math.PI) / 180;
      const [sx, sz] = [Math.sin(way + off), Math.cos(way + off)];
      const seen: SeenOrb = {
        id: ++this.lastOrb,
        kind: f.kind,
        t: now,
        x: f.x + sx * muzzle.out,
        y: muzzle.y,
        z: f.z + sz * muzzle.out,
        vx: (sx * speed * run) / long,
        vy: (speed * drop) / long,
        vz: (sz * speed * run) / long,
      };
      this.orbs.push({ seen, until: this.spentAt(seen) });
      out.orbs.push(seen);
    }
  }

  /** It goes straight, so where it ends is known as it leaves. */
  private spentAt({ t, x, y, z, vx, vy, vz }: SeenOrb): number {
    const speed = Math.hypot(vx, vy, vz);
    const ray = { x, y, z, dx: vx / speed, dy: vy / speed, dz: vz / speed };
    const wall = castTown(ray, this.solids, (speed * ORB_MS) / 1000);
    return t + (wall ? (wall.at / speed) * 1000 : ORB_MS);
  }

  private fly(since: number, now: number, targets: readonly FoeTarget[], out: Stepped): void {
    this.orbs = this.orbs.filter(({ seen: o, until }) => {
      const [from, to] = [Math.max(since, o.t), Math.min(now, until)];
      const a = whereIs(o, from);
      const b = whereIs(o, to);
      let first: { t: FoeTarget; at: number } | null = null;
      for (const t of targets) {
        const at = t.shielded ? null : touches(a, b, ORB[o.kind].r, t);
        if (at !== null && (!first || at < first.at)) first = { t, at };
      }
      if (!first) return now < until;
      out.hurts.push({ id: first.t.id, damage: ORB[o.kind].damage, kind: o.kind, x: o.x, z: o.z });
      out.popped.push(o.id);
      return false;
    });
  }
}

const distance = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

const chestOf = (t: Target): number => t.y + (CHEST * tallOf(t.duck)) / TALL;

const nearest = <T extends Spot>(from: Spot, all: readonly T[]): T | undefined =>
  all.reduce<T | undefined>(
    (best, t) => (!best || distance(from, t) < distance(from, best) ? t : best),
    undefined,
  );

/** Round towards `to`, no faster than a foe turns. */
function turn(f: Foe, to: Spot, dt: number): void {
  const want = Math.atan2(to.x - f.x, to.z - f.z);
  const off = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
  f.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, off));
}

/** Where `f` was at `t`: between the two steps either side of it. */
function rewound(f: Foe, t: number): Spot {
  const { past } = f;
  for (let i = past.length - 1; i >= 0; i--) {
    const a = past[i]!;
    if (a.t > t) continue;
    const b = past[i + 1];
    if (!b) return { x: f.x, z: f.z };
    const k = (t - a.t) / Math.max(1, b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }
  return past[0] ?? { x: f.x, z: f.z };
}

/** Whether a ray starts within the foe's trunk. */
function isInside(ray: Ray, foe: { kind: FoeKind; x: number; z: number }): boolean {
  const trunk = shapeOf(foe.kind).posts[0]!;
  return Math.hypot(ray.x - foe.x, ray.z - foe.z) < trunk.r && ray.y >= trunk.y0 && ray.y <= trunk.y1;
}

const whereIs = (o: SeenOrb, t: number): { x: number; y: number; z: number } => {
  const s = (t - o.t) / 1000;
  return { x: o.x + o.vx * s, y: o.y + o.vy * s, z: o.z + o.vz * s };
};

/**
 * How far along from `a` to `b` (0 to 1) an orb `r` round first touches somebody, taken as a post as tall as they
 * are; null when it goes by.
 */
function touches(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  r: number,
  t: Target,
): number | null {
  const reach = RADIUS + r;
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const [ox, oz] = [a.x - t.x, a.z - t.z];
  let [from, to] = [0, 1];
  // While it is over their spot.
  const flat = dx * dx + dz * dz;
  const towards = ox * dx + oz * dz;
  const out = ox * ox + oz * oz - reach * reach;
  if (flat > 1e-12) {
    const root = towards * towards - flat * out;
    if (root < 0) return null;
    from = Math.max(from, (-towards - Math.sqrt(root)) / flat);
    to = Math.min(to, (-towards + Math.sqrt(root)) / flat);
  } else if (out > 0) return null;
  // And while it is no higher or lower than they are.
  const [low, high] = [t.y - r, t.y + tallOf(t.duck) + r];
  if (Math.abs(dy) > 1e-12) {
    const [u, v] = [(low - a.y) / dy, (high - a.y) / dy];
    from = Math.max(from, Math.min(u, v));
    to = Math.min(to, Math.max(u, v));
  } else if (a.y < low || a.y > high) return null;
  return from <= to ? from : null;
}
