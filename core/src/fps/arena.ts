/**
 * The shooter as rules: who is in it, what their commands do, who hit whom, who is dead and for how long. Pure, so a
 * whole fight can be played in a test; the `arena` actor (server/src/actors/arena.ts) only carries messages to it and
 * from it.
 *
 * Nothing a client says is believed but what it holds down and where it looks. It moves by the same step everybody
 * does, no faster than the clock, and its shots are cast here, at where the others were when it saw them (`rewind`).
 */
import { isBot } from "../bots.ts";
import { straysOf } from "./arms.ts";
import { eyeOf, isClear, STAGGER, TICK_RATE } from "./body.ts";
import { aimOf, type Command, type Fighter, newFighter, PITCH_MAX, stepFighter } from "./fighter.ts";
import { damageOf, GUNS, type GunId, type Loadout, type Zone } from "./guns.ts";
import { canSee, castPerson, castTown, lookOf } from "./rays.ts";
import {
  BOTS_LEFT_MS,
  type Circle,
  circleAt,
  circlesFor,
  DROP_SHIELD_MS,
  isOutside,
  KIT_HP,
  KIT_REACH,
  KITS_A_RING,
  kitsFor,
  LOBBY_MS,
  ROYALE_LEAST,
  ROYALE_PAUSE_MS,
  type Royale,
  ringOf,
  STAGES,
} from "./royale.ts";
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
  /** In a Battle Royale, in it from the start; and how far down the list they ended, 1 the winner. */
  isIn: boolean;
  place: number | null;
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
  /** A round has just been won from other people: by whom, each of them. Beating bots is practice. */
  won: number[] | null;
  /** A Battle Royale with more than one person in it has: by whom. */
  crowned: number | null;
  /** Something about the Battle Royale is new: it is sent again. */
  royaleChanged: boolean;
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
  /** The Battle Royale that is coming, on, or just over; null, the two sides are at it as usual. */
  royale: Royale | null = null;
  private circles: Circle[] = [];
  private crowned: number | null = null;
  /** How many people it began with; and since when only bots are left in it, 0 while they are not. */
  private peopleIn = 0;
  private peopleOutAt = 0;
  private royaleChanged = false;
  private kitId = 0;
  private bittenAt = 0;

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

  /** Everybody but the bots. */
  get people(): Player[] {
    return [...this.players.values()].filter((p) => !isBot(p.info.id));
  }

  /** The side with fewer people on it; even, the one that is behind. Bots make up the numbers after. */
  private sideFor(): Team {
    const { people } = this;
    const tabs = people.filter((p) => p.team === "tabs").length;
    const spaces = people.length - tabs;
    if (tabs === spaces && this.score.tabs !== this.score.spaces)
      return this.score.tabs < this.score.spaces ? "tabs" : "spaces";
    return tabs <= spaces ? "tabs" : "spaces";
  }

  join(info: Player["info"], guns: Loadout, now: number, team: Team = this.sideFor()): Player {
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
      isIn: false,
      place: null,
    };
    this.players.set(info.id, p);
    this.revive(p, now);
    // Until their first command there is nobody at the keys yet: the picture is still on its way to them.
    p.shieldTill = now + ARRIVING_MS;
    // Too late for this Battle Royale: they look on until the next thing.
    if (this.isRoyale) p.alive = false;
    return p;
  }

  leave(id: number): Player | undefined {
    const p = this.players.get(id);
    this.players.delete(id);
    if (!p) return undefined;
    this.rosterChanged = true;
    // Walking off is a way to lose, too.
    if (p.isIn && p.alive) this.fallen(p);
    // Nobody left to play for: the bots go home, and there is no battle to come or to finish.
    if (this.people.length === 0) {
      this.players.clear();
      this.royaleChanged ||= this.royale !== null;
      this.royale = null;
    }
    return p;
  }

  // MARK: Battle Royale

  /** It is on, or just over: nobody has a side, and nobody comes back. */
  get isRoyale(): boolean {
    return this.royale !== null && this.royale.phase !== "soon";
  }

  /** `by` wants one. It begins when the rest have had time to join; false when there is one already. */
  callRoyale(by: number, now: number): boolean {
    if (this.royale) return false;
    this.royale = {
      phase: "soon",
      by,
      startsAt: now + LOBBY_MS,
      ring: null,
      kits: [],
      alive: 0,
      total: 0,
      winner: null,
      endsAt: 0,
    };
    this.royaleChanged = true;
    return true;
  }

  private startRoyale(now: number): void {
    const all = [...this.players.values()];
    if (all.length < ROYALE_LEAST) {
      this.royale = null;
      this.royaleChanged = true;
      return;
    }
    // Somewhere one can stand, not right by the shore: a last stand with your back to the sea is no fun.
    const g = this.solids.ground;
    const inland = this.spots.filter(
      ([x, z]) => Math.min(x - g.x0, g.x1 - x) > 8 && Math.min(z - g.z0, g.z1 - z) > 8,
    );
    const end = this.pick(inland.length > 0 ? inland : this.spots) ?? [0, 0];
    this.circles = circlesFor(g, end, this.random);
    this.royale = {
      ...this.royale!,
      phase: "on",
      startsAt: now,
      ring: ringOf(this.circles, 0, now),
      kits: [],
      alive: all.length,
      total: all.length,
    };
    this.bittenAt = now;
    this.peopleIn = this.people.length;
    this.peopleOutAt = 0;
    this.layKits(kitsFor(all.length), this.circles[0]!);
    // Far from each other, as far as it goes.
    const taken: (readonly [number, number])[] = [];
    for (const p of all) {
      p.isIn = true;
      p.place = null;
      p.kills = p.deaths = 0;
      p.fighter = newFighter(0, 0, p.guns);
      const spot = this.farFrom(taken);
      taken.push(spot);
      this.place(p, ...spot);
      Object.assign(p, { hp: FULL_HP, alive: true, shieldTill: now + DROP_SHIELD_MS, stirredAt: now });
    }
    this.rosterChanged = this.royaleChanged = true;
  }

  private pick<T>(list: readonly T[]): T | undefined {
    return list[Math.floor(this.random() * list.length)];
  }

  /** Of a few places, the one furthest from all of `taken`. */
  private farFrom(taken: readonly (readonly [number, number])[]): readonly [number, number] {
    let best = this.pick(this.spots) ?? [0, 0];
    let most = -1;
    for (let i = 0; i < SPAWN_TRIES; i++) {
      const s = this.pick(this.spots);
      if (!s) break;
      const near = Math.min(...taken.map((t) => Math.hypot(t[0] - s[0], t[1] - s[1])), 99);
      if (near > most) [most, best] = [near, s];
    }
    return best;
  }

  /** `n` kits somewhere inside `c`. */
  private layKits(n: number, c: Circle): void {
    const r = this.royale;
    const open = this.spots.filter(([x, z]) => !isOutside({ x, z }, c));
    for (let i = 0; i < n && r; i++) {
      const spot = this.pick(open);
      if (spot) r.kits.push({ id: ++this.kitId, x: spot[0], z: spot[1] });
    }
    this.royaleChanged = true;
  }

  /** One fewer. The last one left has won; if nobody is, it was whoever fell last. */
  private fallen(p: Player): void {
    const r = this.royale;
    if (r?.phase !== "on") return;
    const left = [...this.players.values()].filter((o) => o.isIn && o.alive && o !== p);
    p.place = left.length + 1;
    r.alive = left.length;
    this.royaleChanged = true;
    if (left.length > 1) return;
    this.crown(left[0] ?? p, left.length);
  }

  private crown(winner: Player, alive: number): void {
    winner.place = 1;
    Object.assign(this.royale!, { phase: "over", winner: winner.info.id, alive, endsAt: 0 });
    this.royaleChanged = true;
    if (this.peopleIn > 1) this.crowned = winner.info.id;
  }

  /** The Battle Royale's part of a tick. */
  private keepRoyale(now: number): void {
    const r = this.royale;
    if (!r) return;
    if (r.phase === "soon") {
      if (now >= r.startsAt) this.startRoyale(now);
      return;
    }
    if (r.phase === "over") {
      if (r.endsAt === 0) {
        r.endsAt = now + ROYALE_PAUSE_MS;
        this.royaleChanged = true;
      }
      if (now < r.endsAt) return;
      this.royale = null;
      this.royaleChanged = true;
      this.startRound(now);
      return;
    }
    const ring = r.ring!;
    if (now >= ring.closedAt && ring.stage + 1 < STAGES.length) {
      r.ring = ringOf(this.circles, ring.stage + 1, now);
      this.layKits(KITS_A_RING, r.ring.to);
    }
    const alive = [...this.players.values()].filter((p) => p.isIn && p.alive);
    // Nobody waits for bots to finish: a moment to look on, and it goes to the one in the best shape.
    if (alive.every((p) => isBot(p.info.id))) {
      this.peopleOutAt ||= now;
      if (now - this.peopleOutAt > BOTS_LEFT_MS) {
        const best = alive.reduce((a, b) => (b.hp > a.hp ? b : a));
        this.crown(best, 1);
        return;
      }
    }
    for (const p of alive) {
      const { x, z } = p.fighter.body;
      const kit = p.hp < FULL_HP ? r.kits.find((k) => Math.hypot(k.x - x, k.z - z) < KIT_REACH) : undefined;
      if (!kit) continue;
      p.hp = Math.min(FULL_HP, p.hp + KIT_HP);
      r.kits = r.kits.filter((k) => k !== kit);
      this.royaleChanged = true;
    }
    // Once a second, whoever is outside.
    if (now - this.bittenAt < 1000) return;
    this.bittenAt += 1000;
    const c = circleAt(r.ring!, now);
    // The strongest last: if it takes them all at once, that is who was standing longest.
    for (const p of alive.filter((o) => isOutside(o.fighter.body, c)).sort((a, b) => a.hp - b.hp))
      this.hurt(p, r.ring!.bite, null, "circle", false, now, { ...p.fighter.body, y: 0 });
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

  areFriends(a: Player, b: Player): boolean {
    return !this.isRoyale && a.team === b.team;
  }

  /** Nobody is hurt while the score is up. */
  get isPeace(): boolean {
    return this.royale?.phase === "over" || (!this.isRoyale && this.score.phase === "over");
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
    if (!victim.alive || this.isPeace) return;
    // The circle knows no shield.
    if (by && now < victim.shieldTill) return;
    victim.hp = Math.max(0, victim.hp - damage);
    victim.hurtAt = now;
    if (by) victim.fighter.body.stagger = STAGGER;
    const killed = victim.hp === 0;
    if (by) {
      const { x, z } = by.fighter.body;
      this.hits.push([by.info.id, { victim: victim.info.id, damage, head, killed, ...at }]);
      this.hurts.push([victim.info.id, { by: by.info.id, damage, hp: victim.hp, x, z }]);
    } else this.hurts.push([victim.info.id, { by: null, damage, hp: victim.hp, x: at.x, z: at.z }]);
    if (killed) this.die(victim, by, gun, head, now);
  }

  private die(p: Player, by: Player | null, gun: KillNews["gun"], head: boolean, now: number): void {
    p.alive = false;
    p.deaths++;
    p.backAt = now + RESPAWN_MS;
    if (by) by.kills++;
    this.kills.push({ killer: by?.info.id ?? null, victim: p.info.id, gun, head });
    this.rosterChanged = true;
    if (this.isRoyale) {
      // What they had on them for the next one, where they fell.
      const { x, z } = p.fighter.body;
      this.royale?.kits.push({ id: ++this.kitId, x, z });
      this.fallen(p);
    } else if (by) {
      this.score = { ...this.score, [by.team]: this.score[by.team] + 1 };
      this.scoreChanged = true;
    }
  }

  // MARK: Time

  tick(now: number): Outcome {
    for (const p of this.players.values()) {
      this.work(p, now);
      const isUsual = !this.isRoyale;
      if (isUsual && !p.alive && now >= p.backAt && this.score.phase === "play") this.revive(p, now);
      if (isUsual && p.alive && p.hp < FULL_HP && now - p.hurtAt > HEAL_AFTER_MS)
        p.hp = Math.min(FULL_HP, p.hp + (HEAL_PER_S * 33) / 1000);
      const { x, y, z, duck } = p.fighter.body;
      const t = this.momentOf(p, now);
      const last = p.past.at(-1);
      // Nothing new from them: they are where they were.
      if (!last || t > last.t) p.past.push({ t, x, y, z, duck });
      if (p.past.length > HISTORY) p.past.shift();
    }
    this.keepRoyale(now);
    if (!this.isRoyale) this.keepScore(now);
    const out: Outcome = {
      tick: { t: now, seen: this.seen(now), shots: this.shots },
      truths: [...this.players.values()].map((p) => [p.info.id, truthOf(p.seq, p.fighter, Math.ceil(p.hp))]),
      hits: this.hits,
      hurts: this.hurts,
      kills: this.kills,
      rosterChanged: this.rosterChanged,
      scoreChanged: this.scoreChanged,
      won: this.won,
      crowned: this.crowned,
      royaleChanged: this.royaleChanged,
    };
    this.won = this.crowned = null;
    this.royaleChanged = false;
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
      if (now >= s.endsAt) this.startRound(now);
      return;
    }
    if (s.tabs < ROUND_KILLS && s.spaces < ROUND_KILLS && now < s.endsAt) return;
    let winner: Score["winner"] = "draw";
    if (s.tabs !== s.spaces) winner = s.tabs > s.spaces ? "tabs" : "spaces";
    this.score = { ...s, phase: "over", winner, endsAt: now + PAUSE_MS };
    const { people } = this;
    if (winner !== "draw" && people.some((p) => p.team !== winner))
      this.won = people.filter((p) => p.team === winner).map((p) => p.info.id);
    this.scoreChanged = true;
  }

  /** Two even sides, nought to nought, and everybody on their feet. */
  private startRound(now: number): void {
    this.score = this.newScore(now);
    this.scoreChanged = this.rosterChanged = true;
    this.balance();
    for (const p of this.players.values()) {
      p.kills = p.deaths = 0;
      p.isIn = false;
      p.stirredAt = now;
      this.revive(p, now);
    }
  }

  /** As many people on either side for a new round: whoever has fewest kills goes over. */
  private balance(): void {
    for (;;) {
      const of = (t: Team) => this.people.filter((p) => p.team === t);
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
