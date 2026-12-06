/**
 * The Ragnarok Eve case: the gods' last feast before the end of the world, in cosmetics only a case opening
 * gives (never sold in a shop, never dropped by a raid). Like the Night Market case (`case.ts`) they are worn
 * through `Look` and tradeable the moment they're opened, but their indices start at `RAGNAROK_BASE` (every
 * range is listed at `itemAt` in `shop.ts`). The art is keyed by the same indices. Design brief:
 * `docs/cases/ragnarok-eve.md`.
 */
import { caseItems, casePieces } from "./case.ts";

/** Look indices from here up to `RAGNAROK_BASE + 99`, in a case slot, are Ragnarok Eve items. */
export const RAGNAROK_BASE = 500;

/** Never reorder or reuse: the ids are in bags. Add new ones at the end of their slot. */
// A catalog reads best one item a line.
// prettier-ignore
export const RAGNAROK_ITEMS = caseItems(RAGNAROK_BASE, [
  // Common
  ["hat", 0, "Fur hood", "common", "Wolf-grey fur, and the snow slides right off."],
  ["hat", 1, "Nasal helm", "common", "Plain iron and a nose guard. Not one horn, which is how they actually looked."],
  ["hat", 2, "Beaded braids", "common", "Three braids, a bead on each, one dipped in the soup."],
  ["held", 0, "Drinking horn", "common", "Passed round the hall, starting with Odin. It gets to you eventually."],
  ["held", 1, "Round shield", "common", "Painted in quarters. Good for blocking, better for sledding."],
  ["held", 2, "Tafl board", "common", "The king in the middle, and a lot of opinions around him."],
  ["held", 3, "Bearded axe", "common", "Chops firewood. Mostly firewood."],
  ["glasses", 0, "Warpaint stripes", "common", "Two blue stripes across the eyes. Washes off. Mostly."],
  ["glasses", 1, "Frosted specs", "common", "Rimed with ice because you left them on the porch."],
  ["outfit", 0, "Wool tunic", "common", "Itchy, sturdy, belted, and smells of wood smoke."],
  ["outfit", 1, "Brewer's apron", "common", "Splashed with the third batch. It was supposed to be the first."],
  // Uncommon
  ["hat", 3, "Opera horns", "uncommon", "Never worn by a Viking. Worn by every Viking in the opera."],
  ["back", 0, "Fur mantle", "uncommon", "A shaggy shoulder cape that sheds a bit every time you sneeze."],
  ["glasses", 2, "Mimir's lens", "uncommon", "Drawn from the well of wisdom. The price was one eye, and you kept both."],
  ["held", 4, "Squeaky Mjölnir", "uncommon", "Foam, squeaks on impact, and returns to your hand roughly never."],
  ["outfit", 2, "Yoke sweater", "uncommon", "A Nordic knit with a snowflake yoke. Warm enough for the end of the world."],
  ["outfit", 3, "Byrnie", "uncommon", "Ten thousand little rings, and at least one of them is yours."],
  // Rare
  ["pet", 0, "Huginn and Muninn", "rare", "Thought and Memory, back from the day's flight with news you didn't want."],
  ["pet", 1, "Ratatoskr", "rare", "Runs up the tree and down again carrying gossip, all of it unkind."],
  ["pet", 2, "Tanngrisnir", "rare", "One of Thor's goats, gnashing its teeth. Gets eaten for dinner and is back by morning."],
  ["pet", 3, "Hildisvíni", "rare", "Freyja's boar. Its bristles gleam gold and it is very proud of them."],
  ["outfit", 4, "Berserker bearskin", "rare", "Growls on its own. Do not feed it after midnight."],
  // Epic
  ["pet", 4, "Sleipnir foal", "epic", "Eight legs, all of them in a hurry."],
  ["pet", 5, "Fenrir pup", "epic", "A wolf pup on a ribbon too thin to hold anything. It will hold, for now."],
  ["outfit", 5, "Valkyrie plate", "epic", "Silver plate that throws light across the whole sky and pours a decent horn of mead."],
  ["back", 1, "Skíðblaðnir", "epic", "The best of ships, folded like a handkerchief on your back and ready to unfold."],
  // Legendary
  ["aura", 0, "Bifröst", "legendary", "The burning bridge between worlds, curled round your shoulders."],
  ["aura", 1, "Valkyrie Lights", "legendary", "They say the flicker is valkyrie armour catching the light."],
  ["aura", 2, "Rune Gale", "legendary", "Odin hung nine nights to learn them. They've been following you since."],
  ["aura", 3, "Ginnungagap", "legendary", "Where the ice met the embers and the world began."],
]);

/**
 * Its furniture (`З Ы Ч Н Т Х`: `Н Т Х` look like Latin letters but are different code points). Never reorder or
 * reuse: the characters are in saved offices and the ids in bags.
 */
// prettier-ignore
export const RAGNAROK_PIECES = casePieces([
  ["З", "norse-raven-banner", "Raven banner", "common", "A black raven on a red cloth, snapping in a draught.", 2, { wall: true }],
  ["Ы", "norse-bearskin-rug", "Bearskin rug", "common", "Its expression says it has seen things.", 2, { flat: true }],
  ["Ч", "norse-mead-stump", "Mead stump", "common", "A log stool and a horn of mead, left by the last guest.", 1],
  ["Н", "norse-feast-table", "Feast table", "uncommon", "A boar roast that is never finished, which is how it works in Valhalla.", 2],
  ["Т", "norse-runestone", "Painted runestone", "uncommon", "Painted in loud colours, like the originals. It says \"Gorm made this\".", 1],
  ["Х", "norse-yggdrasil", "Yggdrasil sapling", "rare", "The World Tree, in sapling size: an eagle on top and a squirrel running up and down.", 3],
]);
