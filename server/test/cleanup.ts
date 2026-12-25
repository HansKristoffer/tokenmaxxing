import { afterAll, afterEach, setDefaultTimeout } from "bun:test";

// The tests' limit (bunfig.toml can't set it): on CI an engine can stall an actor call for 30 s. It holds for
// every file with `--parallel` (`bun run test`), but only for the first of several files without it: give
// those `--parallel` or `--timeout` too.
setDefaultTimeout(60_000);

/**
 * Run once the test process is done with its server (`bun test` never fires process "exit"): after
 * the whole run, or after each file with `--parallel`, which gives every file a fresh module registry.
 */
export const atExit: (() => Promise<void> | void)[] = [];

/** Run after every test, in every file (a preload's hooks are global). */
export const afterEveryTest: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const f of afterEveryTest) await f();
});

// Last in, first out: a server goes before the data dir it was started on.
afterAll(async () => {
  for (const f of atExit.splice(0).reverse()) await f();
});
