/**
 * What a car offers right now, in words: getting into one by you, or what one can do from the seat. Pure, so each case is
 * tested; `session.ts` does what it says.
 */
import { type Car, carModel, mayDrive, REACH, STEP_OUT_SPEED } from "@tokenmaxxing/core/cars.ts";
import type { Prompt } from "../game/follow.ts";
import { type Box, reachTo } from "./motion.ts";

export interface Who {
  id: number;
  companyId: number | null;
}

/** What names are asked of. */
export interface Names {
  person(id: number): string | undefined;
  company(id: number): string | undefined;
}

export interface Near extends Box {
  car: Car;
  speed: number;
}

export type Does = "enter" | "ride" | "none" | "leave" | "wheel";
export interface Offer {
  does: Does;
  car: number;
  prompt: Prompt;
}

const offer = (does: Does, car: number, text: string, key = "F"): Offer => ({
  does,
  car,
  prompt: { key, text },
});

/** The nearest car within reach of one standing on a tile's middle (x, y). */
export function nearestCar(cars: Iterable<Near>, x: number, y: number): Near | null {
  let best: Near | null = null;
  let bestAt = REACH;
  for (const c of cars) {
    const d = reachTo(c, x, y);
    if (d <= bestAt && Math.abs(c.speed) < STEP_OUT_SPEED) [best, bestAt] = [c, d];
  }
  return best;
}

/** What getting at `car` from outside would do. */
export function footOffer(car: Car, me: Who, names: Names): Offer {
  const model = carModel(car.model)!;
  const driver = car.seats[0] ?? null;
  const free = car.seats.includes(null, 1);
  const drives = mayDrive(car, me.id, me.companyId);
  if (drives && driver === null) return offer("enter", car.id, `Get in the ${model.name}`);
  if (driver !== null && free) return offer("ride", car.id, `Ride with ${names.person(driver) ?? "them"}`);
  // Yours, or your company's, with somebody at the wheel: only a full car keeps you out.
  if (drives && free) return offer("ride", car.id, `Get in the ${model.name}`);
  if (driver !== null || drives) return offer("none", car.id, `The ${model.name} is full`);
  const owner = car.kind === "own" ? names.person(car.owner) : names.company(car.owner);
  return offer("none", car.id, `🔒 ${owner ?? "Somebody"}'s ${model.name.split(" ")[0]}`);
}

/** Whether a passenger may move over: nobody at the wheel, and theirs to drive. */
export const mayTakeWheel = (car: Car, seat: number, me: Who): boolean =>
  seat > 0 && car.seats[0] === null && mayDrive(car, me.id, me.companyId);

/** What the line at the bottom offers from `seat` of `car`, going `speed`: the free wheel (E), else getting out (F). */
export function seatOffer(car: Car, seat: number, speed: number, me: Who): Offer | null {
  if (mayTakeWheel(car, seat, me)) return offer("wheel", car.id, "Take the wheel", "E");
  return Math.abs(speed) < STEP_OUT_SPEED ? offer("leave", car.id, "Get out") : null;
}
