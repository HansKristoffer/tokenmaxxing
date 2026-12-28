/**
 * The town's cars, and what goes on two wheels among them: what there is to buy, who may drive what, and what goes over
 * the line. How one handles is in `drive.ts`. Every model is a real one anybody would know, under a name nobody would
 * sue over. A bycykel and a motorcycle are cars here in all but `build`: driven, reported and got into the same way.
 *
 * Three kinds of car stand about in town. The town's own (`town`) are for anybody: bycykler, and the one Bybil that is
 * left. A company's (`company`), bought from its wallet, are for everybody who works there. Your own (`own`) is yours:
 * others ride along, nobody else drives it. A car has one driver and room for passengers, as many as its model seats.
 *
 * Coordinates are tiles going on inside them, like the shooter's: tile (3, 4) runs from 3 to 4 along x and from 4 to
 * 5 along y (south). `a` is where the car points, in radians: 0 is east, a quarter turn is south.
 */
import { GARAGE_SITE } from "./old-town.ts";
import type { Item } from "./shop.ts";

export type CarBuild =
  | "hatch"
  | "sedan"
  | "estate"
  | "offroad"
  | "coupe"
  | "wedge"
  | "van"
  | "limo"
  | "bicycle"
  | "moped"
  | "motorcycle";

export interface CarModel {
  /** In bags and company garages as `car.<id>`: never change one. */
  id: string;
  name: string;
  /** Coins: yours, or for a company car the company wallet's. */
  price: number;
  /** Bought by a company, for its people. */
  company?: true;
  /** Only ever the town's: nobody sells one, and it is no item. */
  town?: true;
  /** People in it, the driver among them. */
  seats: number;
  blurb: string;
  /** The real car it is drawn after, for whoever draws it. Never shown. */
  after: string;
  build: CarBuild;
  /** Tiles, bumper to bumper, side to side and up. */
  length: number;
  width: number;
  height: number;
  /** Top speed on a road, tiles a second, and how fast it gathers it (tiles a second, every second). */
  top: number;
  pull: number;
  /** How well it holds the road, 0 to 1: low ones slide. */
  grip: number;
  /** What is left of its top speed off the road, 0 to 1. */
  rough: number;
  /** Kilometres an hour to a tile a second on its own speedometer, where that isn't `KMH`. */
  dial?: number;
}

// A catalog reads best one to a line. Append only: `index` in a bag's `Item` is the place here.
// prettier-ignore
export const CAR_MODELS: readonly CarModel[] = [
  { id: "corollama", name: "Tokenota Corollama", price: 300, seats: 5, build: "sedan", after: "Toyota Corolla sedan, 1990s", blurb: "Starts every morning. Has no opinions. Will outlive the company.", length: 2.15, width: 1.05, height: 0.92, top: 8.75, pull: 4.2, grip: 0.8, rough: 0.5 },
  { id: "finetuno", name: "Finetuno 500", price: 400, seats: 4, build: "hatch", after: "Fiat 500, 1960s", blurb: "Small model, surprisingly capable. Parks anywhere.", length: 1.6, width: 0.9, height: 0.92, top: 8.05, pull: 4.55, grip: 0.86, rough: 0.45 },
  { id: "vollmo", name: "Vollmo 240K", price: 600, seats: 5, build: "estate", after: "Volvo 240 estate", blurb: "Very long context. Fits the family, the dog and the whole repo.", length: 2.4, width: 1.08, height: 0.98, top: 9.1, pull: 4.34, grip: 0.8, rough: 0.6 },
  { id: "gpti", name: "Volkstoken GPTi", price: 900, seats: 5, build: "hatch", after: "Volkswagen Golf GTI Mk2", blurb: "A sensible hatchback, lightly fine-tuned by somebody's cousin.", length: 1.95, width: 1.04, height: 0.95, top: 10.5, pull: 6.3, grip: 0.9, rough: 0.5 },
  { id: "defuser", name: "Llama Rover Defuser", price: 1400, seats: 5, build: "offroad", after: "Land Rover Defender 110", blurb: "Goes anywhere, eventually. The only car that likes the lawn.", length: 2.2, width: 1.12, height: 1.28, top: 9.1, pull: 5.6, grip: 0.84, rough: 0.92 },
  { id: "tensla", name: "Tensla Model 3.5", price: 1900, seats: 5, build: "sedan", after: "Tesla Model 3", blurb: "Silent, quick, and drives itself in the demo.", length: 2.2, width: 1.08, height: 0.88, top: 11.9, pull: 9.8, grip: 0.86, rough: 0.42 },
  { id: "bllmw", name: "BLLMW M3", price: 2400, seats: 4, build: "coupe", after: "BMW M3 E30", blurb: "The indicator is a paid feature.", length: 2.08, width: 1.06, height: 0.86, top: 12.25, pull: 7.7, grip: 0.76, rough: 0.42 },
  { id: "mustang", name: "Fork Mustang", price: 3000, seats: 4, build: "coupe", after: "Ford Mustang fastback, 1967", blurb: "Forked in 1967, never merged upstream. Loud about it.", length: 2.3, width: 1.12, height: 0.84, top: 12.6, pull: 8.4, grip: 0.68, rough: 0.42 },
  { id: "prompsche", name: "Prompsche 911", price: 4500, seats: 2, build: "coupe", after: "Porsche 911 Carrera, 1980s", blurb: "The same prompt since 1964, refined a little every year.", length: 2.08, width: 1.06, height: 0.8, top: 14, pull: 9.8, grip: 0.92, rough: 0.36 },
  { id: "contextach", name: "Lambdaghini Contextach", price: 7000, seats: 2, build: "wedge", after: "Lamborghini Countach", blurb: "You can't see out of the back. You were never going to look.", length: 2.15, width: 1.2, height: 0.7, top: 15.05, pull: 10.5, grip: 0.84, rough: 0.28 },
  { id: "f40", name: "Inferrari F40", price: 9500, seats: 2, build: "wedge", after: "Ferrari F40", blurb: "Lowest latency in town. No radio, no carpet, no batch mode.", length: 2.2, width: 1.18, height: 0.72, top: 15.75, pull: 11.55, grip: 0.88, rough: 0.26 },
  { id: "veyrun", name: "Debugatti Veyrun", price: 15000, seats: 2, build: "wedge", after: "Bugatti Veyron", blurb: "Sixteen cylinders and a breakpoint on every one.", length: 2.25, width: 1.22, height: 0.76, top: 16.8, pull: 12.6, grip: 0.94, rough: 0.3 },
  { id: "priors", name: "Tokenota Priors", price: 800, company: true, seats: 5, build: "hatch", after: "Toyota Prius", blurb: "The pool car. It has seen where you all live, and updated accordingly.", length: 2.15, width: 1.05, height: 0.96, top: 9.45, pull: 4.9, grip: 0.82, rough: 0.45 },
  { id: "transit", name: "Fork Transit", price: 1200, company: true, seats: 3, build: "van", after: "Ford Transit", blurb: "Moves things from staging to production.", length: 2.6, width: 1.2, height: 1.45, top: 9.1, pull: 4.9, grip: 0.76, rough: 0.5 },
  { id: "transformer", name: "Volkstoken Transformer", price: 2000, company: true, seats: 8, build: "van", after: "Volkswagen Transporter T1 bus", blurb: "Eight heads, all paying attention. Mostly to the driver.", length: 2.45, width: 1.14, height: 1.32, top: 8.75, pull: 4.55, grip: 0.74, rough: 0.55 },
  { id: "mergecedes", name: "Mergecedes-Benchmark", price: 5000, company: true, seats: 6, build: "limo", after: "Mercedes-Benz S-Class, stretched", blurb: "Scores very well in the car park.", length: 3.1, width: 1.14, height: 0.92, top: 11.9, pull: 6.3, grip: 0.82, rough: 0.4 },
  { id: "bycykel", name: "Token Republic", price: 0, town: true, seats: 2, build: "bicycle", after: "a Donkey Republic city bike, luggage rack and all", blurb: "Free for anybody. Goes where the cars can't, with a friend on the back.", length: 1.2, width: 0.4, height: 0.72, top: 8, pull: 4.4, grip: 0.8, rough: 0.85, dial: 3.2 },
  { id: "maxxi", name: "Batch Maxxi", price: 150, seats: 2, build: "moped", after: "Puch Maxi, 1970s", blurb: "Half the price, and there within 24 hours. Somebody's cousin has tuned it.", length: 1.24, width: 0.42, height: 0.72, top: 8.5, pull: 5.4, grip: 0.76, rough: 0.6 },
  { id: "commando", name: "Neuron Commando", price: 1200, seats: 2, build: "motorcycle", after: "Norton Commando built as a café racer, about 1970", blurb: "Two neurons, both firing. Leaks a little in production.", length: 1.4, width: 0.46, height: 0.74, top: 12.4, pull: 11.2, grip: 0.74, rough: 0.5 },
  { id: "r1", name: "YAMLha R1", price: 6500, seats: 2, build: "motorcycle", after: "Yamaha YZF-R1, about 2000", blurb: "Thinks out loud for a second, and is gone. Mind the indentation.", length: 1.42, width: 0.46, height: 0.78, top: 15.6, pull: 15.5, grip: 0.7, rough: 0.3 },
];

const TWO_WHEELS: readonly CarBuild[] = ["bicycle", "moped", "motorcycle"];
/** Narrow enough for the gaps that keep the cars out, and ridden in the open: whoever is on it is seen. */
export const onTwoWheels = (m: Pick<CarModel, "build">): boolean => TWO_WHEELS.includes(m.build);
/** What stands for it in a line of text. */
export const iconOf = (m: Pick<CarModel, "build">): string =>
  ({ bicycle: "🚲", moped: "🛵", motorcycle: "🏍️" })[m.build as string] ?? "🚗";

export const carItem = (model: string): string => `car.${model}`;
export const carModel = (id: unknown): CarModel | undefined => CAR_MODELS.find((m) => m.id === id);
/** The model of a `car.<id>` item. */
export const modelOfItem = (item: unknown): CarModel | undefined =>
  typeof item === "string" && item.startsWith("car.") ? carModel(item.slice(4)) : undefined;

/** Bought once and for good, like a gun: nobody trades a car. */
export const CAR_ITEMS: readonly Item[] = CAR_MODELS.flatMap((m, index): Item[] =>
  m.town
    ? []
    : [
        {
          id: carItem(m.id),
          slot: "car",
          index,
          name: m.name,
          price: m.price,
          tradeable: false,
          blurb: m.blurb,
          ...(m.company && { company: true as const }),
        },
      ],
);

/** The paints the garage has, free to change each time you take the car out: `Car.paint` is a place here. Append only. */
export const PAINTS = [
  { name: "Merge red", colour: "#d8392f" },
  { name: "Prompt blue", colour: "#2f63c4" },
  { name: "Cache mint", colour: "#2bb39b" },
  { name: "Warning yellow", colour: "#f2b233" },
  { name: "Dark mode", colour: "#23262f" },
  { name: "Light mode", colour: "#f2efe6" },
  { name: "Rubber-duck orange", colour: "#ea7a2c" },
  { name: "Build green", colour: "#3f8a4d" },
  { name: "Null grey", colour: "#8b929c" },
  { name: "Hotfix pink", colour: "#e46a9c" },
] as const;

// MARK: In town

export type CarKind = "town" | "own" | "company";

/** A car as everybody in town knows it. */
export interface Car {
  id: number;
  model: string;
  paint: number;
  kind: CarKind;
  /** `own`: whose (a user id). `company`: which (a company id). `town`: 0. */
  owner: number;
  x: number;
  y: number;
  a: number;
  /** Along where it points, tiles a second; negative in reverse. */
  speed: number;
  /** The front wheels, -1 hard left to 1 hard right. */
  steer: number;
  /** `CAR_FLAG` bits. */
  flags: number;
  /** User ids, the driver first; a seat somebody left is null, and so is the driver's. */
  seats: (number | null)[];
}

export const CAR_FLAG = { brake: 1, slide: 2, horn: 4, lights: 8 } as const;

/** Where a driver says the car is now. */
export type CarReport = Pick<Car, "x" | "y" | "a" | "speed" | "steer" | "flags">;

/** What the world answers to somebody getting in, or asking for a car: the car, or why not. */
export type CarAnswer = { car: Car; seat: number } | { notice: string };

/** How often a driver reports, ms. */
export const REPORT_MS = 100;
/** How near its body one stands to get in, tiles. */
export const REACH = 2.2;
/** Nobody gets out of a car that goes faster than this, tiles a second. */
export const STEP_OUT_SPEED = 3;
/** Nobody in it this long, a car goes home: the town's and a company's to its bay, your own to the garage. */
export const HOME_AFTER_MS = 5 * 60_000;
/** How many cars a company may own. */
export const COMPANY_CARS = 6;
/** Bybil: the town's own car. There were ten of them once. */
export const TOWN_CAR = { model: "corollama", paint: 5 } as const;
/** And what came instead. */
export const TOWN_BIKE = { model: "bycykel", paint: 5 } as const;

/** Where one of the town's own stands, which way it points there, and what it is. */
export interface TownBay {
  x: number;
  y: number;
  a: number;
  what: typeof TOWN_CAR | typeof TOWN_BIKE;
}
/** From one bycykel to the next in a rack, tiles. */
const RACK_GAP = 0.8;
/** Bycykler side by side from (x, y) on, `a` the way they all point. */
const rack = (x: number, y: number, a: number, count: number): TownBay[] =>
  Array.from({ length: count }, (_, i) => ({
    x: x + Math.abs(Math.sin(a)) * i * RACK_GAP,
    y: y + Math.abs(Math.cos(a)) * i * RACK_GAP,
    a,
    what: TOWN_BIKE,
  }));
/**
 * Where the town's own stand. The last Bybil is on the garage forecourt, whose middle is left for cars taken out of
 * the garage. The bycykler are on the square, on its bottom row, where no season puts anything; in the car park by the
 * West Gate; in the East Gate's lay-by; at the harbour; and on both of Fælledvej's pavements.
 */
export const BAYS: readonly TownBay[] = [
  { x: -8.2, y: 32.6, a: Math.PI / 2, what: TOWN_CAR },
  ...rack(2.5, 14.65, -Math.PI / 2, 3),
  ...rack(-18.6, 12.2, Math.PI / 2, 2),
  ...rack(42.7, 5.6, Math.PI, 2),
  ...rack(37.2, 40.6, Math.PI / 2, 2),
  ...rack(56, 2.6, -Math.PI / 2, 1),
  ...rack(66, 7.4, Math.PI / 2, 1),
];
/** Slower than this, tiles a second, a car is no threat to whoever is in its way: they are in it, and go round. */
export const STANDS = 1;
/** A tile counts as a standing car's when its middle is this near the body. */
export const TILE_SPILL = 0.25;
/** How far from you a car you take out may be put, tiles. */
export const TAKE_REACH = 12;
/** As near the garage's door as buys a car or takes one out on the forecourt, tiles. */
const GARAGE_REACH = 4;
/** The garage's door: the tile in the middle of its front. */
export const GARAGE_AT: readonly [number, number] = [
  GARAGE_SITE.x + Math.floor(GARAGE_SITE.w / 2),
  GARAGE_SITE.y + GARAGE_SITE.h - 1,
];
/** The middle of the forecourt, where a car taken at the garage comes out. */
export const FORECOURT: readonly [number, number] = [GARAGE_AT[0] + 0.5, GARAGE_AT[1] + 2.5];
/** Whether somebody on tile (x, y) stands at the garage: the only place cars are sold. */
export const byGarage = (x: number, y: number): boolean =>
  Math.max(Math.abs(x - GARAGE_AT[0]), Math.abs(y - GARAGE_AT[1])) <= GARAGE_REACH;
/** Tiles a second as the speedometer has it: a little generous, or a sports car would read as a moped. */
export const KMH = 12.9;

/** May they drive it? Anybody may ride along with a driver. */
export const mayDrive = (
  car: Pick<Car, "kind" | "owner">,
  userId: number,
  companyId: number | null,
): boolean => car.kind === "town" || (car.kind === "own" ? car.owner === userId : car.owner === companyId);

const KIND_CODE: Record<CarKind, string> = { town: "t", own: "o", company: "c" };
const KIND_OF: Record<string, CarKind> = { t: "town", o: "own", c: "company" };

/**
 * Cars that changed, as text, the way `moves` goes out: written once a tick for everybody. `id,x,y,a,speed,steer,flags`
 * in hundredths (the angle in thousandths), and once something but where it is changed, `,model,paint,kind+owner,seats`
 * after it, the seats with `+` between them and `-` for nobody. A car that is gone is `!id`.
 */
export function writeCars(moved: readonly Car[], whole: readonly Car[], gone: readonly number[]): string {
  const at = (c: Car) =>
    [c.id, c.x * 100, c.y * 100, c.a * 1000, c.speed * 100, c.steer * 100, c.flags].map(Math.round).join();
  return [
    ...moved.map(at),
    ...whole.map((c) =>
      [at(c), c.model, c.paint, KIND_CODE[c.kind] + c.owner, c.seats.map((s) => s ?? "-").join("+")].join(),
    ),
    ...gone.map((id) => `!${id}`),
  ].join(";");
}

/** One car's news: where it is, and with `model` everything there is to know of it. */
export type CarNews = CarReport & { id: number } & Partial<
    Pick<Car, "model" | "paint" | "kind" | "owner" | "seats">
  >;

export function readCars(wire: string): { cars: CarNews[]; gone: number[] } {
  const cars: CarNews[] = [];
  const gone: number[] = [];
  for (const part of wire ? wire.split(";") : []) {
    if (part.startsWith("!")) {
      gone.push(Number(part.slice(1)));
      continue;
    }
    const [id, x, y, a, speed, steer, flags, model, paint, whose, seats] = part.split(",") as string[];
    cars.push({
      id: Number(id),
      x: Number(x) / 100,
      y: Number(y) / 100,
      a: Number(a) / 1000,
      speed: Number(speed) / 100,
      steer: Number(steer) / 100,
      flags: Number(flags),
      ...(model !== undefined && {
        model,
        paint: Number(paint),
        kind: KIND_OF[whose![0]!]!,
        owner: Number(whose!.slice(1)),
        seats: seats!.split("+").map((s) => (s === "-" ? null : Number(s))),
      }),
    });
  }
  return { cars, gone };
}
