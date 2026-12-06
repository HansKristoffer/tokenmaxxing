/**
 * The Nusantara case: cosmetics only a case opening gives, never sold in a shop and never dropped by a raid.
 * Same shape and rules as the Night Market's (`case.ts`), so they are worn through `Look` the same way, but
 * their indices start at `NUSANTARA_BASE` (400, per slot): the Night Market owns 300 to 399, so the two
 * cases and the shop never meet. The art is keyed by the same indices. Tradeable the moment they're opened.
 */
import { caseItems, casePieces } from "./case.ts";

/** Look indices from here up to 499, in a case slot, are Nusantara items. */
export const NUSANTARA_BASE = 400;

/** The ids are in bags: `core/test/item-ids.test.ts` pins them. */
// A catalog reads best one item a line.
// prettier-ignore
export const NUSANTARA_ITEMS = caseItems(NUSANTARA_BASE, [
  // Common
  ["hat", 0, "Blangkon", "common", "A folded batik headcloth with the little knot at the back."],
  ["hat", 1, "Peci", "common", "Black velvet, worn straight, a touch forward."],
  ["hat", 2, "Ojek helmet", "common", "Open-face, sticker-scarred, rated for one more shortcut."],
  ["held", 0, "Es teh", "common", "Sweet iced tea in a knotted bag, straw in. Don't swing it."],
  ["held", 1, "Angklung", "common", "Shake it for one note. Bring friends for a song."],
  ["held", 2, "Layang-layang", "common", "A diamond kite, its string tied twice round your wrist."],
  ["held", 3, "Takraw ball", "common", "Woven rattan, kicked, never dropped. Mostly."],
  ["glasses", 0, "Kawung specs", "common", "Round frames in batik's four-petal circle pattern."],
  ["glasses", 1, "Coconut shades", "common", "Half a coconut each. Cooler than they look."],
  ["outfit", 0, "Batik shirt", "common", "Brown and cream diamonds, ironed for Batik Day."],
  ["outfit", 1, "Deckhand stripes", "common", "A salt-stiff striped tee off the pinisi crew."],
  // Uncommon
  ["hat", 3, "Little Bromo", "uncommon", "A crater on your head. It smokes when you stand still."],
  ["back", 0, "Fruit bakul", "uncommon", "A rattan basket of rambutan, mangosteen and salak, balanced just so."],
  ["back", 1, "Wayang bundle", "uncommon", "A gunungan and a clown puppet in a bamboo case. Not for display."],
  ["glasses", 2, "Wayang eyes", "uncommon", "Almond eyes cut from leather, gold-painted, always looking sideways."],
  ["outfit", 2, "Kebaya", "uncommon", "Teal lace, a gold brooch, an afternoon's patience."],
  ["outfit", 3, "Silat pangsi", "uncommon", "Loose black, a red sash, a very calm stare."],
  // Rare
  ["pet", 0, "Komodo", "rare", "Tongue first, tail after. Walks like it has all day."],
  ["pet", 1, "Tarsier", "rare", "Eyes bigger than its dinner. Clings to your sleeve."],
  ["pet", 2, "Enggang", "rare", "A casque the colour of sunset, flapping a beat behind you."],
  ["pet", 3, "Rafflesia", "rare", "A flower bigger than it should be, and it smells worse."],
  ["outfit", 4, "Songket gala", "rare", "Gold thread through crimson silk, one thread at a time."],
  // Epic
  ["back", 2, "Dadak merak", "epic", "A fan of peacock eyes the size of a doorway, rising behind you."],
  ["pet", 4, "Cenderawasih", "epic", "Two long plumes trail behind it, still dancing."],
  ["pet", 5, "Orangutan", "epic", "The person of the forest, hanging on to your shoulder."],
  ["outfit", 5, "Ondel-ondel", "epic", "Two metres of parade, red-faced and cheerful, and you're inside it."],
  // Legendary
  ["aura", 0, "Mega Mendung", "legendary", "A batik cloud drifts round you, stacked and indigo, and drizzles a little."],
  ["aura", 1, "Gamelan Echo", "legendary", "Bronze ripples spread out from you with every step, as if you were struck."],
  ["aura", 2, "Wayang Shadows", "legendary", "Little cut-out silhouettes circle you in lamplight."],
  ["aura", 3, "Padi Gold", "legendary", "Rice stalks sway round your feet while golden grains float up."],
]);

/**
 * Its furniture. The characters are in saved offices and the ids in bags: `core/test/item-ids.test.ts` pins
 * them.
 */
// prettier-ignore
export const NUSANTARA_PIECES = casePieces([
  ["Б", "nus-batik-hanging", "Batik hanging", "common", "A length of hand-waxed batik on a bamboo pole.", 2, { wall: true }],
  ["Г", "nus-sawah-rug", "Sawah rug", "common", "Rice terraces woven in steps, with one patient buffalo.", 2, { flat: true }],
  ["Ш", "nus-warung-stool", "Warung stool", "common", "Low, red, plastic, and the only seat that matters.", 1],
  ["Э", "nus-angkringan-cart", "Angkringan cart", "uncommon", "A glass-front cart, a hissing kettle, and fried snacks in neat rows.", 2],
  ["Ю", "nus-bonang-rack", "Bonang rack", "uncommon", "A dozen bronze pots on a rope bed, mallets left in the middle.", 2],
  ["Й", "nus-pinisi", "Pinisi on the stand", "rare", "A pinisi under full sail, ready to be unloaded.", 3],
]);
