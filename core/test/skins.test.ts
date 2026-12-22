import { expect, test } from "bun:test";
import { SKINS, skinAt, skinsOf } from "../src/skins.ts";

const on = (gun: string, nth = 0) => SKINS.filter((s) => s.gun === gun)[nth]!.index;

test("what is worn is what is wished for, owned and made for that gun, one a gun", () => {
  const [m4, other, pistol] = [on("m4"), on("m4", 1), on("pistol")];
  const owned = new Set([m4, pistol]);
  expect(skinsOf(owned, { m4, pistol })).toEqual({ m4, pistol });
  // Not yours.
  expect(skinsOf(owned, { m4: other })).toEqual({});
  // Yours, on the wrong gun.
  expect(skinsOf(owned, { pistol: m4, m4: pistol })).toEqual({});
});

test("anything else asked for is no paint at all", () => {
  const owned = new Set(SKINS.map((s) => s.index));
  for (const wish of [
    undefined,
    null,
    3,
    "m4",
    [on("m4")],
    { m4: "0" },
    { m4: -1 },
    { m4: 9999 },
    { bfg: 0 },
  ])
    expect(skinsOf(owned, wish)).toEqual({});
  expect(skinAt(null)).toBeUndefined();
  expect(skinAt(SKINS.length)).toBeUndefined();
});
