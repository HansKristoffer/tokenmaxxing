import { describe, expect, test } from "bun:test";
import { isBot } from "@tokenmaxxing/core/bots.ts";
import { KEY } from "@tokenmaxxing/core/fps/body.ts";
import { BREAKOUT_LOBBY_MS, type Breakout, type BreakoutNews } from "@tokenmaxxing/core/fps/breakout.ts";
import { GUNS, type Slot } from "@tokenmaxxing/core/fps/guns.ts";
import type { Royale, RoyaleNews } from "@tokenmaxxing/core/fps/royale.ts";
import { noStats } from "@tokenmaxxing/core/fps/stats.ts";
import type { HitNews, KillNews, Tick, Truth } from "@tokenmaxxing/core/fps/wire.ts";
import { type FighterInfo, readTick, writeBatch } from "@tokenmaxxing/core/fps/wire.ts";
import { CAMO_BASE } from "@tokenmaxxing/core/locker.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { SKINS, skinAt } from "@tokenmaxxing/core/skins.ts";
import { eventually } from "./eventually.ts";
import { admin, as, signUp } from "./rivet.ts";
import { connect } from "./world-client.ts";

/** Somebody in town with a line to the arena, and what comes over it. */
async function gunner(name: string) {
  const u = await signUp(name);
  const world = await connect(u.token);
  const conn = as(u.token).arena.connect();
  const heard = {
    ticks: [] as Tick[],
    truths: [] as Truth[],
    hits: [] as HitNews[],
    kills: [] as KillNews[],
    roster: [] as FighterInfo[],
    out: [] as string[],
  };
  conn.on("tick", (w: string, truth?: Truth) => {
    heard.ticks.push(readTick(w));
    if (truth) heard.truths.push(truth);
  });
  conn.on("hit", (h: HitNews) => heard.hits.push(h));
  conn.on("kill", (k: KillNews) => heard.kills.push(k));
  conn.on("roster", (r: FighterInfo[]) => (heard.roster = r));
  conn.on("out", (why: string) => heard.out.push(why));
  let seq = 1;
  const press = (keys: number, ticks = 2, yaw = 0, pitch = 0, slot: Slot = 0) => {
    const first = seq;
    seq += ticks;
    const commands = Array.from({ length: ticks }, (_, i) => ({ seq: first + i, keys, yaw, pitch, slot }));
    return conn.input(writeBatch({ at: Date.now(), commands }));
  };
  return { ...u, world, conn, heard, press, last: () => heard.truths.at(-1)! };
}

const stateOf = async (g: Awaited<ReturnType<typeof gunner>>) =>
  (await g.world.conn.join()).players.find((p) => p.id === g.userId)!;

describe("the shooter", () => {
  test("in, moved by what you press and not by what you say, seen by who passes by, and out where you stood", async () => {
    const a = await gunner("fa");
    const looker = await gunner("fl");
    const entry = await a.conn.enter(["m4", "pistol"], {});
    expect(entry.guns).toEqual([null, "pistol", "knife"]);
    expect(entry.roster.map((r) => r.id)).toContain(a.userId);
    expect((await stateOf(looker)).state).not.toBe("fps");
    expect((await stateOf(a)).state).toBe("fps");
    // The world won't move somebody the arena has.
    expect(await a.world.conn.step("down")).toMatchObject({ state: "fps" });
    expect(await a.world.conn.goTo("inn")).toBeNull();

    await looker.conn.watch("town");
    await eventually(() => expect(a.heard.truths.length).toBeGreaterThan(2));
    const from = a.last().body;
    // Whichever way is open.
    for (let i = 0; i < 40; i++) {
      await a.press(KEY.forward, 2, i < 20 ? 0 : Math.PI);
      await Bun.sleep(33);
    }
    await eventually(() => expect(a.last().seq).toBeGreaterThan(70));
    const path = a.heard.truths.map((t) => Math.hypot(t.body.x - from.x, t.body.z - from.z));
    expect(Math.max(...path)).toBeGreaterThan(0.3);
    await eventually(() => expect(looker.heard.ticks.at(-1)?.seen.map((s) => s.id)).toContain(a.userId));
    expect(looker.heard.ticks.length).toBeLessThan(a.heard.ticks.length);
    // Rubbish on the line is no command.
    await a.conn.input("0|0|;;;" as string);
    await a.conn.input({ x: 5 } as unknown as string);

    const { body } = a.last();
    await a.conn.leave();
    const me = await stateOf(a);
    expect(me.state).toBe("idle");
    expect(MAPS.town.walkable(me.x, me.y)).toBe(true);
    expect(Math.hypot(me.x + 0.5 - body.x, me.y + 0.5 - body.z)).toBeLessThan(4);
    await eventually(() => expect(looker.heard.ticks.at(-1)?.seen.map((s) => s.id)).not.toContain(a.userId));
  }, 30_000);

  test("two play on opposite sides; a line that drops takes its player out", async () => {
    const [a, b] = await Promise.all([gunner("ga"), gunner("gb")]);
    await a.conn.enter(["sniper"], {});
    await b.conn.enter([], {});
    await eventually(() => {
      const [ra, rb] = [a, b].map((g) => a.heard.roster.find((r) => r.id === g.userId));
      expect(ra && rb && ra.team !== rb.team).toBe(true);
    });
    expect((await stateOf(b)).state).toBe("fps");
    await b.conn.dispose();
    await eventually(() => expect(a.heard.roster.map((r) => r.id)).not.toContain(b.userId));
    await eventually(async () => expect((await stateOf(b)).state).toBe("idle"));
    // The box at the side counts who is left.
    await eventually(async () => expect((await a.world.conn.join()).fps).toBeGreaterThanOrEqual(1));
    await a.conn.leave();
  }, 30_000);

  test("not without a player in town, nor for somebody who isn't signed in", async () => {
    const u = await signUp("fghost");
    await expect(as(u.token).arena.enter([], {})).rejects.toThrow("in town");
    await expect(as(u.token).arena.drop(u.userId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(as(u.token).world.fpsLeave(u.userId, null)).rejects.toMatchObject({ code: "forbidden" });
    await expect(as(u.token).town.fpsKit(u.userId)).rejects.toMatchObject({ code: "forbidden" });
  });

  test("guns are bought once at Arsenalet, there or at its hatch, and are yours in the next fight", async () => {
    const g = await gunner("fg");
    const t = as(g.token).town;
    await admin().adminSetCoins(g.userId, 5000);
    await admin().adminStrictShops(g.userId);
    const first = await g.conn.enter(["m4"], {});
    // Nobody is ever unarmed, and nobody starts with more.
    expect(first.guns).toEqual([null, "pistol", "knife"]);
    expect(first.owned).toEqual([]);
    // Out in the field there is nobody to buy from.
    await expect(g.conn.buy("gun.m4")).rejects.toThrow("hatch");
    await expect(g.conn.buy("pet.1")).rejects.toThrow();
    await g.conn.leave();
    await expect(t.buy("gun.m4")).rejects.toThrow("Arsenalet");

    await eventually(async () => expect((await stateOf(g)).state).toBe("idle"));
    await g.world.conn.goTo("shop-guns");
    const before = (await t.wallet()).balance;
    const after = await t.buy("gun.m4");
    expect(after.owned).toContain("gun.m4");
    expect(before - after.balance).toBe(GUNS.m4.price);
    await expect(t.buy("gun.m4")).rejects.toThrow("yours already");
    // The free ones are not for sale, and camouflage is clothes like any other.
    await expect(t.buy("gun.pistol")).rejects.toThrow();
    expect((await t.buy(`outfit.${CAMO_BASE}`)).owned).toContain(`outfit.${CAMO_BASE}`);

    const again = await g.conn.enter(["m4"], {});
    expect(again.guns).toEqual(["m4", "pistol", "knife"]);
    await g.conn.leave();
  });

  test("the scoreboard has today's best first with all they ever did, and nothing of who is deleted", async () => {
    const a = await gunner("fs");
    const b = await gunner("fv");
    await a.conn.enter([], {});
    await b.conn.enter([], {});
    // Nothing done yet, but there: on the board, at nought.
    const early = await a.conn.board();
    expect(early.find((r) => r.id === a.userId)).toMatchObject({
      name: a.name,
      today: noStats(),
      ever: noStats(),
    });
    expect(early.map((r) => r.today.kills)).toEqual(early.map((r) => r.today.kills).sort((x, y) => y - x));
    await a.conn.leave();
    await b.conn.leave();
    // Whoever only looked in is not on it for good.
    await Bun.sleep(1100);
    expect((await b.conn.board()).some((r) => r.id === a.userId)).toBe(false);
    await a.world.conn.dispose();
    await a.conn.dispose();
    await admin().adminDeleteUser(a.userId);
    expect((await b.conn.board()).some((r) => r.id === a.userId)).toBe(false);
  });

  test("a Battle Royale is called from inside, once, and the whole town hears of it", async () => {
    const a = await gunner("fr");
    const looker = await gunner("fq");
    const news: (RoyaleNews | null)[] = [];
    looker.world.conn.on("royale", (r: RoyaleNews | null) => news.push(r));
    await expect(a.conn.royale()).rejects.toThrow("play first");
    await a.conn.enter([], {});
    const told: (Royale | null)[] = [];
    a.conn.on("royale", (r: Royale | null) => told.push(r));
    expect(await a.conn.royale()).toBe(true);
    expect(await a.conn.royale()).toBe(false);
    await eventually(() => expect(told.at(-1)).toMatchObject({ phase: "soon", by: a.userId }));
    await eventually(() => expect(news.at(-1)).toMatchObject({ phase: "soon", by: a.name }));
    // Whoever comes to town now hears of it too.
    expect((await looker.world.conn.join()).royale).toMatchObject({ phase: "soon", by: a.name });
    // The one who called it walks off, and nobody is left to have one.
    await a.conn.leave();
    await eventually(() => expect(news.at(-1)).toBeNull());
  });

  test("paint you own goes on your guns for all to see, comes off when you like, and nobody else's does", async () => {
    const [a, b] = await Promise.all([gunner("pa"), gunner("pb")]);
    const t = as(a.token).town;
    await admin().adminSetCoins(a.userId, 5000);
    const { items } = await t.openCases("ship-it", 5);
    const mine = skinAt(items[0]!.index)!;
    const wish = { [mine.gun]: mine.index };
    const notMine = SKINS.find((s) => !items.some((i) => i.index === s.index))!;

    await b.conn.enter([], {});
    const entry = await a.conn.enter([], {
      ...wish,
      [notMine.gun === mine.gun ? "bfg" : notMine.gun]: notMine.index,
    });
    expect(entry.skins).toEqual(wish);
    expect(entry.ownedSkins).toContain(mine.index);
    expect(entry.ownedSkins).not.toContain(notMine.index);
    const seen = () => b.heard.roster.find((r) => r.id === a.userId)?.skins;
    await eventually(() => expect(seen()).toEqual(wish));

    expect(await a.conn.paint({})).toEqual({});
    await eventually(() => expect(seen()).toEqual({}));
    expect(await a.conn.paint({ [notMine.gun]: notMine.index })).toEqual({});
    expect(await a.conn.paint(wish)).toEqual(wish);
    // Other clothes leave the paint on.
    await a.conn.dress();
    await eventually(() => expect(seen()).toEqual(wish));
    await a.conn.leave();
    expect(await a.conn.paint(wish)).toBeNull();
    await b.conn.leave();
  }, 30_000);

  test("a breakout is called from inside, comes out of the gate, and the town hears; then the gate rests", async () => {
    const a = await gunner("ka");
    const looker = await gunner("kq");
    const news: (BreakoutNews | null)[] = [];
    looker.world.conn.on("breakout", (b: BreakoutNews | null) => news.push(b));
    await expect(a.conn.breakout()).rejects.toThrow("play first");
    expect((await a.conn.enter([], {})).breakout).toBeNull();
    const told: (Breakout | null)[] = [];
    a.conn.on("breakout", (b: Breakout | null) => told.push(b));
    expect(await a.conn.breakout()).toBe(true);
    // One thing at a time.
    expect(await a.conn.breakout()).toBe(false);
    expect(await a.conn.royale()).toBe(false);
    // The raid has not launched on a test server: its first boss waits behind the gate, untouched.
    await eventually(() =>
      expect(told.at(-1)).toMatchObject({
        phase: "soon",
        by: a.userId,
        boss: "rate-limit",
        name: "The Rate Limit",
        softened: 0,
        won: null,
      }),
    );
    await eventually(() => expect(news.at(-1)).toMatchObject({ phase: "soon", by: a.name }));
    expect((await looker.world.conn.join()).breakout).toMatchObject({ phase: "soon", by: a.name });
    expect((await looker.conn.watch("town"))?.breakout).toMatchObject({ phase: "soon" });
    // Out of the gate it comes, for the one who plays and for the one passing by.
    for (const g of [a, looker])
      await eventually(
        () => expect(g.heard.ticks.at(-1)?.foes[0]).toMatchObject({ kind: "boss", hp: expect.any(Number) }),
        BREAKOUT_LOBBY_MS + 5000,
      );
    await eventually(() => expect(news.at(-1)).toMatchObject({ phase: "on" }));
    // Nobody left to have one, and the gate holds a while after.
    await a.conn.leave();
    await eventually(() => expect(news.at(-1)).toBeNull());
    await a.conn.enter([], {});
    await expect(a.conn.breakout()).rejects.toMatchObject({ code: "resting" });
    await a.conn.leave();
  }, 60_000);

  test("what the raid says and what a breakout pays are the arena's alone to ask", async () => {
    const u = await signUp("kz");
    await expect(as(u.token).town.fpsRaid()).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      as(u.token).town.fpsFought([{ id: u.userId, damage: 1e6 }], [u.userId], "2026-12-22"),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(as(u.token).world.fpsBreakout(null)).rejects.toMatchObject({ code: "forbidden" });
  });
  test("somebody alone gets bots to play against, who are not on the board and go when they do", async () => {
    const a = await gunner("fb");
    const looker = await gunner("fw");
    await looker.conn.watch("town");
    await a.conn.enter([]);
    const sides = () => a.heard.roster.map((r) => r.team);
    await eventually(() => expect(a.heard.roster.filter((r) => isBot(r.id)).length).toBeGreaterThan(3));
    await eventually(() => expect(sides().filter((t) => t === "tabs")).toHaveLength(sides().length / 2));
    // They are about, for whoever walks by too.
    await eventually(() => expect(looker.heard.ticks.at(-1)!.seen.some((s) => isBot(s.id))).toBe(true));
    expect((await a.conn.board()).every((r) => r.id > 0)).toBe(true);
    // The box at the side counts people.
    expect((await looker.world.conn.join()).fps).toBe(1);
    await a.conn.leave();
    await eventually(() => expect(looker.heard.ticks.at(-1)!.seen).toEqual([]));
  }, 30_000);
});
