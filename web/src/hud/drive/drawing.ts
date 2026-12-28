/**
 * Drawing a race course (`DrawCourse.tsx`), without React: the town as one draws on it, what of a stroke of the pointer is
 * kept, and the last thing drawn, on this device.
 */
import { checkDrawing, type Drawing, drawWays, MAX_POINTS, SNAP } from "@tokenmaxxing/core/race-draw.ts";
import type { Ways } from "@tokenmaxxing/core/race-ways.ts";
import type { Spot } from "@tokenmaxxing/core/races.ts";
import { townGround } from "../../drive/ground.ts";
import { storage } from "../../storage.ts";

const KEY = "tokenmaxxing.raceCourse";
export const NOTHING: Drawing = { points: [], laps: 1 };

export function savedDrawing(): Drawing {
  try {
    const kept = checkDrawing(JSON.parse(storage.getItem(KEY) ?? "null"));
    return "refused" in kept ? NOTHING : kept;
  } catch {
    // What is kept there does not parse: a clean sheet.
    return NOTHING;
  }
}
export const keepDrawing = (d: Drawing): void => storage.setItem(KEY, JSON.stringify(d));

let made: { of: ReturnType<typeof townGround>; ways: Ways } | null = null;
/** The town as it stands now, for drawing on. */
export function waysNow(): Ways {
  const of = townGround();
  if (made?.of !== of) made = { of, ways: drawWays({ ...of, others: [] }) };
  return made.ways;
}

/** A stroke is kept to within this many tiles; and one no longer than this was a click. */
const LOOSE = 2.2;
const CLICK = 2;
/** A new stroke that begins this near the last point goes on from it. */
const GOES_ON = 3;

/** Only the points of a stroke that it takes to have its shape (Douglas and Peucker's way). */
export function bones(stroke: readonly Spot[], loose = LOOSE): Spot[] {
  if (stroke.length < 3) return [...stroke];
  const [[ax, ay], [bx, by]] = [stroke[0]!, stroke.at(-1)!];
  const long = Math.hypot(bx - ax, by - ay);
  let [at, most] = [0, 0];
  for (let i = 1; i < stroke.length - 1; i++) {
    const [x, y] = stroke[i]!;
    // Back where it began there is no line to be off: it is how far it went.
    const off =
      long < 1e-6 ? Math.hypot(x - ax, y - ay) : Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / long;
    if (off > most) [at, most] = [i, off];
  }
  if (most <= loose) return [stroke[0]!, stroke.at(-1)!];
  return [...bones(stroke.slice(0, at + 1), loose).slice(0, -1), ...bones(stroke.slice(at), loose)];
}

const lengthOf = (stroke: readonly Spot[]): number =>
  stroke.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - stroke[i]![0], y - stroke[i]![1]), 0);

/** `points` with a stroke added to them, where cars go; the same ones when no car gets to any of it. */
export function withStroke(
  points: readonly number[],
  stroke: readonly Spot[],
  ways: Ways,
): readonly number[] {
  const wanted = lengthOf(stroke) <= CLICK ? stroke.slice(0, 1) : bones(stroke);
  const out = [...points];
  for (const at of wanted) {
    const spot = ways.near(at, SNAP);
    if (spot === null || out.length >= MAX_POINTS * 2) continue;
    const [x, y] = ways.at(spot).map((v) => Math.round(v * 2)) as [number, number];
    const isOn = out.length > 0 && Math.hypot(x - out.at(-2)!, y - out.at(-1)!) < GOES_ON * 2;
    if (!isOn || wanted.length === 1) out.push(x, y);
  }
  return out.length === points.length ? points : out;
}
