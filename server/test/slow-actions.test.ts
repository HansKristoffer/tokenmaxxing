import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { logSlowActions } from "../src/slow-actions.ts";

afterEach(() => mock.restore());

test("an action that takes too long is logged with its actor and key, even when it fails", async () => {
  let clock = 0;
  spyOn(performance, "now").mockImplementation(() => clock);
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const definition = {
    config: {
      actions: {
        quick: (_c: unknown, n: number) => {
          clock += 4_999;
          return n + 1;
        },
        slow: async (_c: unknown, n: number) => {
          clock += 6_000;
          return n * 2;
        },
        broken: async () => {
          clock += 6_000;
          throw new Error("nope");
        },
      } as Record<string, unknown>,
    },
  };
  logSlowActions("player", definition);
  const { quick, slow, broken } = definition.config.actions as Record<
    string,
    (c: unknown, ...args: unknown[]) => unknown
  >;
  const c = { key: ["1"] };
  expect(quick!(c, 1)).toBe(2);
  expect(await slow!(c, 2)).toBe(4);
  await expect(broken!(c)).rejects.toThrow("nope");
  await Promise.resolve();
  expect(warn.mock.calls.map(([line]) => line)).toEqual([
    "[slow] player[1].slow 6000 ms",
    "[slow] player[1].broken 6000 ms (failed)",
  ]);
});
