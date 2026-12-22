import { expect, test } from "bun:test";
import type * as THREE from "three";
import { Model, ticks } from "../src/render3d/kit/kit.ts";
import { bakeStatic } from "../src/render3d/perf/bake.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

test("what moves as one is one draw, however it turns and wherever its parts sit round its middle", () => {
  const pond = new Model();
  const duck = new Model();
  duck.userData.rigid = true;
  for (const x of [-0.3, 0.3])
    for (const z of [-0.3, 0.3]) duck.box([0.1, 0.1, 0.1], x > 0 ? "#a98357" : "#866440", [x, 0, z]);
  pond.add(duck);
  // It swims in circles, rocking: its parts' places relative to it come out of the matrices a rounding error apart.
  const swim = (t: number) => {
    duck.position.set(Math.sin(t) * 47.3, 0.1, Math.cos(t) * 35.1);
    duck.rotation.set(Math.sin(t * 1.7) * 0.03, t * 0.77, Math.cos(t * 2.3) * 0.02);
  };
  ticks.push(swim);
  try {
    bakeStatic(pond);
    const drawn: THREE.Mesh[] = [];
    duck.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh && o.layers.mask !== 0) drawn.push(o as THREE.Mesh);
    });
    expect(drawn.map((m) => m.name.split(":")[0])).toEqual(["baked"]);
  } finally {
    ticks.splice(ticks.indexOf(swim), 1);
  }
});
