/**
 * What the town's maps have on them (`MapPanel.tsx`, `DriveMap.tsx`): where people want to go, the streets' names and
 * where to write them, and what a click on the map is on. Pure, from the lists the town itself is laid out by.
 */
import { BAYS, GARAGE_AT, TOWN_CAR } from "@tokenmaxxing/core/cars.ts";
import { DISTRICTS } from "@tokenmaxxing/core/district.ts";
import {
  type Box,
  CAR_PARKS,
  FIXED_SITES,
  HALL,
  HARBOUR,
  inOldTown,
  isPavement,
  LIGHT,
  ROADS,
  STREETS,
  streetAt,
} from "@tokenmaxxing/core/old-town.ts";
import { SHOPS, type ShopId } from "@tokenmaxxing/core/shoprooms.ts";
import { SQUARE, WOODS } from "@tokenmaxxing/core/town-plan.ts";

export interface Place {
  id: string;
  icon: string;
  name: string;
  /** In tiles, going on inside them. */
  x: number;
  y: number;
  /** A line about it, for its card. */
  line?: string;
}

const middle = ([x0, y0, x1, y1]: Box): { x: number; y: number } => ({
  x: (x0 + x1 + 1) / 2,
  y: (y0 + y1 + 1) / 2,
});
const DISTRICT_IS: Record<(typeof DISTRICTS)[number]["id"], { icon: string; line: string }> = {
  "lille-by": { icon: "🏡", line: "Denmark, at one tenth scale. The hygge is full size." },
  "nusantara-mini": { icon: "🛕", line: "Seventeen thousand islands, compressed. Some loss." },
};

/** The five one drives to: they stay on the rim of the round map, and come first in the big one's list. */
export const PLACES: readonly Place[] = [
  {
    id: "garage",
    icon: "🔧",
    name: "The garage",
    x: GARAGE_AT[0] + 0.5,
    y: GARAGE_AT[1] + 0.5,
    line: "Cars, paint, and an opinion about your brakes.",
  },
  {
    id: "square",
    icon: "⛲️",
    name: "The square",
    x: SQUARE.x + SQUARE.w / 2,
    y: 10,
    line: "Where everybody is when they say they are working.",
  },
  {
    id: "harbour",
    icon: "⚓️",
    name: "The harbour",
    ...middle(HARBOUR[0]!),
    line: "Coffee, fish, and boats that work on somebody's machine.",
  },
  ...DISTRICTS.map((d) => ({ id: d.id, name: d.name, ...middle(d.box), ...DISTRICT_IS[d.id] })),
];

const SHOP_ICON: Record<ShopId | "julemarked", string> = {
  clothes: "🛍",
  furniture: "🛋",
  market: "🧺",
  barber: "💈",
  pets: "🐾",
  guns: "🎯",
  natmarked: "📦",
  julemarked: "🎄",
};

/** The houses one goes into, each a pin on the big map. */
export const SIGHTS: readonly Place[] = [
  { id: "inn", icon: "🍺", name: "The Tavern", x: 14.5, y: 3, line: "Beds for anyone without a company." },
  ...Object.entries(FIXED_SITES).map(([id, s]) => ({
    id,
    icon: SHOP_ICON[id as keyof typeof SHOP_ICON],
    name: id === "julemarked" ? "Julemarked" : SHOPS[id as ShopId].name,
    x: s.x + s.w / 2,
    y: s.y + s.h / 2,
  })),
  {
    id: "hall",
    icon: "🕰",
    name: "The town hall",
    x: HALL.x + HALL.w / 2,
    y: HALL.y + HALL.h / 2,
    line: "Right twice a day, and most of the time between.",
  },
  {
    id: "light",
    icon: "🗼",
    name: "The lighthouse",
    x: LIGHT[0] + 1,
    y: LIGHT[1] + 1,
    line: "The oldest status light in town. Still green.",
  },
];

// MARK: Names on the map

export type LabelKind = "road" | "street" | "quarter" | "area";
export interface Label {
  name: string;
  kind: LabelKind;
  /** The middle of the word, tiles. */
  x: number;
  y: number;
  /** It reads upwards, along a street that runs north. */
  up: boolean;
  /** Longer than its street: written smaller. */
  tight: boolean;
}

/** Pixels high, and wide a letter, as the big map writes them. */
export const LABEL_PX: Record<LabelKind, { size: number; letter: number }> = {
  road: { size: 13, letter: 8.7 },
  street: { size: 11, letter: 6.7 },
  quarter: { size: 17, letter: 10.4 },
  area: { size: 12, letter: 7.3 },
};
const TIGHT = 0.86;

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** The ground a label covers, tiles, with `scale` pixels to a tile. */
export function labelBox(l: Label, scale: number): Rect {
  const px = LABEL_PX[l.kind];
  const k = l.tight ? TIGHT : 1;
  const [long, high] = [(l.name.length * px.letter * k) / scale, ((px.size + 1) * k) / scale];
  const [w, h] = l.up ? [high, long] : [long, high];
  return { x0: l.x - w / 2, y0: l.y - h / 2, x1: l.x + w / 2, y1: l.y + h / 2 };
}

/** Where along its street a name is tried, the middle first. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9];

/**
 * Every street's name where it covers least: along the longest piece of it, off the houses (`roofs`) and the pins, and
 * never on another name if there is anywhere else. Those with the least room to move choose first.
 */
export function layLabels(scale: number, roofs: readonly Rect[], pins: readonly Rect[]): Label[] {
  const longest = new Map<string, { box: Box; kind: LabelKind }>();
  const long = ([x0, y0, x1, y1]: Box) => Math.max(x1 - x0, y1 - y0);
  for (const [list, kind] of [
    [ROADS, "road"],
    [STREETS, "street"],
  ] as const)
    for (const { name, box } of list) {
      const was = longest.get(name);
      if (!was || long(box) > long(was.box)) longest.set(name, { box, kind });
    }
  const laid: Label[] = [
    ...DISTRICTS.map((d): Label => ({
      name: d.name,
      kind: "quarter",
      ...middle(d.box),
      up: false,
      tight: false,
    })),
    { name: "The woods", kind: "area", x: WOODS.x, y: WOODS.y - 4, up: false, tight: false },
  ];
  const spare = ([name, { box, kind }]: [string, { box: Box; kind: LabelKind }]) =>
    long(box) + 1 - (name.length * LABEL_PX[kind].letter) / scale;
  const streets = [...longest].sort((a, b) => spare(a) - spare(b));
  for (const [name, { box, kind }] of streets) {
    const [x0, y0, x1, y1] = box;
    const up = y1 - y0 > x1 - x0;
    const room = up ? y1 - y0 + 1 : x1 - x0 + 1;
    const tight = (name.length * LABEL_PX[kind].letter) / scale > room;
    let best: Label | null = null;
    let least = Infinity;
    for (const [i, k] of ALONG.entries()) {
      const label: Label = {
        name,
        kind,
        x: up ? (x0 + x1 + 1) / 2 : x0 + (x1 - x0 + 1) * k,
        y: up ? y0 + (y1 - y0 + 1) * k : (y0 + y1 + 1) / 2,
        up,
        tight,
      };
      const at = labelBox(label, scale);
      const sum = (rects: Iterable<Rect>) => [...rects].reduce((s, r) => s + overlap(at, r), 0);
      const cover = sum(laid.map((l) => labelBox(l, scale))) * 6 + sum(pins) * 3 + sum(roofs) + i * 0.01;
      if (cover < least) [best, least] = [label, cover];
    }
    if (best) laid.push(best);
  }
  return laid;
}

// MARK: What is where

/** The road a pavement runs along. */
const roadBeside = (tx: number, ty: number): string | undefined =>
  isPavement(tx, ty)
    ? ROADS.find(({ box: [x0, y0, x1, y1] }) => tx >= x0 - 1 && ty >= y0 - 1 && tx <= x1 + 1 && ty <= y1 + 1)
        ?.name
    : undefined;

/** What (x, y) is called: the street, else the quarter, else roughly where in town. */
export function whereabouts(x: number, y: number): string {
  const [tx, ty] = [Math.floor(x), Math.floor(y)];
  const district = DISTRICTS.find(({ box }) => tx >= box[0] && ty >= box[1] && tx <= box[2] && ty <= box[3]);
  const street = streetAt(tx, ty) ?? district?.name ?? roadBeside(tx, ty);
  if (street) return street;
  if (Math.hypot(x - WOODS.x, y - WOODS.y) < WOODS.rx) return "the woods";
  if (tx >= SQUARE.x && ty >= SQUARE.y && tx < SQUARE.x + SQUARE.w && ty < SQUARE.y + SQUARE.h)
    return "the square";
  return inOldTown(tx, ty) ? "the old town" : "the grass";
}

/** The same, with the little word before it: "on Coast Road", "in the Harbour car park". */
export function standsAt(x: number, y: number): string {
  const name = whereabouts(x, y);
  if (CAR_PARKS.some((p) => p.name === name)) return `in ${named(name)}`;
  const isIn = name.startsWith("the ") ? /woods|town/.test(name) : DISTRICTS.some((d) => d.name === name);
  return `${isIn ? "in" : "on"} ${name}`;
}

/** A road by its name, a car park with "the" before it. */
export function named(name: string): string {
  if (!CAR_PARKS.some((p) => p.name === name)) return name;
  return `the ${name.replace(/^Garage/, "garage")}`;
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** "On Coast Road.", for a card. */
export const lineAt = (x: number, y: number): string => `${capital(standsAt(x, y))}.`;

/** A sign's look by what it names: enamel in the old town, a road sign on the roads, brown for a place to go. */
export type SignKind = "street" | "road" | "place";
export function signKind(name: string): SignKind {
  if (STREETS.some((s) => s.name === name)) return "street";
  return ROADS.some((r) => r.name === name) ? "road" : "place";
}

/** A house on the map, whose it is. */
export interface Lodge {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Somebody {
  id: number;
  name: string;
  x: number;
  y: number;
}

/** What a click at (x, y) means. `reach` is how near a pin or a person counts, tiles. */
export function targetAt(
  x: number,
  y: number,
  {
    people = [],
    houses = [],
    pins = [...PLACES, ...SIGHTS],
  }: { people?: readonly Somebody[]; houses?: readonly Lodge[]; pins?: readonly Place[] } = {},
  reach = 1.8,
): Place {
  const nearest = <T extends { x: number; y: number }>(all: readonly T[], within: number): T | null => {
    let best: T | null = null;
    let bestAt = within;
    for (const one of all) {
      const d = Math.hypot(one.x - x, one.y - y);
      if (d <= bestAt) [best, bestAt] = [one, d];
    }
    return best;
  };
  const who = nearest(people, reach * 0.8);
  if (who)
    return {
      id: `person:${who.id}`,
      icon: "🧍",
      name: who.name,
      x: who.x,
      y: who.y,
      line: lineAt(who.x, who.y),
    };
  const pin = nearest(pins, reach);
  if (pin) return pin;
  const house = houses.find((h) => x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h);
  if (house)
    return {
      id: `company:${house.id}`,
      icon: "🏢",
      name: house.name,
      x: house.x + house.w / 2,
      y: house.y + house.h / 2,
    };
  const name = whereabouts(x, y);
  const park = CAR_PARKS.find((p) => p.name === name);
  return {
    id: "ground",
    icon: park ? "🅿️" : "📍",
    name: capital(name),
    x: Math.floor(x) + 0.5,
    y: Math.floor(y) + 0.5,
    ...(park && { line: freeIn(park.box) }),
  };
}

/** What the town has standing in a car park, for whoever has clicked on it. */
function freeIn([x0, y0, x1, y1]: Box): string {
  const here = BAYS.filter((b) => b.x >= x0 && b.y >= y0 && b.x <= x1 + 1 && b.y <= y1 + 1);
  if (here.some((b) => b.what === TOWN_CAR)) return "The last Bybil stands here, free to borrow.";
  return here.length ? "Bycykler stand here, free to borrow." : "";
}

/** Letters without their marks, so "rad" finds Rådhuspladsen and "hojre" would find Højre. */
const plain = (s: string): string =>
  s.toLowerCase().replaceAll("ø", "o").replaceAll("æ", "ae").normalize("NFD").replace(/\p{M}/gu, "");

/** Streets, car parks, places and people whose name has `asked` in it; one that begins with it comes first. */
export function find(asked: string, people: readonly Somebody[] = [], most = 9): Place[] {
  const q = plain(asked.trim());
  if (!q) return [];
  const lanes = new Map<string, Place>();
  for (const { name, box } of [...ROADS, ...STREETS, ...CAR_PARKS])
    if (!lanes.has(name)) {
      const icon = CAR_PARKS.some((p) => p.name === name) ? "🅿️" : "🪧";
      lanes.set(name, { id: `street:${name}`, icon, name, ...middle(box) });
    }
  const everybody = people.map((p): Place => ({
    id: `person:${p.id}`,
    icon: "🧍",
    name: p.name,
    x: p.x,
    y: p.y,
    line: lineAt(p.x, p.y),
  }));
  return [...PLACES, ...SIGHTS, ...lanes.values(), ...everybody]
    .map((p) => ({ p, at: plain(p.name.replace(/^The /, "")).indexOf(q) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, most)
    .map(({ p }) => p);
}
