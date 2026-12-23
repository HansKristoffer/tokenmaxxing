/**
 * What stands in the 2D town besides the companies' houses and the shops: the old town and its gates, the garage, the
 * harbour with its boats, the roads' posts and signs, and every `Thing` of the old town and the two quarters. All of it
 * from the lists in `core/`, and only what is in view. The pictures are baked (`art/oldtown.ts`, `art/harbour.ts`,
 * `art/things.ts`); here they get their place, front to back among the people, and what moves in them moves: the boats
 * on their moorings, the surf, the town hall's clock, the light over the harbour. What a use shows is `thing-shows.ts`.
 *
 * A roof one can walk under, and a gable one has got behind, thins out while you are there, so you never lose yourself.
 */
import { DISTRICTS, THINGS, type Thing } from "@tokenmaxxing/core/district.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import {
  BEACH_ENDS,
  BOLLARDS,
  type Box,
  COAST,
  CORNER_TOWERS,
  GARAGE_SITE,
  GATES,
  HALL,
  HARBOUR,
  LIGHT,
  MOORINGS,
  PASSAGE,
  SEA,
  SIGNS,
  TOWNHOUSES,
} from "@tokenmaxxing/core/old-town.ts";
import { clockMinutes } from "@tokenmaxxing/core/street.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { clamp } from "hanzio";
import { boat, boatFloats, LIGHTHOUSE_LAMP, lighthouse, mooringPost, shoreAt } from "../art/harbour.ts";
import { duckHouse, flagLine, flagString, LAMP_COLORS, STRING_LAMPS } from "../art/lilleby.ts";
import { HALL_EAVE, hallPost, hallRoof } from "../art/nusantara-mini.ts";
import {
  cornerTower,
  eastGateArch,
  eastGateTower,
  garage,
  HALL_BELLS,
  HALL_CLOCK,
  HALL_DUCK,
  HALL_FLAGS,
  hallBells,
  hallDuck,
  hallFlags,
  northGate,
  passage,
  townHall,
} from "../art/oldtown.ts";
import { townhouse } from "../art/oldtown-houses.ts";
import { C, rgbOf } from "../art/palette.ts";
import { hash } from "../art/pixels.ts";
import { bollard, signpost } from "../art/roads.ts";
import { type Growing, growingIn, type ThingArt } from "../art/thing-art.ts";
import { artOf } from "../art/things.ts";
import type { Baked } from "../art/town-kit.ts";
import { type Frame, inView } from "./frame.ts";
import { drawGlow } from "./glow.ts";
import { flagsFly } from "./oldtown.ts";
import { seasonalCanvas, seasonLookNow } from "./seasons.ts";
import { type LitWindow, skyNow } from "./sky.ts";
import { snowLayers } from "./snow.ts";
import { tavernNow } from "./tavern-clock.ts";
import { drawShows, hallRings, lightShows, shakeOf, wayOf } from "./thing-shows.ts";
import { drawPos, self, world } from "./world.ts";

// MARK: The sea

/** What lies outside the map: the beach and the sea go on past its edges, and there is nothing but sea south of it. */
export function drawBeyond({ g, view }: Pick<Frame, "g" | "view">, map: GameMap): void {
  const [left, right] = [view.x0, view.x1];
  if (left < map.x0 * TILE || right > (map.x0 + map.width) * TILE) {
    g.fillStyle = C.sand;
    g.fillRect(left, COAST * TILE, right - left, (BEACH_ENDS + 1 - COAST) * TILE);
    g.fillStyle = C.sea;
    g.fillRect(left, (BEACH_ENDS + 1) * TILE, right - left, 9 * TILE);
  }
  const out = (BEACH_ENDS + 10) * TILE;
  if (view.y1 <= out) return;
  g.fillStyle = C.seaDark;
  g.fillRect(left, out, right - left, view.y1 - out);
}

/** The surf on the beach, and the light on the water: a few strokes to each tile in view. */
function drawSea({ g, view, now }: Frame, map: GameMap): void {
  const shore = (BEACH_ENDS + 1) * TILE;
  if (view.y1 < shore - TILE) return;
  const [x0, x1] = [Math.floor(view.x0 / TILE), Math.ceil(view.x1 / TILE)];
  const [y0, y1] = [Math.max(BEACH_ENDS + 1, Math.floor(view.y0 / TILE)), Math.ceil(view.y1 / TILE)];
  const isSea = (x: number, y: number) => !map.contains(x, y) || map.at(x, y) === SEA;
  // The glints: each lies still for a while, drifts a pixel, and is gone.
  const turn = now / 900;
  g.fillStyle = C.seaLight;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const phase = turn + hash(x, y, 31) * 9;
      const at = Math.floor(phase);
      if (hash(x + at, y, 32) > 0.34 || !isSea(x, y)) continue;
      const i = Math.floor(hash(x, y + at, 33) * 11);
      const j = 2 + Math.floor(hash(y, x + at, 34) * 12);
      const part = phase - at;
      g.fillRect(x * TILE + i + Math.floor(part * 3), y * TILE + j, part < 0.15 || part > 0.85 ? 2 : 4, 1);
    }
  if (y0 > BEACH_ENDS + 1) return;
  // Two waves coming in, one behind the other, white where they break.
  const swell = Math.sin(now / 1700);
  for (const [k, color] of [
    [0, C.surf],
    [1, C.seaLight],
  ] as const) {
    g.fillStyle = color;
    const off = k === 0 ? swell * 2.4 - 1 : 8 + Math.sin(now / 1700 + 2) * 3;
    for (let px = Math.floor(view.x0 / 4) * 4; px < view.x1; px += 4) {
      if (!isSea(Math.floor(px / TILE), BEACH_ENDS + 1)) continue;
      const y = shore + Math.round(off + (k ? Math.sin(px * 0.06) * 2 : 3 - shoreAt(px)));
      if (k && hash(px >> 3, Math.floor(now / 1700), 35) > 0.6) continue;
      g.fillRect(px, y, 4, k ? 1 : 2);
    }
  }
}

// MARK: What stands there

/** Something baked, with its place: its picture's left edge, the line its foot is on, and its order front to back. */
interface Standing {
  baked: (isWinter: boolean) => Baked;
  left: number;
  foot: number;
  /** The picture's row that lies on that line; its last one if not said. */
  row?: number;
  sort: number;
  /** One can get behind it or under it, and it thins out then: its name, and the ground under its roof if it has one. */
  hides?: { key: string; roof?: Box };
  /** Its lights by night: a share of its windows, or every one of them. */
  lit?: number;
}

/** A picture's place: its middle over (`cx`, `foot`) in pixels, its row `row` on that line. */
const stand = (
  baked: () => Baked,
  cx: number,
  foot: number,
  [w, row]: readonly [number, number],
  more: Partial<Standing> = {},
): Standing => ({ baked, left: Math.round(cx - w / 2), foot, row, sort: foot - 1, ...more });

const southOf = (s: { y: number; h: number }): number => (s.y + s.h) * TILE;
const midOf = (s: { x: number; w: number }): number => (s.x + s.w / 2) * TILE;

/** The floor of Nusantara Mini's hall, in the lake. */
const HALL_FLOOR: Box = [57, 18, 64, 23];
/** The string of flags over the long table: its picture's left edge and foot, and what it hangs before, in pixels. */
const FLAG_STRING = { left: 58.6 * TILE, foot: -204, sort: -12 * TILE } as const;
/** The duck house in the village pond. */
const DUCK_HOUSE = [61.6, -6.6] as const;

/** Everything that never moves, worked out once: the pictures are not baked before they come into view. */
const STANDING: readonly Standing[] = [
  // A house that looks east reaches out over the street, so it is placed by its left edge.
  ...TOWNHOUSES.map((h): Standing => ({
    baked: (isWinter) => townhouse(h, isWinter),
    left: h.x * TILE,
    foot: southOf(h),
    sort: southOf(h) - 1,
    lit: 0.55,
    hides: { key: h.name },
  })),
  stand(townHall, midOf(HALL), southOf(HALL), [150, 152], { lit: 0.7, hides: { key: "hall" } }),
  stand(garage, midOf(GARAGE_SITE), southOf(GARAGE_SITE), [116, 82], { lit: 1, hides: { key: "garage" } }),
  ...CORNER_TOWERS.map(([x, y]) =>
    stand(cornerTower, (x + 0.5) * TILE, (y + 1) * TILE, [34, 63], { lit: 1, hides: { key: `tower ${x}` } }),
  ),
  ...GATES.flatMap(({ name, box: [x0, y0, x1, y1] }): Standing[] => {
    if (y0 === y1) {
      const foot = (y1 + 1) * TILE;
      // In front of whoever stands under it, who shows through the arch.
      return [
        stand(northGate, ((x0 + x1 + 1) / 2) * TILE, foot, [68, 72], {
          sort: foot + 0.25,
          lit: 1,
          hides: { key: name },
        }),
      ];
    }
    const mid = (x0 + 0.5) * TILE;
    const under = y1 * TILE;
    return [
      ...[y0, y1].map((y) => stand(eastGateTower, mid, (y + 1) * TILE, [24, 46], { lit: 1 })),
      { ...stand(eastGateArch, mid, under, [18, 62]), sort: under + 0.25 },
    ];
  }),
  stand(passage, ((PASSAGE[0] + PASSAGE[2] + 1) / 2) * TILE, (PASSAGE[3] + 1) * TILE, [32, 69], {
    sort: (PASSAGE[3] + 1) * TILE + 0.25,
    lit: 0.7,
    hides: { key: "Munkeporten", roof: PASSAGE },
  }),
  stand(
    hallRoof,
    ((HALL_FLOOR[0] + HALL_FLOOR[2] + 1) / 2) * TILE,
    (HALL_FLOOR[3] + 1) * TILE - HALL_EAVE.up,
    [8 * TILE + HALL_EAVE.out * 2, HALL_EAVE.row],
    {
      // Over everything on its floor, the row at its edge too.
      sort: (HALL_FLOOR[3] + 1) * TILE + 1,
      hides: { key: "pendopo", roof: HALL_FLOOR },
    },
  ),
  ...[HALL_FLOOR[1] + 0.35, HALL_FLOOR[3] + 1].flatMap((y) =>
    [0.35, 2.75, 5.25, 7.65].map((x) =>
      stand(hallPost, (HALL_FLOOR[0] + x) * TILE, y * TILE, [9, 39], { sort: y * TILE + 0.4 }),
    ),
  ),
  { baked: flagString, left: Math.round(FLAG_STRING.left), foot: FLAG_STRING.foot, sort: FLAG_STRING.sort },
  stand(duckHouse, DUCK_HOUSE[0] * TILE, DUCK_HOUSE[1] * TILE, [26, 24]),
  stand(lighthouse, (LIGHT[0] + 1) * TILE, (LIGHT[1] + 2) * TILE, [40, 104], {
    lit: 1,
    hides: { key: "lighthouse" },
  }),
];

/** The mooring posts along the quay and its piers: on the corners of tiles, in pixels. */
const posts = new WeakMap<GameMap, (readonly [number, number])[]>();
function postsOf(map: GameMap): readonly (readonly [number, number])[] {
  const known = posts.get(map);
  if (known) return known;
  const out: (readonly [number, number])[] = [];
  for (const [x0, y0, x1, y1] of HARBOUR)
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const sea = (dx: number, dy: number) => map.at(x + dx, y + dy) === SEA;
        if (sea(0, 1) && (x % 3 === 0 || sea(-1, 0) || sea(1, 0)))
          out.push([x * TILE + (sea(-1, 0) ? 3 : sea(1, 0) ? 13 : 8), (y + 1) * TILE]);
        else if (y % 3 === 0 && (sea(-1, 0) || sea(1, 0)))
          out.push([x * TILE + (sea(-1, 0) ? 3 : 13), (y + 1) * TILE]);
      }
  posts.set(map, out);
  return out;
}

const VEILED = 0.28;
const VEIL_MS = 220;
const veils = new Map<string, number>();
/** How solid the thing called `key` is drawn this frame: it thins out while it `hides` you, and comes back after. */
function veil(key: string, hides: boolean, dt: number): number {
  const was = veils.get(key) ?? 1;
  const to = hides ? VEILED : 1;
  if (was === to) return to;
  const a = was + clamp(to - was, -dt / VEIL_MS, dt / VEIL_MS);
  if (a === 1) veils.delete(key);
  else veils.set(key, a);
  return a;
}

/** What the townscape hands on to be lit once it is dark: lamp heads and window panes, in world pixels. */
export interface Lights {
  lamps: [number, number][];
  windows: LitWindow[];
  /** How brightly they shine, 0 by day: then nothing is noted. */
  glow: number;
}

/** How much of a hedge's or a tree's leaves the snow takes. Green paint it leaves alone. */
const LEAF_DUST = 0.3;

let lastAt = 0;
/** Puts all of it that is in view among the frame's items, `snow` deep (0 to 1). */
export function drawTownscape(f: Frame, map: GameMap, snow: number, lights: Lights): void {
  if (map.id !== "town") return;
  const { g, items, now } = f;
  const dt = Math.min(100, now - lastAt);
  lastAt = now;
  drawSea(f, map);
  const me = self();
  const at = me && me.state !== "drive" ? drawPos(me, now) : null;
  const season = seasonLookNow();
  const growing = growingIn(season.look);
  const paint: Paint = (canvas, x, y, { alpha = 1, grows = false } = {}) => {
    const src = grows ? seasonalCanvas(canvas, "bush", season) : canvas;
    for (const [layer, a] of snowLayers(src, snow, false, canvas, grows ? LEAF_DUST : 0)) {
      g.globalAlpha = a * alpha;
      g.drawImage(layer, x, y);
    }
    g.globalAlpha = 1;
  };
  /** Notes the panes of a picture at (`left`, `top`) that have somebody up behind them. */
  const light: Light = ({ glass }: Baked, left: number, top: number, share: number) => {
    if (lights.glow < 0.05) return;
    const hour = Math.floor(skyNow() / 3_600_000);
    for (const [i, pane] of glass.entries())
      if (share >= 1 || hash(left + i, top, hour % 64) < share)
        lights.windows.push({ x: left + pane.x, y: top + pane.y, w: pane.w, h: pane.h, face: null });
  };

  for (const s of STANDING) {
    // Nothing stands higher than the town hall or wider than it.
    if (!inView(f, s.left, s.foot - 156, 150, 160)) continue;
    const baked = s.baked(growing === "winter");
    const top = s.foot - (s.row ?? baked.canvas.height);
    const { width, height } = baked.canvas;
    if (!inView(f, s.left, top, width, height)) continue;
    let alpha = 1;
    if (s.hides) {
      const { key, roof } = s.hides;
      const hidesMe = at !== null && (roof ? isUnder(at, roof) : isBehind(at, s.left, top, width, s.sort));
      alpha = veil(key, hidesMe, dt);
    }
    const isHall = s.baked === townHall;
    const rings = isHall ? hallRings() : { lean: 0, hop: 0 };
    items.push({
      y: s.sort,
      draw: () => {
        if (isHall) g.drawImage(hallBells(rings.lean), s.left + HALL_BELLS.x - 12, top + 29);
        paint(baked.canvas, s.left, top, { alpha });
        if (isHall) paint(hallDuck(), s.left + HALL_DUCK.x, top + HALL_DUCK.y - rings.hop, { alpha });
        if (isHall && flagsFly()) paint(hallFlags(), s.left + HALL_FLAGS.x, top + HALL_FLAGS.y, { alpha });
        if (isHall) drawHands(g, s.left + HALL_CLOCK.x, top + HALL_CLOCK.y, alpha);
      },
    });
    if (!s.lit || alpha < 0.9) continue;
    light(baked, s.left, top, s.lit);
    // The clock is lit whoever has gone home.
    if (isHall && lights.glow > 0.05)
      lights.windows.push({
        x: s.left + HALL_CLOCK.x - 6,
        y: top + HALL_CLOCK.y - 6,
        w: 13,
        h: 13,
        face: () => drawHands(g, s.left + HALL_CLOCK.x, top + HALL_CLOCK.y, 1),
      });
  }

  for (const thing of THINGS) drawThing(f, thing, artOf(thing), { paint, light, at, dt, growing });
  for (const d of DISTRICTS) for (const post of d.posts ?? []) pushPost(f, post, paint);
  for (const post of BOLLARDS) pushPost(f, post, paint);
  for (const [x, y] of postsOf(map)) {
    if (!inView(f, x - 3, y - 12, 6, 14)) continue;
    items.push({ y: y + 1, draw: () => paint(mooringPost(), x - 3, y - 9) });
  }
  for (const sign of SIGNS) {
    const [x, y] = [(sign.x + 0.5) * TILE, (sign.y + 1) * TILE];
    if (!inView(f, x - 50, y - 30, 100, 32)) continue;
    const board = signpost(sign);
    items.push({ y: y - 2, draw: () => paint(board, Math.round(x - board.width / 2), y - 30) });
  }
  drawBoats(f, paint);
  drawShows(f);
}

/** Whether whoever stands at tile place `at` is under a roof over the tiles of `box`. */
const isUnder = (at: { x: number; y: number }, [x0, y0, x1, y1]: Box): boolean =>
  at.x > x0 - 1 && at.x < x1 + 1 && at.y > y0 - 1 && at.y < y1 + 0.6;

/** Whether whoever stands at tile place `at` has got behind a picture: under its top, and further back than it stands. */
function isBehind(
  at: { x: number; y: number },
  left: number,
  top: number,
  width: number,
  sort: number,
): boolean {
  const [x, foot] = [at.x * TILE, at.y * TILE + TILE];
  return foot < sort - 2 && foot > top + 14 && x > left - 4 && x + TILE < left + width + 4;
}

/** Draws a picture with the snow on it, thinned out to `alpha`, its leaves the season's if it `grows`. */
type Paint = (
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  how?: { alpha?: number; grows?: boolean },
) => void;

function pushPost(f: Frame, [tx, ty]: readonly [number, number], paint: Paint): void {
  const [x, y] = [tx * TILE, ty * TILE];
  if (inView(f, x - 4, y - 12, 8, 14))
    f.items.push({ y: y + 0.6, draw: () => paint(bollard(), x - 3, y - 10) });
}

type Light = (baked: Baked, left: number, top: number, share: number) => void;
interface Hand {
  paint: Paint;
  light: Light;
  /** Where I am on foot, in tiles. */
  at: { x: number; y: number } | null;
  dt: number;
  growing: Growing;
}

/** How far a thing's picture reaches past its ground at the most, for asking whether it is in view. */
const OVER = 6 * TILE;
/** A picture that stands this much higher than its ground is deep can hide one. */
const HIDING = 26;
const BEAT_MS = 420;
function drawThing(f: Frame, thing: Thing, art: ThingArt, hand: Hand, isRoof = false): void {
  const { x, y, w, h } = thing;
  if (!inView(f, x * TILE - OVER, y * TILE - OVER, w * TILE + OVER * 2, h * TILE + OVER + TILE)) return;
  const { now } = f;
  const baked = art.draw(wayOf(thing), Math.floor(now / BEAT_MS), hand.growing);
  const { width, height } = baked.canvas;
  const foot = (y + h) * TILE + (art.dy ?? 0);
  const left = Math.round((x + w / 2) * TILE - width / 2) + (art.dx ?? 0);
  const top = foot - height;
  if (inView(f, left, top, width, height)) {
    const sort = art.lies ? -Infinity : (y + h) * TILE - 0.75 + (art.sort ?? 0);
    const { at } = hand;
    let alpha = 1;
    if (isRoof) alpha = veil(`${thing.id} roof`, !!at && isUnder(at, [x, y, x + w - 1, y + h - 1]), hand.dt);
    else if (height - h * TILE > HIDING)
      alpha = veil(thing.id, !!at && isBehind(at, left, top, width, (y + h) * TILE - 1), hand.dt);
    f.items.push({
      y: sort,
      draw: () => hand.paint(baked.canvas, left + shakeOf(thing.id, now), top, { alpha, grows: art.grows }),
    });
    hand.light(baked, left, top, 1);
  }
  if (art.over) drawThing(f, thing, art.over, hand, true);
}

/** The town hall's hands, on the town's own time. */
function drawHands(g: CanvasRenderingContext2D, cx: number, cy: number, alpha: number): void {
  const minutes = clockMinutes(tavernNow());
  g.globalAlpha = alpha;
  g.fillStyle = C.ink;
  for (const [turn, long] of [
    [minutes / 720, HALL_CLOCK.hour],
    [(minutes % 60) / 60, HALL_CLOCK.minute],
  ] as const) {
    const a = turn * Math.PI * 2;
    for (let k = 0; k <= long; k += 0.5)
      g.fillRect(cx + Math.round(Math.sin(a) * k), cy - Math.round(Math.cos(a) * k), 1, 1);
  }
  g.globalAlpha = 1;
}

/** The boats on their moorings, rising and falling each at its own time, and the light on the water at their hull. */
function drawBoats(f: Frame, paint: Paint): void {
  const { g, items, now } = f;
  for (const [i, m] of MOORINGS.entries()) {
    const [cx, line] = [Math.round(m.x * TILE), Math.round((m.y + 0.5) * TILE)];
    if (!inView(f, cx - 30, line - 50, 60, 60)) continue;
    const canvas = boat(m.kind, m.paint);
    const rise = Math.round(Math.sin(now / 1100 + i * 1.9) * 1.2);
    const [left, floats] = [cx - Math.round(canvas.width / 2), boatFloats(m.kind)];
    items.push({
      y: line,
      draw: () => {
        g.fillStyle = "rgba(16, 30, 52, 0.35)";
        g.fillRect(left + 3, line - 1, canvas.width - 6, 4);
        // Only what is over the water: her keel is in it.
        g.save();
        g.beginPath();
        g.rect(left, line - floats - 4, canvas.width, floats + 5);
        g.clip();
        paint(canvas, left, line - floats + rise);
        g.restore();
        g.fillStyle = C.seaLight;
        const wash = Math.floor(now / 500 + i) % 3;
        g.fillRect(left + 2 + wash, line + 1, canvas.width - 5 - wash * 2, 1);
        g.fillRect(left + 7 - wash, line + 3, canvas.width - 16, 1);
      },
    });
  }
}

/** The coloured lamps on the string over the long table, after dark. */
function lightString(f: Frame, glow: number): void {
  const [left, top] = [Math.round(FLAG_STRING.left), FLAG_STRING.foot - flagString().canvas.height];
  if (glow < 0.2 || !inView(f, left, top, 118, 54)) return;
  for (let i = 0; i < STRING_LAMPS; i++) {
    const [x, y] = flagLine((i + 1) / STRING_LAMPS);
    const color = LAMP_COLORS[i % LAMP_COLORS.length]!;
    drawGlow(f.g, left + x + 1, top + y + 2, 9, rgbOf(color).join(","), glow * 0.8);
    f.g.fillStyle = color;
    f.g.fillRect(left + x, top + y + 1, 2, 2);
  }
}

/** What shines by itself, over the night's tint: the uses' own lights, and the lighthouse's beams round the harbour. */
export function lightTownscape(f: Frame, glow: number): void {
  if (world.map.id !== "town") return;
  const { g, now } = f;
  lightShows(f, glow);
  lightString(f, glow);
  if (glow < 0.3) return;
  const x = LIGHT[0] * TILE - 4 + LIGHTHOUSE_LAMP[0];
  const y = (LIGHT[1] + 2) * TILE - 104 + LIGHTHOUSE_LAMP[1];
  g.save();
  g.globalCompositeOperation = "lighter";
  drawGlow(g, x, y, 26, "255, 233, 168", glow * 0.8);
  const a = (now / 3200) % (Math.PI * 2);
  for (const turn of [a, a + Math.PI]) {
    const [long, wide] = [170, 0.09];
    const beam = g.createRadialGradient(x, y, 6, x, y, long);
    beam.addColorStop(0, `rgba(255, 238, 185, ${0.34 * glow})`);
    beam.addColorStop(1, "rgba(255, 238, 185, 0)");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, y);
    // Flattened: it goes round level, and we look at it from above.
    g.lineTo(x + Math.cos(turn - wide) * long, y + Math.sin(turn - wide) * long * 0.6);
    g.lineTo(x + Math.cos(turn + wide) * long, y + Math.sin(turn + wide) * long * 0.6);
    g.fill();
  }
  g.restore();
}
