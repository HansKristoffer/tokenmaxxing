/**
 * What drives: the keys and pad buttons of a car in one table, what is held of them, and from that what the car is
 * told. Pure, so letting go and the feel of a keyboard's wheel are tested.
 */
import { type CarModel, onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import type { CarInput } from "@tokenmaxxing/core/drive.ts";
import { BUTTON, type Pad } from "../game/gamepad.ts";

export type Action =
  | "gas"
  | "brake"
  | "left"
  | "right"
  | "handbrake"
  | "use"
  | "enter"
  | "camera"
  | "view"
  | "help"
  | "lights"
  | "back"
  | "reset"
  | "race"
  | "again";

/** The keys, by `KeyboardEvent.code` (where they are on the board, whatever the language types with them). */
export const KEYS: Record<Action, readonly string[]> = {
  gas: ["KeyW", "ArrowUp"],
  brake: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  handbrake: ["Space"],
  /** The driver's horn; riding along, the wheel when it is free. */
  use: ["KeyE"],
  enter: ["KeyF"],
  camera: ["KeyC"],
  view: ["KeyV"],
  help: ["KeyH"],
  lights: ["KeyL"],
  back: ["KeyQ"],
  reset: ["KeyR"],
  race: ["KeyT"],
  /** Practising: from the start once more. */
  again: ["Backspace"],
};

/**
 * The controller's buttons; the triggers are gas and brake, the left stick steers and the right looks round. A is the
 * handbrake, and the wheel for a passenger.
 */
export const PAD = {
  handbrake: BUTTON.a,
  wheel: BUTTON.a,
  horn: BUTTON.b,
  enter: BUTTON.y,
  camera: BUTTON.back,
  back: BUTTON.rb,
  again: BUTTON.x,
} as const;

/**
 * The only other keys that still do what they do in a car: chat, the menu, the map and zooming. Everything else is
 * swallowed, or the town would answer it.
 */
const PASSED = new Set(["Enter", "NumpadEnter", "Escape", "Tab", "KeyM", "Equal", "Minus", "Digit0"]);
/** And the browser's own function keys. */
export const passes = (code: string): boolean => PASSED.has(code) || /^F\d+$/.test(code);

/** A key and what it does, for the HUD; `short` belongs in the strip over the road, the rest only in the menu. */
export type Hint = readonly [key: string, does: string, short?: boolean];

/** What the HUD says when you get in, and again on H: driving, and riding along. */
const DRIVER_HINTS: readonly Hint[] = [
  ["W S", "gas, brake", true],
  ["A D", "steer", true],
  ["Space", "handbrake", true],
  ["E", "horn", true],
  ["C", "camera", true],
  ["M", "map", true],
  ["T", "race", true],
  ["F", "get out", true],
  ["Q", "look back"],
  ["L", "lights"],
  ["R", "back on the road"],
  ["V", "from above"],
  ["H", "these keys"],
];
const RIDER_HINTS: readonly Hint[] = [
  ["F", "get out", true],
  ["C", "camera", true],
  ["M", "map", true],
  ["T", "races"],
  ["Q", "look back"],
  ["V", "from above"],
  ["H", "these keys"],
];

/** The same keys, in the words of what one sits on. */
const ON_A_MOTORCYCLE: Record<string, string> = { handbrake: "rear brake", "get out": "get off" };
const ON_A_BYCYKEL: Record<string, string> = {
  "gas, brake": "pedal, brake",
  handbrake: "skid",
  horn: "bell",
  "get out": "get off",
};

/** The keys of whoever sits in or on a `model`, at the wheel or not. */
export function hintsOf(isDriver: boolean, model: Pick<CarModel, "build">): readonly Hint[] {
  const hints = isDriver ? DRIVER_HINTS : RIDER_HINTS;
  if (!onTwoWheels(model)) return hints;
  const words = model.build === "bicycle" ? ON_A_BYCYKEL : ON_A_MOTORCYCLE;
  return hints.map(([keys, does, isShort]) => [keys, words[does] ?? does, isShort]);
}

const BY_CODE = new Map(
  (Object.entries(KEYS) as [Action, readonly string[]][]).flatMap(([action, codes]) =>
    codes.map((code) => [code, action] as const),
  ),
);
export const actionOf = (code: string): Action | null => BY_CODE.get(code) ?? null;

/** The keys that are down. Two keys of one action hold it until both are up. */
export class Held {
  private readonly codes = new Set<string>();

  down(code: string): void {
    if (actionOf(code)) this.codes.add(code);
  }

  up(code: string): void {
    this.codes.delete(code);
  }

  has(action: Action): boolean {
    return KEYS[action].some((code) => this.codes.has(code));
  }

  /** The window lost focus, or typing began: the releases go elsewhere. */
  clear(): void {
    this.codes.clear();
  }
}

/**
 * A keyboard's wheel, in full locks a second: it turns in slower the faster one goes, so a tap at speed is a nudge
 * and not a swerve, and it comes back (or over) quickly.
 */
const TURN_IN = 6;
const TURN_SLOWS = 11;
const TURN_BACK = 10;

export function keyWheel(was: number, wanted: number, dtS: number, speed: number): number {
  const turningIn = wanted !== 0 && wanted * was >= 0 && Math.abs(wanted) > Math.abs(was);
  const rate = turningIn ? TURN_IN / (1 + Math.abs(speed) / TURN_SLOWS) : TURN_BACK;
  // Over to the other side: straight through the middle first, quickly.
  const by = rate * dtS;
  return was < wanted ? Math.min(wanted, was + by) : Math.max(wanted, was - by);
}

/** A stick is finer near the middle than at the edge. */
const STICK_CURVE = 1.6;
export const stickWheel = (x: number): number => Math.sign(x) * Math.abs(x) ** STICK_CURVE;

/** A thumb on a screen's wheel and pedals: the same three things a car is told. */
export type Touch = CarInput;

/** What the car is told this frame; `wheel` is what the keyboard's wheel is at. */
export function inputOf(held: Held, pad: Pad | null, wheel: number, touch?: Touch): CarInput {
  const keys = (held.has("gas") ? 1 : 0) - (held.has("brake") ? 1 : 0);
  const triggers = pad ? pad.gas - pad.brake : 0;
  const stick = pad ? stickWheel(pad.move[0]) : 0;
  return {
    gas: Math.max(-1, Math.min(1, keys + triggers + (touch?.gas ?? 0))),
    steer: touch?.steer || stick || wheel,
    handbrake: held.has("handbrake") || (pad?.pressed(PAD.handbrake) ?? false) || (touch?.handbrake ?? false),
  };
}

/** Which way the keys push the wheel. */
export const keySide = (held: Held): number => (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
