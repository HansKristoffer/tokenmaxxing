/** For tests that call an actor's hooks and actions in this process, with a context built by hand. */
import type { Client } from "rivetkit/client";
import type { registry } from "../src/actors/registry.ts";
import { serial, type TxSql } from "../src/actors/shared.ts";

/** A connection and the `vars.callers` that says who it is, as `onConnect` leaves them. */
export function connOf(caller: object) {
  const id = "conn";
  return { conn: { id, send: (): void => {} }, callers: new Map([[id, caller]]) };
}

/** `vars.kept` for a context whose `vars.state` the test holds itself: nothing is written. */
export const unsaved = { save: async (): Promise<void> => {} };

/** An action's context as `caller` calls it, on `db`: `vars` holds the caller and a `serial` beside what is given. */
export function callFrom(caller: object, db?: TxSql, vars: object = {}) {
  const { conn, callers } = connOf(caller);
  return { conn, db, vars: { serial: serial(), ...vars, callers } };
}

type Actor = "town" | "world" | "arcade" | "player" | "match";

/** What `c.client()` gives: each actor answers `get` and `getOrCreate`, whatever the key, with its handle here. */
export function fakeClient(handles: Partial<Record<Actor, object>>): Client<typeof registry> {
  const of = (handle: object = {}) => ({ get: () => handle, getOrCreate: () => handle });
  const actors: Actor[] = ["town", "world", "arcade", "player", "match"];
  return Object.fromEntries(actors.map((a) => [a, of(handles[a])])) as unknown as Client<typeof registry>;
}

/** The client a waking world calls: `town` seeds it with `seed` and has nothing to release or refund. */
export function wakingTown(seed: object = { companies: [], players: [], offices: {}, drops: [], cars: [] }) {
  const town = {
    seed: async () => seed,
    pokerRelease: async () => 0,
    rouletteRefund: async () => 0,
    releaseRaces: async () => 0,
  };
  return fakeClient({ town, world: town, arcade: town });
}

/** A new `town`'s `c.vars`, as its `createVars` makes them. */
export async function townVars(): Promise<Record<string, unknown>> {
  const { town } = await import("../src/actors/town.ts");
  return (town.config as unknown as { createVars: () => Record<string, unknown> }).createVars();
}

/** A database with nothing in it. */
export const EMPTY: TxSql = { execute: async () => [], transaction: (fn) => fn(EMPTY) };

/**
 * A new `world`'s `c.vars`, as its `createVars` makes them over `db` (one with nothing kept unless
 * told otherwise), with `state` over a new world's.
 */
export async function worldVars(state: object = {}, db: TxSql = EMPTY): Promise<Record<string, unknown>> {
  const { world } = await import("../src/actors/world.ts");
  const vars = await (
    world.config as unknown as { createVars: (c: object) => Promise<Record<string, unknown>> }
  ).createVars({ db });
  return { ...vars, state: { ...(vars.state as object), ...state } };
}
