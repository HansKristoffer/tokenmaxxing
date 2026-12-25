import { expect, test } from "bun:test";
import { CASES } from "@tokenmaxxing/core/cases.ts";
import type * as THREE from "three";
import { buildCaseBox } from "../src/render3d/case-box3d.ts";
import { withTicks } from "../src/render3d/kit/kit.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

test("every case is built in a pose of its animation, so a still picture of it is whole", () => {
  const poses = (model: THREE.Object3D) => {
    model.updateMatrixWorld(true);
    const all: number[][] = [];
    model.traverse((o) => all.push(o.matrixWorld.toArray()));
    return all;
  };
  for (const { id } of CASES)
    for (const open of [false, true]) {
      const { value: model, ticks } = withTicks(() => buildCaseBox(open, id));
      const built = poses(model);
      for (const tick of ticks) tick(0);
      expect(poses(model)).toEqual(built);
    }
});
