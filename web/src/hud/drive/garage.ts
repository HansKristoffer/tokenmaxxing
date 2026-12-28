/**
 * What the garage says about a car, and what there is to do about it: the sums on its window sticker, how far off a
 * price is, where a car you take out comes to, and the company's bays. Pure, so each case is tested; `Garage.tsx`
 * shows it.
 */
import {
  CAR_MODELS,
  type Car,
  type CarModel,
  COMPANY_CARS,
  KMH,
  modelOfItem,
  onTwoWheels,
  TOWN_CAR,
} from "@tokenmaxxing/core/cars.ts";
import { type CarBody, kmhOf, stepCar } from "@tokenmaxxing/core/drive.ts";
import { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import { whereabouts } from "./places.ts";

const byPrice = (a: CarModel, b: CarModel): number => a.price - b.price;
/** What one buys: the cars, the cheapest first, and after them what has two wheels, likewise. And what a company does. */
export const RANGE: readonly CarModel[] = CAR_MODELS.filter((m) => !m.company && !m.town).toSorted(
  (a, b) => Number(onTwoWheels(a)) - Number(onTwoWheels(b)) || byPrice(a, b),
);
export const FLEET: readonly CarModel[] = CAR_MODELS.filter((m) => m.company);

/** "Fork Mustang" on two lines: the badge, and what everybody calls it. */
export function namesOf(m: CarModel): [badge: string, name: string] {
  // Two words of badge, or a name joined to it.
  const cut = m.name.startsWith("Llama Rover ") ? "Llama Rover".length : m.name.search(/[ -]/);
  return [m.name.slice(0, cut), m.name.slice(cut + 1)];
}

// MARK: The window sticker

const NOWHERE = new Solids([], { x0: -1e6, z0: -1e6, x1: 1e6, z1: 1e6 });
const FLAT = { solids: NOWHERE, isRoad: () => true, others: [] };
const hundreds = new Map<string, number>();

/** Seconds from standing to a hundred, foot down on an empty road: timed, not worked out. */
export function secondsToHundred(m: CarModel): number {
  let t = hundreds.get(m.id);
  if (t !== undefined) return t;
  const body: CarBody = { x: 0, y: 0, a: 0, vx: 0, vy: 0, steer: 0 };
  const dt = 1 / 120;
  for (t = 0; t < 30 && body.vx * (m.dial ?? KMH) < 100; t += dt)
    stepCar(body, { gas: 1, steer: 0, handbrake: false }, dt, m, FLAT);
  hundreds.set(m.id, t);
  return t;
}

const gripSays = (grip: number): string => {
  if (grip < 0.72) return "slides if asked";
  if (grip < 0.8) return "loose at the back";
  return grip < 0.88 ? "holds" : "glued down";
};

export interface Spec {
  name: string;
  says: string;
  /** 0 to 1 of the best there is; every bar starts at nothing. */
  share: number;
  /** Where the other car's bar ends. */
  versus: number | null;
}

const most = (of: (m: CarModel) => number): number => Math.max(...CAR_MODELS.map(of));
const TOP = most((m) => m.top);
const PULL = most((m) => m.pull);
const SPECS: readonly { name: string; share(m: CarModel): number; says(m: CarModel): string }[] = [
  { name: "Speed", share: (m) => m.top / TOP, says: (m) => `${kmhOf(m.top, m.dial)} km/h` },
  { name: "Pull", share: (m) => m.pull / PULL, says: (m) => `0–100 in ${secondsToHundred(m).toFixed(1)} s` },
  { name: "Grip", share: (m) => m.grip, says: (m) => gripSays(m.grip) },
  {
    name: "Off the road",
    share: (m) => (m.top * m.rough) / TOP,
    says: (m) => `${kmhOf(m.top * m.rough, m.dial)} km/h`,
  },
];

/** The four bars, against `versus` where that is another car. */
export const specsOf = (m: CarModel, versus: CarModel | null): Spec[] =>
  SPECS.map((s) => ({
    name: s.name,
    says: s.says(m),
    share: s.share(m),
    versus: versus && versus.id !== m.id ? s.share(versus) : null,
  }));

export function seatsSay(m: CarModel): string {
  if (onTwoWheels(m)) return "one behind you";
  return m.seats === 2 ? "you and one more" : `you and ${m.seats - 1} more`;
}

/** What of the range is in a bag, in its order. */
export function ownedCars(owned: readonly string[]): CarModel[] {
  const mine = new Set(owned.map((item) => modelOfItem(item)?.id));
  return RANGE.filter((m) => mine.has(m.id));
}

/** The one somebody is proudest of. */
export const dearestOf = (mine: readonly CarModel[]): CarModel | undefined => mine.toSorted(byPrice).at(-1);

/** What a car is held up against: the one you have out, else the dearest you own, else the one car the town lends. */
export function versusOf(
  mine: readonly CarModel[],
  out: string | null,
): { model: CarModel; isMine: boolean } {
  const model = mine.find((m) => m.id === out) ?? dearestOf(mine);
  return model
    ? { model, isMine: true }
    : { model: CAR_MODELS.find((m) => m.id === TOWN_CAR.model)!, isMine: false };
}

/** How many coins short, and how much of the price is there, 0 to 1. */
export const shortOf = (price: number, have: number): { coins: number; share: number } => ({
  coins: Math.max(0, price - have),
  share: Math.min(1, Math.max(0, have) / price),
});

// MARK: What to do about it

export interface Standing {
  owned: boolean;
  balance: number;
  /** Out in town, on my feet; else what is in the way of it. */
  me: "afoot" | "driving" | "indoors";
  /** At the garage's door, where cars are sold. */
  atGarage: boolean;
  /** The road a car I took out would come to; null with none near. */
  road: string | null;
  /** The one of mine that is out, and who else sits in it. */
  out: { model: string; riders: readonly string[] } | null;
}

export type Deal =
  | { does: "buy" }
  | { does: "walk" }
  | { does: "save"; coins: number; share: number }
  | { does: "take"; road: string; home: string | null }
  | { does: "bring"; road: string; riders: readonly string[] }
  /** Not from here: what it would be is on the button all the same. */
  | { does: "wait"; why: "indoors" | "driving" | "noRoad"; to: "buy" | "take" };

/** The one button under the sticker. */
export function dealFor(m: CarModel, s: Standing): Deal {
  if (!s.owned) {
    const short = shortOf(m.price, s.balance);
    if (short.coins > 0) return { does: "save", ...short };
    if (s.atGarage && s.me === "afoot") return { does: "buy" };
    return s.me === "afoot" ? { does: "walk" } : { does: "wait", why: s.me, to: "buy" };
  }
  if (s.me !== "afoot") return { does: "wait", why: s.me, to: "take" };
  if (!s.road) return { does: "wait", why: "noRoad", to: "take" };
  if (s.out?.model === m.id) return { does: "bring", road: s.road, riders: s.out.riders };
  return { does: "take", road: s.road, home: s.out?.model ?? null };
}

// MARK: The company's bays

export interface Bay {
  model: CarModel;
  paint: number;
  /** Standing by the house with nobody in it. */
  isHome: boolean;
  /** Null while nobody can say: the cars are only heard of out in town. */
  where: string | null;
  riders: readonly number[];
  at: { x: number; y: number } | null;
}

/** As near the company's door as its cars are parked, tiles, and a little over. */
const BY_HOUSE = 10;

/**
 * The company's cars, a bay each and null for an empty one: `cars` are the ones standing or driving about, `items`
 * what it owns, for when those are not heard of. `door` is its house's.
 */
export function baysOf(
  items: readonly { item: string }[],
  cars: readonly Car[],
  door: readonly [number, number] | null,
): (Bay | null)[] {
  const bays: Bay[] = [];
  const about = [...cars].sort((a, b) => a.id - b.id);
  for (const { item } of items) {
    const model = modelOfItem(item);
    if (!model) continue;
    const i = about.findIndex((c) => c.model === model.id);
    const [car] = i < 0 ? [] : about.splice(i, 1);
    if (!car) {
      bays.push({ model, paint: 5, isHome: true, where: null, riders: [], at: null });
      continue;
    }
    const riders = car.seats.filter((s): s is number => s !== null);
    const near = door !== null && Math.hypot(car.x - door[0], car.y - door[1]) <= BY_HOUSE;
    bays.push({
      model,
      paint: car.paint,
      isHome: near && riders.length === 0,
      where: near ? "by the house" : whereabouts(car.x, car.y),
      riders,
      at: { x: car.x, y: car.y },
    });
  }
  return [...bays, ...Array.from({ length: Math.max(0, COMPANY_CARS - bays.length) }, () => null)];
}
