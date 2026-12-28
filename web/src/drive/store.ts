/**
 * What the screens in a car show (`hud/drive/`), kept apart from the town's: it changes many times a second. Written
 * once a frame by `session.ts`. Where the car is and which way it points, for a map, is `myCar()` in `live.ts` (tiles,
 * radians, `cars.ts`).
 */
import type { CarBuild } from "@tokenmaxxing/core/cars.ts";
import { useSyncExternalStore } from "react";

export interface DriveState {
  mode: "none" | "driver" | "passenger";
  /** The model's name. */
  car: string;
  /** And what kind of thing it is: one gets in a car, and on a bycykel. */
  build: CarBuild;
  /** As its own speedometer has it. */
  kmh: number;
  /** Null for what has none to show. */
  gear: "P" | "R" | "D" | null;
  /** The street, road or place the car is on. */
  street: string | null;
  /** Who sits where, the driver first ("You" for me); null for an empty seat. */
  seats: readonly (string | null)[];
  /** The car is one I may drive: the town's, mine or my company's. */
  mayDrive: boolean;
  /** I'm riding and the wheel is free. Whether it is mine to take is `mayDrive`. */
  driverLeft: boolean;
  sliding: boolean;
  /** Show the keys: for a while after getting in. */
  hint: boolean;
}

let state: DriveState = {
  mode: "none",
  car: "",
  build: "sedan",
  kmh: 0,
  gear: "P",
  street: null,
  seats: [],
  mayDrive: false,
  driverLeft: false,
  sliding: false,
  hint: false,
};
const listeners = new Set<() => void>();

export const drive = {
  get: () => state,
  /** Changes what differs; nobody hears of a set that changes nothing. */
  set(patch: Partial<DriveState>) {
    const keys = Object.keys(patch) as (keyof DriveState)[];
    const same = (k: keyof DriveState) =>
      k === "seats"
        ? state.seats.join("\n") === patch.seats!.join("\n") && state.seats.length === patch.seats!.length
        : Object.is(state[k], patch[k]);
    if (keys.every(same)) return;
    state = { ...state, ...patch };
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useDrive<T>(select: (s: DriveState) => T): T {
  return useSyncExternalStore(drive.subscribe, () => select(state));
}
