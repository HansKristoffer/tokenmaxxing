import { beforeAll, describe, expect, test } from "bun:test";
import { CAR_MODELS, carModel, onTwoWheels, PAINTS, TOWN_CAR } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { CAR_LINES } from "../src/art/car-lines.ts";
import { type Car3d, type Car3dOptions, type CarPose, car3d } from "../src/render3d/drive/car3d.ts";
import { INSIDE } from "../src/render3d/drive/car3d-skin.ts";
import { setLook } from "../src/render3d/engine/shade.ts";
import { toon } from "../src/render3d/kit/kit.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

/** What has two wheels is built another way, and has tests of its own (`bike3d.test.ts`). */
const CARS = CAR_MODELS.filter((m) => !onTwoWheels(m));
/** Triangles, wheels and all: the most a car has near by, the most they have on average, and the most a lean one has. */
const FULL = 4000;
const ON_AVERAGE = 3050;
const LEAN = 900;
/** How far mirrors, bumpers and plates may stand out of the size the catalogue gives, tiles. */
const PROUD = 0.17;

const REST: CarPose = { rolled: 0, steer: 0, lean: 0, dive: 0, brake: false, reverse: false, lights: false };
const RED = PAINTS[0].colour;
const build = (id: string, options: Car3dOptions = {}, paint: string = RED): Car3d =>
  car3d(carModel(id)!, paint, options);

const meshes = (car: Car3d): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  car.root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};
const drawn = (g: THREE.BufferGeometry): number =>
  Math.min(g.drawRange.count, g.index?.count ?? g.getAttribute("position").count) / 3;
/** What casts a shadow is the car itself; the shade and the light on the road are not. */
const solid = (car: Car3d): THREE.Mesh[] => meshes(car).filter((m) => m.castShadow);
const triangles = (car: Car3d): number =>
  [...solid(car), ...meshes(car).filter((m) => m.parent === car.body && !m.castShadow)].reduce(
    (n, m) => n + drawn(m.geometry),
    0,
  );
const boxOf = (car: Car3d): THREE.Box3 => {
  car.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const m of solid(car)) box.union(new THREE.Box3().setFromObject(m));
  return box;
};
const middleOf = (g: THREE.BufferGeometry): THREE.Vector3 => {
  g.computeBoundingBox();
  return g.boundingBox!.getCenter(new THREE.Vector3());
};
/** The lamps, by what they do: which meshes a pose adds to the car at rest. */
const lampsLit = (car: Car3d, p: Partial<CarPose>): THREE.Mesh[] => {
  car.pose(REST);
  const dark = new Set(meshes(car));
  car.pose({ ...REST, ...p });
  return meshes(car).filter((m) => m.parent === car.body && !dark.has(m));
};

beforeAll(installHeadlessGlobals);

test("every car in the catalogue is drawn up, and nothing else is", () => {
  expect(Object.keys(CAR_LINES).sort()).toEqual(CARS.map((m) => m.id).sort());
});

describe.each(CARS.map((m) => [m.id, m] as const))("%s", (id, model) => {
  test("is the size the catalogue says, on its wheels, and as much the same shape when it is lean", () => {
    const [full, lean] = [build(id, { lean: false }), build(id, { lean: true })];
    const [a, b] = [boxOf(full), boxOf(lean)];
    for (const box of [a, b]) {
      expect(Math.abs(box.min.y)).toBeLessThan(0.01);
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeGreaterThan(model.length * 0.94);
      expect(size.x).toBeLessThan(model.length + PROUD);
      expect(size.z).toBeGreaterThan(model.width * 0.9);
      expect(size.z).toBeLessThan(model.width + PROUD * 2);
      // A rack, a sign or a wing may go over the roof.
      expect(size.y).toBeGreaterThan(model.height * 0.97);
      expect(size.y).toBeLessThan(model.height + 0.22);
    }
    // What it lacks is a bumper's depth.
    for (const axis of ["x", "z"] as const) expect(Math.abs(a.max[axis] - b.max[axis])).toBeLessThan(0.11);
    full.dispose();
    lean.dispose();
  });

  test("has as many seats as it says, the driver's first, on the left and under the roof", () => {
    const car = build(id);
    expect(car.seats).toHaveLength(model.seats);
    expect(car.seats[0]!.at.z).toBeLessThan(0);
    for (const { at, size } of car.seats) {
      expect(Math.abs(at.x)).toBeLessThan(model.length / 2);
      expect(Math.abs(at.z)).toBeLessThan(model.width / 2);
      expect(at.y).toBeGreaterThan(0);
      // Three quarters of a tile is a sitting player, head and all.
      expect(at.y + size * 0.75).toBeLessThan(model.height);
    }
    expect(car.exhaust.length > 0).toBe(id !== "tensla");
    for (const mouth of car.exhaust) expect(mouth.x).toBeLessThan(-model.length * 0.4);
    car.dispose();
  });

  test("points at +x: its headlamps are ahead, its tail lamps and its reversing light behind", () => {
    for (const lean of [false, true]) {
      const car = build(id, { lean });
      const at = (p: Partial<CarPose>, front: boolean) =>
        lampsLit(car, p).some((m) => middleOf(m.geometry).x > 0 === front);
      expect(at({ lights: true }, true)).toBe(true);
      expect(at({ lights: true }, false)).toBe(true);
      expect(at({ brake: true }, false)).toBe(true);
      expect(at({ brake: true }, true)).toBe(false);
      car.dispose();
    }
  });
});

test("the cars keep to their triangles", () => {
  const dress: Car3dOptions = { company: { name: "Pixel Forge", roof: "#4f8fe0", logo: "/logos/1.png" } };
  const count = (lean: boolean) =>
    CARS.map((m) => {
      const car = build(m.id, { lean, ...(m.company && dress) });
      const n = triangles(car);
      car.dispose();
      return n;
    });
  const full = count(false);
  expect(Math.max(...full)).toBeLessThanOrEqual(FULL);
  expect(full.reduce((a, b) => a + b, 0) / full.length).toBeLessThanOrEqual(ON_AVERAGE);
  expect(Math.max(...count(true))).toBeLessThanOrEqual(LEAN);
});

test("a parked car is one draw and its glass; driving, its wheels come off the skin, steer and turn", () => {
  const car = build("gpti", { lean: false });
  expect(solid(car)).toHaveLength(1);
  const parked = triangles(car);
  car.pose({ ...REST, rolled: 1, steer: 1 });
  expect(solid(car)).toHaveLength(5);
  expect(triangles(car)).toBe(parked);
  const [left, right, rear] = car.wheels as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  // Right is towards +z: about y, that is less than nothing.
  expect(left.rotation.y).toBeLessThan(0);
  expect(right.rotation.y).toBe(left.rotation.y);
  expect(rear.rotation.y).toBe(0);
  expect(rear.rotation.z).toBeLessThan(0);
  expect(left.position.x).toBeGreaterThan(rear.position.x);
  expect(left.position.z).toBeLessThan(right.position.z);
  car.pose({ ...REST, lean: 0.05, dive: 0.05 });
  const roof = new THREE.Vector3(0, 1, 0).applyEuler(car.body.rotation);
  const nose = new THREE.Vector3(1, 0, 0).applyEuler(car.body.rotation);
  expect(roof.z).toBeGreaterThan(0);
  expect(nose.y).toBeLessThan(0);
  car.dispose();
});

test("cars of one model and paint share what they are made of, until the last one goes", () => {
  const white = PAINTS[TOWN_CAR.paint]!.colour;
  const [a, b] = [build("corollama", { town: true }, white), build("corollama", { town: true }, white)];
  const others = [
    build("corollama", {}, white),
    build("corollama", { town: true }),
    build("corollama", { town: true, lean: true }, white),
  ];
  const skin = (car: Car3d) => solid(car)[0]!;
  expect(skin(b).geometry).toBe(skin(a).geometry);
  expect(skin(b).material).toBe(skin(a).material);
  for (const other of others) expect(skin(other).geometry).not.toBe(skin(a).geometry);
  const freed: string[] = [];
  skin(a).geometry.addEventListener("dispose", () => freed.push("geometry"));
  (skin(a).material as THREE.MeshToonMaterial).map!.addEventListener("dispose", () => freed.push("sheet"));
  a.dispose();
  // Twice is once: a room taken down calls it, and so does whoever made the car.
  a.dispose();
  expect(freed).toEqual([]);
  b.dispose();
  expect(freed.sort()).toEqual(["geometry", "sheet"]);
  for (const other of others) other.dispose();
});

test("two companies' vans are two vans", () => {
  const [a, b] = ["Nightshift", "Kilobyte"].map((name) => build("transit", { company: { name } }));
  expect(solid(a!)[0]!.material).not.toBe(solid(b!)[0]!.material);
  a!.dispose();
  b!.dispose();
});

test("a car shines on High and Ultra only, and nothing but cars does", () => {
  const compiled = (m: THREE.Material): string => {
    const shader = {
      uniforms: {},
      vertexShader: "#include <common>\n#include <begin_vertex>",
      fragmentShader: "#include <common>\n#include <opaque_fragment>",
    } as Parameters<THREE.Material["onBeforeCompile"]>[0];
    m.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    return shader.vertexShader + shader.fragmentShader;
  };
  const car = build("veyrun");
  const paint = solid(car)[0]!.material as THREE.Material;
  try {
    setLook(true);
    expect(compiled(paint)).toContain("vShine");
    expect(compiled(toon("#ffffff"))).not.toContain("vShine");
    setLook(false);
    expect(compiled(paint)).not.toContain("vShine");
  } finally {
    setLook(false);
    car.dispose();
  }
});

const inside = new THREE.Color(INSIDE);
test("snow stays out of every car: none on its glass or in its cabin, and all of it on the bonnet and the roof", () => {
  for (const model of CARS)
    for (const lean of [false, true]) {
      const car = car3d(model, "#d8392f", { lean });
      let [indoors, outside] = [0, 0];
      car.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const { roofed, position: place, normal, color: paint } = mesh.geometry?.attributes ?? {};
        if (!roofed || !place || !normal) return;
        const isGlass = (mesh.material as THREE.Material).transparent;
        for (let i = 0; i < roofed.count; i++) {
          if (isGlass) expect(roofed.getX(i)).toBe(1);
          if (isGlass || normal.getY(i) < 0.8) continue;
          // The floor of the cabin, and the shelf under the back window.
          if (paint && Math.abs(paint.getX(i) - inside.r) + Math.abs(paint.getZ(i) - inside.b) < 1e-4)
            expect(roofed.getX(i), model.id).toBe(1);
          if (roofed.getX(i)) indoors++;
          else outside++;
          // The very top of it is out in the snow.
          if (place.getY(i) > model.height * 0.97) expect(roofed.getX(i)).toBe(0);
        }
      });
      expect(outside, model.id).toBeGreaterThan(indoors ? 20 : 0);
      if (!lean) expect(indoors, model.id).toBeGreaterThan(0);
      car.dispose();
    }
});
