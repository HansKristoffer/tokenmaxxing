import { getErrorMessage } from "hanzio";

const isOff = (value: string | undefined) => value?.trim().toLowerCase() === "off";

/**
 * Whether a feed is switched off: by its own `name=off`, or by `FEEDS=off`, which turns every external
 * feed off at once (tests and QA: no live reads). Without a `name`, only `FEEDS` counts.
 */
export const feedOff = (name?: string): boolean =>
  isOff(process.env.FEEDS) || (name !== undefined && isOff(process.env[name]));

/** The feeds whose last read failed, by host and path (a query can hold a key): each says so once, not every read. */
const failing = new Set<string>();

function noteRead(url: string, problem: string | null): void {
  const { host, pathname } = new URL(url);
  const feed = host + pathname;
  if (problem === null) {
    if (failing.delete(feed)) console.log(`[feeds] ${feed} answers again`);
  } else if (!failing.has(feed)) {
    failing.add(feed);
    console.warn(`[feeds] ${feed}: ${problem}, keeping what we had`);
  }
}

/**
 * One read of an external JSON feed: what `parse` makes of it, or null when it can't be had (down, slower
 * than `timeoutMs`, an error page, a shape `parse` doesn't know, or `FEEDS=off`). Every caller keeps what
 * it had on null, so a bad read never blanks anything. A feed that stops working, or works again, is logged.
 */
export async function readJson<T>(
  url: string,
  parse: (body: unknown) => T | null,
  timeoutMs: number,
  headers?: Record<string, string>,
): Promise<T | null> {
  if (feedOff()) return null;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    const read = res.ok ? parse(await res.json()) : null;
    const problem = res.ok ? "a shape we don't know" : `HTTP ${res.status}`;
    noteRead(url, read === null ? problem : null);
    return read;
  } catch (err) {
    noteRead(url, getErrorMessage(err));
    return null;
  }
}
