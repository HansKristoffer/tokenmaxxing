/**
 * Sprint Race in town: while a race is on, its racers leave the table and run laps of the square,
 * each as far round as they've typed (`LAP_CHARS` correct characters a lap). Only drawn: on the
 * server they stand at the table the whole time, so nobody else's movement changes.
 */
import { LAP_CHARS } from "@tokenmaxxing/core/games/sprint.ts";
import { PLAZA } from "@tokenmaxxing/core/maps.ts";
import { type Facing, TILE, type WorldGame } from "@tokenmaxxing/core/world.ts";
import { lerp } from "hanzio";
import { C } from "../art/palette.ts";
import type { Frame } from "./frame.ts";
import { startLineSpan } from "./gamefx.ts";
import { gamesOf, world } from "./world.ts";

export interface Lap {
  x: number;
  y: number;
  facing: Facing;
  running: boolean;
}

/** How far round each racer is drawn, easing towards where they are. */
const shown = new Map<number, { laps: number; at: number }>();
/** Updates arrive a few times a second; this smooths the steps between them. */
const EASE_MS = 400;

export const live = (g: WorldGame) => g.game === "sprint" && g.headline !== "Over";

function raceOf(id: number): WorldGame | undefined {
  return world.room === "town" ? gamesOf(id).find(live) : undefined;
}

/** Each racer's own lane, in tiles in from the edge: the first innermost, the rest outwards. */
export function lane(g: WorldGame, id: number): number {
  const n = g.players.length;
  // The lanes spread over at most 1.4 tiles, and no two are more than 0.45 tiles apart.
  const spacing = n > 1 ? Math.min(0.45, 1.4 / (n - 1)) : 0;
  return 0.35 - g.players.indexOf(id) * spacing;
}

/** `laps` round the square, clockwise from the middle of its top edge (the start line), `o` tiles in. */
function around(laps: number, o: number): Omit<Lap, "running"> {
  const [l, r, t, b] = [PLAZA.left + o, PLAZA.right - o, PLAZA.top + o, PLAZA.bottom - o];
  const [w, h] = [r - l, b - t];
  const turn = ((laps % 1) + 1) % 1;
  let d = (turn * 2 * (w + h) + w / 2) % (2 * (w + h));
  if (d < w) return { x: l + d, y: t, facing: "right" };
  d -= w;
  if (d < h) return { x: r, y: t + d, facing: "down" };
  d -= h;
  if (d < w) return { x: r - d, y: b, facing: "left" };
  return { x: l, y: b - (d - w), facing: "up" };
}

/** Where a racer is drawn this frame, or null when they aren't in a race. */
export function racing(id: number, now: number): Lap | null {
  const g = raceOf(id);
  if (!g) {
    shown.delete(id);
    return null;
  }
  const target = (g.board?.find((r) => r.player === id)?.value ?? 0) / LAP_CHARS;
  const was = shown.get(id) ?? { laps: 0, at: now };
  const laps = lerp(was.laps, target, Math.min(1, (now - was.at) / EASE_MS));
  shown.set(id, { laps, at: now });
  // Still running while the drawn laps trail the typed ones.
  return { ...around(laps, lane(g, id)), running: target - laps > 0.002 };
}

/** The start line across the lanes: a chequered strip on the paving. */
export function startLine({ g, items }: Frame, game: WorldGame) {
  if (!live(game)) return;
  const span = startLineSpan(
    PLAZA.left,
    PLAZA.right,
    PLAZA.top,
    game.players.map((p) => lane(game, p)),
  );
  if (!span) return;
  const x = span.x * TILE;
  const top = Math.round(span.y0 * TILE);
  const bottom = Math.round(span.y1 * TILE);
  items.push({
    y: (PLAZA.top - 2) * TILE,
    draw: () => {
      for (let y = top; y < bottom; y += 2) {
        for (const dx of [0, 2]) {
          g.fillStyle = ((y - top) / 2 + dx / 2) % 2 === 0 ? C.white : C.ink;
          g.fillRect(x + dx, y, 2, 2);
        }
      }
    },
  });
}
