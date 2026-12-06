import { forcedOutage, isDown, nextOutage, type Outage, STATUS_PAGES } from "@tokenmaxxing/core/picnic.ts";
import { typedEntries, typedFromEntries } from "hanzio";
import { feedOff, readJson } from "./feeds.ts";

/** One round for the whole world, not per player: two small requests every 5 minutes. */
export const OUTAGE_EVERY_MS = 5 * 60_000;
const TIMEOUT_MS = 5_000;

/** Reads every status page and works out the outage after `prev`; a page that can't be read keeps what we had. */
export async function checkOutage(prev: Outage | null, now: number): Promise<Outage | null> {
  const readings = await Promise.all(
    typedEntries(STATUS_PAGES).map(async ([p, url]) => [p, await readJson(url, isDown, TIMEOUT_MS)] as const),
  );
  return nextOutage(prev, typedFromEntries(readings), now);
}

/**
 * `PICNIC_OUTAGE=claude|openai|both` forces a picnic (dev, screenshots), `off` turns it off (a feed
 * gone wrong), and so does `FEEDS=off` unless it forces one. Undefined otherwise: the status pages decide.
 */
export function forced(now: number): Outage | null | undefined {
  const pin = forcedOutage(process.env.PICNIC_OUTAGE, now);
  return pin === undefined && feedOff() ? null : pin;
}
