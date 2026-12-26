import { expect, test } from "bun:test";
import { dateText } from "../src/hud/format.ts";

test("a moment just after midnight in the town is dated with the town's new day", () => {
  const halfPastMidnight = Date.parse("2026-10-20T22:30:00Z"); // 00:30 in Copenhagen
  expect(dateText(halfPastMidnight, { day: "numeric", month: "short" })).toBe("21 Oct");
});
