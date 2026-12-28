/**
 * Cars as this window has them: getting in, driving, getting out, and what every car looks like this frame. The car I
 * drive is simulated here with the shared handling, so it answers at once, and reported every `REPORT_MS`; the server
 * has the last word and a correction is eased in. Everybody else's is shown a moment ago (`fleet.ts`).
 */
import {
  CAR_FLAG,
  type Car,
  type CarAnswer,
  type CarBuild,
  type CarReport,
  carModel,
  KMH,
  mayDrive,
  REACH,
  REPORT_MS,
  STANDS,
  STEP_OUT_SPEED,
} from "@tokenmaxxing/core/cars.ts";
import { type CarBody, type CarEvents, clearSpot, kmhOf, stepCar } from "@tokenmaxxing/core/drive.ts";
import { streetAt } from "@tokenmaxxing/core/old-town.ts";
import { courseIn, tuned } from "@tokenmaxxing/core/races.ts";
import { errorText } from "../errors.ts";
import { live as shooter } from "../fps/live.ts";
import { viewHooks } from "../game/camera.ts";
import { driver, follow } from "../game/follow.ts";
import { type Pad, readPad } from "../game/gamepad.ts";
import { send } from "../game/input.ts";
import { walkGesture } from "../game/mouse.ts";
import { lightsNow } from "../game/sky.ts";
import { pickTile } from "../game/stage.ts";
import { self, world } from "../game/world.ts";
import { conn } from "../net.ts";
import type { ChaseTarget } from "../render3d/engine/chase.ts";
import { storage } from "../storage.ts";
import { hud } from "../store.ts";
import { fleet, honked, JUMPED, place, shownAt, takeCarNews } from "./fleet.ts";
import { townGround } from "./ground.ts";
import {
  actionOf,
  DRIVER_HINTS,
  Held,
  inputOf,
  KEYS,
  keySide,
  keyWheel,
  PAD,
  passes,
  RIDER_HINTS,
  type Touch,
} from "./keys.ts";
import { type DriveView, live, myCar, type ShownCar } from "./live.ts";
import { covers, fadeSlip, outOf, reachTo, type Slip, type Sway, slipOf, sway } from "./motion.ts";
import {
  footOffer,
  mayTakeWheel,
  type Names,
  type Near,
  nearestCar,
  type Offer,
  seatOffer,
  type Who,
} from "./prompts.ts";
import { drove, heldAt, meansToQuit, myRace, raceFrame, raceNow } from "./race.ts";
import { carSounds } from "./sound.ts";
import { drive } from "./store.ts";

export { DRIVER_HINTS, RIDER_HINTS };

/** For a screen's own wheel, pedals and handbrake (a phone's): write them, and let go with zeros. */
export const touch: Touch = { gas: 0, steer: 0, handbrake: false };

const VIEW_KEY = "tokenmaxxing.driveView";
const DISTANCE_KEY = "tokenmaxxing.driveCamera";
/** Camera distances: near, far, bonnet. */
const DISTANCES = 3;
/** How long the keys are up after getting in, and after H. */
const HINT_MS = 6_000;
/**
 * Where the bonnet camera sits by the shape of the car: how far ahead of the middle the windscreen's foot is (a share
 * of the length) and how high the eye is (a share of the height), a little over the bonnet. A van has none.
 */
const BONNET: Record<CarBuild, [screen: number, high: number]> = {
  hatch: [0.2, 0.82],
  sedan: [0.2, 0.82],
  estate: [0.2, 0.82],
  offroad: [0.19, 0.8],
  coupe: [0.12, 0.88],
  wedge: [0.2, 0.9],
  van: [0.47, 0.66],
  limo: [0.26, 0.82],
};
/** A knock softer than this (tiles a second lost) is not heard. */
const BUMP = 1.5;
/** Reports on their way at once, at most: a line that stalls is not filled with them. */
const IN_FLIGHT = 3;
/** A right stick pushed all the way, as a drag of so many pixels a second. */
const PAD_LOOK = 520;
/** A press further than this from where it began (CSS pixels) dragged the view, and is no click. */
const DRAG_PX = 6;

const held = new Held();
/** Where I sit, as the fleet says. */
let seat: { id: number; at: number } | null = null;
/** My car, while I drive it. */
let body: CarBody | null = null;
let events: CarEvents = { hit: 0, sliding: false, braking: false };
let wheel = 0;
let gas = 0;
/** What a correction moved the car by, still to be eased away. */
let slip: Slip = { x: 0, y: 0, a: 0 };
/** L's choice; null follows the dark. */
let lights: boolean | null = null;
let reportedAt = 0;
let inFlight = 0;
/** F was pressed at speed: brake, and get out when slow enough. */
let stopping = false;
/** Waiting for the server's answer to getting in, out or over. */
let busy = false;
let hintUntil = 0;
let bumpedAt = 0;
let hornedAt = 0;
let last = 0;

interface Seen {
  x: number;
  y: number;
  rolled: number;
  body: Sway;
}
const seen = new Map<number, Seen>();
const heardHorn = new Map<number, number>();

const speedOf = (b: CarBody): number => b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);
const inTown = (): boolean => world.room === "town" && shooter.mode === "off";

/** Somebody is driving: the picture must not doze. */
export const carsBusy = (): boolean =>
  world.room === "town" && (seat !== null || [...live.cars.values()].some((c) => c.car.seats[0] !== null));

/** A car standing on tile (x, y) that one walking there would walk into. Off one that one stands in, there is a way: out. */
export function blocksCar(x: number, y: number): boolean {
  if (world.room !== "town") return false;
  const me = self();
  for (const c of live.cars.values()) {
    if (Math.abs(c.speed) >= STANDS) continue;
    const box = boxOf(c);
    if (!covers(box, x, y)) continue;
    const from = (tx: number, ty: number) => Math.hypot(tx + 0.5 - c.x, ty + 0.5 - c.y);
    const isWayOut = me && covers(box, me.x, me.y) && from(x, y) > from(me.x, me.y);
    if (!isWayOut) return true;
  }
  return false;
}

/** Somebody walking freely at (x, y), tiles by their middles, kept `body` clear of every car that stands. */
export function clearOfCars(x: number, y: number, body: number): [number, number] {
  let at: [number, number] = [x + 0.5, y + 0.5];
  if (world.room === "town")
    for (const c of live.cars.values()) if (Math.abs(c.speed) < STANDS) at = outOf(boxOf(c), ...at, body);
  return [at[0] - 0.5, at[1] - 0.5];
}

const boxOf = (c: ShownCar): Near => ({
  car: c.car,
  x: c.x,
  y: c.y,
  a: c.a,
  speed: c.speed,
  length: c.model.length,
  width: c.model.width,
});

// MARK: In and out

const who = (): Who => ({ id: world.selfId, companyId: self()?.info.companyId ?? null });

const names: Names = {
  person: (id) => world.avatars.get(id)?.info.name,
  company: (id) => world.companies.get(id)?.name,
};

/** What F does right now, if anything. */
function offerNow(): Offer | null {
  if (!inTown()) return null;
  if (seat) {
    const c = myCar();
    return c ? seatOffer(c.car, seat.at, c.speed, who()) : null;
  }
  const me = self();
  if (!me || world.portalPending || (me.state !== "idle" && me.state !== "sit")) return null;
  const near = nearestCar([...live.cars.values()].map(boxOf), me.x + 0.5, me.y + 0.5);
  return near ? footOffer(near.car, who(), names) : null;
}

const say = (dialog: string): void => hud.set({ dialog });

/** Asks the server for a seat, and takes the answer before the next tick says it. */
async function ask(request: () => Promise<CarAnswer>): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const r = await request();
    if ("notice" in r) say(r.notice);
    else {
      takeCarNews(r.car);
      carSounds.door();
    }
  } catch (e) {
    say(errorText(e));
  } finally {
    busy = false;
  }
}

/** One of my own cars, brought to me (the garage's panel). */
export function takeCar(model: string, paint: number): Promise<void> {
  return ask(() => conn.carTake(model, paint));
}

const getIn = (id: number): Promise<void> => ask(() => conn.carEnter(id));

/** Into seat `at` of `car`, as the fleet has it. */
function sit(car: Car, at: number): void {
  seat = { id: car.id, at };
  body =
    at === 0
      ? {
          x: car.x,
          y: car.y,
          a: car.a,
          vx: Math.cos(car.a) * car.speed,
          vy: Math.sin(car.a) * car.speed,
          steer: car.steer,
        }
      : null;
  wheel = gas = 0;
  slip = { x: 0, y: 0, a: 0 };
  stopping = false;
  hintUntil = performance.now() + HINT_MS;
  const me = self();
  if (me) Object.assign(me, { state: "drive", from: null });
  if (hud.get().dialog) hud.set({ dialog: null });
}

/** Out, whoever said so. */
function out(): void {
  seat = null;
  body = null;
  stopping = false;
  held.clear();
  follow.lookBack = false;
}

/** F from the seat: out, when the car is slow enough; a driver going faster brakes to a stop first. */
async function leave(): Promise<void> {
  const mine = seat;
  const car = myCar();
  if (!mine || !car || busy) return;
  const speed = body ? speedOf(body) : car.speed;
  if (Math.abs(speed) >= STEP_OUT_SPEED) {
    if (body) stopping = true;
    else say(`🚗 Not at ${kmhOf(speed)} km/h. Wait for it to stop.`);
    return;
  }
  busy = true;
  try {
    // The server judges by the last it was told: tell it where the car came to rest.
    if (body) await conn.carReport(report(body));
    const r = await conn.carLeave();
    if (r && "notice" in r) return say(r.notice);
    const at = body ? { ...report(body), speed: 0, steer: 0, flags: 0 } : null;
    car.car.seats[mine.at] = null;
    if (at) place(mine.id, at);
    out();
    carSounds.door();
    send(Promise.resolve(r));
  } catch (e) {
    say(errorText(e));
  } finally {
    busy = false;
  }
}

/** F (or the pad's Y): out of the car I'm in, else into the one by me. */
export function getInOrOut(): void {
  if (seat) {
    if (seat.at > 0 || meansToQuit(performance.now())) void leave();
    return;
  }
  const offer = offerNow();
  if (offer) void getIn(offer.car);
}

/** E (or the pad's A), riding: over into the driver's seat when it is free and mine to take. */
export function takeWheel(): void {
  const car = myCar();
  if (seat && car && mayTakeWheel(car.car, seat.at, who())) void ask(() => conn.carShift());
}

// MARK: Driving

function report(b: CarBody): CarReport {
  const speed = speedOf(b);
  return {
    x: b.x,
    y: b.y,
    a: b.a,
    speed,
    steer: b.steer,
    flags:
      (events.braking ? CAR_FLAG.brake : 0) |
      (events.sliding ? CAR_FLAG.slide : 0) |
      (performance.now() - hornedAt < 400 ? CAR_FLAG.horn : 0) |
      (lightsOn() ? CAR_FLAG.lights : 0),
  };
}

const lightsOn = (): boolean => lights ?? lightsNow(performance.now()) > 0.05;

function sendReport(now: number): void {
  if (!body || busy || inFlight >= IN_FLIGHT || now - reportedAt < REPORT_MS) return;
  reportedAt = now;
  inFlight++;
  const from = seat;
  conn
    .carReport(report(body))
    .then((truth) => {
      if (!truth || !body || seat !== from) return;
      slip = slipOf(slip, body, truth);
      const far = Math.hypot(truth.x - body.x, truth.y - body.y);
      Object.assign(body, { x: truth.x, y: truth.y, a: truth.a });
      if (far > 1) body.vx = body.vy = 0;
    })
    // A report lost with the line: the next one says it all again.
    .catch(() => {})
    .finally(() => inFlight--);
}

/** The cars mine drives into, in no race: in one they all go through one another. By the seat: `mine` is of the last frame, and just in, one was shoved aside by oneself. */
const others = (): Near[] =>
  myRace() ? [] : [...live.cars.values()].filter((c) => c.car.id !== seat?.id).map(boxOf);

/** R: onto the nearest clear spot, when stuck. */
export function unstick(): void {
  const car = myCar();
  if (!body || !car || Math.abs(speedOf(body)) >= STEP_OUT_SPEED) return;
  const spot = clearSpot({ ...townGround(), others: others() }, body.x, body.y, car.model);
  if (spot) Object.assign(body, spot, { vx: 0, vy: 0 });
}

function step(now: number, dtMs: number, pad: Pad | null): void {
  const car = seat && fleet.get(seat.id);
  const model = car && carModel(car.model);
  if (!body || !model) return;
  const idle = hud.get().panel !== null;
  wheel = keyWheel(wheel, idle ? 0 : keySide(held), dtMs / 1000, speedOf(body));
  const input = idle ? { gas: 0, steer: wheel, handbrake: false } : inputOf(held, pad, wheel, touch);
  if (stopping) {
    const speed = speedOf(body);
    input.gas = speed > 0.5 ? -1 : speed < -0.5 ? 1 : 0;
    if (Math.abs(speed) < STEP_OUT_SPEED) {
      input.gas = 0;
      stopping = false;
      void leave();
    }
  }
  gas = input.gas;
  const race = myRace();
  const grid = race && heldAt(race);
  if (grid) {
    // On the grid: the engine and the wheel are all that move.
    Object.assign(body, grid, { vx: 0, vy: 0, steer: input.steer, loose: 0 });
    events = { hit: 0, sliding: false, braking: true };
    slip = { x: 0, y: 0, a: 0 };
    return;
  }
  const from = { x: body.x, y: body.y };
  const goes = race ? tuned(model, race.tune, courseIn(race)) : model;
  events = stepCar(body, input, dtMs / 1000, goes, { ...townGround(), others: others() });
  if (race) drove(race, from, body, now);
  if (events.hit > BUMP && now - bumpedAt > 250) {
    bumpedAt = now;
    carSounds.bump(events.hit);
  }
  slip = fadeSlip(slip, dtMs);
}

// MARK: The frame

/** Where every car is this frame, and what its body and wheels are at. */
function shown(now: number, dtMs: number): void {
  const mine = seat?.id ?? null;
  live.mine = mine;
  if (world.room !== "town") {
    live.cars.clear();
    seen.clear();
    return;
  }
  for (const id of live.cars.keys())
    if (!fleet.has(id)) {
      live.cars.delete(id);
      seen.delete(id);
    }
  for (const car of fleet.values()) {
    const model = carModel(car.model);
    if (!model) continue;
    const isMine = car.id === mine;
    const driven = isMine && body !== null;
    const pose: CarReport =
      driven && body
        ? { ...report(body), x: body.x + slip.x, y: body.y + slip.y, a: body.a + slip.a }
        : (shownAt(car.id, now) ?? car);
    const was = seen.get(car.id);
    const dx = was ? pose.x - was.x : 0;
    const dy = was ? pose.y - was.y : 0;
    const put = !was || Math.hypot(dx, dy) > JUMPED;
    const along = put ? 0 : dx * Math.cos(pose.a) + dy * Math.sin(pose.a);
    const next: Seen = {
      x: pose.x,
      y: pose.y,
      rolled: (was?.rolled ?? 0) + along,
      body: put
        ? { lean: 0, dive: 0, speed: pose.speed, a: pose.a }
        : sway(was.body, pose.speed, pose.a, dtMs),
    };
    seen.set(car.id, next);
    const driving = car.seats[0] !== null;
    live.cars.set(car.id, {
      ...pose,
      car,
      model,
      mine: isMine,
      rolled: next.rolled,
      lean: next.body.lean,
      dive: next.body.dive,
      brake: (pose.flags & CAR_FLAG.brake) !== 0,
      reverse: pose.speed < -0.2,
      lights: driving && (pose.flags & CAR_FLAG.lights) !== 0,
      sliding: (pose.flags & CAR_FLAG.slide) !== 0,
    });
  }
}

/** The horns the town heard: not my own car's, which sounded as I pressed. */
function horns(): void {
  for (const [id, at] of honked) {
    if (heardHorn.get(id) === at) continue;
    heardHorn.set(id, at);
    const c = live.cars.get(id);
    const me = myCar() ?? self();
    if (!c || !me || (c.mine && performance.now() - hornedAt < 1000)) continue;
    carSounds.horn(c.model, Math.hypot(c.x - me.x, c.y - me.y));
  }
}

function toHud(now: number): void {
  const car = myCar();
  if (!seat || !car) {
    drive.set({ mode: "none", hint: false, driverLeft: false });
    return;
  }
  const speed = car.speed;
  drive.set({
    mode: seat.at === 0 ? "driver" : "passenger",
    car: car.model.name,
    kmh: kmhOf(speed),
    gear: speed < -0.2 ? "R" : Math.abs(speed) * KMH < 1 && gas <= 0 ? "P" : "D",
    street: streetAt(Math.floor(car.x), Math.floor(car.y)),
    seats: car.car.seats.map((id) =>
      id === null ? null : id === world.selfId ? "You" : (names.person(id) ?? "Somebody"),
    ),
    mayDrive: mayDrive(car.car, world.selfId, who().companyId),
    driverLeft: seat.at > 0 && car.car.seats[0] === null,
    sliding: car.sliding,
    hint: now < hintUntil,
  });
}

/** The controller, from a seat: its buttons and the right stick. */
function padButtons(pad: Pad, dtMs: number): void {
  if (hud.get().panel) return;
  if (pad.justPressed(PAD.enter)) getInOrOut();
  if (pad.justPressed(PAD.wheel)) takeWheel();
  if (pad.justPressed(PAD.horn) && seat?.at === 0) horn();
  if (pad.justPressed(PAD.camera)) nextCamera();
  if (pad.look[0] || pad.look[1])
    viewHooks.look?.((pad.look[0] * dtMs * PAD_LOOK) / 1000, (pad.look[1] * dtMs * PAD_LOOK) / 1000);
}

/** Once a frame, before the town's own walking. */
export function driveFrame(now: number): void {
  const dtMs = last ? Math.min(250, now - last) : 16;
  last = now;
  // A dropped line, or leaving town (the shooter takes one out of the car): out.
  if (seat && (!conn.isConnected || !inTown())) {
    const car = fleet.get(seat.id);
    if (car && car.seats[seat.at] === world.selfId) car.seats[seat.at] = null;
    out();
  }
  let mine: { car: Car; at: number } | null = null;
  if (inTown())
    for (const car of fleet.values()) {
      const at = car.seats.indexOf(world.selfId);
      if (at >= 0) mine = { car, at };
    }
  if (!mine) {
    if (seat) out();
  } else if (seat?.id !== mine.car.id || seat.at !== mine.at) sit(mine.car, mine.at);
  const pad = readPad(now);
  if (seat && pad.connected) padButtons(pad, dtMs);
  follow.lookBack = seat !== null && (held.has("back") || (pad.connected && pad.pressed(PAD.back)));
  step(now, dtMs, pad.connected ? pad : null);
  shown(now, dtMs);
  sendReport(now);
  raceFrame(now, body);
  const ear = myCar() ?? self() ?? null;
  carSounds.run(live.cars.values(), gas, ear);
  horns();
  toHud(now);
}

// MARK: The camera

/** What the follow camera wants of the car I'm in, in tiles (the renderer adds the town's offset). */
function chaseTarget(): ChaseTarget | null {
  const car = myCar();
  if (!car || live.view !== "behind") return null;
  const { length, height } = car.model;
  const speed = Math.abs(car.speed);
  // It looks a little into the turn, going forwards.
  const a = car.a + (car.speed > 0 ? car.steer * 0.2 * Math.min(1, speed / 8) : 0);
  const base = { id: car.car.id, speed, followMs: 35 };
  if (live.distance === 2) {
    // Just ahead of the windscreen, low over the bonnet. Looking back it is from behind the tail, not through the car.
    const [screen, high] = BONNET[car.model.build];
    const ahead = follow.lookBack ? -(length / 2 + 0.1) : length * screen + 0.08;
    return {
      ...base,
      x: car.x + Math.cos(car.a) * ahead,
      z: car.y + Math.sin(car.a) * ahead,
      a: car.a,
      eye: height * high,
      distance: 0.06,
      rise: 0.01,
      lead: 4,
      // Stuck to the car: any lag would put it back among the people in it.
      followMs: 1,
      locked: true,
    };
  }
  const far = live.distance === 1;
  return {
    ...base,
    x: car.x,
    z: car.y,
    a,
    eye: height * 0.8 + 0.3,
    distance: far ? 3.8 + length * 1.3 : 2.4 + length,
    rise: far ? 1.9 + height * 0.6 : 0.9 + height * 0.4,
    lead: far ? 2 : 1.4,
  };
}

/** The camera as chosen, kept for the next drive: behind or from above, and how far (near, far, bonnet). */
export function setCamera(view: DriveView, distance: number): void {
  live.view = view;
  live.distance = distance % DISTANCES;
  storage.setItem(VIEW_KEY, view);
  storage.setItem(DISTANCE_KEY, String(live.distance));
}

export const nextCamera = (): void => setCamera(live.view, live.distance + 1);
const swapView = (): void => setCamera(live.view === "behind" ? "above" : "behind", live.distance);

// MARK: Keys

export function horn(): void {
  const car = myCar();
  if (!car) return;
  hornedAt = performance.now();
  carSounds.horn(car.model);
  void conn.carHorn().catch(() => {});
}

const typing = (e: Event): boolean =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

const release = (): void => {
  held.clear();
  Object.assign(touch, { gas: 0, steer: 0, handbrake: false });
  follow.lookBack = false;
};

/** H: the keys again, for a while. */
export function showKeys(): void {
  const now = performance.now();
  hintUntil = now < hintUntil ? 0 : now + HINT_MS;
}

/** Ahead of the town's own keys and clicks (`game/input.ts`): from a car they are the car's. Call once. */
export function bindDrive(host: HTMLElement): void {
  live.view = (storage.getItem(VIEW_KEY) as DriveView | null) === "above" ? "above" : "behind";
  live.distance = Number(storage.getItem(DISTANCE_KEY) ?? 0) % DISTANCES || 0;
  follow.target = chaseTarget;
  driver.driving = () => seat !== null;
  driver.prompt = () => offerNow()?.prompt ?? null;
  driver.getIn = () => {
    if (!seat) getInOrOut();
  };

  const keep = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (typing(e) || e.metaKey || !inTown() || hud.get().panel) return;
      if (!seat) {
        // On foot only F is the cars', and only beside one.
        if (!KEYS.enter.includes(e.code) || e.ctrlKey || e.repeat || !offerNow()) return;
        keep(e);
        return getInOrOut();
      }
      const action = actionOf(e.code);
      if (!action) {
        if (!passes(e.code) && !e.ctrlKey && !e.altKey) keep(e);
        return;
      }
      keep(e);
      held.down(e.code);
      if (e.repeat) return;
      if (action === "enter") getInOrOut();
      else if (action === "use") {
        if (seat.at === 0) horn();
        else takeWheel();
      } else if (action === "camera") nextCamera();
      else if (action === "view") swapView();
      else if (action === "help") showKeys();
      else if (action === "lights") lights = !lightsOn();
      else if (action === "reset") unstick();
      // Not while racing: a panel takes one's hands off the wheel.
      else if (action === "race" && !myRace()) hud.set({ panel: { kind: "races" } });
      // Driving asks for the mouse as walking does, in whichever view the key has just left it.
      walkGesture();
    },
    true,
  );
  window.addEventListener("keyup", (e) => held.up(e.code), true);
  window.addEventListener("blur", release);
  window.addEventListener("focusin", (e) => {
    if (typing(e)) release();
  });

  // Clicking or tapping a car gets in. From a seat the town's clicks (walking, taking) wait.
  let down: [number, number] | null = null;
  host.addEventListener(
    "pointerdown",
    (e) => {
      down = [e.clientX, e.clientY];
    },
    true,
  );
  host.addEventListener(
    "click",
    (e) => {
      if (!inTown() || hud.get().panel) return;
      if (seat) return keep(e);
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > DRAG_PX) return;
      const car = carAt(e.clientX, e.clientY);
      const me = self();
      if (!car || !me || (me.state !== "idle" && me.state !== "sit")) return;
      const box = boxOf(car);
      // Out of reach, the click walks there as any other does.
      if (reachTo(box, me.x + 0.5, me.y + 0.5) > REACH) return;
      keep(e);
      void getIn(car.car.id);
    },
    true,
  );
  for (const name of ["contextmenu", "auxclick"])
    host.addEventListener(
      name,
      (e) => {
        if (seat) keep(e);
      },
      true,
    );
  // The QA scripts read what is driven here (`scripts/qa/drive.mjs`).
  if (storage.getItem("tokenmaxxing.qa"))
    Object.assign(window, {
      __drive: { live, hud: drive, body: () => body, takeCar, setCamera, touch, race: raceNow },
    });
}

/** The car under a point of the window. */
function carAt(clientX: number, clientY: number): ShownCar | null {
  if (live.pick) {
    const id = live.pick(clientX, clientY);
    return id === null ? null : (live.cars.get(id) ?? null);
  }
  const tile = pickTile(clientX, clientY);
  if (!tile) return null;
  return [...live.cars.values()].find((c) => covers(boxOf(c), tile.x, tile.y)) ?? null;
}
