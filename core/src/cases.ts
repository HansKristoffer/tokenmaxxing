/**
 * Cases: a key's worth of coins for one random item from a fixed pool. The server rolls (never the
 * client) and grants the item; this file is the data and the pure roll. Everything is keyed by case id,
 * so a later case is one more `CaseDef`.
 */
import { CASE_ITEMS, CASE_PIECES, type CasePiece } from "./case.ts";
import { JULEMARKED_ITEMS, JULEMARKED_PIECES } from "./case-julemarked.ts";
import { NUSANTARA_ITEMS, NUSANTARA_PIECES } from "./case-nusantara.ts";
import { RAGNAROK_ITEMS, RAGNAROK_PIECES } from "./case-ragnarok.ts";
import { FISHING_ITEMS } from "./fishing-loot.ts";
import { PRESTIGE_ITEMS, PRESTIGE_PIECES } from "./prestige.ts";
import { RARITIES, type Rarity } from "./rarity.ts";
import type { Item } from "./shop.ts";
import { SKIN_ITEMS } from "./skins.ts";

/**
 * Every case's furniture, then the prestige trophies (earned by a run, not opened, but put down and drawn the
 * same way). A piece's place here is its item's `index`. A new case adds its own list before the trophies.
 */
export const ALL_CASE_PIECES: readonly CasePiece[] = [
  ...CASE_PIECES,
  ...NUSANTARA_PIECES,
  ...RAGNAROK_PIECES,
  ...JULEMARKED_PIECES,
  ...PRESTIGE_PIECES,
];

/** The furniture as items: given, tradeable and put down only in your own office; a prestige trophy is never traded. */
const PIECE_ITEMS = new Map<CasePiece, Item>(
  ALL_CASE_PIECES.map((f, index) => [
    f,
    {
      id: `furn.${f.ch}`,
      slot: "furniture",
      index,
      name: f.name,
      price: 0,
      ...(PRESTIGE_PIECES.includes(f)
        ? { tradeable: false, earned: "Reach level 50 of a prestige run" }
        : { tradeable: true, case: true }),
      home: true,
      rarity: f.rarity,
      blurb: f.blurb,
    },
  ]),
);

/**
 * Every case's cosmetics (indices 300 to 599 and 800 to 899), the pond's treasures (`fishing-loot.ts`, 600 to
 * 699) and the prestige rewards (700 to 799), which no case sells but which are worn and drawn the same way,
 * then all of their furniture, then the paint for the shooter's guns (`skins.ts`), which no look wears. In
 * `ITEMS` (`shop.ts`).
 */
export const ALL_CASE_ITEMS: readonly Item[] = [
  ...CASE_ITEMS,
  ...NUSANTARA_ITEMS,
  ...RAGNAROK_ITEMS,
  ...JULEMARKED_ITEMS,
  ...FISHING_ITEMS,
  ...PRESTIGE_ITEMS,
  ...PIECE_ITEMS.values(),
  ...SKIN_ITEMS,
];

/**
 * The building where every case is sold (registered in `shoprooms.ts`).
 */
export const CASE_SHOP_ID = "natmarked";

/** Where a case is sold: Natmarked's shelves, the seasonal Julemarked's Nissens bod, or the crate in Arsenalet. */
export type CaseShopId = "natmarked" | "julemarked" | "guns";

export interface CaseDef {
  id: string;
  /** The shop that sells it (and the only place it can be opened). Natmarked unless said otherwise. */
  shop: CaseShopId;
  name: string;
  blurb: string;
  /** Coins for one opening. */
  keyPrice: number;
  /** Chance of each tier; sums to 1. */
  odds: Record<Rarity, number>;
  /** Every this-many openings has at least a rare: `rareWithin - 1` in a row below rare make the next one rare or better. */
  rareWithin: number;
  /** Times a roll that lands on something you own is drawn again within its tier. */
  dupeRerolls: number;
  items: readonly Item[];
}

/** The most cases of one kind opened in a single go (the opening screen's 1-5 picker, the server's `openCases`). */
export const MAX_OPEN = 5;

/** What the vendor pays for one case item, by rarity. */
export const VENDOR_COINS: Record<Rarity, number> = {
  common: 10,
  uncommon: 20,
  rare: 30,
  epic: 40,
  legendary: 50,
};

/** Every case so far rolls the same (`caseDef`): the odds, the guarantee and the dupe rerolls. A later case can differ. */
const STANDARD_ODDS: Record<Rarity, number> = {
  common: 0.475,
  uncommon: 0.25,
  rare: 0.15,
  epic: 0.1,
  legendary: 0.025,
};

/** The lit shelf units on Natmarked's back wall: how many cases the hall can show before it needs more shelves. */
export const CASE_SHELVES = 6;

const caseDef = (
  def: Pick<CaseDef, "id" | "shop" | "name" | "blurb" | "keyPrice">,
  items: readonly Item[],
  pieces: readonly CasePiece[] = [],
): CaseDef => ({
  ...def,
  odds: STANDARD_ODDS,
  rareWithin: 10,
  dupeRerolls: 1,
  items: [...items, ...pieces.map((p) => PIECE_ITEMS.get(p)!)],
});

export const CASES: readonly CaseDef[] = [
  caseDef(
    {
      id: "night-market",
      shop: "natmarked",
      name: "Night Market case",
      blurb: "Hats, pets, outfits and lanterns from the stalls after dark.",
      keyPrice: 75,
    },
    CASE_ITEMS,
    CASE_PIECES,
  ),
  caseDef(
    {
      id: "nusantara",
      shop: "natmarked",
      name: "Nusantara case",
      blurb: "Hats, pets, outfits and instruments from the islands, loaded off the morning boat.",
      keyPrice: 100,
    },
    NUSANTARA_ITEMS,
    NUSANTARA_PIECES,
  ),
  caseDef(
    {
      id: "ragnarok-eve",
      shop: "natmarked",
      name: "Ragnarok Eve case",
      blurb: "Furs, horns, ravens and runes from the last feast before the end of the world.",
      keyPrice: 100,
    },
    RAGNAROK_ITEMS,
    RAGNAROK_PIECES,
  ),
  caseDef(
    {
      id: "julemarked",
      shop: "julemarked",
      name: "Julemarked case",
      blurb: "Nisser, gløgg, paper hearts and candles from a Danish Christmas market.",
      keyPrice: 100,
    },
    JULEMARKED_ITEMS,
    JULEMARKED_PIECES,
  ),
  // Arsenalet's: the first of its kind, at a first one's price.
  caseDef(
    {
      id: "ship-it",
      shop: "guns",
      name: "Ship It case",
      blurb: "Paint for your guns, and now and then a better knife.",
      keyPrice: 75,
    },
    SKIN_ITEMS,
  ),
];

/** The cases one shop sells, in `CASES` order. */
export const casesOfShop = (shop: CaseShopId): readonly CaseDef[] => CASES.filter((c) => c.shop === shop);
/** What Natmarked's shelves show (the Julemarked case is not here). */
export const NATMARKED_CASES: readonly CaseDef[] = casesOfShop("natmarked");

/**
 * The slide the case shop opens on for a shelf on Natmarked's back wall (`shelfAt`): that shelf's case, or the
 * locked "Coming soon" one for a shelf with no case yet. The counter has no shelf and opens the first case.
 * Slides are `NATMARKED_CASES` (shelf `n` is slot `n`).
 */
export function slideOfShelf(shelf: number | undefined): number {
  if (shelf === undefined || shelf < 0) return 0;
  if (shelf < NATMARKED_CASES.length) return shelf;
  return NATMARKED_CASES.length < CASE_SHELVES ? NATMARKED_CASES.length : 0;
}

export const caseById = (id: unknown): CaseDef | undefined => CASES.find((c) => c.id === id);

/** The case an item belongs to, if any. */
export const caseOfItem = (itemId: string): CaseDef | undefined =>
  CASES.find((c) => c.items.some((i) => i.id === itemId));

export const tierOf = (i: Item): Rarity => i.rarity ?? "common";

/**
 * Where a roll that picked tier `at` (an index into `RARITIES`) lands: that tier if it has items, else the nearest
 * lower tier with items, else the nearest higher one. Past the last tier (no items at all) is `RARITIES.length`.
 */
export function landingTier(def: CaseDef, at: number): number {
  const has = (i: number) => def.items.some((it) => tierOf(it) === RARITIES[i]);
  let below = at;
  while (below >= 0 && !has(below)) below--;
  if (below >= 0) return below;
  let above = at;
  while (above < RARITIES.length && !has(above)) above++;
  return above;
}

/** Whether a tier counts as a hit for the guarantee: rare or better. */
export const isHit = (tier: Rarity): boolean => RARITIES.indexOf(tier) >= RARITIES.indexOf("rare");

/** The `dry` counter after an opening that landed on `tier`. */
export const nextDry = (dry: number, tier: Rarity): number => (isHit(tier) ? 0 : dry + 1);

/**
 * One opening. `rand` is uniform in [0, 1); `owned` the item ids held; `dry` how many openings in a
 * row gave less than rare. Tier by `odds` (rare or better, renormalised, once `dry` reaches
 * `rareWithin - 1`); an empty tier falls to the next lower tier with items (then up, if none below);
 * a landing on an owned item is drawn again within the tier, `dupeRerolls` times.
 */
export function rollCase(
  def: CaseDef,
  rand: () => number,
  owned: ReadonlySet<string>,
  dry: number,
): { item: Item; tier: Rarity } {
  const guaranteed = dry >= def.rareWithin - 1;
  const weights = RARITIES.map((r) => (guaranteed && !isHit(r) ? 0 : def.odds[r]));

  // The roll is scaled to the total weight, so the weights need not sum to 1.
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rand() * total;
  let at = weights.findIndex((w) => {
    x -= w;
    return x < 0;
  });
  // Rounding can leave the roll past every tier; the last tier with any weight takes it.
  if (at < 0) at = weights.findLastIndex((w) => w > 0);

  const tier = RARITIES[landingTier(def, at)]!;

  const pool = def.items.filter((it) => tierOf(it) === tier);
  const draw = () => pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]!;

  let item = draw();
  for (let n = 0; n < def.dupeRerolls && owned.has(item.id); n++) item = draw();
  return { item, tier };
}
