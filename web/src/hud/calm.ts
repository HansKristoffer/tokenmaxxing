import { useHud } from "../store.ts";
import { keptChoice } from "./kept.ts";

/**
 * How much of the HUD is up at once. Calm: the boxes are a line each until one points at them, the chat is its last lines
 * for a while, and the town has the rest of the screen. Otherwise all of it, all the time. The looks are in `calm.css`.
 */
export const hudCalm = keptChoice("tokenmaxxing.hud", "calm", "all", true);

const mark = (): void => {
  if (typeof document !== "undefined") document.documentElement.dataset.hud = hudCalm.get() ? "calm" : "all";
};
hudCalm.follow(mark);
mark();

/** Whether the round map of the cars takes the place of the square one: walking the town behind oneself, calmly. */
export function useRoundMap(): boolean {
  const isCalm = hudCalm.use();
  const isBehind = useHud((s) => s.followView && s.room === "town");
  return isCalm && isBehind;
}
