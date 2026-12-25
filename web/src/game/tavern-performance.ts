import { BAND_NAME, BAND_START, tavernSet } from "@tokenmaxxing/core/tavern-band.ts";
import { THEMES, themeOf } from "@tokenmaxxing/core/themes.ts";
import { hud } from "../store.ts";
import { tavernNow } from "./tavern-clock.ts";

/** When they play, every day. */
const HOURS = `${BAND_START}:00–00:00`;

let cachedAt = -1;
let cachedSet: ReturnType<typeof tavernSet> = null;

/** The set playing now, worked out once a second rather than on every frame. */
export function currentBandSet(): ReturnType<typeof tavernSet> {
  const at = tavernNow();
  const second = Math.floor(at / 1000);
  if (second !== cachedAt) {
    cachedAt = second;
    cachedSet = tavernSet(at);
  }
  return cachedSet;
}
export const bandPlaying = (): boolean => currentBandSet() !== null && hud.get().jukebox === null;
export function bandCaption(): string {
  const set = currentBandSet();
  if (!set) return `Live folk music · daily ${HOURS}`;
  return hud.get().jukebox
    ? `${BAND_NAME} · jukebox break`
    : `${BAND_NAME} · ${THEMES.find((t) => t.id === set)!.name}`;
}
export function bandText(): string {
  const at = tavernNow();
  if (!tavernSet(at)) return `${BAND_NAME} play medieval chiptunes here every day, ${HOURS}.`;
  if (hud.get().jukebox) return `${BAND_NAME} are taking a break for the jukebox.`;
  return `${BAND_NAME} · ${themeOf("inn", null, at).name}. Lute, flute, and a little 8-bit magic.`;
}
