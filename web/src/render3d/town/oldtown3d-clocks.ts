/**
 * The old town's clocks: the four faces of the tower and the clockmaker's own. All of them show the town's time. A face is
 * still and bakes with its wall; the hands of all of them are one draw, turned when the minute does.
 */
import * as THREE from "three";
import { glow, type Model, toon } from "../kit/kit.ts";
import { addMesh, full, lit, picture } from "./oldtown3d-kit.ts";

const INK = "#2b2433";
const DIAL = 128;

/** A clock's face, `r` across to its rim, facing +z with its middle at `at`. Its hands are put on by `clockHands`. */
export function clockFace(
  m: Model,
  r: number,
  at: [number, number, number],
  face: string,
  rim: string,
): void {
  const p = m.part(at);
  p.cyl(r + 0.05, 0.05, rim, [0, 0, 0], r + 0.05, 20).rotation.x = Math.PI / 2;
  const dial = picture(`dial:${face}`, DIAL, DIAL, (g) => {
    g.fillStyle = face;
    g.fillRect(0, 0, DIAL, DIAL);
    g.fillStyle = INK;
    for (let i = 0; i < 12; i++) {
      const isQuarter = i % 3 === 0;
      g.save();
      g.translate(DIAL / 2, DIAL / 2);
      g.rotate((i * Math.PI) / 6);
      g.fillRect(isQuarter ? -4 : -3, -58, isQuarter ? 8 : 5, isQuarter ? 18 : 12);
      g.restore();
    }
  });
  const disc = addMesh(p, new THREE.CircleGeometry(r, full() ? 20 : 12), dial, [0, 0, 0.055], false);
  // Lit from behind after dark. A big one shines down on its square.
  const shine = glow("#ffffff", dial.map!);
  shine.color.set("#ffdc96").multiplyScalar(0.62);
  lit(disc, shine, r > 0.4 ? 1.2 : 0, 4);
  p.part([0, 0, 0.075]).userData.clock = r;
}

export interface Hands {
  mesh: THREE.InstancedMesh;
  /** Puts every clock to this many minutes past midnight. */
  show: (minutes: number) => void;
}

/** The hands of every clock under `root`, which must stand where it is going to. */
export function clockHands(root: THREE.Object3D): Hands {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const clocks: { at: THREE.Matrix4; r: number }[] = [];
  root.traverse((o) => {
    const r = o.userData.clock as number | undefined;
    if (r) clocks.push({ at: new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld), r });
  });
  const hand = new THREE.BoxGeometry(1, 1, 0.014).translate(0, 0.42, 0);
  const mesh = new THREE.InstancedMesh(hand, toon(INK), clocks.length * 2);
  mesh.name = "hands";
  mesh.userData.live = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  const [m, turn] = [new THREE.Matrix4(), new THREE.Matrix4()];
  let shown = -1;
  return {
    mesh,
    show: (minutes) => {
      const now = Math.floor(minutes);
      if (now === shown) return;
      shown = now;
      clocks.forEach(({ at, r }, i) => {
        const hour = ((now / 60) % 12) / 12;
        for (const [k, past, wide, long, lift] of [
          [0, hour, 0.14, 0.56, 0],
          [1, (now % 60) / 60, 0.09, 0.84, 0.014],
        ] as const) {
          turn.makeRotationZ(-past * Math.PI * 2).scale(new THREE.Vector3(r * wide, r * long, 1));
          mesh.setMatrixAt(i * 2 + k, m.makeTranslation(0, 0, lift).premultiply(at).multiply(turn));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
