import { expect, jest, spyOn, test } from "bun:test";
import { RivetError } from "rivetkit";
import { authenticate, serial, type TxSql, waitForTick } from "../src/actors/shared.ts";
import { eventually } from "./eventually.ts";
import { connOf, fakeClient, unsaved, wakingTown } from "./fake-actor.ts";

const TOKEN = `1.${"a".repeat(43)}`;

test("shutdown cancels a pending tick before it can touch actor state", async () => {
  const controller = new AbortController();
  const tick = waitForTick(controller.signal, 60_000);
  controller.abort();
  expect(await tick).toBe(false);
  expect(await waitForTick(controller.signal, 60_000)).toBe(false);
  expect(await waitForTick(new AbortController().signal, 1)).toBe(true);
});

/** A player whose `verify` answers when `answer` is called, counting how often it was asked. */
function slowPlayer() {
  let asked = 0;
  let answer: (via: string | null) => void = () => {};
  const client = fakeClient({
    player: {
      verify: () => {
        asked++;
        return new Promise((resolve) => {
          answer = resolve;
        });
      },
    },
  });
  return { client, asked: () => asked, answer: (via: string | null) => answer(via) };
}

test("a burst of connections with one token asks its player once", async () => {
  const p = slowPlayer();
  const cache = new Map();
  const calls = [1, 2, 3].map(() => authenticate({ token: TOKEN }, p.client, cache));
  p.answer("device");
  for (const caller of await Promise.all(calls))
    expect(caller).toMatchObject({ kind: "user", via: "device" });
  expect(p.asked()).toBe(1);
});

test("once answered, the next miss asks again: a revoked token is refused", async () => {
  const p = slowPlayer();
  const cache = new Map();
  const first = authenticate({ token: TOKEN }, p.client, cache);
  p.answer("device");
  await first;
  cache.clear(); // the minute is up
  const second = authenticate({ token: TOKEN }, p.client, cache);
  p.answer(null);
  await expect(second).rejects.toMatchObject({ code: "unauthorized" });
  expect(p.asked()).toBe(2);
});

test("a credential-verification outage does not become an invalid token", async () => {
  const failure = new Error("callback_timed_out");
  const cache = new Map();
  const client = fakeClient({
    player: {
      verify: async () => {
        throw failure;
      },
    },
  });
  await expect(authenticate({ token: TOKEN }, client, cache)).rejects.toBe(failure);
  expect(cache.size).toBe(0);
});

test("a deleted player still rejects its token without retrying an outage", async () => {
  const client = fakeClient({
    player: {
      verify: async () => {
        throw new RivetError("actor", "not_found", "deleted");
      },
    },
  });
  await expect(authenticate({ token: TOKEN }, client, new Map())).rejects.toMatchObject({
    code: "unauthorized",
  });
});

test("a busy player keeps a recently checked token working, but not a revoked one", async () => {
  const token = TOKEN;
  let verify: () => Promise<unknown> = async () => "device";
  const client = fakeClient({ player: { verify: () => verify() } });
  const cache = new Map();
  await authenticate({ token }, client, cache);
  cache.get(token).until = Date.now() - 1; // the minute is up

  verify = () => new Promise(() => {}); // restarting: never answers
  // On fake timers, so the wait for an answer runs out at once: it's the only timer.
  jest.useFakeTimers();
  try {
    const started = Date.now();
    const busy = authenticate({ token }, client, cache);
    for (let i = 0; jest.getTimerCount() === 0 && i < 100; i++) await Promise.resolve();
    jest.advanceTimersToNextTimer();
    expect(await busy).toMatchObject({ kind: "user", via: "device" });
    expect(Date.now() - started).toBeLessThan(5_000);
  } finally {
    jest.useRealTimers();
  }

  verify = async () => {
    throw new Error("callback_timed_out");
  };
  expect(await authenticate({ token }, client, cache)).toMatchObject({ via: "device" });

  verify = async () => null; // revoked
  await expect(authenticate({ token }, client, cache)).rejects.toMatchObject({ code: "unauthorized" });

  cache.get(token).until = Date.now() - 11 * 60_000; // checked too long ago: an outage fails the call
  verify = async () => {
    throw new Error("callback_timed_out");
  };
  await expect(authenticate({ token }, client, cache)).rejects.toThrow("callback_timed_out");
});

test("a match saved as over but never finished still pays out when it wakes", async () => {
  const { match } = await import("../src/actors/match.ts");
  const { tokenmaxxing } = await import("@tokenmaxxing/core/games/tokenmaxxing.ts");
  const now = Date.now();
  // Past its grace period, 2 players, tokens in: over. The restart came before `finish`.
  const game = { ...tokenmaxxing.setup([1, 2], 0, { minutes: 15 }, now - 3_600_000), phase: "over" };
  game.tokens = { 1: 500, 2: 100 };
  const finished: unknown[] = [];
  const client = fakeClient({
    arcade: { finished: async (_id: number, outcome: unknown) => finished.push(outcome) },
    world: { gameStatus: async () => {}, callout: async () => {} },
  });
  const state = {
    id: 5,
    game: "tokenmaxxing",
    players: [
      { userId: 1, name: "a" },
      { userId: 2, name: "b" },
    ],
    state: game,
    outcome: null,
    reported: false,
    seen: {},
    forfeited: [],
  };
  const ctx = {
    vars: { state, kept: unsaved, callers: new Map(), loop: null as Promise<void> | null },
    conns: new Map(),
    abortSignal: new AbortController().signal,
    client: () => client,
    keepAwake: <T>(p: Promise<T>) => p,
  };
  await match.config.onWake!(ctx as never);
  await ctx.vars.loop;
  expect(finished).toEqual([{ places: [[1], [2]] }]);
  expect(state.reported).toBe(true);
});

test("a database error while the tick sends a snapshot is logged, not fatal", async () => {
  const { world } = await import("../src/actors/world.ts");
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const controller = new AbortController();
  const p = {
    id: 1,
    name: "a",
    room: "town",
    x: 5,
    y: 5,
    facing: "down",
    state: "idle",
  };
  // The database closes once the world is awake.
  let closed = false;
  const db: TxSql = {
    execute: async () => {
      if (closed) throw new Error("SQLite database is closed");
      return [];
    },
    transaction: (fn) => fn(db),
  };
  const vars = await (world.config as unknown as { createVars: (c: object) => Promise<object> }).createVars({
    db,
  });
  // Online and just changed room: the next tick sends a snapshot, which reads the chat.
  const ctx = {
    vars: {
      ...vars,
      state: { ...(vars as { state: object }).state, seeded: true, players: { 1: p }, companies: {} },
      online: new Map([[1, 1]]),
      dirty: new Set([1]),
      loop: null as Promise<void> | null,
    },
    db,
    conns: new Map(),
    client: () => wakingTown(),
    broadcast: () => {},
    abortSignal: controller.signal,
  };
  await world.config.onWake!(ctx as never);
  closed = true;
  try {
    await eventually(() =>
      expect(warn).toHaveBeenCalledWith("[world] snapshot for 1: Error: SQLite database is closed"),
    );
  } finally {
    controller.abort();
    await ctx.vars.loop;
    warn.mockRestore();
  }
});

test("a refund failing in the arcade's sweep doesn't stop the next sweep", async () => {
  const { arcade } = await import("../src/actors/arcade.ts");
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const controller = new AbortController();
  let refunds = 0;
  const client = fakeClient({
    town: {
      refund: async () => {
        if (++refunds === 1) throw new Error("town is down");
      },
    },
    world: { notify: async () => {} },
  });
  // Opened 11 minutes ago and never started: the sweep closes it and refunds the stake.
  const table = { id: 1, game: "spr", host: 1, stake: 10, seats: 2, split: "all", open: true, options: {} };
  const sweeps = sweeper();
  const ctx = {
    vars: {
      state: {
        nextId: 2,
        tables: { 1: { ...table, seated: [1], invited: [], createdAt: Date.now() - 11 * 60_000 } },
        matches: {},
        names: {},
      },
      kept: unsaved,
      callers: new Map(),
      loop: null as Promise<void> | null,
      serial: serial(),
    },
    conns: new Map(),
    abortSignal: controller.signal,
    client: () => client,
    keepAwake: sweeps.keepAwake,
  };
  jest.useFakeTimers();
  arcade.config.onWake!(ctx as never);
  try {
    await sweeps.next(); // a sweep a second
    await sweeps.next();
    expect(refunds).toBe(2);
    expect(ctx.vars.state.tables).toBeEmptyObject();
    expect(warn).toHaveBeenCalledWith("[arcade] sweep: Error: town is down");
  } finally {
    controller.abort();
    jest.useRealTimers();
    await ctx.vars.loop;
    warn.mockRestore();
  }
});

/**
 * The arcade's sweeps, for a run on fake timers so none waits out its second: `next()` moves the
 * clock on to the next sweep and waits for it to finish (the arcade runs each one in `keepAwake`).
 */
function sweeper() {
  let swept = Promise.withResolvers<void>();
  return {
    keepAwake: <T>(p: Promise<T>) => {
      const done = swept;
      swept = Promise.withResolvers<void>();
      p.then(() => done.resolve(), done.resolve);
      return p;
    },
    next: async () => {
      // After a sweep, the loop sets its next timer a few microtasks later.
      for (let i = 0; jest.getTimerCount() === 0 && i < 100; i++) await Promise.resolve();
      const done = swept.promise;
      jest.advanceTimersToNextTimer();
      await done;
    },
  };
}

/** The arcade over `matches` (as `startMatch` saves them), recording what `town` and `world` are asked. */
async function arcadeWith(matches: Record<string, object>) {
  const { arcade } = await import("../src/actors/arcade.ts");
  const calls: string[] = [];
  const client = fakeClient({
    town: { refund: async (ref: string) => calls.push(`refund ${ref}`) },
    world: { release: async (id: number) => calls.push(`release ${id}`), notify: async () => {} },
  });
  const controller = new AbortController();
  const sweeps = sweeper();
  const inside = connOf({ kind: "internal" });
  const ctx = {
    vars: {
      state: { nextId: 10, tables: {}, matches, names: {} },
      kept: unsaved,
      callers: inside.callers,
      loop: null as Promise<void> | null,
      serial: serial(),
    },
    conn: inside.conn,
    conns: new Map(),
    abortSignal: controller.signal,
    client: () => client,
    keepAwake: sweeps.keepAwake,
  };
  const actions = arcade.config.actions as unknown as Record<
    string,
    (c: typeof ctx, ...args: unknown[]) => unknown
  >;
  return {
    calls,
    act: (name: string, ...args: unknown[]) => actions[name]!(ctx, ...args),
    /** One sweep. */
    sweep: async () => {
      jest.useFakeTimers();
      arcade.config.onWake!(ctx as never);
      try {
        await sweeps.next();
      } finally {
        controller.abort();
        jest.useRealTimers();
        await ctx.vars.loop;
      }
      return calls;
    },
  };
}

const live = (id: number, game: string, startedAgo: number, movedAgo?: number) => ({
  id,
  game,
  players: [1, 2],
  stake: 10,
  split: "all",
  options: {},
  startedAt: Date.now() - startedAgo,
  betsCloseAt: 0,
  bets: [],
  outcome: null as unknown,
  endedAt: null,
  rematch: [],
  movedAt: movedAgo === undefined ? undefined : Date.now() - movedAgo,
});

test("a held game whose match stopped moving on is called off after 3 minutes: refunded, players let go", async () => {
  const stuck = live(1, "spr", 5 * 60_000, 3 * 60_000 + 1_000);
  const arcade = await arcadeWith({ 1: stuck });
  expect(await arcade.sweep()).toEqual(["refund table:1", "refund bets:1", "release 1"]);
  expect(stuck.outcome).toEqual({ void: "Ship, Pivot, Raise got stuck and was called off." });
  expect(stuck).toMatchObject({ released: true });
});

test("slow games aren't called off: a Due Diligence turn running out, a battle, a match that just moved on", async () => {
  // Nobody claims: a 4 s reveal and a 30 s turn go by before the turn runs out and it moves on.
  const dice = live(1, "dice", 10 * 60_000, 34_000);
  const battle = live(2, "tokenmaxxing", 60 * 60_000); // not held: only the 25-hour limit
  const spr = live(3, "spr", 4 * 60_000); // quiet since it started, but it moves on now
  const arcade = await arcadeWith({ 1: dice, 2: battle, 3: spr });
  arcade.act("moved", 3);
  expect(await arcade.sweep()).toEqual([]);
  for (const m of [dice, battle, spr]) expect(m.outcome).toBeNull();
});

test("a match the arcade lost in a restart still gives the coins back and lets its players go", async () => {
  const arcade = await arcadeWith({});
  await arcade.act("finished", 7, { places: [[1], [2]] });
  expect(arcade.calls).toEqual(["refund table:7", "refund bets:7", "release 7"]);
});
