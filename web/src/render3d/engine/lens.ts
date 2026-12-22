import type * as THREE from "three";

/** What the game looks through: the town's own orthographic camera, or the shooter's eyes. */
export type Lens = THREE.OrthographicCamera | THREE.PerspectiveCamera;

export const isEye = (c: THREE.Camera): c is THREE.PerspectiveCamera =>
  (c as THREE.PerspectiveCamera).isPerspectiveCamera === true;

/** What is held in the hands, drawn by a camera of its own over the world: nobody else sees it. */
export const HANDS_LAYER = 12;

/** What the pipeline is told about a first-person picture. */
export interface FirstPersonShot {
  /** Looks at what is in the hands (`HANDS_LAYER`), from the same place, or null when they are empty. */
  hands: THREE.PerspectiveCamera | null;
  /** The box the moving shadows are drawn for: round the eye, in world units. */
  shadowReach: number;
}

/** How much of the depth buffer the hands get: a sliver at the front, so they are never inside a wall. */
const HANDS_DEPTH = 0.01;
/** Squeezes a camera's depth into that sliver. Call after every `updateProjectionMatrix`. */
export function bringForward(c: THREE.PerspectiveCamera): void {
  const e = c.projectionMatrix.elements;
  for (const col of [0, 4, 8, 12]) e[col + 2] = e[col + 2]! * HANDS_DEPTH + e[col + 3]! * (HANDS_DEPTH - 1);
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
}
