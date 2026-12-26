/**
 * Paint for the guns of the shooter, out of a case (`cases.ts`) and nowhere else. A skin belongs to one gun, is a thing in
 * the bag like any other (traded, sold, dropped, never bought), and changes nothing but how it looks.
 *
 * A finish is how it is painted (`render3d/fps/finishes.ts` has the paint); a skin is a finish on a gun. A skin's `index` is
 * in bags (`paint.<index>`, pinned by `core/test/item-ids.test.ts`) and on the wire: append only.
 */
import { GUN_IDS, GUNS, type GunId } from "./fps/guns.ts";
import type { Rarity } from "./rarity.ts";
import type { Item } from "./shop.ts";

export const FINISHES = [
  "light",
  "beige",
  "draft",
  "sleep",
  "dark",
  "queue",
  "copper",
  "diff",
  "hotfix",
  "freeze",
  "trace",
  "build",
  "cache",
  "batch",
  "review",
  "frost",
  "merge",
  "window",
  "prompt",
  "pipe",
  "load",
  "invoice",
  "fall",
  "cop",
  "aurora",
  "heat",
  "split",
] as const;
export type FinishId = (typeof FINISHES)[number];

/** A knife can be another knife altogether: as sharp as the usual one, but nobody will believe it. */
export const KNIFE_SHAPES = ["karambit", "butterfly"] as const;
export type KnifeShape = (typeof KNIFE_SHAPES)[number];
const SHAPE_NAMES: Record<KnifeShape, string> = { karambit: "Karambit", butterfly: "Butterfly knife" };

export interface Skin {
  index: number;
  gun: GunId;
  finish: FinishId;
  /** Only on a knife: which one it is instead. */
  shape?: KnifeShape;
  /** Without the gun's own name, which goes before it: "M4 | Dark Mode". */
  name: string;
  rarity: Rarity;
  blurb: string;
}

type Row = readonly [gun: GunId | KnifeShape, finish: FinishId, name: string, rarity: Rarity, blurb: string];

/** A row's place is the skin's index: append only. */
// A catalog reads best one to a line.
// prettier-ignore
const ROWS: readonly Row[] = [
  // Common
  ["pistol", "light", "Light Mode", "common", "Blinding at any range."],
  ["shotgun", "beige", "Beige Box", "common", "The turbo button still clicks."],
  ["knife", "draft", "Draft", "common", "For cutting scope before anyone notices."],
  ["sniper", "sleep", "Sleep Mode", "common", "Wakes up the whole house."],
  ["m4", "dark", "Dark Mode", "common", "The default, as it should have been all along."],
  // Uncommon
  ["smg", "queue", "Queued", "uncommon", "You are next. You were next yesterday."],
  ["revolver", "copper", "Bare Metal", "uncommon", "Six cores. No scheduler."],
  ["knife", "diff", "Diff", "uncommon", "All those lines came out cleanly."],
  ["pistol", "hotfix", "Hotfix", "uncommon", "The patch covers most of the hole."],
  ["shotgun", "freeze", "Code Freeze", "uncommon", "The release train has stopped at your desk."],
  // Rare
  ["sniper", "trace", "Stack Trace", "rare", "The problem started a long way back."],
  ["m4", "build", "Green Build", "rare", "Passed locally. Good enough."],
  ["smg", "cache", "Cache Hit", "rare", "It knew what you wanted before you did."],
  ["revolver", "batch", "Batch Size", "rare", "Six requests in one call."],
  ["knife", "review", "Approved", "rare", "The reviewer left one very sharp comment."],
  // Epic
  ["karambit", "frost", "Cold Start", "epic", "Give it a second to warm up."],
  ["butterfly", "merge", "Merge Conflict", "epic", "Both halves insist they opened first."],
  ["sniper", "window", "Context Window", "epic", "You can just make out the start of the conversation."],
  ["pistol", "prompt", "Prompt", "epic", "The cursor has been waiting all afternoon."],
  ["shotgun", "pipe", "Pipeline", "epic", "The slowest stage is still the one you do by hand."],
  ["revolver", "load", "Full Load", "epic", "The fan starts before you pull the trigger."],
  // Legendary
  ["karambit", "invoice", "The Invoice", "legendary", "Compounds while you sleep."],
  ["butterfly", "fall", "Falling Code", "legendary", "Forty hours of practice went into that flip. Zero into the tests."],
  ["smg", "cop", "Officer 429", "legendary", "The ticket goes to whoever emptied the magazine fastest."],
  ["m4", "aurora", "Ragnarok Eve", "legendary", "The sky is doing that thing again. Save your work."],
  ["karambit", "heat", "Overclocked", "legendary", "Too hot to hold, so keep it spinning."],
  ["butterfly", "split", "Fork", "legendary", "The two branches have stopped speaking."],
];

const isShape = (v: GunId | KnifeShape): v is KnifeShape => KNIFE_SHAPES.some((s) => s === v);

export const SKINS: readonly Skin[] = ROWS.map(([on, finish, name, rarity, blurb], index) => ({
  index,
  ...(isShape(on) ? { gun: "knife", shape: on } : { gun: on }),
  finish,
  name,
  rarity,
  blurb,
}));

/** What it goes on, or what it is: "M4", "Karambit". */
export const skinOn = (s: Skin): string => (s.shape ? SHAPE_NAMES[s.shape] : GUNS[s.gun].name);
/** "M4 | Dark Mode", "Karambit | Overclocked". */
export const skinName = (s: Skin): string => `${skinOn(s)} | ${s.name}`;

/** A skin's id in a bag. (`skin.<n>` is taken: that is the colour of somebody's face.) */
export const skinItem = (index: number): string => `paint.${index}`;

/** The skins as things in a bag. */
export const SKIN_ITEMS: readonly Item[] = SKINS.map((s) => ({
  id: skinItem(s.index),
  slot: "paint",
  index: s.index,
  name: skinName(s),
  price: 0,
  tradeable: true,
  rarity: s.rarity,
  blurb: s.blurb,
  case: true,
}));

/** What somebody has on their guns: a skin's index by gun; a gun that isn't in it is as it came. */
export type Skins = Partial<Record<GunId, number>>;

export const skinAt = (index: number | null | undefined): Skin | undefined =>
  index === null || index === undefined ? undefined : SKINS[index];

/**
 * The skins worn, from what is owned and what is wished for: one a gun, on the gun it is made for. `owned` null takes
 * any skin, for reading a wish before the server says what is owned.
 */
export function skinsOf(owned: ReadonlySet<number> | null, wish: unknown): Skins {
  const out: Skins = {};
  if (typeof wish !== "object" || wish === null) return out;
  for (const id of GUN_IDS) {
    const index = (wish as Record<string, unknown>)[id];
    if (typeof index === "number" && (owned === null || owned.has(index)) && skinAt(index)?.gun === id)
      out[id] = index;
  }
  return out;
}
