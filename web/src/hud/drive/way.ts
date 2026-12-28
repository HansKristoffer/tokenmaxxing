/** The way somebody asked for on the big map, kept while they drive it: told anew when they turn off it, gone when they are there. */
import { onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import { useSyncExternalStore } from "react";
import { townGround } from "../../drive/ground.ts";
import { myCar } from "../../drive/live.ts";
import { type Point, Roads, restOf, type Way } from "../../drive/route.ts";
import { world } from "../../game/world.ts";
import type { Place } from "./places.ts";

/** As near as this one is there; further off the line than this, one took another road. Tiles. */
const THERE = 4;
const LOST = 7;

export interface Guide {
  to: Place;
  /** What is left of it. */
  rest: Way;
}

let guide: (Guide & { way: Way }) | null = null;
/** The roads, and the ways for two wheels, each worked out the first time somebody asks. */
let nets: { of: ReturnType<typeof townGround>; road?: Roads; slim?: Roads } | null = null;
const listeners = new Set<() => void>();
const change = (next: typeof guide): void => {
  guide = next;
  for (const l of listeners) l();
};

function roadsNow(isBike: boolean): Roads {
  const ground = townGround();
  if (nets?.of !== ground) nets = { of: ground };
  const net = isBike ? "slim" : "road";
  nets[net] ??= new Roads(world.map, { ...ground, others: [] }, isBike);
  return nets[net];
}

/** The way between two points of the town as it stands now, for what I'm in: by road, and on two wheels by the lanes too. */
export const wayBetween = (from: Point, to: Point): Way | null =>
  world.room === "town" ? roadsNow(isOnBike()).way(from, to) : null;

function isOnBike(): boolean {
  const car = myCar();
  return car !== null && onTwoWheels(car.model);
}

/** Shows the way to `to` from the car I'm in; false when no road goes there. */
export function showWay(to: Place): boolean {
  const car = myCar();
  const way = car && wayBetween([car.x, car.y], [to.x, to.y]);
  if (!way) return false;
  change({ to, way, rest: way });
  return true;
}

export const clearWay = (): void => {
  if (guide) change(null);
};
export const guideNow = (): Guide | null => guide;

/** Now and then, from the round map: how far along it the car is. */
export function followWay(): void {
  if (!guide) return;
  const car = myCar();
  if (!car) {
    clearWay();
    return;
  }
  const rest = restOf(guide.way, car.x, car.y);
  if (rest.length < THERE && rest.off < THERE) {
    clearWay();
    return;
  }
  // Off it they are told anew; with no road by the car the old line stays, and leads back.
  const way = rest.off > LOST ? wayBetween([car.x, car.y], [guide.to.x, guide.to.y]) : null;
  change(way ? { to: guide.to, way, rest: way } : { ...guide, rest });
}

export function useWay(): Guide | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => guide,
  );
}
