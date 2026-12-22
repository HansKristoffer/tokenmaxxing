/**
 * How somebody in the shooter stands: the gun at their shoulder and both hands on it, knees bent when they duck, the
 * whole of it turned to where they aim. Told apart at a glance across the square is what it is for: running, aiming,
 * reloading and ducking each have a shape of their own.
 */
import * as THREE from "three";
import type { Model } from "../kit/kit.ts";
import { walkPose } from "./motion.ts";

export interface Stance {
  /** Up positive, radians. */
  pitch: number;
  /** 0 standing, 1 ducked. */
  duck: number;
  /** Which way the feet go, relative to where they look. */
  heading: number;
  /** 0 to 1, each eased by whoever sets it. */
  aim: number;
  sprint: number;
  air: number;
  /** How far through a reload, or null. */
  reload: number | null;
  /** The kick of the last shot, 1 fading to 0. */
  kick: number;
  hold: "long" | "short" | "blade";
  /** Where the left hand holds it, along the gun. */
  fore: THREE.Vector3;
}

export const newStance = (): Stance => ({
  pitch: 0,
  duck: 0,
  heading: 0,
  aim: 0,
  sprint: 0,
  air: 0,
  reload: null,
  kick: 0,
  hold: "short",
  fore: new THREE.Vector3(),
});

interface Bones {
  body: Model;
  head: Model;
  arms: [Model, Model];
  legs: [Model, Model];
  knees: [Model, Model];
}

const DOWN = new THREE.Vector3(0, -1, 0);
const to = new THREE.Vector3();
const euler = new THREE.Euler();
const turn = new THREE.Quaternion();
/** A thigh, near enough: what the hips come down by when it lies flat. */
const DROP = 0.31;

/** Turns an arm so that it points from its shoulder at `at` (the chest's space). */
function reach(arm: Model, at: THREE.Vector3): void {
  to.copy(at).sub(arm.position).normalize();
  arm.quaternion.setFromUnitVectors(DOWN, to);
}

const hand = new THREE.Vector3();

/** Poses `b` for `s`, with the gun hung on `mount` (a child of the chest). `phase` and `weight` are the stride's. */
export function standArmed(b: Bones, mount: THREE.Object3D, s: Stance, phase: number, weight: number): void {
  const { body, head, arms, legs, knees } = b;
  // The right arm of somebody facing +z is at -x: the first of the two.
  const [right, left] = arms;
  const chest = right.parent!;

  // Backwards the stride runs backwards; sideways the hips turn halfway into it.
  const back = Math.cos(s.heading) < -0.2;
  const side = Math.sin(s.heading) * (back ? -1 : 1);
  const hips = Math.max(-0.75, Math.min(0.75, side * 0.75)) * weight;
  const w = walkPose(back ? -phase : phase, weight * (1 - 0.35 * s.duck));
  const wide = 1 + 0.35 * s.sprint;
  legs[0].rotation.set(w.leg * wide, 0, 0);
  legs[1].rotation.set(-w.leg * wide, 0, 0);
  knees[0].rotation.x = w.knee[0] * wide;
  knees[1].rotation.x = w.knee[1] * wide;
  if (s.air > 0) {
    legs[0].rotation.x += -0.75 * s.air;
    legs[1].rotation.x += 0.25 * s.air;
    knees[0].rotation.x += 1.1 * s.air;
    knees[1].rotation.x += 0.9 * s.air;
  }
  // Ducked: one knee up in front, the other under them.
  legs[0].rotation.x += -1.25 * s.duck;
  knees[0].rotation.x += 1.35 * s.duck;
  legs[1].rotation.x += 0.12 * s.duck;
  knees[1].rotation.x += 1.62 * s.duck;
  body.position.y = w.bob * (1 - s.duck) - DROP * s.duck;
  body.rotation.set(0, hips, 0);

  const long = s.hold === "long";
  const lean = 0.06 + 0.16 * s.sprint + 0.18 * s.duck + 0.05 * s.aim;
  // A rifle is shot side on: the shoulders turn, the head doesn't.
  const bladed = (long ? -0.32 : s.hold === "short" ? -0.12 : -0.2) * (1 - 0.6 * s.sprint);
  chest.rotation.set(lean - s.pitch * 0.35, bladed - hips, 0);
  head.rotation.set(-s.pitch * 0.5 - lean * 0.7, -bladed, 0);

  const shoulder = right.position;
  const ready = Math.max(s.aim, 0.35) * (1 - s.sprint);
  const pitch = s.pitch * 0.65 + lean * 0.8;
  // Where the grip is, in the chest's space: up at the cheek to aim, lower at the hip.
  mount.position.set(
    long ? -0.085 : -0.05,
    shoulder.y - 0.105 + 0.055 * ready - 0.05 * s.sprint,
    (long ? 0.215 : 0.3) - 0.035 * s.kick - 0.03 * s.sprint,
  );
  euler.set(-pitch - 0.14 * s.kick + 0.42 * s.sprint, -bladed * 0.85 + 0.75 * s.sprint, 0);
  if (s.hold === "blade") {
    // The blade goes out and across, and comes back.
    mount.position.set(-0.17 + 0.2 * s.kick, shoulder.y - 0.12, 0.25 + 0.12 * s.kick);
    euler.set(-0.5 + 0.4 * s.kick, 0.2 + 0.9 * s.kick, 0);
  }
  const r = s.reload;
  if (r !== null) {
    const tip = Math.sin(Math.PI * Math.min(1, r * 1.05));
    euler.x -= 0.35 * tip;
    euler.z += 0.5 * tip;
  }
  mount.quaternion.copy(turn.setFromEuler(euler));
  reach(right, mount.position);

  if (s.hold === "blade") {
    left.rotation.set(-0.5 - 0.3 * s.kick, 0, 0.25);
    return;
  }
  hand.copy(s.fore);
  if (r !== null) {
    // Down to the belt for another, and up to the gun with it.
    const away = Math.sin(Math.PI * Math.min(1, Math.max(0, (r - 0.08) / 0.6)));
    hand.set(0.02, -0.06, 0.06);
    hand.y -= 0.2 * away;
    hand.x += 0.12 * away;
  }
  reach(left, hand.applyQuaternion(mount.quaternion).add(mount.position));
}
