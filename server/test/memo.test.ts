import { expect, test } from "bun:test";
import { Memo } from "../src/actors/shared.ts";

test("a memo shares one promise until it ages, its stamp changes, or it fails", async () => {
  let made = 0;
  const make = async () => ++made;
  const memo = new Memo<string, number>({ ttlMs: 1_000 });
  expect(await memo.get("a", make, 0, "mon")).toBe(1);
  expect(await memo.get("a", make, 999, "mon")).toBe(1);
  expect(await memo.get("a", make, 1_000, "mon")).toBe(2);
  expect(await memo.get("a", make, 1_001, "tue")).toBe(3);
  await expect(memo.get("b", () => Promise.reject(new Error("down")), 0)).rejects.toThrow("down");
  expect(await memo.get("b", make, 0)).toBe(4);
});

test("a memo forgets what `keep` refuses, and drops everything at `max`", async () => {
  const memo = new Memo<number, number>({ max: 2, keep: (n) => n > 0 });
  await memo.get(1, async () => 0);
  expect(await memo.get(1, async () => 5)).toBe(5);
  await memo.get(2, async () => 6);
  await memo.get(3, async () => 7);
  expect(memo.peek(1)).toBeUndefined();
  expect(await memo.peek(3)).toBe(7);
});
