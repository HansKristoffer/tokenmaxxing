/**
 * Icons for the HUD, drawn from the same voxel models the world is built of: a piece of furniture, a pet in its
 * look, a character wearing an item, a company's merch, a trophy, a desk setup, a boss's shadow. One small
 * shared offscreen renderer draws each into a square canvas, lit as the pipeline lights a room (the voxel
 * style's warm sun, cool sky and far-side fill, a soft shadow under it), and `IconQueue` spreads the work over
 * frames and keeps the results in an LRU cache keyed by what was drawn, its size and the style.
 *
 * Loaded on demand by `hud/ItemIcon.tsx`, so the 2D tier never pays for three.
 */

import { pieceOf } from "@tokenmaxxing/core/office.ts";
import type { MerchKind } from "@tokenmaxxing/core/shop.ts";
import * as THREE from "three";
import type { MerchCompany } from "../art/merch.ts";
import { graphics } from "../settings/graphics.ts";
import { storage } from "../storage.ts";
import { buildCaseBox, buildCaseKey } from "./case-box3d.ts";
import { trophy } from "./dungeon/dungeon3d.ts";
import { disposeObject } from "./engine/dispose.ts";
import { deskTier } from "./furniture/desks3d.ts";
import type { Asset } from "./furniture/furniture.ts";
import { CEILING_ASSET_IDS, furnitureAsset, WALL_ASSET_IDS } from "./furniture/furniture3d.ts";
import { iconKey } from "./icon-key.ts";
import { IconQueue, LruCache } from "./icon-queue.ts";
import { blockify } from "./kit/blocky.ts";
import { setSmoothBands, withTicks } from "./kit/kit.ts";
import { avatarFor, type Look2D } from "./people/gear3d.ts";
import { merchProp } from "./people/merch3d.ts";
import { view } from "./perf/freeze.ts";
import { MAX_PIXEL_RATIO } from "./perf/tiers.ts";
import { petFrom2D } from "./pets/pets3d.ts";
import { assetOfChar, flat } from "./rooms/room-furnished.ts";

type Avatar = ReturnType<typeof avatarFor>;
type Pet = ReturnType<typeof petFrom2D>;

/**
 * What of a dressed character the camera frames: the whole of them (`body`), or the part an item is worn on, so
 * the item fills the picture: the head (a hat, glasses), the torso (a shirt) or the back; a held item on its own.
 */
export type AvatarFocus = "body" | "head" | "torso" | "held" | "back";

export type IconSpec =
  | { kind: "piece"; ch: string }
  /** `focus: "head"` frames the pet's head and the gear on it. */
  | { kind: "pet"; pet: number; variant?: number; name?: string; wear?: number; focus?: "head" }
  | { kind: "avatar"; look: Look2D; focus?: AvatarFocus; facing?: "front" | "back" }
  | { kind: "merch"; company: MerchCompany; merch: MerchKind }
  | { kind: "trophy"; id: string; earned?: boolean }
  | { kind: "desk"; tier: number }
  | { kind: "case"; what: "closed" | "open" | "key"; caseId?: string };

export type IconSize = 64 | 128;

// MARK: Models

interface Built {
  root: THREE.Object3D;
  /** What the camera frames (the whole model by default), less what is under `skip`. */
  focus?: THREE.Object3D;
  skip?: THREE.Object3D;
  dispose: () => void;
}

const pieceAsset = (ch: string): Asset | undefined => {
  if (ch === "=" || ch === "e") return flat(ch);
  const art = pieceOf(ch)?.art;
  return assetOfChar(ch) ?? (art ? furnitureAsset(art) : undefined);
};

/** Faces the model towards the camera (which looks along the azimuth π/4): +z turns to (+x, +z). */
const TO_CAMERA = Math.PI / 4;

/** Runs `fn` with everything in view and close by: an icon has no camera of its own, only the game's last one. */
function withoutCulling(fn: () => void): void {
  const { sees, pxPerUnit } = view;
  view.sees = () => true;
  view.pxPerUnit = Number.POSITIVE_INFINITY;
  try {
    fn();
  } finally {
    view.sees = sees;
    view.pxPerUnit = pxPerUnit;
  }
}

/** A lamp's own light would change the shader for every material: the icons are lit by the sun alone. */
function removeLights(root: THREE.Object3D): void {
  const lights: THREE.Object3D[] = [];
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) lights.push(o);
  });
  for (const l of lights) l.removeFromParent();
}

/** The style the tier draws icons in: High and Ultra get the voxel look with a shadow, Medium the classic bands. */
export const iconsVoxel = (): boolean => graphics.tier() !== "medium";

function build(s: IconSpec): Built {
  const root = new THREE.Group();
  let focus: THREE.Object3D | undefined;
  let skip: THREE.Object3D | undefined;
  let dispose = () => {};
  switch (s.kind) {
    case "piece": {
      const a = pieceAsset(s.ch);
      if (!a) break;
      const m = a.build();
      // Wall and ceiling pieces are built flat against a wall: turn them a little towards the camera.
      if (WALL_ASSET_IDS.has(a.id) || CEILING_ASSET_IDS.has(a.id)) m.rotation.y = TO_CAMERA * 0.6;
      root.add(m);
      break;
    }
    case "pet": {
      const p = petFrom2D(s.pet, s.variant ?? 0, s.name ?? "");
      p.wear = s.wear ?? 0;
      // One pose pass dresses it and settles the eyes and the z's; the culling test must see it.
      withoutCulling(() => p.update(1));
      p.root.rotation.y = TO_CAMERA * 0.5;
      root.add(p.root);
      // The gear hangs on the head: the head with it.
      if (s.focus === "head") focus = p.root.getObjectByName("petwear")?.parent ?? undefined;
      dispose = () => p.dispose();
      break;
    }
    case "avatar": {
      const a = avatarFor(s.look);
      a.root.rotation.y = s.facing === "back" ? Math.PI + TO_CAMERA * 0.4 : 0;
      root.add(a.root);
      if (s.focus === "head") focus = a.head;
      // The chest carries the arms and the head: the torso is the chest without the head.
      else if (s.focus === "torso") [focus, skip] = [a.arms[0].parent ?? undefined, a.head];
      else if (s.focus === "back") focus = a.root.getObjectByName("back");
      else if (s.focus === "held") {
        // A thing held is the picture on its own, as it sits in the hand (the wearer is hidden, not dropped,
        // so it is disposed with the rest).
        const held = a.root.getObjectByName("held");
        if (held) {
          root.updateMatrixWorld(true);
          // Out of the hand it is still someone's: drawn in blocks, as they are.
          held.userData.voxel = true;
          root.attach(held);
          a.root.visible = false;
        }
      }
      dispose = () => a.dispose();
      break;
    }
    case "merch":
      root.add(merchProp(s.company, s.merch));
      break;
    case "trophy":
      root.add(trophy(s.id, s.earned !== false));
      break;
    case "desk":
      root.add(deskTier(s.tier));
      break;
    case "case":
      root.add(s.what === "key" ? buildCaseKey(s.caseId) : buildCaseBox(s.what === "open", s.caseId));
      break;
  }
  removeLights(root);
  return { root, focus, skip, dispose };
}

const part = new THREE.Box3();

/**
 * The box round what shows of `o`, leaving out everything under `skip`. What is hidden (a pet's sleeping z's, a
 * glow that only lights up later) would leave the model small in a frame made for it.
 */
function shownBox(o: THREE.Object3D, skip: THREE.Object3D | undefined, into: THREE.Box3): THREE.Box3 {
  if (o === skip || !o.visible) return into;
  // An instanced mesh keeps its own box; any other object uses its geometry's, and a group has neither.
  const m = o as THREE.InstancedMesh;
  const source = m.isInstancedMesh ? m : m.geometry;
  if (source) {
    if (!source.boundingBox) source.computeBoundingBox();
    if (source.boundingBox) into.union(part.copy(source.boundingBox).applyMatrix4(o.matrixWorld));
  }
  for (const c of o.children) shownBox(c, skip, into);
  return into;
}

// MARK: The renderer

const ELEVATION = Math.atan(0.5);
const DISTANCE = 20;
const PAD = 1.12;
const PART_PAD = 1.3;
const HEMI_SKY = new THREE.Color("#b9d6ff");
const HEMI_GROUND = new THREE.Color("#b89a78");
const SUN_WARM = new THREE.Color("#ffd9a8");

class IconRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, DISTANCE * 3);
  private readonly hemi = new THREE.HemisphereLight("#fff4e0", "#7a6a8a", 1.6);
  private readonly sun = new THREE.DirectionalLight("#fff1d6", 2.4);
  private readonly fill = new THREE.DirectionalLight("#9ec4ff", 0.5);
  private readonly ground: THREE.Mesh;
  private readonly box = new THREE.Box3();
  private readonly corner = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();
  lost = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    });
    const r = this.renderer;
    r.setPixelRatio(1);
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const { scene, sun, fill, hemi } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    scene.add(hemi, sun, sun.target, fill, fill.target);
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.28 }),
    );
    this.ground.receiveShadow = true;
    scene.add(this.ground);
  }

  /** Lights as a room has them on this tier: the voxel pipeline's warm sun and cool sky, or the classic ones. */
  private light(voxel: boolean): void {
    const { hemi, sun, fill } = this;
    hemi.color.set("#fff4e0");
    hemi.groundColor.set("#7a6a8a");
    hemi.intensity = 1.6;
    sun.color.set("#fff1d6");
    sun.intensity = 2.4;
    if (voxel) {
      hemi.color.lerp(HEMI_SKY, 0.4);
      hemi.groundColor.lerp(HEMI_GROUND, 0.5);
      hemi.intensity *= 0.6;
      sun.color.lerp(SUN_WARM, 0.35);
      sun.intensity *= 1.4;
    }
    fill.intensity = voxel ? Math.min(1.2, sun.intensity * 0.22) : 0;
    sun.castShadow = voxel;
    this.ground.visible = voxel;
  }

  /**
   * Frames `focus` (or the whole model): the camera on the game's iso angle, the frustum snug round it. A part of
   * the model gets a little more room, and its shadow falls on the model's floor, out of the picture.
   */
  aim(root: THREE.Object3D, focus: THREE.Object3D, skip?: THREE.Object3D): void {
    const floor = this.measure(root, root).min.y;
    if (focus === root) {
      this.aimAt(this.box, PAD);
      return;
    }
    this.aimAt(this.measure(root, focus, this.box, skip), PART_PAD);
    this.ground.position.y = floor;
  }

  /** The box round what shows of `focus`, less `skip` (a unit cube for an empty model): what `aimAt` frames. */
  measure(root: THREE.Object3D, focus: THREE.Object3D, into = this.box, skip?: THREE.Object3D): THREE.Box3 {
    root.updateMatrixWorld(true);
    const box = shownBox(focus, skip, into.makeEmpty());
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    return box;
  }

  /** The camera, sun and shadow catcher round `box`. The icons share them, so a kept model aims again each frame. */
  aimAt(box: THREE.Box3, pad = PAD): void {
    const c = box.getCenter(this.centre);
    const cam = this.camera;
    const az = Math.PI / 4;
    cam.position.set(
      c.x + DISTANCE * Math.cos(ELEVATION) * Math.sin(az),
      c.y + DISTANCE * Math.sin(ELEVATION),
      c.z + DISTANCE * Math.cos(ELEVATION) * Math.cos(az),
    );
    cam.lookAt(c);
    cam.updateMatrixWorld(true);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      this.corner.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      this.corner.applyMatrix4(cam.matrixWorldInverse);
      minX = Math.min(minX, this.corner.x);
      maxX = Math.max(maxX, this.corner.x);
      minY = Math.min(minY, this.corner.y);
      maxY = Math.max(maxY, this.corner.y);
    }
    const half = (Math.max(maxX - minX, maxY - minY) / 2) * pad;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    cam.left = cx - half;
    cam.right = cx + half;
    cam.top = cy + half;
    cam.bottom = cy - half;
    cam.updateProjectionMatrix();
    // The sun from the room's side (high, from -x +z), its shadow camera just round the model.
    const r = box.getSize(this.corner).length() / 2 + 0.2;
    this.sun.target.position.copy(c);
    this.sun.position.set(c.x - r * 2.2, c.y + r * 4, c.z + r * 1.4);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -r;
    sc.right = sc.top = r;
    sc.near = 0.1;
    sc.far = r * 8;
    sc.updateProjectionMatrix();
    this.fill.target.position.copy(c);
    this.fill.position.set(c.x + r * 2.2, c.y + r * 2, c.z - r * 1.4);
    this.ground.position.y = box.min.y;
  }

  draw(spec: IconSpec, px: number, voxel: boolean): HTMLCanvasElement {
    // A still picture: what would animate the model is dropped.
    const built = withTicks(() => build(spec)).value;
    const { scene, renderer } = this;
    try {
      scene.add(built.root);
      setSmoothBands(voxel);
      if (voxel) blockify(built.root);
      this.light(voxel);
      this.aim(built.root, built.focus ?? built.root, built.skip);
      renderer.setSize(px, px, false);
      renderer.render(scene, this.camera);
      const out = document.createElement("canvas");
      out.width = out.height = px;
      out.getContext("2d")?.drawImage(renderer.domElement, 0, 0);
      return out;
    } finally {
      built.root.removeFromParent();
      built.dispose();
      disposeObject(built.root);
    }
  }

  /** Draws a model kept between frames (the Bag's stage) into `out`, `px` square, framed round `box`. */
  drawLive(root: THREE.Object3D, box: THREE.Box3, px: number, voxel: boolean, out: HTMLCanvasElement): void {
    const { scene, renderer } = this;
    scene.add(root);
    try {
      setSmoothBands(voxel);
      this.light(voxel);
      this.aimAt(box, STAGE_PAD);
      renderer.setSize(px, px, false);
      renderer.render(scene, this.camera);
      if (out.width !== px) out.width = out.height = px;
      const g = out.getContext("2d");
      g?.clearRect(0, 0, px, px);
      g?.drawImage(renderer.domElement, 0, 0);
    } finally {
      root.removeFromParent();
    }
  }

  dispose(): void {
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.renderer.dispose();
    // Give the GPU context back now: browsers allow only a handful at once.
    this.renderer.forceContextLoss();
  }
}

// MARK: The service

/** Entries are small (a 64 px icon at 2× is 16K pixels); the budget is for a long session of opening panels. */
const MAX_ENTRIES = 240;
const MAX_PIXELS = 12_000_000;
/** Milliseconds of a frame the queue may spend. */
const FRAME_BUDGET_MS = 4;

let renderer: IconRenderer | null | undefined;

/** Whether this browser can draw them; false (and the 2D sprite stays) when WebGL refuses. */
export function iconsAvailable(): boolean {
  if (renderer !== undefined) return renderer !== null;
  try {
    const canvas = document.createElement("canvas");
    const made = new IconRenderer(canvas);
    renderer = made;
    canvas.addEventListener("webglcontextlost", (e) => {
      // One we let go of ourselves (`disposeIcons`): the event arrives later, when the next may be at work.
      if (renderer !== made) return;
      e.preventDefault();
      made.lost = true;
      queue.pause();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      if (renderer !== made) return;
      made.lost = false;
      queue.resume();
    });
    // The one before may have gone while its context was lost.
    queue.resume();
  } catch {
    renderer = null;
  }
  return renderer !== null;
}

/**
 * Draws a scene that brings its own lights and camera (the garage's turntable, `drive/carpics.ts`) into `out`, `w` by
 * `h` device pixels, with the icons' renderer: every picture in the HUD comes out of the one WebGL context. False
 * when this browser has none, or it is lost for now.
 */
export function drawScene(
  scene: THREE.Scene,
  camera: THREE.Camera,
  w: number,
  h: number,
  out: HTMLCanvasElement,
): boolean {
  if (!iconsAvailable() || !renderer || renderer.lost) return false;
  setSmoothBands(iconsVoxel());
  renderer.renderer.setSize(w, h, false);
  renderer.renderer.render(scene, camera);
  if (out.width !== w || out.height !== h) Object.assign(out, { width: w, height: h });
  const g = out.getContext("2d");
  g?.clearRect(0, 0, w, h);
  g?.drawImage(renderer.canvas, 0, 0);
  return true;
}

const specs = new Map<string, { spec: IconSpec; px: number; voxel: boolean }>();

const cache = new LruCache<HTMLCanvasElement>(MAX_ENTRIES, MAX_PIXELS, (c) => c.width * c.height);
const queue = new IconQueue<HTMLCanvasElement>(
  cache,
  (key) => {
    const job = specs.get(key);
    specs.delete(key);
    if (!job || !renderer) throw new Error("icon: nothing to draw");
    return renderer.draw(job.spec, job.px, job.voxel);
  },
  {
    budgetMs: FRAME_BUDGET_MS,
    now: () => performance.now(),
    schedule: (fn) => requestAnimationFrame(fn),
  },
);

/** Device pixels for a CSS size, capped like the pipeline (`MAX_PIXEL_RATIO`). */
export const devicePixels = (size: IconSize, dpr = window.devicePixelRatio || 1): number =>
  Math.round(size * Math.min(MAX_PIXEL_RATIO, Math.max(1, dpr)));

/**
 * The icon for `spec` at `size` CSS pixels (drawn at the device's ratio), from the cache or after its turn in
 * the queue. The style follows the tier in force: High and Ultra get the voxel look with a shadow, Medium the
 * classic bands (as its world has). Cancel when the asker goes away.
 */
export function requestIcon(spec: IconSpec, size: IconSize) {
  if (!iconsAvailable() || !renderer) throw new Error("icons unavailable");
  const voxel = iconsVoxel();
  const px = devicePixels(size);
  const key = `${iconKey(spec)}@${px}${voxel ? "v" : "c"}`;
  if (!specs.has(key)) specs.set(key, { spec, px, voxel });
  const r = queue.request(key);
  return {
    promise: r.promise,
    cancel: () => {
      r.cancel();
      if (queue.pending === 0) specs.clear();
    },
  };
}

/** Frees the renderer and every cached icon (a tier change to 2D, tests). */
function disposeIcons(): void {
  cache.clear();
  specs.clear();
  renderer?.dispose();
  renderer = undefined;
}

const idle = (fn: () => void) =>
  typeof requestIdleCallback === "function"
    ? requestIdleCallback(fn, { timeout: 8000 })
    : setTimeout(fn, 1500);

/**
 * Compiles the shaders the icons need (a dressed character, a pet, a piece) on tiny pictures in idle time, so the
 * first panel opened does not pay for it in one frame. Called when the 3D renderer starts.
 */
export function warmIcons(): void {
  if (!iconsAvailable() || !renderer) return;
  const steps: IconSpec[] = [
    { kind: "avatar", look: { style: 0, skin: 0, hair: 0, outfit: 8, hat: 1, glasses: 1, held: 1 } },
    { kind: "pet", pet: 1 },
    { kind: "piece", ch: "p" },
  ];
  const next = () => {
    const s = steps.shift();
    if (!s || !renderer || renderer.lost) return;
    // The style the tier draws icons in (as `requestIcon` picks it): its shaders are the ones to have ready.
    const voxel = iconsVoxel();
    try {
      renderer.draw(s, 16, voxel);
    } catch {
      // Warm-up is best effort: a shader that fails here fails again when that icon is really drawn.
    }
    idle(next);
  };
  idle(next);
}

// The 2D tier draws its own pictures: the renderer and its context go when the tier drops to Low.
graphics.subscribe(() => {
  if (graphics.tier() === "low" && renderer) disposeIcons();
});

// MARK: The stage

/** How far the stage's character turns each way on its own, and how long after a drag it starts again. */
const SWAY = 0.45;
const SWAY_AFTER_MS = 3000;
/** Where the pet stands: to the character's right on screen and a little in front, turned to the camera. */
const PET_AT = new THREE.Vector3(0.85, 0, -0.35);
/** Room round the stage's model to turn in, and for its shadow. */
const STAGE_PAD = 1.3;

/**
 * The Bag's live picture: you, big, breathing and turning slowly (drag to turn yourself), with your pet beside
 * you. It keeps the models between frames and draws them through the icons' renderer into `out`, so it costs
 * no WebGL context of its own. Null when the browser can't draw them.
 */
export class IconStage {
  private root: THREE.Group | null = null;
  /** What the camera frames, measured once facing front: framing each frame would breathe with the turn. */
  private readonly box = new THREE.Box3();
  private avatar: Avatar | null = null;
  private pet: Pet | null = null;
  private turn = 0;
  private draggedAt = -Infinity;
  private sway = 0;
  private last = 0;

  private constructor(private readonly out: HTMLCanvasElement) {}

  static open(out: HTMLCanvasElement): IconStage | null {
    return iconsAvailable() ? new IconStage(out) : null;
  }

  /** Dresses the stage: a new look rebuilds it. */
  set(look: Look2D, pet: { pet: number; variant: number; name: string; wear: number } | null): void {
    this.dispose();
    if (!renderer) return;
    const root = new THREE.Group();
    // The stage poses the model itself (`pose`): what the kit would animate it with is dropped.
    const { avatar, p } = withTicks(() => {
      const avatar = avatarFor(look);
      root.add(avatar.root);
      let p: Pet | null = null;
      if (pet && pet.pet > 0) {
        p = petFrom2D(pet.pet, pet.variant, pet.name);
        p.wear = pet.wear;
        p.root.position.copy(PET_AT);
        p.root.rotation.y = TO_CAMERA;
        root.add(p.root);
      }
      return { avatar, p };
    }).value;
    removeLights(root);
    if (iconsVoxel()) blockify(root);
    this.pose(avatar, p, 0, 1 / 60);
    renderer.measure(root, root, this.box);
    this.root = root;
    this.avatar = avatar;
    this.pet = p;
  }

  /** A drag across the picture turns the character with it. */
  spin(dxCss: number): void {
    this.turn += dxCss * 0.012;
    this.draggedAt = performance.now();
  }

  /** One frame: `now` is the page's clock in ms. `px` is the canvas's size in device pixels. */
  frame(now: number, px: number): void {
    const { root, avatar } = this;
    if (!root || !avatar || !renderer || renderer.lost) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const idle = now - this.draggedAt > SWAY_AFTER_MS;
    this.sway += ((idle ? 1 : 0) - this.sway) * Math.min(1, dt * 1.5);
    avatar.root.rotation.y = this.turn + Math.sin(now / 1600) * SWAY * this.sway;
    this.pose(avatar, this.pet, now / 1000, dt);
    renderer.drawLive(root, this.box, px, iconsVoxel(), this.out);
  }

  /** Breathing and blinking: the culling test has no camera here, so it must see them. */
  private pose(avatar: Avatar, pet: Pet | null, t: number, dt: number): void {
    withoutCulling(() => {
      avatar.root.updateMatrixWorld(true);
      avatar.update(dt, t);
      pet?.update(t);
    });
  }

  dispose(): void {
    this.avatar?.dispose();
    this.pet?.dispose();
    if (this.root) disposeObject(this.root);
    this.root = this.avatar = this.pet = null;
  }
}

/** What the queue did, for the QA scripts and the perf harness. */
const iconStats = () => ({
  ...queue.stats,
  cached: cache.size,
  pixels: cache.cost,
  pending: queue.pending,
});

if (storage.getItem("tokenmaxxing.qa") === "1") {
  (globalThis as unknown as { __tmIcons: unknown }).__tmIcons = { stats: iconStats };
}
