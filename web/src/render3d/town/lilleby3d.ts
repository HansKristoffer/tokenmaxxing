/**
 * Lille By (`core/src/districts/lille-by.ts`) in 3D: a village in June, with a whitewashed church, a pond, a kro and a
 * haveforening round the corner. This file says where everything stands; the models are in `lilleby3d-houses.ts`,
 * `lilleby3d-green.ts` and `lilleby3d-gardens.ts`, and what moves when somebody uses it in `lilleby3d-uses.ts`. The
 * ground, the pond and the paths are the town's own.
 */
import { LILLE_BY } from "@tokenmaxxing/core/districts/lille-by.ts";
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { Model, seeded, type V3 } from "../kit/kit.ts";
import { type PlantKind, plant } from "./foliage3d.ts";
import * as gardens from "./lilleby3d-gardens.ts";
import * as green from "./lilleby3d-green.ts";
import * as houses from "./lilleby3d-houses.ts";
import { dyke, isFull, stakit } from "./lilleby3d-shapes.ts";
import {
  COOP,
  DUCK_HOUSE,
  DUNG,
  FLAG,
  GOAL_AT,
  KRO,
  LilleByUses,
  type Place,
  POST,
  pondLevel,
  STALL,
  STUMP,
  TRAMPOLINE,
  VAN,
} from "./lilleby3d-uses.ts";
import type { BuildQuarter, Quarter3d, QuarterCtx } from "./quarter3d.ts";

const QUARTER = Math.PI / 2;
function placer(ctx: QuarterCtx, into: THREE.Object3D): Place {
  return (o, x, y, turn = 0, up = 0) => {
    const [wx, wz] = ctx.toWorld(x - 0.5, y - 0.5);
    o.position.set(wx, up, wz);
    o.rotation.y = turn;
    if (o.parent !== into) into.add(o);
    return o;
  };
}

/** The ground's own character on (x, y), or "" where a thing stands on it. */
const groundAt = (() => {
  const tiles = new Map<string, string>();
  for (const { ch, box } of LILLE_BY.ground)
    for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) tiles.set(`${x},${y}`, ch);
  for (const t of LILLE_BY.things)
    for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) tiles.delete(`${x},${y}`);
  return (x: number, y: number): string => tiles.get(`${x},${y}`) ?? "";
})();

interface Run {
  x: number;
  y: number;
  /** Tiles, along x or along y. */
  long: number;
  isAcross: boolean;
}
/** The straight runs of `ch`, as long as `same` holds from tile to tile: along x first, what is left along y. */
function runsOf(ch: string, same: (x: number, y: number) => unknown = () => true): Run[] {
  const [x0, y0, x1, y1] = LILLE_BY.box;
  const out: Run[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ] as const) {
    const laid = new Set<string>();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (groundAt(x, y) !== ch || laid.has(`${x},${y}`)) continue;
        let long = 0;
        for (let at: [number, number] = [x, y]; ; at = [x + dx * long, y + dy * long]) {
          if (groundAt(...at) !== ch || same(...at) !== same(x, y)) break;
          laid.add(at.join(","));
          long++;
        }
        // A tile alone is part of a run the other way, unless it is alone there too.
        const isCrossed = groundAt(x + dy, y + dx) === ch || groundAt(x - dy, y - dx) === ch;
        if (long > 1 || (dx && !isCrossed)) out.push({ x, y, long, isAcross: dx === 1 });
      }
  }
  return out;
}

const HEDGE = "^";
const DYKE = "▦";
/** Where the allotments begin, and the hedge between the two of them, which one looks over. */
const GARDENS_X = 66;
const BETWEEN_Y = -8;
/** How high a hedge is: over one's head round the gardens, waist high on the camera's side. */
function hedgeHigh(x: number, y: number): number {
  const [, , x1, y1] = LILLE_BY.box;
  if (x < x1 && (x === GARDENS_X || y === BETWEEN_Y - 4)) return 0.98;
  if (x < x1 && x > GARDENS_X && y === BETWEEN_Y) return 0.5;
  return y === y1 || x === x1 ? 0.6 : 0.72;
}
/** How high the plant is, and over how many tiles one of them is stretched: leaves are what a hedge costs. */
const PLANT_HIGH = 0.52;
const STRETCH = 1.35;

function hedges(place: Place): void {
  for (const { x, y, long, isAcross } of runsOf(HEDGE, hedgeHigh)) {
    const high = hedgeHigh(x, y);
    const at = (along: number): [number, number] => (isAcross ? [x + along, y + 0.5] : [x + 0.5, y + along]);
    if (!isFull()) {
      const m = new Model();
      m.box([long, high - 0.06, 0.62], "#41693a", [0, 0, 0], 0);
      m.box([long - 0.06, 0.08, 0.56], "#7d9848", [0, high - 0.08, 0], 0);
      place(m, ...at(long / 2), isAcross ? 0 : QUARTER);
      continue;
    }
    const n = Math.max(1, Math.round(long / STRETCH));
    for (let i = 0; i < n; i++) {
      const p = plant("clipped", x * 3 + y + i);
      p.scale.set((long / n) * 1.02, high / PLANT_HIGH, 1.25);
      place(p, ...at(((i + 0.5) / n) * long), isAcross ? 0 : QUARTER);
    }
  }
}

function dykes(place: Place): void {
  // In lengths of two tiles, so that no two are alike. Medium's is one wall.
  for (const { x, y, long, isAcross } of runsOf(DYKE))
    for (let from = 0, len = 0; from < long; from += len) {
      len = isFull() ? Math.min(2, long - from) : long;
      const m = new Model();
      dyke(m, len, x * 7 + y + from);
      const along = from + len / 2;
      place(m, isAcross ? x + along : x + 0.5, isAcross ? y + 0.5 : y + along, isAcross ? 0 : QUARTER);
    }
}

function fence(place: Place, x: number, y: number, len: number, high: number, turn = 0): void {
  const m = new Model();
  stakit(m, len, high, 0.18);
  place(m, x, y, turn);
}

/** Medium's tree, in a third of the town's triangles: a trunk and a few lobes, turning and gone with the season. */
function leanTree(seed: number, size: number, look: SeasonLook): Model {
  const m = new Model();
  const rnd = seeded(seed);
  m.cyl(0.09 * size, 1.05 * size, C.trunk, [0, 0, 0], 0.06 * size, 5);
  const green = ["#57a858", "#89bd58", "#398d59"];
  const turned = ["#f08a3c", "#f5c842", "#d96d2a"];
  for (let i = 0; i < 4; i++) {
    const [gone, late, a] = [rnd(), rnd(), i * 2.1 + rnd()];
    if (gone * 0.94 + 0.03 >= look.leaf) continue;
    const color = (look.turn > late ? turned : green)[i % 3]!;
    const [r, out] = i ? [0.33, 0.36] : [0.5, 0];
    const at: V3 = [
      Math.cos(a) * out * size,
      (1.3 + (i ? rnd() * 0.45 : 0.1)) * size,
      Math.sin(a) * out * size,
    ];
    m.ball(r * size, color, at, [1.05, 0.85, 1.05], 7);
  }
  return m;
}

function growing(ctx: QuarterCtx, place: Place): void {
  const tree = (kind: "beech" | "birch", x: number, y: number, seed: number, size: number) => {
    // Medium has two of the three: a tree is its dearest model.
    if (isFull()) place(plant(kind, seed, size), x, y);
    else if (kind === "beech") place(leanTree(seed, size, ctx.look), x, y);
    ctx.shade(...ctx.toWorld(x - 0.5, y - 0.5), size * 0.9);
  };
  tree("beech", 58.5, -16.4, 7, 1.35);
  tree("birch", 58.6, -14.6, 4, 1.05);
  // The village lime: young yet.
  tree("beech", 57.5, -6.5, 12, 0.72);
  if (!isFull()) return;
  const low: readonly (readonly [PlantKind, number, number, number, number])[] = [
    ["bloom", 60.4, -8.4, 4, 0.7],
    ["bloom", 64.6, -3.5, 8, 0.7],
    ["bloom", 71.5, -14.9, 3, 1],
    ["bloom", 71.5, -16, 13, 1.1],
    ["bloom", 67.3, -4.6, 2, 0.55],
    ["bloom", 69.8, -7.2, 9, 0.55],
    ["bed", 68.7, -8.35, 3, 0.8],
    ["bed", 49.5, -13.7, 3, 0.7],
  ];
  for (const [kind, x, y, seed, size] of low) place(plant(kind, seed, size), x, y);
}

function churchyard(place: Place, isWinter: boolean): void {
  place(houses.churchGate(), 53.5, -9.5);
  place(houses.graves(2.9, 2, 5, isWinter), 50.5, -11);
  place(houses.graves(1.95, 2, 9, isWinter), 56, -11);
  dykes(place);
}

function shopAndHuts(place: Place): void {
  place(houses.baker(), 69, -14.12);
  place(houses.hut({ color: "#4f8fb0", roof: "#4b4a50", name: "Lige til øllet" }), 68, -9.75);
  place(houses.hut({ color: "#e3b04b", roof: "#7c4a3c", name: "Villa Vov" }), 68, -5.75);
  place(houses.glasshouse(), 67, -1);
}

/** The bicycles nobody uses: by the kro, and against the dyke. */
function bicycles(place: Place): void {
  if (!isFull()) return;
  place(green.bike("#2f6d8c", true), 66.3, -14.35, 0.06).rotation.x = -0.14;
  place(green.bike("#26262c"), 58.55, -14.1, QUARTER * 0.96);
}

function village(
  place: Place,
  root: Model,
  world: (x: number, y: number, up: number) => THREE.Vector3,
  look: SeasonLook,
): void {
  place(green.longTable(), 61.5, -11.5);
  for (const y of [-12.36, -10.64]) place(green.bench(3), 61.5, y);
  place(green.parasol(), 65.35, -11.6);
  place(green.cargoBike(), 66.5, -12.5, -0.35);
  bicycles(place);
  place(green.flagpole(), FLAG[0], FLAG[1]);
  for (const [i, s] of MEETING_STONES.entries()) place(green.meetingStone(i), s.x + 0.5, s.y + 0.5, i);
  place(green.reunionStone(), 58.5, -12.5, 0.2);
  place(green.pondBench(), 61, -9.5);
  place(green.feeder(), 65.5, -6.5, 0.25);
  place(green.duckHouse(), ...DUCK_HOUSE, pondLevel());
  place(green.stall(green.goodsOf(look)), ...STALL);
  place(green.noticeBoard(), 59.5, -4.4, 0.2);
  place(green.postBox(), ...POST);
  place(green.busStop(), 65, 1.5);
  place(green.van(), ...VAN);
  place(green.goal(), ...GOAL_AT);
  for (const [x, y] of LILLE_BY.posts ?? [])
    place(green.granitePost(), x + (x < 50 ? 0.2 : 0), y - (y > 0 ? 0.25 : 0));
  place(green.townSign(), 51.2, -6.55, -QUARTER);
  place(green.townSign(), 59.35, 1.5);
  // Paper flags from the pole to the kro's eaves, over the table.
  const pole = world(FLAG[0], FLAG[1], 2.75);
  green.guirlande(root, pole, world(65.6, -13.85, 1.72), 0.32);
  green.guirlande(root, pole, world(59.5, -13.85, 1.72), 0.12);
}

function farmAndGardens(place: Place, isWinter: boolean): void {
  place(gardens.dungHeap(), ...DUNG);
  place(gardens.henHouse(), ...COOP);
  place(gardens.churn(), 52.35, -3.6);
  if (isFull()) place(gardens.churn(), 52.6, -3.35);
  fence(place, 56, -2.72, 3.9, 0.46);
  fence(place, 58.3, -0.9, 3.4, 0.46, QUARTER);
  place(gardens.gardenArch(), 71.5, -12.5);
  place(gardens.radio(), 70.4, -10.45);
  place(gardens.stump(), ...STUMP);
  place(gardens.deckChair("#c8452e"), 69.4, -9.4, 0.9);
  place(gardens.pennant(2.4), 69.7, -8.35);
  place(gardens.pennant(2.2), 69.7, -6.75);
  place(gardens.grill(), 69.5, -5.9);
  place(gardens.trampoline(), ...TRAMPOLINE);
  if (!isWinter) place(gardens.sunflowers(), 67.35, -3.5, 0.2);
  place(gardens.kitchenGarden(isWinter), 70, 0);
  // The gardens' own fence, all along the lane but for the gates. The radio and the gnome stand behind it.
  for (const [y, len] of [
    [-10.5, 1],
    [-8.5, 1],
    [-6.5, 1],
    [-4, 2],
  ] as const)
    fence(place, 70.78, y, len, 0.4, QUARTER);
}

const MEETING_STONES = LILLE_BY.things.filter((t) => t.name === "the meeting stone");
const LIME = LILLE_BY.things.find((t) => t.id === "lille-by.lime")!;

/** Ground nothing grows on, in tiles: under the houses and whatever stands flat on the lawn. */
const BARE = [
  "tower",
  "church",
  "porch",
  "graves-west",
  "graves-east",
  "kro",
  "baker",
  "farm",
  "hut-1",
  "hut-2",
  "glasshouse",
  "beds",
  "trampoline",
];

function seats({ toWorld }: QuarterCtx): Quarter3d["seats"] {
  const benches = (id: string, y: number, turn: number) => {
    const t = LILLE_BY.things.find((b) => b.id === `lille-by.${id}`)!;
    return Array.from({ length: t.w }, (_, i) => ({ at: toWorld(t.x + i, t.y), y, turn }));
  };
  return [
    // Both looking in over the table.
    ...benches("bench-north", 0.34, 0),
    ...benches("bench-south", 0.34, Math.PI),
    ...benches("bench-pond", 0.35, 0),
    // In a ring, looking at the lime: that is what a bystævne is.
    ...MEETING_STONES.map((s) => ({
      at: toWorld(s.x, s.y),
      y: 0.3,
      turn: Math.atan2(LIME.x - s.x, LIME.y - s.y),
    })),
  ];
}

/**
 * The village, a piece at a time: `quarter` is handed over empty, and is whole once each of `parts` has run, in any
 * order. A part is a plot's worth, for whoever builds the town to spread over frames.
 */
export function lilleByInParts(ctx: QuarterCtx): { quarter: Quarter3d; parts: readonly (() => void)[] } {
  const root = new Model();
  root.name = LILLE_BY.id;
  const place = placer(ctx, root);
  const world = (x: number, y: number, up: number) => {
    const [wx, wz] = ctx.toWorld(x - 0.5, y - 0.5);
    return new THREE.Vector3(wx, up, wz);
  };
  for (const id of BARE) {
    const t = LILLE_BY.things.find((x) => x.id === `lille-by.${id}`)!;
    const [a, b] = [world(t.x, t.y, 0), world(t.x + t.w, t.y + t.h, 0)];
    ctx.footprint(a.x + 0.05, a.z + 0.05, b.x - 0.05, b.z - 0.05);
  }
  // Bare trees, and no flowers but what is in a window.
  const isWinter = ctx.look.dormant > 0.5;
  let uses: LilleByUses | null = null;
  return {
    quarter: {
      group: root,
      seats: seats(ctx),
      update: (f) => uses?.update(f),
      // Its uses are heard in `game/lilleby.ts`, for as long as the page lives.
      dispose: () => {},
    },
    parts: [
      () => void place(houses.church(), 49, -17),
      () => churchyard(place, isWinter),
      () => void place(houses.kro(), ...KRO),
      () => village(place, root, world, ctx.look),
      () => void place(houses.farmhouse(isWinter), 51.86, -2.5, QUARTER),
      () => farmAndGardens(place, isWinter),
      () => shopAndHuts(place),
      () => {
        hedges(place);
        growing(ctx, place);
      },
      () => {
        uses = new LilleByUses(place, world, root, ctx.look);
      },
    ],
  };
}

/** All of it at once. */
export const lilleBy3d: BuildQuarter = (ctx) => {
  const { quarter, parts } = lilleByInParts(ctx);
  for (const build of parts) build();
  return quarter;
};
