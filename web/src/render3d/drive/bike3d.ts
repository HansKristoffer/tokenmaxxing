/**
 * The bycykler and the motorcycles in 3D: `car3d` hands them over to `bike3d`, which answers with the same `Car3d`. What
 * is drawn is a frame, a fork with the bars and all on it, two wheels, and the cranks where somebody pedals; parked it
 * is all one piece, on its stand. One kind in one paint is made once and shared, as the cars are.
 *
 * It leans about the line its tyres stand on and rears about its rear tyre's foot, so what is on the road stays there.
 * Whoever rides is seen from everywhere, so it says every frame where their hands and feet are (`riders`).
 */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lookOn } from "../engine/shade.ts";
import { geometryDetail } from "../kit/kit.ts";
import { newRide } from "../people/ride.ts";
import * as everyday from "./bike3d-everyday.ts";
import * as fast from "./bike3d-fast.ts";
import { type Bike, type Hub, type Part, Works } from "./bike3d-parts.ts";
import type { Car3d, Car3dOptions, CarPose } from "./car3d.ts";
import { geometryOf, outlineOf, type P3 } from "./car3d-mesh.ts";
import {
  beamMaterial,
  bodyMaterial,
  glassMaterial,
  type Lamp,
  lampMaterial,
  onRoad,
  shadeMaterial,
} from "./car3d-paint.ts";
import type { Seat } from "./car3d-parts.ts";

const BIKES: Record<string, Bike> = { ...everyday, ...fast };

/** How far the bars turn at full lock, radians, how fast it goes (tiles a second) when they turn half of that, and parked. */
const LOCK = 0.5;
const STEADY = 2.6;
const PARKED = 0.34;
/** The hips over the cushion. */
const SITS = 0.015;
/** Slower than the second (tiles a second) a foot comes down, and at the first it is on the ground. */
const FOOT_DOWN = [0.15, 1.2] as const;
/** The fork gives this much of a car's dive. */
const DIPS = 0.25;
/** The shoulders turn this much with the bars, and the head stays up by this much of the lean. */
const SHOULDERS = 0.5;
const UPRIGHT = 0.4;
/** Bars and heads nearer to straight than this (radians) are straight, to somebody looking on. */
const STRAIGHT = 0.03;

interface Kit {
  users: number;
  /** Two of one buffer: all of it on its stand, and the frame alone. */
  parked: THREE.BufferGeometry;
  frame: THREE.BufferGeometry;
  turning: Partial<Record<Part, THREE.BufferGeometry>>;
  glass: THREE.BufferGeometry | null;
  lamps: Record<"frame" | "fork", Map<Lamp, THREE.BufferGeometry>>;
  material: THREE.MeshToonMaterial;
  exhaust: THREE.Vector3[];
}
const kits = new Map<string, Kit>();

/** The steering axis: a point on it, by the hub's height, and which way it goes up. */
const axisOf = ({ front, rake, trail }: Bike): { at: P3; up: THREE.Vector3 } => ({
  at: [front.x - trail / Math.cos(rake), front.r, 0],
  up: new THREE.Vector3(-Math.sin(rake), Math.cos(rake), 0),
});
const minus = ([x, y, z]: P3): P3 => [-x, -y, -z];
const hubAt = ({ x, r }: Hub): P3 => [x, r, 0];

function build(bike: Bike, paint: string, town: boolean, lean: boolean): Kit {
  const w = new Works(paint, bike.polish, lean);
  bike.build(w, town ? { town } : {});
  const axis = axisOf(bike);
  const one = (part: Part, by?: P3): THREE.BufferGeometry | null => {
    const made = w.geometry(part, by);
    if (made.length < 2) return made[0] ?? null;
    const g = mergeGeometries(made);
    for (const m of made) m.dispose();
    return g;
  };
  const turning: Kit["turning"] = {};
  const put = (part: Part, by?: P3) => {
    const g = one(part, by);
    if (g) turning[part] = g;
  };
  put("fork", minus(axis.at));
  put("front");
  put("rear");
  if (bike.pedals) put("cranks", [-bike.pedals.at[0], -bike.pedals.at[1], 0]);

  const frame = one("frame")!;
  const count = frame.getAttribute("position").count;
  const turned = new THREE.Matrix4().makeRotationAxis(axis.up, PARKED).setPosition(...axis.at);
  const ahead = new THREE.Matrix4().makeTranslation(bike.front.x - axis.at[0], 0, 0).premultiply(turned);
  const rest = [
    turning.fork!.clone().applyMatrix4(turned),
    turning.front!.clone().applyMatrix4(ahead),
    turning.rear!.clone().translate(...hubAt(bike.rear)),
    ...(turning.cranks ? [turning.cranks.clone().translate(...bike.pedals!.at, 0)] : []),
    one("stand")!,
  ];
  const parked = mergeGeometries([frame, ...rest]);
  for (const g of [frame, ...rest]) g.dispose();
  // The same corners, what turns at the end of them: drawn without those once somebody rides.
  const alone = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(parked.attributes)) alone.setAttribute(name, a);
  alone.setDrawRange(0, count);

  let glass: THREE.BufferGeometry | null = null;
  if (w.glass.length) {
    glass = geometryOf(w.glass, w.sheet, 0.5);
    // Where the light lies across it (`car3d-paint.ts`).
    const sheen = w.glass.flatMap((f) => f.p.map(([x, y, z]) => 100 + z * 1.1 + y * 0.9 + x * 0.3));
    glass.setAttribute("shine", new THREE.Float32BufferAttribute(sheen, 1));
  }
  const lampsOf = (part: "frame" | "fork", by: P3) =>
    new Map([...w.lamps[part]].map(([lamp, facets]) => [lamp, outlineOf(facets).translate(...by)]));
  const kit: Kit = {
    users: 0,
    parked,
    frame: alone,
    turning,
    glass,
    lamps: { frame: lampsOf("frame", [0, 0, 0]), fork: lampsOf("fork", minus(axis.at)) },
    material: bodyMaterial(w.sheet.texture()),
    exhaust: w.exhaust,
  };
  // Others are still drawn with it when one's room is taken down (`engine/dispose.ts`).
  for (const g of geometries(kit)) g.userData.shared = true;
  kit.material.userData.shared = kit.material.map!.userData.shared = true;
  return kit;
}

const geometries = (k: Kit): THREE.BufferGeometry[] => [
  k.parked,
  k.frame,
  ...Object.values(k.turning),
  ...(k.glass ? [k.glass] : []),
  ...k.lamps.frame.values(),
  ...k.lamps.fork.values(),
];

function drop(key: string, kit: Kit): void {
  if (--kit.users > 0) return;
  kits.delete(key);
  for (const g of geometries(kit)) g.dispose();
  kit.material.map?.dispose();
  kit.material.dispose();
}

/** How far leaning over `a` radians on the edge of a round tyre lifts its middle: or it would sink in. */
const lifts = ({ r, rim, half }: Hub, a: number): number =>
  Math.max(0, half * Math.sin(Math.abs(a)) - ((r - rim) / 2) * Math.cos(a));

const smooth = (from: number, to: number, x: number): number => {
  const t = THREE.MathUtils.clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

const REST: CarPose = { rolled: 0, steer: 0, lean: 0, dive: 0, brake: false, reverse: false, lights: false };

export function bike3d(model: CarModel, paint: string, options: Car3dOptions = {}): Car3d {
  const bike = BIKES[model.id]!;
  const lean = options.lean ?? geometryDetail() === 0;
  const town = !!options.town;
  const key = JSON.stringify([model.id, paint, lean, town]);
  let kit = kits.get(key);
  if (!kit) {
    kit = build(bike, paint, town, lean);
    kits.set(key, kit);
  }
  kit.users++;
  const { material, turning } = kit;
  const axis = axisOf(bike);

  const root = new THREE.Group();
  // It moves as it likes: the batching leaves it alone. Whoever sits on it is made of blocks, as everybody is.
  Object.assign(root.userData, { nobatch: true, live: true, voxel: true });
  const body = new THREE.Group();
  const solid = (g: THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const parked = solid(kit.parked);
  const frame = solid(kit.frame);
  /** Turns about the steering axis: the fork, and the front wheel in it. */
  const bars = new THREE.Group();
  bars.position.set(...axis.at);
  const fork = solid(turning.fork!);
  const front = new THREE.Group();
  front.position.set(bike.front.x - axis.at[0], 0, 0);
  front.add(solid(turning.front!));
  bars.add(fork, front);
  const rear = new THREE.Group();
  rear.position.set(...hubAt(bike.rear));
  rear.add(solid(turning.rear!));
  const cranks = new THREE.Group();
  if (turning.cranks) {
    cranks.position.set(...bike.pedals!.at, 0);
    cranks.add(solid(turning.cranks));
  }
  body.add(parked, frame, bars, rear, cranks);
  if (kit.glass) body.add(new THREE.Mesh(kit.glass, glassMaterial()));
  const burning: [Lamp, THREE.Mesh][] = [];
  for (const [part, onto] of [
    ["frame", body],
    ["fork", bars],
  ] as const)
    for (const [lamp, g] of kit.lamps[part]) {
      const m = new THREE.Mesh(g, lampMaterial(lamp));
      m.raycast = () => {};
      m.visible = false;
      burning.push([lamp, m]);
      onto.add(m);
    }
  const beam = onRoad(beamMaterial(1), 3.4, 1.7, model.length / 2 + 1.7, 0.09);
  const shade = onRoad(shadeMaterial(), model.length * 1.2, model.width * 1.1, 0, 0.012);
  root.add(body, beam, shade);

  const seats: Seat[] = [bike.driver, bike.guest].map(({ at, size, facing }) => ({
    at: new THREE.Vector3(...at),
    size,
    ...(facing !== undefined && { facing }),
  }));
  const riders = [newRide(), newRide()] as const;
  /** Somebody's own space, from the vehicle's. */
  const own = seats.map(({ at, size, facing = 0 }) =>
    new THREE.Matrix4()
      .compose(
        at,
        new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI / 2 - facing),
        new THREE.Vector3(size, size, size),
      )
      .invert(),
  ) as [THREE.Matrix4, THREE.Matrix4];

  const { driver, guest, pedals, stop } = bike;
  const guestRide = riders[1];
  guestRide.hips.set(0, SITS / guest.size, 0);
  Object.assign(guestRide, { lean: guest.lean, knees: guest.knees, still: "on" });
  for (const i of [0, 1] as const) {
    guestRide.hands[i].set(...guest.hands[i]).applyMatrix4(own[1]);
    guestRide.feet[i].set(...guest.feet![i]).applyMatrix4(own[1]);
  }

  /** The cranks go round with the wheels, but never backwards, nor while one brakes. */
  let [turn, was] = [0, 0];
  const ground = new THREE.Vector3();

  /** Keeps the driver on: `into` the turn as far as asked, `over` as far as it really is. */
  const hold = (into: number, over: number, angle: number, down: number): void => {
    const r = riders[0];
    r.hips.set(0, (SITS + stop.hips[1] * down) / driver.size, (stop.hips[0] * down) / driver.size);
    r.lean = driver.lean * (1 - 0.3 * down);
    r.knees = driver.knees;
    r.twist = angle * SHOULDERS;
    r.level = Math.abs(into) < STRAIGHT ? 0 : -into * UPRIGHT;
    bars.updateMatrix();
    for (const i of [0, 1] as const) {
      const s = i ? -1 : 1;
      const [hand, foot] = [r.hands[i], r.feet[i]];
      hand
        .set(...driver.hands[i])
        .sub(bars.position)
        .applyQuaternion(bars.quaternion)
        .add(bars.position)
        .applyMatrix4(own[0]);
      if (pedals)
        foot.set(
          pedals.at[0] + Math.cos(turn) * pedals.crank * s,
          pedals.at[1] - Math.sin(turn) * pedals.crank * s + 0.012,
          pedals.out * s,
        );
      else foot.set(...driver.feet![i]);
      if (down > 0 && (stop.both || i)) {
        const z = stop.out * s;
        ground.set(driver.at[0] + stop.hips[0] + stop.ahead, z * Math.tan(over), z);
        foot.lerp(ground, down);
      }
      foot.applyMatrix4(own[0]);
    }
    const isStraight = Math.abs(angle) < STRAIGHT && r.level === 0;
    r.still = null;
    if (isStraight && down === 1) r.still = "down";
    else if (isStraight && down === 0 && !pedals) r.still = "on";
  };

  const pose = (p: CarPose): void => {
    const ridden = !!p.ridden;
    const speed = Math.abs(p.speed ?? 0);
    const down = !ridden || p.speed === undefined ? 0 : 1 - smooth(...FOOT_DOWN, speed);
    parked.visible = !ridden;
    for (const m of [frame, fork, front, rear, cranks]) m.visible = ridden;
    const angle = ridden ? (-p.steer * LOCK) / (1 + speed / STEADY) : PARKED;
    bars.quaternion.setFromAxisAngle(axis.up, angle);
    front.rotation.z = -p.rolled / bike.front.r;
    rear.rotation.z = -p.rolled / bike.rear.r;
    if (pedals) {
      if (!p.brake) turn += (Math.max(0, p.rolled - was) / pedals.turn) * Math.PI * 2;
      cranks.rotation.z = -turn;
    }
    was = p.rolled;

    const over = ridden ? p.lean - stop.lean * down : -bike.stand.lean;
    // Its nose up about the rear tyre's foot, or a little down on the fork, whose wheel stays on the road.
    const up = ridden ? (p.dive < 0 ? -p.dive : -p.dive * DIPS) : 0;
    body.rotation.set(over, 0, up);
    const [x, y] = [bike.rear.x * (1 - Math.cos(up)), -bike.rear.x * Math.sin(up)];
    const lift = Math.max(lifts(bike.front, over), lifts(bike.rear, over));
    body.position.set(x, y * Math.cos(over) + lift, y * Math.sin(over));
    front.position.y = up < 0 ? (bike.rear.x - bike.front.x) * Math.tan(up) : 0;
    if (ridden) hold(p.lean, over, angle, down);

    const burns: Record<Lamp, boolean> = {
      head: p.lights,
      tail: p.lights && !p.brake,
      brake: p.brake,
      reverse: false,
    };
    for (const [lamp, m] of burning) m.visible = burns[lamp];
    beam.visible = p.lights;
    // High and Ultra throw a real shadow.
    shade.visible = !lookOn();
  };
  hold(0, 0, 0, 0);
  pose(REST);

  let gone = false;
  const dispose = (): void => {
    if (gone) return;
    gone = true;
    drop(key, kit);
  };
  root.userData.onDispose = dispose;
  return {
    root,
    body,
    wheels: [front, rear],
    pose,
    seats,
    riders,
    exhaust: kit.exhaust.map((e) => e.clone()),
    dispose,
  };
}
