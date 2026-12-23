/**
 * A controller, read once a frame: sticks with their dead zones and curves, the two triggers and the buttons of
 * the standard layout. On foot `input.ts` reads it; a driver reads the same frame's `pad`.
 */

/** The standard layout's buttons (the W3C "standard" mapping). */
export const BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  back: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** A stick this far from the middle is at rest: worn sticks don't come all the way back. */
export const DEAD_ZONE = 0.18;
const TRIGGER_DEAD = 0.05;
/** How far a stick is pushed, past the dead zone, to run. */
export const RUN_PUSH = 0.9;
/** The look stick's curve: fine near the middle, quick at the edge. */
const LOOK_CURVE = 2;

export type Stick = [x: number, y: number];

/**
 * A stick past its dead zone, 0 to 1 long and shaped by `curve` (1 is straight). The dead zone is round, so
 * diagonals are not favoured.
 */
export function stick(x: number, y: number, curve = 1, dead = DEAD_ZONE): Stick {
  const length = Math.hypot(x, y);
  if (length <= dead) return [0, 0];
  const push = Math.min(1, (length - dead) / (1 - dead)) ** curve;
  return [(x / length) * push, (y / length) * push];
}

export const trigger = (value: number): number =>
  value <= TRIGGER_DEAD ? 0 : Math.min(1, (value - TRIGGER_DEAD) / (1 - TRIGGER_DEAD));

export interface Pad {
  connected: boolean;
  /** The left stick and the d-pad, [right, forward]. */
  move: Stick;
  /** The right stick, [right, down]. */
  look: Stick;
  gas: number;
  brake: number;
  pressed(button: number): boolean;
  justPressed(button: number): boolean;
}

/** The parts of a `Gamepad` this reads. */
export interface RawPad {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** A frame of the controller: `raw` now, `before` what was held last frame. */
export function padOf(raw: RawPad | null, before: ReadonlySet<number>): Pad & { down: Set<number> } {
  const down = new Set<number>();
  raw?.buttons.forEach((b, i) => {
    if (b.pressed) down.add(i);
  });
  const axis = (i: number) => raw?.axes[i] ?? 0;
  const pushed = (i: number) => (down.has(i) ? 1 : 0);
  const dx = pushed(BUTTON.right) - pushed(BUTTON.left);
  const dy = pushed(BUTTON.up) - pushed(BUTTON.down);
  return {
    connected: raw !== null,
    move: dx || dy ? [dx * Math.SQRT1_2, dy * Math.SQRT1_2] : stick(axis(0), -axis(1)),
    look: stick(axis(2), axis(3), LOOK_CURVE),
    gas: trigger(raw?.buttons[BUTTON.rt]?.value ?? 0),
    brake: trigger(raw?.buttons[BUTTON.lt]?.value ?? 0),
    pressed: (button) => down.has(button),
    justPressed: (button) => down.has(button) && !before.has(button),
    down,
  };
}

let frame = -1;
let last = padOf(null, new Set());

/** The controller this frame: read on the first call with a new `now`, the same answer for the rest of the frame. */
export function readPad(now: number): Pad {
  if (now === frame) return last;
  frame = now;
  const pads = typeof navigator !== "undefined" ? (navigator.getGamepads?.() ?? []) : [];
  const raw = [...pads].find((p) => p?.connected && p.mapping === "standard") ?? null;
  last = padOf(raw, last.down);
  return last;
}
