/**
 * How a car drives: the arcade handling everybody's own game runs for the car they're in, and the town as a driver
 * meets it. Pure and deterministic: the same input over the same time ends in the same place, whatever the frame rate.
 *
 * Arcade, not a simulator: the wheel eases over and springs back, locks less the faster one goes, the brakes are
 * strong and pause at standstill before they become reverse, a wall is slid along, and the handbrake breaks the rear
 * loose so it can be held sideways and caught again. Coordinates are tiles and radians as `cars.ts` has them.
 */
import { CAR_MODELS, type CarModel, KMH, onTwoWheels } from "./cars.ts";
import type { Solids } from "./fps/solids.ts";
import type { GameMap } from "./maps.ts";
import { COBBLE, CROSSING, isPavement, isRoadway, PLANKS, ROAD } from "./old-town.ts";

export interface CarBody {
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  /** The front wheels, -1 hard left to 1 hard right. */
  steer: number;
  /** How loose the rear is, 0 to 1: up with the handbrake, and it takes a moment to grip again. */
  loose?: number;
  /** How long the brake has been held at a standstill, seconds: reverse comes after `REVERSE_PAUSE`. */
  wait?: number;
}

export interface CarInput {
  /** -1 to 1: negative brakes, then reverses. */
  gas: number;
  steer: number;
  handbrake: boolean;
}

/** Another car's box, where it stands. */
export interface Obstacle {
  x: number;
  y: number;
  a: number;
  length: number;
  width: number;
}

export interface DriveGround {
  solids: Solids;
  /** What tyres hold on: roads, and paving wherever it is. */
  isRoad(x: number, y: number): boolean;
  /**
   * Where cars set out from, so that a place counts as one they can get to: the roadways. The old town is paved too,
   * and walled in. Left out, it is wherever `isRoad` says.
   */
  isRoadway?(x: number, y: number): boolean;
  others: readonly Obstacle[];
}

export interface CarEvents {
  /** How hard it hit something: the speed it lost to it, tiles a second. */
  hit: number;
  sliding: boolean;
  braking: boolean;
}

/** What tyres count as road; anything else is rough (`CarModel.rough`). The pavement is a lane's tile by the road. */
const PAVED: readonly string[] = [ROAD, CROSSING, COBBLE, PLANKS, ":"];

/** `DriveGround.isRoad` of a town map. */
const roadOf =
  (map: GameMap) =>
  (x: number, y: number): boolean => {
    const [tx, ty] = [Math.floor(x), Math.floor(y)];
    const ch = map.at(tx, ty);
    return PAVED.includes(ch) || (ch === "," && isPavement(tx, ty));
  };

/** The town as cars meet it, but for the other cars. */
export const groundOf = (map: GameMap, solids: Solids): DriveGround => ({
  solids,
  isRoad: roadOf(map),
  isRoadway: (x, y) => isRoadway(Math.floor(x), Math.floor(y)),
  others: [],
});

/** The speedometer's number for `speed` tiles a second; `dial` is what its own makes of one (`CarModel.dial`). */
export const kmhOf = (speed: number, dial = KMH): number => Math.round(Math.abs(speed) * dial);

/** The longest step of the sums, seconds; and the most time one call may bring (a tab that slept). */
const SUBSTEP = 1 / 120;
const MAX_DT = 0.25;

/** The wheel: how fast it turns in, and how much faster it centres, in full locks a second. */
const STEER_IN = 4.5;
const STEER_BACK = 8;

/** Tiles a second, every second: the least the brakes take, how much of its pull they are, and coasting. */
const BRAKE = 24;
const BRAKE_PULLS = 1.7;
const ROLL = 1.4;
const DRAG = 0.008;
/** Above what the ground allows (onto grass at speed), and dragged by a locked rear. */
const OVER_DRAG = 14;
const HAND_DRAG = 6;
/** Seconds stood on the brake before it reverses, the most it reverses and how much of its pull it does it with. */
const REVERSE_PAUSE = 0.2;
const REVERSE_TOP = 3.5;
const REVERSE_PULL = 0.75;
/** The last of the top speed comes gently: this share of it. */
const EASE = 0.3;

/** The tightest turn: a floor, and so much a tile of length. */
const TURN_RADIUS = 0.5;
const TURN_PER_LENGTH = 0.5;
/** How hard it can corner, tiles a second every second: a base and what grip adds. This is what narrows the lock. */
const CORNER = 12;
const CORNER_GRIP = 18;
/** Sideways speed dies this fast, per second: gripping (by the model's grip), and with the rear loose. */
const HOLD = 4;
const HOLD_GRIP = 11;
const SLIDE_HOLD = 1.3;
/** How much of what a gripping tyre takes sideways comes back as speed forwards. */
const KEPT = 0.82;
/** Steering into a slide holds this much harder. */
const COUNTER = 1.8;
/** Past this angle of slide (radians) the car stops turning further in: no spins. */
const SPIN = 0.75;
/** Models with less grip than this step out on the throttle in a turn. */
const POWER_GRIP = 0.82;
/** Faster than this sideways is sliding, tiles a second. */
const SLIDING = 2;

/** A wall touched scrubs this share of speed a second, and a knock at one end turns the car this much. */
const SCRAPE = 0.35;
const TWIST = 0.6;
/** Solids standing higher than this are driven under (a gate's arch), lower than this over. */
const UNDER = 1;
const OVER = 0.1;
/** As good as not touching, tiles. */
const TOUCH = 0.01;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const toward = (v: number, goal: number, by: number): number =>
  v < goal ? Math.min(goal, v + by) : Math.max(goal, v - by);

export function stepCar(
  body: CarBody,
  input: CarInput,
  dt: number,
  model: CarModel,
  ground: DriveGround,
): CarEvents {
  const events: CarEvents = { hit: 0, sliding: false, braking: false };
  const time = clamp(dt, 0, MAX_DT);
  if (time === 0) return events;
  const n = Math.ceil(time / SUBSTEP - 1e-6);
  const gas = clamp(input.gas || 0, -1, 1);
  const wheel = clamp(input.steer || 0, -1, 1);
  for (let i = 0; i < n; i++) substep(body, gas, wheel, input.handbrake, time / n, model, ground, events);
  return events;
}

function substep(
  body: CarBody,
  gas: number,
  wheel: number,
  handbrake: boolean,
  h: number,
  model: CarModel,
  ground: DriveGround,
  events: CarEvents,
): void {
  const turningIn = Math.abs(wheel) > Math.abs(body.steer) && wheel * body.steer >= 0;
  body.steer = toward(body.steer, wheel, h * (turningIn ? STEER_IN : STEER_BACK));

  const road = ground.isRoad(body.x, body.y);
  const top = model.top * (road ? 1 : model.rough);
  let fx = Math.cos(body.a);
  let fy = Math.sin(body.a);
  let fwd = body.vx * fx + body.vy * fy;
  let side = body.vy * fx - body.vx * fy;

  // The rear: loose at once, gripping again over a moment, so a slide can be caught and held.
  const powered =
    gas > 0.7 && Math.abs(body.steer) > 0.6 && model.grip < POWER_GRIP && fwd > 3 && fwd < top * 0.8;
  const speed = Math.hypot(fwd, side);
  let wanted = powered ? (POWER_GRIP - model.grip) * 3 : 0;
  if (handbrake && speed > 2) wanted = 1;
  let loose = body.loose ?? 0;
  loose = toward(loose, wanted, h * (wanted > loose ? 8 : 2.5));
  body.loose = loose;

  // The turn: tight when slow, and no harder than the tyres can corner when fast.
  const radius = TURN_RADIUS + model.length * TURN_PER_LENGTH;
  const corner = (CORNER + CORNER_GRIP * model.grip) * (road ? 1 : 0.75) * (1 + loose * 0.5);
  const rolling = Math.hypot(fwd, side * loose);
  let turn = body.steer * Math.min(rolling / radius, corner / Math.max(rolling, 0.1)) * (1 + loose * 0.35);
  if (fwd < 0) turn = -turn;
  const slip = Math.atan2(side, Math.max(Math.abs(fwd), 0.5));
  if (turn * slip < 0) turn *= clamp(1 - (Math.abs(slip) - SPIN) / 0.3, 0, 1);

  const before = { x: body.x, y: body.y, a: body.a };
  body.a += turn * h;
  fx = Math.cos(body.a);
  fy = Math.sin(body.a);
  fwd = body.vx * fx + body.vy * fy;
  side = body.vy * fx - body.vx * fy;

  // Forwards and back.
  const brake = Math.max(BRAKE, model.pull * BRAKE_PULLS);
  let braking = false;
  if (gas >= 0) body.wait = 0;
  if (gas > 0) {
    if (fwd < -0.15) {
      fwd = Math.min(0, fwd + brake * gas * h);
      braking = true;
    } else if (fwd < top) {
      const pull = model.pull * gas * (handbrake ? 0.4 : 1) * Math.min(1, (top - fwd) / (top * EASE) + 0.12);
      fwd = Math.min(top, fwd + pull * h);
    }
  } else if (gas < 0) {
    if (fwd > 0.15) {
      fwd = Math.max(0, fwd + brake * gas * h);
      braking = true;
    } else if (fwd > -0.05 && (body.wait ?? 0) < REVERSE_PAUSE) {
      body.wait = (body.wait ?? 0) + h;
      fwd = 0;
      braking = true;
    } else {
      const back = Math.min(REVERSE_TOP, top * 0.45);
      fwd = Math.max(-back, fwd + model.pull * REVERSE_PULL * gas * h);
    }
  } else fwd = toward(fwd, 0, (ROLL + DRAG * fwd * fwd) * h);
  if (fwd > top) fwd = Math.max(top, fwd - OVER_DRAG * h);
  if (handbrake) fwd = toward(fwd, 0, HAND_DRAG * h);

  // Sideways: what the tyres take, most of it going back into going forwards.
  let hold = HOLD + HOLD_GRIP * model.grip * model.grip;
  if (!road) hold *= 0.55;
  hold += (SLIDE_HOLD - hold) * loose;
  if (body.steer * side > 0) hold *= COUNTER;
  const kept = side * Math.exp(-hold * h);
  if (Math.abs(fwd) > 0.5)
    fwd = Math.sign(fwd) * Math.sqrt(fwd * fwd + KEPT * (1 - loose) * (side * side - kept * kept));
  side = kept;

  body.vx = fx * fwd - fy * side;
  body.vy = fy * fwd + fx * side;
  body.x += body.vx * h;
  body.y += body.vy * h;
  collide(body, before, h, model, ground, events);

  events.braking ||= braking || (handbrake && speed > 1);
  events.sliding ||= Math.abs(side) > SLIDING || (handbrake && speed > 4);
}

// MARK: What is in the way

/** A push out of something: which way, how far, and where along the car it was touched. */
interface Contact {
  nx: number;
  ny: number;
  depth: number;
  at: number;
}

/** A car's body as circles along its middle: their radius, and where they sit from its centre. */
function shapeOf(model: CarModel): { r: number; at: number[] } {
  const r = model.width / 2;
  const span = Math.max(0, model.length / 2 - r);
  const n = span === 0 ? 1 : Math.ceil((2 * span) / r) + 1;
  return { r, at: Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span + (2 * span * i) / (n - 1))) };
}

/** The push out of a box `[x0, y0, x1, y1]` for a circle, if it is in it. */
function fromBox(
  x: number,
  y: number,
  r: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { nx: number; ny: number; depth: number } | null {
  const dx = x - clamp(x, x0, x1);
  const dy = y - clamp(y, y0, y1);
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 0) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, depth: r - d };
  }
  // The middle is inside: out by the nearest side.
  const [left, right, up, down] = [x - x0, x1 - x, y - y0, y1 - y];
  const least = Math.min(left, right, up, down);
  const depth = least + r;
  if (least === left) return { nx: -1, ny: 0, depth };
  if (least === right) return { nx: 1, ny: 0, depth };
  return least === up ? { nx: 0, ny: -1, depth } : { nx: 0, ny: 1, depth };
}

/** The deepest push out of the town for a circle at (x, y): its walls, posts and edges. */
function circleContact(
  solids: Solids,
  x: number,
  y: number,
  r: number,
): { nx: number; ny: number; depth: number } | null {
  let worst: { nx: number; ny: number; depth: number } | null = null;
  const keep = (c: { nx: number; ny: number; depth: number } | null) => {
    if (c && c.depth > (worst?.depth ?? 0)) worst = c;
  };
  const { x0, z0, x1, z1 } = solids.ground;
  if (x - r < x0) keep({ nx: 1, ny: 0, depth: x0 - x + r });
  if (x + r > x1) keep({ nx: -1, ny: 0, depth: x + r - x1 });
  if (y - r < z0) keep({ nx: 0, ny: 1, depth: z0 - y + r });
  if (y + r > z1) keep({ nx: 0, ny: -1, depth: y + r - z1 });
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++)
      for (const s of solids.at(tx, ty)) {
        if (s.y0 >= UNDER || s.y1 <= OVER) continue;
        if (s.r === undefined) {
          keep(fromBox(x, y, r, s.x0, s.z0, s.x1, s.z1));
          continue;
        }
        const dx = x - (s.x0 + s.x1) / 2;
        const dy = y - (s.z0 + s.z1) / 2;
        const d = Math.hypot(dx, dy);
        if (d < r + s.r) keep(d > 0 ? { nx: dx / d, ny: dy / d, depth: r + s.r - d } : null);
      }
  return worst;
}

/** The deepest push a car standing at (x, y, a) needs, out of the town and the other cars. */
function contactAt(ground: DriveGround, x: number, y: number, a: number, model: CarModel): Contact | null {
  const { r, at } = shapeOf(model);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  let worst: Contact | null = null;
  for (const along of at) {
    const cx = x + cos * along;
    const cy = y + sin * along;
    const wall = circleContact(ground.solids, cx, cy, r);
    if (wall && wall.depth > (worst?.depth ?? 0)) worst = { ...wall, at: along };
    for (const o of ground.others) {
      const c = Math.cos(o.a);
      const s = Math.sin(o.a);
      const u = (cx - o.x) * c + (cy - o.y) * s;
      const w = (cy - o.y) * c - (cx - o.x) * s;
      const hit = fromBox(u, w, r, -o.length / 2, -o.width / 2, o.length / 2, o.width / 2);
      if (hit && hit.depth > (worst?.depth ?? 0))
        worst = { nx: hit.nx * c - hit.ny * s, ny: hit.nx * s + hit.ny * c, depth: hit.depth, at: along };
    }
  }
  return worst;
}

const depthAt = (ground: DriveGround, x: number, y: number, a: number, model: CarModel): number =>
  contactAt(ground, x, y, a, model)?.depth ?? 0;

/** Whether this model stands at (x, y, a) without touching anything. */
export const carFree = (ground: DriveGround, x: number, y: number, a: number, model: CarModel): boolean =>
  depthAt(ground, x, y, a, model) <= TOUCH;

/** Whether the point (x, y) is inside something that stops a car, or off the map. */
export const insideSolid = (solids: Solids, x: number, y: number): boolean =>
  circleContact(solids, x, y, 0.02) !== null;

/** Pushes the car out of what it drove into, taking the speed that went into it. */
function collide(
  body: CarBody,
  before: { x: number; y: number; a: number },
  h: number,
  model: CarModel,
  ground: DriveGround,
  events: CarEvents,
): void {
  let touched = false;
  for (let i = 0; i < 5; i++) {
    const c = contactAt(ground, body.x, body.y, body.a, model);
    if (!c) break;
    touched = true;
    body.x += c.nx * (c.depth + 0.001);
    body.y += c.ny * (c.depth + 0.001);
    // A knock at one end turns the car off what it hit.
    body.a += (Math.cos(body.a) * c.ny - Math.sin(body.a) * c.nx) * c.at * c.depth * TWIST;
    const into = body.vx * c.nx + body.vy * c.ny;
    if (into >= 0) continue;
    body.vx -= into * c.nx;
    body.vy -= into * c.ny;
    events.hit += -into;
  }
  if (!touched) return;
  const scrape = SCRAPE * h;
  events.hit += Math.hypot(body.vx, body.vy) * scrape;
  body.vx *= 1 - scrape;
  body.vy *= 1 - scrape;
  // Squeezed with no way out: back where it was. Already overlapping (another car drove into it), it may
  // still move as long as it gets no deeper in, or it could never leave.
  const depth = depthAt(ground, body.x, body.y, body.a, model);
  if (depth <= TOUCH || depth <= depthAt(ground, before.x, before.y, before.a, model)) return;
  Object.assign(body, before);
  body.vx = 0;
  body.vy = 0;
}

// MARK: Somewhere to put a car

/** The grid `DriveMap` floods, tiles; and for what is no wider than `SLIM` either side, to find the gaps it fits. */
const CELL = 0.5;
const FINE_CELL = 0.25;
const SLIM = 0.3;
/** How far `clearSpot` looks, tiles, unless asked for more. */
const CLEAR_REACH = 6;

/** Where a car this wide can get to from the roads, on a grid: worked out once per town and width. */
export class DriveMap {
  private readonly cells: Uint8Array;
  private readonly cell: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly x0: number;
  private readonly y0: number;

  constructor(ground: DriveGround, r: number) {
    const { x0, z0, x1, z1 } = ground.solids.ground;
    const cell = r > SLIM ? CELL : FINE_CELL;
    this.cell = cell;
    this.x0 = x0;
    this.y0 = z0;
    this.cols = Math.ceil((x1 - x0) / cell);
    this.rows = Math.ceil((z1 - z0) / cell);
    this.cells = new Uint8Array(this.cols * this.rows);
    const queue: number[] = [];
    const visit = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= this.cols || j >= this.rows || this.cells[j * this.cols + i]) return;
      const x = x0 + (i + 0.5) * cell;
      const y = z0 + (j + 0.5) * cell;
      if (circleContact(ground.solids, x, y, r)) return;
      this.cells[j * this.cols + i] = 1;
      queue.push(j * this.cols + i);
    };
    const setsOut = ground.isRoadway ?? ground.isRoad;
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++)
        if (setsOut(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) visit(i, j);
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head]! % this.cols;
      const j = Math.floor(queue[head]! / this.cols);
      visit(i + 1, j);
      visit(i - 1, j);
      visit(i, j + 1);
      visit(i, j - 1);
    }
  }

  reaches(x: number, y: number): boolean {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((y - this.y0) / this.cell);
    return i >= 0 && j >= 0 && i < this.cols && j < this.rows && this.cells[j * this.cols + i] === 1;
  }
}

/** Cars are sorted into a few widths, each rounded up to this many tiles, so a town has only a few of these maps. */
const WIDTH_STEP = 0.09;
const driveMaps = new WeakMap<Solids, Map<number, DriveMap>>();

function driveMapOf(ground: DriveGround, halfWidth: number): DriveMap {
  const r = Math.ceil(halfWidth / WIDTH_STEP - 1e-6) * WIDTH_STEP;
  let byWidth = driveMaps.get(ground.solids);
  if (!byWidth) {
    byWidth = new Map();
    driveMaps.set(ground.solids, byWidth);
  }
  const map = byWidth.get(r) ?? new DriveMap(ground, r);
  byWidth.set(r, map);
  return map;
}

/** The narrowest thing on four wheels, tiles across: the gaps in the old town's walls are made for it not to fit. */
export const NARROWEST = Math.min(...CAR_MODELS.filter((m) => !onTwoWheels(m)).map((m) => m.width));

/**
 * Whether something `width` tiles across could be at (x, y) at all, having driven there from a road. Every car is
 * asked for as the narrowest is, so left out it is that one's. A cell off counts too: a car along a wall has its middle
 * nearer it than a cell's middle can be.
 */
export function couldBeAt(ground: DriveGround, x: number, y: number, width = NARROWEST): boolean {
  const map = driveMapOf(ground, Math.min(width, NARROWEST) / 2);
  for (const dy of [0, -CELL, CELL])
    for (const dx of [0, -CELL, CELL]) if (map.reaches(x + dx, y + dy)) return true;
  return false;
}

/**
 * The nearest place to (x, y), and the way to stand there, where this model is free and can drive off to a road; a
 * road a little further beats rough ground right here. Only places `allow` takes, if given. Null when there is none
 * within `reach` tiles.
 */
export function clearSpot(
  ground: DriveGround,
  x: number,
  y: number,
  model: CarModel,
  reach = CLEAR_REACH,
  allow: (x: number, y: number) => boolean = () => true,
): { x: number; y: number; a: number } | null {
  const map = driveMapOf(ground, model.width / 2);
  const near: { x: number; y: number; score: number }[] = [];
  const steps = Math.floor(reach / CELL);
  for (let j = -steps; j <= steps; j++)
    for (let i = -steps; i <= steps; i++) {
      const d = Math.hypot(i, j) * CELL;
      if (d > reach) continue;
      const at = { x: x + i * CELL, y: y + j * CELL };
      if (map.reaches(at.x, at.y) && allow(at.x, at.y))
        near.push({ ...at, score: d + (ground.isRoad(at.x, at.y) ? 0 : 3) });
    }
  near.sort((a, b) => a.score - b.score);
  for (const at of near) {
    // Along the way there is most room to drive off.
    let best: { a: number; room: number } | null = null;
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      if (!carFree(ground, at.x, at.y, a, model)) continue;
      let room = 0;
      while (room < 6) {
        const d = (room + 1) * CELL;
        if (!carFree(ground, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, a, model)) break;
        room++;
      }
      if (room > (best?.room ?? 0)) best = { a, room };
    }
    if (best) return { x: at.x, y: at.y, a: best.a };
  }
  return null;
}
