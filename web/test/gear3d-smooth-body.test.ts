import { expect, test } from "bun:test";
import { smoothFit } from "../src/render3d/people/gear3dSmoothBody.ts";

test("a fit exists for the grown, chibi, animal and bot bodies and scales stay positive", () => {
  for (const [style, human] of [
    ["grown", true],
    ["chibi", true],
    ["animal", true],
    ["bot", true],
  ] as const) {
    const f = smoothFit(style, human, 1)!;
    expect(f).not.toBeNull();
    for (const v of [...f.torso, ...f.arm, f.back]) expect(v).toBeGreaterThan(0);
  }
  expect(smoothFit("grown", false)).toBeNull();
  expect(smoothFit("animal", false)).toBeNull();
  expect(smoothFit("voxel", true)).toBeNull();
});
