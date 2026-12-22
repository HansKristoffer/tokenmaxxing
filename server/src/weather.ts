import { type Festive, festiveWith, parseFestivePin } from "@tokenmaxxing/core/festive.ts";
import { pinnedDay } from "@tokenmaxxing/core/seasons.ts";
import {
  AARHUS,
  CALM,
  POLLEN_HIGH,
  pollenFrom,
  presetWeather,
  type Weather,
  weatherFrom,
} from "@tokenmaxxing/core/sky.ts";
import { readJson } from "./feeds.ts";

/** One fetch for the whole world: 4 requests an hour. Swap the source here (`fetchWeather`) if needed. */
export const WEATHER_EVERY_MS = 15 * 60_000;
/** Pollen is counted by the hour, so it's asked for once an hour: with the weather, 5 requests an hour. */
export const POLLEN_EVERY_MS = 60 * 60_000;
const TIMEOUT_MS = 5_000;

const WEATHER_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${AARHUS.lat}&longitude=${AARHUS.lon}` +
  "&current=weather_code,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,temperature_2m,visibility" +
  "&wind_speed_unit=ms";

const POLLEN_URL =
  `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${AARHUS.lat}&longitude=${AARHUS.lon}` +
  `&current=${Object.keys(POLLEN_HIGH).join(",")}`;

/** Open-Meteo's `current` block in a reply. */
const current = (body: unknown): unknown => (body as { current?: unknown }).current ?? null;

/**
 * Aarhus's weather right now from Open-Meteo, or null if it can't be had. Its `pollen` is 0 until
 * `fetchPollen` fills it in.
 */
export const fetchWeather = (): Promise<Weather | null> =>
  readJson(WEATHER_URL, (body) => weatherFrom(current(body)), TIMEOUT_MS);

/** Aarhus's pollen right now from Open-Meteo's air-quality API (`Weather.pollen`), or null if it can't be had. */
export const fetchPollen = (): Promise<number | null> =>
  readJson(POLLEN_URL, (body) => pollenFrom(current(body)), TIMEOUT_MS);

/** `SKY_WEATHER=rain` pins the weather (dev and screenshots); nothing is fetched then. */
export const pinnedWeather = (): Weather | null =>
  process.env.SKY_WEATHER ? presetWeather(process.env.SKY_WEATHER) : null;

export const initialWeather = (): Weather => pinnedWeather() ?? CALM;

/**
 * `SKY_SEASON=autumn` (or a date, `11-12`) pins the town's season for everyone (dev and screenshots), as the day of
 * the year it shows. Null normally: the season is the date's, worked out by each client.
 */
export const pinnedSeason = (): number | null =>
  process.env.SKY_SEASON ? pinnedDay(process.env.SKY_SEASON) : null;

/**
 * `THEME_PIN=christmas@12-22` (or `halloween`, `off`) pins the festive theme for everyone (dev and screenshots;
 * `parseFestivePin`). Visual only: the shops keep the real clock. Null normally, or if the text is not a pin.
 */
export const pinnedTheme = (): string | null => {
  const pin = process.env.THEME_PIN;
  return pin && parseFestivePin(pin, Date.now()) !== null ? pin : null;
};

/** The festive theme in town now: the pinned one, else the day's. */
export function festiveNow(now: number): Festive | null {
  const pin = pinnedTheme();
  return festiveWith(pin === null ? null : parseFestivePin(pin, now), now);
}
