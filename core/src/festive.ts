/**
 * The town's festive themes (Halloween, Christmas): a tint, a mist, a HUD accent and a toast over a few days,
 * worked out from the world's clock (Copenhagen) and nothing else, like the calendar they stand on
 * (`holidays.ts`). A theme is a layer: it never changes what the sprites or the 3D town are baked from, bar one
 * coarse key (`festiveKey`). Props, music and shop stock hang off the same `Festive`.
 *
 * Not `themes.ts`: that is the music.
 */

import { AGUSTUSAN_MUSIC, AGUSTUSAN_NPC } from "./agustusan.ts";
import { BEFRIELSEN_MUSIC, HENNING } from "./befrielsen.ts";
import { CHRISTMAS_MUSIC, CHRISTMAS_NPC } from "./christmas.ts";
import { daysFrom, HOLIDAYS, type HolidayId, minutesFrom, near } from "./holidays.ts";
import { BALTALER, MIDSOMMER_MUSIC } from "./midsommer.ts";
import { NYTAR_MUSIC, NYTAR_NPC } from "./nytar.ts";
import { PAASKE_FARMER, PAASKE_MUSIC } from "./paaske.ts";
import { pad2, worldWall } from "./range.ts";
import { copenhagenToMs } from "./sky.ts";
import { GERDA, HALLOWEEN_MUSIC } from "./spooky.ts";
import type { Tune } from "./tunes.ts";
import type { Facing } from "./world.ts";

export type FestiveId =
  "halloween" | "christmas" | "sanktHans" | "nytar" | "paaske" | "befrielsen" | "agustusan";

/** A festive theme's two tracks, in the room themes' note format (`themes.ts`), each `THEME_STEPS` long. */
export type FestiveMusic = Record<"town" | "tavern", Omit<Tune, "id">>;

export interface FestiveDef {
  id: FestiveId;
  /** The anchor day, from `HOLIDAYS` (no second date table). */
  holiday: HolidayId;
  /** Whole days before the anchor the window opens. */
  before: number;
  /** Whole days after it the window stays. */
  after: number;
  /** From the minutes since the anchor's midnight to a 0..1 build-up. Clamped, never 0, never decreasing. */
  ramp: (minutesFromAnchor: number) => number;
  /** Its one named person in town (`FestiveNpc`), or null. */
  npc: FestiveNpc | null;
  /** Its own tracks, played in the town and the Tavern while it is on (`themeOf`). */
  music: FestiveMusic;
  /** Extra fog at full intensity, 0..0.4 (the sky's `fogOf` stays the weather's): Halloween's ground mist. */
  fog?: number;
}

/** Linear from `lo` at `from` to `hi` at `to` (minutes from the anchor's midnight), flat outside. */
function rampBetween(from: number, to: number, lo: number, hi: number): (minutes: number) => number {
  return (m) => lo + (hi - lo) * Math.min(1, Math.max(0, (m - from) / (to - from)));
}

const DAY_MIN = 1440;

export const FESTIVE: Record<FestiveId, FestiveDef> = {
  // 30 Oct (-1) and 31 Oct (0). Ramp: 0.5 at open, 1 from 31 Oct 16:00.
  halloween: {
    id: "halloween",
    holiday: "halloween",
    before: 1,
    after: 0,
    ramp: rampBetween(-DAY_MIN, 16 * 60, 0.5, 1),
    npc: GERDA,
    music: HALLOWEEN_MUSIC,
    fog: 0.35,
  },
  // 18 Dec (-6) to 25 Dec (+1). Ramp: 0.15 on the 18th rising to 1 at 24 Dec 18:00; 1 on the 25th.
  christmas: {
    id: "christmas",
    holiday: "christmas",
    before: 6,
    after: 1,
    ramp: rampBetween(-6 * DAY_MIN, 18 * 60, 0.15, 1),
    npc: CHRISTMAS_NPC,
    music: CHRISTMAS_MUSIC,
  },
  // 22 and 23 June. Ramp: 0.4 at open, 1 from the bonfire at 20:00 on the 23rd.
  sanktHans: {
    id: "sanktHans",
    holiday: "sanktHans",
    before: 1,
    after: 0,
    ramp: rampBetween(-DAY_MIN, 20 * 60, 0.4, 1),
    npc: BALTALER,
    music: MIDSOMMER_MUSIC,
  },
  // 30 Dec to 1 Jan. Ramp: 0.3 at open, 1 at midnight (the start of 1 Jan) and after.
  nytar: {
    id: "nytar",
    holiday: "newYear",
    before: 1,
    after: 1,
    ramp: rampBetween(-DAY_MIN, DAY_MIN, 0.3, 1),
    npc: NYTAR_NPC,
    music: NYTAR_MUSIC,
  },
  // Palm Sunday to Easter Monday. Ramp: 0.2 on Palm Sunday, 1 from noon on Easter Sunday.
  paaske: {
    id: "paaske",
    holiday: "paaske",
    before: 7,
    after: 1,
    ramp: rampBetween(-7 * DAY_MIN, 12 * 60, 0.2, 1),
    npc: PAASKE_FARMER,
    music: PAASKE_MUSIC,
  },
  // 4 and 5 May. Ramp: 0.5 at open, 1 from 21:00 on the 4th (candles in the windows).
  befrielsen: {
    id: "befrielsen",
    holiday: "befrielsen",
    before: 0,
    after: 1,
    ramp: rampBetween(0, 21 * 60, 0.5, 1),
    npc: HENNING,
    music: BEFRIELSEN_MUSIC,
  },
  // 10 to 17 August. Ramp: 0.2 on the 10th, 1 from 10:00 on the 17th.
  agustusan: {
    id: "agustusan",
    holiday: "agustusan",
    before: 7,
    after: 0,
    ramp: rampBetween(-7 * DAY_MIN, 10 * 60, 0.2, 1),
    npc: AGUSTUSAN_NPC,
    music: AGUSTUSAN_MUSIC,
  },
};

export interface Festive {
  id: FestiveId;
  /** 0..1 build-up (see `ramp`). Never 0 while active, so `intensity > 0` means active. */
  intensity: number;
  /** Days from the anchor (negative before it): for "N sleeps to Christmas" copy. */
  days: number;
}

const IDS = Object.keys(FESTIVE) as FestiveId[];

const festiveOf = (def: FestiveDef, ms: number): Festive => ({
  id: def.id,
  intensity: Math.min(1, Math.max(0.01, def.ramp(minutesFrom(def.holiday, ms)))),
  days: daysFrom(def.holiday, ms),
});

/** The active theme at `ms`, or null. Overlaps resolve by `FESTIVE` key order (none overlap today). */
export function festiveAt(ms: number): Festive | null {
  for (const id of IDS) {
    const def = FESTIVE[id];
    if (near(def.holiday, ms, def.before, def.after)) return festiveOf(def, ms);
  }
  return null;
}

/** A dev pin: a theme shown as of `ms`, no matter the real date; `"off"` shows none; null is no pin. */
export type FestivePin = { id: FestiveId; ms: number } | "off" | null;

/** The id a pin's name means, ignoring case (`sankthans`, `nytar`, `paaske`), or null. */
const idOf = (name: string): FestiveId | null => IDS.find((id) => id.toLowerCase() === name) ?? null;

/**
 * Reads pin text: `christmas` (its eve, at noon), `christmas@12-22` (noon), `halloween@10-31T21:00`, or `off`.
 * The year is `nowMs`'s. Anything else is null.
 */
export function parseFestivePin(text: string, nowMs: number): FestivePin {
  const t = text.trim().toLowerCase();
  if (t === "off") return "off";
  const [word = "", when, ...rest] = t.split("@");
  const name = idOf(word);
  if (rest.length > 0 || !name) return null;
  const year = worldWall(nowMs).y;
  if (when === undefined) {
    const [m, d] = HOLIDAYS[FESTIVE[name].holiday].date(year);
    const ms = copenhagenToMs(`${year}-${pad2(m)}-${pad2(d)}T12:00`);
    return ms === null ? null : { id: name, ms };
  }
  // MM-DD with an optional THH:MM. A date without a time means noon, as the pin's doc says.
  const m = /^(\d\d)-(\d\d)(?:[tT](\d\d):(\d\d))?$/.exec(when);
  if (!m) return null;

  const [mo, d, h = 12, mi = 0] = [m[1], m[2], m[3], m[4]].map((x) =>
    x === undefined ? undefined : Number(x),
  );
  if (mo === undefined || d === undefined) return null;

  // A real date that year (02-30 and, off a leap year, 02-29 are not), and a real time.
  const check = new Date(Date.UTC(year, mo - 1, d));
  const isRealDate = check.getUTCMonth() === mo - 1 && check.getUTCDate() === d;
  const isRealTime = h <= 23 && mi <= 59;
  if (!isRealDate || !isRealTime) return null;

  const ms = copenhagenToMs(`${year}-${pad2(mo)}-${pad2(d)}T${pad2(h)}:${pad2(mi)}`);
  return ms === null ? null : { id: name, ms };
}

/**
 * A pin (if any) over the clock. The one function every consumer calls, through the web and server wrappers.
 * A pinned theme is shown whether or not the date is in its window, as of the pin's `ms`.
 */
export function festiveWith(pin: FestivePin, ms: number): Festive | null {
  if (pin === "off") return null;
  if (pin) return festiveOf(FESTIVE[pin.id], pin.ms);
  return festiveAt(ms);
}

/** Coarse bucket for bake keys: `halloween.2` (intensity in quarters) or "". Changes at most 4 times a window. */
export const festiveKey = (f: Festive | null): string => (f ? `${f.id}.${Math.round(f.intensity * 4)}` : "");

/** Extra fog, 0..0.4, for the theme, scaled by its intensity. */
export const festiveFog = (f: Festive | null): number => (f ? (FESTIVE[f.id].fog ?? 0) * f.intensity : 0);

// MARK: Each theme's named NPC

/**
 * A festive theme's one named person in town (`FestiveDef.npc`), there only while the theme is. Its sprite goes in
 * `NPC_SPRITES` (`web/src/art/festive-npc.ts`) and its model builder in `NPC_MODELS`
 * (`web/src/render3d/town/festive-npc3d.ts`); the spawning, the label, the dialogue on E and the despawn at the
 * window's end are generic.
 */
export interface FestiveNpc {
  /** Stable key for its sprite (`web/src/art/festive-npc.ts`) and model (`web/src/render3d/town/festive-npc3d.ts`). */
  id: string;
  name: string;
  /** The tile it stands on, in the town, and the way it faces. */
  x: number;
  y: number;
  facing: Facing;
  /** What it says, one line per press of E (and the next in turn); about the day and what players can do. */
  lines: string[];
}

/** The NPC for the theme in play, or null. */
export const festiveNpcOf = (f: Festive | null): FestiveNpc | null => (f ? FESTIVE[f.id].npc : null);
