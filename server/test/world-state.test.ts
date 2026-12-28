/** The world's actions and beats in this process: what needs a `town` that is slow, fails or never answers. */
import { afterEach, expect, test } from "bun:test";
import type { PokerState } from "@tokenmaxxing/core/poker.ts";
import {
  type CompanyInfo,
  DROPS,
  type Drop,
  mapOf,
  type RoomId,
  roomEntry,
  setDrops,
} from "@tokenmaxxing/core/world.ts";
import { world } from "../src/actors/world.ts";
import { migrateGraveyard } from "../src/graveyard.ts";
import { eventually } from "./eventually.ts";
import { fakeClient, wakingTown, worldVars } from "./fake-actor.ts";
import { memorySql } from "./memory-sql.ts";

interface Vars {
  state: { players: Record<number, Record<string, unknown>>; companies: Record<number, CompanyInfo> };
  roulette: { seats: { userId: number }[]; phase: string; refunds: object[] };
  poker: PokerState;
  tabsByRoom: Map<RoomId, Set<unknown>>;
  playersByRoom: Map<RoomId, Set<unknown>>;
  playerRoom: Map<number, RoomId>;
  callers: Map<string, object>;
  loop: Promise<void> | null;
}

const co = (id: number, more: Partial<CompanyInfo> = {}): CompanyInfo => ({
  id,
  name: `Co${id}`,
  plot: id,
  members: 1,
  todayTokens: 0,
  tokens30d: 0,
  topTokens30d: 0,
  website: null,
  brand: null,
  merch: null,
  deskFleet: 0,
  ...more,
});

/** A world with players 1 to `n` in the Tavern, a tab each, and `town` as given. */
async function worldOf(n: number, town: object = {}) {
  const { sql } = memorySql();
  await migrateGraveyard(sql);
  await sql.execute(
    "CREATE TABLE chat (id INTEGER PRIMARY KEY, room TEXT, user_id INTEGER, name TEXT, text TEXT, at INTEGER)",
  );
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  const player = (id: number) => ({
    id,
    name: `p${id}`,
    look: {},
    level: 50,
    companyId: 1,
    todayTokens: 0,
    liveAgents: 0,
    lastAgentAt: 0,
    ...roomEntry("inn"),
    state: "idle",
  });
  const vars = (await worldVars({
    seeded: true,
    players: Object.fromEntries(ids.map((id) => [id, player(id)])),
    companies: { 1: co(1) },
  })) as unknown as Vars;
  // As waking leaves them.
  vars.playersByRoom.set("inn", new Set(Object.values(vars.state.players)));
  for (const id of ids) vars.playerRoom.set(id, "inn");
  const heard: { to: number; event: string; payload: unknown }[] = [];
  const broadcasts: string[] = [];
  vars.callers.set("town", { kind: "internal" });
  for (const id of ids) vars.callers.set(`tab-${id}`, { kind: "user", userId: id, via: "app" });
  const client = fakeClient({ town: { questEvent: async () => {}, officeVisit: async () => {}, ...town } });
  const ctx = (id: string) => ({
    vars,
    db: sql,
    conns: new Map(),
    conn: {
      id,
      send: (event: string, payload: unknown) => heard.push({ to: Number(id.slice(4)), event, payload }),
    },
    broadcast: (event: string) => broadcasts.push(event),
    client: () => client,
  });
  const actions = world.config.actions as unknown as Record<
    string,
    (c: object, ...args: unknown[]) => Promise<Record<string, unknown> | null>
  >;
  const as = (id: number, action: string, ...args: unknown[]) => actions[action]!(ctx(`tab-${id}`), ...args);
  const inside = (action: string, ...args: unknown[]) => actions[action]!(ctx("town"), ...args);
  for (const id of ids) await as(id, "join");
  heard.length = 0;
  return { vars, as, inside, heard, broadcasts, ctx, player: (id: number) => vars.state.players[id]! };
}

const dropsIn = (room: RoomId) => DROPS.get(room) ?? [];
const OFFICE = "office:1";
afterEach(() => setDrops(OFFICE, []));

test("a deleted player leaves nothing behind: no roulette spot, no tab in their room", async () => {
  const w = await worldOf(2);
  await w.as(1, "rouletteJoin");
  await w.as(2, "rouletteJoin");
  expect(w.vars.roulette.seats.map((s) => s.userId).sort()).toEqual([1, 2]);
  await w.inside("removePlayer", 1);
  expect(w.vars.roulette.seats.map((s) => s.userId)).toEqual([2]);
  expect([...w.vars.tabsByRoom.values()].reduce((sum, tabs) => sum + tabs.size, 0)).toBe(1);
});

test("nobody is at both tables: roulette waits until the poker seat is given up", async () => {
  const w = await worldOf(1, { pokerSit: async () => {}, pokerSettle: async () => {} });
  await w.as(1, "pokerJoin");
  expect(await w.as(1, "rouletteJoin")).toEqual({ notice: "🃏 Leave the poker table first." });
  expect(w.vars.roulette.seats).toEqual([]);
  expect(w.player(1).state).toBe("sit");
});

test("a dance ends when the rooms list or a visit takes you elsewhere", async () => {
  const w = await worldOf(1);
  for (const [action, arg] of [
    ["goTo", "town"],
    ["enterDungeon", undefined],
    ["visit", 1],
  ] as const) {
    await w.as(1, "dance", 1);
    expect(w.player(1).dance).toBe(1);
    await w.as(1, action, arg);
    expect({ action, dance: w.player(1).dance }).toEqual({ action, dance: 0 });
  }
});

test("a piece moved by someone who leaves before the town answers stays in its own room", async () => {
  for (const wrote of [true, false]) {
    const answer = Promise.withResolvers<boolean>();
    const w = await worldOf(2, { moved: () => answer.promise });
    await w.as(1, "visit", 1);
    await w.as(2, "visit", 1);
    const plant: Drop = { id: 9, item: "furn.p", room: OFFICE, x: 3, y: 5, by: 1 };
    setDrops(OFFICE, [plant]);
    const moving = w.as(1, "move", 9, 4, 5);
    await w.as(1, "goTo", "inn");
    w.heard.length = 0;
    answer.resolve(wrote);
    await moving;
    const now = { ...plant, x: wrote ? 4 : 3 };
    expect(dropsIn(OFFICE)).toEqual([now]);
    expect(dropsIn("inn")).toEqual([]);
    expect(w.heard.filter((h) => h.event === "drop")).toEqual([{ to: 2, event: "drop", payload: now }]);
  }
});

test("a piece taken while its move is written down doesn't come back", async () => {
  const answer = Promise.withResolvers<boolean>();
  const w = await worldOf(1, { moved: () => answer.promise });
  await w.as(1, "visit", 1);
  setDrops(OFFICE, [{ id: 9, item: "furn.p", room: OFFICE, x: 3, y: 5, by: 1 }]);
  const moving = w.as(1, "move", 9, 4, 5);
  setDrops(OFFICE, []);
  answer.resolve(false);
  await moving;
  expect(dropsIn(OFFICE)).toEqual([]);
});

test("the tip jar answers as a tip jar, and says the coin went in as the fountain does", async () => {
  const w = await worldOf(1, { toss: async () => {} });
  const map = mapOf("inn");
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++)
      if (map.kind(x, y).tosses) Object.assign(w.player(1), { x, y: y + 1, facing: "up" });
  expect(await w.as(1, "toss", "up")).toEqual({
    notice: expect.stringContaining("tip jar"),
    tossed: true,
  });
});

test("a company's new token count goes to the town's sign alone; a grander house to everyone", async () => {
  const w = await worldOf(2);
  await w.as(1, "goTo", "town");
  w.heard.length = 0;
  await w.inside("setCompany", co(1, { todayTokens: 5, tokens30d: 5, topTokens30d: 5 }));
  expect(w.heard).toEqual([{ to: 1, event: "companyToday", payload: { id: 1, todayTokens: 5 } }]);
  expect(w.broadcasts).toEqual([]);
  expect(w.vars.state.companies[1]!.tokens30d).toBe(5);
  await w.inside("setCompany", co(1, { todayTokens: 5, tokens30d: 5e12, topTokens30d: 5e12 }));
  expect(w.broadcasts).toEqual(["companies"]);
});

/** The world's loop over `w`, until `check` passes. */
async function awake(w: Awaited<ReturnType<typeof worldOf>>, client: object, check: () => void) {
  const stop = new AbortController();
  const never = Number.POSITIVE_INFINITY;
  const feeds = ["outage", "launches", "keynotes", "barrel", "weather", "pollen", "grid", "stars"];
  (w.vars as unknown as { due: object }).due = Object.fromEntries(feeds.map((feed) => [feed, never]));
  (w.vars.state as unknown as { statue: object }).statue = { nextAt: never };
  await world.config.onWake!({ ...w.ctx("town"), abortSignal: stop.signal, client: () => client } as never);
  try {
    await eventually(check);
  } finally {
    stop.abort();
    await w.vars.loop;
  }
}

test("waking takes every company as the town has it now, not as it was left", async () => {
  const w = await worldOf(1);
  w.vars.state.companies = { 1: co(1, { todayTokens: 9, topTokens30d: 9e12 }), 2: co(2) };
  const seed = { companies: [co(1), co(3)], players: [], offices: {}, drops: [], cars: [] };
  await awake(w, wakingTown(seed), () => expect(w.vars.state.companies).toEqual({ 1: co(1), 3: co(3) }));
});

test("a roulette refund the town fails to make is asked for again", async () => {
  const w = await worldOf(1);
  const asked: unknown[][] = [];
  const seed = { companies: [co(1)], players: [], offices: {}, drops: [], cars: [] };
  const town = {
    seed: async () => seed,
    pokerRelease: async () => 0,
    releaseRaces: async () => 0,
    rouletteRefund: async (...args: unknown[]) => {
      if (args.length === 0) return 0;
      asked.push(args);
      if (asked.length === 1) throw new Error("the town is down");
      return 5;
    },
  };
  await w.as(1, "rouletteJoin");
  w.vars.roulette.phase = "betting";
  await w.as(1, "rouletteLeave");
  await awake(w, fakeClient({ town }), () => {
    expect(asked).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(w.vars.roulette.refunds).toEqual([]);
  });
});
