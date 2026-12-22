import { describe, expect, test } from "bun:test";
import { Arena, type Player, SHIELD_MS } from "@tokenmaxxing/core/fps/arena.ts";
import { KEY } from "@tokenmaxxing/core/fps/body.ts";
import type { Command } from "@tokenmaxxing/core/fps/fighter.ts";
import { loadoutOf } from "@tokenmaxxing/core/fps/guns.ts";
import { type Solid, Solids } from "@tokenmaxxing/core/fps/solids.ts";
import { readTick, type Truth, writeTick } from "@tokenmaxxing/core/fps/wire.ts";
import { defaultLook } from "@tokenmaxxing/core/world.ts";
import { Others } from "../src/fps/others.ts";
import { Predictor, TickClock } from "../src/fps/predict.ts";

const wall: Solid = { x0: 40, x1: 60, z0: 54, z1: 54.4, y0: 0, y1: 0.5, stuff: "stone" };
const solids = new Solids([wall], { x0: 0, z0: 0, x1: 100, z1: 100 });
const guns = loadoutOf(new Set(["m4"]), ["m4"]);
const TICK_MS = 1000 / 60;

/** A client `lag` ms (each way) from its server, playing `keys(i)` for `n` ticks. Returns how it went. */
function play(lag: number, n: number, keys: (i: number) => number, shove?: { at: number; by: number }) {
  let now = 1_000_000;
  const arena = new Arena(solids, [[50, 50]], now, () => 0.5);
  const p: Player = arena.join(
    { id: 1, name: "a", look: defaultLook(1), level: 1, companyId: null, skins: {} },
    guns,
    now,
  );
  const mine = new Predictor(solids, guns);
  const up: { at: number; cmd: Command }[] = [];
  const down: { at: number; truth: Truth }[] = [];
  let worst = 0;
  mine.settle(arena.tick(now).truths[0]![1], guns);
  for (let i = 0; i < n; i++) {
    now += TICK_MS;
    const cmd: Command = { seq: i + 1, keys: keys(i), yaw: 0.3, pitch: 0, slot: 0 };
    const before = mine.eye(1, 0);
    mine.press(cmd);
    const step = mine.eye(1, TICK_MS);
    worst = Math.max(worst, Math.hypot(step.x - before.x, step.z - before.z));
    up.push({ at: now + lag, cmd });
    while (up[0] && up[0].at <= now) arena.command(1, { at: now, commands: [up.shift()!.cmd] }, now);
    if (shove?.at === i) p.fighter.body.x += shove.by;
    down.push({ at: now + lag, truth: arena.tick(now).truths[0]![1] });
    while (down[0] && down[0].at <= now) mine.settle(down.shift()!.truth, guns);
  }
  // Let everything arrive.
  for (const { cmd } of up) {
    now += TICK_MS;
    arena.command(1, { at: now, commands: [cmd] }, now);
  }
  return { mine, p, worst, last: arena.tick(now).truths[0]![1] };
}

describe("your own steps", () => {
  test("are never corrected when the server agrees, however far away it is", () => {
    for (const lag of [0, 40, 150]) {
      const { mine, p } = play(lag, 400, (i) => {
        const phase = Math.floor(i / 50) % 4;
        const jump = i % 70 < 8 ? KEY.jump : 0;
        return [KEY.forward, KEY.forward | KEY.sprint, KEY.right, KEY.back | KEY.fire][phase]! | jump;
      });
      expect(mine.corrections, `${lag} ms`).toBe(0);
      expect(mine.fighter.body.x).toBeCloseTo(p.fighter.body.x, 3);
      expect(mine.fighter.arms.rounds).toEqual(p.fighter.arms.rounds);
    }
  });

  test("moved by the server you end up where it has you, without a jolt", () => {
    const { mine, p, worst, last } = play(60, 300, () => KEY.forward, { at: 100, by: 0.5 });
    expect(mine.corrections).toBeGreaterThan(0);
    mine.settle(last, guns);
    expect(mine.fighter.body.x).toBeCloseTo(p.fighter.body.x, 3);
    // No single picture jumps by the half tile: it is eased over several.
    expect(worst).toBeLessThan(0.3);
  });

  test("the clock hands out whole ticks and never more than the server would allow", () => {
    const clock = new TickClock();
    let n = 0;
    for (let i = 0; i < 144; i++) n += clock.take(1000 / 144);
    expect(n).toBeGreaterThanOrEqual(59);
    expect(n).toBeLessThanOrEqual(60);
    expect(clock.take(5000)).toBeLessThanOrEqual(15);
    expect(clock.share).toBeLessThanOrEqual(1);
  });
});

describe("the others", () => {
  const seen = (x: number, extra = {}) => ({
    id: 2,
    age: 0,
    x,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    duck: 0,
    gun: "m4" as const,
    aiming: false,
    onGround: true,
    sprinting: false,
    reloading: false,
    shielded: false,
    ...extra,
  });

  test("glide between the server's words, a little behind it, over a line that wobbles", () => {
    const others = new Others();
    const skew = 5_000_000;
    let last: number | null = null;
    let most = 0;
    const heard: { at: number; t: number }[] = [];
    for (let i = 0; i < 90; i++) heard.push({ at: i * 33 + 30 + (i % 3) * 12, t: skew + i * 33 });
    for (let now = 0; now < 2900; now += 1000 / 60) {
      while (heard[0] && heard[0].at <= now) {
        const { t, at } = heard.shift()!;
        others.hear(
          { t, seen: [seen(((t - skew) / 1000) * 4)], shots: [], foes: [], orbs: [], popped: [] },
          at,
        );
      }
      const g = others.update(now).get(2);
      if (!g) continue;
      if (last !== null && now > 600) most = Math.max(most, Math.abs(g.x - last - 4 / 60));
      last = g.x;
    }
    // At 4 tiles a second a picture moves 0.067: it never strays far from that.
    expect(most).toBeLessThan(0.03);
    expect(others.behind).toBeLessThan(150);
    // Behind by the line and the wait, no more.
    expect((2900 / 1000) * 4 - last!).toBeLessThan(1);
  });

  test("run as smoothly as they ran, though their steps reach the server in handfuls", () => {
    let now = 5_000_000;
    const skew = 777;
    const arena = new Arena(solids, [[50, 20]], now, () => 0.5);
    const p = arena.join(
      { id: 2, name: "b", look: defaultLook(2), level: 1, companyId: null, skins: {} },
      guns,
      now,
    );
    const others = new Others();
    const up: { at: number; commands: Command[] }[] = [];
    const down: { at: number; wire: string }[] = [];
    let held: Command[] = [];
    let seq = 0;
    let tickAt = now;
    let last: number | null = null;
    let worst = 0;
    const from = p.fighter.body.z;
    for (let i = 0; i < 420; i++) {
      now += TICK_MS;
      held.push({ seq: ++seq, keys: KEY.forward, yaw: Math.PI / 2, pitch: 0, slot: 2 });
      // Three to a message, and the line now quick, now slow.
      if (held.length === 3) {
        up.push({ at: now + 25 + ((i * 7) % 5) * 5, commands: held });
        held = [];
      }
      while (up[0] && up[0].at <= now) arena.command(2, { at: now, commands: up.shift()!.commands }, now);
      if (now >= tickAt) {
        tickAt += 33;
        down.push({ at: now + 25 + ((i * 3) % 4) * 6, wire: writeTick(arena.tick(now).tick) });
      }
      while (down[0] && down[0].at <= now) others.hear(readTick(down.shift()!.wire), now - skew);
      const g = others.update(now - skew).get(2);
      if (!g) continue;
      // Up to speed, and the wait found out.
      if (last !== null && i > 150)
        worst = Math.max(worst, Math.abs((g.x - last) / (p.fighter.body.vx / 60) - 1));
      last = g.x;
    }
    expect(p.fighter.body.x).toBeGreaterThan(70);
    expect(p.fighter.body.z).toBeCloseTo(from, 3);
    // Never a quarter faster or slower than they really went.
    expect(worst).toBeLessThan(0.25);
    expect(others.behind).toBeLessThan(190);
  });

  test("somebody who comes back to life elsewhere doesn't fly there", () => {
    const others = new Others();
    others.hear({ t: 1000, seen: [seen(0)], shots: [], foes: [], orbs: [], popped: [] }, 0);
    others.hear({ t: 1033, seen: [seen(30)], shots: [], foes: [], orbs: [], popped: [] }, 33);
    const xs = [100, 110, 120, 130, 140, 150].map((now) => others.update(now).get(2)!.x);
    for (const x of xs) expect([0, 30]).toContain(x);
  });

  test("who has left is gone, and turning goes the short way round", () => {
    const others = new Others();
    others.hear({ t: 1000, seen: [seen(0, { yaw: 6.2 })], shots: [], foes: [], orbs: [], popped: [] }, 0);
    others.hear({ t: 1100, seen: [seen(0, { yaw: 0.1 })], shots: [], foes: [], orbs: [], popped: [] }, 100);
    const half = others.update(50 + others.behind).get(2)!.yaw;
    expect(half).toBeGreaterThan(6.15);
    others.hear({ t: 1200, seen: [], shots: [], foes: [], orbs: [], popped: [] }, 200);
    others.hear({ t: 1300, seen: [], shots: [], foes: [], orbs: [], popped: [] }, 300);
    expect(others.update(700).has(2)).toBe(false);
    expect(SHIELD_MS).toBeGreaterThan(0);
  });
});
