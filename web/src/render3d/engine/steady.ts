/**
 * Holds a gliding picture still on its pixels. The camera is slid by under half a pixel, so that the world's origin lands
 * on a pixel's corner: whatever stands still is then drawn into the same pixels in the same way however the camera moves,
 * and no blade of grass, no roof's edge crawls as you walk. The fraction is put back when the picture is shown (`back`,
 * or `slid` where pixels are big), or whoever the camera follows would tremble instead.
 *
 * Not while it zooms or turns: nothing keeps its pixels then.
 */
import * as THREE from "three";

/** How long a resting camera takes to let go of the fraction, and a moving one to take it up again. */
const SETTLE_MS = 180;
/** Less than this many pixels between two frames is standing still. */
const STILL_PX = 0.01;

export class Steady {
  /** How far the picture is slid, in its pixels. */
  readonly slid = new THREE.Vector2();
  /** How much of that to put back: all of it as the camera glides, none at rest, where an unfiltered picture is sharpest. */
  readonly back = new THREE.Vector2();
  private readonly scale = new Float64Array(5);
  private readonly origin = new THREE.Vector2();
  private readonly by = new THREE.Vector2();
  private share = 0;
  private last = 0;

  /** Slides `camera`, about to draw a picture `w` by `h` pixels large at `now` (ms), until `release`. */
  hold(camera: THREE.OrthographicCamera, w: number, h: number, now: number): void {
    const m = camera.matrixWorldInverse.elements;
    const p = camera.projectionMatrix.elements;
    const scale = [(p[0]! * w) / 2, m[0]!, m[4]!, m[8]!, w];
    const same = scale.every((x, i) => Math.abs(x - this.scale[i]!) < 1e-7 * Math.max(1, Math.abs(x)));
    this.scale.set(scale);
    const x = ((m[12]! * p[0]! + p[12]!) * 0.5 + 0.5) * w;
    const y = ((m[13]! * p[5]! + p[13]!) * 0.5 + 0.5) * h;
    const glides = Math.abs(x - this.origin.x) + Math.abs(y - this.origin.y) > STILL_PX;
    this.origin.set(x, y);
    const step = Math.max(0, now - this.last) / SETTLE_MS;
    this.last = now;
    if (!same) {
      // The next picture to be held is shown right where this one was.
      this.share = 1;
      this.slid.set(0, 0);
      this.back.set(0, 0);
      return;
    }
    this.share = Math.min(1, Math.max(0, this.share + (glides ? step : -step)));
    this.slid.set(Math.round(x) - x, Math.round(y) - y);
    this.back.copy(this.slid).multiplyScalar(this.share);
    this.slide(camera, (-2 * this.slid.x) / (w * p[0]!), (-2 * this.slid.y) / (h * p[5]!));
  }

  /** Puts the camera back where it was. */
  release(camera: THREE.OrthographicCamera): void {
    if (this.by.x || this.by.y) this.slide(camera, -this.by.x, -this.by.y);
    this.by.set(0, 0);
  }

  private slide(camera: THREE.OrthographicCamera, x: number, y: number): void {
    this.by.set(x, y);
    camera.left += x;
    camera.right += x;
    camera.top += y;
    camera.bottom += y;
    camera.updateProjectionMatrix();
  }
}
