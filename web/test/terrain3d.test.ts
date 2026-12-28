import { expect, test } from "bun:test";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

const { isPond } = await import("@tokenmaxxing/core/district.ts");
const { townMap } = await import("@tokenmaxxing/core/maps.ts");
const { BEACH_ENDS, PLANKS, SEA } = await import("@tokenmaxxing/core/old-town.ts");
const { MARGIN } = await import("../src/render3d/town/ground3d.ts");
const { Island, TURF_ENDS, WATER_LEVEL } = await import("../src/render3d/town/terrain3d.ts");
const { growPlants, plant } = await import("../src/render3d/town/foliage3d.ts");
const { sow } = await import("../src/render3d/town/grass3d.ts");
const { seasonLook, pinnedDay } = await import("@tokenmaxxing/core/seasons.ts");

const map = townMap([]);
const island = new Island(map);
const middleOf = (x: number, y: number): [number, number] => [
  x - map.x0 + MARGIN + 0.5,
  y - map.y0 + MARGIN + 0.5,
];

test("everywhere a player can stand is flat dry ground at height 0", () => {
  for (let y = map.y0; y < map.y0 + map.height; y++)
    for (let x = map.x0; x < map.x0 + map.width; x++) {
      if (!map.walkable(x, y) && !map.kind(x, y).portal) continue;
      const [wx, wz] = middleOf(x, y);
      // The harbour's boards stand out over the sea, and a jetty's or a bridge's over a pond. The rest is the ground.
      if (map.at(x, y) === PLANKS && y > BEACH_ENDS) continue;
      const isWet = island.ponds.some((p) => p.tiles.some(([a, b]) => a === x && b === y));
      if (!isWet) expect(island.height(wx, wz), `${x},${y}`).toBe(0);
      expect(island.shore(wx, wz)).toBeGreaterThan(TURF_ENDS);
    }
});

test("every pond is dug under the water's level, and the island falls away into the sea all round", () => {
  expect(island.ponds.length).toBeGreaterThan(1);
  for (const { tiles, box } of island.ponds) {
    const deepest = Math.min(...tiles.map(([x, y]) => island.height(...middleOf(x, y))));
    expect(deepest).toBeLessThan(WATER_LEVEL - 0.2);
    for (const [x, y] of tiles) {
      const [wx, wz] = middleOf(x, y);
      expect(wx > box.x && wx < box.z && wz > box.y && wz < box.w).toBe(true);
    }
  }
  // The square's own is the first of them, and no open water is left out.
  expect(island.ponds[0]!.tiles.some(([x, y]) => isPond(x, y))).toBe(false);
  const dug = new Set(island.ponds.flatMap((p) => p.tiles.map((t) => t.join(","))));
  for (const t of map.find("~")) expect(dug.has(t.join(",")), `${t}`).toBe(true);
  for (const s of island.spots(2, () => -4)) expect(island.height(s.x, s.z)).toBeLessThan(WATER_LEVEL - 0.5);
});

test("the south coast is where the map has it: sea a few tiles past the sand, however far out the map goes", () => {
  for (const [x, y] of map.find(SEA)) {
    if (y < BEACH_ENDS + 4) continue;
    expect(island.height(...middleOf(x, y)), `${x},${y}`).toBeLessThan(WATER_LEVEL);
  }
});

test("the ground faces up everywhere: no triangle is inside out", () => {
  const g = island.geometry();
  const p = g.getAttribute("position");
  const at = g.index!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let down = 0;
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(p, at.getX(i));
    b.fromBufferAttribute(p, at.getX(i + 1)).sub(a);
    c.fromBufferAttribute(p, at.getX(i + 2)).sub(a);
    if (b.cross(c).y < -1e-9) down++;
  }
  expect(down).toBe(0);
});

test("every plant marked in a model is drawn once, where its marker stands", () => {
  const root = new THREE.Group();
  const garden = new THREE.Group();
  garden.position.set(10, 0, 20);
  for (let i = 0; i < 5; i++) {
    const p = plant(i % 2 ? "bush" : "oak", i, 1);
    p.position.set(i, 0, 0);
    garden.add(p);
  }
  root.add(garden);
  const group = growPlants(root, seasonLook(pinnedDay("summer")!));
  const at = new THREE.Matrix4();
  const drawn: string[] = [];
  group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, at);
      const p = new THREE.Vector3().setFromMatrixPosition(at);
      drawn.push(`${p.x},${p.z}`);
    }
  });
  expect(drawn.sort()).toEqual(["10,20", "11,20", "12,20", "13,20", "14,20"]);
});

test("no grass grows on a path, in a building or on the paving", () => {
  // On a lawn in the north-west, away from the pond (its reeds are none of a house's business).
  const house = [5, 5, 9, 8] as const;
  const path = (x: number, z: number) => (x > 30 && x < 32 && z > 5 && z < 14 ? 1 : 0);
  const grass = sow(island, seasonLook(pinnedDay("summer")!), path, () => 0, [house]);
  let blades = 0;
  grass.traverse((o) => {
    const at = (o as THREE.Mesh).geometry?.getAttribute("aAt");
    if (!at) return;
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      blades++;
      expect(x > house[0] && x < house[2] && z > house[1] && z < house[3]).toBe(false);
      expect(path(x, z)).toBe(0);
      expect(map.at(Math.floor(x) + map.x0 - MARGIN, Math.floor(z) + map.y0 - MARGIN)).not.toBe(":");
    }
  });
  expect(blades).toBeGreaterThan(10_000);
});
