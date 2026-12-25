import { expect, test } from "bun:test";
import { pinnedDay, seasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

const { seasonalTree } = await import("../src/render3d/town/props.ts");
const { FallingLeaves } = await import("../src/render3d/town/leaves3d.ts");

const look = (pin: string) => seasonLook(pinnedDay(pin)!);
/** Each mesh's shape and colour, in order. */
const parts = (m: THREE.Object3D) => {
  const out: string[] = [];
  m.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh)
      out.push(`${mesh.geometry.type}:${(mesh.material as THREE.MeshToonMaterial).color.getHexString()}`);
  });
  return out;
};
/** The colour of each lobe of leaves. */
const lobes = (m: THREE.Object3D) =>
  parts(m).flatMap((p) => (p.startsWith("SphereGeometry:") ? `#${p.split(":")[1]}` : []));
const GREENS = {
  round: ["#398d59", "#57a858", "#89bd58"],
  oak: ["#246c51", "#368856", "#62a84e"],
};
const PINKS = ["#e889b2", "#f2a6c8", "#f7bfd8"];

test("in high summer every lobe is there, in the tree's three greens", () => {
  for (const seed of [1, 2, 3]) {
    const round = lobes(seasonalTree("round", seed, 1, look("summer")));
    const oak = lobes(seasonalTree("oak", seed, 1.2, look("summer")));
    expect([round.length, oak.length]).toEqual([9, 13]);
    expect([...new Set(round)].sort()).toEqual(GREENS.round);
    expect([...new Set(oak)].sort()).toEqual(GREENS.oak);
  }
});

test("broadleaves go bare in winter and pines stay green", () => {
  const bare = seasonalTree("round", 4, 1, look("winter"));
  expect(lobes(bare)).toHaveLength(0);
  expect(parts(bare).length).toBeGreaterThan(4);
  expect(parts(seasonalTree("pine", 4, 1, look("winter")))).toEqual(
    parts(seasonalTree("pine", 4, 1, look("summer"))),
  );
});

test("leaves turn and thin a lobe at a time through the autumn", () => {
  const counts = ["09-25", "10-20", "11-05", "11-20", "12-01"].map(
    (d) => lobes(seasonalTree("oak", 9, 1, look(d))).length,
  );
  for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeLessThanOrEqual(counts[i - 1]!);
  expect(counts[0]).toBe(13);
  expect(counts.at(-1)).toBe(0);
  // Late October: most of what's left has turned.
  const now = lobes(seasonalTree("round", 5, 1, look("autumn")));
  expect(now.filter((c) => !GREENS.round.includes(c)).length).toBeGreaterThan(now.length / 2);
});

test("cherries blossom in spring; the others don't", () => {
  const pink = (kind: "cherry" | "round") =>
    lobes(seasonalTree(kind, 6, 1, look("spring"))).some((c) => PINKS.includes(c));
  expect(pink("cherry")).toBe(true);
  expect(pink("round")).toBe(false);
});

test("falling leaves: only in the season, near you, and never more than the cap", () => {
  const crowns = Array.from({ length: 40 }, (_, i) => [i % 8, 1.4, Math.floor(i / 8)] as const);
  const leaves = new FallingLeaves(crowns);
  const mesh = leaves.group.children[0] as THREE.InstancedMesh;
  const calm = new THREE.Vector2();
  for (let f = 0; f < 600; f++) leaves.update(1 / 60, f / 60, 1, 1, calm, 4, 2);
  expect(mesh.count).toBeGreaterThan(50);
  expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
  // Far from every tree, none fall; and out of season the ones down are let lie and go.
  for (let f = 0; f < 600; f++) leaves.update(1 / 60, 10 + f / 60, 0, 1, calm, 4, 2);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  for (let f = 0; f < 600; f++) leaves.update(1 / 60, 20 + f / 60, 1, 1, calm, 400, 400);
  expect(mesh.count).toBe(0);
});
