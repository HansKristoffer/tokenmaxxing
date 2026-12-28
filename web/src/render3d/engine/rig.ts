import * as THREE from "three";
import { storage } from "../../storage.ts";
import { approach } from "../people/motion.ts";

/** The floor a room covers, in world units, and how tall its walls are. */
export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

/** How a room wants to be seen. */
interface Framing {
  /** The picture's height in world units when the player hasn't zoomed. */
  view: number;
  bounds: Bounds;
}

const BASE_AZIMUTH = Math.PI / 4;
// The camera's tilt is the 2:1 slope (tan = 1/2) that pixel-art isometrics use.
const ELEVATION = Math.atan(0.5);
const SIN_EL = Math.sin(ELEVATION);
const COS_EL = Math.cos(ELEVATION);
export const VIEW_DISTANCE = 60;
const FAR = 160;
const ZOOM_STEP = 0.8;
const ZOOM_EASE_MS = 80;
/** Maximum change in log magnification per millisecond, and per frame after a stall. */
const ZOOM_SPEED = 0.0036;
const MAX_ZOOM_DELTA = 0.12;
const ZOOM_QUIET_MS = 140;
const ZOOM_EPSILON = 0.0001;
const MIN_VIEW = 3.5;
/**
 * The player stands this far (of the free height) below its middle: what lies ahead, up the screen, is what you
 * need to see.
 */
const LOW_BIAS = 0.14;
const ZOOM_KEY = "tokenmaxxing.zoom3d";

const rightOf = (az: number): [number, number] => [Math.cos(az), -Math.sin(az)];
const awayOf = (az: number): [number, number] => [-Math.sin(az), -Math.cos(az)];
const azimuthOf = (quarter: number) => BASE_AZIMUTH + (quarter * Math.PI) / 2;

/** The floor corners of a room, measured along the screen's right and away directions at `azimuth`. */
function screenExtent(b: Bounds, azimuth: number) {
  const [rx, rz] = rightOf(azimuth);
  const [ax, az] = awayOf(azimuth);
  let r0 = Infinity;
  let r1 = -Infinity;
  let a0 = Infinity;
  let a1 = -Infinity;
  for (const [x, z] of [
    [b.minX, b.minZ],
    [b.maxX, b.minZ],
    [b.minX, b.maxZ],
    [b.maxX, b.maxZ],
  ] as const) {
    const r = x * rx + z * rz;
    const a = x * ax + z * az;
    r0 = Math.min(r0, r);
    r1 = Math.max(r1, r);
    a0 = Math.min(a0, a);
    a1 = Math.max(a1, a);
  }
  return { r0, r1, a0, a1 };
}

/**
 * The picture height (world units) at which a room's whole floor fits at `azimuth` for `aspect` (width over
 * height), walls included. Zooming out stops here: past it there is only void.
 */
export function fitView(b: Bounds, aspect: number, azimuth = BASE_AZIMUTH): number {
  const { r0, r1, a0, a1 } = screenExtent(b, azimuth);
  // The 1.06 leaves a sliver of margin round the room.
  return Math.max(((a1 - a0) * SIN_EL + b.height * COS_EL) * 1.06, ((r1 - r0) / aspect) * 1.06);
}

/**
 * The isometric orthographic camera of the 3D game: it follows a point on the floor, turns a quarter at a
 * time, zooms continuously, can be panned off the player for a look round, and never shows past the room.
 */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, FAR);
  /** Quarter turns from the default view; the shown azimuth catches up with it. */
  quarter = 0;
  azimuth = BASE_AZIMUTH;
  /** Zoom steps in (+) or out (-) from the room's own framing; saved. */
  level = 0;
  /** Where the picture's middle is on the floor (x, z) and how big it is. */
  readonly focus = new THREE.Vector2();
  viewShown = 10;
  /** Stable picture height for shadow bounds and subpixel trim during a zoom. */
  detailView = this.viewShown;
  private gestureDelta = 0;
  private zoomIdle = Infinity;
  private pan: [number, number] = [0, 0];
  /** The floor point followed last frame: a pan only goes as far as the picture can. */
  private followed: [number, number] = [0, 0];
  private framing: Framing = { view: 10, bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10, height: 2.6 } };
  private aspect = 1.6;
  /**
   * The part of the screen the HUD leaves free (fractions of the width and height) and its centre's offset from
   * the screen's, in half-screens.
   */
  private free = { fx: 1, fy: 1, cx: 0, cy: 0 };
  private freeTo = { fx: 1, fy: 1, cx: 0, cy: 0 };
  private placed = false;

  constructor(
    private readonly store: Pick<Storage, "getItem"> & Partial<Pick<Storage, "setItem">> = storage,
  ) {
    const saved = Number(store.getItem(ZOOM_KEY));
    if (Number.isFinite(saved)) this.level = Math.max(-6, Math.min(8, saved));
  }

  /** A new room: its framing, and the picture jumps to the player instead of gliding. */
  frame(f: Framing): void {
    this.framing = f;
    this.pan = [0, 0];
    this.placed = false;
  }

  setAspect(aspect: number): void {
    this.aspect = Math.max(0.2, aspect);
  }

  /**
   * The HUD's panels cover `left`/`top`/`right`/`bottom` pixels of a w x h screen: the player and the room's
   * framing then centre in what is left. The picture eases there.
   */
  setInsets(left: number, top: number, right: number, bottom: number, w: number, h: number): void {
    const fx = Math.max(0.4, 1 - (left + right) / w);
    const fy = Math.max(0.4, 1 - (top + bottom) / h);
    this.freeTo = { fx, fy, cx: (left - right) / w, cy: (top - bottom) / h };
  }

  /** The levels the player can zoom to in this room: out to the whole room, in to a close-up. */
  private range(): { base: number; min: number; max: number } {
    const fit = this.fitNow();
    const base = Math.min(this.framing.view, fit);
    const ln = Math.log(ZOOM_STEP);
    return {
      base,
      min: Math.min(0, Math.ceil(Math.log(fit / base) / ln - 1e-9)),
      max: Math.max(0, Math.floor(Math.log(Math.min(MIN_VIEW, base) / base) / ln + 1e-9)),
    };
  }

  /** The view height asked for: the room's own, zoomed, never wider than the room. */
  targetView(): number {
    const { base, min, max } = this.range();
    return (base * ZOOM_STEP ** Math.max(min, Math.min(max, this.level))) / this.free.fy;
  }

  /** Buttons and keys move by whole steps or reset. Gestures can move by part of a step. */
  zoom(step: number, gesture = false): void {
    if (!Number.isFinite(step) || (gesture && step === 0)) return;
    const { min, max } = this.range();
    const kept = Math.max(min, Math.min(max, this.level));
    const next = step === 0 ? 0 : Math.max(min, Math.min(max, kept + step));
    if (next === this.level) return;
    this.gestureDelta = gesture ? this.gestureDelta + (next - kept) : 0;
    this.level = next;
    this.zoomIdle = 0;
  }

  get zooming(): boolean {
    return this.zoomIdle !== Infinity;
  }

  /** Persist once per gesture, including when leaving before the camera settles. */
  flushZoom(): void {
    if (!this.zooming) return;
    this.store.setItem?.(ZOOM_KEY, String(this.level));
    this.zoomIdle = Infinity;
  }

  private updateZoom(dtMs: number, jump: boolean): void {
    let target = this.targetView();
    const delta = this.gestureDelta;
    this.gestureDelta = 0;
    // If a reversal would still move the picture the old way, discard the unshown travel.
    // Use the net movement of both fingers since the last frame, so a twist can't cause drift.
    if (!jump && Math.abs(delta) > ZOOM_EPSILON && delta * (target - this.viewShown) > 0) {
      const { base, min, max } = this.range();
      const shown = Math.log((this.viewShown * this.free.fy) / base) / Math.log(ZOOM_STEP);
      this.level = Math.max(min, Math.min(max, shown + delta));
      target = this.targetView();
    }

    // Ease magnification in log space so opposite gestures cover the same distance on screen.
    const distance = Math.abs(Math.log(target / this.viewShown));
    if (jump || distance < ZOOM_EPSILON) this.viewShown = target;
    else {
      // Travel at the speed limit until the exponential ease is slower. Split a frame at
      // that point so the same elapsed time gives the same view at different refresh rates.
      const cruise = Math.min(dtMs, Math.max(0, distance / ZOOM_SPEED - ZOOM_EASE_MS));
      const change = approach(cruise * ZOOM_SPEED, distance, dtMs - cruise, ZOOM_EASE_MS);
      this.viewShown *= Math.exp(Math.sign(target - this.viewShown) * Math.min(MAX_ZOOM_DELTA, change));
    }

    if (this.zooming) {
      this.zoomIdle += dtMs;
      if (this.zoomIdle >= ZOOM_QUIET_MS && Math.abs(target / this.viewShown - 1) < 0.02) this.flushZoom();
    }
    // The existing map still covers a closer view. When pulling back, expand straight to the
    // requested coverage before the picture outruns the shadow margin.
    if (!this.placed || !this.zooming || this.viewShown > this.detailView * 1.1) this.detailView = target;
  }

  private fitNow(): number {
    return fitView(this.framing.bounds, (this.aspect * this.free.fx) / this.free.fy, azimuthOf(this.quarter));
  }

  rotate(step: 1 | -1): void {
    this.quarter = (((this.quarter + step) % 4) + 4) % 4;
  }

  /** Moves the look-at point by screen pixels (a drag). `h` is the window height in pixels. */
  panBy(dx: number, dy: number, h: number): void {
    const per = this.viewShown / h;
    const [rx, rz] = rightOf(this.azimuth);
    const [ax, az] = awayOf(this.azimuth);
    const r = -dx * per;
    const a = (dy * per) / SIN_EL;
    const [x, z] = this.followed;
    const wantX = x + this.pan[0] + rx * r + ax * a;
    const wantZ = z + this.pan[1] + rz * r + az * a;
    const [cx, cz] = this.clamp(wantX, wantZ);
    this.pan = [cx - x, cz - z];
  }

  panned(): boolean {
    return this.pan[0] !== 0 || this.pan[1] !== 0;
  }

  /** Eases the pan back to the player (they walked on). */
  easePan(dtMs: number): void {
    this.pan = [approach(this.pan[0], 0, dtMs, 260), approach(this.pan[1], 0, dtMs, 260)];
    if (Math.hypot(...this.pan) < 0.01) this.pan = [0, 0];
  }

  /**
   * Moves the camera for a frame of `dtMs` following the floor point (`x`, `z`). `snap` jumps there.
   * Returns nothing: read `camera`.
   */
  update(dtMs: number, x: number, z: number, snap = false): void {
    const jump = snap || !this.placed;
    // Each ease covers 63% of a change per this many ms (`approach`'s time constant), so a larger number is
    // slower.
    const tau = jump ? 0 : dtMs;

    // The turn: the shown azimuth takes the short way to the nearest equivalent of the target.
    const target = azimuthOf(this.quarter);
    let delta = (target - this.azimuth) % (Math.PI * 2);
    if (delta > Math.PI) delta -= Math.PI * 2;
    else if (delta < -Math.PI) delta += Math.PI * 2;
    this.azimuth = jump ? target : this.azimuth + delta * (1 - Math.exp(-tau / 85));
    if (Math.abs(delta) < 0.0005) this.azimuth = target;

    const f = this.free;
    const to = this.freeTo;
    if (jump) {
      this.free = { ...to };
    } else {
      this.free = {
        fx: approach(f.fx, to.fx, tau, 140),
        fy: approach(f.fy, to.fy, tau, 140),
        cx: approach(f.cx, to.cx, tau, 140),
        cy: approach(f.cy, to.cy, tau, 140),
      };
    }
    this.updateZoom(dtMs, jump);

    this.followed = [x, z];
    const [fx, fz] = this.clamp(x + this.pan[0], z + this.pan[1]);
    if (jump) {
      this.focus.set(fx, fz);
    } else {
      this.focus.set(approach(this.focus.x, fx, tau, 120), approach(this.focus.y, fz, tau, 120));
    }
    this.placed = true;
    this.aim();
  }

  /** Keeps the picture inside the room (centred, on an axis where the room is smaller than the picture). */
  private clamp(x: number, z: number): [number, number] {
    const [rx, rz] = rightOf(this.azimuth);
    const [ax, az] = awayOf(this.azimuth);
    const hw = (this.viewShown / 2) * this.aspect * this.free.fx;
    const hf = (this.viewShown / 2 / SIN_EL) * this.free.fy;
    const { r0, r1, a0, a1 } = screenExtent(this.framing.bounds, this.azimuth);
    // Walls at the far side rise into the picture: their tops are further "away" on screen.
    const wallTop = a1 + this.framing.bounds.height * (COS_EL / SIN_EL);
    const fit = (v: number, lo: number, hi: number, half: number) =>
      hi - lo <= half * 2 ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, v));
    const r = fit(x * rx + z * rz, r0, r1, hw);
    const a = fit(x * ax + z * az, a0, wallTop, hf);
    return [r * rx + a * ax, r * rz + a * az];
  }

  /** Puts the camera where `focus` and the angles say, and sizes the frustum. */
  private aim(): void {
    const c = this.camera;
    const half = this.viewShown / 2;
    // The HUD's free area is not the screen's middle: slide the window so the look-at point lands in its
    // middle.
    const sx = -this.free.cx * half * this.aspect;
    const sy = (this.free.cy + LOW_BIAS * this.free.fy) * half;
    c.left = -half * this.aspect + sx;
    c.right = half * this.aspect + sx;
    c.top = half + sy;
    c.bottom = -half + sy;
    // At full zoom out the near plane can slice the beach off the bottom of the picture. Back up along
    // the same line of sight, leaving a room's height above and below ground at the two ends of the view.
    const edge = Math.max(c.top, -c.bottom);
    const distance = Math.max(VIEW_DISTANCE, c.near + (edge * COS_EL + this.framing.bounds.height) / SIN_EL);
    c.far = Math.max(FAR, 2 * distance);
    const t = new THREE.Vector3(this.focus.x, 0.5, this.focus.y);
    c.position.set(
      t.x + distance * COS_EL * Math.sin(this.azimuth),
      t.y + distance * SIN_EL,
      t.z + distance * COS_EL * Math.cos(this.azimuth),
    );
    c.lookAt(t);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** The direction from the room to the camera on the floor (for lowering the walls in front). */
  towardCamera(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.azimuth), 0, Math.cos(this.azimuth));
  }
}
