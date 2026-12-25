/**
 * The bots: somebody to shoot at whenever too few people are in. A bot is a player like any other, whose commands are
 * thought up here instead of sent by a client. So it runs no faster, its gun climbs and strays and runs dry like
 * yours, and it knows only what it sees, hears and feels. What it is worse or better at is `skillOf`.
 *
 * They fill the sides up and make them even (`fill`), and go home as people come. Without people there are none.
 */
import { clamp, lerp } from "hanzio";
import { isBot, pick } from "../bots.ts";
import { BOT_LEVEL } from "../format.ts";
import type { Arena, Outcome, Player } from "./arena.ts";
import { gunIn } from "./arms.ts";
import { eyeOf, KEY, RADIUS, TICK, TICK_RATE, tallOf } from "./body.ts";
import { type BotGun, CAST } from "./cast.ts";
import type { Command } from "./fighter.ts";
import { GUNS } from "./guns.ts";
import { Paths, type Spot } from "./paths.ts";
import { canSee } from "./rays.ts";
import { circleAt, isOutside } from "./royale.ts";
import type { Solid } from "./solids.ts";
import { TEAMS } from "./wire.ts";

/** Fewer than this on a side, and bots make up the rest; in a Battle Royale it is half of everybody. */
export const BOTS_A_SIDE = 3;
export const BOTS_A_SIDE_ROYALE = 5;
/** They come and go one at a time, this far apart, ms. */
const CHANGE_MS = 500;

/** The room it gives itself, a little more than its body: nobody scrapes along a wall. */
export const ROOM = RADIUS + 0.03;

/** How often one looks about and thinks again, ms. In between it does what it was at. */
const THINK_MS = 90;
/** How far it sees, tiles; how wide, to either side of where it looks; and how near it feels somebody behind it. */
const SIGHT = 34;
const HALF_VIEW = 1.2;
const FEELS = 2.2;
/** A tree hides whoever is behind it, this far to either side of its middle; not from this near. */
const LEAVES = 0.5;
const LEAVES_NEAR = 4;
/** The loudest gun is heard this far. */
const EARSHOT = 32;
/** Out of sight, somebody is looked for this long, and it goes on facing where they went for a moment. */
const HUNT_MS = 6000;
const STARE_MS = 1100;
/** Heard something: how long it looks that way, and how long it goes to see. */
const LISTEN_MS = 900;
const CURIOUS_MS = 5000;
/** This near to where it was going (tiles), it is there. */
const THERE = 1.5;
/** Strolling about, it thinks of somewhere else after this long. */
const ROAM_MS = 15_000;
/** Before the circle begins to close, it sets off this much earlier. */
const HEAD_START_MS = 6000;
/** The most ticks at once, after a stall. */
const MOST_DUE = 12;
/** How fast its eye follows somebody (ms): a change of direction leaves it behind for a moment. */
const FOLLOW_MS = 120;
const LEAD_MS = 220;
/** This much further off at each other: the round is for the people in it. */
const SLOPPY = 1.7;
/** Below this it goes for a kit, if one is this near (tiles). */
const POORLY = 65;
const KIT_NEAR = 16;

const RAD = Math.PI / 180;

/** How each gun is fought with: no nearer than, no further than (it closes in), and not fired beyond, in tiles. */
const RANGE: Record<BotGun, { near: number; far: number; most: number }> = {
  pistol: { near: 4, far: 12, most: 24 },
  revolver: { near: 5, far: 14, most: 28 },
  smg: { near: 2.5, far: 8, most: 18 },
  shotgun: { near: 1.2, far: 3.5, most: 7 },
  m4: { near: 6, far: 17, most: SIGHT },
};

interface Skill {
  /** From seeing somebody to shooting at them, ms. */
  reactMs: number;
  /** How fast it turns, radians a second. */
  turn: number;
  /** How far off it aims at first sight, radians; it settles as it goes on. */
  error: number;
  /** How well it allows for somebody running, and for its own gun's climb: 1 is just right. */
  lead: number;
  /** Between two pulls of the trigger, ms. */
  tapMs: number;
}
const skillOf = (k: number): Skill => ({
  reactMs: lerp(1000, 420, k),
  turn: lerp(3, 7, k),
  error: lerp(11, 3.6, k) * RAD,
  lead: lerp(0.1, 0.75, k),
  tapMs: lerp(560, 280, k),
});

/** Somewhere to be, within `near` of (x, z), and what for. Roaming, anywhere will do (`somewhere`). */
interface Wish {
  why: "safe" | "hunt" | "kit" | "noise" | "roam";
  x: number;
  z: number;
  near: number;
}

/** Somebody it is after, as it has them in its eye: a little behind where they are. */
interface Foe {
  id: number;
  /** Since when, and when last. */
  since: number;
  seenAt: number;
  inSight: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Where on them it aims, up from their feet. */
  up: number;
}

/** What is on its mind in this life. */
interface Mind {
  yaw: number;
  pitch: number;
  /** Where it was, to know when it has been put somewhere else. */
  x: number;
  z: number;
  thinkAt: number;
  foe: Foe | null;
  noise: { x: number; z: number; at: number } | null;
  /** Where it is going, why, and by which tiles. */
  goal: { spot: Spot; why: Wish["why"]; till: number } | null;
  way: Spot[];
  /** Off its aim by this now, on its way to that, and when that changes. */
  off: [yaw: number, pitch: number];
  offTo: [yaw: number, pitch: number];
  offAt: number;
  /** Sidestepping: 1 to its left, -1 to its right. */
  side: number;
  sideAt: number;
  /** A burst, or one pull of the trigger, and the rest after it. */
  fireTill: number;
  restTill: number;
  /** Where it was when it last looked whether it is getting anywhere. */
  stood: { x: number; z: number; at: number };
  jumpTill: number;
}

interface Bot {
  gun: BotGun;
  skill: Skill;
  seq: number;
  /** Ticks it has coming, and up to when they are counted. */
  due: number;
  at: number;
  mind: Mind | null;
}

const spotAt = ([x, z]: readonly [number, number]): Spot => ({ x, z });

/** From `a` to `b` the short way round. */
const turnFrom = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  return d < -Math.PI ? d + Math.PI * 2 : d;
};
const towards = (from: { x: number; z: number }, x: number, z: number): number =>
  Math.atan2(x - from.x, z - from.z);

/** The keys that take one the way `rel` points, off from where one looks: left is positive. */
function keysFor(rel: number): number {
  const a = Math.abs(rel) / (Math.PI / 8);
  let keys = 0;
  if (a < 3) keys |= KEY.forward;
  else if (a > 5) keys |= KEY.back;
  if (a > 1 && a < 7) keys |= rel > 0 ? KEY.left : KEY.right;
  return keys;
}

/** The id of the `i`th of the cast. Below the town's own characters' (`BOTS`), which are few. */
export const botId = (i: number): number => -1000 - i;

export class Bots {
  private readonly bots = new Map<number, Bot>();
  private paths: Paths | null = null;
  /** The town's trees. A bullet meets only their trunks, but nobody sees through the rest, so neither do they. */
  private trees: readonly Solid[] = [];
  private changeAt = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /** A tick of `arena`, with the bots in it. */
  tick(arena: Arena, now: number): Outcome {
    this.fill(arena, now);
    if (this.paths?.solids !== arena.solids) {
      this.paths = Paths.of(arena.solids, ROOM);
      this.trees = arena.solids.list.filter((s) => s.r !== undefined && s.stuff === "wood" && s.y1 > 1.5);
      // Their ways went through the town as it was.
      for (const b of this.bots.values()) if (b.mind) Object.assign(b.mind, { goal: null, way: [] });
    }
    for (const [id, b] of this.bots) {
      const p = arena.players.get(id);
      if (p) this.play(arena, this.paths, p, b, now);
      else this.bots.delete(id);
    }
    const out = arena.tick(now);
    this.hear(arena, out, now);
    return out;
  }

  // MARK: Coming and going

  private fill(arena: Arena, now: number): void {
    // Once a Battle Royale is on, whoever is in it is in it.
    if (arena.players.size === 0 || arena.isRoyale || now < this.changeAt) return;
    const { people } = arena;
    const on = TEAMS.map((team) => people.filter((p) => p.team === team).length);
    // The raid's boss is for people: while it is coming, or out, the bots go home.
    const want = arena.breakout ? 0 : Math.max(arena.royale ? BOTS_A_SIDE_ROYALE : BOTS_A_SIDE, ...on);
    for (const [i, team] of TEAMS.entries()) {
      const mine = [...arena.players.values()].filter((p) => p.team === team && isBot(p.info.id));
      const short = want - on[i]! - mine.length;
      if (short === 0) continue;
      if (short > 0) this.join(arena, team, now);
      else {
        // One too many. Not out of thin air: whoever is down, or where nobody looks.
        const spare = mine.find((p) => !p.alive || !people.some((o) => isInView(arena, o, p)));
        if (!spare) continue;
        arena.leave(spare.info.id);
      }
      this.changeAt = now + CHANGE_MS;
      return;
    }
  }

  private join(arena: Arena, team: Player["team"], now: number): void {
    const free = CAST.map((who, i) => ({ ...who, id: botId(i) })).filter(({ id }) => !arena.players.has(id));
    if (free.length === 0) return;
    const { id, name, look, gun, skill } = pick(free, this.random);
    const carries =
      GUNS[gun].slot === 0 ? ([gun, "pistol", "knife"] as const) : ([null, gun, "knife"] as const);
    arena.join({ id, name, look, level: BOT_LEVEL, companyId: null, skins: {} }, carries, now, team);
    this.bots.set(id, { gun, skill: skillOf(skill), seq: 0, due: 0, at: now, mind: null });
  }

  // MARK: What it notices

  /** Shots and hits turn heads. */
  private hear(arena: Arena, out: Outcome, now: number): void {
    for (const { id, gun } of out.tick.shots) {
      const by = arena.players.get(id);
      if (!by) continue;
      const { x, z } = by.fighter.body;
      for (const [botId, { mind }] of this.bots) {
        const p = arena.players.get(botId);
        if (!p || !mind || p === by || arena.areFriends(p, by)) continue;
        const isFresh = mind.noise && now - mind.noise.at < LISTEN_MS;
        if (
          !isFresh &&
          this.random() < (arena.isRoyale ? 0.15 : 1) &&
          Math.hypot(x - mind.x, z - mind.z) < GUNS[gun].loud * EARSHOT
        )
          mind.noise = { x, z, at: now };
      }
    }
    for (const [id, { by, x, z }] of out.hurts) {
      const mind = this.bots.get(id)?.mind;
      if (mind && by !== null) mind.noise = { x, z, at: now };
    }
  }

  /** The nearest enemy it can see; the one it is at already counts as nearer. */
  private look(arena: Arena, p: Player, m: Mind, now: number): void {
    const { body } = p.fighter;
    const eye = { x: body.x, y: body.y + eyeOf(body.duck), z: body.z };
    let best: Player | null = null;
    let least = Number.POSITIVE_INFINITY;
    for (const o of arena.players.values()) {
      // Whoever has only just come back is left alone: nobody waits for a shield to go.
      if (o === p || !o.alive || now < o.shieldTill || arena.areFriends(p, o)) continue;
      const at = o.fighter.body;
      const far = Math.hypot(at.x - body.x, at.z - body.z);
      const isSame = m.foe?.id === o.info.id;
      const counts = isSame ? far - 4 : far;
      if (far > SIGHT || counts >= least) continue;
      const aside = Math.abs(turnFrom(m.yaw, towards(body, at.x, at.z)));
      if (!isSame && far > FEELS && aside > HALF_VIEW) continue;
      if (!canSee(eye, { x: at.x, y: at.y + tallOf(at.duck) * 0.75, z: at.z }, arena.solids)) continue;
      if (far > LEAVES_NEAR && this.trees.some((t) => isBetween(body, at, t))) continue;
      [best, least] = [o, counts];
    }
    if (!best) {
      if (m.foe) m.foe.inSight = false;
      if (m.foe && now - m.foe.seenAt > HUNT_MS) m.foe = null;
      return;
    }
    if (m.foe?.id === best.info.id) {
      // Lost for a while, they are a surprise all over again.
      if (now - m.foe.seenAt > STARE_MS) m.foe.since = now;
      Object.assign(m.foe, { inSight: true, seenAt: now });
      return;
    }
    const { x, y, z } = best.fighter.body;
    const up = this.random() < 0.08 ? 0.9 : 0.5;
    m.foe = { id: best.info.id, since: now, seenAt: now, inSight: true, x, y, z, vx: 0, vz: 0, up };
  }

  // MARK: Where it goes

  /** On its way to wherever it wants to be: the way it has will do, unless that is somewhere else by now. */
  private plan(arena: Arena, paths: Paths, p: Player, b: Bot, m: Mind, now: number): void {
    const wish = this.wish(arena, p, b, m, now);
    if (!wish) {
      m.goal = null;
      m.way = [];
      return;
    }
    const { why, x, z, near } = wish;
    const { goal } = m;
    const isOnIt =
      goal?.why === why &&
      m.way.length > 0 &&
      (why === "roam" ? now < goal.till : Math.hypot(goal.spot.x - x, goal.spot.z - z) <= near + 2.5);
    if (isOnIt) return;
    const spot = why === "roam" ? this.somewhere(arena, p) : this.spotNear(arena, x, z, near);
    m.goal = { spot, why, till: now + ROAM_MS };
    m.way = paths.way(p.fighter.body, spot) ?? [];
  }

  /** Where it wants to be, the most pressing first; null: right here. */
  private wish(arena: Arena, p: Player, b: Bot, m: Mind, now: number): Wish | null {
    const { body } = p.fighter;
    const { foe, noise } = m;
    const farTo = (at: { x: number; z: number }) => Math.hypot(at.x - body.x, at.z - body.z);
    const royale = arena.royale?.phase === "on" ? arena.royale : null;
    if (royale?.ring) {
      const { ring } = royale;
      const isLate =
        now > ring.closesAt - HEAD_START_MS && isOutside(body, { ...ring.to, r: ring.to.r * 0.9 });
      if (isLate || isOutside(body, circleAt(ring, now)))
        return { why: "safe", x: ring.to.x, z: ring.to.z, near: ring.to.r * 0.6 };
    }
    // Close enough, it dances. Too far off, it comes nearer, round whatever is in between.
    if (foe?.inSight)
      return farTo(foe) > RANGE[b.gun].far ? { why: "hunt", x: foe.x, z: foe.z, near: 0 } : null;
    const kit = p.hp < POORLY ? royale?.kits.find((k) => farTo(k) < KIT_NEAR) : undefined;
    if (kit) return { why: "kit", x: kit.x, z: kit.z, near: 0 };
    // Once it is where they were last, or where the noise came from, and nobody is about, that was that.
    if (foe && (farTo(foe) > THERE || now - foe.seenAt < STARE_MS))
      return { why: "hunt", x: foe.x, z: foe.z, near: 0 };
    m.foe = null;
    if (noise && now - noise.at < CURIOUS_MS && farTo(noise) > THERE)
      return { why: "noise", x: noise.x, z: noise.z, near: 4 };
    return { why: "roam", x: 0, z: 0, near: 0 };
  }

  /** Somewhere one can stand, within `r` of (x, z), or as near as there is. */
  private spotNear(arena: Arena, x: number, z: number, r: number): Spot {
    const far = ([sx, sz]: readonly [number, number]) => Math.hypot(sx - x, sz - z);
    const inside = arena.spots.filter((s) => far(s) <= r);
    if (inside.length > 0) return spotAt(pick(inside, this.random));
    return spotAt(arena.spots.reduce((a, s) => (far(s) < far(a) ? s : a), arena.spots[0] ?? [x, z]));
  }

  /** Where to look for a fight: mostly about where an enemy is, people before bots, or it would be a long wait. */
  private somewhere(arena: Arena, p: Player): Spot {
    const ring = arena.royale?.phase === "on" ? arena.royale.ring : null;
    const foes = [...arena.players.values()].filter((o) => o !== p && o.alive && !arena.areFriends(p, o));
    const people = foes.filter((o) => !isBot(o.info.id));
    const near = people.length > 0 && this.random() < 0.5 ? people : foes;
    // With one life they keep to themselves, or it would be over before the circle has moved.
    if (near.length > 0 && this.random() < (ring ? 0.12 : 0.75)) {
      const { x, z } = pick(near, this.random).fighter.body;
      const spot = this.spotNear(arena, x, z, 9);
      if (!ring || !isOutside(spot, ring.to)) return spot;
    }
    if (ring) return this.spotNear(arena, ring.to.x, ring.to.z, ring.to.r * 0.8);
    return arena.spots.length > 0 ? spotAt(pick(arena.spots, this.random)) : { x: 0, z: 0 };
  }

  // MARK: What it presses

  private play(arena: Arena, paths: Paths, p: Player, b: Bot, now: number): void {
    const passed = now - b.at;
    b.at = now;
    b.due = Math.min(MOST_DUE, b.due + (passed * TICK_RATE) / 1000);
    const n = Math.floor(b.due);
    b.due -= n;
    const m = this.mindOf(p, b, now);
    if (m && now >= m.thinkAt) {
      m.thinkAt = now + THINK_MS;
      this.look(arena, p, m, now);
      this.plan(arena, paths, p, b, m, now);
      this.shortcut(paths, p, m);
      this.unstick(p, m, now);
    }
    if (m?.foe?.inSight) follow(m.foe, arena.players.get(m.foe.id), passed);
    const commands: Command[] = [];
    for (let i = 0; i < n; i++) {
      const t = now - ((n - 1 - i) * 1000) / TICK_RATE;
      const keys = m ? this.press(p, b, m, t, arena.isPeace) : 0;
      // The sidearm is in the second slot, for whoever has nothing longer.
      const slot = p.guns[0] ? 0 : 1;
      commands.push({ seq: ++b.seq, keys, yaw: m?.yaw ?? p.yaw, pitch: m?.pitch ?? 0, slot });
    }
    if (commands.length > 0) arena.command(p.info.id, { at: now, commands }, now);
  }

  /** What it had in mind, or a new mind when it has just come (back) or been put somewhere. */
  private mindOf(p: Player, b: Bot, now: number): Mind | null {
    const { x, z } = p.fighter.body;
    if (!p.alive) b.mind = null;
    else if (!b.mind || Math.hypot(x - b.mind.x, z - b.mind.z) > 2)
      b.mind = {
        yaw: this.random() * Math.PI * 2,
        pitch: 0,
        x,
        z,
        // Not all of them in the same tick.
        thinkAt: now + this.random() * THINK_MS,
        foe: null,
        noise: null,
        goal: null,
        way: [],
        off: [0, 0],
        offTo: [0, 0],
        offAt: 0,
        side: this.random() < 0.5 ? 1 : -1,
        sideAt: 0,
        fireTill: 0,
        restTill: 0,
        stood: { x, z, at: now },
        jumpTill: 0,
      };
    if (b.mind) Object.assign(b.mind, { x, z });
    return b.mind;
  }

  /** Cuts the corners of its way that needn't be walked round. */
  private shortcut(paths: Paths, p: Player, m: Mind): void {
    for (let far = Math.min(8, m.way.length - 1); far > 0; far--)
      if (paths.isStraight(p.fighter.body, m.way[far]!)) {
        m.way.splice(0, far);
        return;
      }
  }

  /** Getting nowhere: a jump, the other way round, and another way there. */
  private unstick(p: Player, m: Mind, now: number): void {
    if (now - m.stood.at < 500) return;
    const { x, z } = p.fighter.body;
    const isStuck = m.way.length > 0 && Math.hypot(x - m.stood.x, z - m.stood.z) < 0.35;
    m.stood = { x, z, at: now };
    if (!isStuck) return;
    m.jumpTill = now + 120;
    m.side = -m.side;
    m.goal = null;
    m.way = [];
  }

  private press(p: Player, b: Bot, m: Mind, now: number, isPeace: boolean): number {
    const { body, arms } = p.fighter;
    const { foe, noise } = m;
    const { skill } = b;
    while (m.way[0] && Math.hypot(m.way[0].x - body.x, m.way[0].z - body.z) < 0.3) m.way.shift();
    const next = m.way[0];

    // Where to look: at them, where they went, where that came from, or where it is going.
    const isAtThem = foe !== null && now - foe.seenAt < STARE_MS;
    let far = 0;
    let yaw = m.yaw;
    let pitch = 0;
    if (isAtThem) {
      const ahead = (FOLLOW_MS / 1000) * skill.lead * 2;
      const [x, z] = [foe.x + foe.vx * ahead, foe.z + foe.vz * ahead];
      far = Math.hypot(x - body.x, z - body.z);
      yaw = towards(body, x, z);
      pitch = Math.atan2(foe.y + foe.up - (body.y + eyeOf(body.duck)), Math.max(0.3, far));
      this.waver(m, foe, skill, now);
    } else if (noise && now - noise.at < LISTEN_MS) yaw = towards(body, noise.x, noise.z);
    else if (next) yaw = towards(body, next.x, next.z);
    const [offYaw, offPitch] = isAtThem ? m.off : [0, 0];
    const most = skill.turn * TICK;
    // It pulls down against the climb, as well as it can.
    const [dy, dp] = [
      turnFrom(m.yaw, yaw + offYaw - arms.kickYaw * skill.lead),
      pitch + offPitch - arms.kickPitch * skill.lead - m.pitch,
    ];
    m.yaw += clamp(dy * 0.2, -most, most);
    m.pitch += clamp(dp * 0.2, -most, most);

    let keys = now < m.jumpTill ? KEY.jump : 0;
    if (next) {
      keys |= keysFor(turnFrom(m.yaw, towards(body, next.x, next.z)));
      const isInAHurry = m.goal?.why === "safe" || (!isAtThem && m.way.length > 4);
      if (isInAHurry) keys |= KEY.sprint;
    } else if (foe?.inSight) keys |= this.dance(m, RANGE[b.gun], far, now);

    if (foe?.inSight && !isPeace && now - foe.since > skill.reactMs) {
      const range = RANGE[b.gun];
      // Near enough to where it means to aim. That it means wrong it doesn't know.
      const isOn = Math.abs(dy) < Math.atan2(0.3, far) + 0.02 && Math.abs(dp) < 0.12;
      if (far > 9 && gunIn(arms).slot === GUNS[b.gun].slot) keys |= KEY.aim;
      if (isOn && far < range.most) keys |= this.trigger(p, b, m, far, now);
    } else if (!foe && arms.rounds[arms.slot]! < gunIn(arms).mag * 0.6) keys |= KEY.reload;
    return keys;
  }

  /** Its aim wanders about them: widely at first, and when they run; less the longer it has them. */
  private waver(m: Mind, foe: Foe, skill: Skill, now: number): void {
    if (now >= m.offAt) {
      const settled = lerp(1, 0.45, clamp((now - foe.since) / 3500, 0, 1));
      const running = 1 + Math.hypot(foe.vx, foe.vz) * 0.12;
      const by = skill.error * settled * running * (isBot(foe.id) ? SLOPPY : 1);
      // Two dice, not one: near the middle more often than far off it.
      const stray = () => (this.random() + this.random() - 1) * by;
      m.offTo = [stray(), stray() * 0.6];
      m.offAt = now + lerp(180, 480, this.random());
    }
    for (const i of [0, 1] as const) m.off[i] += (m.offTo[i] - m.off[i]) * 0.12;
  }

  /** In a fight and close enough: from side to side, and not nearer than its gun likes. */
  private dance(m: Mind, range: { near: number }, far: number, now: number): number {
    if (now >= m.sideAt) {
      // Now and then it stands still, to aim.
      m.side = this.random() < 0.25 ? 0 : m.side > 0 ? -1 : 1;
      m.sideAt = now + lerp(300, 1100, this.random());
    }
    const step = m.side === 0 ? 0 : m.side > 0 ? KEY.left : KEY.right;
    return far < range.near ? step | KEY.back : step;
  }

  /** The trigger: a tap at a time, or in bursts, shorter the further off they are. */
  private trigger(p: Player, b: Bot, m: Mind, far: number, now: number): number {
    const gun = gunIn(p.fighter.arms);
    if (p.fighter.arms.reload > 0 || p.fighter.arms.wait > 0) return 0;
    if (!gun.auto) {
      if (now < m.restTill) return 0;
      m.restTill =
        now + Math.max(gun.gapMs, b.skill.tapMs * (1 + far / 30)) * lerp(0.85, 1.35, this.random());
      return KEY.fire;
    }
    if (now >= m.restTill) {
      m.fireTill = now + (far < 7 ? lerp(350, 800, this.random()) : lerp(160, 360, this.random()));
      m.restTill = m.fireTill + lerp(350, 900, this.random());
    }
    return now < m.fireTill ? KEY.fire : 0;
  }
}

/** Keeps an eye on them: it is always a little late. */
function follow(foe: Foe, them: Player | undefined, ms: number): void {
  if (!them) return;
  const { x, y, z, vx, vz } = them.fighter.body;
  const k = 1 - Math.exp(-ms / FOLLOW_MS);
  const l = 1 - Math.exp(-ms / LEAD_MS);
  foe.x += (x - foe.x) * k;
  foe.y += (y - foe.y) * k;
  foe.z += (z - foe.z) * k;
  foe.vx += (vx - foe.vx) * l;
  foe.vz += (vz - foe.vz) * l;
}

/** Whether tree `t` stands between `a` and `b`. */
function isBetween(a: { x: number; z: number }, b: { x: number; z: number }, t: Solid): boolean {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const [tx, tz] = [(t.x0 + t.x1) / 2 - a.x, (t.z0 + t.z1) / 2 - a.z];
  const along = clamp((tx * dx + tz * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(tx - dx * along, tz - dz * along) < LEAVES;
}

/** Whether `who` may have `p` on their screen. */
function isInView(arena: Arena, who: Player, p: Player): boolean {
  const [a, b] = [who.fighter.body, p.fighter.body];
  return who.alive && canSee({ x: a.x, y: a.y + 1, z: a.z }, { x: b.x, y: b.y + 0.7, z: b.z }, arena.solids);
}
