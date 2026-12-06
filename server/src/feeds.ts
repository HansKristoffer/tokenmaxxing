const isOff = (value: string | undefined) => value?.trim().toLowerCase() === "off";

/**
 * Whether a feed is switched off: by its own `name=off`, or by `FEEDS=off`, which turns every external
 * feed off at once (tests and QA: no live reads). Without a `name`, only `FEEDS` counts.
 */
export const feedOff = (name?: string): boolean =>
  isOff(process.env.FEEDS) || (name !== undefined && isOff(process.env[name]));

/**
 * One read of an external JSON feed: what `parse` makes of it, or null when it can't be had (down, slower
 * than `timeoutMs`, an error page, a shape `parse` doesn't know, or `FEEDS=off`). Every caller keeps what
 * it had on null, so a bad read never blanks anything.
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
    return res.ok ? parse(await res.json()) : null;
  } catch {
    return null;
  }
}
