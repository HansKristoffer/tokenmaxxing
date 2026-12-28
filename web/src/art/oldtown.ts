import { TILE } from "@tokenmaxxing/core/world.ts";
import {
  barrels,
  coffeeStall,
  crane,
  fishCrates,
  fishStall,
  fogBell,
  harbourFlag,
  lobsterPots,
  nets,
  smokehouse,
} from "./harbour.ts";
import { C, shade } from "./palette.ts";
import { bake, cached, hash, type Pen } from "./pixels.ts";
import { changing, drawnBy, still, type ThingArt } from "./thing-art.ts";
import {
  awning,
  type Baked,
  bigText,
  boards,
  brick,
  build,
  capSteps,
  cask,
  cast,
  cut,
  dannebrog,
  doorAt,
  fieldstone,
  lazy,
  pane,
  plaster,
  plate,
  stepped,
  tiled,
} from "./town-kit.ts";

/**
 * The old town in 2D but for its houses (`oldtown-houses.ts`): the wall with its towers and gates, Munkeporten, the
 * town hall under its clock, the garage, and what stands about on the squares, by its id (`OLD_TOWN_ART`).
 */

const BRICK = "#ab4a38";
const CHALK = "#e3d3ae";
const COPPER = "#5fae95";
const GILT = "#e8b84a";
const STONE = "#a19b93";

// MARK: The wall

/** How high the wall stands over its tile's ground, and how thick it is. */
const WALL_H = 22;
const THICK = 11;

/**
 * A tile of the town wall, by which of its neighbours are wall. From above one sees the walk along its top, behind
 * brick teeth on the town's outer side; where nothing stands below it, its face. `roofed`: the walk has a roof here.
 */
export const wallTile = cached(
  (n: boolean, s: boolean, w: boolean, e: boolean, roofed: boolean, seed: number) =>
    `${n}${s}${w}${e}${roofed}${seed}`,
  (n: boolean, s: boolean, w: boolean, e: boolean, roofed: boolean, seed: number) =>
    bake(TILE, TILE + WALL_H + 10, (p) => {
      const ground = 10 + WALL_H;
      const across = w || e || !(n || s);
      const [x0, x1] = [w ? 0 : 2, e ? TILE : TILE - 2];
      // Its top, at its height over the tile: from the north edge or the neighbour, to the south.
      const [y0, y1] = [n ? 0 : 3, s ? TILE : 3 + THICK];
      if (!s) {
        const top = y1 + 10;
        p.rect(x0, top, x1 - x0, ground + y1 - top, C.ink);
        fieldstone(STONE)(p, x0 + (w ? 0 : 1), top, x1 - x0 - (w ? 0 : 1) - (e ? 0 : 1), WALL_H - 1);
        p.rect(x0, top, x1 - x0, 2, "rgba(20, 16, 28, 0.3)");
        if (seed % 3 === 0)
          for (let k = 0; k < 16; k++) {
            // Ivy.
            const [i, j] = [3 + ((k * 5) % 10), top + 1 + ((k * 7 + seed) % (WALL_H - 5))];
            p.rect(i, j, 2, 2, k % 3 ? C.leafDark : C.leaf);
          }
        p.rect(x0, ground + y1 - 1, x1 - x0, 2, C.shadow);
      }
      p.rect(x0, y0 + 10, x1 - x0, y1 - y0, C.ink);
      p.rect(
        x0 + (w ? 0 : 1),
        y0 + 10 + (n ? 0 : 1),
        x1 - x0 - (w ? 0 : 1) - (e ? 0 : 1),
        y1 - y0 - (n ? 0 : 1) - (s ? 0 : 1),
        "#b9b2a6",
      );
      for (let j = y0 + 14; j < y0 + 9 + y1 - y0; j += 5) p.rect(x0 + 1, j, x1 - x0 - 2, 1, "#9e978b");
      // The teeth: along the north, or down the west side of a stretch that runs south.
      const tooth = (x: number, y: number, tw: number) => {
        p.rect(x, y, tw, 8, C.ink);
        brick("#a5503f")(p, x + 1, y + 1, tw - 2, 6);
        p.rect(x + 1, y + 1, tw - 2, 1, "#c98a70");
      };
      if (across && !n) for (const x of [1, 9]) tooth(x, 6, 6);
      if (n || s) for (const y of [2, 10]) if (!w) tooth(1, y + 2, 5);
      if (!roofed) return;
      for (const x of [2, 13]) p.rect(x, 9, 1, 12, C.ink);
      p.rect(0, 0, TILE, 11, C.ink);
      boards("#7d5b48", true, 3)(p, 0, 1, TILE, 9);
      p.rect(0, 1, TILE, 1, "#a07a62");
    }),
);
/** How far over its tile a piece of wall is drawn. */
export const WALL_RISE = WALL_H + 10;

/** The round tower on a corner of the wall, under its red hat. */
export const cornerTower = lazy(() =>
  build(34, 66, (p, glass) => {
    cast(p, 4, 62, 26, 3);
    for (let y = 28; y < 63; y++) {
      p.rect(4, y, 26, 1, C.ink);
      p.rect(5, y, 24, 1, STONE);
    }
    fieldstone(STONE)(p, 5, 28, 24, 34);
    p.rect(5, 28, 3, 34, "rgba(255, 250, 235, 0.18)");
    p.rect(22, 28, 7, 34, "rgba(20, 16, 28, 0.2)");
    p.rect(3, 26, 28, 4, C.ink);
    brick("#a5503f")(p, 4, 27, 26, 2);
    p.rect(15, 38, 4, 8, C.ink);
    p.rect(16, 39, 2, 6, "#f0c878");
    glass.push({ x: 16, y: 39, w: 2, h: 6 });
    cut(p, [1, 4, 32, 23], (j) => [16 - 1 - j * 0.66, 16 + 1 + j * 0.66], tiled("#c1503f"), true);
    p.rect(16, 0, 2, 5, C.ink);
    p.rect(16, 1, 2, 2, GILT);
  }),
);

/** Nørreport: brick with bands of chalk and a stepped gable, its arch open under a drawn-up grille. */
export const northGate = lazy(() =>
  build(68, 74, (p, glass) => {
    const [foot, sill] = [72, 34];
    cut(p, [2, 2, 64, sill - 2], stepped(64, sill - 2, 4, 14), brick(BRICK));
    p.rect(1, sill, 66, foot - sill, C.ink);
    brick(BRICK)(p, 2, sill, 64, foot - sill - 1);
    for (const y of [20, sill, foot - 14]) {
      const half = y === 20 ? 24 : 32;
      p.rect(34 - half + (y === 20 ? 0 : 0), y, half * 2, 2, CHALK);
    }
    for (const x of [18, 43]) pane(p, glass, x, 24, 7, 8, { round: true, frame: CHALK });
    pane(p, glass, 31, 9, 6, 8, { round: true, frame: CHALK });
    capSteps(p, 2, 2, sill - 2, stepped(64, sill - 2, 4, 14), CHALK, 6);
    // The way through: nothing is drawn there, so whoever walks under it shows.
    const [x0, w, top] = [19, 30, foot - 31];
    const arch = (j: number, grow: number) => {
      const half = w / 2 + grow;
      const t = Math.max(0, 1 - (j + 0.5) / 12);
      return Math.round(half * Math.sqrt(1 - t * t));
    };
    for (let y = top - 3; y < foot; y++) {
      const half = arch(y - top + 3, 3);
      p.rect(x0 + w / 2 - half, y, half * 2, 1, CHALK);
      if ((y - top) % 5 === 0) {
        p.rect(x0 + w / 2 - half, y, 3, 1, shade(CHALK, -0.3));
        p.rect(x0 + w / 2 + half - 3, y, 3, 1, shade(CHALK, -0.3));
      }
    }
    for (let y = top; y < foot; y++) {
      const half = arch(y - top, 0);
      p.rect(x0 + w / 2 - half - 1, y, 1, 1, C.ink);
      p.rect(x0 + w / 2 + half, y, 1, 1, C.ink);
      p.g.clearRect(x0 + w / 2 - half, y, half * 2, 1);
    }
    p.rect(x0 + 10, top - 1, 10, 1, C.ink);
    // The shade inside, and the grille's points.
    for (let y = top; y < top + 9; y++) {
      const half = arch(y - top, 0);
      p.rect(x0 + w / 2 - half, y, half * 2, 1, `rgba(28, 20, 30, ${0.75 - (y - top) * 0.06})`);
    }
    for (let x = x0 + 5; x < x0 + w - 3; x += 5) p.rect(x, top + 1, 1, 10, C.ink);
    p.rect(x0, top + 11, 3, foot - top - 11, "rgba(28, 20, 30, 0.35)");
    plate(p, "NØRREPORT", 34, sill - 1, CHALK, "#5a2a22");
    for (const x of [8, 56]) {
      p.rect(x, sill + 10, 5, 7, C.ink);
      p.rect(x + 1, sill + 11, 3, 5, C.lamp);
      glass.push({ x: x + 1, y: sill + 11, w: 3, h: 5 });
    }
  }),
);

/** A tower of Østerport: a stump of the old wall under a pointed roof. */
export const eastGateTower = lazy(() =>
  build(24, 48, (p, glass) => {
    cast(p, 3, 45, 20, 3);
    p.rect(3, 17, 18, 29, C.ink);
    fieldstone(STONE)(p, 4, 18, 16, 27);
    p.rect(4, 18, 2, 27, "rgba(255, 250, 235, 0.2)");
    p.rect(15, 18, 5, 27, "rgba(20, 16, 28, 0.2)");
    p.rect(10, 26, 3, 7, C.ink);
    p.rect(11, 27, 1, 5, "#f0c878");
    glass.push({ x: 11, y: 27, w: 1, h: 5 });
    cut(p, [1, 3, 22, 15], (j) => [10 - j * 0.68, 12 + j * 0.68], tiled("#c1503f"), true);
    p.rect(11, 0, 2, 4, C.ink);
    p.px(11, 1, GILT);
  }),
);
/** The arch between its towers, over the heads of whoever walks through: the street runs under it from side to side. */
export const eastGateArch = lazy(() =>
  build(18, 52, (p) => {
    p.rect(3, 0, 12, 50, C.ink);
    fieldstone("#aea89f")(p, 4, 0, 10, 49);
    p.rect(4, 0, 2, 49, "rgba(255, 250, 235, 0.25)");
    for (let y = 2; y < 44; y += 9) {
      p.rect(1, y, 4, 6, C.ink);
      p.rect(2, y + 1, 2, 4, STONE);
      p.rect(13, y, 4, 6, C.ink);
      p.rect(14, y + 1, 2, 4, shade(STONE, -0.2));
    }
    // The town's shield, hung on its middle.
    p.rect(5, 19, 8, 9, C.ink);
    p.rect(6, 20, 6, 7, "#b8302a");
    p.rect(8, 21, 2, 3, GILT);
    p.px(8, 24, GILT);
  }),
);

/** Munkeporten: a passage through the terrace with rooms over it, two tiles wide, its arch open. */
export const passage = lazy(() =>
  build(2 * TILE, 70, (p, glass) => {
    const foot = 69;
    const [sill, eave] = [foot - 22, foot - 35];
    p.rect(0, sill, 32, foot - sill, C.ink);
    brick("#a5503f")(p, 1, sill, 30, foot - sill);
    for (let y = sill + 1; y < foot + 1; y++) {
      const t = Math.max(0, 1 - (y - sill - 0.5) / 9);
      const half = Math.round(13 * Math.sqrt(1 - t * t));
      p.rect(16 - half - 2, y, half * 2 + 4, 1, "#a39d92");
    }
    for (let y = sill + 2; y < foot + 1; y++) {
      const t = Math.max(0, 1 - (y - sill - 1.5) / 9);
      const half = Math.round(12 * Math.sqrt(1 - t * t));
      p.g.clearRect(16 - half, y, half * 2, 1);
      p.px(16 - half - 1, y, C.ink);
      p.px(16 + half, y, C.ink);
      if (y < sill + 9) p.rect(16 - half, y, half * 2, 1, `rgba(28, 20, 30, ${0.7 - (y - sill) * 0.07})`);
    }
    p.rect(0, eave, 32, sill - eave + 1, C.ink);
    plaster("#ead9b6")(p, 0, eave, 32, sill - eave);
    const frame = "#6b4a35";
    p.rect(0, eave, 32, 2, frame);
    p.rect(0, sill - 2, 32, 2, frame);
    for (const x of [0, 10, 20, 30]) p.rect(x, eave, 2, sill - eave, frame);
    for (const x of [2.5, 12.5, 22.5]) pane(p, glass, Math.round(x) + 1, eave + 4, 6, 7);
    // The friars' lantern, in the crown of the arch.
    p.rect(15, sill, 1, 4, C.ink);
    p.rect(13, sill + 3, 6, 7, C.ink);
    p.rect(14, sill + 4, 4, 5, C.lamp);
    glass.push({ x: 14, y: sill + 4, w: 4, h: 5 });
    cut(p, [0, 9, 32, eave - 8], () => [0, 32], tiled("#c1573f"), true);
    p.rect(1, 10, 30, 1, shade("#c1573f", 0.26));
    p.rect(0, eave + 1, 32, 2, C.shadow);
  }),
);

// MARK: The town hall

/** The middle of the clock on the hall's picture, and how far its hands reach. */
export const HALL_CLOCK = { x: 75, y: 63, hour: 4, minute: 7 } as const;
/** The middle of the open lantern the bells hang in. */
export const HALL_BELLS = { x: 75, y: 36 } as const;
/** The town hall, nine tiles by five: brick with stepped gables, and the tower over its door. */
export const townHall = lazy(() =>
  build(150, 154, (p, glass) => {
    const foot = 152;
    const eave = foot - 44;
    const slate = tiled("#646b80");
    const wall = brick(BRICK);
    cast(p, 3, foot, 146);
    // The roof, between the two stepped ends.
    cut(p, [8, eave - 40, 134, 41], () => [0, 134], slate, true);
    p.rect(9, eave - 39, 132, 1, "#98a0b4");
    p.rect(3, eave, 144, foot - eave, C.ink);
    wall(p, 4, eave, 142, foot - eave - 1);
    p.rect(4, foot - 6, 142, 5, STONE);
    p.rect(4, foot - 6, 142, 1, "#c9c2b4");
    p.rect(4, eave + 20, 142, 2, CHALK);
    // The two ends, whose stepped gables are seen edge on: a pier of brick up past the ridge, and its cap.
    for (const x of [2, 138]) {
      const y = eave - 48;
      p.rect(x, y, 10, foot - y - 1, C.ink);
      wall(p, x + 1, y + 1, 8, foot - y - 7);
      p.rect(x + 1, foot - 6, 8, 4, STONE);
      p.rect(x - 1, y - 1, 12, 5, C.ink);
      p.rect(x, y, 10, 3, CHALK);
      p.rect(x + 1, eave + 20, 8, 2, CHALK);
    }
    // The two gables over the council's windows.
    for (const cx of [32, 118]) {
      const outline = stepped(44, 34, 4, 8);
      cut(p, [cx - 22, eave - 30, 44, 34], outline, wall);
      capSteps(p, cx - 22, eave - 30, 34, outline, CHALK, 4);
      pane(p, glass, cx - 3, eave - 19, 7, 10, { round: true, frame: CHALK });
      for (const x of [cx - 17, cx - 4, cx + 9]) {
        pane(p, glass, x, eave + 5, 8, 12, { round: true, frame: CHALK });
        pane(p, glass, x, eave + 26, 8, 10, { frame: CHALK });
      }
    }
    // The tower: quoins of sandstone, a window over the door, the clock, and a duck on a ledge.
    const [tx, tw, top] = [57, 36, 48];
    p.rect(tx - 1, top, tw + 2, foot - top, C.ink);
    wall(p, tx, top, tw, foot - top - 1);
    for (let y = top; y < foot - 6; y += 6)
      for (const [x, w] of [
        [tx, (y / 6) % 2 ? 5 : 3],
        [tx + tw - ((y / 6) % 2 ? 5 : 3), (y / 6) % 2 ? 5 : 3],
      ] as const)
        p.rect(x, y, w, 3, CHALK);
    p.rect(tx, foot - 6, tw, 5, STONE);
    p.rect(tx - 2, eave + 20, tw + 4, 2, CHALK);
    pane(p, glass, 71, eave - 14, 8, 13, { round: true, frame: CHALK });
    const { x: cx, y: cy } = HALL_CLOCK;
    p.disc(cx, cy, 12, C.ink);
    p.disc(cx, cy, 11, GILT);
    // Not the palette's white: the snow does not lie on a clock.
    p.disc(cx, cy, 9, "#fdfaf4");
    for (const [dx, dy] of [
      [0, -8],
      [8, 0],
      [0, 8],
      [-8, 0],
    ] as const)
      p.rect(cx + dx, cy + dy, 1, 1, C.ink);
    p.rect(68, 80, 15, 2, CHALK);
    p.rect(68, 82, 15, 1, C.ink);
    // Up top: a copper cornice, the lantern, its roof, the spire and the town's bolt.
    p.rect(tx - 4, top - 4, tw + 8, 5, C.ink);
    p.rect(tx - 3, top - 3, tw + 6, 3, COPPER);
    p.rect(tx - 3, top - 3, tw + 6, 1, shade(COPPER, 0.3));
    p.rect(62, 28, 26, 17, C.ink);
    p.rect(63, 29, 24, 15, "#39323f");
    for (const x of [62, 73, 84]) {
      p.rect(x, 28, 4, 17, C.ink);
      p.rect(x + 1, 28, 2, 16, CHALK);
    }
    p.g.clearRect(66, 30, 7, 13);
    p.g.clearRect(77, 30, 7, 13);
    cut(p, [56, 16, 38, 13], (j) => [13 - j * 1.05, 25 + j * 1.05], tiled(COPPER), true);
    for (let y = 0; y < 17; y++) {
      const half = Math.floor(y / 5);
      p.rect(75 - half - 1, y, half * 2 + 3, 1, C.ink);
      p.rect(75 - half, y, half * 2 + 1, 1, y < 2 ? GILT : COPPER);
    }
    p.rect(72, 12, 7, 2, C.ink);
    p.rect(73, 12, 5, 1, shade(COPPER, 0.3));
    // The door on its steps, the name over it, and two flags.
    doorAt(p, 67, foot - 4, "#2f6a4e", { w: 16, h: 20, round: true });
    p.rect(65, foot - 25, 20, 2, CHALK);
    p.rect(63, foot - 4, 24, 2, "#c9c2b4");
    p.rect(60, foot - 2, 30, 2, STONE);
    plate(p, "RÅDHUS", 75, foot - 37, CHALK, "#5a2a22");
    for (const s of [-1, 1]) {
      const x = 75 + s * 15;
      for (let k = 0; k < 11; k++) p.px(x + s * Math.floor(k / 2), foot - 22 - k, C.white);
    }
  }),
);
/** The yellow duck on the ledge under the clock, at `HALL_DUCK` on the hall's picture. On the hour it dances. */
export const HALL_DUCK = { x: 73, y: 75 } as const;
export const hallDuck = lazy(() =>
  bake(5, 5, (p) => p.grid(["..yy.", "ooyy.", "..yyy", ".yyyy", ".yyy."], { y: "#f5d14a", o: "#e2743a" })),
);
/** The two flags at the hall's door, over its picture at `HALL_FLAGS`. They are taken in at sunset; their poles stay. */
export const HALL_FLAGS = { x: 45, y: 118 } as const;
export const hallFlags = lazy(() =>
  bake(61, 10, (p) => {
    dannebrog(p, 0, 1, 11, 8, 0, true);
    dannebrog(p, 50, 1, 11, 8);
  }),
);
/** The bells in the hall's lantern, `lean` of a swing. Drawn before the tower's posts would hide them. */
export const hallBells = cached(
  (lean: number) => String(lean),
  (lean: number) =>
    bake(24, 14, (p) => {
      for (const [x, s] of [
        [5, 1],
        [16, -1],
      ] as const) {
        const at = x + lean * s;
        p.rect(at, 2, 4, 6, "#e0ab3f");
        p.rect(at - 1, 6, 6, 3, "#c98e2a");
        p.px(at + 1, 3, "#f9dc8a");
        p.px(at + 1 - lean * s, 10, C.ink);
      }
    }),
);

// MARK: The garage

const TIN = "#f1ece0";
const RED = "#c8352c";

/** The garage on the coast road: a white filling station with a red stripe, one door down and one half up on a car. */
export const garage = lazy(() =>
  build(116, 84, (p, glass) => {
    const foot = 82;
    const eave = foot - 34;
    cast(p, 3, foot, 110);
    // The flat roof behind its parapet: skylights and a vent.
    p.rect(1, eave - 30, 114, 34, C.ink);
    p.rect(2, eave - 29, 112, 32, "#73757f");
    for (let k = 0; k < 40; k++)
      p.px(4 + Math.floor(hash(k, 1, 28) * 108), eave - 27 + Math.floor(hash(k, 2, 28) * 24), "#666873");
    p.rect(2, eave - 29, 112, 2, TIN);
    for (const x of [14, 38]) {
      p.rect(x, eave - 23, 17, 9, C.ink);
      p.rect(x + 1, eave - 22, 15, 7, "#cfe3ea");
      p.rect(x + 1, eave - 22, 15, 2, C.white);
      glass.push({ x: x + 1, y: eave - 22, w: 15, h: 7 });
    }
    p.rect(68, eave - 24, 8, 9, C.ink);
    p.rect(69, eave - 23, 6, 7, C.metalLight);
    p.rect(67, eave - 25, 10, 3, C.ink);
    // The front: the parapet, its stripe, and the name in letters as tall as it is.
    p.rect(1, eave - 8, 114, foot - eave + 8, C.ink);
    p.rect(2, eave - 7, 112, foot - eave + 6, TIN);
    p.rect(2, eave - 1, 112, 2, RED);
    p.rect(20, eave - 15, 54, 15, C.ink);
    p.rect(21, eave - 14, 52, 13, RED);
    p.rect(21, eave - 14, 52, 1, shade(RED, 0.25));
    bigText(p, "GARAGE", 24, eave - 12, 2, C.white);
    p.rect(0, eave + 3, 116, 3, C.ink);
    p.rect(1, eave + 3, 114, 2, C.white);
    p.rect(2, eave + 6, 112, 2, "rgba(20, 16, 28, 0.25)");
    // The doors: one down, the office with its light on, and one half up on a car being seen to.
    const roller = (x: number, w: number, down: number) => {
      p.rect(x - 1, eave + 8, w + 2, foot - eave - 9, C.ink);
      p.rect(x, eave + 9, w, foot - eave - 10, "#4b4139");
      for (let y = 0; y < down; y += 3) {
        p.rect(x, eave + 9 + y, w, 3, y % 2 ? "#9fb0b6" : "#aebdc2");
        p.rect(x, eave + 11 + y, w, 1, "#7f9298");
      }
      p.rect(x, eave + 9 + down, w, 2, GILT);
    };
    roller(8, 32, 22);
    roller(76, 32, 9);
    glass.push({ x: 77, y: eave + 21, w: 30, h: 8 });
    p.rect(81, foot - 11, 22, 9, C.ink);
    p.rect(82, foot - 10, 20, 7, "#e9b73d");
    p.rect(84, foot - 13, 16, 3, "#e9b73d");
    p.rect(84, foot - 13, 16, 1, "#f6d778");
    p.rect(88, foot - 8, 8, 3, C.ink);
    for (const x of [83, 98]) p.rect(x, foot - 9, 3, 3, "#fff6d8");
    p.rect(81, foot - 4, 22, 2, "#dfebea");
    for (const x of [82, 98]) p.rect(x, foot - 2, 4, 2, C.ink);
    p.rect(47, eave + 7, 22, foot - eave - 7, C.ink);
    p.rect(48, eave + 8, 20, foot - eave - 9, RED);
    for (const [x, w] of [
      [49, 5],
      [55, 6],
      [62, 5],
    ] as const) {
      p.rect(x, eave + 16, w, w === 6 ? 14 : 9, "#ffe2a6");
      p.rect(x, eave + 16, 1, 7, C.white);
      glass.push({ x, y: eave + 16, w, h: 9 });
    }
    // Open: a board under the canopy.
    plate(p, "ÅBENT", 58, eave + 7, C.white, RED);
    p.rect(46, foot - 2, 24, 2, "#b9b2a6");
    // The fin by the corner, with the bolt on it.
    p.rect(106, eave - 26, 9, 32, C.ink);
    p.rect(107, eave - 25, 7, 30, TIN);
    p.rect(107, eave - 25, 1, 30, RED);
    p.rect(113, eave - 25, 1, 30, RED);
    p.grid(["...#", "..##", ".##.", "####", "..##", ".##.", "##..", "#..."], { "#": GILT }, 109, eave - 21);
    // Tyres, and somebody's oil.
    for (const [x, y] of [
      [2, foot - 5],
      [2, foot - 9],
      [2, foot - 13],
    ] as const) {
      p.rect(x, y, 8, 5, C.ink);
      p.rect(x + 1, y + 1, 6, 1, "#4a4a55");
    }
    cask(p, 40, foot, "#3f6f8c");
    cask(p, 70, foot, RED);
  }),
);

/** The mushroom over the pumps, after Arne Jacobsen's. Its roof is drawn over whoever stands under it. */
export const pumps = lazy(() =>
  build(56, 54, (p, glass) => {
    p.rect(12, 46, 32, 7, C.ink);
    p.rect(10, 48, 36, 4, C.ink);
    p.rect(12, 47, 32, 5, "#c9c2b4");
    p.rect(12, 47, 32, 1, C.white);
    p.rect(25, 16, 6, 32, C.ink);
    p.rect(26, 16, 4, 31, TIN);
    p.rect(26, 16, 1, 31, C.white);
    for (const x of [15, 34]) {
      p.rect(x, 29, 8, 20, C.ink);
      p.rect(x + 1, 30, 6, 18, RED);
      p.rect(x + 1, 37, 6, 2, C.white);
      p.rect(x + 2, 32, 4, 3, "#fff3cf");
      glass.push({ x: x + 2, y: 32, w: 4, h: 3 });
      p.disc(x + 4, 26, 4, C.ink);
      p.disc(x + 4, 26, 3, C.white);
      p.rect(x + 1, 27, 7, 1, RED);
      p.rect(x + 2, 28, 5, 1, RED);
      p.rect(x === 15 ? x - 2 : x + 8, 36, 2, 8, C.ink);
    }
    for (let y = 0; y < 17; y++) {
      const half = Math.round(27 * Math.sqrt(1 - ((y - 8) / 8.6) ** 2));
      p.rect(28 - half, y, half * 2, 1, C.ink);
      if (half < 3) continue;
      const color = y > 12 ? RED : y > 11 ? "#d9d3c6" : y < 5 ? C.white : TIN;
      p.rect(28 - half + 1, y, half * 2 - 2, 1, color);
    }
    p.rect(17, 4, 18, 1, "#e0dacd");
    p.rect(14, 7, 24, 1, "#e0dacd");
  }),
);

// MARK: What stands in the streets

/** A café's table under its parasol. */
export const cafeTable = cached(
  (color: string) => color,
  (color: string) =>
    bake(36, 40, (p) => {
      cast(p, 11, 37, 14);
      p.rect(17, 12, 2, 24, C.ink);
      p.px(17, 14, C.woodLight);
      p.rect(10, 27, 16, 4, C.ink);
      p.rect(9, 28, 18, 2, C.ink);
      p.rect(10, 27, 16, 2, C.white);
      p.rect(10, 29, 16, 1, "#cfcabf");
      p.rect(12, 25, 3, 2, C.white);
      p.px(13, 25, "#5a3826");
      p.rect(21, 24, 2, 3, "#e8b84a");
      p.rect(14, 36, 8, 2, C.ink);
      // Eight panels, white and the café's colour.
      for (let j = 0; j < 12; j++) {
        const half = Math.round(17 * Math.sqrt(Math.min(1, (j + 1) / 11)));
        for (let i = -half; i < half; i++) {
          const t = i / Math.max(1, half);
          const panel = Math.floor((t + 1) * 2.999);
          p.px(18 + i, 1 + j, panel % 2 ? C.white : j > 8 ? shade(color, -0.14) : color);
        }
        p.px(18 - half - 1, 1 + j, C.ink);
        p.px(18 + half, 1 + j, C.ink);
      }
      p.rect(1, 13, 34, 1, C.ink);
      for (let x = 2; x < 34; x += 4) p.rect(x, 13, 2, 1, color);
      p.rect(17, 0, 2, 2, C.ink);
    }),
);

/** A café's wooden chair, seen from the front. */
export const cafeChair = lazy(() =>
  bake(16, 18, (p) => {
    p.rect(3, 16, 10, 2, C.shadow);
    p.rect(3, 2, 10, 8, C.ink);
    p.rect(4, 3, 8, 6, C.woodLight);
    p.rect(6, 4, 1, 5, C.wood);
    p.rect(9, 4, 1, 5, C.wood);
    p.rect(3, 9, 10, 4, C.ink);
    p.rect(4, 10, 8, 2, C.wood);
    for (const x of [3, 11]) p.rect(x, 12, 2, 5, C.ink);
  }),
);

/** A market stall two tiles wide under a striped awning, `goods` on its slope. */
function stall(stripes: readonly [string, string], goods: (p: Pen) => void): ThingArt {
  return still(36, 38, (p) => {
    cast(p, 2, 36, 32);
    for (const x of [3, 31]) p.rect(x, 10, 2, 26, C.ink);
    p.rect(5, 13, 26, 9, "#4d3b30");
    awning(p, 1, 3, 34, stripes, 8);
    p.rect(2, 21, 32, 15, C.ink);
    p.rect(3, 22, 30, 8, C.woodLight);
    boards(C.wood)(p, 3, 30, 30, 5);
    goods(p);
  });
}

const TABBY: Record<"ginger" | "grey", readonly [string, string, string]> = {
  ginger: ["#d78b45", "#93512e", "#fff0d1"],
  grey: ["#8f939c", "#5f636e", "#dfe2e6"],
};
/** A cat curled up, its tail round it: `beat` lifts its ear now and then. */
function cat(p: Pen, x: number, y: number, kind: keyof typeof TABBY, ear: boolean): void {
  const [fur, dark, pale] = TABBY[kind];
  p.rect(x + 1, y + 3, 11, 6, C.ink);
  p.rect(x, y + 4, 13, 4, C.ink);
  p.rect(x + 1, y + 4, 11, 4, fur);
  p.rect(x + 4, y + 3, 7, 1, fur);
  p.rect(x + 6, y + 4, 1, 2, dark);
  p.rect(x + 9, y + 4, 1, 2, dark);
  p.rect(x + 3, y + 7, 9, 1, dark);
  // The head on its paws.
  p.rect(x, y + 1, 7, 6, C.ink);
  p.rect(x + 1, y + 2, 5, 4, fur);
  p.px(x + 1, y + (ear ? 0 : 1), fur);
  p.px(x + 5, y + 1, fur);
  p.rect(x + 2, y + 5, 3, 1, pale);
  p.px(x + 2, y + 4, C.ink);
  p.px(x + 4, y + 4, C.ink);
}

/** One of the long table's benches with whatever is on the near half of the table. */
function longBench(p: Pen, w: number, y: number): void {
  p.rect(1, y, w - 2, 5, C.ink);
  p.rect(2, y + 1, w - 4, 2, C.wood);
  p.rect(2, y + 3, w - 4, 1, C.woodDark);
  for (const x of [3, w - 6]) p.rect(x, y + 5, 3, 3, C.ink);
}

const herbBed = (rows: readonly string[]): ThingArt =>
  still(50, 20, (p) => {
    p.rect(1, 6, 48, 13, C.ink);
    boards("#6d4a35", true, 4)(p, 2, 12, 46, 6);
    p.rect(2, 7, 46, 6, "#4a3527");
    for (let x = 3; x < 46; x += 5) {
      const c = rows[((x - 3) / 5) % rows.length]!;
      p.rect(x, 4, 4, 7, C.leafDark);
      p.rect(x, 3, 3, 5, C.leaf);
      p.rect(x + 1, 2, 2, 2, c);
      p.px(x + 3, 4, c);
      p.px(x, 6, C.leafLight);
    }
  });

/** The harbour's flag by day, then vimplen, four pictures of each. */
const flags: readonly (() => Baked)[] = Array.from({ length: 8 }, (_, n) =>
  lazy(() => ({ canvas: harbourFlag(n % 4, n < 4), glass: [] })),
);

/** Everything in the old town and on its quay with an id of its own. */
export const OLD_TOWN_ART: Readonly<Record<string, ThingArt>> = {
  "old-town.bell-rope": still(14, 30, (p) => {
    cast(p, 3, 28, 9);
    p.rect(3, 6, 3, 23, C.ink);
    p.rect(4, 7, 1, 21, "#8f6540");
    p.rect(2, 4, 10, 4, C.ink);
    p.rect(3, 5, 8, 2, "#8f6540");
    p.rect(9, 0, 1, 22, "#d8c49a");
    for (let y = 13; y < 21; y++) p.rect(8, y, 3, 1, y % 4 < 2 ? "#c8352c" : C.white);
    p.rect(8, 21, 3, 3, "#c8352c");
  }),
  "old-town.pillory": still(22, 32, (p) => {
    cast(p, 3, 30, 16);
    p.rect(9, 1, 4, 30, C.ink);
    p.rect(10, 2, 2, 28, "#8f6540");
    p.rect(1, 6, 20, 9, C.ink);
    boards(C.wood, true, 4)(p, 2, 7, 18, 7);
    p.rect(2, 10, 18, 1, C.ink);
    p.disc(11, 10, 2, C.ink);
    for (const x of [5, 17]) p.rect(x - 1, 9, 3, 3, C.ink);
    p.rect(2, 17, 18, 8, C.ink);
    p.rect(3, 18, 16, 6, C.white);
    p.rect(5, 19, 12, 1, "#c8352c");
    p.rect(5, 21, 9, 1, "#c8352c");
  }),
  // The sow and her piglets on their stone, in a round basin.
  "old-town.pigs": still(
    50,
    48,
    (p) => {
      const ring = (y: number, rx: number, ry: number, c: string) => {
        for (let j = -ry; j <= ry; j++) {
          const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2));
          p.rect(25 - half, y + j, half * 2, 1, c);
        }
      };
      ring(33, 25, 14, C.shadow);
      // The basin: its side, its rim, and the water standing in it.
      ring(32, 24, 13, C.ink);
      ring(31, 23, 13, "#8f8a84");
      ring(28, 24, 14, C.ink);
      ring(28, 23, 13, "#c0b9ad");
      ring(28, 23, 12, "#d3ccc0");
      ring(28, 20, 10, "#8f8a84");
      ring(29, 19, 9, C.waterDark);
      ring(30, 18, 8, C.water);
      for (const [x, y, w] of [
        [9, 29, 5],
        [35, 32, 6],
        [14, 34, 4],
        [27, 36, 6],
        [37, 26, 4],
      ] as const)
        p.rect(x, y, w, 1, C.waterLight);
      p.rect(15, 22, 21, 9, C.ink);
      p.rect(16, 22, 19, 8, "#a39d92");
      p.rect(16, 22, 19, 2, "#c9c2b4");
      const [bronze, light, dark] = ["#6a8a7a", "#93b3a2", "#48635a"];
      // The sow, side on: a long back, a belly, and the head she lets everybody stroke.
      p.rect(17, 7, 17, 13, C.ink);
      p.rect(15, 9, 21, 9, C.ink);
      p.rect(18, 8, 15, 11, bronze);
      p.rect(16, 10, 19, 7, bronze);
      p.rect(18, 8, 14, 2, light);
      p.rect(17, 16, 17, 2, dark);
      for (const x of [18, 22, 28, 32]) {
        p.rect(x, 18, 3, 5, C.ink);
        p.rect(x + 1, 18, 1, 4, dark);
      }
      p.rect(8, 9, 10, 9, C.ink);
      p.rect(9, 10, 8, 7, bronze);
      p.rect(9, 10, 6, 1, light);
      p.rect(13, 6, 4, 5, C.ink);
      p.rect(14, 7, 2, 4, dark);
      p.rect(6, 12, 4, 5, C.ink);
      p.rect(7, 13, 3, 3, GILT);
      p.px(7, 14, "#8a5f1c");
      p.px(11, 12, C.ink);
      for (const [x, y] of [
        [36, 8],
        [37, 9],
        [36, 10],
      ] as const)
        p.px(x, y, C.ink);
      // Her piglets, one under her and two on the rim.
      for (const [x, y] of [
        [24, 17],
        [40, 26],
        [2, 27],
      ] as const) {
        p.rect(x, y, 9, 6, C.ink);
        p.rect(x + 1, y + 1, 7, 4, bronze);
        p.rect(x + 1, y + 1, 6, 1, light);
        p.rect(x + 1, y - 1, 2, 2, C.ink);
        p.px(x, y + 3, "#d98f7a");
        p.px(x + 2, y + 2, C.ink);
      }
    },
    { dy: -1, sort: -8 },
  ),
  "old-town.fruit": stall(["#c8352c", C.white], (p) => {
    ["#d8392f", "#e8b84a", "#7faf3e", "#8a4f8f", "#e2743a"].forEach((c, i) => {
      p.rect(3 + i * 6, 23, 6, 6, C.woodDark);
      for (const [dx, dy] of [
        [1, 1],
        [3, 1],
        [1, 3],
        [3, 3],
      ] as const) {
        p.rect(3 + i * 6 + dx, 23 + dy, 2, 2, c);
        p.px(3 + i * 6 + dx, 23 + dy, shade(c, 0.35));
      }
    });
  }),
  "old-town.flowers": stall(["#4f8f5a", C.white], (p) => {
    for (let i = 0; i < 7; i++) {
      const c = ["#e46a9c", C.white, "#e8c14a", "#d8392f", "#8a78b8"][i % 5]!;
      p.rect(4 + i * 4, 25, 3, 5, i % 2 ? "#8a93a1" : "#5d6470");
      p.rect(4 + i * 4, 21, 3, 4, C.leaf);
      p.rect(3 + i * 4, 20, 2, 2, c);
      p.rect(6 + i * 4, 21, 2, 2, c);
      p.px(5 + i * 4, 19, c);
    }
  }),
  "old-town.organ": still(26, 32, (p) => {
    cast(p, 2, 30, 22);
    p.rect(3, 3, 20, 22, C.ink);
    p.rect(4, 4, 18, 20, "#b8302a");
    p.rect(1, 1, 24, 4, C.ink);
    p.rect(2, 2, 22, 2, GILT);
    p.rect(6, 7, 14, 9, C.ink);
    for (const [i, h] of [6, 7, 8, 8, 7, 6].entries()) p.rect(7 + i * 2, 16 - h, 1, h, GILT);
    p.rect(4, 18, 18, 1, GILT);
    p.rect(8, 20, 10, 3, "#3f78ad");
    // The crank, the coin box, the wheels.
    p.rect(23, 14, 3, 1, C.ink);
    p.rect(25, 11, 1, 4, C.ink);
    for (const x of [7, 19]) {
      p.disc(x, 27, 4, C.ink);
      p.disc(x, 27, 3, "#c8352c");
      p.rect(x - 1, 26, 3, 3, GILT);
      p.px(x, 27, C.ink);
      for (const [dx, dy] of [
        [-2, -2],
        [2, -2],
        [-2, 2],
        [2, 2],
      ] as const)
        p.px(x + dx, 27 + dy, GILT);
    }
  }),
  "old-town.handcart": still(28, 24, (p) => {
    cast(p, 3, 22, 22);
    for (let k = 0; k < 9; k++) p.rect(k, 15 - Math.floor(k / 3), 2, 2, C.ink);
    p.rect(7, 8, 19, 9, C.ink);
    boards("#4f86ad", true, 3)(p, 8, 10, 17, 6);
    for (const [x, y] of [
      [9, 5],
      [15, 4],
      [20, 5],
      [12, 1],
    ] as const) {
      p.rect(x - 1, y - 1, 7, 6, C.ink);
      p.rect(x, y, 5, 4, "#e8c14a");
      p.rect(x, y, 5, 1, "#f6df8f");
    }
    p.disc(17, 17, 5, C.ink);
    p.disc(17, 17, 4, C.woodLight);
    p.rect(13, 17, 9, 1, C.woodDark);
    p.rect(17, 13, 1, 9, C.woodDark);
    for (let k = -3; k <= 3; k++) {
      p.px(17 + k, 17 + k, C.woodDark);
      p.px(17 + k, 17 - k, C.woodDark);
    }
    p.rect(16, 16, 3, 3, C.ink);
  }),
  "old-town.ginger-cat": changing(
    14,
    11,
    (_way, beat) => (beat % 9 === 0 ? 1 : 0),
    (p, _glass, ear) => {
      cast(p, 0, 9, 14);
      cat(p, 0, 0, "ginger", ear === 1);
    },
  ),
  "old-town.grey-cat": changing(
    20,
    26,
    (_way, beat) => (beat % 7 === 0 ? 1 : 0),
    (p, _glass, ear) => {
      // The widow's rocking chair. The cat has it.
      p.rect(2, 1, 16, 14, C.ink);
      p.rect(3, 2, 14, 12, "#4f8f80");
      for (const x of [6, 9, 12]) p.rect(x, 3, 1, 10, "#3c7266");
      p.rect(1, 14, 18, 6, C.ink);
      p.rect(2, 15, 16, 4, "#b8302a");
      p.rect(0, 23, 20, 2, C.ink);
      for (const x of [3, 15]) p.rect(x, 19, 2, 5, C.ink);
      cat(p, 3, 7, "grey", ear === 1);
    },
  ),
  // Down across the street until somebody lifts it (`thing-shows.ts` turns the arm).
  "old-town.barrier": still(12, 20, (p) => {
    cast(p, 2, 18, 9);
    p.rect(3, 3, 6, 16, C.ink);
    p.rect(4, 4, 4, 14, "#8f6540");
    p.rect(4, 4, 1, 14, "#b98a5c");
    p.rect(2, 2, 8, 3, C.ink);
    p.rect(3, 3, 6, 1, C.white);
  }),
  // The bench behind the long table; the table and the bench before it are the other half's.
  "old-town.table-north": still(48, 9, (p) => longBench(p, 48, 0), { dy: -6, lies: true }),
  "old-town.table-south": still(
    50,
    32,
    (p) => {
      p.rect(1, 6, 48, 12, C.ink);
      boards("#a26a3e", true, 4)(p, 2, 7, 46, 8);
      p.rect(2, 15, 46, 2, "#6d4a35");
      for (const x of [6, 40]) p.rect(x, 17, 4, 5, C.ink);
      // Four mugs with a head on.
      for (const x of [7, 17, 28, 39]) {
        p.rect(x, 5, 5, 6, C.ink);
        p.rect(x + 1, 6, 3, 4, "#e0a63a");
        p.rect(x + 1, 5, 3, 2, C.white);
      }
      p.rect(23, 9, 3, 2, C.woodLight);
      p.g.drawImage(
        bake(48, 9, (q) => longBench(q, 48, 0)),
        1,
        22,
      );
    },
    { dy: 1, sort: -13 },
  ),
  "old-town.herbs-north": herbBed(["#8a78b8", "#b7cf6a", C.white]),
  "old-town.herbs-south": herbBed(["#a78ac8", "#e8c14a", "#a78ac8"]),
  "old-town.well": still(24, 32, (p) => {
    cast(p, 2, 29, 20);
    // The bow over it, the roller and the bucket.
    for (const x of [3, 19]) p.rect(x, 2, 2, 20, C.ink);
    p.rect(3, 1, 18, 3, C.ink);
    p.rect(4, 2, 16, 1, "#8f6540");
    p.rect(11, 4, 1, 7, "#d8c49a");
    p.rect(9, 10, 6, 6, C.ink);
    p.rect(10, 11, 4, 4, C.wood);
    p.rect(2, 16, 20, 13, C.ink);
    p.rect(1, 18, 22, 10, C.ink);
    p.rect(4, 17, 16, 4, "#1f1b26");
    fieldstone(STONE)(p, 2, 21, 20, 7);
    p.rect(2, 20, 20, 1, "#c9c2b4");
  }),
  // The friars' washing, on a line to the Gatekeeper's wall. One sock.
  "old-town.washing": still(50, 34, (p) => {
    p.rect(23, 1, 4, 32, C.ink);
    p.rect(24, 2, 2, 30, "#8f6540");
    cast(p, 21, 32, 8);
    for (let x = 0; x < 50; x++) p.px(x, 4 + Math.round(Math.abs(Math.sin((x / 25) * Math.PI)) * 3), C.ink);
    for (const [x, w, h, c] of [
      [2, 7, 11, "#8a6a48"],
      [11, 5, 8, C.white],
      [18, 3, 5, "#4f8f5a"],
      [29, 8, 12, "#8a6a48"],
      [39, 8, 8, "#cfe0ea"],
    ] as const) {
      const y = 5 + Math.round(Math.abs(Math.sin(((x + w / 2) / 25) * Math.PI)) * 3);
      p.rect(x, y, w, h, C.ink);
      p.rect(x + 1, y, w - 2, h - 1, c);
      p.rect(x + w - 2, y, 1, h - 1, shade(c, -0.15));
    }
  }),
  "old-town.coffee": drawnBy(coffeeStall),
  "old-town.fish": drawnBy(fishStall),
  "old-town.crates": drawnBy(fishCrates),
  "old-town.crane": drawnBy(crane, { dx: -13, dy: 1 }),
  "old-town.barrels": drawnBy(barrels),
  "old-town.pots": drawnBy(lobsterPots),
  "old-town.pots-east": drawnBy(lobsterPots),
  "old-town.nets-west": drawnBy(nets),
  "old-town.nets-east": drawnBy(nets),
  "old-town.smokehouse": drawnBy(smokehouse),
  // On the forecourt, its roof over whoever stands or parks behind it.
  "old-town.pumps": drawnBy(pumps, { dy: 1 }),
  // At rest, or in one of the five places of its swing (`wayOf` in thing-shows.ts).
  "old-town.fog-bell": { draw: (way) => ({ canvas: fogBell(way ? way - 3 : 0), glass: [] }) },
  "old-town.flagpole": {
    draw: (way, beat) => flags[(way ? 4 : 0) + (beat % 4)]!(),
    dx: 11,
  },
};
