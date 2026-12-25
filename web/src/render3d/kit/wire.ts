import type { Model, V3 } from "./kit.ts";

export const WIRE = "#2b2433";

/** A thin dark wire between two points. */
export function wire(m: Model, a: V3, b: V3, color = WIRE, w = 0.016): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const s = m.box([w, w, len], color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], 0.002);
  s.rotation.order = "YXZ";
  s.rotation.y = Math.atan2(dx, dz);
  s.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
  s.castShadow = false;
}

/** A point `u` (0 to 1) along a string from `a` to `b` that sags `sag` in the middle. */
export const along = (a: V3, b: V3, u: number, sag: number): V3 => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u),
  a[2] + (b[2] - a[2]) * u,
];
