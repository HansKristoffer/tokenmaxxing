import { describe, expect, test } from "bun:test";
import { Arena, FULL_HP, type Outcome, type Player } from "../../src/fps/arena.ts";
import { KEY } from "../../src/fps/body.ts";
import { loadoutOf } from "../../src/fps/guns.ts";
import {
  circleAt,
  circlesFor,
  DROP_SHIELD_MS,
  isOutside,
  KIT_HP,
  LOBBY_MS,
  ROYALE_MS,
  ROYALE_PAUSE_MS,
  STAGES,
} from "../../src/fps/royale.ts";
import { Solids, townSolids } from "../../src/fps/solids.ts";
import { spawnSpots } from "../../src/fps/spots.ts";
import { townMap } from "../../src/maps.ts";
import { defaultLook } from "../../src/world.ts";

const field = new Solids([], { x0: 0, z0: 0, x1: 60, z1: 60 });
const spots = Array.from({ length: 144 }, (_, i): [number, number] => [
  3 + (i % 12) * 5,
  3 + Math.floor(i / 12) * 5,
]);
const guns = loadoutOf(new Set(["m4"]), ["m4"]);
const who = (id: number) => ({
  id,
  name: `p${id}`,
  look: defaultLook(id),
  level: 3,
  skins: {},
});
const seeded = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

/** A battle of `n` on a clock that is wound by hand, called for and not begun. */
function called(n: number) {
  let now = 1_000_000;
  const arena = new Arena(field, spots, now, seeded(11));
  const players = Array.from({ length: n }, (_, i) => arena.join(who(i + 1), guns, now));
  const seqs = new Map<number, number>();
  /** `ms` go by; those in `doing` hold those keys and look that way. Returns every tick's news. */
  const run = (ms: number, doing: Map<Player, { keys: number; yaw: number }> = new Map()): Outcome[] => {
    const out: Outcome[] = [];
    for (const end = now + ms; now < end;) {
      now += 33;
      for (const [p, cmd] of doing) {
        const seq = seqs.get(p.info.id) ?? 1;
        seqs.set(p.info.id, seq + 2);
        const commands = [0, 1].map((i) => ({ ...cmd, seq: seq + i, pitch: 0, slot: 0 as const }));
        arena.command(p.info.id, { at: now, commands }, now);
      }
      out.push(arena.tick(now));
    }
    return out;
  };
  const put = (p: Player, x: number, z: number) => Object.assign(p.fighter.body, { x, z, vx: 0, vz: 0 });
  return { arena, players, run, put, now: () => now };
}
/** The same, begun, and everyone's first shield gone. */
function begun(n: number) {
  const b = called(n);
  expect(b.arena.callRoyale(1, b.now())).toBe(true);
  b.run(LOBBY_MS + 50);
  expect(b.arena.royale?.phase).toBe("on");
  b.run(DROP_SHIELD_MS);
  return b;
}

describe("the circles", () => {
  test("each lies inside the one before, and the last is somewhere to stand", () => {
    for (let seed = 1; seed < 60; seed++) {
      const end: [number, number] = [20 + (seed % 7), 30];
      const all = circlesFor({ x0: 0, z0: 0, x1: 60, z1: 60 }, end, seeded(seed));
      expect(all).toHaveLength(STAGES.length + 1);
      for (let i = 1; i < all.length; i++) {
        const [outer, inner] = [all[i - 1]!, all[i]!];
        expect(Math.hypot(outer.x - inner.x, outer.z - inner.z) + inner.r).toBeLessThanOrEqual(
          outer.r + 1e-6,
        );
      }
      expect([all.at(-1)!.x, all.at(-1)!.z]).toEqual(end);
      // The first holds the whole town, its corners too.
      for (const [x, z] of [
        [0, 0],
        [60, 0],
        [0, 60],
        [60, 60],
      ] as const)
        expect(isOutside({ x, z }, { ...all[0]!, r: all[0]!.r + 1e-6 })).toBe(false);
    }
  });

  test("it is quick: nobody is at it for longer than five minutes", () => {
    expect(ROYALE_MS).toBeGreaterThan(3 * 60_000);
    expect(ROYALE_MS + LOBBY_MS + ROYALE_PAUSE_MS).toBeLessThanOrEqual(5 * 60_000);
  });
});

describe("a Battle Royale", () => {
  test("takes along whoever is in the shooter by the time it begins, and alone is no battle", () => {
    const one = called(1);
    expect(one.arena.callRoyale(1, one.now())).toBe(true);
    expect(one.arena.callRoyale(1, one.now())).toBe(false);
    one.run(LOBBY_MS + 50);
    expect(one.arena.royale).toBeNull();
    expect(one.players[0]!.alive).toBe(true);

    const two = called(2);
    two.arena.callRoyale(1, two.now());
    two.run(LOBBY_MS / 2);
    expect(two.arena.isRoyale).toBe(false);
    const third = two.arena.join(who(3), guns, two.now());
    two.run(LOBBY_MS / 2 + 50);
    expect(two.arena.royale).toMatchObject({ phase: "on", alive: 3, total: 3 });
    expect(third.isIn).toBe(true);
    // Too late: one looks on, and is back in for whatever comes next.
    const late = two.arena.join(who(4), guns, two.now());
    two.run(4000);
    expect(late.alive).toBe(false);
    expect(two.arena.royale!.alive).toBe(3);
  });

  test("they come down apart, with something for their health lying about", () => {
    const { arena, players } = begun(6);
    for (const a of players)
      for (const b of players)
        if (a !== b)
          expect(
            Math.hypot(a.fighter.body.x - b.fighter.body.x, a.fighter.body.z - b.fighter.body.z),
          ).toBeGreaterThan(8);
    expect(arena.royale!.kits.length).toBeGreaterThan(10);
  });

  test("sides are nothing, one life is all there is, and the last one standing has won", () => {
    const { arena, players, run, put } = begun(3);
    const [a, b, c] = players as [Player, Player, Player];
    a.team = b.team = c.team = "tabs";
    const { x, z } = circleAt(arena.royale!.ring!, 0);
    put(a, x, z);
    put(b, x, z + 6);
    put(c, x + 20, z);
    const shooting = new Map([[a, { keys: KEY.fire, yaw: 0 }]]);
    const first = run(2500, shooting);
    expect(b.alive).toBe(false);
    expect(first.flatMap((o) => o.kills)).toMatchObject([{ killer: 1, victim: 2, gun: "m4" }]);
    // Nobody gets up again, and what they had on them lies there.
    run(6000);
    expect(b.alive).toBe(false);
    expect(arena.royale!.kits.some((k) => Math.hypot(k.x - x, k.z - z - 6) < 1)).toBe(true);
    put(c, x, z + 6);
    // (They stand where the other one's kit lies: it takes a magazine more.)
    const last = run(8000, shooting);
    expect(last.map((o) => o.crowned).filter((id) => id !== null)).toEqual([1]);
    expect(arena.royale).toMatchObject({ phase: "over", winner: 1 });
    expect(last.flatMap((o) => o.kills)).toMatchObject([{ killer: 1, victim: 3, gun: "m4" }]);
    // A breath, and the two sides are at it again.
    run(ROYALE_PAUSE_MS + 200);
    expect(arena.royale).toBeNull();
    expect(players.every((p) => p.alive && p.hp === FULL_HP && !p.isIn)).toBe(true);
    expect(arena.score).toMatchObject({ tabs: 0, spaces: 0, phase: "play" });
    expect(new Set(players.map((p) => p.team)).size).toBe(2);
  });

  test("outside the circle it costs you, more with every circle, and nothing heals by itself", () => {
    const { arena, players, run, put } = begun(2);
    const [a, b] = players as [Player, Player];
    const stay = (p: Player) => {
      const end = arena.royale!.ring!.to;
      put(p, end.x, end.z);
    };
    // The first one closes: whoever stands in the corner is left behind, whoever stands in the middle is not.
    run(STAGES[0]!.waitMs - DROP_SHIELD_MS - 1000);
    stay(a);
    put(b, a.fighter.body.x > 30 ? 0.5 : 59.5, a.fighter.body.z > 30 ? 0.5 : 59.5);
    expect(b.hp).toBe(FULL_HP);
    const news = run(STAGES[0]!.closeMs);
    expect(a.hp).toBe(FULL_HP);
    expect(b.hp).toBeLessThan(FULL_HP - 10);
    expect(news.flatMap((o) => o.hurts).every(([id, h]) => id === 2 && h.by === null)).toBe(true);
    // A kit helps; time doesn't.
    const was = b.hp;
    put(b, arena.royale!.ring!.to.x, arena.royale!.ring!.to.z);
    arena.royale!.kits = [];
    run(9000);
    expect(b.hp).toBe(was);
    arena.royale!.kits = [{ id: 999, x: b.fighter.body.x + 0.3, z: b.fighter.body.z }];
    run(100);
    expect(b.hp).toBe(Math.min(FULL_HP, was + KIT_HP));
    expect(arena.royale!.kits).toEqual([]);
    // Whole, one walks over them and leaves them.
    a.hp = FULL_HP;
    stay(a);
    arena.royale!.kits = [{ id: 1000, x: a.fighter.body.x, z: a.fighter.body.z }];
    run(100);
    expect(arena.royale!.kits).toHaveLength(1);
  });

  test("the circle ends it, if nobody else does: there is always a winner, in time", () => {
    const { arena, players, run } = begun(4);
    const news = run(ROYALE_MS + 25_000);
    expect(news.map((o) => o.crowned).filter((id) => id !== null)).toHaveLength(1);
    const kills = news.flatMap((o) => o.kills);
    expect(new Set(kills.map((k) => k.victim)).size).toBeGreaterThanOrEqual(players.length - 1);
    expect(kills.every((k) => k.killer === null && k.gun === "circle")).toBe(true);
    // Long over by now, and everybody is back.
    run(ROYALE_PAUSE_MS);
    expect(arena.isRoyale).toBe(false);
  });

  test("walking off is losing", () => {
    const { arena, run } = begun(3);
    arena.leave(2);
    expect(arena.royale).toMatchObject({ phase: "on", alive: 2 });
    arena.leave(3);
    expect(run(50)[0]!.crowned).toBe(1);
  });

  test("in the real town there is somewhere to end it, and kits where one can walk", () => {
    const map = townMap([0, 1, 2, 3, 4]);
    const solids = townSolids(
      map,
      [0, 1, 2, 3, 4].map((plot) => ({ plot, tier: plot })),
    );
    const real = spawnSpots(map, solids);
    for (let seed = 1; seed < 12; seed++) {
      let now = 1_000_000;
      const arena = new Arena(solids, real, now, seeded(seed * 97));
      for (let id = 1; id < 6; id++) arena.join(who(id), guns, now);
      arena.callRoyale(1, now);
      now += LOBBY_MS + 10;
      arena.tick(now);
      for (const k of arena.royale!.kits) expect(real).toContainEqual([k.x, k.z]);
      expect(arena.royale!.ring!.to.r).toBe(STAGES[0]!.r);
    }
  });
});
