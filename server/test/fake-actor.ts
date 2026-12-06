/** For tests that call an actor's hooks and actions in this process, with a context built by hand. */

/** A connection and the `vars.callers` that says who it is, as `onConnect` leaves them. */
export function connOf(caller: object) {
  const id = "conn";
  return { conn: { id, send: (): void => {} }, callers: new Map([[id, caller]]) };
}

/** `vars.kept` for a context whose `vars.state` the test holds itself: nothing is written. */
export const unsaved = { save: async (): Promise<void> => {} };

/** A new `town`'s `c.vars`, as its `createVars` makes them. */
export async function townVars(): Promise<Record<string, unknown>> {
  const { town } = await import("../src/actors/town.ts");
  return (town.config as unknown as { createVars: () => Record<string, unknown> }).createVars();
}

/**
 * A new `world`'s `c.vars`, as its `createVars` makes them over a database with nothing kept, with `state`
 * over a new world's.
 */
export async function worldVars(state: object = {}): Promise<Record<string, unknown>> {
  const { world } = await import("../src/actors/world.ts");
  const empty = { execute: async () => [], transaction: (fn: (tx: unknown) => unknown) => fn(empty) };
  const vars = await (
    world.config as unknown as { createVars: (c: object) => Promise<Record<string, unknown>> }
  ).createVars({ db: empty });
  return { ...vars, state: { ...(vars.state as object), ...state } };
}
