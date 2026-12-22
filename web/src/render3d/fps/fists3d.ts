/** The same fitted glove on a handle, under a barrel or curled round a magazine. */
import * as THREE from "three";
import { Model, tint, toon } from "../kit/kit.ts";

const PITCH = 0.0208;
export const FIRST_FINGER = -1.5 * PITCH;
export interface Fist {
  root: Model;
  wrist: THREE.Vector3;
  open(k: number): void;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const way = new THREE.Vector3();
const leather = "#303441",
  rubber = "#1c202b",
  pad = "#484f5e",
  seam = "#676f7c";

// Glove pieces by their centres, in millimetres. Model shares the shapes and cloth between hands.
function piece(
  on: Model,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 6,
) {
  return on.box([w / 1000, h / 1000, d / 1000], toon(c), [x / 1000, (y - h / 2) / 1000, z / 1000], r / 1000);
}
export function forearm(skin: string, sleeve: string): Model {
  const arm = new Model();
  piece(arm, skin, 0, -29, 0, 50, 73, 43, 12);
  piece(arm, skin, 0, -56, 0, 53, 32, 46, 11);
  piece(arm, sleeve, 0, -363, 0, 73, 600, 66, 12);
  piece(arm, tint(sleeve, -0.23), 0, -73, 0, 77, 25, 71, 9);
  piece(arm, tint(sleeve, -0.09), 0, -68, 0, 78, 13, 72, 6);
  piece(arm, rubber, 0, 2, 0, 54, 34, 47, 11);
  piece(arm, leather, 0, -10, 0, 56, 16, 49, 7);
  return arm;
}
export function reach(arm: THREE.Object3D, wrist: THREE.Vector3, elbow: THREE.Vector3): void {
  arm.position.copy(wrist);
  arm.quaternion.setFromUnitVectors(DOWN, way.subVectors(elbow, wrist).normalize());
}

/** The handle lies along x. The index passes through the ring independently of the palm's lean. */
export function fist(skin: string, hooked?: { lean: number }, sleeve = skin): Fist {
  const root = new Model();
  const shell = root.part([0, 0, 0]);
  // The claw crosses the palm diagonally. Keep the fingers on the handle and turn the cuff toward the elbow.
  if (hooked) {
    shell.scale.x = 0.88;
    shell.rotation.set(0.24, 0, 0.62);
  }
  const trim = new THREE.Color(pad).lerp(new THREE.Color(sleeve), 0.34);
  const tab = `#${trim.getHexString()}`;
  piece(shell, leather, 0, 4, 31, 85, 56, 35, 12);
  piece(shell, leather, 1, -22, 30, 74, 45, 34, 11);
  piece(shell, rubber, 2, -40, 29, 65, 21, 41, 9);
  // A single floating pad spans the knuckles, with its binding tucked under the leather.
  piece(shell, rubber, 1, 11, 45, 73, 30, 11, 5);
  piece(shell, pad, 1, 12, 47, 69, 25, 11, 5);
  piece(shell, seam, -6, 20, 52, 39, 2, 2);
  piece(shell, tab, 21, 20, 52, 9, 2, 2);
  piece(shell, tab, 0, 4, 52, 52, 3, 2);
  const strap = shell.part([0, -0.027, 0]);
  strap.rotation.z = hooked ? 0.18 : -0.09;
  piece(strap, rubber, 0, 0, 44, 65, 16, 8);
  piece(strap, tab, 5, 0, 47, 47, 12, 6);
  piece(strap, seam, -16, 0, 50, 3, 9, 2);
  piece(strap, rubber, 20, 0, 50, 8, 7, 2);
  const fingers: { base: Model; bend: Model; tip: Model; i: number }[] = [];
  for (let i = hooked ? 1 : 0; i < 4; i++) {
    const x = hooked ? -0.013 + (i - 1) * 0.019 : (i - 1.5) * PITCH;
    const drop = [-2, 0, -1, -5][i]!;
    const base = root.part([x, (25 + drop) / 1000, 0.023]);
    const w = hooked ? 19 : i === 3 ? 19.5 : 21;
    piece(base, leather, 0, 5, 0, w, 25, 29, 7);
    piece(base, pad, 0, 10, -16, w, 18, 32, 7);
    const bend = base.part([0, 0.01, -0.029]);
    piece(bend, leather, 0, -1, -10, w - 0.6, 18, 30, 7);
    const tip = bend.part([0, -0.002, -0.021]);
    piece(tip, leather, 0, -14, 0, w - 0.8, 39, 19, 7);
    piece(tip, rubber, 0, -32, 6, w - 1.6, 18, 26, 6);
    fingers.push({ base, bend, tip, i });
  }
  if (hooked) {
    // The glove leans across the ring. Bring the index back towards its centre before straightening it.
    const first = root.part([FIRST_FINGER - 0.007, 0.005, 0.012]);
    first.rotation.x = -hooked.lean;
    piece(first, leather, 0, 0, 8, 19, 22, 32);
    piece(first, pad, 0, 0, -18, 16, 16, 40);
    piece(first, rubber, 0, -8, -34, 16, 28, 17);
  }
  // The thumb web stays with the palm while the last joint swings away.
  piece(shell, leather, -30, -16, 23, 30, 46, 34, 10).rotation.z = 0.25;
  const thumb = root.part(hooked ? [-0.022, -0.031, 0.021] : [-0.032, -0.02, 0.024]);
  piece(thumb, leather, -5, 9, 0, 25, 38, 28, 9);
  piece(thumb, pad, -7, 26, -6, 22, 26, 23, 8).rotation.x = -0.45;
  piece(thumb, rubber, -7, 34, -13, 20, 19, 20, 7);
  const open = (k: number) => {
    for (const { base, bend, tip, i } of fingers) {
      base.rotation.x = k * (1.16 - 0.045 * i);
      base.rotation.z = (1.5 - i) * 0.048 * k;
      bend.rotation.x = 0.23 * k;
      tip.rotation.x = 0.9 * k;
    }
    thumb.rotation.z = (hooked ? 0.88 : 0.37) + k * 0.52;
    thumb.rotation.x = -0.25 + k * 0.48;
  };
  open(0);
  const wrist = shell.localToWorld(new THREE.Vector3(0.003, hooked ? -0.043 : -0.05, 0.029));
  return { root, wrist, open };
}
