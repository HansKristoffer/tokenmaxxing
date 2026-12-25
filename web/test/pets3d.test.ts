import { expect, test } from "bun:test";
import * as THREE from "three";
import { TINY_PX, view } from "../src/render3d/perf/freeze.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { Grid } from "../src/render3d/pets/petvox.ts";

installHeadlessGlobals();
const { petFrom2D } = await import("../src/render3d/pets/pets3d.ts");
type Pet = ReturnType<typeof petFrom2D>;

/** What `Pet3D` poses: the body, and the rig's head and eyes. */
const partsOf = (pet: Pet) =>
  pet as unknown as { body: THREE.Group; rig: { head: THREE.Group; eyes: THREE.Mesh[] } };

/** Poses `pet` at 30 frames a second from `from` to `to` seconds, calling `each` after every frame. */
const run = (pet: Pet, from: number, to: number, each: () => void = () => {}) => {
  view.sees = () => true;
  for (let t = from; t < to; t += 1 / 30) {
    pet.update(t);
    each();
  }
};

test("a box is the same with its corners in either order", () => {
  const cells = (g: Grid) => [...g.cells.keys()].sort((a, b) => a - b);
  const box = cells(new Grid().box(-3, -2, 1, 4, 0, 2, "#ffffff"));
  expect(box).toHaveLength(24);
  expect(cells(new Grid().box(-2, -3, 4, 1, 2, 0, "#ffffff"))).toEqual(box);
});

test("sitting settles a pet and sleep stops its hops and pecks", () => {
  for (const species of ["koi", "roedkaelk", "graaspurv", "snehare", "pindsvin", "orangutan", "maneki"]) {
    const pet = petFrom2D(species);
    const { body, rig } = partsOf(pet);
    for (const [pose, settled] of [
      ["sit", -0.07],
      ["sleep", -0.04],
    ] as const) {
      pet.pose = pose;
      run(pet, 0, 3);
      run(pet, 3, 8, () => expect(body.position.y, `${species} ${pose}`).toBeCloseTo(settled, 1.5));
    }
    expect(rig.head.rotation.x, `${species} lays its head down`).toBeCloseTo(0.6, 2);
    expect(body.scale.y, `${species} lies flat`).toBeLessThan(0.76);
    pet.dispose();
  }
});

test("a sleeping Marcipangris keeps both eyes shut", () => {
  const pet = petFrom2D("marcipangris");
  pet.pose = "sleep";
  run(pet, 0, 2);
  run(pet, 2, 8, () => {
    for (const eye of partsOf(pet).rig.eyes) expect(eye.scale.y).toBeLessThan(0.2);
  });
  pet.dispose();
});

test("a pet a few pixels tall, or past the crowd size, is drawn as a few meshes", () => {
  const drawn = (pet: Pet) => {
    let n = 0;
    pet.root.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) n++;
    });
    return n;
  };
  const near = view.pxPerUnit;
  try {
    for (const crowd of [false, true]) {
      const pet = petFrom2D("cat");
      new THREE.Scene().add(pet.root);
      view.pxPerUnit = 100;
      run(pet, 0, 1.5);
      const moving = drawn(pet);
      if (crowd) pet.root.userData.lod = 1;
      else view.pxPerUnit = TINY_PX;
      run(pet, 1.5, 3);
      expect(drawn(pet)).toBeLessThan(moving / 2);
      pet.root.userData.lod = 0;
      view.pxPerUnit = 100;
      run(pet, 3, 3.1);
      expect(drawn(pet)).toBe(moving);
      pet.dispose();
    }
  } finally {
    view.pxPerUnit = near;
  }
});

test("a pet past the crowd size sits all the way down before it is drawn frozen", () => {
  const pet = petFrom2D("koi");
  new THREE.Scene().add(pet.root);
  pet.root.userData.lod = 1;
  // It sits just before it would freeze standing, on a screen too fast for the rest to cover the way down.
  view.sees = () => true;
  for (let i = 0; i < 400; i++) {
    pet.pose = i < 20 ? "stand" : "sit";
    pet.update(i / 144);
  }
  expect(partsOf(pet).body.position.y).toBeCloseTo(-0.07, 2);
  pet.dispose();
});
