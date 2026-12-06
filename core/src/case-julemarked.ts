/**
 * The Julemarked case: a Danish Christmas market, in cosmetics only a case opening gives (never sold in a shop,
 * never dropped by a raid). Like the other cases (`case.ts`) they are worn through `Look` and tradeable the
 * moment they're opened, but their indices start at `JULEMARKED_BASE` (every range is listed at `itemAt` in
 * `shop.ts`). The art is keyed by the same indices. Design brief: `docs/cases/julemarked.md`.
 */
import { caseItems, casePieces } from "./case.ts";

/** Look indices from here up to `JULEMARKED_BASE + 99`, in a case slot, are Julemarked items. */
export const JULEMARKED_BASE = 800;

/** Never reorder or reuse: the ids are in bags. Add new ones at the end of their slot. */
// A catalog reads best one item a line.
// prettier-ignore
export const JULEMARKED_ITEMS = caseItems(JULEMARKED_BASE, [
  // Common
  ["hat", 0, "Nissehue", "common", "Red, a bit too long, and flops over your eyes exactly when it matters."],
  ["hat", 1, "Pomponhue", "common", "Knitted by someone who loves you, with a bobble the size of a plum."],
  ["hat", 2, "Grankrans", "common", "A pine wreath with a red ribbon, worn as a crown. It sheds, regally."],
  ["held", 0, "Gløgg mug", "common", "Hot, spiced and full of raisins. You will be chewing it for a week."],
  ["held", 1, "Brændte mandler", "common", "A paper cone of burnt almonds, gone before you reach the next stall."],
  ["held", 2, "Æbleskiver", "common", "A plate of puffs with jam and powdered sugar. The sugar is on everything now."],
  ["held", 3, "Pebernød tin", "common", "Tiny pepper nuts by the hundred. There is always one more."],
  ["glasses", 0, "Kolde kinder", "common", "Two rosy stripes of cold cheek. The walk from the bus did that."],
  ["glasses", 1, "Julelys-briller", "common", "Frames made of tiny fairy lights. They blink out of time with each other."],
  ["outfit", 0, "Islandsk sweater", "common", "A thick wool yoke in cream, red and green. It will outlive you."],
  ["outfit", 1, "Bagerforklæde", "common", "Dusted with flour, and with something that was definitely a cinnamon swirl."],
  // Uncommon
  ["hat", 3, "Lucia-krone", "uncommon", "A crown of candles. Please walk slowly and avoid the tinsel."],
  ["back", 0, "Gavesæk", "uncommon", "A sack of gifts over one shoulder, and one of them is for you."],
  ["glasses", 2, "Nissebriller", "uncommon", "Round gold specs and fluffy white brows. The nisse sees everything, and says nothing."],
  ["held", 4, "Flæskestegssandwich", "uncommon", "Paper-wrapped roast pork with crackling. The crackling is the whole point."],
  ["outfit", 2, "Nissedragt", "uncommon", "Grey wool, a red cap and a quiet watch over the barn."],
  ["outfit", 3, "Dannebrog-trøje", "uncommon", "A red sweater with the white cross, knitted for cold quays and cold football."],
  // Rare
  ["pet", 0, "Rødkælk", "rare", "A robin on a snowy branch, puffed up to twice its size."],
  ["pet", 1, "Marcipangris", "rare", "A marzipan pig with a red bow. Lucky, sweet, and gone by Twelfth Night."],
  ["pet", 2, "Nissekat", "rare", "The nisse's cat, in a little red cap. She is the one who is really in charge."],
  ["pet", 3, "Julesvaneand", "rare", "A duck in a nissehue, because the town deserves one."],
  ["outfit", 4, "Julemandsdragt", "rare", "The Danish julemand: red suit, white beard, and a long walk up from Greenland."],
  // Epic
  ["pet", 4, "Julebuk", "epic", "The straw Yule goat. It guards the tree and has opinions about the decorations."],
  ["pet", 5, "Lygtenisse", "epic", "A tiny nisse with a lantern. Follows you home so nobody trips on the ice."],
  ["outfit", 5, "Lucia-tog", "epic", "A white gown, a red sash and a procession of candles, all singing in tune."],
  ["back", 1, "Julehjerte-vinger", "epic", "Woven paper hearts in red and white, folded into wings. Sturdy, and also very pretty."],
  // Legendary
  ["aura", 0, "Julestjerne", "legendary", "Warm paper stars drift round you, folded one point at a time."],
  ["aura", 1, "Adventskrans", "legendary", "Four candles flicker in a ring. Each Sunday there is one more."],
  ["aura", 2, "Snefnug", "legendary", "A swirl of fresh snow that never quite reaches the ground."],
  ["aura", 3, "Nordlys", "legendary", "Ribbons of northern lights, dancing over the harbour of your shoulders."],
]);

/**
 * Its furniture (`Ъ Є Ђ Ћ Џ Љ`: none has a Latin lookalike or a decomposed form). Never reorder or reuse: the
 * characters are in saved offices and the ids in bags.
 */
// prettier-ignore
export const JULEMARKED_PIECES = casePieces([
  ["Ъ", "jul-heart-garland", "Julehjerte-guirlande", "common", "A garland of woven paper hearts, each one a little crooked on purpose.", 2, { wall: true }],
  ["Є", "jul-kalenderlys", "Kalenderlys", "common", "A candle marked with the days of December. Today is further down than you think.", 1],
  ["Ђ", "jul-pebernod-bowl", "Pebernødskål", "common", "A bowl of pepper nuts, topped up every time you look away.", 1],
  ["Ћ", "jul-advent", "Adventsstage", "uncommon", "Four candles on a stand. Light one more each Sunday, and wait.", 1],
  ["Џ", "jul-kravlenisse", "Kravlenisse", "uncommon", "A tiny paper nisse peering over the edge of the furniture. He is keeping an eye on the porridge.", 1],
  ["Љ", "jul-tree", "Juletræ", "rare", "A Danish tree with woven hearts, paper flags and real candles. The whole family dances round it.", 3],
]);
