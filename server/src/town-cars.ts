/**
 * The cars standing and driving about town, as `world` keeps them: who is in which, whose it is, where it goes when
 * it has been left, and what of it everybody has yet to hear. Plain functions over one `Fleet`, so it is tested
 * without Rivet. All of it is memory: a waking world parks them again (`newFleet`, `setCompanyCars`).
 */
import {
  BAYS,
  type Car,
  type CarReport,
  carModel,
  HOME_AFTER_MS,
  iconOf,
  mayDrive,
  onTwoWheels,
  STANDS,
  TILE_SPILL,
  writeCars,
} from "@tokenmaxxing/core/cars.ts";
import {
  clearSpot,
  couldBeAt,
  type DriveGround,
  insideSolid,
  type Obstacle,
} from "@tokenmaxxing/core/drive.ts";
import { CAR_PARKS } from "@tokenmaxxing/core/old-town.ts";
import { DIRS, type Facing } from "@tokenmaxxing/core/world.ts";

/** A car as the world keeps it. */
export interface TownCar extends Car {
  /** Where it goes back to; your own goes back to the garage, which is out of town. */
  home: Pose | null;
  /** Since when nobody has been in it (epoch ms); null while somebody is. */
  emptyAt: number | null;
  /** Tiles the driver may still report to have moved, and when they last did. */
  budget: number;
  reportedAt: number;
  /** When it last went anywhere, or somebody last got in: nobody keeps one of the town's cars standing (`beat`). */
  usedAt: number;
}

export interface Pose {
  x: number;
  y: number;
  a: number;
}

export interface Fleet {
  cars: Map<number, TownCar>;
  nextId: number;
  /** A company car's row in the bag, to its id here. */
  rows: Map<number, number>;
  /** Since the last `takeNews`: where these are, everything about those, and which are no more. */
  moved: Set<number>;
  changed: Set<number>;
  gone: number[];
}

/** A car of a company's, as `town` has it. */
export interface CompanyCar {
  id: number;
  item: string;
}

/** A company as its cars are parked by it. */
export interface Parking {
  ground: DriveGround;
  /** The tile one steps out onto from its door; undefined without a house. */
  door: readonly [number, number] | undefined;
  /** Where a car may be left: not out in the roadway. */
  allow(x: number, y: number): boolean;
}

/** A report this late still counts, seconds; and the faster than its top speed a driver may seem to go. */
const JITTER_S = 0.8;
export const SLACK = 1.2;
/** No report for this long and the car stands. */
const SILENT_MS = 1_000;
/** Moved less than this between two reports, tiles, a car is standing. */
const STANDING = 0.02;
/** How far from a company's door, and from a car park's middle, its cars are parked, tiles. */
const DOOR_REACH = 8;
const PARK_REACH = 8;
export function newFleet(): Fleet {
  const fleet: Fleet = {
    cars: new Map(),
    nextId: 1,
    rows: new Map(),
    moved: new Set(),
    changed: new Set(),
    gone: [],
  };
  for (const { what, ...bay } of BAYS) add(fleet, { ...what, kind: "town", owner: 0 }, bay, bay, 0);
  fleet.changed.clear();
  return fleet;
}

function add(
  fleet: Fleet,
  what: Pick<Car, "model" | "paint" | "kind" | "owner">,
  at: Pose,
  home: Pose | null,
  now: number,
): TownCar {
  const car: TownCar = {
    ...what,
    id: fleet.nextId++,
    x: at.x,
    y: at.y,
    a: at.a,
    speed: 0,
    steer: 0,
    flags: 0,
    seats: Array.from({ length: carModel(what.model)!.seats }, () => null),
    home,
    emptyAt: now,
    budget: 0,
    reportedAt: 0,
    usedAt: now,
  };
  fleet.cars.set(car.id, car);
  fleet.changed.add(car.id);
  return car;
}

/** A car as everybody in town knows it, without what only the world needs. */
export const shown = ({ home, emptyAt, budget, reportedAt, usedAt, ...car }: TownCar): Car => ({
  ...car,
  seats: [...car.seats],
});

export const riders = (car: Car): number[] => car.seats.filter((s): s is number => s !== null);

export function carOf(fleet: Fleet, userId: number): { car: TownCar; seat: number } | null {
  for (const car of fleet.cars.values()) {
    const seat = car.seats.indexOf(userId);
    if (seat >= 0) return { car, seat };
  }
  return null;
}

/** Takes a car off the town; returns who was in it. */
export function removeCar(fleet: Fleet, id: number): number[] {
  const car = fleet.cars.get(id);
  if (!car) return [];
  fleet.cars.delete(id);
  fleet.moved.delete(id);
  fleet.changed.delete(id);
  fleet.gone.push(id);
  return riders(car);
}

/** The other cars' boxes, as one driving or parking meets them. */
export const obstacles = (fleet: Fleet, except?: number): Obstacle[] =>
  [...fleet.cars.values()]
    .filter((c) => c.id !== except)
    .map(({ x, y, a, model }) => {
      const { length, width } = carModel(model)!;
      return { x, y, a, length, width };
    });

/** How far (x, y) is from a car's body, tiles. */
export function reachOf(car: Car, x: number, y: number): number {
  const { length, width } = carModel(car.model)!;
  const cos = Math.cos(car.a);
  const sin = Math.sin(car.a);
  const along = (x - car.x) * cos + (y - car.y) * sin;
  const across = (y - car.y) * cos - (x - car.x) * sin;
  return Math.hypot(Math.max(0, Math.abs(along) - length / 2), Math.max(0, Math.abs(across) - width / 2));
}

/** Who is after a seat. */
export interface Rider {
  id: number;
  companyId: number | null;
}

/**
 * Into `car`: the driver's seat when it is free and theirs to take, else beside whoever drives. `owner` names
 * whose it is, for the one turned away.
 */
export function board(
  fleet: Fleet,
  car: TownCar,
  who: Rider,
  owner: string,
  now: number,
): { seat: number } | { notice: string } {
  const drives = mayDrive(car, who.id, who.companyId);
  let seat = car.seats[0] === null && drives ? 0 : -1;
  if (seat < 0 && (drives || car.seats[0] !== null)) seat = car.seats.indexOf(null, 1);
  if (seat < 0) {
    const model = carModel(car.model)!;
    if (drives || car.seats[0] !== null) return { notice: `${iconOf(model)} Every seat is taken.` };
    const short = model.name.split(" ").at(onTwoWheels(model) ? -1 : 0);
    return {
      notice: car.kind === "own" ? `🔒 That's ${owner}'s ${short}.` : `🔒 That one belongs to ${owner}.`,
    };
  }
  car.seats[seat] = who.id;
  car.emptyAt = null;
  car.usedAt = now;
  if (seat === 0) takeWheel(car, now);
  fleet.changed.add(car.id);
  return { seat };
}

function takeWheel(car: TownCar, now: number): void {
  car.budget = carModel(car.model)!.top * JITTER_S;
  car.reportedAt = now;
}

/** It stands: nobody is driving it. */
function stand(car: TownCar): void {
  car.speed = 0;
  car.steer = 0;
  car.flags = 0;
}

/** Out of whatever car they're in; returns it. */
export function alight(fleet: Fleet, userId: number, now: number): TownCar | null {
  const at = carOf(fleet, userId);
  if (!at) return null;
  const { car, seat } = at;
  car.seats[seat] = null;
  if (seat === 0) stand(car);
  if (riders(car).length === 0) car.emptyAt = now;
  fleet.changed.add(car.id);
  return car;
}

/** A passenger over into the empty driver's seat. */
export function shift(fleet: Fleet, who: Rider, now: number): { car: TownCar } | { notice: string } {
  const at = carOf(fleet, who.id);
  if (!at || at.seat === 0) return { notice: "🚗 You're not a passenger." };
  const { car } = at;
  if (car.seats[0] !== null) return { notice: `${iconOf(carModel(car.model)!)} Somebody is driving.` };
  if (!mayDrive(car, who.id, who.companyId)) return { notice: "🔒 That one isn't yours to drive." };
  car.seats[at.seat] = null;
  car.seats[0] = who.id;
  takeWheel(car, now);
  fleet.changed.add(car.id);
  return { car };
}

/** Your own car out at (x, y), you at its wheel; the one you had out goes, and `left` are who were in it. */
export function takeOut(
  fleet: Fleet,
  userId: number,
  model: string,
  paint: number,
  at: Pose,
  now: number,
): { car: TownCar; left: number[] } {
  const old = ownCar(fleet, userId);
  const left = old ? removeCar(fleet, old.id) : [];
  const car = add(fleet, { model, paint, kind: "own", owner: userId }, at, null, now);
  car.seats[0] = userId;
  car.emptyAt = null;
  takeWheel(car, now);
  return { car, left };
}

export const ownCar = (fleet: Fleet, userId: number): TownCar | undefined =>
  [...fleet.cars.values()].find((c) => c.kind === "own" && c.owner === userId);

const REPORTED = ["x", "y", "a", "speed", "steer", "flags"] as const;

/** How fast a car may go, tiles a second, how much faster than that its driver may seem to, and how wide it counts. */
export interface Pace {
  top: number;
  slack: number;
  width: number;
}

/**
 * Where the driver says the car is now. Taken as said when the model could have got there in the time gone by, it
 * isn't in a wall, and there is a way there for something so wide (so no car turns up on the square, and a bycykel
 * may); refused otherwise (false), and it stays where it was. `pace` is a race's; left out, it is the model's own.
 */
export function report(
  car: TownCar,
  raw: unknown,
  ground: DriveGround,
  now: number,
  { top, slack, width }: Pace = { ...carModel(car.model)!, slack: SLACK },
): boolean {
  const r = raw as Partial<CarReport> | null;
  if (typeof r !== "object" || r === null || !REPORTED.every((k) => Number.isFinite(r[k]))) return false;
  const { x, y, a, speed, steer, flags } = r as CarReport;
  const gone = Math.max(0, now - car.reportedAt) / 1000;
  const budget = Math.min(top * JITTER_S, car.budget + gone * top * slack);
  car.reportedAt = now;
  car.budget = budget;
  const far = Math.hypot(x - car.x, y - car.y);
  if (far > budget || insideSolid(ground.solids, x, y) || !couldBeAt(ground, x, y, width)) return false;
  car.budget = budget - far;
  if (far > STANDING) car.usedAt = now;
  car.x = x;
  car.y = y;
  car.a = Math.atan2(Math.sin(a), Math.cos(a));
  car.speed = Math.min(top * SLACK, Math.max(-top, speed));
  car.steer = Math.min(1, Math.max(-1, steer));
  car.flags = flags & 15;
  return true;
}

/** How fast it goes now: a driver who has gone quiet is standing. */
export const speedNow = (car: TownCar, now: number): number =>
  now - car.reportedAt > SILENT_MS ? 0 : Math.abs(car.speed);

/**
 * The car standing on tile (x, y), if one is, as the players' own games have it (`blocksCar`). One gets past whatever has
 * two wheels: left in a gap in the wall it would shut the way through.
 */
export function carOn(fleet: Fleet, x: number, y: number, now: number): TownCar | undefined {
  for (const car of fleet.cars.values())
    if (
      !onTwoWheels(carModel(car.model)!) &&
      speedNow(car, now) < STANDS &&
      reachOf(car, x + 0.5, y + 0.5) < TILE_SPILL
    )
      return car;
}

/**
 * The way off tile (x, y) for one of the town's own whom a car has stopped on: the step that leads furthest from its
 * middle. Undefined with no car there, or no way.
 */
export function stepOff(
  fleet: Fleet,
  [x, y]: readonly [number, number],
  now: number,
  isOpen: (x: number, y: number) => boolean,
): Facing | undefined {
  const car = carOn(fleet, x, y, now);
  if (!car) return;
  const far = (dir: Facing) => Math.hypot(x + DIRS[dir][0] + 0.5 - car.x, y + DIRS[dir][1] + 0.5 - car.y);
  return (Object.keys(DIRS) as Facing[])
    .filter((dir) => isOpen(x + DIRS[dir][0], y + DIRS[dir][1]))
    .sort((a, b) => far(b) - far(a))[0];
}

/** Where a company's car can stand: by its door, leaving the way in clear, else in a car park. */
function parkingFor(fleet: Fleet, model: string, at: Parking, except?: number): Pose | null {
  const others = obstacles(fleet, except);
  const m = carModel(model)!;
  const ground = { ...at.ground, others };
  if (at.door) {
    const [x, y] = [at.door[0] + 0.5, at.door[1] + 0.5];
    // The doorstep and the way up to it.
    const door = { x, y: y + 0.5, a: 0, length: 3, width: 3 };
    const spot = clearSpot({ ...ground, others: [...others, door] }, x, y, m, DOOR_REACH, at.allow);
    if (spot) return spot;
  }
  for (const { box } of CAR_PARKS) {
    const [x, y] = [(box[0] + box[2] + 1) / 2, (box[1] + box[3] + 1) / 2];
    const spot = clearSpot(ground, x, y, m, PARK_REACH, at.allow);
    if (spot) return spot;
  }
  return null;
}

/** Puts a car down somewhere else, standing. */
export function move(fleet: Fleet, car: TownCar, to: Pose): void {
  Object.assign(car, to);
  stand(car);
  fleet.changed.add(car.id);
}

/**
 * The company's cars are now `rows`: new ones are parked by it, ones it no longer has go. Returns who was in
 * those.
 */
export function setCompanyCars(
  fleet: Fleet,
  companyId: number,
  rows: readonly CompanyCar[],
  at: Parking,
  now: number,
): number[] {
  const left: number[] = [];
  const has = new Set(rows.map((r) => r.id));
  for (const [row, id] of fleet.rows) {
    if (has.has(row) || fleet.cars.get(id)?.owner !== companyId) continue;
    left.push(...removeCar(fleet, id));
    fleet.rows.delete(row);
  }
  for (const { id: row, item } of rows) {
    const model = item.slice(4);
    if (fleet.rows.has(row) || !carModel(model)) continue;
    const home = parkingFor(fleet, model, at);
    if (!home) continue;
    // A new paint from one car to the next, so two of a kind can be told apart.
    const car = add(fleet, { model, paint: row % 10, kind: "company", owner: companyId }, home, home, now);
    fleet.rows.set(row, car.id);
  }
  return left;
}

/** The company's house moved or grew: its empty cars are parked by it again. */
export function repark(fleet: Fleet, companyId: number, at: Parking): void {
  for (const car of fleet.cars.values()) {
    if (car.kind !== "company" || car.owner !== companyId) continue;
    const home = parkingFor(fleet, car.model, at, car.id);
    if (!home) continue;
    car.home = home;
    if (riders(car).length === 0) move(fleet, car, home);
  }
}

/**
 * Now and then: cars left long enough go home, your own to the garage, and a silent driver's car stands. Returns
 * the town's cars somebody has sat still in that long: there are few of them, and others want to drive.
 */
export function beat(fleet: Fleet, now: number): TownCar[] {
  const kept: TownCar[] = [];
  for (const car of fleet.cars.values()) {
    if (car.speed !== 0 && now - car.reportedAt > SILENT_MS) {
      stand(car);
      fleet.changed.add(car.id);
    }
    if (car.emptyAt === null) {
      if (car.kind === "town" && now - car.usedAt >= HOME_AFTER_MS) kept.push(car);
      continue;
    }
    if (now - car.emptyAt < HOME_AFTER_MS) continue;
    const { home } = car;
    if (!home) removeCar(fleet, car.id);
    else if (Math.hypot(car.x - home.x, car.y - home.y) > 0.5) move(fleet, car, home);
  }
  return kept;
}

/** What has changed since the last time, as it goes out (`writeCars`); null when nothing has. */
export function takeNews(fleet: Fleet): string | null {
  const { moved, changed, gone } = fleet;
  if (moved.size === 0 && changed.size === 0 && gone.length === 0) return null;
  const of = (ids: Iterable<number>) => [...ids].map((id) => fleet.cars.get(id)!);
  const wire = writeCars(of([...moved].filter((id) => !changed.has(id))), of(changed), gone);
  moved.clear();
  changed.clear();
  fleet.gone = [];
  return wire;
}

/** Every car, whole, for somebody arriving in town. */
export const allCars = (fleet: Fleet): string => writeCars([], [...fleet.cars.values()], []);
