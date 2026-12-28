/**
 * Whoever stands in a moving car's way hops aside, and whoever one has stopped on stands beside it: drawn only, their
 * tile stays. Both renderers ask here once a frame for each person.
 */
import { JUMP_MS } from "@tokenmaxxing/core/world.ts";
import { approach, hopHeight } from "../render3d/people/motion.ts";
import { live } from "./live.ts";
import { asideOf, type Box } from "./motion.ts";

/** Out of the way fast, back at leisure. */
const OUT_MS = 70;
const BACK_MS = 220;
/** A smaller hop than a jump of one's own. */
const HOP = 0.7;

interface Aside {
  x: number;
  y: number;
  hopAt: number;
}

const moved = new Map<number, Aside>();

export interface Step {
  dx: number;
  dy: number;
  /** How high off the ground, tiles. */
  lift: number;
}

const HERE: Step = { dx: 0, dy: 0, lift: 0 };

const boxes = function* (): Generator<Box & { speed: number }> {
  for (const c of live.cars.values())
    yield { x: c.x, y: c.y, a: c.a, speed: c.speed, length: c.model.length, width: c.model.width };
};

/** How far person `id`, standing at (x, y) in tiles going on inside them, is drawn from there. */
export function stepAside(id: number, x: number, y: number, now: number, dtMs: number): Step {
  const [tx, ty] = live.cars.size ? asideOf(x, y, boxes()) : [0, 0];
  let at = moved.get(id);
  if (!at) {
    if (!tx && !ty) return HERE;
    at = { x: 0, y: 0, hopAt: now };
    moved.set(id, at);
  }
  const tau = tx || ty ? OUT_MS : BACK_MS;
  at.x = approach(at.x, tx, dtMs, tau);
  at.y = approach(at.y, ty, dtMs, tau);
  const t = (now - at.hopAt) / JUMP_MS;
  const lift = hopHeight(t) * HOP;
  if (!tx && !ty && t >= 1 && Math.hypot(at.x, at.y) < 0.01) {
    moved.delete(id);
    return HERE;
  }
  return { dx: at.x, dy: at.y, lift };
}
