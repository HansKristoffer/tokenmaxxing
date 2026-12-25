import type * as THREE from "three";

/** The object at the top of what `o` hangs in: its scene, once it is in one. */
export function topOf(o: THREE.Object3D): THREE.Object3D {
  let top = o;
  while (top.parent) top = top.parent;
  return top;
}

export const inScene = (o: THREE.Object3D): boolean => (topOf(o) as THREE.Scene).isScene === true;

/** Whether `o` is `root` or somewhere below it. */
export function isUnder(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
