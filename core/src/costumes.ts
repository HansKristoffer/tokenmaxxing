/**
 * Holiday costumes: hats the Clothes shop sells only round their holiday (`holidays.ts`), from `ON_SALE.before`
 * days before it to `ON_SALE.after` days after, and that anyone who bought one wears (or trades) all year. One
 * that is `earned` is never sold: the holiday hands it out (the kattekonge's crown, `fastelavn.ts`).
 * Their look indices start at `COSTUME_BASE`, past the merchant's editions, so the shop, the raid's loot and the
 * editions can all grow without meeting them. The 2D art is in `web/src/art/editions.ts`, keyed by id; the 3D
 * hat is in `GEAR` by item id (`web/src/render3d/people/gearModels.ts`).
 */
import { HOLIDAYS, type HolidayId, near } from "./holidays.ts";
import type { Item } from "./shop.ts";

/** Look indices from here up, in the hat slot, are holiday costumes. */
export const COSTUME_BASE = 200;

/** On the shelf from this many days before its holiday to this many after. */
export const ON_SALE = { before: 14, after: 2 } as const;

export interface Costume extends Item {
  slot: "hat";
  holiday: HolidayId;
  blurb: string;
}

const costume = (n: number, name: string, price: number, holiday: HolidayId, blurb: string): Costume => ({
  id: `hat.${COSTUME_BASE + n}`,
  slot: "hat",
  index: COSTUME_BASE + n,
  name,
  price,
  tradeable: true,
  rarity: "rare",
  blurb,
  holiday,
});

/** The ids are in bags: `core/test/item-ids.test.ts` pins them. */
// A catalog reads best one costume a line.
// prettier-ignore
export const COSTUMES: readonly Costume[] = [
  costume(0, "Jack-o'-lantern", 350, "halloween", "Carved, lit and grinning. Smells faintly of candle."),
  // Never sold: it goes to whoever breaks the fastelavn barrel (`fastelavn.ts`), and stays theirs.
  { ...costume(1, "Kattekonge crown", 0, "fastelavn", "Broke the barrel, freed the cat. King for a year."), tradeable: false, rarity: "legendary", earned: "Break the fastelavn barrel" },
  // Halloween's (30 to 39 are reserved for it): hat.230 to hat.233.
  costume(30, "Witch hat", 300, "halloween", "Pointy, purple, slightly haunted."),
  costume(31, "Ghost sheet", 300, "halloween", "Two holes. Zero regrets."),
  costume(32, "Bat ears", 250, "halloween", "Tiny wings on the sides of your head."),
  // Never sold: it goes to whoever knocks on every door in town in one Halloween night (`spooky.ts`, the sugar king).
  { ...costume(33, "Candy bucket", 0, "halloween", "Every door, one night. Still sticky."), tradeable: false, rarity: "legendary", earned: "Knock on every door in town on one Halloween night" },
  // Christmas (`christmas.ts`): the 40-49 range is the season's (look indices 240-249).
  costume(40, "Santa hat", 300, "christmas", "Red, a white pompom, and a flat refusal to ship on the 24th."),
  costume(41, "Reindeer antlers", 350, "christmas", "Rudolph-class latency, with a very red nose for the demo."),
  costume(42, "Gløgg mug hat", 380, "christmas", "Warm, spiced and almost never spilt. Raisins included."),
  costume(50, "Midsommerkrans", 220, "sanktHans", "Birch leaves, cornflowers and a red ribbon. Smells of cut grass and woodsmoke."),
  costume(51, "Heksehat", 300, "sanktHans", "A black pointed hat with a straw band. For the one who flies to Bloksbjerg."),
  costume(52, "Strå-hat", 180, "sanktHans", "A straw hat with a little Dannebrog on the band. Made for the longest evening."),
  // Nytårsaften (`nytar.ts`): indices 55 to 59 are New Year's.
  costume(55, "Nytårshat", 250, "newYear", "A gold-and-midnight party cone with a streamer pom-pom. Pop."),
  costume(56, "Midnight top hat", 450, "newYear", "Tall, black, with a clock face on the band. It always says five to twelve."),
  costume(57, "Kransekage hat", 350, "newYear", "Seven almond rings, stacked, a Dannebrog on top. Lift the top ring."),
  // Påske (`festive.ts` theme "paaske"): indices 60-62 of the costume range are reserved for it.
  costume(60, "Bunny ears", 300, "paaske", "Floppy white ears on a headband. Hops not included."),
  costume(61, "Chick hat", 280, "paaske", "A fluffy yellow chick sits on your head. It has opinions."),
  costume(62, "Påskelilje crown", 320, "paaske", "A ring of yellow narcissi, picked fresh on Palm Sunday."),
  costume(65, "Veteran's flat cap", 250, "befrielsen", "A grey wool flat cap, worn soft. A closed mouth comes with it."),
  costume(66, "Window candle", 300, "befrielsen", "A candle on a saucer, lit on the 4th of May. Lys i vinduet."),
  // Agustusan (10 to 17 August); this theme's indices are 70 to 79.
  costume(70, "Peci hitam", 300, "agustusan", "A black velvet songkok, as worn at the Proclamation. Wear it straight."),
  costume(71, "Ikat kepala merah putih", 220, "agustusan", "A red-and-white headband for the lomba. Merdeka!"),
];

/** The costume a look index stands for in a slot, if it is one. */
export const costumeAt = (slot: string, index: number): Costume | undefined =>
  index >= COSTUME_BASE ? COSTUMES.find((c) => c.slot === slot && c.index === index) : undefined;

/** Whether the shop sells `item` at `ms`: always, unless it's a costume out of its season. */
export const onSale = (item: Pick<Item, "holiday">, ms: number): boolean =>
  !item.holiday || near(item.holiday, ms, ON_SALE.before, ON_SALE.after);

/** What the shop says to a costume out of season. */
export const offSeason = (holiday: HolidayId): string =>
  `That one is only sold round ${HOLIDAYS[holiday].name}.`;
