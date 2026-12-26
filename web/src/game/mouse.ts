/**
 * The mouse as a way of looking: catching it (pointer lock, shared with the shooter), and who holds it in the follow
 * view. There it turns the camera all the time, as in such games, unless something that needs a pointer is open. A
 * browser gives it away only for a click or a key, so the first step taken catches it; until then, and in a window that
 * never gives it, the free pointer turns the camera as it moves over the picture. Escape sets it free for the HUD, and
 * walking on takes it back.
 */
import { fps } from "../fps/store.ts";
import { storage } from "../storage.ts";
import { hud } from "../store.ts";

/**
 * Asks once, and says whether it worked. Browsers that answer with a promise are taken at its word: their events come
 * later, and the last refusal's would be mistaken for this one's.
 */
async function askForMouse(stage: HTMLElement, options?: { unadjustedMovement: boolean }): Promise<boolean> {
  const isCaught = () => document.pointerLockElement === stage;
  try {
    const asked = stage.requestPointerLock(options) as Promise<void> | undefined;
    if (asked) {
      await asked;
      return isCaught();
    }
  } catch {
    return false;
  }
  return new Promise((done) => {
    const settle = () => {
      document.removeEventListener("pointerlockchange", settle);
      document.removeEventListener("pointerlockerror", settle);
      clearTimeout(timer);
      done(isCaught());
    };
    const timer = setTimeout(settle, 1500);
    document.addEventListener("pointerlockchange", settle);
    document.addEventListener("pointerlockerror", settle);
  });
}

/** Catches the mouse. False when this window won't have it. Call it from a click or a key, or browsers refuse. */
export async function catchMouse(stage: HTMLElement): Promise<boolean> {
  if (!stage.requestPointerLock) return false;
  if (document.pointerLockElement === stage) return true;
  // Straight from the mouse, without the system's acceleration, where there is such a thing.
  return (await askForMouse(stage, { unadjustedMovement: true })) || askForMouse(stage);
}

// MARK: Who holds it

export interface Hold {
  /** The mouse should be turning the camera: the view from behind, and nothing open that needs a pointer. */
  allowed: boolean;
  caught: boolean;
  /** Take it back once allowed: the player had it, or asked, and has not let go of it themselves. */
  wanted: boolean;
  /** This window said no to a click or a key. */
  refused: boolean;
  /** The player let go of it, for a pointer to click with: it turns nothing until they walk on. */
  freed: boolean;
}

export type HoldEvent =
  | { is: "allowed"; allowed: boolean }
  /** A click on the picture, a walking key, or the key or button that switches the view. */
  | { is: "gesture" }
  /** The browser's word on who has it. `left`: it was lost with the window, not let go of. */
  | { is: "lock"; caught: boolean; left?: boolean }
  | { is: "refused" };

export const NOBODY: Hold = {
  allowed: false,
  caught: false,
  wanted: false,
  refused: false,
  freed: false,
};

/** What becomes of the mouse, and whether to ask for it or give it back. */
export function holdNext(h: Hold, e: HoldEvent): [Hold, "catch" | "drop" | null] {
  switch (e.is) {
    case "allowed": {
      if (e.allowed === h.allowed) return [h, null];
      const next = { ...h, allowed: e.allowed };
      if (!e.allowed) return [next, h.caught ? "drop" : null];
      return [next, h.wanted && !h.caught ? "catch" : null];
    }
    case "gesture":
      // Never without the player doing something, and never where it has no business.
      return h.allowed && !h.caught ? [{ ...h, wanted: true, freed: false }, "catch"] : [h, null];
    case "lock": {
      if (e.caught) return [{ ...h, caught: true, refused: false }, h.allowed ? null : "drop"];
      // Lost while it was allowed: Escape. It stays free until they walk on or click.
      const isFreed = h.allowed && !e.left;
      return [{ ...h, caught: false, wanted: h.wanted && !isFreed, freed: isFreed }, null];
    }
    case "refused":
      return [{ ...h, refused: true }, null];
  }
}

/** Whether the free pointer turns the camera as it moves: it could be caught, and nobody has asked for it back. */
export const isLoose = (h: Hold): boolean => h.allowed && !h.caught && !h.freed;

// MARK: Settings

const MODE_KEY = "tokenmaxxing.mouse";
export type MouseMode = "always" | "right";

export const mouseMode = {
  get: (): MouseMode => (storage.getItem(MODE_KEY) === "right" ? "right" : "always"),
  set: (mode: MouseMode): void => storage.setItem(MODE_KEY, mode),
};

/** How many pixels of a drag one pixel of the mouse counts as, at a sensitivity of 1. */
const PER_PIXEL = 0.5;
/** A press that moved further than this (CSS pixels) was a drag. */
const DRAG_PX = 6;

/** A push of the mouse as a drag of the view: the speed and the up-and-down the shooter has too. */
export function lookBy(dx: number, dy: number): [number, number] {
  const { sensitivity, invertY } = fps.get().settings;
  const k = PER_PIXEL * sensitivity;
  return [dx * k, dy * k * (invertY ? -1 : 1)];
}

// MARK: The page

export interface LookHooks {
  allowed(): boolean;
  /** The shooter is up: the mouse is its business (`fps/keys.ts`). */
  shooting(): boolean;
  turn(dx: number, dy: number): void;
}

let held: Hold = NOBODY;
let stage: HTMLElement | null = null;
let hooks: LookHooks | null = null;
/** Set while a click is made at the middle of the picture: it is for what is there, and walks nowhere. */
export const aimed = { on: false };
let hoveredAt = 0;
/** When it was last let go of. For a moment after an Escape a browser says no to everybody. */
let freedAt = Number.NEGATIVE_INFINITY;
const AGAIN_MS = 1400;
/** Where the free pointer is, while it is over the picture; and when `lookFrame` last ran. */
let loose: { x: number } | null = null;
let framedAt = 0;
/** In a window that never gives the mouse away, a pointer this near the side of it (CSS pixels) goes on turning, so fast. */
const EDGE = 28;
const EDGE_SPEED = 900;

function on(e: HoldEvent): void {
  const [next, ask] = holdNext(held, e);
  held = next;
  if (ask === "drop" && document.pointerLockElement === stage) document.exitPointerLock();
  if (ask === "catch" && stage) {
    // A refusal without a click or a key is only the browser's rule: the next step taken asks again.
    if (e.is === "gesture") void catchMouse(stage).then((got) => got || saidNo());
    else void catchMouse(stage);
  }
  const look = held.caught ? "caught" : held.allowed && held.freed ? "freed" : null;
  if (hud.get().mouseLook !== look) hud.set({ mouseLook: look });
}

/** The browser gave it to nobody: too soon after an Escape, which is asked once more, or never in this window. */
function saidNo(): void {
  if (performance.now() - freedAt > AGAIN_MS) on({ is: "refused" });
  else setTimeout(() => held.wanted && lookGesture(), AGAIN_MS);
}

/** Once a frame: whether the mouse may be held just now. */
export function lookFrame(now: number): void {
  if (!hooks) return;
  const dt = Math.min(100, now - framedAt);
  framedAt = now;
  on({ is: "allowed", allowed: hooks.allowed() });
  if (loose && held.refused && isLoose(held)) {
    const side = loose.x < EDGE ? -1 : loose.x > window.innerWidth - EDGE ? 1 : 0;
    if (side) hooks.turn((side * EDGE_SPEED * dt) / 1000, 0);
  }
  // What is under the dot is hovered, as under a pointer: names and price tags come up.
  if (held.caught && now - hoveredAt > 150) {
    hoveredAt = now;
    under()?.target.dispatchEvent(new PointerEvent("pointermove", under()!.at));
  }
}

/** The key or button that switches the view was used. */
export function lookGesture(): void {
  if (!hooks) return;
  on({ is: "allowed", allowed: hooks.allowed() });
  on({ is: "gesture" });
}

/** A step was taken by key: that is asking for the mouse, too. */
export function walkGesture(): void {
  if (!held.caught && !held.refused) lookGesture();
}

/** Lets go, when it is held: Escape, where the window leaves that to the page. */
export function freeMouse(): boolean {
  if (!held.caught || !stage) return false;
  document.exitPointerLock();
  return true;
}

function under() {
  const x = window.innerWidth / 2;
  const y = window.innerHeight / 2;
  const target = document.elementFromPoint(x, y);
  return target && { target, at: { clientX: x, clientY: y, bubbles: true, pointerId: 1, button: 0 } };
}

export function bindLook(el: HTMLElement, h: LookHooks): void {
  stage = el;
  hooks = h;
  document.addEventListener("pointerlockchange", () => {
    if (h.shooting()) {
      held = NOBODY;
      return hud.set({ mouseLook: null });
    }
    const caught = document.pointerLockElement === el;
    const left = !document.hasFocus();
    if (held.caught && !caught && !left) freedAt = performance.now();
    on({ is: "lock", caught, left });
  });
  // Free, it turns the camera while it moves over the picture, and not on its way across the HUD.
  window.addEventListener(
    "pointermove",
    (e) => {
      const isOver =
        e.pointerType === "mouse" && e.target instanceof HTMLCanvasElement && el.contains(e.target);
      loose = isOver && isLoose(held) ? { x: e.clientX } : null;
      if (loose && e.buttons === 0) h.turn(e.movementX, e.movementY);
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    loose = null;
  });
  window.addEventListener("mousemove", (e) => {
    // Some mice, now and then, claim to have leapt across the desk.
    if (held.caught && Math.abs(e.movementX) < 700 && Math.abs(e.movementY) < 700)
      h.turn(e.movementX, e.movementY);
  });
  // Caught, the pointer is nowhere: a press is for what is under the dot, and the browser's own events are not.
  const keep = (e: Event) => {
    if (!held.caught || !e.isTrusted) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  };
  window.addEventListener(
    "mousedown",
    (e) => {
      if (!keep(e) || e.button !== 0) return;
      const hit = under();
      if (!hit) return;
      aimed.on = true;
      hit.target.dispatchEvent(new PointerEvent("pointerdown", hit.at));
      hit.target.dispatchEvent(new PointerEvent("pointerup", hit.at));
      hit.target.dispatchEvent(new MouseEvent("click", hit.at));
      aimed.on = false;
    },
    true,
  );
  for (const name of ["click", "auxclick", "contextmenu", "dblclick"])
    window.addEventListener(name, keep, true);
  // A click on the picture catches it, and does nothing else. Not a finger's, and not the end of a drag.
  let press = { x: 0, y: 0, mouse: true };
  el.addEventListener(
    "pointerdown",
    (e) => {
      press = { x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse" };
    },
    true,
  );
  el.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted || !press.mouse || !(e.target instanceof HTMLCanvasElement)) return;
      if (!held.allowed || held.caught || Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PX)
        return;
      // Where the window refuses, clicks are ordinary clicks.
      if (!held.refused) e.stopImmediatePropagation();
      on({ is: "gesture" });
    },
    true,
  );
}
