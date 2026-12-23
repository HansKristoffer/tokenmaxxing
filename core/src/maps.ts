/**
 * The world's maps as character grids. The client draws them and the server
 * checks steps against them, so every tile is defined exactly once, here.
 * One character per tile; `LEGEND` says what it is.
 */
import { ALL_CASE_PIECES } from "./cases.ts";
import { THING, THING_FLOOR, THING_POURS, THING_SEAT } from "./district.ts";
import { HOME_PIECES } from "./home.ts";
import { JULE_GATE_BODY, JULE_GATE_DOOR, JULE_TREE, julemarkedRows, STALLS } from "./julemarked.ts";
import {
  CAFE_CHAIR,
  CAFE_TABLE,
  COBBLE,
  CROSSING,
  GARAGE,
  GARAGE_DOOR,
  LIGHTHOUSE,
  PLANKS,
  ROAD,
  SAND,
  SEA,
  TOWN_HALL,
  TOWN_WALL,
  TOWNHOUSE,
} from "./old-town.ts";
import { POSTERS } from "./posters.ts";
import { CASE_BOARD_TILE, SHOP_DOOR_CHAR, SHOPS, type ShopId } from "./shoprooms.ts";
import { doorstep, type Front, fixedLot, type Lot, siteAtDoor, siteLot } from "./town-plan.ts";
import {
  BOULDER,
  CAMPFIRE,
  LOG_SEAT,
  SHELTER,
  STONE_WALL,
  STREET_LAMP,
  townTiles,
  WOODPILE,
} from "./town-tiles.ts";
import { WINDMILL } from "./windmill.ts";

export type MapId =
  | "town"
  | "hq"
  | "common"
  | "inn"
  | "upstairs"
  | "basement"
  | "office"
  | "dungeon"
  | "shop-furniture"
  | "shop-clothes"
  | "shop-barber"
  | "shop-pets"
  | "shop-natmarked"
  | "shop-market"
  | "shop-guns"
  | "julemarked";
export type SeatKind = "bench" | "sofa" | "bed" | "chair";

interface TileKind {
  name: string;
  walk?: true;
  /** E while facing it sits you down (beds lie you down). */
  seat?: SeatKind;
  /** Stepping into it changes room. */
  portal?: true;
  /** Shown when you press E facing it. */
  text?: string;
  /** E while facing the seat sits you down at the poker table in the net cafe (`pokerSit`), not just on the chair. */
  poker?: true;
  /** E while facing the spot opens the roulette panel (the net cafe's roulette table). */
  roulette?: true;
  /** E while facing it pours you a coffee (`drink`). */
  pours?: true;
  /** E while facing it serves the day's special (`tavern`, the Tavern's tap). */
  serves?: true;
  /** The barkeep takes your order across it (the Tavern's bar): a coffee (`drink`) or the special (`tavern`). */
  orders?: true;
  /** E while facing it tosses a coin in (`toss`): the square's fountain, the Tavern's tip jar. */
  tosses?: true;
  /** A shop's display: E while facing it opens the Shop page on the matching tab (`displayTab`). */
  shop?: ShopId;
  /** A shop's counter: E while facing it opens the Shop page. */
  counter?: true;
}

export const LEGEND: Record<string, TileKind> = {
  ".": { name: "grass", walk: true },
  ",": { name: "path", walk: true },
  ":": { name: "plaza", walk: true },
  '"': { name: "flowers", walk: true },
  _: { name: "floor", walk: true },
  "=": { name: "rug", walk: true },
  T: { name: "tree", text: "A tree. It has seen a lot of deploys." },
  "~": { name: "water", text: "The water is calm. Someone dropped a USB stick in there." },
  "^": { name: "bush", text: "Just a bush. It rustles." },
  L: { name: "lamp", text: "The lamp hums quietly. It's always on, like a good server." },
  F: { name: "fountain", tosses: true, text: "A fountain. People toss spare tokens in for luck." },
  // Its sails turn with the real wind (`windmill.ts`); E says how hard it blows.
  [WINDMILL]: { name: "windmill", text: "A windmill. Its sails turn with the wind over Aarhus." },
  N: { name: "board", text: "The leaderboard." },
  // The star counter (`stars.ts`): the project's GitHub stars; E opens it, with a button to star it.
  "★": { name: "star counter", text: "The star counter." },
  // The statue of the #1 model (`statue.ts`): the client reads its plaque out.
  "♛": { name: "statue" },
  // The chalkboards (outside the Tavern, and inside it): the client writes today's special on them.
  K: { name: "chalkboard" },
  B: { name: "bench", seat: "bench", text: "A bench with a view of the square." },
  // Round the town (`town-tiles.ts`): along the lanes, in the meadows and in the woods.
  [BOULDER]: { name: "boulder", text: "A boulder. The last ice age pushed it here and never reverted." },
  [WOODPILE]: { name: "woodpile", text: "Firewood, stacked like any backlog: the oldest at the bottom." },
  [STONE_WALL]: { name: "stone wall", text: "A dry stone wall. No mortar, no dependencies." },
  [STREET_LAMP]: { name: "street lamp", text: "A street lamp. It comes on at dusk, like the on-call phone." },
  [LOG_SEAT]: { name: "log", seat: "bench", text: "A log to sit on. The bark is mostly gone." },
  [CAMPFIRE]: { name: "campfire", text: "A campfire. Bring your own marshmallows." },
  [SHELTER]: { name: "shelter", text: "A shelter for sleeping out. Free, first come, no Wi-Fi." },
  // The old town, the roads and the coast (`old-town.ts`).
  [ROAD]: { name: "road", walk: true },
  [CROSSING]: { name: "zebra crossing", walk: true },
  [COBBLE]: { name: "cobbles", walk: true },
  [PLANKS]: { name: "planks", walk: true },
  [SAND]: { name: "sand", walk: true },
  [SEA]: { name: "sea", text: "The sea. Cold, grey and without a rate limit." },
  [TOWN_WALL]: { name: "town wall", text: "The town wall. A firewall, from when that meant a wall." },
  // Each says its own (`townhouseAt`); this is for whoever asks only the legend.
  [TOWNHOUSE]: { name: "townhouse", text: "An old townhouse. Listed, like every dependency in it." },
  [TOWN_HALL]: {
    name: "town hall",
    text: "The town hall. The clock in its tower is the one source of truth.",
  },
  [GARAGE]: { name: "garage", text: "The garage. It smells of oil and unmerged branches." },
  // Not a portal: E on it opens the garage's panel.
  [GARAGE_DOOR]: { name: "garage door", text: "The garage door. It works on my machine." },
  [CAFE_TABLE]: { name: "cafe table", text: "A café table. One espresso buys the seat all afternoon." },
  [CAFE_CHAIR]: {
    name: "cafe chair",
    seat: "chair",
    text: "A café chair. The waiter is eventually consistent.",
  },
  [LIGHTHOUSE]: { name: "lighthouse", text: "The lighthouse. High availability since 1843." },
  // What stands in the quarters and about the old town (`district.ts`): each thing is named, and has its say, by `thingAt`.
  [THING]: { name: "thing", text: "Something from round here." },
  [THING_SEAT]: { name: "seat", seat: "bench", text: "Somewhere to sit." },
  [THING_POURS]: { name: "counter", pours: true, text: "Somewhere they pour you a coffee." },
  [THING_FLOOR]: { name: "boards", walk: true },
  H: { name: "building" },
  W: { name: "wall" },
  b: { name: "bed", seat: "bed", text: "A bed. Unmade. Someone shipped late last night." },
  d: { name: "desk", text: "A laptop covered in stickers. Four agents are still running." },
  c: { name: "chair", seat: "chair", text: "An ergonomic chair. Your back says thanks." },
  s: { name: "sofa", seat: "sofa", text: "A comfy sofa. Perfect for a quick nap." },
  t: { name: "tv", text: "It's a show about context windows. Season 7." },
  k: { name: "shelf", text: "Books about prompting, caching and cold starts." },
  p: { name: "plant", text: "A healthy plant. Someone remembers to water it." },
  // Earned at an outage picnic, never sold (`office.ts`).
  g: {
    name: "touched grass",
    text: "🌱 Touched grass. A patch from an outage picnic: the agents stopped, and you went outside.",
  },
  o: { name: "coffee", pours: true },
  // The Tavern (`inn`): E on the bar orders from the barkeep, on the quest board opens the quests, on the wall
  // the Hall of Fame, on a plaque the regulars; the tap serves the day's special.
  a: { name: "bar", orders: true, text: "A long oak bar, polished by years of elbows." },
  y: { name: "beer tap", serves: true },
  v: { name: "stool", seat: "chair", text: "A bar stool. Round, red and a little wobbly." },
  n: { name: "table", text: 'A sturdy table. Someone carved "TODO" into it.' },
  f: { name: "hearth", text: "A crackling fire. The logs are all deprecated APIs." },
  e: { name: "stage", walk: true },
  h: { name: "barrel", text: "A barrel. Cold brew, they say." },
  m: { name: "quest board", text: "The quest board." },
  A: { name: "hall of fame", text: "The Hall of Fame." },
  P: { name: "plaque", text: "The regulars' plaque." },
  // The bar tab: a run of wall tiles; the client chalks the week's top five by time on it (`regulars.ts`).
  J: { name: "bar tab", text: "The bar tab. Who has spent the most time here this week." },
  // The tip jar on the bar (the indoor stand-in for the fountain): E tosses a coin in.
  $: { name: "tip jar", tosses: true, text: "A tip jar on the bar. A spare coin clinks nicely." },
  z: { name: "jukebox", text: "A jukebox. It hums, waiting for a coin it never asks for." },
  // The poker table (`poker.ts`, in the basement net cafe): a 4×2 table of felt, and the six chairs round it; E on
  // a chair buys you in. Beside it the roulette table: a 3×2 block and eight spots, four on each long side, where players stand.
  "♠": {
    name: "poker table",
    text: "A poker table. Texas Hold'em, blinds of 1 and 2. Sit in a chair to buy in.",
  },
  "♣": {
    name: "poker chair",
    seat: "chair",
    poker: true,
    text: "A card-room chair. E buys you in at the poker table.",
  },
  "♦": {
    name: "roulette table",
    text: "A roulette table. The wheel is honest. That is the problem.",
  },
  "♥": {
    name: "roulette spot",
    walk: true,
    roulette: true,
    text: "A spot at the roulette table. E to place your bets.",
  },
  Q: { name: "pet bed", text: "A round cushion basket. Your pet curls up here when you're in your office." },
  I: { name: "inn door", portal: true },
  // The basement net cafe under the Tavern: stairs down in the Tavern's bottom wall, five cabinets (one per
  // game), the livestream screen, and two wall terminals (the leaderboard, the raid).
  S: { name: "stairs down", portal: true },
  // The Tavern's way up to the rooms, where everyone without a company sleeps.
  u: { name: "stairs up", portal: true },
  // The Tavern's coat and umbrella stands by the door.
  O: { name: "coat stand", text: "Coats, scarves and one very damp umbrella." },
  C: { name: "cabinet", text: "INSERT TOKEN." },
  E: { name: "big screen", text: "The livestream. Every match in town, live." },
  M: { name: "wall terminal", text: "A wall terminal." },
  // The tournament board (`tournament.ts`); E opens it.
  i: { name: "tournament board", text: "The tournament board." },
  // The world clocks (`clocks.ts`), on the Tavern's north wall by the hearth: the client sets their hands and says the time.
  "◷": { name: "world clocks" },
  // The request pile (`requests.ts`), on the Tavern's north wall; E opens it.
  "?": { name: "request pile", text: "The request pile. What people would like in the game." },
  // The four shops on the town's streets: a 5×4 front (`Ħ`) with its door in the middle (`shoprooms.ts`).
  ƒ: { name: "furniture shop door", portal: true },
  Ç: { name: "clothes shop door", portal: true },
  Ð: { name: "barber shop door", portal: true },
  ð: { name: "pet shop door", portal: true },
  Ñ: { name: "night market door", portal: true },
  Ƭ: { name: "market hall door", portal: true },
  Ĝ: { name: "gun shop door", portal: true },
  Ħ: { name: "shop front", text: "A shop front. The door is open: come on in." },
  // The Julemarked (`julemarked.ts`): the gate on its own block in town, and inside, four stalls and the tree.
  [JULE_GATE_BODY]: {
    name: "julemarked gate",
    text: "The Julemarked gate: a wreath, fairy lights and red-and-white bunting. The market is open from J-dag to 26 December.",
  },
  [JULE_GATE_DOOR]: { name: "julemarked gate door", portal: true },
  ...Object.fromEntries(
    STALLS.map((s) => [s.ch, { name: s.name.toLowerCase(), text: s.text }] as [string, TileKind]),
  ),
  [JULE_TREE]: {
    name: "christmas tree",
    text: "The market's Christmas tree, strung with straw stars and paper hearts. It smells like a forest that has been to a party.",
  },
  // Inside them: the counter, each shop's displays and the fixtures that are only to look at.
  "¢": { name: "shop counter", counter: true, text: "The counter. Press E to browse the shop." },
  "¤": { name: "furniture display", shop: "furniture", text: "A showroom piece with a price tag." },
  "§": {
    name: "clothes rack",
    shop: "clothes",
    text: "A rack of clothes and accessories, price tags swinging.",
  },
  "¶": {
    name: "styling station",
    shop: "barber",
    text: "A styling station: mirror, combs and a rack of colours.",
  },
  "¥": { name: "pet pen", shop: "pets", text: "A pen. Somebody inside is already looking at you." },
  [CASE_BOARD_TILE]: {
    name: "case leaderboard",
    text: "Coins spent and cases opened. Press E to read the board.",
  },
  Ŧ: {
    name: "lantern shelf",
    shop: "natmarked",
    text: "A glowing shelf of lacquer and paper. Press E to see the cases.",
  },
  Ƙ: {
    name: "display",
    shop: "market",
    text: "A glass case. Press E to see what's on it, or to put something of yours there.",
  },
  Ğ: {
    name: "gun rack",
    shop: "guns",
    text: "A rack with a price tag and a chain. Press E to see what's on it.",
  },
  "‡": { name: "fixture", text: "Part of the shop's fittings." },
  x: { name: "exit", portal: true },
  D: { name: "door", portal: true },
  R: { name: "office door", portal: true },
  // Its trophies are its owner's (`trophies.ts`); E shows what each is for.
  U: { name: "trophy shelf" },
  G: { name: "dungeon gate", portal: true },
  q: { name: "stone floor", walk: true },
  Z: { name: "dais", text: "The boss's dais. It hums with stolen compute." },
  l: { name: "war desk", text: "A raider's laptop. Run an agent and you're at one, wherever you are." },
  r: { name: "raider's seat", seat: "chair" },
  j: { name: "torch", text: "A torch. It flickers like a flaky test." },
  // The raid's trophies (`TROPHIES` in loot.ts), placed like furniture.
  Y: { name: "golden hourglass", text: "The Golden Hourglass. Its sand never runs out." },
  V: { name: "golden rebase", text: "The Golden Rebase. History, rewritten in gold." },
  // The company building's furniture (`COMPANY_FURNITURE` in office.ts).
  ε: { name: "beanbag", seat: "sofa", text: "A beanbag. Getting up is a two-step process." },
  ρ: { name: "bonsai", text: "A bonsai. Forty years old, older than the codebase." },
  Φ: { name: "water cooler", text: "Glug. The best gossip in the building starts here." },
  Δ: { name: "persian rug", walk: true },
  ψ: { name: "mini fridge", text: "Club-Mate, oat milk and three kinds of sparkling water." },
  Ω: { name: "coffee table", text: "Walnut. Coasters, please." },
  χ: { name: "monstera", text: "A monstera. Dramatic, but thriving." },
  τ: { name: "globe", text: "Every office on it has a pin. Yours is the biggest." },
  σ: { name: "lava lamp", text: "Blobs rise and fall, like your token budget." },
  ξ: { name: "whiteboard", text: "A diagram with 14 arrows and the word AGENTS circled three times." },
  Λ: { name: "arc lamp", text: "An arc lamp. Very Milan, 1962." },
  Ξ: { name: "bookshelf", text: "Books about prompting, caching and cold starts, alphabetised." },
  μ: { name: "lounge chair", seat: "sofa", text: "A Danish lounge chair: teak, wool and opinions." },
  ν: { name: "record player", text: "Lo-fi beats to tokenmax to. Side B." },
  δ: { name: "neon sign", text: "Your name in lights. It hums a little." },
  Σ: { name: "chesterfield", seat: "sofa", text: "A buttoned leather Chesterfield. Investors sit here." },
  Π: { name: "vending machine", text: "Snacks for 🪙 0. The company pays." },
  ζ: { name: "standing desk", text: "A standing desk, set to sitting height. Nobody tells." },
  ι: { name: "plant wall", text: "A wall of moss and ferns. The air is noticeably better here." },
  φ: { name: "foosball table", text: "Foosball. The keeper rod is suspiciously worn." },
  α: { name: "espresso bar", pours: true },
  η: { name: "server rack", text: "Blinking lights. It's running the staging environment." },
  β: { name: "arcade cabinet", text: "INSERT TOKEN. High score: 9,999,999, by the CTO." },
  κ: { name: "trophy case", text: "Trophies for most tokens, longest streak and best demo day." },
  γ: { name: "aquarium", text: "Neon tetras. One is named Claude." },
  θ: { name: "ping-pong table", text: "Ping-pong. First to 11, loser writes the tests." },
  ω: { name: "gong", text: "Strike it when you ship to prod. Everyone will know." },
  λ: { name: "chandelier", walk: true, text: "Crystal chandelier. Series A money." },
  Γ: { name: "duck statue", text: "A golden rubber duck. It has heard every bug explained to it." },
  w: { name: "open offices", text: "Offices that are open for visitors." },
  // The company house's directory (`MAPS.hq`): E lists the building's offices, and walks you to a door.
  ς: { name: "office directory", text: "The office directory." },
  // The company's common room upstairs (`MAPS.common`): its own pieces, so nothing clashes.
  Ψ: { name: "window", text: "A big window. The sky out there is somebody else's problem." },
  Θ: {
    name: "wall of wins",
    text: "The wall of wins. Shipped, merged, launched: every win is up here, big or small.",
  },
  π: { name: "kitchen counter", text: "A kitchen counter. The oat milk has someone's name on it." },
  // Posters (`POSTERS`): on the building's top wall, so they never block a step.
  ...Object.fromEntries(
    POSTERS.map((p) => [p.ch, { name: `${p.name} poster`, text: `🖼 ${p.name}. ${p.text}` }]),
  ),
  // Personal offices' own furniture (`HOME_PIECES`): a seat, a rug to walk over, or just something to look at.
  ...Object.fromEntries(
    [...HOME_PIECES, ...ALL_CASE_PIECES].map((p): [string, TileKind] => [
      p.ch,
      {
        name: p.name.toLowerCase(),
        ...(p.text && { text: p.text }),
        ...(p.seat && { seat: p.seat }),
        ...(p.flat && { walk: true as const }),
      },
    ]),
  ),
};

/** The doors a festive theme dresses (wreaths, pumpkins, nisser): the Tavern's `I`, each company's `D`, and each shop's. */
export const FESTIVE_DOORS: readonly string[] = ["I", "D", ...Object.values(SHOP_DOOR_CHAR)];

/** `GameMap.find`'s answers, kept outside the map so two maps with the same tiles still compare equal. */
const found = new WeakMap<GameMap, Map<string, readonly [number, number][]>>();

/**
 * A map's tiles. `rows[0][0]` is tile (x0, y0): the town grows in every direction, so its tiles keep
 * their coordinates as it does (they can be negative); rooms start at (0, 0).
 */
export class GameMap {
  readonly width: number;
  readonly height: number;

  constructor(
    readonly id: MapId,
    readonly name: string,
    readonly rows: readonly string[],
    readonly x0 = 0,
    readonly y0 = 0,
    /** An office's wallpaper and floor (`decor.ts`), which the client draws; unset is the plain room. */
    readonly decor?: { wall?: string; floor?: string },
  ) {
    this.width = rows[0]!.length;
    this.height = rows.length;
  }

  /** Tile character; outside the map reads as a wall. */
  at(x: number, y: number): string {
    return this.rows[y - this.y0]?.[x - this.x0] ?? "W";
  }

  contains(x: number, y: number): boolean {
    return x >= this.x0 && y >= this.y0 && x < this.x0 + this.width && y < this.y0 + this.height;
  }

  /** A tile's slot in a flat array of `width × height`. */
  index(x: number, y: number): number {
    return (y - this.y0) * this.width + (x - this.x0);
  }

  kind(x: number, y: number): TileKind {
    return LEGEND[this.at(x, y)] ?? LEGEND.W!;
  }

  walkable(x: number, y: number): boolean {
    return this.kind(x, y).walk === true;
  }

  /** Every tile with character `ch`, in reading order. Kept per character: the rows never change. */
  find(ch: string): readonly [number, number][] {
    let byCh = found.get(this);
    if (!byCh) {
      byCh = new Map();
      found.set(this, byCh);
    }
    const hit = byCh.get(ch);
    if (hit) return hit;

    const out: [number, number][] = [];
    this.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === ch) out.push([x + this.x0, y + this.y0]);
      }
    });
    byCh.set(ch, out);
    return out;
  }
}

/**
 * The square's paving, lamp to lamp (`CORE` in town-tiles.ts): Sprint Race runs laps round its edge. South of it the
 * paving goes on between the two lawns (rows 16 and 17) to the road.
 */
export const PLAZA = { left: 1, top: 7, right: 19, bottom: 15 };

/** The rectangle the tiles cover, or null when there are none. */
export function tileBounds(
  tiles: readonly [number, number][],
): { x: number; y: number; w: number; h: number } | null {
  if (tiles.length === 0) return null;
  const xs = tiles.map(([x]) => x);
  const ys = tiles.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

/**
 * A company's plot is the number of its site (`town-plan.ts`): 0, 1, 2 and so on, outwards from the square. It keeps it
 * for good, and with it its house. A company's front door, in town tiles:
 */
export const doorOf = (plot: number): readonly [number, number] => siteLot(plot).door;

/** The plot whose front door is on (x, y), or null. */
export const plotAt = (x: number, y: number): number | null => siteAtDoor(x, y);

/** Where a new company builds: the lowest site nobody has, so a clearing somebody left is filled before the town grows. */
export function freePlot(plots: readonly number[]): number {
  const taken = new Set(plots);
  let n = 0;
  while (taken.has(n)) n++;
  return n;
}

/** The first plot number of when the town was a grid of blocks: (by + 500) · 1000 + (bx + 500), a few hundred out at most. */
const OLD_PLOTS = 100_000;

/**
 * Plots from when the town was a grid of blocks, as sites: whoever stood nearest the square gets the first free one.
 * Plots that are sites already stay as they are. Old to new, only for those that change.
 */
export function movedPlots(plots: readonly number[]): Map<number, number> {
  // The square's middle, where its four blocks met.
  const far = (plot: number) => Math.hypot((plot % 1000) - 500.5, Math.floor(plot / 1000) - 500.5);
  const old = plots.filter((p) => p >= OLD_PLOTS).sort((a, b) => far(a) - far(b) || a - b);
  const taken = plots.filter((p) => p < OLD_PLOTS);
  const out = new Map<number, number>();
  for (const p of old) {
    const site = freePlot(taken);
    taken.push(site);
    out.set(p, site);
  }
  return out;
}

/** Which way the door on (x, y) faces: a company's may look east, every other door in town looks south. */
export function frontOf(x: number, y: number): Front {
  const plot = plotAt(x, y);
  return plot === null ? "down" : siteLot(plot).front;
}

/**
 * The tile you step out onto from the door on (x, y), and the two beside it, left and right as you come out facing the
 * camera (the left one of a door that faces east lies nearer it): where papers, pumpkins and nisser are left.
 */
export const stepOf = (x: number, y: number) => doorstep([x, y], frontOf(x, y));

/** The ground a company's house, a shop or the Julemarked gate stands on. */
export const lotOf = (id: number | ShopId | "julemarked"): Lot =>
  typeof id === "number" ? siteLot(id) : fixedLot(id);

/** The town for these company plots. */
export function townMap(plots: readonly number[]): GameMap {
  const { rows, x0, y0 } = townTiles(plots);
  return new GameMap("town", "Town square", rows, x0, y0);
}

/**
 * Rebuilds the town for these company plots. ponytail: one town per process (the world actor on the
 * server, the page in a browser), so it's kept in MAPS like the fixed rooms.
 */
export function setTown(plots: readonly number[]): GameMap {
  MAPS.town = townMap(plots);
  return MAPS.town;
}

/** Where you arrive in town: the middle of the square. */
export const TOWN_SPAWN: [number, number] = [9, 11];

/** The door's column, in every office size: the room only grows right and down. */
export const OFFICE_DOOR_X = 5;

/**
 * An office `w` × `h`: walls round the floor, the trophy shelf at the top from x = 5, the pet bed in the
 * bottom right corner and the door in the bottom wall at `OFFICE_DOOR_X`. (14, 11) is the first office.
 */
export function officeRows(w: number, h: number): string[] {
  const floor = `W${"_".repeat(w - 2)}W`;
  const rows = Array.from({ length: h }, () => floor);
  rows[0] = "W".repeat(w);
  rows[1] = `W${"_".repeat(OFFICE_DOOR_X - 1)}UUUU${"_".repeat(w - OFFICE_DOOR_X - 5)}W`;
  rows[h - 2] = `W${"_".repeat(w - 3)}QW`;
  rows[h - 1] = `${"W".repeat(OFFICE_DOOR_X)}x${"W".repeat(w - OFFICE_DOOR_X - 1)}`;
  return rows;
}

export const MAPS: Record<MapId, GameMap> = {
  // Rebuilt from the companies in it (setTown); until then, just the square.
  town: townMap([]),
  // The floor; each company's building adds its hallways of office doors above it (hqMap).
  hq: new GameMap("hq", "Company house", [
    "WWWWWWWWWWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWWWWWWWWWW",
    "Wkk_b_b_b_b_p__dddd_oW",
    "W___b_b_b_b____cccc__W",
    "W____________________W",
    "W___b_b_b_b__________W",
    "W___b_b_b_b____dddd__W",
    "W______________cccc__W",
    "W____________________W",
    "W__==tt==____________W",
    "W__======____________W",
    "W__=ssss=____________W",
    "Wp____________ς_____pW",
    "WWWuWWWWWWWxWWWWWWWWWW",
  ]),
  // The company's common room, up the stairs `u` from its house: a lounge round a rug and a TV, a kitchenette
  // (fridge, counter, espresso bar, coffee machine, stools), a stage for stand-ups, a ping-pong and a foosball
  // table, a pet corner, a wall of wins, and windows. One exit, the stairs down. Members only (`portal`).
  common: new GameMap("common", "Common room", [
    "WWWWWWWWWWWWWWWWWWWWWWWW",
    "WΨΨWΨΨWΘΘΘΘWΨΨWΨΨWΨΨWWWW",
    "Wkk_p__________ψπππααopW",
    "W_______________v_v____W",
    "Weeξξee________________W",
    "Weeeeee________________W",
    "W______________________W",
    "W_ε_ε_ε_===tt===_θθθ___W",
    "W_______========_______W",
    "W_______=μ=ΩΩ=μ=___φφ__W",
    "W_______========_______W",
    "W_Q_____=ssssss=_______W",
    "Wp_____Λ________Λ_____pW",
    "WWWWWWWWWWWxWWWWWWWWWWWW",
  ]),
  // The Inn is the Tavern (26 by 16 inside; the 3D room is built from this plan): the bar along the north wall's west
  // end with a sealed cell for the barkeep (its floor is a rug, not `_`, so `restSpot` never beds anyone behind it),
  // the boards on the clear wall stretches (m, A, P and the bar tab J sit in wall tiles, so the floor in front of
  // them is free), the hearth in a nook of the north wall with its sofas, the stage and jukebox on the west wall,
  // four-sided dining tables and booths round a two-wide aisle from the door, a coat stand by it, and the stairs
  // in the corners (S down in the south-east, u up in the south-west). The tip jar stands on the bar; the
  // chalkboard on the floor by the barrels; the world clocks (◷) hang on the north wall by the hearth. One exit,
  // so `roomEntry` still finds it.
  inn: new GameMap("inn", "The Tavern", [
    "WWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    "WWWWWWWWWWWWmmWAAAA?◷◷WWWWWW",
    "Wkkkkkkk=hho__K______PffPkkW",
    "W=========h_________======pW",
    "Waaayaaa$aa_________s====s_W",
    "J__v_v_v_v____cc____==nn==_W",
    "J____________cnnc___==ss==_W",
    "J_____________cc___________W",
    "J______cc___cc_______cc____W",
    "Wz____cnnc_cnnc_____cnnc___W",
    "Wee____cc___cc_______cc____W",
    "Wee________________________W",
    "Wee________________________W",
    "Wve________________________W",
    "Wee_______________________hW",
    "Wp__BB__BB____________BB___W",
    "W___nn__nn____________nn__SW",
    "Wu__BB__BB_OO_________BB_p_W",
    "WWWWWWWWWWWWWxWWWWWWWWWWWWWW",
  ]),
  // Upstairs at the Tavern: the beds of everyone without a company (`homeRoom`), who show as a head count
  // asleep. One exit, the stairs down.
  upstairs: new GameMap("upstairs", "Upstairs", [
    "WWWWWWWWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWWWWWWWW",
    "Wb_b_b_b_b_b_b_b_bpW",
    "Wb_b_b_b_b_b_b_b_b_W",
    "W__==============__W",
    "W__________________W",
    "Wb_b_b_b_b_b_b_b_b_W",
    "Wb_b_b_b_b_b_b_b_b_W",
    "Wp_______________p_W",
    "WWWWWWWWWWxWWWWWWWWW",
  ]),
  // The net cafe under the Tavern: racks, the livestream screen and two wall terminals on the back wall,
  // five cabinets (one per game, in `CABINET_GAMES` order), a row of PC pairs, a foosball table and a sofa, the
  // poker table (`♠`, six `♣` chairs) and the roulette table (`♦`, four `♥` spots above it and four below). Its one exit is the stairs up.
  basement: new GameMap("basement", "The Basement", [
    "WWWWWWWWWWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWWWWWWWWWW",
    "WηηηηηηEEEEEEMMiδδ__pW",
    "W____________________W",
    "W_CCCCC____________Π_W",
    "W____________________W",
    "W_φφ____ζζ_ζζ_ζζ_ζζ__W",
    "W_______cc_cc_cc_cc__W",
    "W___♣♣_______________W",
    "W__♠♠♠♠♣____♥♥♥♥_____W",
    "W_♣♠♠♠♠_____♦♦♦______W",
    "W___♣♣______♦♦♦______W",
    "W_ssss______♥♥♥♥___p_W",
    "WWWWWWWWWWxWWWWWWWWWWW",
  ]),
  // Everyone's office, before what they dropped in it (`mapOf`): the first size (`OFFICE_SIZES`[0], office.ts:
  // keep them in step). Bigger ones are bought, per owner (`officeMap`, office.ts). A pet bed (`Q`, a prop:
  // nothing can be dropped on it) sits in the bottom right corner.
  office: new GameMap("office", "Office", officeRows(14, 11)),
  // The four shops (`shoprooms.ts`): the 3D shops' interiors, tile for tile.
  "shop-furniture": new GameMap("shop-furniture", SHOPS.furniture.name, SHOPS.furniture.rows),
  "shop-clothes": new GameMap("shop-clothes", SHOPS.clothes.name, SHOPS.clothes.rows),
  "shop-barber": new GameMap("shop-barber", SHOPS.barber.name, SHOPS.barber.rows),
  "shop-pets": new GameMap("shop-pets", SHOPS.pets.name, SHOPS.pets.rows),
  "shop-natmarked": new GameMap("shop-natmarked", SHOPS.natmarked.name, SHOPS.natmarked.rows, 0, 0, {
    wall: "natmarked",
    floor: "natmarked",
  }),
  "shop-market": new GameMap("shop-market", SHOPS.market.name, SHOPS.market.rows),
  "shop-guns": new GameMap("shop-guns", SHOPS.guns.name, SHOPS.guns.rows),
  // The Julemarked's courtyard, through the gate: a walled outdoor market (`julemarked.ts`), paved with the
  // square's paving and drawn outdoors (sky, snow, weather).
  julemarked: new GameMap("julemarked", "Julemarked", julemarkedRows()),
  // The raid: the boss on its dais, and arcs of war desks facing it. Whoever has agents running is drawn
  // at one (web/src/game/raid.ts); the desks and seats are props, so visitors walk the aisles.
  dungeon: new GameMap("dungeon", "Raid Dungeon", [
    "WWWWWWWWWWWWWWWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWWWWWWWWWWWWWWW",
    "WqqjqqqqjqqqqqqqqqjqqqqjqqW",
    "WqqqqqqqqqqZZZZZqqqqqqqqqqW",
    "WqqqqqqqqqqZZZZZqqqqqqqqqqW",
    "WqqqqqqqqqqZZZZZqqqqqqqqqqW",
    "WqqqqqqqqqqqqqqqqqqqqqqqqqW",
    "WqqqqqqlqqqqqqqqqqqlqqqqqqW",
    "WqqqqqqrqlqlqlqlqlqrqqqqqqW",
    "WqqqqqqqqrqrqrqrqrqqqqqqqqW",
    "WqqqqlqlqqqqqqqqqqqlqlqqqqW",
    "WqqqqrqrqlqlqlqlqlqrqrqqqqW",
    "WqqlqqqqqrqrqrqrqrqqqqqlqqW",
    "WqqrqlqlqqqqqqqqqqqlqlqrqqW",
    "WqqqqrqrqlqlqlqlqlqrqrqqqqW",
    "WlqlqqqqqrqrqrqrqrqqqqqlqlW",
    "WrqrqlqlqqqqqqqqqqqlqlqrqrW",
    "WqqqqrqrqlqlqlqlqlqrqrqqqqW",
    "WqqqqqqqqrqrqrqrqrqqqqqqqqW",
    "WqqqqqqqqqqqqqqqqqqqqqqqqqW",
    "WWWWWWWWWWWWWxWWWWWWWWWWWWW",
  ]),
};
