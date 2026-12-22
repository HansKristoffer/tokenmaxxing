/**
 * The physical shops as rooms: Møbelhuset (furniture), Thread & Token (clothes), Figaro's (barber), the pet shop,
 * Natmarked (the night market hall where cases are sold), Torvehallen (the market hall where players sell to
 * each other) and Arsenalet (the gun shop). Their plans are the 3D shops' interiors tile for tile (web/src/render3d/shops): each map is the
 * interior at the world-grid inset `SHOP_INSET` (two wall rows on top, one wall column on the left), so a 3D
 * builder can generate the room from this file alone: sizes, the door, the counter, the shopkeeper's spot,
 * the seats (`c` chairs, `b` beds) and the displays (`displays` in each shop: a tile and what E on it opens).
 *
 * The tiles: `¢` the counter, `¤ § ¶ ¥` a shop's display (a shelf, rack, mirror or pen; on a wall, the sample
 * boards hung there), `‡` a fixture that is only to look at. Pure data: `maps.ts` builds the `GameMap`s.
 */
/** Natmarked's freestanding case leaderboard, beside the entrance. */
export const CASE_BOARD_TILE = "Ŀ";
export const CASE_BOARD_AT: readonly [number, number] = [14, 12];

export type ShopId = "furniture" | "clothes" | "barber" | "pets" | "natmarked" | "market" | "guns";
export const SHOP_IDS: readonly ShopId[] = [
  "furniture",
  "clothes",
  "barber",
  "pets",
  "natmarked",
  "market",
  "guns",
];

/**
 * What E on a display opens in the Shop page: an item slot's tab, or one of Møbelhuset's own: `furniture`,
 * `decor` (wallpaper and floors), `desk` (monitor setups) and `company` (the company's supplies), or the
 * barber's look picker.
 */
export type ShopTab =
  | "outfit"
  | "glasses"
  | "hat"
  | "held"
  | "back"
  | "pet"
  | "petwear"
  | "dance"
  | "furniture"
  | "decor"
  | "desk"
  | "company"
  | "look"
  | "case"
  | "market"
  | "gun"
  | "camo";

/** The room's own size (what the 3D room is built at), without the walls the map adds. */
export interface ShopLayout {
  id: ShopId;
  map: ShopRoomId;
  name: string;
  /** The sign over the storefront. */
  sign: string;
  /** Floor tiles across and deep; the map is `w + 2` by `d + 3`. */
  w: number;
  d: number;
  /** The exit tile (`x`): in the last floor row, the player steps down into it. */
  door: [number, number];
  /** The counter tile you face to talk to the keeper (a tile of the `¢` run). */
  counter: [number, number];
  /** Where the shopkeeper stands. */
  keeper: [number, number];
  keeperName: string;
  rows: readonly string[];
  /**
   * Tiles that sell something, with the tab E opens. Tiles of the map's own coordinates; wall samples sit on
   * the wall row or column.
   */
  displays: readonly (readonly [number, number, ShopTab])[];
}

/** Where the room sits in the world grid: two wall rows on top, one column on the left. */
export const SHOP_INSET: [number, number] = [1, 2];

/** The tile of each storefront's door in the town. */
export const SHOP_DOOR_CHAR: Record<ShopId, string> = {
  furniture: "ƒ",
  clothes: "Ç",
  barber: "Ð",
  pets: "ð",
  natmarked: "Ñ",
  market: "Ƭ",
  guns: "Ĝ",
};
/** The tile of each shop's displays inside. */
export const SHOP_DISPLAY_CHAR: Record<ShopId, string> = {
  furniture: "¤",
  clothes: "§",
  barber: "¶",
  pets: "¥",
  natmarked: "Ŧ",
  market: "Ƙ",
  guns: "Ğ",
};
/** The storefront's body in the town: 5 wide, 4 deep, the door in the middle of its bottom row. */
export const SHOP_BODY_CHAR = "Ħ";

export type ShopRoomId =
  | "shop-furniture"
  | "shop-clothes"
  | "shop-barber"
  | "shop-pets"
  | "shop-natmarked"
  | "shop-market"
  | "shop-guns";
export const SHOP_ROOM: Record<ShopId, ShopRoomId> = {
  furniture: "shop-furniture",
  clothes: "shop-clothes",
  barber: "shop-barber",
  pets: "shop-pets",
  natmarked: "shop-natmarked",
  market: "shop-market",
  guns: "shop-guns",
};

export const shopOfRoom = (room: string): ShopId | null =>
  SHOP_IDS.find((s) => SHOP_ROOM[s] === room) ?? null;

/** Møbelhuset's company-supplies catalog desk: two tiles wide, its left tile (a desk with a ledger and poster tubes). */
export const SUPPLIES_DESK: readonly [number, number] = [18, 17];

/** The tiles of `rows` that are `ch`, row by row and left to right, as displays for the tab `tabAt` gives each. */
const displaysOf = (
  rows: readonly string[],
  ch: string,
  tabAt: (x: number, y: number) => ShopTab,
): [number, number, ShopTab][] =>
  rows.flatMap((row, y) =>
    [...row].flatMap((c, x): [number, number, ShopTab][] => (c === ch ? [[x, y, tabAt(x, y)]] : [])),
  );

/** Møbelhuset's floor-furniture displays; the rest sell company supplies, but for the desks and the decor wall. */
const FURNITURE_TILES = new Set(
  // prettier-ignore
  ["19,1", "20,1", "21,1", "23,1", "20,4", "21,4", "23,7", "26,7", "20,9", "22,9", "23,9", "4,10", "21,12", "26,12",
    "5,14", "9,14", "10,14", "14,14"],
);

const FURNITURE_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
  "WW¤¤¤¤W¤W¤W¤WW¤W¤W¤¤¤¤W¤W¤W¤WWW",
  "W_____________________________W",
  "¤__¤‡_¤‡_¤‡_¤‡_¤‡_____________W",
  "W___________________¤¤_¤‡_¤‡__W",
  "¤____________________c________W",
  "¤___¤_¤ccc____¤‡‡_¤¤__________W",
  "W_________c___‡‡‡___¤‡_¤‡_¤___W",
  "¤___¤_c¤‡_____________________W",
  "¤__________c________¤‡¤¤______W",
  "W___¤___c__c__¤‡_¤‡___________W",
  "W___‡___c_____________________W",
  "¤_____________¤‡_¤‡__¤¤‡¤¤¤¤__W",
  "¤_____________________________W",
  "W___b¤_c_¤¤‡__¤‡_¤‡___________W",
  "¤___b________________‡________W",
  "W______________________¢¢¢¢¢¢_W",
  "¤_________________¤¤__________W",
  "¤_____________________________W",
  "W__________x__________________W",
  "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
];

const CLOTHES_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWWWWWWWW",
  "WWWWWWWWWWWWWWWWWWWWWWWW",
  "W‡§§§§§§§§§§§§§____‡‡‡‡W",
  "W§_________________‡‡‡‡W",
  "W§_________________‡‡‡‡W",
  "W§_____________________W",
  "W§_§_§_§_§_§_§_§_§_§_§_W",
  "W§_____________________W",
  "W§_§_§_§_§_§_§_§_§_§_§_W",
  "W§_____________________W",
  "W§_§_§_§_§_§_§_§_§_§_§_W",
  "W‡____________________‡W",
  "W§_§_§_§_§_§_§_§_§§‡§§_W",
  "W§_______________‡‡‡‡‡_W",
  "W§_______¢¢¢¢¢¢________W",
  "W‡_____________________W",
  "W‡‡___x_______________‡W",
  "WWWWWWWWWWWWWWWWWWWWWWWW",
];

const BARBER_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWWWWWW",
  "WWWWWWWWWWWWWWWWWWWWWW",
  "W‡‡¶¶¶‡¶¶¶¶¶¶¶¶¶¶¶¶¶‡W",
  "W‡c_________________¶W",
  "W‡c__________________W",
  "W‡c________________c_W",
  "W‡c______________‡_c_W",
  "W‡c__________________W",
  "W‡c__________________W",
  "W‡___________________W",
  "W‡_____________¢¢¢¢¢_W",
  "W‡__________________‡W",
  "W‡_________x_‡_______W",
  "WWWWWWWWWWWWWWWWWWWWWW",
];

const PETS_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWWWW",
  "WWWWWWWWWWWWWWWWWWWW",
  "W‡¥‡¥‡¥¥¥¥¥¥¥¥¥¥¥¥¥W",
  "W__________________W",
  "W‡_¥¥‡¥¥¥¥‡¥¥_‡‡‡¥‡W",
  "W‡_‡‡‡‡‡‡‡‡‡‡_¥‡‡‡‡W",
  "W‡_‡¥¥¥‡‡¥¥¥‡_‡‡‡‡‡W",
  "W‡____________¥‡‡‡‡W",
  "W_____________‡‡‡‡‡W",
  "W‡_‡‡_________‡¥‡¥‡W",
  "W‡_____¢¢¢¢¢¢¢_____W",
  "W‡_QQQ_____________W",
  "W__________________W",
  "W_______________x__W",
  "WWWWWWWWWWWWWWWWWWWW",
];

/**
 * Torvehallen's floor: sixteen slots along the back wall (`Ƙ` between its fixtures) and two rows of three
 * glass cases of four, in the middle, with an aisle between and round them. Slot numbers follow the tiles
 * row by row, so the back wall is 0 to 15 and the cases 16 to 39.
 */
const MARKET_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWWWWWWWW",
  "WWWWWWWWWWWWWWWWWWWWWWWW",
  "W‡ƘƘƘƘ‡ƘƘƘƘ‡‡ƘƘƘƘ‡ƘƘƘƘ‡W",
  "W______________________W",
  "W__ƘƘƘƘ___ƘƘƘƘ___ƘƘƘƘ__W",
  "W______________________W",
  "W__ƘƘƘƘ___ƘƘƘƘ___ƘƘƘƘ__W",
  "W______________________W",
  "W______________________W",
  "W‡____________________‡W",
  "W_______¢¢¢¢¢¢_________W",
  "W______________________W",
  "W______________________W",
  "W‡____________________‡W",
  "W______________________W",
  "W__________x___________W",
  "WWWWWWWWWWWWWWWWWWWWWWWW",
];

/** Which guns hang where on Arsenalet's back wall, left to right: two tiles to each. */
export const GUN_WALL = ["revolver", "smg", "shotgun", "m4", "sniper"] as const;

const GUNS_ROWS: readonly string[] = [
  "WWWWWWWWWWWWWWWWWW",
  "WWWWWWWWWWWWWWWWWW",
  "W‡‡ĞĞ_ĞĞ_ĞĞ_ĞĞĞĞ‡W",
  "W________________W",
  "WĞ______________ĞW",
  "WĞ____‡‡__ĞĞ____ĞW",
  "W________________W",
  "WĞ______________ĞW",
  "W‡____¢¢¢¢¢¢____‡W",
  "W________________W",
  "W‡______________‡W",
  "W_______x________W",
  "WWWWWWWWWWWWWWWWWW",
];

export const SHOPS: Record<ShopId, ShopLayout> = {
  furniture: {
    id: "furniture",
    map: SHOP_ROOM.furniture,
    name: "Møbelhuset",
    sign: "MØBELHUSET",
    w: 29,
    d: 18,
    door: [11, 19],
    counter: [25, 16],
    keeper: [22, 16],
    keeperName: "Freja",
    rows: FURNITURE_ROWS,
    // The left wall shows wallpaper and floors, the row of monitors desks; the supplies desk is the company's.
    displays: displaysOf(FURNITURE_ROWS, SHOP_DISPLAY_CHAR.furniture, (x, y) => {
      if (x === 0) return "decor";
      if (y === 3) return "desk";
      return FURNITURE_TILES.has(`${x},${y}`) ? "furniture" : "company";
    }),
  },
  clothes: {
    id: "clothes",
    map: SHOP_ROOM.clothes,
    name: "Thread & Token",
    sign: "THREAD & TOKEN",
    w: 22,
    d: 15,
    door: [6, 16],
    counter: [12, 14],
    keeper: [15, 14],
    keeperName: "Bree",
    rows: CLOTHES_ROWS,
    // Hats along the back wall, glasses then things to hold down the left one, back items on the front rack.
    displays: displaysOf(CLOTHES_ROWS, SHOP_DISPLAY_CHAR.clothes, (x, y) => {
      if (y === 2) return "hat";
      if (x === 1) return y < 10 ? "glasses" : "held";
      return y === 12 && x < 17 ? "back" : "outfit";
    }),
  },
  barber: {
    id: "barber",
    map: SHOP_ROOM.barber,
    name: "Figaro's",
    sign: "BARBER & SALON",
    w: 20,
    d: 11,
    door: [11, 12],
    counter: [16, 10],
    keeper: [17, 9],
    keeperName: "Figaro",
    rows: BARBER_ROWS,
    displays: displaysOf(BARBER_ROWS, SHOP_DISPLAY_CHAR.barber, () => "look"),
  },
  pets: {
    id: "pets",
    map: SHOP_ROOM.pets,
    name: "Pet shop",
    sign: "PET SHOP",
    w: 18,
    d: 12,
    door: [16, 13],
    counter: [10, 10],
    keeper: [10, 9],
    keeperName: "Wren",
    rows: PETS_ROWS,
    // The back wall's right end is pet gear.
    displays: displaysOf(PETS_ROWS, SHOP_DISPLAY_CHAR.pets, (x, y) =>
      y === 2 && x >= 14 ? "petwear" : "pet",
    ),
  },
  natmarked: {
    id: "natmarked",
    map: SHOP_ROOM.natmarked,
    name: "Natmarked",
    sign: "NATMARKED",
    w: 18,
    d: 12,
    door: [9, 13],
    counter: [9, 10],
    keeper: [9, 9],
    keeperName: "Mei",
    rows: [
      "WWWWWWWWWWWWWWWWWWWW",
      "WWWWWWWWWWWWWWWWWWWW",
      "W‡ŦŦ‡ŦŦ‡ŦŦ‡ŦŦ‡ŦŦ‡ŦŦW",
      "W__________________W",
      "W‡‡‡c__________c‡‡‡W",
      "W‡‡‡c__________c‡‡‡W",
      "W__________________W",
      "W____c‡c______c‡c__W",
      "W__________________W",
      "W‡________________‡W",
      "W______¢¢¢¢¢¢______W",
      "W__________________W",
      `W‡____________${CASE_BOARD_TILE}${CASE_BOARD_TILE}__‡W`,
      "W________x_________W",
      "WWWWWWWWWWWWWWWWWWWW",
    ],
    displays: [2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18].map((x) => [x, 2, "case"] as const),
  },
  market: {
    id: "market",
    map: SHOP_ROOM.market,
    name: "Torvehallen",
    sign: "TORVEHALLEN",
    w: 22,
    d: 14,
    door: [11, 15],
    counter: [11, 10],
    keeper: [11, 9],
    keeperName: "Torvald",
    rows: MARKET_ROWS,
    // A display is a slot: its number is its place in this list, row by row (`slotAt` in market.ts).
    displays: displaysOf(MARKET_ROWS, SHOP_DISPLAY_CHAR.market, () => "market"),
  },
  guns: {
    id: "guns",
    map: SHOP_ROOM.guns,
    name: "Arsenalet",
    sign: "ARSENALET",
    w: 16,
    d: 10,
    door: [8, 11],
    counter: [8, 8],
    keeper: [8, 7],
    keeperName: "Gerda",
    rows: GUNS_ROWS,
    // The guns hang on the back wall, two tiles to each; what you wear with them stands down the sides, and the
    // case of paint for them in the middle of the floor.
    displays: displaysOf(GUNS_ROWS, SHOP_DISPLAY_CHAR.guns, (x, y) => {
      if (y === 2) return "gun";
      return x === 1 || x === 16 ? "camo" : "case";
    }),
  },
};

/** What E on tile (x, y) of a shop room opens, if it is one of the shop's displays. */
export function displayTab(shop: ShopId, x: number, y: number): ShopTab | null {
  return SHOPS[shop].displays.find(([dx, dy]) => dx === x && dy === y)?.[2] ?? null;
}

/**
 * Which of Natmarked's shelves, left to right from 0, the display tile (x, y) belongs to, or null if it isn't
 * one. A shelf is two display tiles wide, and shelf `n` shows the case in slot `n` of `NATMARKED_CASES`.
 */
export function shelfAt(x: number, y: number): number | null {
  const i = SHOPS.natmarked.displays.findIndex(([dx, dy]) => dx === x && dy === y);
  return i < 0 ? null : Math.floor(i / 2);
}

/** What each shop sells, for the directory and for hints ("Buy hats at Thread & Token"). */
export const SHOP_SELLS: Record<ShopId, string> = {
  furniture:
    "Furniture, wallpaper and floors, monitors and desk setups, and company supplies (furniture, posters, house desks)",
  clothes: "Outfits, hats, glasses, things to hold, back items, company merch and dances",
  barber: "Haircuts and colours (free), at the mirror",
  pets: "Pets and pet gear",
  natmarked: "Cases: a key opens one, with its own hats, pets, outfits and furniture inside",
  market: "Whatever other players have put on display, at the price they set",
  guns: "Guns for FPS mode, camouflage to wear with them, and a case of paint for them",
};

/** The shop that sells an item of this slot: where `buy` must be called from. */
export function shopForSlot(slot: string): ShopId | null {
  switch (slot) {
    case "furniture":
      return "furniture";
    case "outfit":
    case "glasses":
    case "hat":
    case "held":
    case "back":
    case "merch":
    case "dance":
      return "clothes";
    case "pet":
    case "petwear":
      return "pets";
    case "gun":
      return "guns";
    default:
      return null;
  }
}

/** The tabs each shop's Shop page shows. E on one of its displays opens the page on that display's tab. */
export const SHOP_TABS: Record<ShopId, readonly ShopTab[]> = {
  furniture: ["furniture", "decor", "desk", "company"],
  clothes: ["outfit", "hat", "glasses", "held", "back", "dance"],
  barber: ["look"],
  pets: ["pet", "petwear"],
  natmarked: ["case"],
  market: ["market"],
  guns: ["gun", "camo", "case"],
};

/** "Go to Møbelhuset to buy that." */
export const goToShop = (shop: ShopId): string => `Go to ${SHOPS[shop].name} to buy that.`;
