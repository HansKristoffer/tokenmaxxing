/**
 * The shooter in town: carries what its players do to the rules (core/src/fps/arena.ts) and what comes of it back to
 * them and to whoever watches. A fight that stops is over, and everyone is back in the town; all it keeps is how each
 * has done (`arena-stats.ts`), for the scoreboard.
 *
 * It costs nothing while nobody plays: the loop runs from the first one in to the last one out.
 */
import { isBot } from "@tokenmaxxing/core/bots.ts";
import { Arena, type Outcome } from "@tokenmaxxing/core/fps/arena.ts";
import { Bots } from "@tokenmaxxing/core/fps/bots.ts";
import type { BossDamage, BossTally, Breakout, BreakoutNews } from "@tokenmaxxing/core/fps/breakout.ts";
import { gateOf } from "@tokenmaxxing/core/fps/breakout-sim.ts";
import {
  GUN_IDS,
  type GunId,
  gunItem,
  isGunId,
  type Loadout,
  loadoutOf,
} from "@tokenmaxxing/core/fps/guns.ts";
import { hatchOf, isAtHatch } from "@tokenmaxxing/core/fps/hatch.ts";
import { propSolids } from "@tokenmaxxing/core/fps/props.ts";
import type { Royale, RoyaleNews } from "@tokenmaxxing/core/fps/royale.ts";
import { type HouseAt, type Solid, type Solids, townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { spawnSpots } from "@tokenmaxxing/core/fps/spots.ts";
import { type BoardRow, byToday } from "@tokenmaxxing/core/fps/stats.ts";
import {
  type FighterInfo,
  readBatch,
  type Score,
  SEND_MS,
  type Tick,
  TOWN_EVERY,
  writeTick,
} from "@tokenmaxxing/core/fps/wire.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import { type Skins, skinsOf } from "@tokenmaxxing/core/skins.ts";
import { actor, UserError } from "rivetkit";
import { db } from "rivetkit/db";
import { RateLimiter } from "../rate-limit.ts";
import type { Wallet } from "../town/coins.ts";
import { festiveNow } from "../weather.ts";
import { migrateStats, Tally } from "./arena-stats.ts";
import {
  authenticate,
  background,
  type Caller,
  type ConnParams,
  callerFrom,
  Memo,
  main,
  requireInternal,
  requireMain,
  requireUser,
  type TxSql,
  waitForTick,
} from "./shared.ts";

/** Messages a client may send a second: twice what the game does, for a line that bunches them up. */
const INPUTS_PER_S = 80;
/** Times one may go in, or change what one carries, in a minute. */
const CHANGES_PER_MIN = 30;
/** How often the town is looked at again: a new house, a holiday's props. */
const TOWN_CHECK_MS = 10_000;
/** How often the numbers are written down, and how old a scoreboard may be. */
const WRITE_MS = 5000;
const BOARD_MS = 1000;
/** Nothing pressed and nothing turned for this long, and you are back in the town: you hold up a side. */
const AWAY_MS = 3 * 60_000;

type Conn = { id: string; send(name: string, ...args: unknown[]): void };
/** What a connection is here for: to play, to look over a shoulder, or to see them go by in town. */
type Mode = "play" | "close" | "town";
interface Tab {
  conn: Conn;
  userId: number;
  mode: Mode;
}

/** The town as the fight has it: enough for a client to put up the same walls. */
export interface FpsTown {
  houses: HouseAt[];
  props: Solid[];
}
/** What a client gets on coming in, to play or to watch. */
export interface FpsWelcome extends FpsTown {
  now: number;
  roster: FighterInfo[];
  score: Score;
  royale: Royale | null;
  breakout: Breakout | null;
}
export interface FpsEntry extends FpsWelcome {
  bossDamage: BossDamage;
  guns: Loadout;
  owned: GunId[];
  /** The paint worn, and all the paint you own. */
  skins: Skins;
  ownedSkins: number[];
}

function makeVars() {
  return {
    callers: new Map<string, Caller>(),
    tabs: new Map<string, Tab>(),
    arena: null as Arena | null,
    /** Who makes up the numbers; null with `FPS_BOTS=off`. */
    bots: process.env.FPS_BOTS === "off" ? null : new Bots(),
    town: { houses: [], props: [] } as FpsTown,
    /** What `town` was made of, to know when it changed. */
    townKey: "",
    townAt: 0,
    owned: new Map<number, ReadonlySet<GunId>>(),
    /** As of when they came in: one sold since may stay on until they come in again. */
    ownedSkins: new Map<number, ReadonlySet<number>>(),
    entering: new Set<number>(),
    loop: null as Promise<void> | null,
    ticks: 0,
    /** Shots, orbs thrown and orbs burst since the ones who only pass by were last told. */
    passing: { shots: [], orbs: [], popped: [] } as Pick<Tick, "shots" | "orbs" | "popped">,
    inputs: new RateLimiter(INPUTS_PER_S, 1000),
    changes: new RateLimiter(CHANGES_PER_MIN, 60_000),
    tally: new Tally(),
    wroteAt: 0,
    /** The last of a Battle Royale the town was told, as it was sent. */
    told: "null",
    /** And of a breakout. */
    toldBreakout: "null",
    /** The scoreboard, for everyone who has Tab down at the same time. */
    board: new Memo<string, BoardRow[]>({ ttlMs: BOARD_MS, max: 1 }),
    ctx: null as Ctx | null,
  };
}
type Vars = ReturnType<typeof makeVars>;
interface Ctx {
  client: () => Parameters<typeof main>[0];
  signal: AbortSignal;
  db: TxSql;
}

export const arena = actor({
  db: db({ onMigrate: (d) => migrateStats(d) }),
  createVars: () => makeVars(),
  onCreate: (c) => requireMain(c),
  onWake: (c) => {
    c.vars.ctx = { client: () => c.client(), signal: c.abortSignal, db: c.db };
  },
  onSleep: async (c) => {
    await c.vars.loop;
    await c.vars.tally.flush(c.db);
  },
  onConnect: async (c, conn) => {
    const caller = await authenticate(conn.params as ConnParams | undefined, c.client());
    c.vars.callers.set(conn.id, caller);
  },
  onDisconnect: async (c, conn) => {
    const v = c.vars;
    const connId = conn.id;
    v.callers.delete(connId);
    const tab = v.tabs.get(connId);
    v.tabs.delete(connId);
    if (tab?.mode === "play") await goOut(v, tab.userId);
  },
  actions: {
    /** Into the fight, with the guns and skins asked for as far as they are yours. Throws when you are busy elsewhere. */
    enter: async (c, rawWish: unknown, rawSkins?: unknown): Promise<FpsEntry> => {
      const v = c.vars;
      const { conn } = c;
      const connId = conn.id;
      const userId = requireUser(callerFrom(v.callers, connId));
      const now = Date.now();
      if (!v.changes.take(String(userId), now) || v.entering.has(userId))
        throw new UserError("Slow down a little.", { code: "rate_limited" });

      v.entering.add(userId);
      try {
        const { town, world } = main(c.client());
        const kit = await town.fpsKit(userId);
        const place = await world.fpsEnter(userId);
        if ("refused" in place) throw new UserError(place.refused, { code: "busy" });
        // The line went while we asked: nobody is there to play.
        if (!v.callers.has(connId)) {
          await world.fpsLeave(userId, null);
          throw new UserError("You left before you were in.", { code: "gone" });
        }
        const fight = keepTown(v, place.houses, now);
        // A second window takes over from the first.
        for (const [id, t] of v.tabs)
          if (t.userId === userId && t.mode === "play" && id !== connId) {
            t.mode = "close";
            t.conn.send("out", "You are playing in another window.");
          }
        const owned = new Set(kit.guns);
        v.owned.set(userId, owned);
        const guns = loadoutOf(owned, wishOf(rawWish));
        const ownedSkins = new Set(kit.skins);
        v.ownedSkins.set(userId, ownedSkins);
        const skins = skinsOf(ownedSkins, rawSkins);
        fight.leave(userId);
        fight.join({ ...kit.info, skins }, guns, now);
        v.tabs.set(connId, { conn, userId, mode: "play" });
        run(v);
        return {
          ...welcome(v, fight),
          bossDamage: fight.bossDamage(userId),
          guns,
          owned: [...owned],
          skins,
          ownedSkins: kit.skins,
        };
      } finally {
        v.entering.delete(userId);
      }
    },

    /** Out of the fight, and back on your feet in the town where you stood. */
    leave: async (c): Promise<void> => {
      const v = c.vars;
      const connId = c.conn.id;
      const userId = requireUser(callerFrom(v.callers, connId));
      const tab = v.tabs.get(connId);
      if (tab?.mode === "play") tab.mode = "town";
      await goOut(v, userId);
    },

    /** What you did since the last one (`writeBatch`). Called many times a second: nothing here but the work. */
    input: (c, raw: unknown): void => {
      const v = c.vars;
      const tab = v.tabs.get(c.conn.id);
      if (tab?.mode !== "play" || !v.arena) return;
      const now = Date.now();
      if (!v.inputs.take(String(tab.userId), now)) return;
      const batch = readBatch(raw);
      if (batch) v.arena.command(tab.userId, batch, now);
    },

    /** Other guns: in hand from when you next come back. */
    loadout: (c, rawWish: unknown): Loadout | null => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.arena?.players.get(userId);
      if (!p || !v.arena) return null;
      if (!v.changes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      const guns = loadoutOf(v.owned.get(userId) ?? new Set(), wishOf(rawWish));
      // Before the first shot of a life it is still the same life: change at once.
      const isFresh = Date.now() < p.shieldTill;
      const isIn = isFresh || isAtHatch(p.fighter.body, hatchOf(townMap(v.town.houses.map((h) => h.plot))));
      v.arena.arm(userId, guns, isIn);
      return guns;
    },

    /** Other paint: on at once, and everybody sees it. */
    paint: (c, rawSkins: unknown): Skins | null => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.arena?.players.get(userId);
      if (!p || !v.arena) return null;
      if (!v.changes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      const skins = skinsOf(v.ownedSkins.get(userId) ?? new Set(), rawSkins);
      v.arena.introduce({ ...p.info, skins });
      return skins;
    },

    /** At the gun shop's hatch: buys `itemId` with your coins. Answers with your guns and what is left. */
    buy: async (c, itemId: unknown): Promise<{ owned: GunId[]; wallet: Wallet }> => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.arena?.players.get(userId);
      if (!p) throw new UserError("You are not in the fight.", { code: "gone" });
      if (!v.changes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      const hatch = hatchOf(townMap(v.town.houses.map((h) => h.plot)));
      // Lying in the grass waiting to get up, you may as well shop.
      if (p.alive && !isAtHatch(p.fighter.body, hatch))
        throw new UserError("Come to the hatch at Arsenalet to buy that.", { code: "not_in_shop" });
      const { town } = main(c.client());
      const wallet = await town.fpsBuy(userId, itemId);
      const owned = GUN_IDS.filter((id) => wallet.owned.includes(gunItem(id)));
      v.owned.set(userId, new Set(owned));
      return { owned, wallet };
    },

    /** You have put something else on: the others see it too. */
    dress: async (c): Promise<void> => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      if (!v.arena?.players.has(userId) || !v.changes.take(String(userId), Date.now())) return;
      const { town } = main(c.client());
      const { info } = await town.fpsKit(userId);
      // Other clothes, the same paint: as it is now, not as it was before we asked.
      const skins = v.arena.players.get(userId)?.info.skins ?? {};
      v.arena.introduce({ ...info, skins });
    },

    /** Look on: over somebody's shoulder (`close`), or as they go by in town. */
    watch: (c, rawMode: unknown): FpsWelcome | null => {
      const v = c.vars;
      const { conn } = c;
      const connId = conn.id;
      const userId = requireUser(callerFrom(v.callers, connId));
      const mode: Mode = rawMode === "close" ? "close" : "town";
      const tab = v.tabs.get(connId);
      if (tab?.mode === "play") return null;
      v.tabs.set(connId, { conn, userId, mode });
      return v.arena ? welcome(v, v.arena) : null;
    },

    unwatch: (c): void => {
      const connId = c.conn.id;
      const tab = c.vars.tabs.get(connId);
      if (tab && tab.mode !== "play") c.vars.tabs.delete(connId);
    },

    /**
     * Calls a Battle Royale: whoever is in the shooter when its time is up is in it. Only from inside, so whoever calls
     * one is there. False when there is one already.
     */
    royale: async (c): Promise<boolean> => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.arena?.players.get(userId);
      if (!p || !v.arena) throw new UserError("Come and play first.", { code: "gone" });
      if (!v.changes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      return v.arena.callRoyale(userId, Date.now());
    },

    /**
     * Opens the gate: this week's raid boss comes out into the town, and whoever is in the shooter fights it. Only
     * from inside, like a Battle Royale, and false when either is coming or on already.
     */
    breakout: async (c): Promise<boolean> => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const fight = v.arena;
      if (!fight?.players.has(userId)) throw new UserError("Come and play first.", { code: "gone" });
      if (!v.changes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      if (fight.breakout || fight.royale) return false;
      const wait = fight.breakoutRest(Date.now());
      if (wait > 0)
        throw new UserError(`The gate holds a while yet. Try again in ${Math.ceil(wait / 60_000)} min.`, {
          code: "resting",
        });
      const standing = await main(c.client()).town.fpsRaid();
      const gate = gateOf(townMap(v.town.houses.map((h) => h.plot)));
      // They may have walked off while we asked. Whether something else was called meanwhile, the arena knows.
      if (!gate || !fight.players.has(userId)) return false;
      return fight.callBreakout(userId, standing, Date.now(), gate);
    },

    /** Today's players, best first, and what each has done in all. */
    board: async (c): Promise<BoardRow[]> => {
      requireUser(callerFrom(c.vars.callers, c.conn.id));
      const { tally, arena: fight, board } = c.vars;
      const day = dayKey(Date.now());
      return board.get(day, async () => {
        const here = fight?.people.map((p) => p.info.id) ?? [];
        const standings = await tally.standings(c.db, day, here);
        const faces = await main(c.client()).town.fpsFaces(standings.map((s) => s.id));
        return standings
          .flatMap((s) => {
            const face = faces.find((f) => f.id === s.id);
            return face ? [{ ...s, ...face }] : [];
          })
          .sort(byToday);
      });
    },

    /** From `town`: an account is gone, and what it did here with it. */
    forget: async (c, userId: number): Promise<void> => {
      requireInternal(callerFrom(c.vars.callers, c.conn.id));
      await c.vars.tally.forget(c.db, userId);
      c.vars.board.clear();
    },

    /** The world has them somewhere else now (a game began): they are out of here. */
    drop: async (c, userId: number): Promise<void> => {
      requireInternal(callerFrom(c.vars.callers, c.conn.id));
      const v = c.vars;
      v.arena?.leave(userId);
      for (const t of v.tabs.values())
        if (t.userId === userId && t.mode === "play") {
          t.mode = "town";
          t.conn.send("out", "Your game is starting.");
        }
    },
  },
});

const wishOf = (raw: unknown): GunId[] =>
  Array.isArray(raw) ? raw.slice(0, GUN_IDS.length).filter(isGunId) : [];

const welcome = (v: Vars, fight: Arena): FpsWelcome => ({
  ...v.town,
  now: Date.now(),
  roster: fight.roster(),
  score: fight.score,
  royale: fight.royale,
  breakout: fight.breakout,
});

/** Out of the arena, and told to the world, which puts them back on their feet. */
async function goOut(v: Vars, userId: number): Promise<void> {
  const p = v.arena?.leave(userId);
  v.owned.delete(userId);
  v.ownedSkins.delete(userId);
  if (!p || !v.ctx) return;
  const { x, z } = p.fighter.body;
  await main(v.ctx.client())
    .world.fpsLeave(userId, [Math.floor(x), Math.floor(z)])
    .catch((err) => console.warn(`[arena] ${userId} leaving: ${String(err)}`));
}

/** The arena for the town as it stands: made with the first one in, its walls moved when the town's have. */
function keepTown(v: Vars, houses: HouseAt[], now: number): Arena {
  v.townAt = now;
  const props = propSolids(now, festiveNow(now));
  const key = JSON.stringify([houses, props]);
  if (v.arena && key === v.townKey) return v.arena;
  v.townKey = key;
  v.town = { houses, props };
  const map = townMap(houses.map((h) => h.plot));
  const solids: Solids = townSolids(map, houses, props);
  const spots = spawnSpots(map, solids);
  if (!v.arena) v.arena = new Arena(solids, spots, now);
  else {
    v.arena.rebuild(solids, spots);
    tell(v, "town", v.town);
  }
  return v.arena;
}

/** To everyone who plays or looks on. */
function tell(v: Vars, event: string, payload: unknown): void {
  for (const t of v.tabs.values()) t.conn.send(event, payload);
}

/** Starts the clock, if it isn't running: it stops by itself when the last one is out. */
function run(v: Vars): void {
  const { ctx } = v;
  if (v.loop || !ctx) return;
  v.loop = background("arena", async () => {
    while (v.arena && v.arena.players.size > 0 && (await waitForTick(ctx.signal, SEND_MS))) {
      const now = Date.now();
      send(v, v.bots ? v.bots.tick(v.arena, now) : v.arena.tick(now));
      if (++v.ticks % 30 === 0) sweep(v, ctx, now);
    }
    // One more, empty: whoever is watching sees the last one go.
    if (v.arena && !ctx.signal.aborted) {
      send(v, v.arena.tick(Date.now()), true);
      tellTown(v);
    }
    await v.tally.flush(ctx.db);
  }).finally(() => {
    v.loop = null;
    // Somebody came in while it was stopping.
    if (v.arena && v.arena.players.size > 0 && !ctx.signal.aborted) run(v);
  });
}

/** About once a second: who has fallen asleep at the keys, and whether the town is still the same. */
function sweep(v: Vars, ctx: Ctx, now: number): void {
  for (const p of v.arena?.people ?? []) {
    // Looking on after a Battle Royale took them, there is nothing to press.
    if (now - p.stirredAt < AWAY_MS || (v.arena?.isRoyale && !p.alive)) continue;
    const { id } = p.info;
    for (const t of v.tabs.values())
      if (t.userId === id && t.mode === "play") {
        t.mode = "town";
        t.conn.send("out", "You stood still for a while, so you are back in the town.");
      }
    void goOut(v, id);
  }
  if (now - v.wroteAt > WRITE_MS) {
    v.wroteAt = now;
    void v.tally.flush(ctx.db).catch((err) => console.warn(`[arena] the scores: ${String(err)}`));
  }
  if (now - v.townAt < TOWN_CHECK_MS) return;
  v.townAt = now;
  void main(ctx.client())
    .world.fpsTown()
    .then((houses) => {
      if (v.arena) keepTown(v, houses, Date.now());
    })
    .catch((err) => console.warn(`[arena] the town: ${String(err)}`));
}

/** The whole town hears that a Battle Royale is coming, how many are left in it, and that it is over. */
function tellTown(v: Vars): void {
  const r = v.arena?.royale;
  const news: RoyaleNews | null = r
    ? {
        phase: r.phase,
        by:
          v.arena?.players.get(r.phase === "over" && r.winner !== null ? r.winner : r.by)?.info.name ??
          "Somebody",
        startsAt: r.startsAt,
        alive: r.alive,
      }
    : null;
  const said = JSON.stringify(news);
  if (!v.ctx || said === v.told) return;
  v.told = said;
  void main(v.ctx.client())
    .world.fpsRoyale(news)
    .catch((err) => console.warn(`[arena] the royale: ${String(err)}`));
}

/** The whole town hears that a boss is coming, that it is out, and how that went. */
function tellBreakout(v: Vars): void {
  const b = v.arena?.breakout;
  const news: BreakoutNews | null = b
    ? {
        phase: b.phase,
        by: v.arena?.players.get(b.by)?.info.name ?? "Somebody",
        boss: b.boss,
        name: b.name,
        emoji: b.emoji,
        startsAt: b.startsAt,
        won: b.won,
      }
    : null;
  const said = JSON.stringify(news);
  if (!v.ctx || said === v.toldBreakout) return;
  v.toldBreakout = said;
  void main(v.ctx.client())
    .world.fpsBreakout(news)
    .catch((err) => console.warn(`[arena] the breakout: ${String(err)}`));
}

/**
 * A breakout is over: `town` takes what was done to the boss off it in the raid, and pays whoever drove it back.
 * Everybody still here is told what it did in the raid.
 */
function settleFight(v: Vars, tally: BossTally, felled: number[], day: string): void {
  if (!v.ctx || tally.length === 0) return;
  void main(v.ctx.client())
    .town.fpsFought(tally, felled, day)
    .then((dent) => dent && v.arena?.dent(dent))
    .catch((err) => console.warn(`[arena] the end of a breakout: ${String(err)}`));
}

/** What a tick did for anybody's numbers. Only what is between people counts: against bots it is practice. */
function count(v: Vars, out: Outcome, now: number): void {
  if (out.kills.length === 0 && !out.won && out.crowned === null && !out.fought) return;
  const day = dayKey(now);
  for (const k of out.kills) {
    if (isBot(k.victim) || (k.killer !== null && isBot(k.killer))) continue;
    if (k.killer !== null) v.tally.add(day, k.killer, { kills: 1, heads: k.head ? 1 : 0 });
    v.tally.add(day, k.victim, { deaths: 1 });
  }
  for (const id of out.won ?? []) v.tally.add(day, id, { wins: 1 });
  if (out.crowned !== null) v.tally.add(day, out.crowned, { royales: 1 });
  for (const id of out.felled ?? []) v.tally.add(day, id, { bosses: 1 });
  if (out.fought) settleFight(v, out.fought, out.felled ?? [], day);
}

function send(v: Vars, out: Outcome, last = false): void {
  const { tick } = out;
  count(v, out, tick.t);
  if (out.royaleChanged) tellTown(v);
  if (out.breakoutChanged) tellBreakout(v);
  const wire = writeTick(tick);
  v.passing.shots.push(...tick.shots);
  v.passing.orbs.push(...tick.orbs);
  v.passing.popped.push(...tick.popped);
  const isTownsTurn = last || v.ticks % TOWN_EVERY === 0;
  const passing = isTownsTurn ? writeTick({ ...tick, ...v.passing }) : "";
  if (isTownsTurn) v.passing = { shots: [], orbs: [], popped: [] };

  const truths = new Map(out.truths);
  // Your own guess is seldom wrong, so the word on it comes every other tick, or at once when you were hit or died.
  const isTruthsTurn = v.ticks % 2 === 0;
  const struck = new Set([...out.hurts.map(([id]) => id), ...out.kills.map((k) => k.victim)]);
  const roster = out.rosterChanged ? (v.arena?.roster() ?? []) : null;
  for (const t of v.tabs.values()) {
    const { conn, mode, userId } = t;
    if (mode === "town") {
      if (isTownsTurn) conn.send("tick", passing);
    } else if (mode === "play" && (isTruthsTurn || struck.has(userId) || out.rosterChanged))
      // In one message: it is the messages that cost the server, not what is in them.
      conn.send("tick", wire, truths.get(userId));
    else conn.send("tick", wire);
    if (roster) conn.send("roster", roster);
    if (out.royaleChanged) conn.send("royale", v.arena?.royale ?? null);
    if (out.breakoutChanged) conn.send("breakout", v.arena?.breakout ?? null);
    if (mode === "town") continue;
    if (out.scoreChanged) conn.send("score", v.arena?.score);
    for (const k of out.kills) conn.send("kill", k);
    if (mode !== "play") continue;
    for (const [id, hit] of out.hits) if (id === userId) conn.send("hit", hit);
    for (const [id, hurt] of out.hurts) if (id === userId) conn.send("hurt", hurt);
  }
}
