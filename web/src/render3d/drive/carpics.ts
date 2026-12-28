/**
 * The garage's pictures, from the very models that drive about town: a car on its turntable that is drawn every
 * frame, a small one for each on the shelf, and one from right above for a company's bays. The small ones are drawn
 * once each, a few a frame, and kept. All of it goes through the HUD icons' renderer (`icons.ts`, `drawScene`).
 *
 * Loaded on demand by `hud/drive/CarPicture.tsx`, so neither the HUD nor the 2D tier pays for three.
 */
import { type CarModel, carModel, onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { graphics } from "../../settings/graphics.ts";
import { IconQueue, LruCache } from "../icon-queue.ts";
import { drawScene, iconsAvailable, iconsVoxel } from "../icons.ts";
import { withTicks } from "../kit/kit.ts";
import { car3d } from "./car3d.ts";
import { DustSheet } from "./dustsheet.ts";

export const picturesAvailable = iconsAvailable;

const built = (m: CarModel, paint: number) =>
  withTicks(() => car3d(m, (PAINTS[paint] ?? PAINTS[0]).colour, { lean: false })).value;

/** Three quarters from the front: the side a car is sold by. */
const SHOWN = -0.62;

/** Its own lights, the same for every picture: a warm lamp over the left shoulder, a cool window behind. */
function studio(isAbove: boolean): { scene: THREE.Scene; spin: THREE.Group; sun: THREE.DirectionalLight } {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#fff0d8", 2.5);
  sun.position.set(isAbove ? 0.7 : -2.4, isAbove ? 9 : 6, isAbove ? -0.5 : 4.2);
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 16 });
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.02;
  const window = new THREE.DirectionalLight("#9ec4ff", 0.6);
  window.position.set(5, 2.6, -2);
  const spin = new THREE.Group();
  scene.add(new THREE.HemisphereLight("#d9dcff", "#8d7a80", 1.1), sun, window, spin);
  return { scene, spin, sun };
}

function floorShadow(): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: 0.32 }),
  );
  floor.receiveShadow = true;
  return floor;
}

// MARK: The small ones

export interface CarShot {
  model: string;
  paint: number;
  /** Device pixels. */
  width: number;
  height: number;
  /** From right above, nose up, this many pixels to a tile: cars side by side are as big as they are. */
  perTile?: number;
}

/** How far off a motorcycle is looked at, on the shelf and on the turntable, to a car. */
const NEARER = 0.64;
/** And how big a table it gets, with room for the sheet beside it. */
const SMALL_TABLE = 0.7;

let shelf: (ReturnType<typeof studio> & { floor: THREE.Mesh; eye: THREE.PerspectiveCamera }) | null = null;
let above: (ReturnType<typeof studio> & { floor: THREE.Mesh; eye: THREE.OrthographicCamera }) | null = null;

function draw(key: string): HTMLCanvasElement {
  const shot = JSON.parse(key.slice(1)) as CarShot;
  const m = carModel(shot.model);
  if (!m) throw new Error(`no such car: ${shot.model}`);
  const car = built(m, shot.paint);
  const out = document.createElement("canvas");
  const { width: w, height: h, perTile } = shot;
  let set: { scene: THREE.Scene; spin: THREE.Group; sun: THREE.DirectionalLight };
  let eye: THREE.Camera;
  if (perTile) {
    above ??= { ...studio(true), floor: floorShadow(), eye: new THREE.OrthographicCamera() };
    const [x, y] = [w / 2 / perTile, h / 2 / perTile];
    Object.assign(above.eye, { left: -x, right: x, top: y, bottom: -y, near: 0.1, far: 20 });
    above.eye.position.set(0, 8, 0.001);
    above.eye.lookAt(0, 0, 0);
    above.eye.updateProjectionMatrix();
    above.spin.rotation.y = Math.PI / 2;
    [set, eye] = [above, above.eye];
    above.scene.add(above.floor);
  } else {
    shelf ??= { ...studio(false), floor: floorShadow(), eye: new THREE.PerspectiveCamera(13.5, 1, 0.1, 60) };
    shelf.eye.aspect = w / h;
    // One distance for all of them, so a small car looks small beside a big one; what has two wheels would be lost.
    const near = onTwoWheels(m) ? NEARER : 1;
    shelf.eye.position.set(0, 2.75 * near, 8.4 * near);
    shelf.eye.lookAt(0, 0.44 - (1 - near) * 0.16, 0);
    shelf.eye.updateProjectionMatrix();
    shelf.spin.rotation.y = SHOWN;
    [set, eye] = [shelf, shelf.eye];
    shelf.scene.add(shelf.floor);
  }
  set.sun.castShadow = iconsVoxel();
  try {
    set.spin.add(car.root);
    if (!drawScene(set.scene, eye, w, h, out)) throw new Error("no renderer");
    return out;
  } finally {
    car.root.removeFromParent();
    car.dispose();
  }
}

/** Sixteen cars in ten paints, on the shelf and in the bays, and no more pixels than that comes to. */
const cache = new LruCache<HTMLCanvasElement>(200, 6_000_000, (c) => c.width * c.height);
const queue = new IconQueue<HTMLCanvasElement>(cache, draw, {
  budgetMs: 5,
  now: () => performance.now(),
  schedule: (fn) => requestAnimationFrame(fn),
});

/** A car's picture, from what is kept or after its turn. Cancel it when whoever asked is gone. */
export const requestCar = (shot: CarShot) =>
  queue.request(`${iconsVoxel() ? "v" : "c"}${JSON.stringify(shot)}`);

graphics.subscribe(() => {
  if (graphics.tier() === "low") cache.clear();
});

// MARK: The turntable

const TABLE = 1.72;
const BULBS = 40;
/** Radians a second it turns by itself, and how long after a hand let go of it. */
const TURNS = 0.22;
const AFTER_MS = 2600;
/** A drag of a pixel turns it so far. */
const DRAG = 0.0085;
/** How long a new car stands under its sheet, and how long the sheet takes to come off. */
const COVERED_MS = 320;
const PULL_MS = 950;

function turntable(): THREE.Group {
  const g = new THREE.Group();
  const disc = (r: number, y: number, h: number, color: string) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 72),
      new THREE.MeshLambertMaterial({ color }),
    );
    mesh.position.y = y - h / 2;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  disc(TABLE + 0.12, -0.05, 0.1, "#241d2e");
  disc(TABLE, -0.006, 0.06, "#7b7088");
  disc(TABLE * 0.94, -0.004, 0.02, "#8b809a");
  disc(TABLE * 0.6, -0.002, 0.02, "#756a84");
  disc(TABLE * 0.57, 0, 0.02, "#7f748d");
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.032, 8, 6),
    new THREE.MeshBasicMaterial({ color: "#ffdf8a" }),
    BULBS,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < BULBS; i++) {
    const a = (i / BULBS) * Math.PI * 2;
    bulbs.setMatrixAt(
      i,
      m.makeTranslation(Math.cos(a) * (TABLE + 0.115), -0.045, Math.sin(a) * (TABLE + 0.115)),
    );
  }
  g.add(bulbs);
  return g;
}

/** A slow start, a quick middle, and it slides off the tail. */
const eased = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** The car on the table: turned by hand or by itself, painted as one likes, and once, unveiled. */
export class CarStage {
  private readonly set = studio(false);
  private readonly eye = new THREE.PerspectiveCamera(25, 1, 0.1, 60);
  private readonly table = turntable();
  private car: ReturnType<typeof built> | null = null;
  private size = { length: 2, width: 1 };
  /** How far off it is looked at, to a car. */
  private near = 1;
  private shown = "";
  private sheet: DustSheet | null = null;
  private coveredAt = 0;
  private uncovered: (() => void) | null = null;
  private heldAt = -Infinity;
  private last = 0;
  /** With less motion asked for it stands still, and nothing is pulled off anything. */
  calm = false;

  constructor(private readonly out: HTMLCanvasElement) {
    this.set.scene.add(this.table);
    this.set.spin.rotation.y = SHOWN;
  }

  show(model: string, paint: number): void {
    const key = `${model}:${paint}`;
    const m = carModel(model);
    if (key === this.shown || !m) return;
    this.shown = key;
    this.car?.root.removeFromParent();
    this.car?.dispose();
    this.car = built(m, paint);
    this.size = m;
    this.near = onTwoWheels(m) ? NEARER : 1;
    this.table.scale.setScalar(onTwoWheels(m) ? SMALL_TABLE : 1);
    this.set.spin.add(this.car.root);
  }

  /** Puts the sheet over the car and pulls it off; `done` when the car stands there. */
  unveil(done: () => void): void {
    this.drop();
    if (this.calm || !this.car) {
      done();
      return;
    }
    this.sheet = new DustSheet(this.car.root, this.size);
    this.set.spin.add(this.sheet.mesh);
    this.set.spin.rotation.y = SHOWN;
    this.coveredAt = performance.now();
    this.uncovered = done;
  }

  /** The sheet is off, now. */
  skip(): void {
    const done = this.uncovered;
    this.drop();
    done?.();
  }

  private drop(): void {
    this.sheet?.dispose();
    this.sheet = null;
    this.uncovered = null;
  }

  spin(dxCss: number): void {
    this.set.spin.rotation.y += dxCss * DRAG;
    this.heldAt = performance.now();
  }

  /** One frame, `w` by `h` device pixels; false when there is nothing to draw it with. */
  frame(now: number, w: number, h: number): boolean {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.sheet) {
      const t = (performance.now() - this.coveredAt - COVERED_MS) / PULL_MS;
      if (t >= 1) this.skip();
      else this.sheet.pull(eased(Math.max(0, t)));
    } else if (!this.calm && now - this.heldAt > AFTER_MS) this.set.spin.rotation.y += TURNS * dt;
    this.set.sun.castShadow = iconsVoxel();
    // The table fills the picture whichever way it is longer.
    const wide = Math.min(w / h, 1.62);
    const far = (10.6 / wide) * this.near;
    this.eye.aspect = w / h;
    this.eye.position.set(0, far * 0.24 + 0.3, far);
    this.eye.lookAt(0, 0.4 - (1 - this.near) * 0.16, 0);
    this.eye.updateProjectionMatrix();
    return drawScene(this.set.scene, this.eye, w, h, this.out);
  }

  dispose(): void {
    this.drop();
    this.car?.dispose();
    this.set.sun.dispose();
    this.table.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }
}
