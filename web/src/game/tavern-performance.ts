import { BAND_NAME, BAND_START, tavernSet } from "@tokenmaxxing/core/tavern-band.ts";
import { THEMES, themeOf } from "@tokenmaxxing/core/themes.ts";
import { hud } from "../store.ts";
import { perMinute, townNow } from "./sky.ts";

/** When they play, every day. */
const HOURS = `${BAND_START}:00–00:00`;

/** The set playing now. */
export const currentBandSet = perMinute(tavernSet, townNow);
export const bandPlaying = (): boolean => currentBandSet() !== null && hud.get().jukebox === null;
export function bandCaption(): string {
  const set = currentBandSet();
  if (!set) return `Live folk music · daily ${HOURS}`;
  return hud.get().jukebox
    ? `${BAND_NAME} · jukebox break`
    : `${BAND_NAME} · ${THEMES.find((t) => t.id === set)!.name}`;
}
export function bandText(): string {
  const at = townNow();
  if (!tavernSet(at)) return `${BAND_NAME} play medieval chiptunes here every day, ${HOURS}.`;
  if (hud.get().jukebox) return `${BAND_NAME} are taking a break for the jukebox.`;
  return `${BAND_NAME} · ${themeOf("inn", null, at).name}. Lute, flute, and a little 8-bit magic.`;
}
