/**
 * Mouse and keys in the shooter. While you play it hears them before the town does and keeps them; typing, and
 * whatever the browser wants for itself, goes by. The mouse is caught (pointer lock) as you go in. Where a window says
 * no (the Mac app's did before it had `mouse.rs`), it is loose: moving it over the picture turns you, holding it at an
 * edge goes on turning, out of the window it does nothing, and every click asks for it again. Caught or loose, there is
 * no cursor while you play (`html.fps-fight`): it is there for the pause menu and the chat.
 */
import { KEY } from "@tokenmaxxing/core/fps/body.ts";
import { PITCH_MAX, roundAngle } from "@tokenmaxxing/core/fps/fighter.ts";
import type { Slot } from "@tokenmaxxing/core/fps/guns.ts";
import { fps } from "./store.ts";

/** Radians for a push of one pixel, at a sensitivity of 1. */
const TURN = 0.0021;
/** Aiming, a push turns you less, by how much nearer things look and a little more. */
const AIM_TURN = 0.92;
/** By the physical key, so it is the same hand on every keyboard. */
const HELD: Record<string, number> = {
  KeyW: KEY.forward,
  ArrowUp: KEY.forward,
  KeyS: KEY.back,
  ArrowDown: KEY.back,
  KeyA: KEY.left,
  ArrowLeft: KEY.left,
  KeyD: KEY.right,
  ArrowRight: KEY.right,
  Space: KEY.jump,
  // Not Ctrl, as elsewhere: with W held, that closes the tab, and no page can keep a browser from it.
  KeyC: KEY.duck,
  ShiftLeft: KEY.sprint,
  ShiftRight: KEY.sprint,
  KeyR: KEY.reload,
};
const SLOTS: Record<string, Slot> = { Digit1: 0, Digit2: 1, Digit3: 2 };
/** Loose, this share of the picture at either edge goes on turning you. */
const EDGE = 0.12;
const EDGE_TURN = 2.4;

export interface Controls {
  /** What is held down (`KEY`). */
  keys: number;
  yaw: number;
  pitch: number;
  slot: Slot;
}

export interface KeyHooks {
  /** Is somebody playing, or looking on: neither on the pause menu nor typing? */
  active(): boolean;
  /** Is the shooter up at all? Then Tab, Escape and the rest are ours. */
  up(): boolean;
  /** How much narrower the picture is than usual, for turning slower through a scope. */
  zoom(): number;
  slots(): readonly unknown[];
  lastSlot(): Slot;
  menu(): void;
  chat(): void;
  /** E: whatever is in front of you. */
  use(): void;
  /** F: what is in your hands. */
  inspect(): void;
  /** Looking on: watching, or out of a Battle Royale. Clicks and arrows then go from one to the next. */
  looksOn(): boolean;
  /** The next one along, or the other way. */
  next(step: 1 | -1): void;
}

export const controls: Controls = { keys: 0, yaw: 0, pitch: 0, slot: 0 };
/** Bits seen down since the last tick was made: a tap between two ticks still counts. */
let tapped = 0;
let edge = 0;
/** Where the loose mouse was last seen. */
let lastAt: { x: number; y: number } | null = null;
let wheel = 0;

/** What is down for this tick. */
export function takeKeys(): number {
  const k = controls.keys | tapped;
  tapped = 0;
  return k;
}

export function release(): void {
  controls.keys = 0;
  tapped = 0;
  dropMouse();
}

/** The loose mouse is gone, out of the window or caught: it turns nobody, and where it was says nothing. */
export function dropMouse(): void {
  edge = 0;
  lastAt = null;
}

/**
 * How hard a loose mouse on (x, y) of a `width` × `height` window goes on turning you: -1 at its left edge, 1 at its
 * right. With a button held it is still heard of outside the window, where it is 0.
 */
export function edgeAt(x: number, y: number, width: number, height: number): number {
  if (x < 0 || x > width || y < 0 || y > height) return 0;
  const at = x / width;
  return at < EDGE ? (at - EDGE) / EDGE : at > 1 - EDGE ? (at - 1 + EDGE) / EDGE : 0;
}

const press = (bit: number): void => {
  controls.keys |= bit;
  tapped |= bit;
};
const letGo = (bit: number): void => {
  controls.keys &= ~bit;
};

function look(dx: number, dy: number, zoom: number): void {
  const { sensitivity, invertY } = fps.get().settings;
  const k = TURN * sensitivity * zoom * (zoom < 1 ? AIM_TURN : 1);
  controls.yaw = roundAngle(controls.yaw - dx * k);
  const up = invertY ? dy : -dy;
  controls.pitch = roundAngle(Math.min(PITCH_MAX, Math.max(-PITCH_MAX, controls.pitch + up * k)));
}

/** Once a frame: the slow turn of a loose mouse held at the edge. */
export function turnAtEdge(dtS: number): void {
  if (edge) controls.yaw = roundAngle(controls.yaw - edge * EDGE_TURN * fps.get().settings.sensitivity * dtS);
}

const typing = (e: Event): boolean =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

/** Listens until the returned function is called. `stage` is what the mouse is caught on. */
export function bindKeys(stage: HTMLElement, hooks: KeyHooks): () => void {
  const off: (() => void)[] = [];
  const on = <E extends Event>(target: EventTarget, name: string, fn: (e: E) => void) => {
    const f = fn as EventListener;
    target.addEventListener(name, f, true);
    off.push(() => target.removeEventListener(name, f, true));
  };
  /** Ours: neither the town nor the browser hears it. */
  const keep = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  on<KeyboardEvent>(window, "keydown", (e) => {
    if (!hooks.up() || typing(e) || e.metaKey || e.altKey) return;
    if (e.code === "Tab") {
      keep(e);
      fps.set({ board: true });
      return;
    }
    if (e.key === "Escape") {
      keep(e);
      hooks.menu();
      return;
    }
    if (e.key === "Enter" && hooks.active()) {
      keep(e);
      hooks.chat();
      return;
    }
    // On the pause menu the keys are the page's: buttons, sliders. But for E, which opened the shop and shuts it.
    if (!hooks.active()) {
      if (e.code === "KeyE" && !e.repeat && !(e.target instanceof HTMLSelectElement)) hooks.use();
      return;
    }
    if (hooks.looksOn()) {
      keep(e);
      if (!e.repeat && (e.code === "Space" || e.code === "KeyD" || e.code === "ArrowRight")) hooks.next(1);
      else if (!e.repeat && (e.code === "KeyA" || e.code === "ArrowLeft")) hooks.next(-1);
      return;
    }
    const bit = HELD[e.code];
    const slot = SLOTS[e.code];
    keep(e);
    if (bit) {
      if (!e.repeat) press(bit);
    } else if (slot !== undefined && hooks.slots()[slot]) controls.slot = slot;
    else if (e.code === "KeyQ" && !e.repeat) controls.slot = hooks.lastSlot();
    else if (e.code === "KeyE" && !e.repeat) hooks.use();
    else if (e.code === "KeyF" && !e.repeat) hooks.inspect();
  });
  on<KeyboardEvent>(window, "keyup", (e) => {
    if (e.code === "Tab") fps.set({ board: false });
    const bit = HELD[e.code];
    if (bit) letGo(bit);
  });

  on<PointerEvent>(window, "pointermove", (e) => {
    if (!hooks.active() || fps.get().mode !== "play") return;
    const { loose } = fps.get();
    if (!loose) {
      // Some mice, now and then, claim to have leapt across the desk.
      if (Math.abs(e.movementX) < 700 && Math.abs(e.movementY) < 700)
        look(e.movementX, e.movementY, hooks.zoom());
      return;
    }
    if (lastAt) look(e.clientX - lastAt.x, e.clientY - lastAt.y, hooks.zoom());
    lastAt = { x: e.clientX, y: e.clientY };
    edge = edgeAt(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
  });
  // Out of the window: no move will come to say so.
  on<PointerEvent>(window, "pointerout", (e) => {
    if (!e.relatedTarget) dropMouse();
  });
  on<MouseEvent>(stage, "mousedown", (e) => {
    if (!hooks.active()) return;
    keep(e);
    if (hooks.looksOn()) return hooks.next(e.button === 2 ? -1 : 1);
    if (fps.get().loose) void catchMouse(stage);
    if (e.button === 0) press(KEY.fire);
    if (e.button !== 2) return;
    if (fps.get().settings.holdAim) press(KEY.aim);
    else controls.keys ^= KEY.aim;
  });
  on<MouseEvent>(window, "mouseup", (e) => {
    if (e.button === 0) letGo(KEY.fire);
    if (e.button === 2 && fps.get().settings.holdAim) letGo(KEY.aim);
  });
  // The town's own clicks, menus and zooming wait.
  for (const name of ["click", "auxclick", "contextmenu", "dblclick"])
    on(stage, name, (e) => {
      if (hooks.up()) keep(e);
    });
  on<WheelEvent>(window, "wheel", (e) => {
    if (!hooks.active()) return;
    keep(e);
    if (fps.get().mode !== "play") return;
    wheel += e.deltaY;
    if (Math.abs(wheel) < 40) return;
    const step = wheel > 0 ? 1 : 2;
    wheel = 0;
    const slots = hooks.slots();
    for (let i = 1; i <= 2; i++) {
      const next = ((controls.slot + step * i) % 3) as Slot;
      if (slots[next]) {
        controls.slot = next;
        break;
      }
    }
  });
  on(window, "blur", release);
  return () => {
    release();
    for (const f of off) f();
  };
}

/**
 * Asks once, and says whether it worked. Browsers that answer with a promise are taken at its word: their events come
 * later, and the last refusal's would be mistaken for this one's.
 */
async function askForMouse(stage: HTMLElement, options?: { unadjustedMovement: boolean }): Promise<boolean> {
  const isCaught = () => document.pointerLockElement === stage;
  try {
    const asked = stage.requestPointerLock(options) as unknown as Promise<void> | undefined;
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
