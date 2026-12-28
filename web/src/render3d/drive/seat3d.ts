/** Somebody into a car, or onto two wheels: where their figure hangs, and what keeps it there. */
import * as THREE from "three";
import type { Avatar } from "../people/avatar.ts";
import type { Car3d } from "./car3d.ts";

/** Puts `avatar` in seat `i`. Before its first frame: what moves on it is found then. */
export function seatIn(car: Car3d, i: number, avatar: Avatar): void {
  const { at, size, facing = 0 } = car.seats[i]!;
  const { root } = avatar;
  root.position.copy(at);
  root.rotation.y = Math.PI / 2 - facing;
  root.scale.setScalar(size);
  const ride = car.riders?.[i];
  if (!ride) {
    avatar.pose = "sit";
    // In the body, so they lean and dive with it.
    car.body.add(root);
    return;
  }
  avatar.mount(ride);
  // Out in the open their legs are seen to go, and the batching finds what is in a limb no deeper down than this.
  car.root.add(root);
  carry(car, i, avatar);
}

/** After `car.pose`: whoever rides goes where it leans. */
export function carry(car: Car3d, i: number, { root }: Avatar): void {
  if (!car.riders) return;
  const { at, facing = 0 } = car.seats[i]!;
  const { body } = car;
  root.position.copy(at).applyQuaternion(body.quaternion).add(body.position);
  root.quaternion
    .setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI / 2 - facing)
    .premultiply(body.quaternion);
}
