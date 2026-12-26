/**
 * The town's cars: what there is to buy, who may drive what, and what goes over the line. How one handles is in
 * `drive.ts`. Every model is a real car anybody would know, under a name nobody would sue over.
 *
 * Three kinds of car stand about in town. The town's own (`town`) are for anybody. A company's (`company`), bought
 * from its wallet, are for everybody who works there. Your own (`own`) is yours: others ride along, nobody else
 * drives it. A car has one driver and room for passengers, as many as its model seats.
 *
 * Coordinates are tiles going on inside them, like the shooter's: tile (3, 4) runs from 3 to 4 along x and from 4 to
 * 5 along y (south). `a` is where the car points, in radians: 0 is east, a quarter turn is south.
 */
import { GARAGE_SITE } from "./old-town.ts";
import type { Item } from "./shop.ts";

export type CarBuild = "hatch" | "sedan" | "estate" | "offroad" | "coupe" | "wedge" | "van" | "limo";

export interface CarModel {
  /** In bags and company garages as `car.<id>`: never change one. */
  id: string;
  name: string;
  /** Coins: yours, or for a company car the company wallet's. */
  price: number;
  /** Bought by a company, for its people. */
  company?: true;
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
];

export const carItem = (model: string): string => `car.${model}`;
export const carModel = (id: unknown): CarModel | undefined => CAR_MODELS.find((m) => m.id === id);
/** The model of a `car.<id>` item. */
export const modelOfItem = (item: unknown): CarModel | undefined =>
  typeof item === "string" && item.startsWith("car.") ? carModel(item.slice(4)) : undefined;

/** Bought once and for good, like a gun: nobody trades a car. */
export const CAR_ITEMS: readonly Item[] = CAR_MODELS.map((m, index): Item => ({
  id: carItem(m.id),
  slot: "car",
  index,
  name: m.name,
  price: m.price,
  tradeable: false,
  blurb: m.blurb,
  ...(m.company && { company: true as const }),
}));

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
/** The town's own cars are these, one in each bay. */
export const TOWN_CAR = { model: "corollama", paint: 5 } as const;
/**
 * Where the town's own cars stand: in the car parks, on the garage forecourt, by the harbour and along Fælledvej, with
 * room to drive off and the middle of the forecourt left for cars taken out of the garage.
 */
export const BAYS: readonly { x: number; y: number; a: number }[] = [
  { x: -18.8, y: 12.2, a: Math.PI / 2 },
  { x: -17, y: 12.2, a: Math.PI / 2 },
  { x: -15.2, y: 12.2, a: Math.PI / 2 },
  { x: 42.3, y: 6, a: Math.PI / 2 },
  { x: 42.3, y: 11.5, a: -Math.PI / 2 },
  { x: -8.2, y: 32.6, a: Math.PI / 2 },
  { x: 37.2, y: 40.4, a: Math.PI / 2 },
  { x: 39.4, y: 40.4, a: Math.PI / 2 },
  // Lay-bys on the eastern loop: in at the side of Fælledvej, with room to get past.
  { x: 56, y: 3.6, a: 0 },
  { x: 66, y: 6.4, a: Math.PI },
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
