import { useSyncExternalStore } from "react";
import { storage } from "../storage.ts";

/** A choice between two that is kept between visits (`yes` or `no` under `key`), which components can follow. */
export function keptChoice(key: string, yes: string, no: string, first = false) {
  const kept = storage.getItem(key);
  let is = kept === null ? first : kept === yes;
  const listeners = new Set<() => void>();
  const follow = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const get = (): boolean => is;
  return {
    get,
    set(on: boolean): void {
      is = on;
      storage.setItem(key, on ? yes : no);
      for (const l of listeners) l();
    },
    follow,
    use: (): boolean => useSyncExternalStore(follow, get),
  };
}
