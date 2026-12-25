import { pad2 } from "@tokenmaxxing/core/range.ts";

/** Time left as `m:ss`. Rounds up, unlike `clock` in core's format.ts: it says 0:00 only when time is up. */
export const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
};
