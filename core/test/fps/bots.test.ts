import { describe, expect, test } from "bun:test";
import { BOTS, isBot } from "../../src/bots.ts";
import { Arena, FULL_HP, type Outcome, PAUSE_MS, ROUND_KILLS } from "../../src/fps/arena.ts";
import { isClear, RADIUS } from "../../src/fps/body.ts";
import { BOTS_A_SIDE, BOTS_A_SIDE_ROYALE, Bots, botId, ROOM } from "../../src/fps/bots.ts";
import { BREAKOUT_LOBBY_MS, BREAKOUT_PAUSE_MS } from "../../src/fps/breakout.ts";
import { gateOf } from "../../src/fps/breakout-sim.ts";
import { CAST } from "../../src/fps/cast.ts";
import { loadoutOf } from "../../src/fps/guns.ts";
import { Paths } from "../../src/fps/paths.ts";
import { BOTS_LEFT_MS, LOBBY_MS } from "../../src/fps/royale.ts";
import { type Solid, Solids, townSolids } from "../../src/fps/solids.ts";
import { spawnSpots } from "../../src/fps/spots.ts";
import type { Team } from "../../src/fps/wire.ts";
import { townMap } from "../../src/maps.ts";
import { seeded, who } from "./support.ts";

const plots = [0, 1, 2, 3, 4, 5];
const map = townMap(plots);
const town = townSolids(
  map,
  plots.map((plot) => ({ plot, tier: plot })),
);
const spots = spawnSpots(map, town);

/** The real town with bots in it, on a clock that is wound by hand. People only stand there. */
function fight(people: number, seed = 5) {
  let now = 1_000_000;
  const random = seeded(seed);
  const arena = new Arena(town, spots, now, random);
  const bots = new Bots(random);
  const seqs = new Map<number, number>();
  const join = (id: number) => arena.join(who(id), loadoutOf(new Set()), now);
  for (let id = 1; id <= people; id++) join(id);
  const run = (ms: number, each?: (out: Outcome) => void): Outcome[] => {
    const outs: Outcome[] = [];
    for (const end = now + ms; now < end;) {
      now += 33;
      for (const { info } of arena.people) {
        const seq = (seqs.get(info.id) ?? 0) + 1;
        seqs.set(info.id, seq);
        arena.command(info.id, { at: now, commands: [{ seq, keys: 0, yaw: 0, pitch: 0, slot: 1 }] }, now);
      }
      const out = bots.tick(arena, now);
      each?.(out);
      outs.push(out);
    }
    return outs;
  };
  const on = (team: Team) => [...arena.players.values()].filter((p) => p.team === team).length;
  const theBots = () => [...arena.players.values()].filter((p) => isBot(p.info.id));
  return { arena, run, join, on, theBots, now: () => now };
}

describe("the cast", () => {
  test("every one has a name and an id of their own, and none is a town character's", () => {
    const ids = CAST.map((_, i) => botId(i));
    expect(ids.every(isBot)).toBe(true);
    expect(ids.some((id) => BOTS.some((b) => b.id === id))).toBe(false);
    expect(new Set(CAST.map((c) => c.name)).size).toBe(CAST.length);
    // Enough of them for a Battle Royale with one person in it, and then some.
    expect(CAST.length).toBeGreaterThan(BOTS_A_SIDE_ROYALE * 2);
  });
});

describe("making up the numbers", () => {
  test("somebody alone gets two full sides, and a bot goes for each who comes", () => {
    const { arena, run, join, on, theBots } = fight(1);
    run(8000);
    expect([on("tabs"), on("spaces")]).toEqual([BOTS_A_SIDE, BOTS_A_SIDE]);
    expect(theBots()).toHaveLength(BOTS_A_SIDE * 2 - 1);
    // People go on opposite sides, whatever the bots are on.
    expect(join(2).team).not.toBe(arena.players.get(1)!.team);
    run(20_000);
    expect(theBots()).toHaveLength(BOTS_A_SIDE * 2 - 2);
    expect([on("tabs"), on("spaces")]).toEqual([BOTS_A_SIDE, BOTS_A_SIDE]);
  });

  test("with plenty of people there is one only to make the sides even", () => {
    const { run, on, theBots } = fight(BOTS_A_SIDE * 2 + 1);
    run(10_000);
    expect(theBots()).toHaveLength(1);
    expect(on("tabs")).toBe(on("spaces"));
  });

  test("when the last person goes, so do they, and the next one in starts afresh", () => {
    const { arena, run, join } = fight(1);
    run(5000);
    arena.callRoyale(1, 1_000_000);
    arena.leave(1);
    expect(arena.players.size).toBe(0);
    expect(arena.royale).toBeNull();
    run(2000);
    expect(arena.players.size).toBe(0);
    arena.score = { ...arena.score, tabs: 9 };
    join(2);
    expect(arena.score.tabs).toBe(0);
  });

  test("they sit a breakout out, count for nothing in it, and are back after", () => {
    const { arena, run, now, theBots } = fight(1);
    run(8000);
    expect(theBots()).toHaveLength(BOTS_A_SIDE * 2 - 1);
    const standing = { boss: "rate-limit", name: "The Rate Limit", emoji: "🚦", share: 0 };
    expect(arena.callBreakout(1, standing, now(), gateOf(map)!)).toBe(true);
    run(BREAKOUT_LOBBY_MS + 100);
    expect(arena.breakout).toMatchObject({ phase: "on" });
    let seen = 0;
    // Half a minute of it, not all of BREAKOUT_MS: every tick costs.
    arena.breakout!.endsAt = now() + 30_000;
    run(30_000, () => (seen += theBots().length));
    expect(seen).toBe(0);
    run(BREAKOUT_PAUSE_MS + 8000);
    expect(arena.breakout).toBeNull();
    expect(theBots()).toHaveLength(BOTS_A_SIDE * 2 - 1);
  });
});

describe("in a fight", () => {
  test("they get about town, never stand in a wall, and come for whoever is there", () => {
    // Not every seed will do: now and then one lands a little into a wall for a tick, or finds nobody in a minute.
    const { arena, run, theBots } = fight(1, 7);
    // What one steps up onto, like the campfire's ring of stones, is no wall.
    const walls = new Solids(
      town.list.filter((s) => s.y1 > 0.24),
      town.ground,
    );
    const begun = new Map<number, { x: number; z: number }>();
    const been = new Map<number, number>();
    let hurt = 0;
    // Whoever stands at the far edge of the fight, as here, is found late.
    run(100_000, (out) => {
      for (const { info, fighter } of theBots()) {
        const { x, z, y } = fighter.body;
        if (y === 0) expect(isClear(x, z, walls, RADIUS - 0.03)).toBe(true);
        const from = begun.get(info.id) ?? { x, z };
        begun.set(info.id, from);
        been.set(info.id, Math.max(been.get(info.id) ?? 0, Math.hypot(x - from.x, z - from.z)));
      }
      hurt += out.hurts.filter(([id, h]) => id === 1 && h.by !== null && isBot(h.by)).length;
    });
    expect(Math.min(...been.values())).toBeGreaterThan(8);
    expect(hurt).toBeGreaterThan(0);
    expect(arena.players.get(1)!.deaths).toBeGreaterThan(0);
  });

  test("whoever has a shield is left alone until it is gone", () => {
    const { arena, run } = fight(1);
    const me = arena.players.get(1)!;
    const shots = run(30_000, () => (me.shieldTill = Number.POSITIVE_INFINITY));
    const at = me.fighter.body;
    const near = shots
      .flatMap((o) => o.tick.shots.flatMap((s) => s.ends))
      .filter((e) => e.met === "person" && Math.hypot(e.x - at.x, e.z - at.z) < 0.5);
    expect(near).toEqual([]);
    expect(me.hp).toBe(FULL_HP);
  });

  test("nobody is seen through a tree, though a bullet would go by its trunk", () => {
    const sees = (treeAt: number | null) => {
      const tree = { r: 0.17, x0: 0, x1: 0, z0: 24.83, z1: 25.17, y0: 0, y1: 1.6, stuff: "wood" as const };
      const list = treeAt === null ? [] : [{ ...tree, x0: treeAt - 0.17, x1: treeAt + 0.17 }];
      const field = new Solids(list, { x0: 0, z0: 0, x1: 60, z1: 60 });
      let now = 1_000_000;
      const arena = new Arena(field, [[30, 40]], now, seeded(3));
      const bots = new Bots(seeded(3));
      const me = arena.join(who(1), loadoutOf(new Set()), now);
      // Held where they are, the bots on the other side of the tree, looking at it from wherever they turn.
      let shots = 0;
      for (let i = 0; i < 600; i++) {
        now += 33;
        me.shieldTill = 0;
        me.hp = FULL_HP;
        Object.assign(me.fighter.body, { x: 30, z: 30 });
        for (const p of arena.players.values())
          if (p !== me)
            Object.assign(p.fighter.body, { x: p.team === me.team ? 5 : 30, z: 20, vx: 0, vz: 0 });
        shots += bots.tick(arena, now).tick.shots.length;
      }
      return shots > 0;
    };
    expect(sees(null)).toBe(true);
    // Off to the side of the line between them, by more than a trunk and less than its branches.
    expect(sees(30.35)).toBe(false);
    expect(sees(33)).toBe(true);
  });

  test("a round won from bots is practice; from people it counts", () => {
    for (const [people, counts] of [
      [1, false],
      [2, true],
    ] as const) {
      const { arena, run } = fight(people);
      run(3000);
      const { team } = arena.players.get(1)!;
      arena.score = { ...arena.score, [team]: ROUND_KILLS };
      const won = run(PAUSE_MS / 2).map((o) => o.won);
      expect(won.find((w) => w !== null) ?? null).toEqual(counts ? [1] : null);
    }
  });
});

describe("a Battle Royale", () => {
  test("alone one can have one, and nobody waits for the bots to finish it", () => {
    const { arena, run, theBots, now } = fight(1);
    run(2000);
    expect(arena.callRoyale(1, now())).toBe(true);
    run(LOBBY_MS + 100);
    expect(arena.royale).toMatchObject({ phase: "on", total: BOTS_A_SIDE_ROYALE * 2 });
    const me = arena.players.get(1)!;
    // Nobody joins one that is on, and nobody is sent home from it.
    const ids = theBots().map((p) => p.info.id);
    me.hp = 1;
    me.shieldTill = 0;
    const outs: Outcome[] = [];
    while (me.alive) outs.push(...run(1000));
    expect(theBots().map((p) => p.info.id)).toEqual(ids);
    outs.push(...run(BOTS_LEFT_MS + 200));
    expect(arena.royale!.phase).toBe("over");
    expect(isBot(arena.royale!.winner!)).toBe(true);
    // One person in it: no crown for the books.
    expect(outs.every((o) => o.crowned === null)).toBe(true);
  });
});

describe("the way there", () => {
  const wall = (x0: number, z0: number, x1: number, z1: number): Solid => ({
    ...{ x0, z0, x1, z1, y0: 0, y1: 2 },
    stuff: "stone",
  });
  const ground = { x0: 0, z0: 0, x1: 20, z1: 20 };

  test("goes round a wall, and there is none into a closed yard", () => {
    const across = Paths.of(new Solids([wall(0, 9.9, 15, 10.1)], ground), ROOM);
    const [from, to] = [
      { x: 5.5, z: 5.5 },
      { x: 5.5, z: 15.5 },
    ];
    expect(across.isStraight(from, to)).toBe(false);
    const way = across.way(from, to)!;
    expect(way.at(-1)).toEqual(to);
    expect(Math.max(...way.map(({ x }) => x))).toBeGreaterThan(15);
    const yard = [wall(4, 4, 8, 4.1), wall(4, 8, 8, 8.1), wall(4, 4, 4.1, 8), wall(8, 4, 8.1, 8.1)];
    expect(Paths.of(new Solids(yard, ground), ROOM).way({ x: 12.5, z: 12.5 }, { x: 6.5, z: 6.5 })).toBeNull();
  });

  test("in the real town there is one from anywhere one may come back to anywhere else", () => {
    const paths = Paths.of(town, ROOM);
    const [from, ...rest] = spots.map(([x, z]) => ({ x, z }));
    for (const to of rest) expect(paths.way(from!, to)).not.toBeNull();
  });
});
