/**
 * The cars in the town's scene: a model for each, put where `drive/live.ts` has it this frame, with the people in it
 * on their seats, their names and words over it, and the dust, smoke and rubber a slide leaves behind. Bycykler and
 * motorcycles are among them: whoever rides one is in the open, so their name is over their own head.
 */
import { type CarModel, onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { live, type ShownCar } from "../../drive/live.ts";
import { BURST_MS } from "../../game/emoji.ts";
import { world } from "../../game/world.ts";
import { disposeObject } from "../engine/dispose.ts";
import type { Lens } from "../engine/lens.ts";
import { Burst, type Overlay } from "../engine/overlay.ts";
import { offsetOf } from "../fps/eyes3d.ts";
import { addPatch } from "../kit/patches.ts";
import { Avatar } from "../people/avatar.ts";
import { lookFrom2D } from "../people/gear3d.ts";
import { sceneEpoch } from "../perf/bake.ts";
import { view as screen } from "../perf/freeze.ts";
import type { RoomView } from "../rooms/rooms.ts";
import { ROOFED } from "../town/snow3d.ts";
import { type Car3d, type Car3dOptions, car3d } from "./car3d.ts";
import { Races3D } from "./race3d.ts";
import { carry, seatIn } from "./seat3d.ts";

/**
 * A car is built light (`lean`) further than a street's length from the eye, or, seen from above, when a tile is under
 * so many pixels; it is built full again a little nearer (or bigger), so it doesn't flip to and fro.
 */
const FAR = 24;
const NEARER = 20;
const SMALL_PX = 40;
const BIG_PX = 44;
const DUST = 90;
const DUST_MS = 650;
const MARKS = 400;
const MARK_MS = 9000;
const MARK_EVERY = 0.22;
/** Gathering way faster than this (tiles a second, every second) shows at the pipe of what has two wheels. */
const SMOKES = 2.5;
/** How wide a mark two wheels leave, to a car's. */
const THIN = { bicycle: 0.32, moped: 0.42, motorcycle: 0.85 } as Partial<Record<CarModel["build"], number>>;
/** A name floats this far over a head or a roof, tiles; and that is how high a head is over the seat, for somebody of full size. */
const OVERHEAD = 0.3;
const OVER_ROOF = 0.45;
const SITS_TALL = 0.78;
/** How far off a thin thing one may click and still mean it, tiles. */
const NEAR_ENOUGH = 0.16;

interface Rider {
  id: number;
  look: unknown;
  avatar: Avatar;
  /** The scene graph's epoch as of which all they are drawn with knows there is a roof over them. */
  dryAt: number;
}

/** Tells what somebody in a car is drawn with that it is not snowed on: their batches, made anew as they come to rest. */
function shelter(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.name.startsWith("baked") || mesh.geometry.hasAttribute(ROOFED)) return;
    const n = mesh.geometry.getAttribute("position").count;
    mesh.geometry.setAttribute(ROOFED, new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  });
}

/** I'm in it, and see it from its own bonnet or from the saddle. */
const isInside = (s: ShownCar): boolean => s.mine && live.view === "behind" && live.distance === 2;

interface Rig {
  car: Car3d;
  model: CarModel;
  key: string;
  far: boolean;
  riders: (Rider | null)[];
  tag: HTMLDivElement;
  name: HTMLDivElement;
  bubble: HTMLDivElement;
  burst: Burst | null;
  /** Where the rear wheels last left a mark, in world units. */
  marked: THREE.Vector2[] | null;
  puffedAt: number;
  /** On two wheels, whether somebody held it up when it was last posed. */
  ridden: boolean;
  /** Tiles a second, a frame ago. */
  speed: number;
}

/** A ring of little flat things that fade: tyre marks, or puffs. */
class Fading {
  readonly mesh: THREE.InstancedMesh;
  private readonly fade: THREE.InstancedBufferAttribute;
  private readonly born: Float64Array;
  private next = 0;
  private live = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    color: string,
    private readonly count: number,
    private readonly life: number,
    private readonly most: number,
  ) {
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    this.fade.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("fade", this.fade);
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    addPatch(material, "car-fade", (shader) => {
      shader.vertexShader = `attribute float fade;\nvarying float vFade;\n${shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFade = fade;",
      )}`;
      shader.fragmentShader = `varying float vFade;\n${shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.a *= vFade;",
      )}`;
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    Object.assign(this.mesh.userData, { nopick: true, nobatch: true, noBlock: true, live: true });
    this.born = new Float64Array(count).fill(-1e9);
  }

  add(matrix: THREE.Matrix4, now: number): void {
    this.mesh.setMatrixAt(this.next, matrix);
    this.born[this.next] = now;
    this.next = (this.next + 1) % this.count;
    this.live = now + this.life;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(now: number): void {
    this.mesh.visible = now < this.live;
    if (!this.mesh.visible) return;
    const values = this.fade.array as Float32Array;
    for (let i = 0; i < this.count; i++)
      values[i] = this.most * Math.max(0, 1 - (now - this.born[i]!) / this.life);
    this.fade.needsUpdate = true;
  }

  clear(): void {
    this.born.fill(-1e9);
    this.live = 0;
    this.mesh.visible = false;
  }
}

export class Cars3D {
  readonly group = new THREE.Group();
  private readonly rigs = new Map<number, Rig>();
  private readonly marks = new Fading(
    new THREE.PlaneGeometry(1, 0.13).rotateX(-Math.PI / 2),
    "#17151c",
    MARKS,
    MARK_MS,
    0.5,
  );
  private readonly dust = new Fading(new THREE.IcosahedronGeometry(0.2, 0), "#cfc6b8", DUST, DUST_MS, 0.6);
  private readonly races = new Races3D();
  private readonly v = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly local = new THREE.Ray();
  private readonly inverse = new THREE.Matrix4();
  private readonly room = new THREE.Box3();
  /**
   * Cars built and never shown, by what they are: a model is made once and shared while somebody holds it, so these
   * keep it made. The first build of a kind takes long enough to be felt, and is done in an idle moment.
   */
  private readonly kept = new Map<string, Car3d>();
  private readonly wanted = new Map<string, () => Car3d>();
  private waiting = false;

  constructor(private readonly overlay: Overlay) {
    this.group.name = "cars";
    this.group.add(this.marks.mesh, this.dust.mesh, this.races.group);
  }

  /** The car the ray hits first, if any. */
  pick(ray: THREE.Ray): number | null {
    this.ray.ray.copy(ray);
    let best: number | null = null;
    let near = Infinity;
    for (const [id, rig] of this.rigs) {
      if (!rig.car.root.visible) continue;
      const distance = rig.car.riders
        ? this.throughRoom(rig, ray)
        : this.ray.intersectObject(rig.car.root, true)[0]?.distance;
      if (distance !== undefined && distance < near) [best, near] = [id, distance];
    }
    return best;
  }

  /** How far along the ray the room round something on two wheels begins, if it gets there: one looks right through the thing itself. */
  private throughRoom({ car, model, riders }: Rig, ray: THREE.Ray): number | undefined {
    const { root } = car;
    root.updateWorldMatrix(true, false);
    this.local.copy(ray).applyMatrix4(this.inverse.copy(root.matrixWorld).invert());
    const top = model.height + (riders.some(Boolean) ? NEAR_ENOUGH * 3 : 0);
    this.room.min.set(-model.length / 2 - NEAR_ENOUGH, 0, -model.width / 2 - NEAR_ENOUGH);
    this.room.max.set(model.length / 2 + NEAR_ENOUGH, top + NEAR_ENOUGH, model.width / 2 + NEAR_ENOUGH);
    const at = this.local.intersectBox(this.room, this.v);
    return at ? at.distanceTo(this.local.origin) : undefined;
  }

  /** How this car is put together; `lean` left out is what the graphics tier asks for. */
  private dressOf(s: ShownCar, far: boolean): Car3dOptions {
    const owner = s.car.kind === "company" ? world.companies.get(s.car.owner) : undefined;
    return {
      town: s.car.kind === "town",
      company: owner && { name: owner.name, roof: owner.brand?.roof, logo: owner.brand?.logo },
      lean: far || undefined,
    };
  }

  /** Has both builds of a car made ahead, so swapping between them (and seeing its like again) costs nothing. */
  private ahead(s: ShownCar): void {
    const paint = PAINTS[s.car.paint]?.colour ?? PAINTS[0].colour;
    for (const far of [false, true]) {
      const dress = this.dressOf(s, far);
      const key = JSON.stringify([s.model.id, paint, dress]);
      if (!this.kept.has(key)) this.wanted.set(key, () => car3d(s.model, paint, dress));
    }
    this.work();
  }

  /** One of the wanted at each idle moment. */
  private work(): void {
    if (this.waiting || !this.wanted.size) return;
    this.waiting = true;
    const one = () => {
      this.waiting = false;
      const next = this.wanted.entries().next().value;
      if (!next) return;
      const [key, make] = next;
      this.wanted.delete(key);
      this.kept.set(key, make());
      this.work();
    };
    // Safari has no idle callback.
    if (typeof requestIdleCallback === "function") requestIdleCallback(one, { timeout: 2000 });
    else setTimeout(one, 200);
  }

  private build(s: ShownCar, far: boolean, key: string): Rig {
    const car = car3d(s.model, PAINTS[s.car.paint]?.colour ?? PAINTS[0].colour, this.dressOf(s, far));
    this.group.add(car.root);
    const tag = this.overlay.make("r3-stack");
    const bubble = document.createElement("div");
    bubble.className = "r3-bubble";
    const name = document.createElement("div");
    name.className = "r3-pill";
    bubble.style.display = name.style.display = "none";
    tag.append(bubble, name);
    return {
      car,
      model: s.model,
      key,
      far,
      riders: [],
      tag,
      name,
      bubble,
      burst: null,
      marked: null,
      puffedAt: 0,
      ridden: false,
      speed: s.speed,
    };
  }

  private dropRider(r: Rider): void {
    r.avatar.root.removeFromParent();
    r.avatar.dispose();
    disposeObject(r.avatar.root);
  }

  private remove(id: number): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    for (const r of rig.riders) if (r) this.dropRider(r);
    rig.car.root.removeFromParent();
    rig.car.dispose();
    rig.tag.remove();
    rig.burst?.dispose();
    this.rigs.delete(id);
  }

  /** Who is in the seats, each as they are dressed: whether that is somebody new. */
  private seat(rig: Rig, s: ShownCar): boolean {
    let isNew = false;
    for (let i = 0; i < rig.car.seats.length; i++) {
      const id = s.car.seats[i] ?? null;
      const info = id === null ? undefined : world.avatars.get(id)?.info;
      const was = rig.riders[i] ?? null;
      if (was && was.id === info?.id && was.look === info.look) continue;
      if (was) this.dropRider(was);
      rig.riders[i] = null;
      isNew = true;
      if (!info) continue;
      const avatar = new Avatar(lookFrom2D(info.look, { level: info.level }));
      // No blob of shadow of their own on the seat: the car's covers them.
      avatar.root.userData.noBlob = true;
      seatIn(rig.car, i, avatar);
      rig.riders[i] = { id: info.id, look: info.look, avatar, dryAt: -1 };
    }
    return isNew;
  }

  /** Where the words go, into `v`: over the roof, or over the head of whoever rides (the driver's, with a friend behind). */
  private overhead(rig: Rig, s: ShownCar, x: number, z: number, by: number): void {
    const { riders, seats, body } = rig.car;
    const i = s.car.seats.findIndex((id) => id !== null);
    const seat = riders && seats[i];
    if (!seat) {
      this.v.set(x, s.model.height + by, z);
      return;
    }
    this.v.copy(seat.at);
    this.v.x += Math.sin(riders[i]!.lean) * SITS_TALL * seat.size * 0.6;
    this.v.y += Math.cos(riders[i]!.lean * 0.5) * SITS_TALL * seat.size;
    this.v.applyQuaternion(body.quaternion).add(body.position);
    const { x: along, y: up, z: across } = this.v;
    this.point(rig, along, up + by - (OVER_ROOF - OVERHEAD), across);
  }

  private labels(rig: Rig, s: ShownCar, x: number, z: number, camera: Lens, now: number): void {
    const people = s.car.seats.flatMap((id) => {
      const a = id === null ? undefined : world.avatars.get(id);
      return a ? [a] : [];
    });
    const names = people.filter((a) => a.info.id !== world.selfId).map((a) => a.info.name);
    // Seen from its own bonnet, my riders' names would hang in the sky ahead.
    rig.name.style.display = names.length && !isInside(s) ? "" : "none";
    const line = names.join(" · ");
    if (rig.name.textContent !== line) rig.name.textContent = line;

    const speaker = people.find((a) => a.bubble && now < a.bubble.until);
    rig.bubble.style.display = speaker ? "" : "none";
    if (speaker?.bubble) {
      const { text } = speaker.bubble;
      const said = people.length > 1 ? `${speaker.info.name}: ${text}` : text;
      const shown = said.length > 120 ? `${said.slice(0, 119)}…` : said;
      if (rig.bubble.textContent !== shown) rig.bubble.textContent = shown;
    }
    this.overhead(rig, s, x, z, OVER_ROOF);
    this.overlay.place(rig.tag, this.v, camera);

    const loud = people.find((a) => a.burst && now - a.burst.at < BURST_MS)?.burst;
    if (loud && !rig.burst?.matches(loud.emojis, loud.at)) {
      rig.burst?.dispose();
      rig.burst = new Burst(this.overlay, loud.emojis, loud.at);
    }
    if (!rig.burst) return;
    this.overhead(rig, s, x, z, 0.2);
    const [sx, sy] = this.overlay.project(this.v, camera);
    if (!loud || !rig.burst.step(now, sx, sy)) {
      rig.burst.dispose();
      rig.burst = null;
    }
  }

  /** A point of the car, in its own units, out in the world. */
  private point(rig: Rig, along: number, up: number, across: number): THREE.Vector3 {
    const { position, rotation } = rig.car.root;
    const cos = Math.cos(rotation.y);
    const sin = Math.sin(rotation.y);
    return this.v.set(position.x + cos * along + sin * across, up, position.z - sin * along + cos * across);
  }

  private puff(at: THREE.Vector3, size: number, now: number): void {
    this.matrix.compose(at, this.turn.identity(), this.scale.setScalar(size * (0.6 + Math.random() * 0.8)));
    this.dust.add(this.matrix, now);
  }

  /** Rubber and smoke off the back wheels while sliding, a little from the pipe when pulling away. */
  private trail(rig: Rig, s: ShownCar, model: CarModel, now: number, dt: number, calm: boolean): void {
    // A car's squat tells; a moped has none to speak of.
    const isPulling = rig.car.riders ? (s.speed - rig.speed) * 1000 > SMOKES * dt : s.dive < -0.025;
    rig.speed = s.speed;
    if (!s.sliding || Math.abs(s.speed) < 2) {
      rig.marked = null;
      if (!calm && isPulling && s.speed > 0 && s.speed < 7 && now - rig.puffedAt > 90) {
        rig.puffedAt = now;
        for (const e of rig.car.exhaust)
          this.puff(this.point(rig, e.x - 0.1, e.y, e.z), rig.car.riders ? 0.3 : 0.45, now);
      }
      return;
    }
    const wide = THIN[model.build] ?? 1;
    const wheels = (onTwoWheels(model) ? [0] : [-1, 1]).map((side) => {
      const p = this.point(rig, -model.length * 0.32, 0, side * model.width * 0.4);
      return new THREE.Vector2(p.x, p.z);
    });
    const was = rig.marked;
    if (was && was[0]!.distanceTo(wheels[0]!) < MARK_EVERY) return;
    if (was)
      for (const [i, b] of wheels.entries()) {
        const a = was[i]!;
        const length = a.distanceTo(b);
        if (length > 2) continue;
        this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -Math.atan2(b.y - a.y, b.x - a.x));
        this.matrix.compose(
          this.v.set((a.x + b.x) / 2, 0.02, (a.y + b.y) / 2),
          this.turn,
          this.scale.set(length + 0.05, 1, wide),
        );
        this.marks.add(this.matrix, now);
      }
    rig.marked = wheels;
    if (calm) return;
    for (const w of wheels) this.puff(this.v.set(w.x, 0.14, w.y), 1, now);
  }

  /** Once a frame in the town. */
  update(now: number, dt: number, view: RoomView, camera: Lens, calm: boolean): void {
    const [ox, oz] = offsetOf(view);
    // From above everything is as big as everything else; from the eye it is how far off it is.
    const eye = camera instanceof THREE.PerspectiveCamera;
    for (const id of [...this.rigs.keys()]) if (!live.cars.has(id)) this.remove(id);
    for (const [id, s] of live.cars) {
      const x = s.x + ox;
      const z = s.y + oz;
      let rig = this.rigs.get(id);
      const away = Math.hypot(x - camera.position.x, z - camera.position.z);
      const far = eye
        ? !s.mine && away > (rig?.far ? NEARER : FAR)
        : screen.pxPerUnit < (rig?.far ? BIG_PX : SMALL_PX);
      const key = `${s.model.id}.${s.car.paint}.${s.car.kind}`;
      const fresh = !rig || rig.key !== key || rig.far !== far;
      if (fresh) {
        this.remove(id);
        rig = this.build(s, far, key);
        this.rigs.set(id, rig);
        this.ahead(s);
      }
      rig = rig!;
      const { root } = rig.car;
      const moved = fresh || root.position.x !== x || root.position.z !== z || root.rotation.y !== -s.a;
      root.position.set(x, 0, z);
      root.rotation.y = -s.a;

      this.v.set(x, 0.5, z).project(camera);
      // Mine always: from the bonnet its middle is behind the camera, and its nose is in the picture.
      const seen = s.mine || (Math.abs(this.v.x) < 1.4 && Math.abs(this.v.y) < 1.4 && this.v.z < 1);
      root.visible = seen;
      if (!seen) {
        rig.tag.style.display = "none";
        continue;
      }
      rig.tag.style.display = "";
      const isNew = this.seat(rig, s);
      // In the open one is snowed on.
      for (const r of rig.car.riders ? [] : rig.riders)
        if (r && r.dryAt !== sceneEpoch()) {
          r.dryAt = sceneEpoch();
          shelter(r.avatar.root);
        }
      // A car far off that isn't going anywhere holds the pose it has.
      if (!far || moved || isNew || rig.ridden !== s.ridden) {
        rig.ridden = s.ridden;
        rig.car.pose(s);
        rig.riders.forEach((r, i) => {
          if (!r) return;
          carry(rig.car, i, r.avatar);
          r.avatar.update(dt / 1000, now / 1000, 0);
        });
      }
      // Out of the driver's eyes one sees the handlebars, and neither oneself nor who sits behind; out of theirs, the driver.
      const eyes = rig.car.riders && isInside(s) ? s.car.seats.indexOf(world.selfId) : -1;
      rig.riders.forEach((r, i) => {
        if (r) r.avatar.root.visible = eyes !== 0 && eyes !== i;
      });
      this.labels(rig, s, x, z, camera, now);
      this.trail(rig, s, s.model, now, dt, calm);
    }
    this.marks.update(now);
    this.dust.update(now);
    this.races.update(now, [ox, oz], calm);
  }

  /** The room changed. */
  clear(): void {
    for (const id of [...this.rigs.keys()]) this.remove(id);
    this.marks.clear();
    this.dust.clear();
    this.races.clear();
  }

  dispose(): void {
    this.clear();
    this.wanted.clear();
    for (const car of this.kept.values()) car.dispose();
    this.kept.clear();
    this.group.removeFromParent();
    disposeObject(this.group);
  }
}
