import { useHud } from "../store.ts";
import { keptChoice } from "./kept.ts";
import { useNarrow } from "./ui.tsx";

/**
 * How much of the HUD is up at once. Calm: the boxes are a line each until one points at them or pins them (`pins`), the
 * chat is its last lines for a while, and the town has the rest of the screen. Otherwise all of it, all the time. The
 * looks are in `calm.css`.
 */
export const hudCalm = keptChoice("tokenmaxxing.hud", "calm", "all", true);

const mark = (): void => {
  if (typeof document !== "undefined") document.documentElement.dataset.hud = hudCalm.get() ? "calm" : "all";
};
hudCalm.follow(mark);
mark();

const pin = (what: string) => keptChoice(`tokenmaxxing.hud.${what}`, "pinned", "folds");
/** What a calm HUD keeps open once it is pinned: a box in the corner, or the strip over them. */
export const pins = {
  strip: pin("strip"),
  today: pin("today"),
  fps: pin("fps"),
  games: pin("games"),
  rooms: pin("rooms"),
  raid: pin("raid"),
  races: pin("races"),
};

/** Whether the strip and the boxes fold: on a calm HUD, but not on a small screen, which has the tray. */
export function useFolds(): boolean {
  const isCalm = hudCalm.use();
  const isNarrow = useNarrow();
  return isCalm && !isNarrow;
}

/** Whether the round map of the cars takes the place of the square one: walking the town behind oneself, calmly. */
export function useRoundMap(): boolean {
  const isCalm = hudCalm.use();
  const isBehind = useHud((s) => s.followView && s.room === "town");
  return isCalm && isBehind;
}
