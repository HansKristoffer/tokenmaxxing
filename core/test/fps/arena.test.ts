import { describe, expect, test } from "bun:test";
import {
  ARRIVING_MS,
  Arena,
  FULL_HP,
  HEAL_AFTER_MS,
  PAUSE_MS,
  type Player,
  RESPAWN_MS,
  ROUND_KILLS,
  ROUND_MS,
  SHIELD_MS,
} from "../../src/fps/arena.ts";
import { isClear, KEY, RUN, SPRINT, TICK_RATE } from "../../src/fps/body.ts";
import { type GunId, loadoutOf, type Slot } from "../../src/fps/guns.ts";
import { hatchOf, isAtHatch } from "../../src/fps/hatch.ts";
import { propSolids } from "../../src/fps/props.ts";
import { Solids, townSolids } from "../../src/fps/solids.ts";
import { spawnSpots } from "../../src/fps/spots.ts";
import { otherTeam, readBatch, readTick, type Seen, writeBatch, writeTick } from "../../src/fps/wire.ts";
import { TOWN_SPAWN, townMap } from "../../src/maps.ts";
import { defaultLook } from "../../src/world.ts";

const field = new Solids([], { x0: 0, z0: 0, x1: 100, z1: 100 });
const who = (id: number) => ({
  id,
  name: `p${id}`,
  look: defaultLook(id),
  level: 3,
  companyId: null,
  skins: {},
});
const kit = (id: GunId) => loadoutOf(new Set([id]), [id]);
const T0 = 1_000_000;

/** A field with `n` in it, everyone's shield gone, on a clock that is wound by hand. */
function fight(n: number, gun: GunId = "m4") {
  let now = T0;
  const arena = new Arena(field, [[50, 50]], now, () => 0.5);
  const players = Array.from({ length: n }, (_, i) => arena.join(who(i + 1), kit(gun), now));
  const seqs = new Map<number, number>();
  const put = (p: Player, x: number, z: number) => Object.assign(p.fighter.body, { x, z, vx: 0, vz: 0 });
  /** One tick of the wall clock; those in `doing` hold those keys and look that way. */
  const step = (doing: [Player, number, number?, number?][] = [], at = now) => {
    now += 1000 / TICK_RATE;
    for (const [p, keys, yaw = 0, pitch = 0] of doing) {
      const seq = (seqs.get(p.info.id) ?? 0) + 1;
      seqs.set(p.info.id, seq);
      const slot = p.fighter.arms.slot;
      arena.command(p.info.id, { at, commands: [{ seq, keys, yaw, pitch, slot }] }, now);
    }
    return arena.tick(now);
  };
  const wait = (ms: number) => {
    let last = step();
    for (let t = 0; t < ms; t += 1000 / TICK_RATE) last = step();
    return last;
  };
  // As if each had pressed something the moment they were in.
  for (const p of players) p.shieldTill = now + SHIELD_MS;
  wait(SHIELD_MS);
  return { arena, players, put, step, wait, now: () => now, skip: (ms: number) => (now += ms) };
}

describe("sides", () => {
  test("they fill evenly, and the first in starts a round of its own", () => {
    const { arena, players } = fight(5);
    expect(players.map((p) => p.team)).toEqual(["tabs", "spaces", "tabs", "spaces", "tabs"]);
    expect(arena.score).toMatchObject({ tabs: 0, spaces: 0, phase: "play" });
  });
});

describe("hits", () => {
  test("an enemy straight ahead is hit where they stand, and dies of it; a friend is not", () => {
    const { arena, players, put, step } = fight(3, "sniper");
    const [a, foe, friend] = players as [Player, Player, Player];
    a.info.skins = { sniper: 7, pistol: 2 };
    put(a, 50, 50);
    put(friend, 50, 53);
    put(foe, 50, 60);
    for (let i = 0; i < 90; i++) step([[a, KEY.aim]]);
    const out = step([[a, KEY.aim | KEY.fire, 0, -0.04]]);
    expect(out.tick.shots).toHaveLength(1);
    expect(friend.hp).toBe(FULL_HP);
    expect(foe.alive).toBe(false);
    // The news says what paint was on it, too.
    expect(out.kills).toEqual([
      { killer: a.info.id, victim: foe.info.id, gun: "sniper", head: false, skin: 7 },
    ]);
    expect(out.hits[0]).toEqual([a.info.id, expect.objectContaining({ killed: true, victim: foe.info.id })]);
    expect(arena.score[a.team]).toBe(1);
    expect(out.tick.shots[0]!.ends[0]!.met).toBe("person");
  });

  test("nobody is hit through a wall", () => {
    const { arena, players, put, step } = fight(2, "sniper");
    const [a, foe] = players as [Player, Player];
    arena.rebuild(
      new Solids([{ x0: 45, x1: 55, z0: 55, z1: 56, y0: 0, y1: 3, stuff: "stone" }], field.ground),
      arena.spots,
    );
    put(a, 50, 50);
    put(foe, 50, 60);
    for (let i = 0; i < 90; i++) step([[a, KEY.aim]]);
    const out = step([[a, KEY.aim | KEY.fire]]);
    expect(out.tick.shots[0]!.ends[0]!.met).toBe("stone");
    expect(foe.hp).toBe(FULL_HP);
  });

  test("somebody running is hit where the shooter saw them, not where they are by now", () => {
    const shoot = (lagMs: number) => {
      const f = fight(2, "sniper");
      const [a, foe] = f.players as [Player, Player];
      f.put(a, 50, 50);
      f.put(foe, 46, 60);
      for (let i = 0; i < 90; i++) f.step([[a, KEY.aim]]);
      // Across the line of fire: 4.3 tiles a second is more than a body's width in 150 ms.
      while (foe.fighter.body.x < 50)
        f.step([
          [a, KEY.aim],
          [foe, KEY.forward, Math.PI / 2],
        ]);
      for (let i = 0; i < 9; i++)
        f.step([
          [a, KEY.aim],
          [foe, KEY.forward, Math.PI / 2],
        ]);
      f.step([[a, KEY.aim | KEY.fire, 0, -0.04]], f.now() - lagMs);
      return foe.alive;
    };
    expect(shoot(150)).toBe(false);
    expect(shoot(0)).toBe(true);
  });

  test("a knife needs to be close, and kills from behind", () => {
    const { players, put, step } = fight(2, "m4");
    const [a, foe] = players as [Player, Player];
    a.fighter.arms.slot = 2 as Slot;
    a.fighter.arms.wait = 0;
    a.fighter.arms.triggerHeld = false;
    put(a, 50, 50);
    put(foe, 50, 52);
    step([[a, KEY.fire]]);
    expect(foe.hp).toBe(FULL_HP);
    put(foe, 50, 51);
    for (let i = 0; i < 40; i++) step([[a, 0]]);
    // They look the same way: this is their back.
    step([[a, KEY.fire, 0, -0.3]]);
    expect(foe.alive).toBe(false);
  });

  test("just back, nothing hurts you, until you shoot", () => {
    const { arena, players, put, step, now } = fight(2, "m4");
    const [a, foe] = players as [Player, Player];
    put(a, 50, 50);
    put(foe, 50, 54);
    foe.shieldTill = now() + SHIELD_MS;
    for (let i = 0; i < 40; i++) step([[a, KEY.fire, 0, -0.07]]);
    expect(foe.hp).toBe(FULL_HP);
    expect(arena.score[a.team]).toBe(0);
    foe.fighter.arms.wait = 0;
    foe.fighter.arms.triggerHeld = false;
    step([[foe, KEY.fire, 0]]);
    expect(foe.shieldTill).toBeLessThanOrEqual(now());
  });
});

describe("nobody gets ahead of the clock", () => {
  test("a client that sends ten times the commands goes no faster, and shoots no faster", () => {
    const { arena, players, put, now, skip } = fight(1, "m4");
    const [a] = players as [Player];
    put(a, 50, 10);
    let shots = 0;
    let seq = 1000;
    for (let i = 0; i < 60; i++) {
      skip(1000 / TICK_RATE);
      const commands = Array.from({ length: 10 }, () => ({
        seq: seq++,
        keys: KEY.forward | KEY.sprint | KEY.fire,
        yaw: 0,
        pitch: 0,
        slot: 0 as Slot,
      }));
      arena.command(1, { at: now(), commands }, now());
      shots += arena.tick(now()).tick.shots.length;
    }
    expect(a.fighter.body.z - 10).toBeLessThan(SPRINT * 1.4);
    expect(shots).toBeLessThanOrEqual(15);
  });

  test("a second of silence is made up for by no more than a hiccup's worth", () => {
    const { arena, players, put, now, skip } = fight(1);
    const [a] = players as [Player];
    put(a, 50, 10);
    skip(5000);
    const commands = Array.from({ length: 60 }, (_, i) => ({
      seq: 5000 + i,
      keys: KEY.forward,
      yaw: 0,
      pitch: 0,
      slot: 0 as Slot,
    }));
    arena.command(1, { at: now(), commands }, now());
    expect(a.fighter.body.z - 10).toBeLessThan(RUN * 0.35);
  });

  test("the same command twice counts once", () => {
    const { arena, players, now, skip } = fight(1);
    const [a] = players as [Player];
    const cmd = { seq: 9000, keys: KEY.forward, yaw: 0, pitch: 0, slot: 0 as Slot };
    skip(100);
    arena.command(1, { at: now(), commands: [cmd] }, now());
    const { z } = a.fighter.body;
    arena.command(1, { at: now(), commands: [cmd] }, now());
    expect(a.fighter.body.z).toBe(z);
  });
});

describe("coming in", () => {
  test("nobody is shot while their picture is still on its way, and nobody hides behind that for long", () => {
    const { arena, players, put, step, now } = fight(2);
    const [a] = players as [Player];
    a.team = "tabs";
    const late = arena.join(who(9), kit("m4"), now());
    late.team = "spaces";
    put(a, 10, 10);
    put(late, 10, 14);
    const shoot = (ms: number) => {
      for (let t = 0; t < ms; t += 1000 / TICK_RATE) step([[a, KEY.fire]]);
    };
    shoot(ARRIVING_MS / 2);
    expect(late.hp).toBe(FULL_HP);
    // They press something: a moment's grace, as anybody has who comes back, and they are in it.
    step([[late, 0]]);
    shoot(SHIELD_MS - 100);
    expect(late.hp).toBe(FULL_HP);
    shoot(6000);
    expect(late.deaths).toBeGreaterThan(0);

    const never = arena.join(who(10), kit("m4"), now());
    never.team = "spaces";
    put(late, 50, 50);
    put(never, 10, 14);
    shoot(ARRIVING_MS + 6000);
    expect(never.deaths).toBeGreaterThan(0);
  });
});

describe("dying and coming back", () => {
  const killed = () => {
    const f = fight(2, "sniper");
    const [a, foe] = f.players as [Player, Player];
    f.put(a, 50, 50);
    f.put(foe, 50, 60);
    for (let i = 0; i < 90; i++) f.step([[a, KEY.aim]]);
    f.step([[a, KEY.aim | KEY.fire, 0, -0.04]]);
    return { ...f, a, foe };
  };

  test("three seconds later, whole again, and shielded", () => {
    const { foe, wait, now } = killed();
    expect(foe.alive).toBe(false);
    wait(RESPAWN_MS - 200);
    expect(foe.alive).toBe(false);
    wait(400);
    expect(foe).toMatchObject({ alive: true, hp: FULL_HP, deaths: 1 });
    expect(foe.shieldTill).toBeGreaterThan(now());
  });

  test("the dead can't move or shoot, and aren't seen", () => {
    const { foe, step } = killed();
    const { x, z } = foe.fighter.body;
    const out = step([[foe, KEY.forward | KEY.fire]]);
    expect(foe.fighter.body).toMatchObject({ x, z });
    expect(out.tick.shots).toEqual([]);
    expect(out.tick.seen.map((s) => s.id)).not.toContain(foe.info.id);
  });

  test("you come back at random, out of sight and away from enemies where there is such a place", () => {
    const wall = new Solids([{ x0: 0, x1: 100, z0: 50, z1: 51, y0: 0, y1: 4, stuff: "stone" }], field.ground);
    const near: [number, number][] = [48, 49, 50, 51, 52].map((x) => [x, 32]);
    const hidden: [number, number][] = [30, 40, 50, 60].map((x) => [x, 80]);
    const arena = new Arena(wall, [...near, ...hidden], T0);
    const a = arena.join(who(1), kit("m4"), T0);
    Object.assign(a.fighter.body, { x: 50, z: 30 });
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const b = arena.join(who(2), kit("m4"), T0);
      seen.add(`${b.fighter.body.x},${b.fighter.body.z}`);
      expect(b.fighter.body.z).toBe(80);
      arena.leave(2);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  test("health comes back once the shooting has stopped", () => {
    const { arena, players, wait } = fight(2);
    const foe = players[1]!;
    foe.hp = 40;
    foe.hurtAt = T0 + SHIELD_MS;
    wait(HEAL_AFTER_MS - 1000);
    expect(foe.hp).toBe(40);
    wait(6000);
    expect(foe.hp).toBe(FULL_HP);
    expect(arena.players.size).toBe(2);
  });
});

describe("rounds", () => {
  test("the first side to the mark wins, there is a breather, and it starts again", () => {
    const { arena, players, wait } = fight(2);
    arena.score = { ...arena.score, tabs: ROUND_KILLS };
    const out = wait(20);
    expect(out.scoreChanged || arena.score.phase === "over").toBe(true);
    expect(arena.score).toMatchObject({ phase: "over", winner: "tabs" });
    players[0]!.kills = 7;
    wait(PAUSE_MS + 100);
    expect(arena.score).toMatchObject({ phase: "play", tabs: 0, spaces: 0, winner: null });
    expect(players[0]!.kills).toBe(0);
  });

  test("time up, whoever leads wins; level, nobody does", () => {
    for (const [tabs, winner] of [
      [3, "tabs"],
      [0, "draw"],
    ] as const) {
      const { arena, skip, step } = fight(2);
      arena.score = { ...arena.score, tabs };
      skip(ROUND_MS);
      step();
      expect(arena.score.winner).toBe(winner);
    }
  });

  test("sides that have come apart are evened out for the next round", () => {
    const { arena, players, wait } = fight(4);
    for (const p of players) p.team = "tabs";
    players[2]!.kills = 9;
    arena.score = { ...arena.score, tabs: ROUND_KILLS };
    wait(PAUSE_MS + 200);
    const tabs = players.filter((p) => p.team === "tabs").length;
    expect(tabs).toBe(2);
    expect(players[2]!.team).toBe("tabs");
    expect(otherTeam("tabs")).toBe("spaces");
  });
});

describe("the wire", () => {
  test("a tick reads back as it was written, to the centimetre", () => {
    const seen: Seen[] = [
      {
        id: 7,
        age: 21,
        x: -12.34,
        y: 0.5,
        z: 45.67,
        yaw: 5.5,
        pitch: -0.25,
        duck: 1,
        gun: "m4",
        aiming: true,
        onGround: true,
        sprinting: false,
        reloading: true,
        shielded: false,
      },
      {
        id: 8,
        age: 21,
        x: 1,
        y: 0,
        z: 2,
        yaw: 0,
        pitch: 0,
        duck: 0,
        gun: "knife",
        aiming: false,
        onGround: false,
        sprinting: true,
        reloading: false,
        shielded: true,
      },
    ];
    const shots = [
      {
        id: 7,
        gun: "shotgun" as const,
        ends: [
          { x: 1.5, y: 1, z: -3.25, met: "stone" as const },
          { x: 4, y: 2, z: 9, met: "sky" as const },
        ],
      },
    ];
    const quiet = { foes: [], orbs: [], popped: [] };
    const tick = { t: 123456, seen, shots, ...quiet };
    expect(readTick(writeTick(tick))).toEqual(tick);
    const empty = { t: 1, seen: [], shots: [], ...quiet };
    expect(readTick(writeTick(empty))).toEqual(empty);
  });

  test("a yaw wound round many times comes over as one turn", () => {
    const at = (yaw: number) =>
      readTick(
        writeTick({
          t: 0,
          seen: [
            {
              id: 1,
              age: 21,
              x: 0,
              y: 0,
              z: 0,
              yaw,
              pitch: 0,
              duck: 0,
              gun: "knife",
              aiming: false,
              onGround: true,
              sprinting: false,
              reloading: false,
              shielded: false,
            },
          ],
          shots: [],
          foes: [],
          orbs: [],
          popped: [],
        }),
      ).seen[0]!.yaw;
    expect(at(-0.5)).toBeCloseTo(Math.PI * 2 - 0.5, 2);
    expect(at(Math.PI * 9)).toBeCloseTo(Math.PI, 2);
  });

  test("commands read back as given, and anything else is refused", () => {
    const batch = {
      at: 5000,
      commands: [
        { seq: 41, keys: KEY.forward | KEY.fire, yaw: 1.2345, pitch: -0.5, slot: 0 as Slot },
        { seq: 42, keys: 0, yaw: -7.5, pitch: 0, slot: 2 as Slot },
      ],
    };
    expect(readBatch(writeBatch(batch))).toEqual(batch);
    for (const bad of [
      null,
      7,
      "",
      "1|2",
      "1|2|",
      "x|2|0,0,0,0",
      "1|2|0,0,0,5",
      "1|2|5000,0,0,0",
      "1|2|0,0,99999,0",
      `1|2|${"0,0,0,0;".repeat(90)}0,0,0,0`,
      "9".repeat(5000),
    ])
      expect(readBatch(bad)).toBeNull();
  });
});

describe("the real town", () => {
  test("has hundreds of places to come back to, all reachable ground, and the Christmas tree in the way in December", () => {
    const map = townMap([0, 1, 2, 3, 4, 5]);
    const houses = [0, 1, 2, 3, 4, 5].map((plot) => ({ plot, tier: plot }));
    const solids = townSolids(map, houses);
    const spots = spawnSpots(map, solids);
    expect(spots.length).toBeGreaterThan(400);
    for (const [x, z] of spots) expect(map.walkable(Math.floor(x), Math.floor(z))).toBe(true);
    const xmas = propSolids(Date.parse("2026-12-20T12:00:00Z"), {
      id: "christmas",
      intensity: 0.8,
      days: -4,
    } as never);
    expect(xmas.some((s) => s.y1 > 2)).toBe(true);
    expect(propSolids(Date.parse("2026-07-20T12:00:00Z"), null)).toEqual([]);
    expect(TOWN_SPAWN).toBeDefined();
  });

  test("there is room to stand at Arsenalet's hatch, however many houses there are", () => {
    for (const n of [0, 1, 8, 30]) {
      const plots = Array.from({ length: n }, (_, plot) => ({ plot, tier: plot % 6 }));
      const map = townMap(plots.map((p) => p.plot));
      const solids = townSolids(map, plots);
      const hatch = hatchOf(map)!;
      const stands = [0.5, 0.9, 1.4].filter((out) => isClear(hatch.x, hatch.z + out, solids));
      expect(stands.length, `${n} houses`).toBeGreaterThan(0);
      expect(isAtHatch({ x: hatch.x, z: hatch.z + stands[0]! }, hatch)).toBe(true);
      // Inside is not somewhere you can be.
      expect(isClear(hatch.x, hatch.z - 1.5, solids)).toBe(false);
    }
    expect(isAtHatch({ x: 0, z: 0 }, null)).toBe(false);
  });
});
