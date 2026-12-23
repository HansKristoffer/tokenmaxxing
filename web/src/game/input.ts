import { thingAt } from "@tokenmaxxing/core/district.ts";
import { STALL_CHAR } from "@tokenmaxxing/core/julemarked.ts";
import { SHOP_STALL_IDS, STALL_TABS } from "@tokenmaxxing/core/julemarked-shop.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { slotAt } from "@tokenmaxxing/core/market.ts";
import { canTurn } from "@tokenmaxxing/core/office.ts";
import { GARAGE, GARAGE_DOOR, TOWNHOUSE, townhouseAt } from "@tokenmaxxing/core/old-town.ts";
import { greeting } from "@tokenmaxxing/core/shopkeepers.ts";
import {
  CASE_BOARD_TILE,
  displayTab,
  SHOP_DOOR_CHAR,
  SHOP_ROOM,
  type ShopId,
  shelfAt,
  shopOfRoom,
} from "@tokenmaxxing/core/shoprooms.ts";
import { STAR_COUNTER } from "@tokenmaxxing/core/stars.ts";
import { STATUE_TILE } from "@tokenmaxxing/core/statue.ts";
import { stepPace } from "@tokenmaxxing/core/street.ts";
import {
  DIRS,
  dropName,
  type Facing,
  facingOf,
  isFacing,
  JUMP_MS,
  ownPieceAt,
  RUN_STEP_MS,
  route,
  SNEAK_STEP_MS,
  type StepResult,
  stepCost,
  stepTarget,
  WALK_STEP_MS,
  type Way,
} from "@tokenmaxxing/core/world.ts";
import { blocksCar } from "../drive/session.ts";
import { live } from "../fps/live.ts";
import { conn, refreshWallet } from "../net.ts";
import { storage } from "../storage.ts";
import { chatBeside, hud, type Panel, type ShopPageTab } from "../store.ts";
import { basementInteract } from "./basement.ts";
import { bindWheel, camera, viewHooks, zoom } from "./camera.ts";
import { chalkboardText } from "./chalkboard.ts";
import { clocksText } from "./clocks.ts";
import { driver, follow, isDriving, type Prompt, townView } from "./follow.ts";
import { bindGhost, ghost, recordTake, tickGhost } from "./furniture.ts";
import { BUTTON, type Pad, RUN_PUSH, readPad } from "./gamepad.ts";
import { gameHits } from "./games.ts";
import { blocksGrave, graveInteract } from "./graveyard.ts";
import { MAP_UP, resolveStep, vectorOf, wayFromYaw } from "./heading.ts";
import { buildingAt, companyOnPlot, doorOf, peekHits } from "./houses.ts";
import { keynoteInteract } from "./keynote.ts";
import { chipHits, signHits } from "./labels.ts";
import { blocksLaunch, launchInteract } from "./launch.ts";
import { merchantAt, openCart } from "./merchant.ts";
import { aimed, bindLook, freeMouse, lookBy, lookFrame, lookGesture, mouseMode } from "./mouse.ts";
import { setHover } from "./near.ts";
import { myPetTile } from "./pets.ts";
import { picnicSeat } from "./picnic.ts";
import { act, labelOf } from "./prompt.ts";
import { seated, sit, standUp } from "./raidseat.ts";
import { pickTile } from "./stage.ts";
import { statueText } from "./statue.ts";
import { blocksStep, streetInteract } from "./street.ts";
import {
  advance,
  ahead,
  cardinalOf,
  correct,
  headFor,
  newStroll,
  nextStep,
  pointsAlong,
  SPEED,
  type Stroll,
  tileOf,
} from "./stroll.ts";
import { bandInteract } from "./tavern-band.ts";
import { thingDigit, thingInteract, thingWithKeys } from "./things.ts";
import { thumb } from "./touch.ts";
import { TOWN_EVENTS } from "./town-events.ts";
import { interactAnimal, interactTownProp } from "./town-life.ts";
import { leave } from "./trail.ts";
import { openTrophies } from "./trophies.ts";
import { type Turning, turnStep } from "./turn.ts";
import { windmillInteract } from "./windmill.ts";
import { type Avatar, avatarAt, beginStep, dropAt, self, showMyDance, stepping, world } from "./world.ts";
import { tossLanded } from "./world-logic.ts";

const KEYS: Record<string, Facing> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};

/** Arrow keys currently held, most recent last. */
const held: Facing[] = [];
/** A key pressed and released between two frames still takes its step: what was held then, and when. */
let tap: { keys: Facing[]; at: number } | null = null;
/** How late in a step a tap still counts for the next one; earlier, it was part of the step under way. */
const LATE_MS = 120;
/** Keys walked us last frame and are walking still: a turn or a new direction then costs no time. */
let rolling = false;
/** When one key of a diagonal went up: the other is usually a few ms behind, and must not take a step alone. */
let slackAt = -Infinity;
const SLACK_MS = 50;
/** The step of mine under way: how long a straight one takes at the pace it was begun at, and when it ends. */
let stride: { base: number; from: Avatar["from"] } | null = null;
let stepEnd = -Infinity;

/** What is held down to run or to squat: Shift and X run; Ctrl, C and the pad's B squat. */
const mod = { shift: false, x: false, ctrl: false, c: false, padRun: false, padSneak: false };
/** What the server was last told about squatting, and when. */
let toldSneak = false;
let toldAt = -Infinity;
/** At most this often: a bobbing player is shown, a key held down is not a flood. */
const SNEAK_SEND_MS = 100;
/** The keys that must not reach the browser while Ctrl is held to sneak (Ctrl+S, Ctrl+A, Ctrl+D, Ctrl+R...). */
const SNEAKY_KEYS = new Set([
  ...Object.keys(KEYS).map((k) => k.toLowerCase()),
  " ",
  "e",
  "g",
  "l",
  "q",
  "r",
  "v",
]);

/**
 * A browser closes the tab on Ctrl+W (Windows, Linux) and no page can stop that key. So while Ctrl is down in
 * the game, leaving asks first; the desktop app's window has no such key.
 */
const askToLeave = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = true;
};

function holdCtrl(on: boolean): void {
  if (mod.ctrl === on) return;
  mod.ctrl = on;
  if ("__TAURI__" in window) return;
  if (on) window.addEventListener("beforeunload", askToLeave);
  else window.removeEventListener("beforeunload", askToLeave);
}

/** Lets go of everything: the window lost focus, or typing began, and the keys' releases go elsewhere. */
function releaseKeys(): void {
  held.length = 0;
  tap = null;
  mod.shift = mod.x = mod.c = false;
  holdCtrl(false);
}

/** A release lost to a shortcut or another window must not stick: every event says whether they are down. */
function checkModifiers(e: KeyboardEvent | PointerEvent): void {
  if (!e.shiftKey) mod.shift = false;
  if (!e.ctrlKey) holdCtrl(false);
}

/** Click-to-walk: the remaining steps, and whether to interact, or take what's there, on arrival. */
let path: Way[] = [];
let interactOnArrival = false;
/** The room the last frame was in, and the keys held through a change of room (see `updateSelf`). */
let lastRoom = "";
const carried = new Set<Facing>();
let takeOnArrival = false;
/** A held key's direction I've turned to and not yet walked (see `turnStep`). */
let turning: Turning | null = null;
/** "Take me there": the shop the auto-walk is heading for, replanned in each room it passes through. */
let heading: ShopId | null = null;
let greetings = 0;

const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

/** V, and the button by the minimap: the other view, and the mouse with it. */
export function swapView(): void {
  viewHooks.swap?.();
  lookGesture();
}

/** Whether the view is from behind: on foot as chosen, in a car as its own camera says. */
const behind = (): boolean =>
  viewHooks.swap !== undefined && (isDriving() ? follow.target?.() != null : townView.follow);

/** The mouse may look about: nothing is open that needs a pointer. */
const mayLook = (): boolean => {
  const s = hud.get();
  return (
    behind() &&
    mouseMode.get() === "always" &&
    // A phone has no mouse to catch.
    matchMedia("(any-pointer: fine)").matches &&
    live.mode === "off" &&
    !s.panel &&
    !s.petMenu &&
    !ghost.mode &&
    !viewHooks.busy?.() &&
    !atPoker() &&
    !atRoulette() &&
    !(document.activeElement instanceof HTMLInputElement) &&
    !(document.activeElement instanceof HTMLTextAreaElement) &&
    document.hasFocus()
  );
};

export function bindInput(canvas: HTMLElement): void {
  bindLook(canvas, {
    allowed: mayLook,
    shooting: () => live.mode !== "off",
    turn: (dx, dy) => viewHooks.look?.(...lookBy(dx, dy)),
  });
  // Ahead of the keys and clicks below: the furniture ghost and Ctrl/Cmd+Z.
  bindGhost(canvas);
  window.addEventListener("keydown", (e) => {
    // Escape is ours (menus, chat): unhandled, macOS takes it to leave full screen.
    if (e.key === "Escape") e.preventDefault();
    checkModifiers(e);
    if (e.key === "Escape" && freeMouse()) return;
    // Cmd is the system's, and Ctrl+Z is the furniture's undo (`bindGhost`).
    if (typing(e) || e.metaKey || (e.ctrlKey && e.key.toLowerCase() === "z")) return;
    const s = hud.get();
    if (e.key === "Escape") {
      if (s.petMenu) return void hud.set({ petMenu: false });
      hud.set({ panel: s.panel || s.dialog ? null : { kind: "menu" }, dialog: null });
      return;
    }
    // Beside a game the chat is still there: Enter goes to it, unless it's pressing a button.
    if (e.key === "Enter" && chatBeside(s.panel) && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      hud.set({ chatFocus: s.chatFocus + 1 });
      return;
    }
    // The key that opened the map or the garage shuts it.
    if (
      !e.repeat &&
      ((s.panel?.kind === "map" && e.code === "KeyM") || (s.panel?.kind === "garage" && e.code === "KeyT"))
    )
      return void hud.set({ panel: null });
    if (s.panel) return;
    const key = e.key.toLowerCase();
    // In the shooter Ctrl and the letters are its own (`fps/keys.ts`).
    if (e.ctrlKey && live.mode === "off" && SNEAKY_KEYS.has(key)) e.preventDefault();
    const driving = isDriving();
    const dir = KEYS[e.key] ?? KEYS[key];
    if (dir) {
      if (driving) return;
      e.preventDefault();
      // A key still held from the last room: its repeats don't walk back out of the door we arrived at.
      if (carried.has(dir) && e.repeat) return;
      carried.delete(dir);
      if (!held.includes(dir)) held.push(dir);
      // Only a fresh press: a held key's repeats would take one step more after it is let go.
      if (!e.repeat) tap = { keys: [...held], at: performance.now() };
      path = [];
      interactOnArrival = false;
      takeOnArrival = false;
      return;
    }
    switch (key) {
      case "x":
        mod.x = true;
        return;
      case "shift":
        mod.shift = true;
        return;
      case "control":
        holdCtrl(true);
        return;
      case "c":
        if (!e.ctrlKey) mod.c = true;
        return;
      case " ":
        e.preventDefault();
        if (!driving) jump();
        return;
      case "e":
        if (driving) return;
        if (s.dialog) hud.set({ dialog: null });
        else interact();
        return;
      case "g":
        if (!driving) take();
        return;
      case "p":
        if (s.me?.look.pet) hud.set({ petMenu: !s.petMenu });
        return;
      case "v":
        swapView();
        return;
      case "enter":
        e.preventDefault();
        hud.set({ chatFocus: s.chatFocus + 1 });
        return;
      case "l":
        hud.set({ panel: { kind: "leaderboard" } });
        return;
      case "m":
        // Facing a piece of mine, M has just picked it up (`bindGhost`).
        if (!ghost.mode) hud.set({ panel: { kind: "map" } });
        return;
      case "t":
        if (!driving && !e.ctrlKey) hud.set({ panel: { kind: "garage", tab: "mine" } });
        return;
      case "q":
      case "[":
        viewHooks.rotate?.(-1);
        return;
      case "r":
      case "]":
        viewHooks.rotate?.(1);
        return;
    }
    // With Ctrl these are the browser's own zoom.
    if (e.ctrlKey) return;
    // The notes of an instrument in front of you, 0 the tenth.
    if (key >= "0" && key <= "9" && !e.repeat && !driving && thingDigit(Number(key) || 10)) return;
    switch (key) {
      case "+":
      case "=":
        zoom(1);
        return;
      case "-":
      case "_":
        zoom(-1);
        return;
      case "0":
        zoom(0);
        return;
    }
  });
  window.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    const dir = KEYS[e.key] ?? KEYS[key];
    if (dir) {
      const [x, y] = vectorOf(held);
      if (held.includes(dir)) held.splice(held.indexOf(dir), 1);
      if (x && y) slackAt = performance.now();
      carried.delete(dir);
    }
    if (key === "x") mod.x = false;
    if (key === "c") mod.c = false;
    // macOS keeps the releases of keys let go while Cmd was down.
    if (key === "meta") held.length = 0;
    checkModifiers(e);
  });
  window.addEventListener("blur", releaseKeys);
  window.addEventListener("focusin", (e) => {
    if (typing(e)) releaseKeys();
  });
  window.addEventListener("pointermove", (e) => e.isTrusted && checkModifiers(e), { passive: true });
  bindWheel(canvas);
  // Pointing at (or, on touch, tapping) something far away brings its label back: see near.ts.
  let pointedAt = 0;
  const point = (e: PointerEvent) => {
    const now = performance.now();
    if (e.type === "pointermove" && now - pointedAt < 50) return;
    pointedAt = now;
    setHover(pickTile(e.clientX, e.clientY), now);
  };
  canvas.addEventListener("pointermove", point, { passive: true });
  canvas.addEventListener("pointerdown", point, { passive: true });
  canvas.addEventListener("pointerleave", () => setHover(null, performance.now()));
  canvas.addEventListener("click", (e) => {
    if (hud.get().panel) return;
    // Someone inside a house: their name chip (screen pixels) or their face in a window (world pixels).
    const sx = e.clientX * camera.dpr;
    const sy = e.clientY * camera.dpr;
    const gx = sx / camera.scale + camera.x;
    const gy = sy / camera.scale + camera.y;
    const inside = (h: { x: number; y: number; w: number; h: number }, px: number, py: number) =>
      px >= h.x && px < h.x + h.w && py >= h.y && py < h.y + h.h;
    const hit = gameHits.find((h) => inside(h, sx, sy));
    if (hit) return void hit.open();
    const peeked = chipHits.find((h) => inside(h, sx, sy)) ?? peekHits.find((h) => inside(h, gx, gy));
    if (peeked) return void hud.set({ panel: { kind: "card", userId: peeked.id } });
    const signed = signHits.find((h) => inside(h, sx, sy));
    if (signed) return void hud.set({ panel: { kind: "companyCard", companyId: signed.id } });
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    const { x, y } = tile;
    const other = avatarAt(x, y);
    if (other) return void hud.set({ panel: { kind: "card", userId: other.info.id } });
    if (interactAnimal(x, y) || interactTownProp(x, y) || bandInteract(x, y)) return;
    // My own pet, or me (it's always beside me): the pet menu.
    if (hud.get().me?.look.pet && (isMyPetAt(x, y) || avatarIsMe(x, y)))
      return void hud.set({ petMenu: true });
    // A building (its wall or roof, not something on it to use): walk to its door and in. Its sign opens its page.
    const door = world.room === "town" ? doorOf(world.map, x, y) : null;
    if (door) return void walkTo(...door);
    // Aimed from the middle of the picture, bare ground is nowhere to go.
    if (aimed.on && world.map.walkable(x, y) && !world.map.kind(x, y).portal) return;
    walkTo(x, y);
  });
  // Right-click a drop (or yourself, on one): take it, walking there first (onto it, into its seat, or
  // up to it). Never the browser's menu.
  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (hud.get().panel) return;
    const tile = pickTile(e.clientX, e.clientY);
    const me = self();
    if (!tile || !me || !dropAt(tile.x, tile.y)) return;
    const { x, y } = tile;
    if (x === me.x && y === me.y) return void take();
    walkTo(x, y);
    // A seat is sat on first; anything else is only taken.
    interactOnArrival &&= world.map.kind(x, y).seat !== undefined;
    takeOnArrival = path.length > 0;
  });
}

/**
 * "Take me there": walks to a shop's door. In the town that is its storefront; from anywhere else it walks
 * out of the room first (each room's exit), room after room. Any key press or click on the map stops it.
 * False when the shop has no door in the town right now (a company holds its block).
 */
export function goToShopDoor(shop: ShopId): boolean {
  if (refusedInCar()) return true;
  if (!MAPS.town.find(SHOP_DOOR_CHAR[shop])[0]) return false;
  heading = shop;
  hud.set({ panel: null });
  return true;
}

/** A panel's "go there" from a car: get out first. */
function refusedInCar(): boolean {
  if (!isDriving()) return false;
  hud.set({ panel: null, dialog: "Get out of the car first." });
  return true;
}

/** Where a walk goes round: parked cars, what always stands in the streets, and what asks for it (`TownEvent.avoid`). */
const avoiding =
  (click: boolean) =>
  (x: number, y: number): boolean =>
    blocksCar(x, y) ||
    blocksStep(x, y) ||
    blocksLaunch(x, y) ||
    blocksGrave(x, y) ||
    TOWN_EVENTS.some((e) => (e.avoid === "always" || (click && e.avoid === "click")) && e.blocks?.(x, y));
const avoidProps = avoiding(false);
const avoidOnClick = avoiding(true);

/** The next leg of the trip to `heading`: the shop's door in town, otherwise this room's way out. */
function planTrip(me: { x: number; y: number }, shop: ShopId): void {
  if (world.room === SHOP_ROOM[shop]) {
    heading = null;
    return;
  }
  const to = world.room === "town" ? MAPS.town.find(SHOP_DOOR_CHAR[shop])[0] : world.map.find("x")[0];
  const steps = to ? route(world.map, [me.x, me.y], to, avoidProps, { diagonals: true }) : null;
  if (!steps?.length) {
    heading = null;
    return;
  }
  path = steps;
  interactOnArrival = false;
  takeOnArrival = false;
}

/** Where a clicked walk is going, and how often it may still find another way there. */
let goal: { x: number; y: number; tries: number } | null = null;
const REPLANS = 4;

/** Something was in the way of a clicked walk, or the server put me elsewhere: on from here, a few times. */
function replan(me: Avatar): void {
  path = goal && goal.tries-- > 0 ? wayTo(me, goal.x, goal.y) : [];
}

/** The quickest way to (x, y); when that is the middle of a thing (a long table), to whichever side of it is nearest. */
function wayTo(me: Avatar, x: number, y: number): Way[] {
  const to = (tx: number, ty: number) =>
    route(world.map, [me.x, me.y], [tx, ty], avoidOnClick, { diagonals: true });
  const straight = to(x, y);
  const thing = straight || world.room !== "town" ? undefined : thingAt(x, y);
  if (!thing) return straight ?? [];
  const tiles = Array.from({ length: thing.w * thing.h }, (_, i) => [
    thing.x + (i % thing.w),
    thing.y + Math.floor(i / thing.w),
  ]);
  return tiles
    .map(([tx, ty]) => to(tx!, ty!) ?? [])
    .filter((way) => way.length > 0)
    .reduce<Way[]>((best, way) => (!best.length || way.length < best.length ? way : best), []);
}

/** Click-to-walk (the world or the minimap): route there, and interact if it's a thing, not floor. */
export function walkTo(x: number, y: number): void {
  if (refusedInCar()) return;
  heading = null;
  const me = self();
  takeOnArrival = false;
  if (!me || (x === me.x && y === me.y)) return;
  path = wayTo(me, x, y);
  goal = { x, y, tries: REPLANS };
  interactOnArrival = path.length > 0 && !world.map.walkable(x, y) && !world.map.kind(x, y).portal;
}

/** The server's answer to a move: a notice, a correction, or another room (its snapshot follows). */
export function send(result: Promise<StepResult>): void {
  result
    .then((r) => {
      if (!r) {
        world.portalPending = false;
        return;
      }
      if ("notice" in r) {
        world.portalPending = false;
        hud.set({ dialog: r.notice });
        return;
      }
      const me = self();
      // Same room: the server disagreed (too fast, a seat); take its word. Another room: a snapshot follows.
      if (me && r.room === world.room) {
        Object.assign(me, { x: r.x, y: r.y, facing: r.facing, state: r.state, from: null });
        if (path.length > 0) replan(me);
        world.portalPending = false;
      }
    })
    .catch(() => {
      world.portalPending = false;
    });
}

/** Whether tile (x, y) is where my pet stands, or where I stand (the pet menu opens on either). */
const isMyPetAt = (x: number, y: number): boolean => {
  const tile = myPetTile();
  return tile !== null && tile[0] === x && tile[1] === y;
};
const avatarIsMe = (x: number, y: number): boolean => {
  const me = self();
  return me !== undefined && me.x === x && me.y === y;
};

/** Whether I hold a seat at the Tavern's poker table (a hand in play is mine to fold, so the arrow keys wait). */
const atPoker = (): boolean =>
  hud.get().poker?.seats.some((s) => s?.userId === world.selfId && !s.leaving) ?? false;

/** Whether I hold a spot at the roulette table (the arrow keys wait, like at the poker table, until I leave it). */
const atRoulette = (): boolean => hud.get().roulette?.seats.some((s) => s.userId === world.selfId) ?? false;

/** Takes a spot at the roulette table (`rouletteSit`); false, with the reason as a notice, if the server refuses. */
export async function sitRoulette(): Promise<boolean> {
  const me = self();
  if (!me) return false;
  const r = await conn.rouletteSit(me.facing);
  if (r) send(Promise.resolve(r)); // the spot I was moved onto, or the reason I wasn't
  if (r && !("notice" in r)) return true;
  return hud.get().roulette?.seats.some((s) => s.userId === world.selfId) ?? false;
}

/**
 * Roulette from anywhere (`rouletteJoin`): the table is always the net cafe's and shared, so this takes me down
 * there and onto a free spot, where the table docks. A full table leaves me in the net cafe, watching.
 */
export async function joinRoulette(): Promise<void> {
  if (refusedInCar()) return;
  hud.set({ panel: null });
  const r = await conn.rouletteJoin();
  if (r) send(Promise.resolve(r)); // where I ended up, or the reason I stayed put
}

/** Walking freely in the follow view (`stroll.ts`): my figure, and which way the server was last told I face. */
let stroll: { me: Avatar; s: Stroll; told: Facing; frameAt: number; stuckAt: number } | null = null;

/** A tile nobody walks into: walls and furniture, props, parked cars. A door is open: walking in goes in. */
const shut = (x: number, y: number): boolean => {
  const kind = world.map.kind(x, y);
  return !kind.portal && (!kind.walk || blockedStep(x, y));
};

/** The step `way` from my tile as the server will take it, or null when it goes nowhere. */
function openStep(me: Avatar, way: Way): "move" | "portal" | null {
  const kind = stepTarget(world.map, me.x, me.y, way).kind;
  return kind !== "blocked" && canStep(me, way) ? kind : null;
}

/** Sends the steps that bring the server's tile after the figure; `moving` false leaves none behind. */
function sendSteps(me: Avatar, s: Stroll, moving: boolean, now: number): void {
  const open = (way: Way) => openStep(me, way);
  for (let i = 0; i < 3; i++) {
    const way = nextStep([me.x, me.y], s, moving, open);
    if (!way) return;
    if (hud.get().dialog) hud.set({ dialog: null });
    const step = stepTarget(world.map, me.x, me.y, way);
    me.facing = facingOf(way, me.facing);
    if (stroll) stroll.told = me.facing;
    send(conn.step(way));
    if (step.kind !== "move") {
      // Through, or refused (somebody else's house): either way the figure waits outside.
      world.portalPending = true;
      correct(s, [me.x, me.y]);
      return;
    }
    leave(world.trail, me.x, me.y, now);
    me.x = step.x;
    me.y = step.y;
  }
}

/** Back onto the tiles: the town view, a seat, a car. */
function endStroll(now: number, catchUp: boolean): void {
  if (!stroll) return;
  const { me, s } = stroll;
  if (catchUp && me === self() && me.state === "idle") sendSteps(me, s, false, now);
  delete me.free;
  stroll = null;
}

/** A frame of free walking: the push (`x` right, `y` forward, of a camera looking along `yaw`) or the clicked walk. */
function strollFrame(me: Avatar, now: number, yaw: number, x: number, y: number): void {
  if (stroll?.me !== me) {
    const [dx, dy] = DIRS[me.facing];
    stroll = {
      me,
      s: newStroll(me.x, me.y, Math.atan2(dy, dx)),
      told: me.facing,
      frameAt: now,
      stuckAt: now,
    };
    me.from = null;
  }
  const { s } = stroll;
  const dt = Math.min(100, now - stroll.frameAt);
  stroll.frameAt = now;
  // Somebody else moved me (the server's correction, out of a car): the figure follows.
  const under = me.free ? tileOf(me.free) : tileOf(s);
  if (Math.max(Math.abs(under[0] - me.x), Math.abs(under[1] - me.y)) > 1) {
    const isGoing = s.points.length > 0;
    correct(s, [me.x, me.y]);
    if (isGoing) replan(me);
  }
  const push = Math.min(1, Math.hypot(x, y));
  const pace =
    (running() ? SPEED.run : squatting() ? SPEED.sneak : SPEED.walk) /
    stepPace(me.info.polseUntil, Date.now());
  if (path.length > 0) {
    s.points = pointsAlong([me.x, me.y], path);
    path = [];
    // The last step of a walk to a thing is into it: stop short, facing it.
    const end = s.points.at(-1)!;
    if (shut(...end)) s.points.pop();
    stroll.stuckAt = now;
  }
  let want: [number, number] = [0, 0];
  if (push > 0) {
    s.points = [];
    const a = yaw + Math.atan2(x, y);
    // A stick pushed all the way is the pace; less of it, slower.
    const share = running() ? 1 : push;
    want = [Math.cos(a) * pace * share, Math.sin(a) * pace * share];
    standUp();
    if (me.info.dance) showMyDance(0);
  } else if (s.points.length > 0) want = headFor(s, pace);
  advance(s, want, dt, shut, [me.x, me.y]);
  const speed = Math.hypot(s.vx, s.vy);
  const moving = want[0] !== 0 || want[1] !== 0;
  // A clicked walk that gets nowhere (something in the way since it was chosen) is given up.
  if (speed > 1 || !s.points.length) stroll.stuckAt = now;
  else if (now - stroll.stuckAt > 600) {
    s.points = [];
    replan(me);
  }
  if (!s.pull) sendSteps(me, s, moving, now);
  me.free = { x: s.x, y: s.y, a: s.a, speed };
  if (world.portalPending) return;
  if (moving) me.facing = cardinalOf(s.a);
  else if (speed === 0 && !s.points.length && !s.pull) {
    if (interactOnArrival) {
      interactOnArrival = false;
      interact();
    } else if (takeOnArrival) {
      takeOnArrival = false;
      take();
    } else tellFacing(me);
  }
}

/** The others see which way I stand. */
function tellFacing(me: Avatar): void {
  if (!stroll || stroll.told === me.facing || me.state !== "idle") return;
  stroll.told = me.facing;
  send(conn.turn(me.facing));
}

/**
 * Walking freely, the body points anywhere: the side reached for is the nearest ahead that `answers`, else the one
 * of the four the body points nearest. Sets `me.facing`, which everything done to the tile in front goes by.
 */
function reachFor(me: Avatar, answers: (x: number, y: number) => boolean): void {
  if (stroll?.me !== me) return;
  const sides = ahead(stroll.s, [me.x, me.y]);
  const found = sides.find((side) => {
    me.facing = side;
    return answers(me.x + DIRS[side][0], me.y + DIRS[side][1]);
  });
  me.facing = found ?? cardinalOf(stroll.s.a);
}

/** E's side: what answers E, asked without running it. */
const reachForUse = (me: Avatar): void => reachFor(me, () => labelOf(() => answerE(me)) !== null);

/** Called every frame: start the next step if a key is held or a clicked path remains. */
export function updateSelf(now: number): void {
  const me = self();
  const pad = readPad(now);
  if (pad.connected) padButtons(pad, now);
  else {
    mod.padRun = Math.hypot(...thumb) >= RUN_PUSH;
    mod.padSneak = false;
  }
  updateStance(me, now);
  updatePrompt(me, now);
  tickGhost();
  lookFrame(now);
  if (isDriving()) {
    endStroll(now, false);
    // A walk under way is dropped, or it would go on after getting out.
    path = [];
    heading = null;
    tap = null;
    turning = null;
    rolling = false;
    held.length = 0;
    return;
  }
  if (!me || world.portalPending) return;
  if (stepping(me, now)) return;
  // Through a door with a key held, you arrive right in front of the way back (the Tavern's stairs and the
  // basement's, one tile from each other): let go of it, or the held key bounces you between the two.
  if (world.room !== lastRoom) {
    if (lastRoom) for (const d of held) carried.add(d);
    held.length = 0;
    tap = null;
    turning = null;
    rolling = false;
    // Walking out of a shop closes its page; walking in, the keeper says hello.
    if (
      (shopOfRoom(lastRoom) || lastRoom === "julemarked") &&
      ["shop", "caseLeaderboard"].includes(hud.get().panel?.kind ?? "")
    )
      hud.set({ panel: null });
    const shop = shopOfRoom(world.room);
    if (shop && lastRoom) hud.set({ dialog: greeting(shop, greetings++) });
    lastRoom = world.room;
  }
  const stick = hud.get().panel ? STILL : thumb[0] || thumb[1] ? thumb : pad.move;
  const pushed = stick[0] !== 0 || stick[1] !== 0;
  if (pushed) {
    path = [];
    interactOnArrival = false;
    takeOnArrival = false;
  }
  if (heading && (held.length > 0 || tap || pushed)) heading = null;
  if (heading && path.length === 0 && !stroll?.s.points.length) planTrip(me, heading);
  // At a game table: stay put until the game is over. At the poker table: until you leave it.
  if (me.state === "playing" || atPoker() || atRoulette()) {
    tap = null;
    path = [];
    return;
  }
  // Keys are kept as pressed; the 3D view may be turned since, so they mean a direction only now.
  const keys = held.length > 0 ? held : tap && tap.at >= stepEnd - LATE_MS ? tap.keys : [];
  tap = null;
  const [kx, ky] = vectorOf(keys);
  // On my feet in the follow view I walk freely; getting up from a seat or a bed is still a step.
  const yaw = me.state === "idle" ? (viewHooks.freeYaw?.() ?? null) : null;
  if (yaw !== null) {
    turning = null;
    rolling = false;
    if (kx || ky) strollFrame(me, now, yaw, kx / Math.hypot(kx, ky), ky / Math.hypot(kx, ky));
    else strollFrame(me, now, yaw, stick[0], stick[1]);
    return;
  }
  endStroll(now, true);
  const byKeys = kx !== 0 || ky !== 0;
  // One key of a diagonal just went up: wait a moment for the other before walking straight on.
  if (byKeys && !(kx && ky) && now - slackAt < SLACK_MS) return;
  const aimed = byKeys ? wayOn(kx, ky, false) : pushed ? wayOn(stick[0], stick[1], true) : null;
  const way = aimed ?? path.shift();
  if (!aimed) {
    turning = null;
    rolling = false;
  }
  // Moving stands you up from your war desk in the raid dungeon, and ends a dance (the server does too).
  if (way) {
    standUp();
    if (me.info.dance) showMyDance(0);
  }
  if (!way) {
    if (interactOnArrival) {
      interactOnArrival = false;
      interact();
    }
    if (takeOnArrival) {
      takeOnArrival = false;
      take();
    }
    return;
  }
  // Getting up from bed or desk: the server puts us back where we were before, so wait for it.
  if (me.state === "away" || me.state === "working") {
    world.portalPending = true;
    send(conn.step(way));
    return;
  }
  // A blocked diagonal slides along the wall (a door or a seat beside it is taken straight). On a clicked walk
  // it is taken as its two straight steps, so the rest of the walk still leads where it did.
  const open = (w: Way) => canStep(me, w);
  const dir = aimed ? resolveStep(way, open, held.at(-1)) : roundCorner(way, open);
  const facing = facingOf(dir, me.facing);
  // A key for another way than I face turns me first, and walks only if it stays held. A clicked path doesn't
  // wait: its steps are chosen, and turning at every corner would stutter. Nor does getting up from a seat.
  if (aimed && me.state === "idle") {
    const t = turnStep(turning, facing, me.facing, now, rolling);
    turning = t.turning;
    if (t.act === "turn") {
      me.facing = facing;
      send(conn.turn(facing));
    }
    if (t.act !== "walk") return;
    rolling = true;
  }
  const step = stepTarget(world.map, me.x, me.y, dir);
  if (!canStep(me, dir)) {
    rolling = false;
    // (A step some seasonal things block is not told to the server, which would walk us through: `TownEvent.unsent`.)
    const ours =
      step.kind === "move" &&
      (blocksCar(step.x, step.y) || TOWN_EVENTS.some((e) => e.unsent && e.blocks?.(step.x, step.y)));
    // Only a straight step is told: a diagonal that goes nowhere has already slid into one.
    if (isFacing(dir) && (me.facing !== dir || me.state !== "idle") && !ours) send(conn.step(dir));
    me.facing = facing;
    // (The last step of a walk to a thing is into it: that is arriving.)
    if (path.length > 0) replan(me);
    return;
  }
  if (hud.get().dialog) hud.set({ dialog: null });
  me.facing = facing;
  me.state = "idle";
  if (step.kind === "portal") world.portalPending = true;
  else if (step.kind === "move") {
    const base = paceNow() * stepPace(me.info.polseUntil, Date.now());
    beginStep(me, step.x, step.y, base * stepCost(dir));
    stride = { base, from: me.from };
    stepEnd = me.from!.at + me.from!.ms;
  }
  send(conn.step(dir));
}

/** Which way a push on screen goes: the 3D view's answer (it may be turned), or the 2D game's, up the map. */
const wayOn = (x: number, y: number, analog: boolean): Way | null =>
  viewHooks.way ? viewHooks.way(x, y, analog) : wayFromYaw(MAP_UP, x, y);

const running = (): boolean => mod.shift || mod.x || mod.padRun;
const squatting = (): boolean => mod.ctrl || mod.c || mod.padSneak;

/** How long a straight step takes right now: running stands you up, squatting slows you down. */
function paceNow(): number {
  if (running()) return RUN_STEP_MS;
  return squatting() ? SNEAK_STEP_MS : WALK_STEP_MS;
}

/** The next step of a clicked walk: `way`, or the first half of a blocked diagonal, the other put back on the path. */
function roundCorner(way: Way, open: (way: Way) => boolean): Way {
  if (isFacing(way) || open(way)) return way;
  const halves = way.split("-") as [Facing, Facing];
  const first = open(halves[0]) ? 0 : 1;
  path.unshift(halves[1 - first]!);
  return halves[first]!;
}

/** Whether a step `way` from where I stand goes anywhere (a door counts). */
function canStep(me: Avatar, way: Way): boolean {
  const step = stepTarget(world.map, me.x, me.y, way);
  if (step.kind !== "move") return step.kind === "portal";
  if (blockedStep(step.x, step.y)) return false;
  // Nor between two things that stand in the way.
  return isFacing(way) || (!blockedStep(step.x, me.y) && !blockedStep(me.x, step.y));
}

/**
 * Running, squatting and standing, as of this frame: the step under way takes the new pace at once, keeping how
 * far along it is, and the room is told when I squat or stand.
 */
function updateStance(me: Avatar | undefined, now: number): void {
  if (!me) return;
  if (stride && me.from === stride.from && stepping(me, now)) {
    const base = paceNow() * stepPace(me.info.polseUntil, Date.now());
    if (base !== stride.base) {
      const from = me.from!;
      const done = (now - from.at) / from.ms;
      from.ms *= base / stride.base;
      from.at = now - done * from.ms;
      stride.base = base;
      stepEnd = from.at + from.ms;
    }
  }
  const low = squatting() && !running() && me.state === "idle" && live.mode === "off" && !isDriving();
  // My own squat shows at once; the server's `info` catches up.
  if (!!me.info.sneaking !== low) me.info = { ...me.info, sneaking: low || undefined };
  if (low !== toldSneak && now - toldAt >= SNEAK_SEND_MS) {
    toldSneak = low;
    toldAt = now;
    void conn.sneak(low).catch(() => {});
  }
}

const STILL = [0, 0] as const;

/** The controller's buttons and right stick; its left stick walks (`updateSelf`). */
function padButtons(pad: Pad, now: number): void {
  const s = hud.get();
  const busy = s.panel !== null || s.dialog !== null;
  mod.padRun = Math.hypot(...pad.move) >= RUN_PUSH || Math.hypot(...thumb) >= RUN_PUSH;
  // B backs out of what is open; held in the open, it squats.
  if (pad.justPressed(BUTTON.b) && busy) hud.set({ panel: null, dialog: null });
  mod.padSneak = !busy && pad.pressed(BUTTON.b);
  if (pad.justPressed(BUTTON.start)) hud.set({ panel: busy ? null : { kind: "menu" }, dialog: null });
  const dt = Math.min(100, now - lookedAt);
  lookedAt = now;
  if (s.panel || isDriving()) return;
  if (pad.look[0] || pad.look[1])
    viewHooks.look?.((pad.look[0] * dt * PAD_LOOK) / 1000, (pad.look[1] * dt * PAD_LOOK) / 1000);
  if (pad.justPressed(BUTTON.a)) {
    if (s.dialog) hud.set({ dialog: null });
    else interact();
  }
  if (pad.justPressed(BUTTON.x)) jump();
  if (pad.justPressed(BUTTON.y)) driver.getIn?.();
}

let lookedAt = 0;
/** The right stick pushed all the way, as a drag of so many pixels a second. */
const PAD_LOOK = 520;

/** Whether a step onto (x, y) is blocked by something in the world or by a festive prop or NPC. */
const blockedStep = (x: number, y: number): boolean =>
  blocksCar(x, y) ||
  blocksStep(x, y) ||
  blocksLaunch(x, y) ||
  blocksGrave(x, y) ||
  TOWN_EVENTS.some((e) => e.blocks?.(x, y));

let promptAt = -Infinity;
/** The prompt changes at most this often. */
const PROMPT_MS = 200;

/** The line at the bottom: what E does here, and what a car nearby offers. */
function updatePrompt(me: Avatar | undefined, now: number): void {
  if (now - promptAt < PROMPT_MS) return;
  promptAt = now;
  updatePieceHint(me);
  const lines: Prompt[] = [];
  if (me && !isDriving() && !world.portalPending && (me.state === "idle" || me.state === "sit")) {
    reachForUse(me);
    const text = promptNow(me);
    if (text) lines.push({ key: "E", text });
    if (me.info.sneaking) lines.push({ key: mod.c ? "C" : "Ctrl", text: "Sneaking" });
  }
  const car = driver.prompt?.();
  if (car) lines.push(car);
  const hint = viewLine(now);
  if (hint) lines.push({ key: "V", text: hint });
  const keyed = me && !isDriving() ? thingWithKeys() : null;
  if (keyed !== hud.get().thingKeys) hud.set({ thingKeys: keyed, thingLine: null });
  const was = hud.get().prompts;
  if (lines.length !== was.length || lines.some((l, i) => l.key !== was[i]!.key || l.text !== was[i]!.text))
    hud.set({ prompts: lines });
}

const VIEW_HINT_KEY = "tokenmaxxing.viewHint";
const VIEW_HINT_MS = 9_000;
let viewHint: { text: string; follow: boolean; until: number } | null = null;

/**
 * V, said once: the first time in town where there is a view from behind, and the first time a car leaves somebody
 * behind themselves who never chose it.
 */
function viewLine(now: number): string | null {
  if (!viewHooks.swap || world.room !== "town" || isDriving()) return null;
  if (townView.stayed) {
    townView.stayed = false;
    viewHint = { text: "See the town from above", follow: true, until: now + VIEW_HINT_MS };
  } else if (!viewHint && !townView.follow && !storage.getItem(VIEW_HINT_KEY)) {
    storage.setItem(VIEW_HINT_KEY, "1");
    viewHint = { text: "Walk the town from behind yourself", follow: false, until: now + VIEW_HINT_MS };
  }
  // Taken up, it has been said.
  const isOpen = viewHint && now < viewHint.until && viewHint.follow === townView.follow;
  return isOpen ? viewHint!.text : null;
}

/** Facing one of my own pieces: the keys that take it back or move it, shown at the bottom. */
function updatePieceHint(me: ReturnType<typeof self>): void {
  const piece =
    me && me.state === "idle"
      ? ownPieceAt(world.room, me, world.drops, world.selfId, me.info.companyId)
      : undefined;
  const text = !piece
    ? null
    : `${dropName(piece)}: G ${piece.co === undefined ? "puts it in your bag" : "takes it back to the storeroom"} · M moves it${canTurn(piece.item.slice(5)) ? " · F turns it" : ""}`;
  if (hud.get().pieceHint !== text) hud.set({ pieceHint: text });
}

/** G, or a right-click: take what's there. It goes in the bag, so 🎒 counts one more, and the hotbar has it. */
function take(): void {
  const me = self();
  if (me && stroll?.me === me) {
    sendSteps(me, stroll.s, false, performance.now());
    reachFor(me, (x, y) => dropAt(x, y) !== undefined);
    tellFacing(me);
  }
  send(
    conn.take().then((r) => {
      if (r?.drop) {
        recordTake(r.drop);
        hud.set((s) => ({ wallet: s.wallet && { ...s.wallet, items: s.wallet.items + 1 } }));
        void refreshWallet();
      }
      return r;
    }),
  );
}

/** Space: a hop, standing or walking. Everyone in the room sees it. */
export function jump(): void {
  const me = self();
  const now = performance.now();
  if (me?.state !== "idle" || (me.jump !== null && now - me.jump < JUMP_MS)) return;
  me.jump = now;
  void conn.jump().catch(() => {});
}

/** What the shop pages open on at each shop's counter. */
const COUNTER_TAB = {
  furniture: "furniture",
  clothes: "outfit",
  barber: "look",
  pets: "pet",
  natmarked: "case",
  market: "market",
  guns: "gun",
} as const;

/** E in a shop room on its counter or a display: the Shop page on the matching tab (the barber opens the Bag on You). */
function shopInteract(x: number, y: number): boolean {
  const shop = shopOfRoom(world.room);
  const kind = world.map.kind(x, y);
  if (!shop || !(kind.counter || kind.shop)) return false;
  const tab = kind.counter ? COUNTER_TAB[shop] : displayTab(shop, x, y);
  // Natmarked sells cases, not items: its counter opens the case page, and a shelf opens it on that shelf's case.
  if (tab === "case" && shop === "guns")
    return act("See the cases", () => hud.set({ panel: { kind: "caseShop", shop } }));
  if (tab === "case") {
    const shelf = kind.counter ? undefined : (shelfAt(x, y) ?? undefined);
    return act("See the cases", () => hud.set({ panel: { kind: "caseShop", shelf } }));
  }
  // Torvehallen sells what players put on display: its counter opens the market, a case or shelf is one slot.
  if (tab === "market") {
    const slot = kind.counter ? null : slotAt(x, y);
    return act(slot === null ? "Browse the market" : "Look at what's for sale", () =>
      hud.set({ panel: slot === null ? { kind: "market" } : { kind: "marketSlot", slot } }),
    );
  }
  // The 3D renderer has its own buy card for a shelf of goods (the counter, the barber's mirror and
  // Møbelhuset's wallpaper, monitors and company supplies open the page's tab instead).
  const tabbed = tab === "decor" || tab === "desk" || tab === "company";
  return act(kind.counter ? "Shop at the counter" : "Look at the goods", () => {
    if (kind.shop && !tabbed && viewHooks.shop?.(shop, x, y)) return;
    hud.set({ panel: tab === "look" || tab === null ? { kind: "bag", tab: "you" } : { kind: "shop", tab } });
  });
}

/** E: talk to whoever or whatever is in front of you. */
export function interact(): void {
  const me = self();
  if (!me) return;
  if (stroll?.me === me) {
    sendSteps(me, stroll.s, false, performance.now());
    reachForUse(me);
    tellFacing(me);
  }
  answerE(me);
}

/** What E would do right now, in words (`prompt.ts`): the same handlers, asked and not run. */
export function promptNow(me: Avatar): string | null {
  return labelOf(() => answerE(me));
}

/** A panel for E to open, by its name on the prompt. */
const open = (label: string, panel: Panel): void => void act(label, () => hud.set({ panel }));
const say = (label: string, dialog: string | null): void => void act(label, () => hud.set({ dialog }));

/** The one chain E runs and the prompt reads: everything it does goes through `act`. */
function answerE(me: Avatar): void {
  const [dx, dy] = DIRS[me.facing];
  const x = me.x + dx;
  const y = me.y + dy;
  // At your war desk in the raid dungeon, E stands you up again.
  if (seated()) return void act("Stand up", standUp);
  const other = avatarAt(x, y);
  if (other) return void open(`Meet ${other.info.name}`, { kind: "card", userId: other.info.id });
  if (interactAnimal(x, y) || interactTownProp(x, y) || bandInteract(x, y)) return;
  // E on your own clone (or its laptop) in the raid dungeon takes your seat; others' seats are not yours.
  if (world.room === "dungeon" && sit(x, y)) return;
  const seasonal = (early: boolean) =>
    TOWN_EVENTS.some((e) => (e.early ?? false) === early && e.interact?.(x, y, me.facing, send));
  if (seasonal(true)) return;
  if (streetInteract(me, x, y, send)) return;
  if (windmillInteract(x, y)) return;
  if (launchInteract(me)) return;
  if (graveInteract(me)) return;
  if (keynoteInteract(me)) return;
  if (merchantAt(x, y)) return void act("Trade with the merchant", openCart);
  if (seasonal(false)) return;
  if (thingInteract(x, y)) return;
  const ch = world.map.at(x, y);
  const kind = world.map.kind(x, y);
  if (world.room === "town" && ch === "~") return void open("Fish", { kind: "fishing" });
  if (ch === GARAGE_DOOR || ch === GARAGE)
    return void open("Look into the garage", { kind: "garage", tab: "showroom" });
  if (ch === "N") return void open("Read the leaderboard", { kind: "leaderboard" });
  if (ch === STAR_COUNTER) return void open("See the stars", { kind: "stars" });
  if (kind.roulette || world.map.kind(me.x, me.y).roulette) {
    if (!atRoulette()) void act("Play roulette", sitRoulette);
    return;
  }
  if (ch === "♦") return void open("Watch the roulette", { kind: "rouletteWatch" });
  if (ch === "♠") return void open("Watch the poker", { kind: "pokerWatch" });
  if (kind.poker) return void act("Sit at the poker table", () => send(conn.pokerSit(me.facing)));
  if (kind.seat || picnicSeat(x, y))
    return void act(kind.seat === "bed" ? "Lie down" : "Sit down", () => send(conn.sit(me.facing)));
  if (kind.pours) return void act("Have a drink", () => send(conn.drink(me.facing)));
  if (kind.tosses)
    return void act("Toss a coin", () =>
      send(
        conn.toss(me.facing).then((r) => {
          if (r && "notice" in r && tossLanded(r.notice)) viewHooks.toss?.(x, y);
          return r;
        }),
      ),
    );
  if (kind.serves) return void act("Order at the tap", () => send(conn.tavern(me.facing)));
  // The Tavern's boards: the barkeep takes orders at the bar, the quest board gives out quests, the wall is the Hall of Fame.
  if (world.room === "inn") {
    if (kind.orders) return void open("Order at the bar", { kind: "bar" });
    if (ch === "m") return void open("Read the quest board", { kind: "quests" });
    if (ch === "A") return void open("Visit the Hall of Fame", { kind: "hallOfFame" });
    if (ch === "P" || ch === "J") return void open("See the regulars", { kind: "regulars" });
    if (ch === "z") return void open("Pick a song", { kind: "jukebox" });
    if (ch === "?") return void open("Read the requests", { kind: "requests" });
    if (ch === "◷") return void say("Read the clocks", clocksText());
  }
  if (world.room === SHOP_ROOM.natmarked && ch === CASE_BOARD_TILE)
    return void open("Read the case board", { kind: "caseLeaderboard" });
  // The Julemarked's Nissens bod sells its own case, through the same case panel as Natmarked's shelves.
  if (world.room === "julemarked" && ch === STALL_CHAR.nissen)
    return void open("See the cases", { kind: "caseShop", shop: "julemarked" });
  // The other three stalls sell for coins: the Shop page on that stall's goods and only those.
  if (world.room === "julemarked") {
    const stall = SHOP_STALL_IDS.find((id) => STALL_CHAR[id] === ch);
    if (stall)
      return void open("Shop at the stall", {
        kind: "shop",
        stall,
        tab: STALL_TABS[stall][0] as ShopPageTab,
      });
  }
  if (shopInteract(x, y)) return;
  if (basementInteract(x, y)) return;
  if (ch === "K") return void say("Read the chalkboard", chalkboardText());
  if (ch === STATUE_TILE) return void say("Look at the statue", statueText());
  if (ch === "w") return void open("See the open offices", { kind: "openOffices" });
  if (ch === "ς") return void open("Read the directory", { kind: "directory" });
  if (ch === "U") return void act("Look at the trophies", openTrophies);
  if (ch === "H") {
    const b = buildingAt(x, y);
    const company = b?.plot ? companyOnPlot(b.plot) : null;
    // A company's house opens its page.
    if (company) return void open(`Visit ${company.name}`, { kind: "companyCard", companyId: company.id });
    if (b?.plot === null) say("Look at the house", "The Tavern. Beds for anyone without a company.");
    return;
  }
  const old = ch === TOWNHOUSE ? townhouseAt(x, y) : null;
  if (old) return void say(`Look at ${old.name}`, old.text);
  if (kind.text) say(`Look at the ${kind.name}`, kind.text);
}
