import { clockMinutes } from "@tokenmaxxing/core/street.ts";
import { clockPin, skyNow } from "./sky.ts";

const openedAt = Date.now();
const pinned = clockPin === null ? null : skyNow() + (clockPin - clockMinutes(skyNow())) * 60_000;
/** The band uses the same Copenhagen clock for its stage, sign and music, including previews. */
export const tavernNow = (): number => (pinned === null ? skyNow() : pinned + Date.now() - openedAt);
