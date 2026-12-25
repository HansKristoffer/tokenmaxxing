/**
 * The Night Market case, and the shapes every case pack shares (the Nusantara's are in `case-nusantara.ts`,
 * Ragnarok Eve's in `case-ragnarok.ts`, the Julemarked's in `case-julemarked.ts`; `cases.ts` sells them, and the
 * Ship It case, whose gun skins are in `skins.ts`):
 * cosmetics and furniture only a case opening gives, never sold in a shop and never dropped by a raid. They are
 * worn through `Look` like the shop's, but each pack's indices start at its own base (the Night Market's at
 * `CASE_BASE`), so the shop, the loot and the packs never meet. The art is keyed by the same indices.
 * Tradeable the moment they're opened: there is no trade lock.
 *
 * Each piece of furniture is one map character from the Cyrillic block, which nothing else uses; the item id is
 * `furn.<ch>`, and `art` is its sprite in `web/src/art/furniture-home.ts` and its model in
 * `web/src/render3d/furniture/`. Like a personal office's own pieces (`home.ts`) they go down only in your own
 * office.
 */
import { type HomePiece, homePiece } from "./home.ts";
import type { Rarity } from "./rarity.ts";
import type { Item } from "./shop.ts";

/**
 * Look indices from here up to `CASE_BASE` + 99, in a case slot, are the Night Market case's. The other
 * catalogs have their own ranges.
 */
export const CASE_BASE = 300;

export type CaseSlot = "outfit" | "glasses" | "hat" | "held" | "back" | "pet" | "aura";

export interface CaseItem extends Item {
  slot: CaseSlot;
  rarity: Rarity;
  blurb: string;
  case: true;
}

export interface CasePiece extends HomePiece {
  rarity: Rarity;
  blurb: string;
}

/** One row of a pack: its slot, its place in that slot (the look index is the pack's base plus this), and so on. */
type ItemRow = readonly [slot: CaseSlot, n: number, name: string, rarity: Rarity, blurb: string];

/** A pack's items, whose look indices start at `base`. */
export const caseItems = (base: number, rows: readonly ItemRow[]): readonly CaseItem[] =>
  rows.map(([slot, n, name, rarity, blurb]) => ({
    id: `${slot}.${base + n}`,
    slot,
    index: base + n,
    name,
    price: 0,
    tradeable: true,
    rarity,
    blurb,
    case: true,
  }));

type PieceRow = readonly [
  ch: string,
  art: string,
  name: string,
  rarity: Rarity,
  blurb: string,
  w: number,
  extra?: Partial<Pick<HomePiece, "wall" | "flat">>,
];

/** A pack's furniture: given, never sold, so free; E shows the blurb. */
export const casePieces = (rows: readonly PieceRow[]): readonly CasePiece[] =>
  rows.map(([ch, art, name, rarity, blurb, w, extra]) => ({
    ...homePiece(ch, art, name, 0, w, blurb, extra),
    rarity,
    blurb,
  }));

/** The ids are in bags: `core/test/item-ids.test.ts` pins them. */
// A catalog reads best one item a line.
// prettier-ignore
export const CASE_ITEMS = caseItems(CASE_BASE, [
  // Common
  ["hat", 0, "Straw kasa", "common", "Keeps the rain off the noodles."],
  ["hat", 1, "Hachimaki", "common", "A twisted headband for the late shift."],
  ["hat", 2, "Paper fan visor", "common", "Folds flat. Mostly unfolds."],
  ["held", 0, "Ramen bowl", "common", "Steam rising, chopsticks ready."],
  ["held", 1, "Paper umbrella", "common", "Oiled paper, bamboo ribs, one good spin."],
  ["held", 2, "Boombox", "common", "Plays whatever the night market is playing."],
  ["held", 3, "Skateboard", "common", "For the long way round the stalls."],
  ["glasses", 0, "LED mask", "common", "A tiny scrolling grin."],
  ["glasses", 1, "Steam goggles", "common", "Brass rims, fogged up by the noodle cart."],
  ["outfit", 0, "Noodle apron", "common", "Splashed at the dawn rush."],
  ["outfit", 1, "Happi coat", "common", "The stall crew's festival coat."],
  // Uncommon
  ["hat", 3, "Fox half-mask", "uncommon", "Half the face, all of the mystery."],
  ["back", 0, "Neon drone", "uncommon", "Hovers over your shoulder, lights up the street."],
  ["back", 1, "Paper lantern pack", "uncommon", "A glowing lantern on your back, swaying as you walk."],
  ["glasses", 2, "Holo shades", "uncommon", "The night market, reflected in a hologram."],
  ["outfit", 2, "Cargo bomber", "uncommon", "Pockets for everything you'll buy."],
  ["outfit", 3, "Techwear coat", "uncommon", "Waterproof, zip-heavy, very black."],
  // Rare
  ["pet", 0, "Koi", "rare", "Swims through the air a step behind you."],
  ["pet", 1, "Paper crane", "rare", "Folded from a lucky receipt, flaps when you walk."],
  ["pet", 2, "Tanuki pup", "rare", "A leaf on its head, a snack in its paws."],
  ["pet", 3, "Maneki cat", "rare", "One paw up, waving in the customers."],
  ["outfit", 4, "Dragon satin jacket", "rare", "A dragon coiled up the back, stitched in gold."],
  // Epic
  ["back", 2, "Neon rain", "epic", "A cloud of neon drizzle follows you down the street."],
  ["pet", 4, "Kitsune", "epic", "Nine tails, each lit by its own paper lantern."],
  // Legendary
  ["outfit", 5, "Festival parade", "epic", "The whole parade, on one person, with the lanterns lit."],
  ["pet", 5, "Tengu", "epic", "A mountain spirit that rides your shoulder and judges the noodles."],
  ["aura", 0, "Lantern Sky", "legendary", "Paper lanterns drift round you in a slow, glowing ring."],
  ["aura", 1, "Sakura Storm", "legendary", "Pink petals swirl up around you, then settle."],
  ["aura", 2, "Firefly Swarm", "legendary", "A summer night's worth of fireflies, blinking along with you."],
  ["aura", 3, "Koi Current", "legendary", "A ribbon of tiny koi circles you, tails flicking."],
]);

/** The characters are in saved offices and the ids in bags: `core/test/item-ids.test.ts` pins them. */
// prettier-ignore
export const CASE_PIECES = casePieces([
  ["Ж", "night-lanterns", "Lantern string", "common", "A string of paper lanterns, glowing over the stalls.", 2, { wall: true }],
  ["Щ", "night-koi-rug", "Koi rug", "common", "Two koi circle a pond woven into the wool.", 2, { flat: true }],
  ["Я", "night-tea-stool", "Tea stool", "common", "A low stool with a steaming cup, left by the last customer.", 1],
  ["Ф", "night-ramen-counter", "Ramen counter", "uncommon", "A counter with a noren curtain and a bowl always on the boil.", 2],
  ["Д", "night-claw-machine", "Arcade claw machine", "uncommon", "Forty coins to win a plush that was never in the machine.", 1],
  ["Ц", "night-torii", "Torii gate", "rare", "A vermilion gate lit by lanterns: the way into the night market.", 3],
]);
