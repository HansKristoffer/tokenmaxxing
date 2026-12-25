import type * as THREE from "three";
import { blockify } from "../kit/blocky.ts";
import { batchStatic, CHUNK } from "./batch.ts";

/**
 * Merges the parts of `root` that never move into a few meshes, once, as the stage does for a room (events are
 * built after it): a model of sixty little boxes becomes a handful of draw calls. `keep` names meshes that change
 * (a flame's colour). `root` may be hidden: it is shown while it is merged.
 */
export function mergeStill(root: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean = () => false): void {
  const was = root.visible;
  root.visible = true;
  blockify(root);
  batchStatic(root, (m) => m.userData.live === true || keep(m));
  root.visible = was;
}

/**
 * `mergeStill` for a model that stands round its parent's origin: there four of the batching's patches meet (`CHUNK`),
 * and it would be split between them. It is merged in the middle of one, and stays where it was.
 */
export function mergeCentred(root: THREE.Object3D): void {
  const { x, z } = root.position;
  root.position.x += CHUNK / 2;
  root.position.z += CHUNK / 2;
  mergeStill(root);
  root.position.x = x;
  root.position.z = z;
}
