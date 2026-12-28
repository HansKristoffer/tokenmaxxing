import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  CAR_MODELS,
  type Car,
  type CarModel,
  carModel,
  onTwoWheels,
  PAINTS,
  TOWN_BIKE,
} from "@tokenmaxxing/core/cars.ts";
import type { PlayerView } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { type Car3d, type Car3dOptions, type CarPose, car3d } from "../src/render3d/drive/car3d.ts";
import { carry, seatIn } from "../src/render3d/drive/seat3d.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { ROOFED } from "../src/render3d/town/snow3d.ts";

installHeadlessGlobals();
const { avatarFor } = await import("../src/render3d/people/gear3d.ts");
const { ARM } = await import("../src/render3d/people/ride.ts");
const { live } = await import("../src/drive/live.ts");
const { world } = await import("../src/game/world.ts");
const { Cars3D } = await import("../src/render3d/drive/cars3d.ts");

const BIKES = CAR_MODELS.filter(onTwoWheels);
/** Triangles, wheels and all, near by and far off; whoever rides comes on top. */
const FULL = 2250;
const LEAN = 700;
/** How far lamps, mudguards and mirrors may stand out of the size the catalogue gives, tiles. */
const PROUD = 0.1;
/** This near the road is on it: a wheel has corners. */
const ON_ROAD = 0.015;

const RIDDEN: CarPose = {
  rolled: 0,
  steer: 0,
  lean: 0,
  dive: 0,
  ridden: true,
  brake: false,
  reverse: false,
  lights: false,
};
const build = (id: string, options: Car3dOptions = {}, paint: string = PAINTS[0].colour): Car3d =>
  car3d(carModel(id)!, paint, options);

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};
/** What casts a shadow is the thing itself; the shade and the light on the road, and lamps that burn, are not. */
const solid = (root: THREE.Object3D) => meshesOf(root).filter((m) => m.castShadow);
const cornersIn = (g: THREE.BufferGeometry) => Math.min(g.drawRange.count, g.getAttribute("position").count);
const triangles = (car: Car3d) => solid(car.root).reduce((n, m) => n + cornersIn(m.geometry) / 3, 0);
/** Every corner that is drawn, out in the world. */
function corners(meshes: readonly THREE.Mesh[]): THREE.Vector3[] {
  return meshes.flatMap((m) => {
    m.updateWorldMatrix(true, false);
    const p = m.geometry.getAttribute("position");
    return Array.from({ length: cornersIn(m.geometry) }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld),
    );
  });
}
const lowest = (root: THREE.Object3D) => Math.min(...corners(solid(root)).map((p) => p.y));
const nearest = (at: THREE.Vector3, to: readonly THREE.Vector3[]) =>
  Math.min(...to.map((p) => p.distanceTo(at)));
const lampsLit = (car: Car3d, p: Partial<CarPose>): THREE.Vector3[] => {
  car.pose(RIDDEN);
  const dark = new Set(meshesOf(car.body));
  car.pose({ ...RIDDEN, ...p });
  return meshesOf(car.body)
    .filter((m) => !dark.has(m))
    .map((m) => new THREE.Box3().setFromPoints(corners([m])).getCenter(new THREE.Vector3()));
};

const LOOK = { style: 1, skin: 0, hair: 2, outfit: 5 };
/** Somebody on it, posed as it is. */
function rider(car: Car3d, i: number) {
  const avatar = avatarFor(LOOK);
  seatIn(car, i, avatar);
  const follow = () => {
    carry(car, i, avatar);
    avatar.update(1 / 60, 1, 0);
    car.root.updateMatrixWorld(true);
  };
  follow();
  return {
    avatar,
    follow,
    hands: () => avatar.arms.map((a) => new THREE.Vector3(0, -ARM, 0).applyMatrix4(a.matrixWorld)),
    soles: () =>
      avatar.legs.map((leg) =>
        new THREE.Vector3(0, -0.225, 0).applyMatrix4(leg.children.at(-1)!.matrixWorld),
      ),
  };
}

describe.each(BIKES.map((m) => [m.id, m] as const))("%s", (id, model) => {
  test("is the size the catalogue says, near and far, with both tyres on the road", () => {
    for (const lean of [false, true]) {
      const car = build(id, { lean, town: !!model.town });
      car.pose(RIDDEN);
      const glass = meshesOf(car.body).filter((m) => (m.material as THREE.Material).transparent);
      const box = new THREE.Box3().setFromPoints(corners([...solid(car.root), ...glass]));
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeGreaterThan(model.length * 0.94);
      expect(size.x).toBeLessThan(model.length + PROUD);
      expect(size.z).toBeGreaterThan(model.width * 0.9);
      expect(size.z).toBeLessThan(model.width + PROUD);
      expect(size.y).toBeGreaterThan(model.height * 0.97);
      expect(size.y).toBeLessThan(model.height + PROUD);
      const [front, rear] = car.wheels as [THREE.Object3D, THREE.Object3D];
      expect(car.wheels).toHaveLength(2);
      for (const wheel of [front, rear]) expect(Math.abs(lowest(wheel))).toBeLessThan(ON_ROAD);
      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).x;
      expect(at(front)).toBeGreaterThan(at(rear) + model.length / 2);
      car.dispose();
    }
  });

  test("keeps its tyres on the road leant either way, on the brakes and with its nose in the air", () => {
    const car = build(id);
    const [front, rear] = car.wheels as [THREE.Object3D, THREE.Object3D];
    for (const lean of [-0.6, -0.3, 0, 0.3, 0.6])
      for (const p of [{}, { steer: Math.sign(lean), speed: 6 }, { dive: 0.07 }, { rolled: 1.37 }]) {
        car.pose({ ...RIDDEN, lean, ...p });
        for (const wheel of [front, rear]) expect(Math.abs(lowest(wheel))).toBeLessThan(ON_ROAD);
        expect(lowest(car.root)).toBeGreaterThan(-ON_ROAD);
        // Its top goes the way it is told.
        const top = new THREE.Vector3(0, 1, 0).applyQuaternion(car.body.quaternion);
        expect(Math.sign(Math.round(top.z * 100))).toBe(Math.sign(lean));
      }
    for (const lean of [-0.3, 0, 0.3]) {
      car.pose({ ...RIDDEN, lean, dive: -0.35 });
      expect(Math.abs(lowest(rear))).toBeLessThan(ON_ROAD);
      expect(lowest(front)).toBeGreaterThan(0.2);
    }
    car.dispose();
  });

  test("stands by itself on its stand, a little to its left, the bars turned, and is one piece then", () => {
    for (const lean of [false, true]) {
      const car = build(id, { lean });
      expect(solid(car.root)).toHaveLength(1);
      expect(Math.abs(lowest(car.root))).toBeLessThan(ON_ROAD);
      const top = new THREE.Vector3(0, 1, 0).applyQuaternion(car.body.quaternion);
      expect(top.z).toBeLessThan(-0.05);
      expect(top.z).toBeGreaterThan(-0.25);
      const parked = triangles(car);
      car.pose(RIDDEN);
      expect(solid(car.root)).toHaveLength(carModel(id)!.build === "bicycle" ? 5 : 4);
      expect(parked).toBeGreaterThan(triangles(car));
      // Wherever it has rolled to by then.
      car.pose({ ...RIDDEN, ridden: false, rolled: 41.3, steer: 1, dive: -0.2 });
      expect(solid(car.root)).toHaveLength(1);
      expect(Math.abs(lowest(car.root))).toBeLessThan(ON_ROAD);
      car.dispose();
    }
  });

  test("steers with its front wheel and its bars, to the right for more than nothing", () => {
    const car = build(id);
    const [front, rear] = car.wheels as [THREE.Object3D, THREE.Object3D];
    const ahead = (o: THREE.Object3D) => {
      o.updateWorldMatrix(true, false);
      const axle = new THREE.Vector3().setFromMatrixColumn(o.matrixWorld, 2);
      return new THREE.Vector3(0, 1, 0).cross(axle);
    };
    car.pose({ ...RIDDEN, steer: 1 });
    expect(ahead(front).z).toBeGreaterThan(0.2);
    expect(ahead(rear).z).toBeCloseTo(0);
    const right = car.riders![0]!.hands[0].clone();
    car.pose({ ...RIDDEN, steer: -1 });
    expect(ahead(front).z).toBeLessThan(-0.2);
    // The right hand is pushed out ahead by a turn to the left.
    expect(car.riders![0]!.hands[0].z).toBeGreaterThan(right.z + 0.05);
    // At speed nobody turns them far.
    car.pose({ ...RIDDEN, steer: 1, speed: 9 });
    expect(ahead(front).z).toBeLessThan(0.15);
    expect(ahead(front).z).toBeGreaterThan(0.05);
    car.dispose();
  });

  test("has its lamps ahead and behind, and its pipes at the back", () => {
    for (const lean of [false, true]) {
      const car = build(id, { lean });
      const lit = lampsLit(car, { lights: true });
      expect(lit.some((p) => p.x > model.length * 0.15)).toBe(true);
      expect(lit.some((p) => p.x < -model.length * 0.4)).toBe(true);
      const brakes = lampsLit(car, { brake: true });
      expect(brakes.length).toBeGreaterThan(0);
      for (const p of brakes) expect(p.x).toBeLessThan(-model.length * 0.4);
      expect(lampsLit(car, {})).toHaveLength(0);
      expect(car.exhaust.length > 0).toBe(model.build !== "bicycle");
      for (const mouth of car.exhaust) expect(mouth.x).toBeLessThan(-model.length * 0.3);
      car.dispose();
    }
  });

  test("seats its driver first and somebody behind, with their hands on something and their feet too", () => {
    const car = build(id, { lean: false });
    expect(car.seats).toHaveLength(model.seats);
    expect(car.riders).toHaveLength(model.seats);
    const [first, second] = car.seats as [Car3d["seats"][0], Car3d["seats"][0]];
    expect(first.at.x).toBeGreaterThan(second.at.x + 0.2);
    for (const { at, size } of car.seats) {
      expect(Math.abs(at.x)).toBeLessThan(model.length / 2);
      expect(size).toBeGreaterThanOrEqual(0.85);
    }
    car.pose({ ...RIDDEN, speed: 6 });
    const driver = rider(car, 0);
    // Whoever is behind holds on to the driver, or the rack.
    const held = [...corners(solid(driver.avatar.root)), ...corners(solid(car.body))];
    for (const at of rider(car, 1).hands()) expect(nearest(at, held)).toBeLessThan(0.075);
    for (const p of [{}, { steer: 1 }, { steer: -1, speed: 3, lean: -0.4 }, { dive: -0.3 }])
      for (let turn = 0; turn < 8; turn++) {
        car.pose({ ...RIDDEN, speed: 6, rolled: turn * 0.55, ...p });
        const { hands, soles } = rider(car, 0);
        const bike = corners(solid(car.body));
        for (const at of [...hands(), ...soles()]) expect(nearest(at, bike)).toBeLessThan(0.075);
      }
    car.dispose();
  });

  test("keeps its driver's head up, and puts a foot down at a stop", () => {
    const car = build(id);
    car.pose({ ...RIDDEN, speed: 6 });
    const { avatar, follow, soles } = rider(car, 0);
    const face = () => new THREE.Vector3(0, 0, 1).transformDirection(avatar.head.matrixWorld);
    expect(face().x).toBeGreaterThan(0.95);
    expect(Math.min(...soles().map((p) => p.y))).toBeGreaterThan(0.06);
    car.pose({ ...RIDDEN, speed: 0 });
    follow();
    // The left one at least.
    expect(Math.abs(soles()[1]!.y)).toBeLessThan(0.035);
    expect(soles()[1]!.z).toBeLessThan(-0.08);
    car.dispose();
  });

  test("lies out in the snow, all of it", () => {
    const car = build(id);
    for (const m of solid(car.root)) {
      const roofed = m.geometry.getAttribute(ROOFED);
      for (let i = 0; i < roofed.count; i++) expect(roofed.getX(i)).toBe(0);
    }
    car.dispose();
  });
});

test("they keep to their triangles, and to a draw or two when parked", () => {
  for (const { id, town } of BIKES)
    for (const lean of [false, true]) {
      const car = build(id, { lean, town });
      expect(triangles(car), `${id} ${lean ? "lean" : "full"}`).toBeLessThanOrEqual(lean ? LEAN : FULL);
      expect(meshesOf(car.body).length).toBeLessThanOrEqual(2);
      car.dispose();
    }
});

test("the pedals go round with the wheels: forwards, and not while braking", () => {
  const car = build("bycykel");
  const pedals = () => car.riders![0]!.feet.map((f) => f.clone());
  const at = (rolled: number, p: Partial<CarPose> = {}) => {
    car.pose({ ...RIDDEN, speed: 5, rolled, ...p });
    return pedals();
  };
  const start = at(0);
  const on = at(1);
  expect(on[0]!.distanceTo(start[0]!)).toBeGreaterThan(0.05);
  // One up is the other down.
  expect(on[0]!.y - start[0]!.y).toBeCloseTo(start[1]!.y - on[1]!.y);
  // The right foot goes over the top and forwards.
  const highest = Array.from({ length: 40 }, (_, i) => at(1 + i * 0.105)).reduce((a, b) =>
    a[0]!.y > b[0]!.y ? a : b,
  );
  car.pose({ ...RIDDEN, speed: 5, rolled: 6 });
  const top = pedals()[0]!;
  expect(highest[0]!.y).toBeGreaterThan(Math.min(top.y, start[0]!.y));
  const held = at(5.4);
  expect(held[0]!.distanceTo(top)).toBeCloseTo(0);
  expect(at(5.9, { brake: true })[0]!.distanceTo(top)).toBeCloseTo(0);
  expect(at(6.4)[0]!.distanceTo(top)).toBeGreaterThan(0.02);
  car.dispose();
});

test("two of a kind share what they are made of, until the last one goes", () => {
  const white = PAINTS[TOWN_BIKE.paint]!.colour;
  const [a, b] = [build("bycykel", { town: true }, white), build("bycykel", { town: true }, white)];
  const others = [
    build("bycykel", {}, white),
    build("bycykel", { town: true }),
    build("bycykel", { town: true, lean: true }, white),
  ];
  const skin = (car: Car3d) => solid(car.root)[0]!;
  expect(skin(b).geometry).toBe(skin(a).geometry);
  expect(skin(b).material).toBe(skin(a).material);
  for (const other of others) expect(skin(other).geometry).not.toBe(skin(a).geometry);
  const freed: string[] = [];
  skin(a).geometry.addEventListener("dispose", () => freed.push("geometry"));
  (skin(a).material as THREE.MeshToonMaterial).map!.addEventListener("dispose", () => freed.push("sheet"));
  a.dispose();
  a.dispose();
  expect(freed).toEqual([]);
  b.dispose();
  expect(freed.sort()).toEqual(["geometry", "sheet"]);
  for (const other of others) other.dispose();
});

test("a rider is merged into a piece along a straight, comes apart in a turn, and is never merged twice", () => {
  const car = build("commando");
  const go = (p: Partial<CarPose>) => car.pose({ ...RIDDEN, speed: 9, ...p });
  go({});
  const { avatar, follow } = rider(car, 0);
  const pieces = () => avatar.root.children.filter((o) => o.name === "baked");
  const second = (p: Partial<CarPose>) => {
    for (let i = 0; i < 60; i++) {
      go(p);
      follow();
    }
  };
  second({});
  expect(pieces()).toHaveLength(1);
  const merged = pieces()[0]!;
  expect(solid(avatar.root).length).toBeLessThanOrEqual(2);
  second({ steer: 1, lean: 0.4 });
  expect(merged.visible).toBe(false);
  expect(solid(avatar.root).length).toBeGreaterThan(5);
  second({});
  expect(pieces()).toEqual([merged]);
  expect(merged.visible).toBe(true);
  // A stop is a pose of its own.
  second({ speed: 0 });
  expect(pieces()).toHaveLength(2);
  expect(merged.visible).toBe(false);
  car.dispose();

  const bycykel = build("bycykel");
  bycykel.pose({ ...RIDDEN, speed: 5 });
  const on = rider(bycykel, 0);
  for (let i = 0; i < 60; i++) {
    bycykel.pose({ ...RIDDEN, speed: 5, rolled: i * 0.08 });
    on.follow();
  }
  expect(on.avatar.root.children.some((o) => o.name === "baked")).toBe(false);
  bycykel.dispose();
});

describe("in the town's scene", () => {
  const [ME, FRIEND] = [1, 2];
  const made = document.createElement;
  const room = world.room;
  beforeAll(() => {
    Object.assign(world, { room: "town", selfId: ME });
    for (const id of [ME, FRIEND])
      world.avatars.set(id, {
        info: { id, name: `p${id}`, look: LOOK, level: 4 } as unknown as PlayerView,
      } as never);
    document.createElement = ((tag: string) =>
      Object.assign(made(tag), { style: {}, append() {}, remove() {} })) as never;
  });
  afterAll(() => {
    document.createElement = made;
    live.cars.clear();
    world.avatars.clear();
    Object.assign(live, { view: "behind", distance: 0 });
    world.room = room;
  });

  function scene(model: CarModel, seats: Car["seats"]) {
    const element = () => ({ style: {} as Record<string, string>, append() {}, remove() {} });
    const placed: THREE.Vector3[] = [];
    const overlay = {
      layer: element(),
      make: element,
      place: (_: unknown, at: THREE.Vector3) => void placed.push(at.clone()),
      project: () => [0, 0],
    };
    const cars = new Cars3D(overlay as never);
    const shown = {
      ...{ x: 0, y: 0, a: 0, speed: 0, steer: 0, flags: 0 },
      ...{ rolled: 0, lean: 0, dive: 0, brake: false, reverse: false, lights: false, sliding: false },
      ...{ model, mine: true, ridden: seats[0] !== null },
      car: { id: 7, kind: "own", owner: ME, model: model.id, paint: 0, seats } as unknown as Car,
    };
    live.cars.clear();
    live.cars.set(7, shown as never);
    const eye = new THREE.PerspectiveCamera();
    eye.position.set(-3, 1, 0);
    let now = 1000;
    const frame = () => {
      now += 16;
      cars.update(now, 16, { toWorld: (x: number, y: number) => [x, y] } as never, eye as never, false);
      cars.group.updateMatrixWorld(true);
    };
    frame();
    const rides = () => {
      const seen: boolean[] = [];
      cars.group.traverse((o) => void (o.userData.actor && seen.push(o.visible)));
      return seen;
    };
    return { cars, shown, frame, placed, rides };
  }

  test("a click beside a bycykel is on it, and one a stride off is not", () => {
    const { cars } = scene(carModel("bycykel")!, [null, null]);
    // Tile (0, 0) is drawn round the origin, so its corner is half a one off.
    const down = (x: number, z: number) =>
      new THREE.Ray(new THREE.Vector3(x - 0.5, 5, z - 0.5), new THREE.Vector3(0, -1, 0));
    expect(cars.pick(down(0, 0))).toBe(7);
    expect(cars.pick(down(0.2, 0.3))).toBe(7);
    expect(cars.pick(down(0.2, 0.9))).toBeNull();
    cars.dispose();
  });

  test("out of my own eyes I see neither myself nor who is behind me; from behind, only not myself", () => {
    for (const [seats, seen] of [
      [
        [ME, FRIEND],
        [false, false],
      ],
      [
        [FRIEND, ME],
        [true, false],
      ],
    ] as const) {
      Object.assign(live, { view: "behind", distance: 0 });
      const { cars, frame, rides } = scene(carModel("r1")!, [...seats]);
      expect(rides()).toEqual([true, true]);
      live.distance = 2;
      frame();
      expect(rides()).toEqual([...seen]);
      live.distance = 1;
      frame();
      expect(rides()).toEqual([true, true]);
      cars.dispose();
    }
  });

  test("the name is over the rider's head, and goes with it into a turn", () => {
    const { cars, shown, frame, placed } = scene(carModel("commando")!, [ME, FRIEND]);
    const upright = placed.at(-1)!;
    expect(upright.y).toBeGreaterThan(1.25);
    expect(upright.y).toBeLessThan(1.7);
    Object.assign(shown, { lean: 0.5, speed: 8 });
    frame();
    const over = placed.at(-1)!;
    expect(over.z).toBeGreaterThan(upright.z + 0.4);
    expect(over.y).toBeLessThan(upright.y);
    cars.dispose();
  });
});
