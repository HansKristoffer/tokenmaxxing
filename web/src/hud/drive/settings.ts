import { useSyncExternalStore } from "react";
import { storage } from "../../storage.ts";

const KEY = "tokenmaxxing.driveKeys";
let always = storage.getItem(KEY) === "always";
const listeners = new Set<() => void>();

/** Whether the keys stay on the screen in a car, rather than for a moment after getting in. */
export const keysAlways = {
  set(on: boolean): void {
    always = on;
    storage.setItem(KEY, on ? "always" : "moment");
    for (const l of listeners) l();
  },
  use: (): boolean =>
    useSyncExternalStore(
      (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      () => always,
    ),
};
