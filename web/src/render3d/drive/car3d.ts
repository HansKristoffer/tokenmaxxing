/**
 * The cars in 3D. `car3d` puts one together: a skin with everything still on it in one draw, the glass in another, four
 * wheels, and a lamp more for each kind that burns. A car nobody has driven yet is drawn with its wheels in the skin.
 *
 * Forty of them stand in town and many are the same Corollama, so what a model in one paint is made of (geometry, sheet
 * and material) is built once and shared, and freed when the last car of that kind is gone.
 *
 * There are two builds of every model. The full one is for near by. The lean one, about a third of the triangles, is
 * the same outline with lamps, grilles and trim painted on: it is what Medium draws, and on High what a car wants once a
 * tile is smaller than some forty pixels, or from the chase camera beyond a street's length. Nothing moves when they swap.
 *
 * What goes on two wheels is asked for here too, and put together in `bike3d.ts`.
 */
import { type CarModel, onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CAR_LINES, type P2 } from "../../art/car-lines.ts";
import { lookOn } from "../engine/shade.ts";
import { geometryDetail } from "../kit/kit.ts";
import type { Ride } from "../people/ride.ts";
import { bike3d } from "./bike3d.ts";
import * as company from "./car3d-company.ts";
import * as everyday from "./car3d-everyday.ts";
import * as fast from "./car3d-fast.ts";
import { type Facet, geometryOf, outlineOf, type P3 } from "./car3d-mesh.ts";
import {
  beamMaterial,
  bodyMaterial,
  glassMaterial,
  type Lamp,
  lampMaterial,
  onRoad,
  shadeMaterial,
} from "./car3d-paint.ts";
import { type Design, type Dress, type Rim, rimInk, type Seat, seatsOf } from "./car3d-parts.ts";
import { CarSkin } from "./car3d-skin.ts";

const DESIGNS: Record<string, Design> = { ...everyday, ...fast, ...company };

export interface Car3dOptions {
  /** One of the town's own: its band and its FREE sign. */
  town?: boolean;
  /** A company's: its name on the doors, on its roof's colour. */
  company?: { name: string; roof?: string; logo?: string | null };
  /** The build with a third of the triangles. Left out: what the graphics tier asks for. */
  lean?: boolean;
}

export interface CarPose {
  /** Tiles it has rolled in all, backwards counting back. */
  rolled: number;
  /** The front wheels, -1 hard left to 1 hard right. */
  steer: number;
  /** Radians the body rolls (the roof towards the car's right) and its nose dips. */
  lean: number;
  dive: number;
  /** On two wheels, whether somebody holds it up; left out, it stands on its stand. */
  ridden?: boolean;
  /** And how fast it goes, tiles a second: the bars turn less, and at a stop a foot is on the ground. Left out, neither. */
  speed?: number;
  brake: boolean;
  reverse: boolean;
  lights: boolean;
}

export interface Car3d {
  /** Its origin on the ground at the car's middle, pointing along +x, y up: +z is its right. */
  root: THREE.Object3D;
  /** What leans and dives: people sit in this one. */
  body: THREE.Object3D;
  /** Front left, front right, rear left, rear right; on two of them the front and the rear. */
  wheels: THREE.Object3D[];
  pose(p: CarPose): void;
  /** Where people sit, the driver first: the top of the cushion, in the car's tiles, and how big to draw them. */
  seats: Seat[];
  /** On two wheels, how each of them sits and holds on: `pose` keeps it. */
  riders?: readonly Ride[];
  /** The mouths of its pipes; an electric one has none. */
  exhaust: THREE.Vector3[];
  dispose(): void;
}

/** How far the front wheels turn at full lock, radians. */
const LOCK = 0.52;
const PLAIN_FIRM = "#3b62a8";
const LAMPS: readonly Lamp[] = ["head", "tail", "brake", "reverse"];

/** What every car of one model, paint and dress shares. */
interface Kit {
  users: number;
  skin: THREE.BufferGeometry;
  /** The skin with the wheels on, straight ahead. */
  parked: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  wheels: readonly [THREE.BufferGeometry, THREE.BufferGeometry];
  lamps: Map<Lamp, THREE.BufferGeometry>;
  material: THREE.MeshToonMaterial;
  hubs: { at: P3; radius: number }[];
  seats: Seat[];
  exhaust: THREE.Vector3[];
}
const kits = new Map<string, Kit>();

// MARK: wheels

const TYRE = "#2b2a32";
const WALL = "#35343d";
const LIP = "#aeb6bb";

/** How a lean car's wheel looks from the side, tyre and all. */
const wholeWheel =
  (rim: Rim) =>
  (g: CanvasRenderingContext2D, w: number): void => {
    const half = w / 2;
    const ring = (r: number, ink: string) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(half, half, r * half, 0, Math.PI * 2);
      g.fill();
    };
    ring(1.05, TYRE);
    ring(0.93, WALL);
    ring(rim.size + 0.04, rim.lip ?? LIP);
    ring(rim.size - 0.06, "#1d1c24");
    g.beginPath();
    g.arc(half, half, (rim.size - 0.06) * half, 0, Math.PI * 2);
    g.clip();
    const inner = (rim.size - 0.06) * w;
    g.translate(half - inner / 2, half - inner / 2);
    rimInk(rim)(g, inner, inner);
  };

/** A wheel about its own middle, its axle along z and its face towards +z: the tread, the wall, the lip, and the rim as drawn. */
function wheel(c: CarSkin, i: 0 | 1, rim: Rim, region: string): Facet[] {
  const r = c.radius[i];
  const half = c.tyre[i] / 2;
  const n = c.lean ? 10 : 14;
  const { size: k, dish } = rim;
  const rings: { r: number; z: number; color: string; shine?: number }[] = c.lean
    ? [
        { r, z: -half, color: TYRE },
        { r, z: half, color: "#ffffff" },
        { r: 0.0001, z: half, color: "#ffffff" },
      ]
    : [
        { r: r * 0.97, z: -half, color: TYRE },
        { r, z: half * 0.74, color: TYRE },
        { r: r * (k + 0.05), z: half, color: WALL },
        { r: r * (k + 0.02), z: half + 0.006, color: rim.lip ?? LIP, shine: 2.35 },
        { r: r * k * 0.9, z: half - dish, color: "#ffffff" },
        { r: 0.0001, z: half - dish * 0.5, color: "#ffffff" },
      ];
  const out: Facet[] = [];
  const face = rings.at(-2)!;
  for (let q = 0; q + 1 < rings.length; q++) {
    const [a, b] = [rings[q]!, rings[q + 1]!];
    const drawn = a === face;
    for (let s = 0; s < n; s++) {
      const spot = (ring: typeof a, t: number): P3 => {
        // A corner of it stands on the road, not a side.
        const angle = (t / n - 0.25) * Math.PI * 2;
        return [Math.cos(angle) * ring.r, Math.sin(angle) * ring.r, ring.z];
      };
      const [p0, p1, q1, q0] = [spot(a, s), spot(a, s + 1), spot(b, s + 1), spot(b, s)];
      const uv = ([x, y]: P3): P2 => [0.5 + x / face.r / 2, 0.5 + y / face.r / 2];
      for (const p of drawn
        ? ([[p0, p1, q1]] as const)
        : ([
            [p0, p1, q1],
            [p0, q1, q0],
          ] as const))
        out.push({
          p: [...p],
          color: a.color,
          region: drawn ? region : "white",
          uv: [uv(p[0]), uv(p[1]), uv(p[2])],
          roofed: false,
          shine: a.shine ?? (drawn && !c.lean ? 0.35 : 0),
          patch: 0,
          weight: 1,
        });
    }
  }
  return out;
}

// MARK: a kit

function build(model: CarModel, paint: string, dress: Dress, lean: boolean): Kit {
  const [lines, design] = [CAR_LINES[model.id]!, DESIGNS[model.id]!];
  const c = new CarSkin(model, lines, paint, lean);
  design.build(c, dress);
  const rims = [design.rims[0], design.rims[1] ?? design.rims[0]] as const;
  const wheels = ([0, 1] as const).map((i) => {
    const rim = rims[i];
    const name = i && rims[1] !== rims[0] ? "rear wheel" : "wheel";
    const size = c.radius[0] * 2 * (lean ? 1 : rim.size * 0.9);
    c.sheet.swatch(name, size, size, [200, 200], lean ? wholeWheel(rim) : rimInk(rim), lean ? 1 : 0.8);
    return wheel(c, i, rim, name);
  }) as [Facet[], Facet[]];

  const skin = geometryOf(c.solid, c.sheet);
  const tyres = wheels.map((f) => geometryOf(f, c.sheet, 0.6)) as [
    THREE.BufferGeometry,
    THREE.BufferGeometry,
  ];
  const hubs = ([0, 1] as const).flatMap((i) =>
    ([-1, 1] as const).map((s) => ({
      at: c.tiles([lines.axles[i], c.radius[i] / c.sy, s * c.track(i)]),
      radius: c.radius[i],
    })),
  );
  const parked = parkedOf(skin, tyres, hubs);
  const count = skin.getAttribute("position").count;
  skin.dispose();
  // The same corners, the wheels at the end of them: drawn without those once they turn on their own.
  const rolling = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(parked.attributes)) rolling.setAttribute(name, a);
  rolling.setDrawRange(0, count);

  const glass = geometryOf(c.glass, c.sheet, 0.5);
  glass.setAttribute(
    "shine",
    new THREE.Float32BufferAttribute(
      c.glass.flatMap((f) => f.uv.map(([u]) => u)),
      1,
    ),
  );
  const kit: Kit = {
    users: 0,
    skin: rolling,
    parked,
    glass,
    wheels: tyres,
    lamps: new Map([...c.lamps].map(([lamp, facets]) => [lamp, outlineOf(facets)])),
    material: bodyMaterial(c.sheet.texture()),
    hubs,
    seats: seatsOf(c, design.seats),
    exhaust: c.exhaust,
  };
  // Others are still drawn with it when one car's room is taken down (`engine/dispose.ts`).
  for (const g of [rolling, parked, glass, ...tyres, ...kit.lamps.values()]) g.userData.shared = true;
  kit.material.userData.shared = kit.material.map!.userData.shared = true;
  return kit;
}

/** Turned round for the left side, whose wheels face the other way. */
const LEFT = new THREE.Matrix4().makeRotationY(Math.PI);

function parkedOf(
  skin: THREE.BufferGeometry,
  tyres: readonly [THREE.BufferGeometry, THREE.BufferGeometry],
  hubs: Kit["hubs"],
): THREE.BufferGeometry {
  const on = hubs.map(({ at }, k) => {
    const g = tyres[k < 2 ? 0 : 1].clone();
    if (k % 2 === 0) g.applyMatrix4(LEFT);
    return g.translate(...at);
  });
  const merged = mergeGeometries([skin, ...on]);
  for (const g of on) g.dispose();
  return merged;
}

function drop(key: string, kit: Kit): void {
  if (--kit.users > 0) return;
  kits.delete(key);
  for (const g of [kit.skin, kit.parked, kit.glass, ...kit.wheels, ...kit.lamps.values()]) g.dispose();
  kit.material.map?.dispose();
  kit.material.dispose();
}

// MARK: a car

/** A car of `model` in `paint` (`#rrggbb`). Put `root` in a scene; `dispose` it when it is gone. */
export function car3d(model: CarModel, paint: string, options: Car3dOptions = {}): Car3d {
  if (onTwoWheels(model)) return bike3d(model, paint, options);
  const lean = options.lean ?? geometryDetail() === 0;
  const firm = options.company;
  const dress: Dress = {
    ...(options.town && { town: true }),
    ...(firm && { company: { name: firm.name, color: firm.roof ?? PLAIN_FIRM, logo: firm.logo ?? null } }),
  };
  const key = JSON.stringify([model.id, paint, lean, dress]);
  let kit = kits.get(key);
  if (!kit) {
    kit = build(model, paint, dress, lean);
    kits.set(key, kit);
  }
  kit.users++;
  const { material, hubs, lamps } = kit;

  const root = new THREE.Group();
  // It moves as it likes: the batching leaves it alone. Whoever sits in it is made of blocks, as everybody is.
  Object.assign(root.userData, { nobatch: true, live: true, voxel: true });
  const body = new THREE.Group();
  const solid = (g: THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const skin = solid(kit.skin);
  const parked = solid(kit.parked);
  const glass = new THREE.Mesh(kit.glass, glassMaterial());
  body.add(skin, parked, glass);
  const burning = new Map<Lamp, THREE.Mesh>();
  for (const lamp of LAMPS) {
    const g = lamps.get(lamp);
    if (!g) continue;
    const m = new THREE.Mesh(g, lampMaterial(lamp));
    m.raycast = () => {};
    m.visible = false;
    burning.set(lamp, m);
    body.add(m);
  }
  const wheels = hubs.map(({ at }, i) => {
    const hub = new THREE.Group();
    hub.position.set(...at);
    // It spins about its axle, and that turns with the steering.
    hub.rotation.order = "YXZ";
    const tyre = solid(kit.wheels[i < 2 ? 0 : 1]);
    if (i % 2 === 0) tyre.rotation.y = Math.PI;
    hub.add(tyre);
    return hub;
  });
  const beam = onRoad(beamMaterial(), 3.6, 2.6, model.length / 2 + 1.75, 0.09);
  const shade = onRoad(shadeMaterial(), model.length * 1.28, model.width * 1.36, 0, 0.012);
  root.add(body, ...wheels, beam, shade);

  const pose = (p: CarPose): void => {
    const still = p.rolled === 0 && p.steer === 0 && p.lean === 0 && p.dive === 0;
    parked.visible = still;
    skin.visible = !still;
    wheels.forEach((w, i) => {
      w.visible = !still;
      w.rotation.set(0, i < 2 ? -p.steer * LOCK : 0, -p.rolled / hubs[i]!.radius);
    });
    body.rotation.set(p.lean, 0, -p.dive);
    const burns: Record<Lamp, boolean> = {
      head: p.lights,
      tail: p.lights && !p.brake,
      brake: p.brake,
      reverse: p.reverse,
    };
    for (const [lamp, m] of burning) m.visible = burns[lamp];
    beam.visible = p.lights;
    // High and Ultra throw a real shadow.
    shade.visible = !lookOn();
  };
  pose({ rolled: 0, steer: 0, lean: 0, dive: 0, brake: false, reverse: false, lights: false });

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
    wheels,
    pose,
    seats: kit.seats.map(({ at, size }) => ({ at: at.clone(), size })),
    exhaust: kit.exhaust.map((e) => e.clone()),
    dispose,
  };
}
