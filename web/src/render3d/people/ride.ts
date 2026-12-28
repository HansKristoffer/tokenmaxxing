/**
 * How somebody sits on a bycykel or a motorcycle: the back leant forward, both hands on the bars, the feet on whatever
 * goes round under them. The bike says where hands and feet are (`drive/bike3d.ts`), and the limbs are turned to reach
 * them. An arm has no elbow, so one that is a little short or long is drawn a little longer or shorter.
 */
import * as THREE from "three";
import type { Model } from "../kit/kit.ts";

/** In the rider's own units and space: the origin on the saddle, +z ahead, +x to their left. The right hand and foot come first. */
export interface Ride {
  /** Where the hips are. */
  hips: THREE.Vector3;
  hands: [THREE.Vector3, THREE.Vector3];
  /** The soles. */
  feet: [THREE.Vector3, THREE.Vector3];
  /** Radians: the back forwards, the shoulders round with the bars (left is more), and the head held up in a turn. */
  lean: number;
  twist: number;
  level: number;
  /** How far the knees point outwards, to one ahead: round a tank, or together. */
  knees: number;
  /** The pose they are in while it lasts, by name; null while a leg or an arm is on the move (`Avatar`'s freezing). */
  still: string | null;
}

export const newRide = (): Ride => ({
  hips: new THREE.Vector3(),
  hands: [new THREE.Vector3(), new THREE.Vector3()],
  feet: [new THREE.Vector3(), new THREE.Vector3()],
  lean: 0,
  twist: 0,
  level: 0,
  knees: 0,
  still: null,
});

interface Bones {
  body: Model;
  head: Model;
  arms: [Model, Model];
  legs: [Model, Model];
  knees: [Model, Model];
}

/** From the shoulder to the middle of the fist; a thigh; a shin, down to the sole. */
export const ARM = 0.33;
const THIGH = 0.18;
const SHIN = 0.225;
/** How much a limb may be drawn out or taken in. */
const STRETCH = [0.82, 1.18] as const;
const LEG_STRETCH = 1.16;
/** The head stays up by this share of the back's lean. */
const LOOKS_UP = 0.82;

const DOWN = new THREE.Vector3(0, -1, 0);
const spot = new THREE.Vector3();
const to = new THREE.Vector3();
const pole = new THREE.Vector3();
const thigh = new THREE.Vector3();
const shin = new THREE.Vector3();
const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const basis = new THREE.Matrix4();
const back = new THREE.Matrix4();

/** Turns an arm to hold on at `at`, in the chest's space. */
function reach(arm: Model, at: THREE.Vector3): void {
  to.copy(at).sub(arm.position);
  const far = to.length();
  arm.quaternion.setFromUnitVectors(DOWN, to.divideScalar(far || 1));
  arm.scale.set(1, THREE.MathUtils.clamp(far / ARM, ...STRETCH), 1);
}

/** Bends a leg so that its sole is at `at`, in the body's space, the knee towards `outwards` to one ahead. */
function step(leg: Model, knee: Model, at: THREE.Vector3, outwards: number): void {
  to.copy(at).sub(leg.position);
  const want = to.length() || 1;
  const long = THREE.MathUtils.clamp(want / ((THIGH + SHIN) * 0.995), 1, LEG_STRETCH);
  const [a, b] = [THIGH * long, SHIN * long];
  const far = THREE.MathUtils.clamp(want, Math.abs(a - b) + 0.02, a + b - 1e-4);
  to.divideScalar(want);
  pole.set(outwards, 0, 1);
  pole.addScaledVector(to, -pole.dot(to)).normalize();
  const cos = (a * a + far * far - b * b) / (2 * a * far);
  thigh
    .copy(to)
    .multiplyScalar(cos)
    .addScaledVector(pole, Math.sqrt(Math.max(0, 1 - cos * cos)));
  shin.copy(to).multiplyScalar(far).addScaledVector(thigh, -a).normalize();
  y.copy(thigh).negate();
  x.crossVectors(pole, to).normalize();
  z.crossVectors(x, y);
  leg.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  // All of it alike, or the bent half of it would come out skewed.
  leg.scale.setScalar(long);
  knee.rotation.set(Math.acos(THREE.MathUtils.clamp(thigh.dot(shin), -1, 1)), 0, 0);
}

export function rideOn({ body, head, arms, legs, knees }: Bones, r: Ride): void {
  const chest = arms[0].parent!;
  // The chest hangs from the hips, as the legs do.
  body.position.copy(r.hips);
  body.position.y -= chest.position.y;
  chest.rotation.set(r.lean, r.twist, 0);
  head.rotation.set(-r.lean * LOOKS_UP, -r.twist, r.level);
  chest.updateMatrix();
  back.copy(chest.matrix).invert();
  for (const i of [0, 1] as const) {
    reach(arms[i], spot.copy(r.hands[i]).sub(body.position).applyMatrix4(back));
    step(legs[i], knees[i], spot.copy(r.feet[i]).sub(body.position), (i ? 1 : -1) * r.knees);
  }
}
