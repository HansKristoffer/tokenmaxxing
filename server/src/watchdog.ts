/**
 * The server's own liveness watchdog: pure parts. `main.ts` probes an actor every
 * `HEALTH_INTERVAL_MS` and exits (so the host restarts it) when probes keep failing.
 */

import { envInt } from "./config.ts";

export type WatchdogConfig = {
  /** Time between probes. */
  intervalMs: number;
  /** How long one probe may take before it counts as failed. */
  timeoutMs: number;
  /** This many probes in a row must fail... */
  failures: number;
  /** ...and the first of them must be at least this long ago, before the server exits. */
  windowMs: number;
};

/**
 * Defaults are for production: a probe gets 20 s (an actor call is ~10 ms when the machine is idle),
 * and it takes 5 failed probes spanning at least 2 minutes to give up.
 *
 * | Var | Default | |
 * |---|---|---|
 * | `HEALTH_INTERVAL_MS` | 30000 | time between probes |
 * | `HEALTH_TIMEOUT_MS` | 20000 | one probe's patience |
 * | `HEALTH_FAILURES` | 5 | failed probes in a row before exiting |
 * | `HEALTH_WINDOW_MS` | 120000 | ...which must also span this long |
 */
export function watchdogConfig(env: Record<string, string | undefined>): WatchdogConfig {
  return {
    intervalMs: envInt(env, "HEALTH_INTERVAL_MS", 30_000, 10),
    timeoutMs: envInt(env, "HEALTH_TIMEOUT_MS", 20_000, 10),
    failures: envInt(env, "HEALTH_FAILURES", 5),
    windowMs: envInt(env, "HEALTH_WINDOW_MS", 120_000, 0),
  };
}

/**
 * Counts consecutive failed probes. `record` says whether it's time to give up: `failures` in a
 * row, the first at least `windowMs` ago. One success starts over, so a slow patch never adds up.
 */
export function failureWindow({ failures, windowMs }: Pick<WatchdogConfig, "failures" | "windowMs">) {
  let count = 0;
  let first = 0;
  return {
    record(ok: boolean, now: number): boolean {
      if (ok) {
        count = 0;
        return false;
      }
      count += 1;
      if (count === 1) first = now;
      return count >= failures && now - first >= windowMs;
    },
    get streak() {
      return count;
    },
  };
}

// A second of lag is well past what a loop that is keeping up shows, so it marks a busy machine.
const LOOP_LAG_MS = 1_000;

/**
 * What a failed probe most likely means, for the log: with the event loop itself lagging, the
 * probe was starved with everything else (a busy machine); with the loop fine, the engine or the
 * actor isn't answering.
 */
export function diagnose(failure: string, loopLagMs: number): string {
  const where =
    loopLagMs >= LOOP_LAG_MS
      ? `event loop lagging ${Math.round(loopLagMs)} ms (busy machine?)`
      : "event loop fine";
  return `actor probe failed: ${failure}; ${where}`;
}
