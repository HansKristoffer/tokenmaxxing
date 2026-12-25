import { describe, expect, test } from "bun:test";
import { Arena, FULL_HP, type Outcome, type Player } from "../../src/fps/arena.ts";
import { isClear, KEY, TICK_RATE, ticksOf } from "../../src/fps/body.ts";
import {
  BOSS_BACKSTAB,
  BOSS_CLEAR,
  BOSS_HEAD,
  BOSS_HIT,
  BOSS_WAYS,
  BREAKOUT_LOBBY_MS,
  BREAKOUT_MS,
  BREAKOUT_PAUSE_MS,
  BREAKOUT_REST_MS,
  bossHp,
  bossSays,
  bossShot,
  EMERGE_MS,
  FLEE_MS,
  foeDamage,
  HOME_MS,
  MINION,
  MINION_FALL_MS,
  type RaidStanding,
  REEL_MS,
  SLAM_DAMAGE,
  SOFTEN_MOST,
  shootFoe,
  waysOf,
} from "../../src/fps/breakout.ts";
import { BreakoutSim, type FoeTarget, gateOf, type Stepped } from "../../src/fps/breakout-sim.ts";
import { BACKSTAB, damageOf, GUN_IDS, GUNS, type GunId, loadoutOf, type Slot } from "../../src/fps/guns.ts";
import { Paths } from "../../src/fps/paths.ts";
import { canSee } from "../../src/fps/rays.ts";
import { type Solid, Solids, townSolids } from "../../src/fps/solids.ts";
import { spawnSpots } from "../../src/fps/spots.ts";
import { readTick, type Tick, writeTick } from "../../src/fps/wire.ts";
import { townMap } from "../../src/maps.ts";
import { defaultLook } from "../../src/world.ts";

const ground = { x0: 0, z0: 0, x1: 60, z1: 60 };
const field = new Solids([], ground);
/** A wall right across the field at `z`, but for a way round at the far end. */
const wall = (z: number): Solid => ({ x0: 0, z0: z, x1: 45, z1: z + 0.2, y0: 0, y1: 6, stuff: "stone" });
const spots = Array.from({ length: 144 }, (_, i): [number, number] => [
  3 + (i % 12) * 5,
  3 + Math.floor(i / 12) * 5,
]);
const GATE = { x: 30, z: 20 };
const guns = loadoutOf(new Set(), []);
const who = (id: number) => ({
  id,
  name: `p${id}`,
  look: defaultLook(id),
  level: 3,
  companyId: null,
  skins: {},
});
const standing = (boss: string, share = 0): RaidStanding => ({ boss, name: boss, emoji: "⏳", share });
const seeded = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};
const at = (id: number, x: number, z: number, more: Partial<FoeTarget> = {}): FoeTarget => ({
  id,
  x,
  y: 0,
  z,
  duck: 0,
  shielded: false,
  ...more,
});

/** A boss on a clock wound by hand, and whoever `targets` says is there. */
function sim({ boss = "rate-limit", solids = field, players = 1, gate = GATE, random = seeded(5) } = {}) {
  let now = 1000;
  const s = new BreakoutSim({ boss, softened: 0, players, gate, solids, now, random });
  const step = (targets: readonly FoeTarget[]): Stepped => {
    now += 33;
    return s.step(now, targets);
  };
  /** Every step of `ms`. */
  const run = (ms: number, targets: readonly FoeTarget[]): Stepped[] =>
    Array.from({ length: Math.ceil(ms / 33) }, () => step(targets));
  /** Steps until one does something, or a minute has gone by. */
  const until = (targets: readonly FoeTarget[], is: (did: Stepped) => boolean): Stepped => {
    for (let i = 0; i < 2000; i++) {
      const did = step(targets);
      if (is(did)) return did;
    }
    throw new Error("it never did");
  };
  const theBoss = () => s.seen(now).find((f) => f.kind === "boss")!;
  const minions = () => s.seen(now).filter((f) => f.kind === "minion");
  return { s, step, run, until, boss: theBoss, minions, now: () => now };
}

/** An arena of `n` on a clock that is wound by hand, everyone at the keys. */
function room(n: number, solids = field) {
  let now = 1_000_000;
  const arena = new Arena(solids, spots, now, seeded(11));
  const seqs = new Map<number, number>();
  /** One command from `p`, right now. */
  const press = (p: Player, keys: number, yaw = 0, pitch = 0, slot: Slot = 1) => {
    const seq = seqs.get(p.info.id) ?? 1;
    seqs.set(p.info.id, seq + 1);
    arena.command(p.info.id, { at: now, commands: [{ seq, keys, yaw, pitch, slot }] }, now);
  };
  const join = (id: number) => {
    const p = arena.join(who(id), guns, now);
    press(p, 0);
    return p;
  };
  const players = Array.from({ length: n }, (_, i) => join(i + 1));
  const run = (ms: number): Outcome[] => {
    const out: Outcome[] = [];
    for (const end = now + ms; now < end;) {
      now += 33;
      out.push(arena.tick(now));
    }
    return out;
  };
  const put = (p: Player, x: number, z: number) => Object.assign(p.fighter.body, { x, z, vx: 0, vz: 0 });
  /** The breakout called, come out and on its feet. */
  const open = (boss = "rate-limit") => {
    expect(arena.callBreakout(1, standing(boss), now, GATE)).toBe(true);
    run(BREAKOUT_LOBBY_MS + 50);
    run(EMERGE_MS + 50);
    expect(arena.breakout?.phase).toBe("on");
  };
  /** The fight itself, which the arena keeps to itself: a shortcut past shooting a boss down. */
  const inside = () => (arena as unknown as { sim: BreakoutSim }).sim;
  /** `by` brings the boss down, whatever is left of it (its id is the first). */
  const fell = (by: number) => inside().hit(1, 1e9, by, "sniper", now);
  return { arena, players, join, run, put, press, open, inside, fell, now: () => now };
}

/** A pistol shot from `p`, standing where they are, at (x, y, z); the ticks of the next while. */
function shoot(r: ReturnType<typeof room>, p: Player, x: number, y: number, z: number): Outcome[] {
  const { body } = p.fighter;
  const yaw = Math.atan2(x - body.x, z - body.z);
  const pitch = Math.atan2(y - 1, Math.hypot(x - body.x, z - body.z));
  // Long enough for the gun to be up and still again: it is commands that pass the time for it.
  const before: Outcome[] = [];
  for (let i = 0; i < 24; i++) {
    r.press(p, 0, yaw, pitch);
    r.press(p, 0, yaw, pitch);
    before.push(...r.run(33));
  }
  r.press(p, KEY.fire, yaw, pitch);
  const after = r.run(33);
  return [...before, ...after];
}

describe("the gate", () => {
  test("it comes out after a while, and nothing hurts it, or anybody, while it does", () => {
    const r = room(1);
    const [p] = r.players as [Player];
    expect(r.arena.callBreakout(1, standing("rate-limit"), r.now(), GATE)).toBe(true);
    expect(r.arena.breakout).toMatchObject({ phase: "soon", by: 1, boss: "rate-limit", won: null });
    expect(r.run(BREAKOUT_LOBBY_MS - 100).flatMap((o) => o.tick.foes)).toEqual([]);
    const out = r.run(200);
    expect(out.some((o) => o.breakoutChanged)).toBe(true);
    expect(r.arena.breakout).toMatchObject({ phase: "on", hp: bossHp("rate-limit", 1) });
    expect(out.at(-1)!.tick.foes).toMatchObject([{ kind: "boss", act: "rise", x: GATE.x, z: GATE.z, hp: 1 }]);
    r.put(p, GATE.x, GATE.z + 2);
    const rising = shoot(r, p, GATE.x, 1, GATE.z);
    expect(rising.flatMap((o) => o.tick.shots)[0]?.ends[0]?.met).toBe("person");
    expect(rising.flatMap((o) => o.hits)).toEqual([]);
    expect(rising.flatMap((o) => o.hurts)).toEqual([]);
    expect(r.run(EMERGE_MS).at(-1)!.tick.foes[0]).toMatchObject({ act: "walk", hp: 1 });
  });

  test("what the town has burned off in the raid, it comes out without", () => {
    const r = room(2);
    r.arena.callBreakout(1, standing("invoice", 1), r.now(), GATE);
    expect(r.arena.breakout!.softened).toBe(SOFTEN_MOST);
    const out = r.run(BREAKOUT_LOBBY_MS + 50);
    expect(r.arena.breakout!.hp).toBe(bossHp("invoice", 2));
    expect(out.at(-1)!.tick.foes[0]!.hp).toBeCloseTo(1 - SOFTEN_MOST, 3);
  });

  test("it and a Battle Royale keep out of each other's way, coming, on and over", () => {
    const r = room(2);
    r.arena.callRoyale(1, r.now());
    expect(r.arena.callBreakout(1, standing("rate-limit"), r.now(), GATE)).toBe(false);
    r.arena.royale = null;

    r.arena.callBreakout(1, standing("rate-limit"), r.now(), GATE);
    const neither = () => {
      expect(r.arena.callRoyale(2, r.now())).toBe(false);
      expect(r.arena.callBreakout(2, standing("invoice"), r.now(), GATE)).toBe(false);
    };
    neither();
    r.run(BREAKOUT_LOBBY_MS + EMERGE_MS + 100);
    neither();
    r.fell(1);
    r.run(100);
    expect(r.arena.breakout!.phase).toBe("over");
    neither();
  });
});

describe("a breakout", () => {
  test("everybody is on one side, and somebody who comes halfway is in it", () => {
    const r = room(2);
    const [a, b] = r.players as [Player, Player];
    expect(a.team).not.toBe(b.team);
    r.open();
    r.put(a, 5, 50);
    r.put(b, 5, 55);
    a.hp = b.hp = FULL_HP;
    const out = shoot(r, a, 5, 0.6, 55);
    expect(out.flatMap((o) => o.hits)).toEqual([]);
    expect(b.hp).toBe(FULL_HP);
    const late = r.join(3);
    expect(late.alive).toBe(true);
    expect(r.run(33)[0]!.tick.seen.map((s) => s.id)).toContain(3);
  });

  test("a hit to its head pays more, and a knife does too", () => {
    const hitOn = (y: number) => {
      const r = room(1);
      const [p] = r.players as [Player];
      r.open();
      r.put(p, GATE.x, GATE.z + 9);
      p.hp = 10_000;
      const out = shoot(r, p, GATE.x, y, r.run(33)[0]!.tick.foes[0]!.z);
      return { hit: out.flatMap((o) => o.hits)[0]![1], out };
    };
    const body = hitOn(1.3).hit;
    const head = hitOn(3).hit;
    expect(body).toMatchObject({ victim: 1, foe: "boss", head: false, killed: false });
    expect(head).toMatchObject({ foe: "boss", head: true });
    // Near enough for all of what a pistol does to it.
    expect(damageOf(GUNS.pistol, "body", 8)).toBe(GUNS.pistol.damage);
    expect(body.damage).toBe(BOSS_HIT.pistol);
    expect(head.damage).toBe(BOSS_HIT.pistol * BOSS_HEAD);
    expect(head.boss).toEqual({ gun: "pistol", total: head.damage });

    const r = room(1);
    const [p] = r.players as [Player];
    r.open();
    const boss = r.run(33)[0]!.tick.foes[0]!;
    r.put(p, boss.x, boss.z + 1.9);
    // The knife out, then a stab.
    for (let i = 0; i < 20; i++) {
      r.press(p, 0, Math.PI, 0, 2);
      r.press(p, 0, Math.PI, 0, 2);
      r.run(33);
    }
    r.press(p, KEY.fire, Math.PI, 0, 2);
    expect(r.run(33)[0]!.hits[0]![1]).toMatchObject({
      foe: "boss",
      damage: BOSS_HIT.knife,
      boss: { gun: "knife", total: BOSS_HIT.knife },
    });
  });

  test("boss damage follows the player and weapon, excluding robots and excess damage", () => {
    const r = room(2);
    r.open();
    const sim = r.inside();
    const robot = sim.seen(r.now()).find((f) => f.kind === "minion")!;
    expect(sim.hit(robot.id, 12, 1, "shotgun", r.now())?.damage).toBe(12);
    expect(r.arena.bossDamage(1)).toEqual({});
    sim.hit(1, 28, 1, "pistol", r.now());
    sim.hit(1, 28, 1, "pistol", r.now());
    sim.hit(1, 27, 1, "m4", r.now());
    r.arena.leave(1);
    r.join(1);
    expect(r.arena.bossDamage(1)).toEqual({ pistol: 56, m4: 27 });
    expect(r.arena.bossDamage(2)).toEqual({});
    const left = sim.maxHp - 83;
    r.fell(2);
    expect(r.arena.bossDamage(2)).toEqual({ sniper: left });
    expect(sim.tally()).toEqual([
      { id: 2, damage: left },
      { id: 1, damage: 83 },
    ]);
    r.run(BREAKOUT_PAUSE_MS + 100);
    expect(r.arena.bossDamage(1)).toEqual({});
  });

  test("walls stop shots", () => {
    const r = room(1, new Solids([wall(26)], ground));
    const [p] = r.players as [Player];
    r.open();
    r.put(p, GATE.x, 32);
    const boss = r.run(33)[0]!.tick.foes[0]!;
    const out = shoot(r, p, boss.x, 1.3, boss.z);
    expect(out.flatMap((o) => o.tick.shots)[0]!.ends[0]!.met).toBe("stone");
    expect(out.flatMap((o) => o.hits)).toEqual([]);
  });

  test("dying in it costs the round nothing, and one gets up again", () => {
    const r = room(2);
    const [a] = r.players as [Player];
    r.open();
    const boss = r.run(33)[0]!.tick.foes[0]!;
    r.put(a, boss.x, boss.z + 1.2);
    a.hp = 1;
    const out = r.run(12_000);
    const kill = out.flatMap((o) => o.kills).find((k) => k.victim === 1)!;
    expect(kill).toMatchObject({ killer: null, head: false });
    expect(["boss", "minion"]).toContain(kill.gun);
    expect(out.flatMap((o) => o.hurts).find(([id]) => id === 1)![1]).toMatchObject({
      by: null,
      foe: kill.gun as "boss",
    });
    expect(r.arena.score).toMatchObject({ tabs: 0, spaces: 0 });
    expect(a.deaths).toBeGreaterThan(0);
    expect(a.alive || a.backAt > r.now() - 100).toBe(true);
  });

  test("the boss down, the town has won: who hurt it is told, and then it is back to the usual", () => {
    const r = room(3);
    const [a] = r.players as [Player];
    r.open();
    r.inside().hit(1, 500, 2, "m4", r.now());
    expect(r.fell(1)).toMatchObject({ kind: "boss", killed: true });
    const out = r.run(50);
    expect(r.arena.breakout).toMatchObject({ phase: "over", won: true });
    expect(r.arena.breakout!.tally.map((t) => t.id)).toEqual([1, 2]);
    expect(out.map((o) => o.felled).filter(Boolean)).toEqual([[1, 2]]);
    // Said once, for the town to take off it in the raid; and what the town makes of that, everybody hears.
    expect(out.map((o) => o.fought).filter(Boolean)).toEqual([r.arena.breakout!.tally]);
    expect(r.arena.breakout!.raid).toBeNull();
    r.arena.dent({ off: 12e6, left: 3e9 });
    expect(r.run(33)[0]!.breakoutChanged).toBe(true);
    expect(r.arena.breakout!.raid).toEqual({ off: 12e6, left: 3e9 });
    expect(out.at(-1)!.tick.foes[0]).toMatchObject({ kind: "boss", act: "reel", hp: 0 });
    expect(
      out
        .at(-1)!
        .tick.foes.slice(1)
        .every((f) => f.act === "fall"),
    ).toBe(true);
    // Nobody is hurt while it is over, and it has gone in at its gate before it is.
    const hp = a.hp;
    r.run(REEL_MS + FLEE_MS + HOME_MS + 200);
    expect(r.run(33)[0]!.tick.foes).toEqual([]);
    expect(a.hp).toBeGreaterThanOrEqual(hp);
    r.run(BREAKOUT_PAUSE_MS);
    expect(r.arena.breakout).toBeNull();
    expect(r.arena.isBreakout).toBe(false);
    expect(r.arena.score).toMatchObject({ tabs: 0, spaces: 0, phase: "play" });
    expect(r.players.every((p) => p.alive && p.hp === FULL_HP)).toBe(true);
    expect(r.players.map((p) => p.team).sort()).not.toEqual(["tabs", "tabs", "tabs"]);
    expect(r.arena.breakoutRest(r.now())).toBeGreaterThan(BREAKOUT_REST_MS - BREAKOUT_PAUSE_MS - 10_000);
    expect(r.arena.callRoyale(1, r.now())).toBe(true);
  });

  test("still up when the time is, it has had enough and goes back down", () => {
    const r = room(1);
    r.open();
    r.inside().hit(1, 7e6, 1, "m4", r.now());
    const out = r.run(BREAKOUT_MS);
    expect(r.arena.breakout).toMatchObject({ phase: "over", won: false });
    expect(out.every((o) => o.felled === null)).toBe(true);
    expect(out.map((o) => o.fought).filter(Boolean)).toEqual([[{ id: 1, damage: 7e6 }]]);
    // Off home it goes, robots and all, with what is left of its health.
    expect(out.at(-1)!.tick.foes.map((f) => f.act)).toContain("flee");
    expect(out.at(-1)!.tick.foes[0]!.hp).toBeGreaterThan(0);
    // Whatever was in the air is told to be gone.
    const thrown = new Set(out.flatMap((o) => o.tick.orbs.map((orb) => orb.id)));
    expect(thrown.size).toBeGreaterThan(0);
    r.run(BREAKOUT_PAUSE_MS);
    expect(r.arena.breakout).toBeNull();
    expect(r.arena.score.phase).toBe("play");
  });

  test("everybody gone, there is none", () => {
    const r = room(1);
    r.arena.callBreakout(1, standing("rate-limit"), r.now(), GATE);
    r.arena.leave(1);
    const [out] = r.run(33);
    expect(out!.breakoutChanged).toBe(true);
    expect(r.arena.breakout).toBeNull();
    // It never came out, so the gate has nothing to rest from.
    expect(r.arena.breakoutRest(r.now())).toBe(0);

    // Walked out on halfway, what was done to it counts all the same.
    expect(out!.fought).toBeNull();
    r.join(2);
    r.open();
    r.inside().hit(1, 3e6, 2, "m4", r.now());
    r.arena.leave(2);
    expect(r.run(33)[0]!.fought).toEqual([{ id: 2, damage: 3e6 }]);
    expect(r.arena.breakout).toBeNull();
    expect(r.arena.breakoutRest(r.now())).toBeGreaterThan(0);
  });
});

describe("what the guns do to it", () => {
  test("a shot from inside it always hits, and none hits one that is down or gone home", () => {
    const level = { x: 5, y: 1, z: 5, dx: 1, dy: 0, dz: 0 };
    const inside = { kind: "boss", x: 5, z: 5 } as const;
    const ahead = { kind: "boss", x: 9, z: 5 } as const;
    expect(shootFoe(level, { ...inside, act: "walk" }, 50)).toEqual({ at: 0, head: false });
    expect(shootFoe(level, { ...ahead, act: "flee" }, 50)?.at).toBeLessThan(4);
    for (const act of ["fall", "home"] as const) {
      expect(shootFoe(level, { ...inside, act }, 50)).toBeNull();
      expect(shootFoe(level, { ...ahead, act }, 50)).toBeNull();
    }
  });

  test("a hit is hundreds of thousands, or a million and something, whatever you hit it with", () => {
    for (const id of GUN_IDS)
      for (const head of [false, true])
        expect(bossSays(bossShot(id, head))).toMatch(/^([1-9]\d\dK|1(\.\d\d?)?M)$/);
  });

  test("a running total goes on up, without noughts after the point", () => {
    expect([0, 130_000, 995_000, 1e6, 1.95e6, 10e6, 24.44e6].map(bossSays)).toEqual([
      "0",
      "130K",
      "995K",
      "1M",
      "1.95M",
      "10M",
      "24.4M",
    ]);
  });

  test("what costs coins does more to it than the free pistol does, reloads and all", () => {
    /** Tokens a second, holding on to the trigger from `far` tiles off. */
    const rate = (id: GunId, far: number, head: boolean) => {
      const gun = GUNS[id];
      const magS = (gun.mag * ticksOf(gun.gapMs)) / TICK_RATE + gun.reloadMs / 1000;
      return (foeDamage(gun, "boss", head, far) * gun.pellets * gun.mag) / magS;
    };
    for (const id of GUN_IDS.filter((g) => GUNS[g].price > 0))
      for (const head of [false, true])
        for (const far of [2, 8])
          expect(rate(id, far, head), id).toBeGreaterThan(rate("pistol", far, head) * 1.25);
  });

  test("from behind a knife does a little more to it, and to a robot all it does to a person", () => {
    const knife = (kind: "boss" | "minion") =>
      foeDamage(GUNS.knife, kind, false, 1, true) / foeDamage(GUNS.knife, kind, false, 1);
    expect(knife("boss")).toBeCloseTo(BOSS_BACKSTAB, 6);
    expect(knife("minion")).toBe(BACKSTAB);
  });
});

describe("how it fights", () => {
  /** The first volley at somebody `x` off the gate's line, who then steps `aside`. */
  const volley = (aside: number) => {
    const f = sim();
    const target = at(1, GATE.x, GATE.z + 12);
    const thrown = f.until([target], (d) => d.orbs.some((o) => o.kind === "boss"));
    expect(thrown.orbs.filter((o) => o.kind === "boss")).toHaveLength(waysOf("rate-limit").orbs);
    return f.run(2500, [{ ...target, x: target.x + aside }]).flatMap((d) => d.hurts);
  };

  test("a volley hits who stands still, and can be stepped out of", () => {
    expect(volley(0).filter((h) => h.kind === "boss")).toHaveLength(1);
    expect(volley(4).filter((h) => h.kind === "boss")).toEqual([]);
  });

  test("an orb bursts on whoever it hits, and goes by whoever cannot be hurt", () => {
    const f = sim();
    const target = at(1, GATE.x, GATE.z + 12);
    const thrown = f.until([target], (d) => d.orbs.length > 0);
    const flown = f.run(2500, [target]);
    const popped = flown.flatMap((d) => d.popped);
    expect(popped.length).toBeGreaterThan(0);
    expect(thrown.orbs.map((o) => o.id)).toContain(popped[0]!);

    const g = sim();
    const shielded = { ...target, shielded: true };
    g.until([shielded], (d) => d.orbs.length > 0);
    expect(g.run(2500, [shielded]).flatMap((d) => [...d.hurts, ...d.popped])).toEqual([]);
  });

  test("a wall stops an orb", () => {
    const f = sim();
    const target = at(1, GATE.x, GATE.z + 12);
    const thrown = f.until([target], (d) => d.orbs.length > 0);
    // One goes up between them as the orbs leave.
    f.s.rebuild(new Solids([wall(thrown.orbs[0]!.z + 1)], ground));
    const hurts = f.run(2500, [target]).flatMap((d) => d.hurts);
    expect(hurts.filter((h) => h.kind === "boss")).toEqual([]);
  });

  test("its slam is hard up close, half that at the rim, and nothing to whoever is beyond or in the air", () => {
    const { slamR } = waysOf("rate-limit");
    const f = sim({ random: () => 0 });
    const targets = [
      at(1, GATE.x, GATE.z + 1.2),
      at(2, GATE.x, GATE.z - slamR + 0.01),
      at(3, GATE.x + slamR + 0.5, GATE.z),
      at(4, GATE.x - 1.2, GATE.z, { y: 0.6 }),
    ];
    const { hurts } = f.until(targets, (d) => d.hurts.some((h) => h.kind === "boss"));
    expect(hurts.map((h) => h.id)).toEqual([1, 2]);
    expect(hurts[0]!.damage).toBeGreaterThan(hurts[1]!.damage);
    expect(hurts[0]!.damage).toBeLessThanOrEqual(SLAM_DAMAGE);
    expect(hurts[1]!.damage).toBeCloseTo(SLAM_DAMAGE / 2, -1);
    expect(f.boss().act).toBe("slam");
  });

  test("its robots come in waves, only so many at a time, and fall when it is beaten", () => {
    const f = sim({ players: 3 });
    const far = [at(1, 50, 50, { shielded: true })];
    f.run(EMERGE_MS + 50, far);
    const { minions, minionsMost } = waysOf("rate-limit");
    expect(f.minions()).toHaveLength(Math.ceil(3 * minions));
    f.run(MINION.waveMs, far);
    expect(f.minions()).toHaveLength(minionsMost);
    f.run(MINION.waveMs * 2, far);
    expect(f.minions()).toHaveLength(minionsMost);

    f.s.hit(1, 1e9, 1, "sniper", f.now());
    expect(f.boss().act).toBe("reel");
    expect(f.minions().every((foe) => foe.act === "fall")).toBe(true);
    expect(f.step(far).fell).toBe(true);
    expect(f.step(far).fell).toBe(false);
    f.run(MINION_FALL_MS, far);
    expect(f.minions()).toEqual([]);
    f.run(REEL_MS + FLEE_MS + HOME_MS, far);
    expect(f.s.seen(f.now())).toEqual([]);
  });

  test("beaten or bored it runs home by the streets, from wherever it is, and in at its gate in time", () => {
    const plots = [0, 1, 2, 3, 4, 5];
    const map = townMap(plots);
    const solids = townSolids(
      map,
      plots.map((plot) => ({ plot, tier: plot })),
    );
    const gate = gateOf(map)!;
    const paths = Paths.of(solids, BOSS_CLEAR);
    const about = spawnSpots(map, solids)
      .map(([x, z]) => ({ x, z }))
      .filter((s) => isClear(s.x, s.z, solids, BOSS_CLEAR) && paths.joins(gate, s))
      .sort((a, b) => paths.length(b, gate) - paths.length(a, gate));
    expect(about.length).toBeGreaterThan(20);
    expect(REEL_MS + FLEE_MS + HOME_MS).toBeLessThan(BREAKOUT_PAUSE_MS - 1000);
    // The furthest there is, one in the middle, and right by it.
    for (const from of [about[0]!, about[Math.floor(about.length / 2)]!, about.at(-1)!])
      for (const isBeaten of [true, false]) {
        const f = sim({ solids, gate, players: 2 });
        const nobody = [at(1, gate.x, gate.z + 6, { shielded: true })];
        f.run(EMERGE_MS + 50, nobody);
        Object.assign((f.s as unknown as { boss: object }).boss, from);
        if (isBeaten) f.s.hit(1, 1e9, 1, "sniper", f.now());
        else f.s.retreat(f.now());
        let was = f.boss();
        const acts = new Set<string>();
        for (let ms = 0; f.s.seen(f.now()).length > 0; ms += 33) {
          expect(ms).toBeLessThan(REEL_MS + FLEE_MS + HOME_MS + 200);
          const did = f.step(nobody);
          expect([did.hurts, did.orbs]).toEqual([[], []]);
          const is = f.s.seen(f.now()).find((foe) => foe.kind === "boss");
          if (!is) break;
          acts.add(is.act);
          // On its feet all the way: through no wall, and nowhere all at once.
          expect(Math.hypot(is.x - was.x, is.z - was.z)).toBeLessThan(1.2);
          expect(isClear(is.x, is.z, solids, BOSS_CLEAR - 0.1)).toBe(true);
          // It is out of it: nothing more comes off it.
          expect(f.s.hit(1, 1e6, 1, "m4", f.now())).toBeNull();
          was = is;
        }
        expect([...acts]).toEqual(isBeaten ? ["reel", "flee", "home"] : ["flee", "home"]);
        expect(was).toMatchObject({ x: gate.x, z: gate.z });
      }
  });

  test("a robot goes after whoever is near, stops short, and shoots", () => {
    const f = sim();
    const target = at(1, GATE.x, GATE.z + 20);
    const hurts = f.run(EMERGE_MS + 10_000, [target]).flatMap((d) => d.hurts);
    expect(hurts.some((h) => h.kind === "minion")).toBe(true);
    const [m] = f.minions();
    expect(Math.hypot(m!.x - target.x, m!.z - target.z)).toBeGreaterThan(MINION.keeps - 1);
    expect(Math.hypot(m!.x - target.x, m!.z - target.z)).toBeLessThanOrEqual(MINION.keeps + 0.5);
  });

  test("The Hallucination isn't where it was, and comes back somewhere in reach", () => {
    const f = sim({ boss: "hallucination" });
    const target = at(1, 30, 45, { shielded: true });
    f.run(EMERGE_MS + 50, [target]);
    let was = f.boss();
    let jumped = null;
    for (let i = 0; i < 1500 && !jumped; i++) {
      f.step([target]);
      const is = f.boss();
      if (Math.hypot(is.x - was.x, is.z - was.z) > 1) jumped = is;
      was = is;
    }
    const far = Math.hypot(jumped!.x - target.x, jumped!.z - target.z);
    expect(far).toBeGreaterThanOrEqual(6);
    expect(far).toBeLessThanOrEqual(12);
    expect(isClear(jumped!.x, jumped!.z, field, BOSS_CLEAR)).toBe(true);
    expect(BOSS_WAYS.hallucination!.blinkMs).toBeGreaterThan(0);
  });

  test("in a town with houses it finds its way round to somebody it could not see", () => {
    const plots = [0, 1, 2, 3, 4];
    const map = townMap(plots);
    const solids = townSolids(
      map,
      plots.map((plot) => ({ plot, tier: plot + 1 })),
    );
    const gate = gateOf(map)!;
    expect(isClear(gate.x, gate.z, solids, BOSS_CLEAR)).toBe(true);
    const paths = Paths.of(solids, BOSS_CLEAR);
    const hidden = spawnSpots(map, solids)
      .map(([x, z]) => ({ x, z }))
      .filter((s) => {
        const far = Math.hypot(s.x - gate.x, s.z - gate.z);
        return (
          far > 14 &&
          far < 24 &&
          isClear(s.x, s.z, solids, BOSS_CLEAR) &&
          paths.joins(gate, s) &&
          !canSee({ ...gate, y: 1 }, { ...s, y: 0.6 }, solids)
        );
      });
    expect(hidden.length).toBeGreaterThan(3);
    for (const spot of hidden.slice(0, 4)) {
      const f = sim({ solids, gate });
      const target = at(1, spot.x, spot.z, { shielded: true });
      let near = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 3000 && near > 2; i++) {
        f.step([target]);
        const b = f.boss();
        // Never through a wall on the way.
        expect(isClear(b.x, b.z, solids, BOSS_CLEAR - 0.1)).toBe(true);
        near = Math.hypot(b.x - spot.x, b.z - spot.z);
      }
      expect(near).toBeLessThanOrEqual(2);
    }
  });
});

describe("over the line", () => {
  test("foes, orbs and what burst come through as they were sent", () => {
    const tick: Tick = {
      t: 5000,
      seen: [],
      shots: [],
      foes: [
        { id: 1, kind: "boss", x: 30.25, z: 20.5, yaw: 1.234, act: "slam", since: 420, hp: 0.4 },
        { id: 2, kind: "minion", x: 3, z: 4, yaw: 0, act: "walk", since: 0, hp: 1 },
      ],
      orbs: [{ id: 9, kind: "minion", t: 4990, x: 1.5, y: 0.6, z: 2, vx: -8.5, vy: 0.25, vz: 3 }],
      popped: [4, 7],
    };
    expect(readTick(writeTick(tick))).toEqual(tick);
    const quiet = { t: 1, seen: [], shots: [], foes: [], orbs: [], popped: [3] };
    expect(readTick(writeTick(quiet))).toEqual(quiet);
  });
});
