/**
 * The shooter as rules: who is in it, what their commands do, who hit whom, who is dead and for how long. Pure, so a
 * whole fight can be played in a test; the `arena` actor (server/src/actors/arena.ts) only carries messages to it and
 * from it.
 *
 * Nothing a client says is believed but what it holds down and where it looks. It moves by the same step everybody
 * does, no faster than the clock, and its shots are cast here, at where the others were when it saw them (`rewind`).
 */
import { straysOf } from "./arms.ts";
import { eyeOf, isClear, STAGGER, TICK_RATE } from "./body.ts";
import { aimOf, type Command, type Fighter, newFighter, PITCH_MAX, stepFighter } from "./fighter.ts";
import { damageOf, GUNS, type GunId, type Loadout, type Zone } from "./guns.ts";
import { canSee, castPerson, castTown, lookOf } from "./rays.ts";
import type { Solids } from "./solids.ts";
import {
  type Batch,
  type FighterInfo,
  type HitNews,
  type HurtNews,
  type KillNews,
  otherTeam,
  type Score,
  type Seen,
  type SeenShot,
  type Team,
  type Tick,
  type Truth,
  truthOf,
} from "./wire.ts";

export const FULL_HP = 100;
export const RESPAWN_MS = 3000;
/** Just back, nothing hurts you for this long, or until you shoot. */
export const SHIELD_MS = 1800;
/** In for the first time, nothing hurts you until your first command, or for this long if none comes. */
export const ARRIVING_MS = 20_000;
/** Out of a fight this long, health comes back, so much a second. */
export const HEAL_AFTER_MS = 6000;
export const HEAL_PER_S = 14;
/** A round goes to the first side with this many kills, or whoever leads when the time is up. */
export const ROUND_KILLS = 40;
export const ROUND_MS = 8 * 60_000;
/** Between two rounds: the score, and a breather in which nobody can be hurt. */
export const PAUSE_MS = 8000;

/** Commands in hand that a client may be ahead by: what a hiccup on the line bunches up. */
const SLACK = 18;
const QUEUE = 90;
/** The furthest back a shot looks for the others, ms: a slow line is no excuse to shoot where they were long ago. */
const REWIND_MS = 350;
const HISTORY = 24;
const TICK_MS = 1000 / TICK_RATE;
/** Where to come back: so many places are tried, and one this far from every enemy will do. */
const SPAWN_TRIES = 30;
const SPAWN_FAR = 13;

/** How fast the guess at a client's clock follows it, a batch, and past what (ms) it is a new guess. */
const LAG_EASE = 0.06;
const LAG_JUMP = 250;

interface Past {
  /** The moment they were there, on the server's clock (`momentOf`). */
  t: number;
  x: number;
  y: number;
  z: number;
  duck: number;
}

export interface Player {
  info: Omit<FighterInfo, "kills" | "deaths" | "alive" | "team">;
  team: Team;
  guns: Loadout;
  fighter: Fighter;
  /** The last thing they were told to do: where they look. */
  yaw: number;
  pitch: number;
  queue: { cmd: Command; at: number }[];
  /** The last command seen to. */
  seq: number;
  /** The server's clock less the client's, which is its commands counted: null before the first. */
  lag: number | null;
  allowance: number;
  allowedAt: number;
  hp: number;
  alive: boolean;
  /** When they come back, dead; when their shield is gone, alive. */
  backAt: number;
  shieldTill: number;
  hurtAt: number;
  kills: number;
  deaths: number;
  past: Past[];
  /** When they last did anything. */
  stirredAt: number;
}

/** What one tick has for the outside. */
export interface Outcome {
  tick: Tick;
  truths: [number, Truth][];
  hits: [number, HitNews][];
  hurts: [number, HurtNews][];
  kills: KillNews[];
  /** Somebody came, went, died or came back: the roster is sent again. */
  rosterChanged: boolean;
  scoreChanged: boolean;
  /** A round has just been won: by whom, each of them. */
  won: number[] | null;
}

export class Arena {
  readonly players = new Map<number, Player>();
  score: Score;
  private shots: SeenShot[] = [];
  private hits: [number, HitNews][] = [];
  private hurts: [number, HurtNews][] = [];
  private kills: KillNews[] = [];
  private rosterChanged = true;
  private scoreChanged = true;
  private won: number[] | null = null;

  constructor(
    public solids: Solids,
    /** Places on the ground to come back to (`spawnSpots`). */
    public spots: readonly (readonly [number, number])[],
    now: number,
    private readonly random: () => number = Math.random,
  ) {
    this.score = this.newScore(now);
  }

  private newScore(now: number): Score {
    return { tabs: 0, spaces: 0, phase: "play", endsAt: now + ROUND_MS, winner: null };
  }

  /** The town changed under them: whoever now stands in a wall is put somewhere else. */
  rebuild(solids: Solids, spots: readonly (readonly [number, number])[]): void {
    this.solids = solids;
    this.spots = spots;
    for (const p of this.players.values()) {
      const { x, z, y } = p.fighter.body;
      if (y < 0.05 && !isClear(x, z, solids, 0.1)) this.place(p, ...this.spawnFor(p));
    }
  }

  // MARK: Coming and going

  join(info: Player["info"], guns: Loadout, now: number): Player {
    const count = (t: Team) => [...this.players.values()].filter((p) => p.team === t).length;
    const [tabs, spaces] = [count("tabs"), count("spaces")];
    // The smaller side; even, the one that is behind.
    let team: Team = tabs <= spaces ? "tabs" : "spaces";
    if (tabs === spaces && this.score.tabs !== this.score.spaces)
      team = this.score.tabs < this.score.spaces ? "tabs" : "spaces";
    // The first one in starts a fresh round, not the tail of one nobody was there for.
    if (this.players.size === 0) {
      this.score = this.newScore(now);
      this.scoreChanged = true;
    }
    const p: Player = {
      info,
      team,
      guns,
      fighter: newFighter(0, 0, guns),
      yaw: 0,
      pitch: 0,
      queue: [],
      seq: -1,
      lag: null,
      allowance: SLACK,
      allowedAt: now,
      hp: FULL_HP,
      alive: true,
      backAt: 0,
      shieldTill: 0,
      hurtAt: 0,
      kills: 0,
      deaths: 0,
      past: [],
      stirredAt: now,
    };
    this.players.set(info.id, p);
    this.revive(p, now);
    // Until their first command there is nobody at the keys yet: the picture is still on its way to them.
    p.shieldTill = now + ARRIVING_MS;
    return p;
  }

  leave(id: number): Player | undefined {
    const p = this.players.get(id);
    this.players.delete(id);
    if (p) this.rosterChanged = true;
    return p;
  }

  /** Other guns, from when they next come back (or at once, at the shop's hatch). */
  arm(id: number, guns: Loadout, atOnce: boolean): void {
    const p = this.players.get(id);
    if (!p) return;
    p.guns = guns;
    if (atOnce && p.alive) p.fighter.arms = newFighter(0, 0, guns).arms;
  }

  /** Who they are has changed: other clothes, another name. */
  introduce(info: Player["info"]): void {
    const p = this.players.get(info.id);
    if (!p) return;
    p.info = info;
    this.rosterChanged = true;
  }

  roster(): FighterInfo[] {
    return [...this.players.values()].map((p) => ({
      ...p.info,
      team: p.team,
      kills: p.kills,
      deaths: p.deaths,
      alive: p.alive,
    }));
  }

  // MARK: Commands

  /** Takes a client's commands in. They are carried out as its clock allows, now or in the next ticks. */
  command(id: number, batch: Batch, now: number): void {
    const p = this.players.get(id);
    if (!p) return;
    for (const cmd of batch.commands) {
      // Each once, in order: one from before is a repeat.
      if (cmd.seq <= (p.queue.at(-1)?.cmd.seq ?? p.seq)) continue;
      if (p.queue.length >= QUEUE) p.queue.shift();
      p.queue.push({ cmd, at: batch.at });
      if (cmd.keys !== 0 || cmd.yaw !== p.yaw || cmd.pitch !== p.pitch) p.stirredAt = now;
    }
    this.work(p, now);
  }

  /** Carries out what `p` has asked for, as many ticks as have gone by on the wall. */
  private work(p: Player, now: number): void {
    p.allowance = Math.min(SLACK, p.allowance + ((now - p.allowedAt) * TICK_RATE) / 1000);
    p.allowedAt = now;
    const before = p.seq;
    while (p.queue.length > 0 && p.allowance >= 1) {
      const { cmd, at } = p.queue.shift()!;
      p.allowance--;
      p.seq = cmd.seq;
      p.yaw = cmd.yaw;
      p.pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, cmd.pitch));
      if (p.alive) this.act(p, { ...cmd, pitch: p.pitch }, at, now);
    }
    if (p.seq === before) return;
    if (before < 0) p.shieldTill = Math.min(p.shieldTill, now + SHIELD_MS);
    const lag = now - p.seq * TICK_MS;
    if (p.lag === null || Math.abs(lag - p.lag) > LAG_JUMP) p.lag = lag;
    else p.lag += (lag - p.lag) * LAG_EASE;
  }

  /**
   * The moment `p` is where they are now: their last command, on the server's clock. It runs on evenly however the
   * commands come in, and both what others are shown and what a shot is judged by go by it.
   */
  private momentOf(p: Player, now: number): number {
    return p.lag === null ? now : p.seq * TICK_MS + p.lag;
  }

  private act(p: Player, cmd: Command, at: number, now: number): void {
    // The shot goes where the gun pointed when it was fired, before its own climb.
    const [yaw, pitch] = aimOf(p.fighter, cmd);
    const { shot } = stepFighter(p.fighter, cmd, this.solids);
    if (!shot) return;
    p.shieldTill = Math.min(p.shieldTill, now);
    const { body } = p.fighter;
    const gun = GUNS[shot.gun];
    const from = { x: body.x, y: body.y + eyeOf(body.duck), z: body.z };
    const seen: SeenShot = { id: p.info.id, gun: shot.gun, ends: [] };
    const seenAt = Math.max(now - REWIND_MS, Math.min(now, at));
    // A handful of pellets is one hit to each it reaches.
    const struck = new Map<Player, { damage: number; head: boolean; x: number; y: number; z: number }>();
    for (const [right, up] of straysOf(shot, cmd.seq)) {
      const [dx, dy, dz] = lookOf(yaw - right, Math.min(PITCH_MAX, pitch + up));
      const ray = { ...from, dx, dy, dz };
      const wall = castTown(ray, this.solids, gun.reach);
      let limit = wall?.at ?? gun.reach;
      let met: SeenShot["ends"][number]["met"] = wall?.stuff ?? "sky";
      let who: { player: Player; zone: Zone } | null = null;
      for (const o of this.players.values()) {
        if (o === p || !o.alive || this.areFriends(p, o)) continue;
        const hit = castPerson(ray, rewound(o, seenAt), limit);
        if (!hit) continue;
        limit = hit.at;
        who = { player: o, zone: hit.zone };
      }
      const end = { x: from.x + dx * limit, y: from.y + dy * limit, z: from.z + dz * limit };
      if (who) {
        met = "person";
        const s = struck.get(who.player) ?? { damage: 0, head: false, ...end };
        s.damage += damageOf(gun, who.zone, limit) * this.backstab(gun.id, p, who.player);
        s.head ||= who.zone === "head";
        struck.set(who.player, s);
      }
      seen.ends.push({ ...end, met });
    }
    this.shots.push(seen);
    for (const [victim, { damage, head, ...where }] of struck)
      this.hurt(victim, Math.round(damage), p, shot.gun, head, now, where);
  }

  /** A blade in the back does it in one. */
  private backstab(gun: GunId, p: Player, victim: Player): number {
    if (gun !== "knife") return 1;
    const facing = Math.cos(p.yaw - victim.yaw);
    return facing > 0.5 ? 3 : 1;
  }

  private areFriends(a: Player, b: Player): boolean {
    return a.team === b.team;
  }

  private hurt(
    victim: Player,
    damage: number,
    by: Player | null,
    gun: KillNews["gun"],
    head: boolean,
    now: number,
    at: { x: number; y: number; z: number },
  ): void {
    if (!victim.alive || now < victim.shieldTill || this.score.phase === "over") return;
    victim.hp = Math.max(0, victim.hp - damage);
    victim.hurtAt = now;
    victim.fighter.body.stagger = STAGGER;
    const killed = victim.hp === 0;
    if (by) {
      const { x, z } = by.fighter.body;
      this.hits.push([by.info.id, { victim: victim.info.id, damage, head, killed, ...at }]);
      this.hurts.push([victim.info.id, { by: by.info.id, damage, hp: victim.hp, x, z }]);
    }
    if (killed) this.die(victim, by, gun, head, now);
  }

  private die(p: Player, by: Player | null, gun: KillNews["gun"], head: boolean, now: number): void {
    p.alive = false;
    p.deaths++;
    p.backAt = now + RESPAWN_MS;
    if (by) {
      by.kills++;
      this.score = { ...this.score, [by.team]: this.score[by.team] + 1 };
      this.scoreChanged = true;
    }
    this.kills.push({ killer: by?.info.id ?? null, victim: p.info.id, gun, head });
    this.rosterChanged = true;
  }

  // MARK: Time

  tick(now: number): Outcome {
    for (const p of this.players.values()) {
      this.work(p, now);
      if (!p.alive && now >= p.backAt && this.score.phase === "play") this.revive(p, now);
      if (p.alive && p.hp < FULL_HP && now - p.hurtAt > HEAL_AFTER_MS)
        p.hp = Math.min(FULL_HP, p.hp + (HEAL_PER_S * 33) / 1000);
      const { x, y, z, duck } = p.fighter.body;
      const t = this.momentOf(p, now);
      const last = p.past.at(-1);
      // Nothing new from them: they are where they were.
      if (!last || t > last.t) p.past.push({ t, x, y, z, duck });
      if (p.past.length > HISTORY) p.past.shift();
    }
    this.keepScore(now);
    const out: Outcome = {
      tick: { t: now, seen: this.seen(now), shots: this.shots },
      truths: [...this.players.values()].map((p) => [p.info.id, truthOf(p.seq, p.fighter, Math.ceil(p.hp))]),
      hits: this.hits,
      hurts: this.hurts,
      kills: this.kills,
      rosterChanged: this.rosterChanged,
      scoreChanged: this.scoreChanged,
      won: this.won,
    };
    this.won = null;
    this.shots = [];
    this.hits = [];
    this.hurts = [];
    this.kills = [];
    this.rosterChanged = false;
    this.scoreChanged = false;
    return out;
  }

  private keepScore(now: number): void {
    const s = this.score;
    if (s.phase === "over") {
      if (now < s.endsAt) return;
      this.score = this.newScore(now);
      this.scoreChanged = this.rosterChanged = true;
      this.balance();
      for (const p of this.players.values()) {
        p.kills = p.deaths = 0;
        this.revive(p, now);
      }
      return;
    }
    if (s.tabs < ROUND_KILLS && s.spaces < ROUND_KILLS && now < s.endsAt) return;
    let winner: Score["winner"] = "draw";
    if (s.tabs !== s.spaces) winner = s.tabs > s.spaces ? "tabs" : "spaces";
    this.score = { ...s, phase: "over", winner, endsAt: now + PAUSE_MS };
    if (winner !== "draw")
      this.won = [...this.players.values()].filter((p) => p.team === winner).map((p) => p.info.id);
    this.scoreChanged = true;
  }

  /** Even sides for a new round: whoever has fewest kills goes over. */
  private balance(): void {
    for (;;) {
      const of = (t: Team) => [...this.players.values()].filter((p) => p.team === t);
      const [tabs, spaces] = [of("tabs"), of("spaces")];
      if (Math.abs(tabs.length - spaces.length) < 2) return;
      const big = tabs.length > spaces.length ? tabs : spaces;
      const over = big.reduce((a, b) => (b.kills < a.kills ? b : a));
      over.team = otherTeam(over.team);
    }
  }

  private seen(now: number): Seen[] {
    const out: Seen[] = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const { body, arms } = p.fighter;
      out.push({
        id: p.info.id,
        age: now - this.momentOf(p, now),
        x: body.x,
        y: body.y,
        z: body.z,
        yaw: p.yaw,
        pitch: p.pitch,
        duck: body.duck,
        gun: arms.guns[arms.slot] ?? "knife",
        aiming: arms.aim > 0.5,
        onGround: body.onGround,
        sprinting: body.sprinting,
        reloading: arms.reload > 0,
        shielded: now < p.shieldTill,
      });
    }
    return out;
  }

  // MARK: Where to come back

  private revive(p: Player, now: number): void {
    p.fighter = newFighter(0, 0, p.guns);
    this.place(p, ...this.spawnFor(p));
    p.hp = FULL_HP;
    p.alive = true;
    p.shieldTill = now + SHIELD_MS;
    this.rosterChanged = true;
  }

  private place(p: Player, x: number, z: number): void {
    const { body } = p.fighter;
    Object.assign(body, { x, z, y: 0, vx: 0, vy: 0, vz: 0, onGround: true });
    // Nobody is shot at where they were before.
    p.past.length = 0;
  }

  /** Somewhere at random, out of sight of every enemy and far from them; if nowhere is, the best there was. */
  private spawnFor(p: Player): [number, number] {
    const foes = [...this.players.values()].filter((o) => o !== p && o.alive && !this.areFriends(p, o));
    let best = this.spots[0] ?? [0, 0];
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < SPAWN_TRIES; i++) {
      const spot = this.spots[Math.floor(this.random() * this.spots.length)];
      if (!spot) break;
      let score = this.random() * 4;
      for (const o of foes) {
        const { x, y, z } = o.fighter.body;
        const far = Math.hypot(x - spot[0], z - spot[1]);
        if (far < SPAWN_FAR) score -= (SPAWN_FAR - far) * 3;
        const eye = { x, y: y + 1, z };
        if (far < 40 && canSee(eye, { x: spot[0], y: 0.9, z: spot[1] }, this.solids)) score -= 14;
      }
      if (score > bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    return [best[0], best[1]];
  }
}

/** Where `p` was at `t`: between the two ticks either side of it. */
function rewound(p: Player, t: number): Past {
  const { past } = p;
  const { x, y, z, duck } = p.fighter.body;
  const now: Past = { t, x, y, z, duck };
  for (let i = past.length - 1; i >= 0; i--) {
    const a = past[i]!;
    if (a.t > t) continue;
    const b = past[i + 1];
    if (!b) return now;
    const k = (t - a.t) / Math.max(1, b.t - a.t);
    return {
      t,
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k,
      duck: a.duck + (b.duck - a.duck) * k,
    };
  }
  return past[0] ?? now;
}
