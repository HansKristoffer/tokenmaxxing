import { expect, test } from "bun:test";
import { mondayOf } from "../src/range.ts";

test("mondayOf starts the week on Monday", () => {
  expect(mondayOf("2026-10-19")).toBe("2026-10-19");
  expect(mondayOf("2026-10-22")).toBe("2026-10-19");
  expect(mondayOf("2026-10-25")).toBe("2026-10-19");
  expect(mondayOf("2026-10-26")).toBe("2026-10-26");
  expect(mondayOf("2026-01-01")).toBe("2025-12-29");
});
