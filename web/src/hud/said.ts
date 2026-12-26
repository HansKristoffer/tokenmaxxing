import { useRef } from "react";
import { useTicker } from "./ui.tsx";

/**
 * The last few lines of `chat`, each for `ms` after it came in. What was there to begin with has been read, and so has
 * what was there when `place` changed.
 */
export function useJustSaid<T extends { id: number | string }>(
  chat: readonly T[],
  most: number,
  ms: number,
  place = "",
  on = true,
): T[] {
  const heard = useRef<{ place: string; at: Map<number | string, number> } | null>(null);
  useTicker(1000, on);
  if (heard.current?.place !== place) heard.current = { place, at: new Map(chat.map((l) => [l.id, 0])) };
  const { at } = heard.current;
  const now = Date.now();
  const last = chat.slice(-most);
  for (const l of last) if (!at.has(l.id)) at.set(l.id, now);
  return last.filter((l) => now - (at.get(l.id) ?? 0) < ms);
}
