/**
 * From what is held (keys, a stick) to a way to step: the vector on screen, turned by where the camera looks, and
 * slid along a wall when a diagonal is blocked. Pure, so it can be tested.
 */
import { type Facing, isDiagonal, type Way } from "@tokenmaxxing/core/world.ts";

/** The eight ways round from +x, a quarter turn being +z (down the map): the angles the cameras count in. */
const ROUND: readonly Way[] = [
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
  "up",
  "up-right",
];
const EIGHTH = Math.PI / 4;

/** Where the camera looks when up the screen is up the map. */
export const MAP_UP = -Math.PI / 2;

/**
 * Where the held directions push on screen, [right, up]: on each axis the most recently pressed wins, so opposite
 * keys cancel to the latest. `held` is oldest first.
 */
export function vectorOf(held: readonly Facing[]): [number, number] {
  let x = 0;
  let y = 0;
  for (const dir of held) {
    if (dir === "left") x = -1;
    else if (dir === "right") x = 1;
    else y = dir === "up" ? 1 : -1;
  }
  return [x, y];
}

/**
 * The nearest way to a push of `x` to the right and `y` forward, with the camera looking along `yaw` (radians,
 * 0 is +x). Null for no push.
 */
export function wayFromYaw(yaw: number, x: number, y: number): Way | null {
  if (!x && !y) return null;
  const eighth = Math.round((yaw + Math.atan2(x, y)) / EIGHTH);
  return ROUND[((eighth % 8) + 8) % 8]!;
}

/** The angle a way goes, in the same radians. */
export function angleOfWay(way: Way): number {
  return ROUND.indexOf(way) * EIGHTH;
}

/** The two straight ways a diagonal is made of. */
const partsOf = (way: Way): Facing[] => (isDiagonal(way) ? (way.split("-") as Facing[]) : [way]);

/**
 * The way to actually go: a diagonal that is blocked slides along whichever of its two straight ways is open,
 * `prefer` (the key pressed last) when both are or neither is.
 */
export function resolveStep(way: Way, open: (way: Way) => boolean, prefer: Facing | undefined): Way {
  if (!isDiagonal(way) || open(way)) return way;
  const parts = partsOf(way);
  const first = prefer && parts.includes(prefer) ? prefer : parts[0]!;
  return [first, ...parts.filter((p) => p !== first)].find(open) ?? first;
}
