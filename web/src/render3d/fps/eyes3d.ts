/**
 * The shooter's picture: the town through somebody's eyes. A camera where `fps/live.ts` says, the hands in front of it
 * and what shots leave behind; and, for whoever only walks the town, the fighters and their shots from above.
 */
import type { Stuff } from "@tokenmaxxing/core/fps/solids.ts";
import * as THREE from "three";
import { live } from "../../fps/live.ts";
import { sounds } from "../../fps/sound.ts";
import { fps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { bringForward, type FirstPersonShot } from "../engine/lens.ts";
import type { Overlay } from "../engine/overlay.ts";
import type { Viewpoint } from "../engine/stage3d.ts";
import { lookFrom2D } from "../people/gear3d.ts";
import type { RoomView } from "../rooms/rooms.ts";
import { Circle3D } from "./circle3d.ts";
import { Fighters3D } from "./fighters3d.ts";
import { finishClock } from "./finishes.ts";
import { Foes3D } from "./foes3d.ts";
import { Hands3D } from "./hands3d.ts";
import { Shots3D } from "./shots3d.ts";

/** The nearest and the furthest there is to see. The nearest is less than the body is round. */
const NEAR = 0.05;
const FAR = 240;
/** The box the moving shadows are drawn in, round the eye. */
const SHADOW_REACH = 17;
/** How fast the ground calms down after a blow (ms), and how far the hardest one throws the eye (tiles). */
const QUAKE_CALMS = 190;
const QUAKE_FAR = 0.075;
/** A finish's clock starts over after this many seconds: a float in a shader has only so many digits. */
const CLOCK_ROUND = 3600;
/** Impacts heard per shot: a shotgun's ten would be one long crunch. */
const HEARD = 2;

export class Eyes3D implements Viewpoint {
  readonly camera = new THREE.PerspectiveCamera(60, 1.6, NEAR, FAR);
  readonly focus = new THREE.Vector2();
  readonly viewShown = 14;
  readonly detailView = 14;
  readonly wholeRoom = true;
  readonly fighters: Fighters3D;
  private readonly hands = new Hands3D();
  private readonly shots = new Shots3D();
  private readonly circle = new Circle3D();
  private readonly foes: Foes3D;
  private readonly shot: FirstPersonShot = { hands: null, shadowReach: SHADOW_REACH };
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly toward = new THREE.Vector3();
  private lens = "";
  private handsFor: number | null = null;

  constructor(overlay: Overlay) {
    this.fighters = new Fighters3D(overlay);
    this.foes = new Foes3D(overlay);
    this.camera.rotation.order = "YXZ";
  }

  /** Is the picture to be taken from here? */
  get isOn(): boolean {
    return live.mode !== "off" && world.room === "town";
  }

  /** Anything of the shooter's to draw in the town at all. */
  get isBusy(): boolean {
    const { royale, breakout } = fps.get();
    const isSpecial = royale !== null || breakout !== null || live.foes.size > 0;
    return live.ghosts.size > 0 || live.shots.length > 0 || live.falls.length > 0 || isSpecial || this.isOn;
  }

  mount(scene: THREE.Scene): void {
    scene.add(this.fighters.group, this.shots.group, this.hands.group, this.circle.group, this.foes.group);
  }

  unmount(): void {
    for (const o of [this.fighters, this.shots, this.hands, this.circle, this.foes])
      o.group.removeFromParent();
  }

  /** Which way the camera is from what it looks at, along the ground: for the walls that lower, and there are none. */
  towardCamera(): THREE.Vector3 {
    return this.toward.set(-Math.sin(live.yaw), 0, -Math.cos(live.yaw)).normalize();
  }

  /** Puts the camera where the eye is. `offset` takes the arena's tiles to the town's units. */
  aim(w: number, h: number, offset: readonly [number, number], now: number, calm: boolean): void {
    const { camera } = this;
    const { eye } = live;
    // The ground shakes: the eye is thrown about, but never where it looks, for that is where a shot goes.
    const q = calm ? 0 : live.quake * live.quake * QUAKE_FAR;
    camera.position.set(
      eye.x + offset[0] + Math.sin(now * 0.071) * q,
      eye.y + Math.sin(now * 0.093 + 1) * q,
      eye.z + offset[1] + Math.sin(now * 0.083 + 2) * q,
    );
    // A camera looks down its own -z.
    camera.rotation.set(live.pitch, live.yaw + Math.PI, live.roll + Math.sin(now * 0.05) * q * 0.4);
    const lens = `${live.fov.toFixed(3)}|${(w / h).toFixed(4)}`;
    if (lens !== this.lens) {
      this.lens = lens;
      camera.fov = live.fov;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    this.focus.set(camera.position.x, camera.position.z);
    // For the scripts, and for the numbers that float up from a hit.
    live.toScreen = (x, y, z) => {
      const p = this.to.set(x + offset[0], y, z + offset[1]).project(camera);
      return p.z > 1 ? null : [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h];
    };
  }

  /** Everything of the shooter's that moves, for a frame. */
  update(
    now: number,
    dt: number,
    offset: readonly [number, number],
    camera: THREE.Camera,
    size: readonly [number, number],
    calm: boolean,
  ): FirstPersonShot | null {
    const isOn = this.isOn;
    this.fighters.update(now, dt, offset, camera, isOn);
    const { royale, breakout, skew } = fps.get();
    finishClock.value = (now / 1000) % CLOCK_ROUND;
    live.quake *= Math.exp(-dt / QUAKE_CALMS);
    this.foes.update(breakout, now, dt, offset, camera, isOn, this.shots);
    this.circle.update(royale, Date.now() + skew, now, offset, camera.position);
    if (isOn) this.handle(now, dt, size, calm);
    for (const s of live.shots) {
      const isMine = isOn && (s.mine || s.id === live.through);
      if (!isMine) this.fighters.fired(s.id, now);
      const from = isMine ? this.myMuzzle() : this.fighters.muzzleOf(s.id, this.from);
      const isBlade = s.gun === "knife";
      for (const [i, end] of s.ends.entries()) {
        this.to.set(end.x + offset[0], end.y, end.z + offset[1]);
        if (isBlade && end.met === "sky") continue;
        const start = from ?? this.from.copy(this.to).setY(this.to.y + 0.01);
        // A handful of pellets needs no ten streaks.
        this.shots.shot(start, this.to, end.met, now, !isBlade && !!from && i % 3 === 0);
        if (i < HEARD && end.met !== "sky" && end.met !== "person") sounds.met(end.met as Stuff, end);
      }
    }
    live.shots.length = 0;
    this.shots.update(dt / 1000, now);
    if (!isOn) {
      this.hands.group.visible = false;
      return null;
    }
    this.shot.hands = this.hands.group.visible ? this.hands.camera : null;
    return this.shot;
  }

  private handle(now: number, dt: number, [w, h]: readonly [number, number], calm: boolean): void {
    const { hands } = this;
    if (live.hands) this.dress();
    hands.lens(w / h, live.hands?.aim ?? 0);
    bringForward(hands.camera);
    hands.camera.position.copy(this.camera.position);
    hands.camera.quaternion.copy(this.camera.quaternion);
    hands.camera.updateMatrixWorld();
    hands.update(live.hands, this.camera, dt / 1000, now, calm);
  }

  /** Whoever's eyes these are: their skin, and their sleeves. */
  private dress(): void {
    const id = live.through ?? world.selfId;
    if (this.handsFor === id && this.lookKey(id) === this.dressed) return;
    this.handsFor = id;
    this.dressed = this.lookKey(id);
    const info = fps.get().roster.find((f) => f.id === id);
    const saved = info?.look ?? world.avatars.get(id)?.info.look;
    if (!saved) return;
    const look = lookFrom2D(saved);
    this.hands.wear(look.skin, look.outfit[0]);
  }
  private dressed: unknown = null;
  private lookKey(id: number): unknown {
    return fps.get().roster.find((f) => f.id === id)?.look ?? world.avatars.get(id)?.info.look;
  }

  /**
   * The end of the gun in your hands, as a place in the town: the hands have a lens of their own, so where the muzzle
   * is on the screen is not where it is in the world.
   */
  private myMuzzle(): THREE.Vector3 {
    const { camera, hands } = this;
    const p = this.from.copy(hands.muzzle);
    if (!hands.group.visible) {
      // Through a telescope: from under the picture.
      return p.set(0, -0.12, -0.5).applyMatrix4(camera.matrixWorld);
    }
    p.applyMatrix4(camera.matrixWorldInverse);
    const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((hands.camera.fov * Math.PI) / 360);
    p.x *= k;
    p.y *= k;
    return p.applyMatrix4(camera.matrixWorld);
  }

  dispose(): void {
    this.unmount();
    this.fighters.dispose();
    this.shots.dispose();
    this.circle.dispose();
    this.foes.dispose();
  }
}

/** The arena's tiles to the town's units: its (0, 0) is a corner of a tile, the town's `toWorld` gives middles. */
export function offsetOf(view: RoomView): [number, number] {
  const [x, z] = view.toWorld(0, 0);
  return [x - 0.5, z - 0.5];
}
