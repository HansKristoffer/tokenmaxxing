import { dayKey } from "@tokenmaxxing/core/range.ts";

/** "🪙 1,234". */
export const coins = (n: number): string => `🪙 ${n.toLocaleString()}`;

/** "3d 4h", "5h 12m", "40m", "12s". */
export function durationText(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  if (m >= 24 * 60) return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  if (m === 0 && ms > 0) return `${Math.ceil(ms / 1000)}s`;
  return `${m}m`;
}

/**
 * A world day (`2026-10-20`) in words, in British English unless `locale` says otherwise. Noon UTC read
 * in UTC, so no time zone moves it to the day before or after.
 */
export const dayText = (
  day: string,
  opts: Intl.DateTimeFormatOptions,
  locale: Intl.LocalesArgument = "en-GB",
): string => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC", ...opts });

/** The world day of a moment (ms) in words: the town's date, whatever the browser's clock says. */
export const dateText = (at: number, opts: Intl.DateTimeFormatOptions): string => dayText(dayKey(at), opts);

/** The range pills, "Today" to `all` (the cards say "All", the leaderboard "All time"). */
export const ranges = (all: string) =>
  [
    ["today", "Today"],
    ["7d", "7 days"],
    ["30d", "30 days"],
    ["all", all],
  ] as const;

/**
 * Chat lines with the same thing said again straight away by the same person folded into one, with how many
 * times (a 🔥 pressed seven times is one line, ×7).
 */
export function chatRuns<T extends { userId: number; name: string; text: string }>(
  lines: readonly T[],
): { line: T; n: number }[] {
  const out: { line: T; n: number }[] = [];
  for (const line of lines) {
    const last = out[out.length - 1];
    const sameSpeakerAndText =
      last !== undefined &&
      last.line.userId === line.userId &&
      last.line.name === line.name &&
      last.line.text === line.text;

    if (sameSpeakerAndText) {
      last.n++;
    } else {
      out.push({ line, n: 1 });
    }
  }
  return out;
}
