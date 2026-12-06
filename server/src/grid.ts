import {
  co2From,
  ENERGI_DATA,
  GRID_AREA,
  type Grid,
  greenHours,
  HOUR_MS,
  NO_GRID,
  pricesFrom,
} from "@tokenmaxxing/core/grid.ts";
import { feedOff, readJson } from "./feeds.ts";

/**
 * One read for the whole world: the CO₂ readings every 15 minutes (they come every 5), the prices
 * once an hour (they change once a day, in the afternoon). 5 requests an hour.
 */
export const GRID_EVERY_MS = 15 * 60_000;
const PRICES_EVERY_MS = HOUR_MS;
const TIMEOUT_MS = 10_000;

const area = encodeURIComponent(JSON.stringify({ PriceArea: [GRID_AREA] }));
// The last 26 hours: a whole day of green hours, and the hour before its first.
const CO2_URL = `${ENERGI_DATA}/CO2Emis?start=now-PT26H&filter=${area}&columns=Minutes5UTC,CO2Emission&limit=0`;
// `StartOfDay` is Danish midnight: today's quarters and tomorrow's, once they're out.
const PRICES_URL = `${ENERGI_DATA}/DayAheadPrices?start=StartOfDay&end=StartOfDay%2BP2D&filter=${area}&columns=TimeUTC,DayAheadPriceDKK&limit=0`;

/** What `world` keeps between reads: the grid, and when the prices were last read. */
export interface GridState {
  grid: Grid;
  pricesAt: number;
}

export const initialGrid = (): GridState => ({ grid: NO_GRID, pricesAt: 0 });

/**
 * The grid after a read at `now`. A read that fails keeps what it had: the prices are good all day,
 * and the green hours already worked out stay (the newest 26 hours of them). Nothing is ever made up.
 * `GRID_FEED=off` is the kill switch: no grid at all, so no banner, no bonus and lamps at full.
 */
export async function checkGrid(prev: GridState, now: number): Promise<GridState> {
  if (feedOff("GRID_FEED")) return initialGrid();
  const wantPrices = now - prev.pricesAt >= PRICES_EVERY_MS;
  const [readings, prices] = await Promise.all([
    readJson(CO2_URL, co2From, TIMEOUT_MS),
    wantPrices ? readJson(PRICES_URL, pricesFrom, TIMEOUT_MS) : Promise.resolve(null),
  ]);
  const since = now - 26 * HOUR_MS;
  const newGreen = readings ? greenHours(readings) : [];
  const green = [...new Set([...prev.grid.green, ...newGreen])]
    .filter((h) => h >= since && h <= now)
    .sort((a, b) => a - b);

  return {
    grid: {
      // A day's prices are out by the afternoon before, so yesterday's are the only ones to drop.
      prices: (prices?.length ? prices : prev.grid.prices).filter((q) => q.at >= since),
      green,
      co2: readings?.at(-1) ?? prev.grid.co2,
    },
    pricesAt: prices?.length ? now : prev.pricesAt,
  };
}
