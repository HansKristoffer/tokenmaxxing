import { afterAll, afterEach, setDefaultTimeout } from "bun:test";

// Every test's limit, in every file and for a bare `bun test <file>` too (bunfig.toml can't set it): on CI an
// engine can stall an actor call for 30 s.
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

afterAll(async () => {
  await Promise.all(atExit.splice(0).map((f) => f()));
});
