/**
 * Everything Møbelhuset sells, from core: the basics (`FURNITURE`), the company pieces (`COMPANY_FURNITURE` without
 * the posters), the home pieces (`SHOP_HOME_PIECES`), the posters, the desks and the wallpapers and floors.
 * Ids are the 2D purchase names: `furn.<ch>`, `decor.<kind>.<id>`, `desk.<id>`. `asset` names the 3D model (an
 * `Asset` id in furniture.ts / furniture3d.ts / posters3d.ts, a look id in decor3d.ts, or a `DESK_TIERS` index).
 */
import { DECORS, type Decor } from "@tokenmaxxing/core/decor.ts";
import { DESKS } from "@tokenmaxxing/core/desks.ts";
import { SHOP_HOME_PIECES } from "@tokenmaxxing/core/home.ts";
import { COMPANY_FURNITURE, FURNITURE, type Piece } from "@tokenmaxxing/core/office.ts";
import { POSTERS } from "@tokenmaxxing/core/posters.ts";

export type FurnGroup = "Furniture" | "Company" | "Home" | "Posters" | "Desks" | "Wallpaper" | "Floors";

export interface FurnRow {
  id: string;
  name: string;
  price: number;
  group: FurnGroup;
  /** 3D asset (or decor look) id. */
  asset: string;
  /** Tiles wide in the showroom. */
  w: number;
  /** Earned at this level, never sold. */
  level?: number;
  /** Earned some other way, never sold. */
  earned?: string;
  /** One line of flavour text. */
  blurb?: string;
}

/** The basics' 3D models (core has no art for them), and the showroom's width where it is not core's. */
const BASICS: Record<string, [asset: string, w?: number]> = {
  "=": ["rug", 3],
  p: ["plant"],
  L: ["lamp"],
  c: ["chair"],
  k: ["shelf"],
  B: ["bench"],
  d: ["desk", 2],
  o: ["coffee"],
  b: ["bed"],
  s: ["sofa", 2],
  t: ["tv"],
  g: ["touched-grass"],
};

/**
 * The showroom's own, shorter blurbs. Core's home pieces have a longer `text`, and its wallpapers and floors a longer
 * `blurb`; the rest of the decor shows core's.
 */
const SHOWROOM_BLURBS: Record<string, string> = {
  "furn.ø": "It has survived every sprint review so far.",
  "furn.ê": "Certified Prompt Engineer, with honours.",
  "furn.é": "Getting up is a two-step process.",
  "furn.Æ": "A pothos on a macrame hanger.",
  "furn.ß": "A warm bulb. Hygge, on a dimmer.",
  "furn.æ": "Dramatic about draughts.",
  "furn.ö": "Three ducks, ready to hear the bug.",
  "furn.Å": "Seven boxes, eleven arrows, a cloud.",
  "furn.ä": "Oat milk and a birthday cake slice.",
  "furn.å": "Trimmed one commit at a time.",
  "furn.ü": "Type systems, and one about sourdough.",
  "furn.ñ": "SHIP IT, in pink.",
  "furn.Ø": "Look, don't touch.",
  "decor.wall.skagen": "The painters' light.",
  "decor.wall.hammershoi": "Hushed grey-blue.",
  "decor.wall.terminal": "Green text that never stops scrolling.",
  "decor.wall.kanban": "Nothing is in Done.",
  "decor.floor.terrazzo": "Speckled stone chips.",
  "decor.floor.klinker": "Red-brown clay tiles.",
  "decor.floor.datacentre": "Mind the cold aisle.",
  "decor.floor.douglas": "Wide, pale planks.",
};

const row = (
  group: FurnGroup,
  id: string,
  item: { name: string; price: number; level?: number; earned?: string },
  asset: string,
  w: number,
  blurb?: string,
): FurnRow => ({
  id,
  name: item.name,
  price: item.price,
  group,
  asset,
  w,
  ...(item.level !== undefined && { level: item.level }),
  ...(item.earned !== undefined && { earned: item.earned }),
  ...(blurb && { blurb }),
});

const piece = (group: FurnGroup, p: Piece & { art: string }): FurnRow => {
  const id = `furn.${p.ch}`;
  return row(group, id, p, p.art, p.w ?? 1, SHOWROOM_BLURBS[id]);
};

const isPoster = (p: Piece): boolean => POSTERS.some((poster) => poster.ch === p.ch);

/** Cheapest first, the level rewards last. */
const decorRows = (kind: "wall" | "floor", group: FurnGroup): FurnRow[] =>
  [...DECORS[kind]]
    .sort(
      (a: Decor, b: Decor) =>
        Number(a.level !== undefined) - Number(b.level !== undefined) || a.price - b.price,
    )
    .map((d) => {
      const id = `decor.${kind}.${d.id}`;
      return row(group, id, d, d.id, 1, SHOWROOM_BLURBS[id] ?? d.blurb);
    });

export const FURNITURE_ROWS: readonly FurnRow[] = FURNITURE.map((p) => {
  const [asset, w] = BASICS[p.ch]!;
  return row("Furniture", `furn.${p.ch}`, p, asset, w ?? p.w ?? 1);
});
const COMPANY_ROWS = COMPANY_FURNITURE.filter((p) => !isPoster(p)).map((p) => piece("Company", p));
const HOME_ROWS = SHOP_HOME_PIECES.map((p) => piece("Home", p));
export const POSTER_ROWS: readonly FurnRow[] = POSTERS.map((p) => piece("Posters", p));
/** `asset` is the tier index. */
export const DESK_ROWS: readonly FurnRow[] = DESKS.map((d, i) =>
  row("Desks", `desk.${d.id}`, d, String(i), 2, d.blurb),
);
export const WALLPAPER_ROWS: readonly FurnRow[] = decorRows("wall", "Wallpaper");
export const FLOOR_ROWS: readonly FurnRow[] = decorRows("floor", "Floors");

export const FURNITURE_SHOP_ROWS: readonly FurnRow[] = [
  ...FURNITURE_ROWS,
  ...COMPANY_ROWS,
  ...HOME_ROWS,
  ...POSTER_ROWS,
  ...DESK_ROWS,
  ...WALLPAPER_ROWS,
  ...FLOOR_ROWS,
];
