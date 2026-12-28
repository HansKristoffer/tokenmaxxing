import type { AgentDone, AgentsNow, AgentsReport } from "@tokenmaxxing/core/agents-now.ts";
import { BARKEEP, mayRemark } from "@tokenmaxxing/core/barkeep.ts";
import { chairAt, pokerChairs, rouletteSpots, rouletteTable, spotAt } from "@tokenmaxxing/core/basement.ts";
import { BOTS, between, chase, isBot, lineFor, pick, toCoffee, wander } from "@tokenmaxxing/core/bots.ts";
import {
  byGarage,
  type CarAnswer,
  carModel,
  FORECOURT,
  iconOf,
  onTwoWheels,
  PAINTS,
  REACH,
  STEP_OUT_SPEED,
  TAKE_REACH,
} from "@tokenmaxxing/core/cars.ts";
import {
  BURN_FRESH_MS,
  type Burn,
  COP,
  COP_CHASE_MS,
  chargeOf,
  pullOverLine,
  speeder,
  ticketLine,
  writeTicket,
} from "@tokenmaxxing/core/cop.ts";
import { danceAt, danceId, isFree } from "@tokenmaxxing/core/dances.ts";
import {
  type ThingLeft,
  type ThingUsed,
  thingAt,
  thingById,
  USES_PER_MIN,
} from "@tokenmaxxing/core/district.ts";
import { clearSpot, type DriveGround, groundOf } from "@tokenmaxxing/core/drive.ts";
import { type Barrel, barrelUp, HITS, isBarrel, WHACK_MS } from "@tokenmaxxing/core/fastelavn.ts";
import { festiveAt } from "@tokenmaxxing/core/festive.ts";
import {
  type Angling,
  CAST_COOLDOWN_MS,
  type CastReply,
  type FishingCast,
  fishingPhase,
  fishingWater,
  type Landing,
  newCast,
  pondTime,
  type ReelReply,
  rollCatch,
} from "@tokenmaxxing/core/fishing.ts";
import type { BreakoutNews } from "@tokenmaxxing/core/fps/breakout.ts";
import type { RoyaleNews } from "@tokenmaxxing/core/fps/royale.ts";
import { type HouseAt, townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import {
  findSpot,
  propTiles,
  type Seat,
  type Spot,
  seatsFor,
  spotSize,
} from "@tokenmaxxing/core/games/gather.ts";
import type { GameId } from "@tokenmaxxing/core/games/types.ts";
import {
  type Plot,
  type Stone,
  sameStones,
  stoneAt,
  stonesOf,
  tend,
  withChanges,
} from "@tokenmaxxing/core/graveyard.ts";
import { doorSteps } from "@tokenmaxxing/core/halloween.ts";
import { isTruck } from "@tokenmaxxing/core/jdag.ts";
import {
  type Jukebox,
  settle as settleJukebox,
  skipNeeded,
  start,
  voteSkip,
  votesOf,
  wire,
} from "@tokenmaxxing/core/jukebox.ts";
import { CROWD, type Keynote, keynoteTalk, liveKeynote, sameKeynotes } from "@tokenmaxxing/core/keynote.ts";
import { activeLaunches, isStand, type Launch, sameLaunches } from "@tokenmaxxing/core/launch.ts";
import type { LootNews } from "@tokenmaxxing/core/loot.ts";
import { doorOf, type GameMap, lotOf, setTown, stepOf, TOWN_SPAWN } from "@tokenmaxxing/core/maps.ts";
import { isNytarProp } from "@tokenmaxxing/core/nytar.ts";
import {
  assignSlots,
  canHang,
  canTurn,
  clearOffice,
  type Door,
  doorsFor,
  HQS,
  OFFICE_LEVEL,
  OFFICE_MAPS,
  OFFICE_PIECES,
  officeTier,
  rotOf,
  setHq,
  setOffice,
  sideways,
  wallSpot,
  withPieces,
} from "@tokenmaxxing/core/office.ts";
import { CROSSING, inOldTown, isRoadway, ROAD } from "@tokenmaxxing/core/old-town.ts";
import { isPetAct, PET_COOLDOWN_MS, type PetAct } from "@tokenmaxxing/core/pets.ts";
import {
  type Outage,
  onBlanket,
  PICNIC_NOTICE,
  PICNIC_SEATS,
  sameOutage,
} from "@tokenmaxxing/core/picnic.ts";
import {
  type Action,
  act,
  holeOf,
  leave,
  newTable,
  PokerError,
  wire as pokerWire,
  ready,
  release,
  seatOf,
  settled,
  sitDown,
  tick,
} from "@tokenmaxxing/core/poker.ts";
import { type SetOut, startOf } from "@tokenmaxxing/core/practice.ts";
import { NO_PRESTIGE } from "@tokenmaxxing/core/prestige-run.ts";
import { checkDrawing, drawnRoute, drawWays } from "@tokenmaxxing/core/race-draw.ts";
import type { Ways } from "@tokenmaxxing/core/race-ways.ts";
import {
  betRefused,
  type Call,
  checkCall,
  courseIn,
  courseOf,
  DRAWN,
  fewest,
  LIMITS,
  LOANER,
  layOf,
  type Race,
  type Route,
  slotOf,
  tuned,
} from "@tokenmaxxing/core/races.ts";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import {
  BETTING_MS,
  type Bet,
  colorOf,
  nextPhase,
  RESULT_MS,
  ROULETTE_HISTORY,
  type RouletteOutcome,
  type RoulettePhase,
  type RouletteSeat,
  type RouletteSpin,
  type RouletteState,
  SPIN_MS,
  SPOTS,
} from "@tokenmaxxing/core/roulette.ts";
import { isBonfire } from "@tokenmaxxing/core/sankthans.ts";
import { canDropIn, itemById } from "@tokenmaxxing/core/shop.ts";
import { shopOfRoom } from "@tokenmaxxing/core/shoprooms.ts";
import { iceOver, sameWeather, type Weather } from "@tokenmaxxing/core/sky.ts";
import { doorKey as doorstepKey, type Knock } from "@tokenmaxxing/core/spooky.ts";
import { milestoneLine, NO_STARS, readStars, type Stars, type StarsState } from "@tokenmaxxing/core/stars.ts";
import {
  afterRead,
  type Leader,
  NO_STATUE,
  type StatueAdmin,
  type StatueState,
  sameLeader,
  shownStatue,
  unveilLine,
  withPin,
} from "@tokenmaxxing/core/statue.ts";
import { cartOpen, facesCart, hasPolse, isCart, POLSE, stepPace } from "@tokenmaxxing/core/street.ts";
import { hasSpecial, SPECIAL, serveUntil, specialBuff, specialOn } from "@tokenmaxxing/core/tavern.ts";
import { townLimits } from "@tokenmaxxing/core/town-limits.ts";
import {
  baseMap,
  CHAT_HISTORY,
  type ChatLine,
  type CompanyInfo,
  companyOfRoom,
  cupsLeft,
  cutsOff,
  DIRS,
  DORM,
  DROPS,
  type Drop,
  drinkCoffee,
  dropCovers,
  dropName,
  dropTiles,
  type Facing,
  facingOf,
  furnitureFits,
  type GameStatus,
  type Houses,
  homeRoom,
  houseTier,
  IDLE_MS,
  isDiagonal,
  isFacing,
  isWay,
  JUMP_MS,
  type Moves,
  mapOf,
  memberRoomOf,
  mentionsIn,
  type Notice,
  noFurniture,
  outsideDoor,
  ownerOfOffice,
  type Place,
  type PlayerInfo,
  type PlayerPos,
  type PlayerState,
  type PlayerView,
  parseRoom,
  pieceOfDrop,
  portal,
  RAIDERS_SHOWN,
  type Raiders,
  type RoomId,
  restSpot,
  roomEntry,
  route,
  type Snapshot,
  STEP_BURST,
  type StepResult,
  setDrops,
  stepCost,
  stepTarget,
  TICK_MS,
  takeStep,
  townSpawn,
  WORKING_MS,
  type WorldGame,
  writeMoves,
} from "@tokenmaxxing/core/world.ts";
import { must, sortBy } from "hanzio";
import { actor, UserError } from "rivetkit";
import { db } from "rivetkit/db";
import { AgentCounts } from "../agents-counts.ts";
import { putAwayNotice } from "../furniture-notices.ts";
import { fetchStars, STARS_EVERY_MS } from "../github-stars.ts";
import { loadPlots, migrateGraveyard, savePlots } from "../graveyard.ts";
import { checkGrid, GRID_EVERY_MS, type GridState, initialGrid } from "../grid.ts";
import { checkModels, LAUNCHES_EVERY_MS } from "../launch.ts";
import { checkOutage, forced, OUTAGE_EVERY_MS } from "../picnic.ts";
import { RateLimiter } from "../rate-limit.ts";
import { readLeader, STATUE_EVERY_MS, STATUE_RETRY_MS } from "../statue.ts";
import { counts, TavernClock } from "../tavern-clock.ts";
import type { Whack } from "../town/fastelavn.ts";
import { trickOrTreatOn } from "../town/halloween.ts";
import type { OpenOffice } from "../town/offices.ts";
import { raceBetsRef, raceRef } from "../town/races.ts";
import {
  alight,
  allCars,
  beat,
  board,
  type CompanyCar,
  carOf,
  carOn,
  move as moveCar,
  newFleet,
  obstacles,
  ownCar,
  type Pace,
  type Parking,
  reachOf,
  removeCar,
  repark,
  report,
  riders,
  SLACK,
  setCompanyCars,
  shift,
  shown,
  speedNow,
  stepOff,
  type TownCar,
  takeNews,
  takeOut,
} from "../town-cars.ts";
import {
  allPractices,
  beatPractices,
  type LivePractice,
  newPractices,
  practiceOf,
  practiceWith,
  practised,
  setOut,
  stopPractice,
  takePractices,
} from "../town-practice.ts";
import {
  allRaces,
  beatRace,
  endRace,
  enterRace,
  entryRefused,
  isOnGrid,
  isRacing,
  type LiveRace,
  newRaces,
  nextRaceId,
  openRace,
  raced,
  raceOn,
  raceWith,
  takeRaces,
  toGrid,
  withdraw,
} from "../town-races.ts";
import { parseChatText } from "../validate.ts";
import {
  fetchPollen,
  fetchWeather,
  initialWeather,
  POLLEN_EVERY_MS,
  pinnedSeason,
  pinnedTheme,
  pinnedWeather,
  WEATHER_EVERY_MS,
} from "../weather.ts";
import { KEPT_TABLE, Kept } from "./kept.ts";
import {
  all,
  authenticate,
  background,
  type Caller,
  type ConnParams,
  callerFrom,
  callerOf,
  limit,
  Memo,
  main,
  requireInternal,
  requireMain,
  requireUser,
  type Sql,
  type TxSql,
  waitForTick,
} from "./shared.ts";
import type { Office, PlayerCore } from "./town.ts";

interface WorldPlayer extends PlayerCore, Place {
  state: PlayerState;
  lastAgentAt: number;
  liveAgents: number;
  /** Tokens a minute over the 10 minutes before their last sync (optional: older state has none). */
  burn?: number;
  /** Where they were when sent to bed or desk, so they come back there. */
  back?: (Place & { state: "idle" | "sit" }) | null;
  /** In a long game (Tokenmaxxing): their desk at the arena, which replaces their bed until it ends. */
  arena?: Seat | null;
  /** Optional: players from before coffee have had none. */
  coffeeUntil?: number;
  /** Optional, like coffee: when their pølse wears off. */
  polseUntil?: number;
  /** Optional too: when the Tavern's special wears off. */
  specialUntil?: number;
  /** Online with no input for `IDLE_MS`; cleared by the next input. */
  dozing?: boolean;
  /** The dance they're doing (`DANCES`), since when; none once they step, sit, rest or come back. */
  dance?: number;
  danceSince?: number;
  /** Squatting (`sneak`): in memory only, cleared by sitting down, resting, the shooter and coming back. */
  sneaking?: boolean;
  /** Their line in the pond and their last catch, for everyone to see (`fishingCast`, `fishingReel`). */
  angling?: Angling | null;
  landing?: Landing | null;
}

interface WorldState {
  seeded: boolean;
  players: Record<string, WorldPlayer>;
  companies: Record<string, CompanyInfo>;
  /** Games on show in town. */
  games: Record<string, WorldGame>;
  /** Each office's decor and size, by owner: `town`'s, sent on wake (`seed`). No entry is a plain one: `officeOf`. */
  offices: Record<string, Office>;
  /**
   * Each office owner's door slot in their company's building (`assignSlots`), by user id.
   */
  doorSlots: Record<string, { company: number; slot: number }>;
  /**
   * The repo's GitHub stars and the last milestone celebrated (`core/stars.ts`), kept so a restart never
   * sets off the same fireworks again.
   */
  stars: StarsState;
  /**
   * The statue of the #1 model (`core/statue.ts`): the last leader read and the admin's pin, kept here so a
   * restart or a broken feed still has one on the plinth.
   */
  statue: StatueState;
}

/** What a new world keeps; a world kept before some of these existed gets the rest on load. */
const freshWorld = (): WorldState => ({
  seeded: false,
  players: {},
  companies: {},
  games: {},
  offices: {},
  doorSlots: {},
  stars: NO_STARS,
  statue: NO_STATUE,
});

/** A joined connection and its player. */
interface Tab {
  conn: Conn;
  userId: number;
}

const CHAT_KEEP = 200;
/** The shortest time between two coins in the fountain. */
const TOSS_MS = 3_000;

/** What a cup says, by how many are in your system. */
const COFFEE_LINES = [
  "☕ A fresh cup. You feel a little buzz.",
  "☕☕ Second cup. Your fingers tap on their own.",
  "☕☕☕ Third cup. You could refactor the whole monorepo right now.",
  "☕☕☕☕ Fourth cup. You can hear colours.",
  "☕☕☕☕☕ Fifth cup. Your heart is running at 10 Hz.",
  "☕☕☕☕☕☕ The machine refuses to make it any stronger. You vibrate anyway.",
];
const CHAT_PER_MIN = 20;
/** Dances started or stopped a minute: each one goes to the whole room. */
const DANCES_PER_MIN = 30;
/** Squats in ten seconds: bobbing up and down at each other is fine, but each goes to the whole room. */
const SNEAKS_PER_10S = 25;
/** Poker actions a player may take a minute: a hand is a few dozen at most. */
const POKER_PER_MIN = 120;
const ROULETTE_PER_MIN = 120;
const TAKES_PER_MIN = 12;
const HORNS_PER_MIN = 40;
const RACE_ACTS_PER_MIN = 40;
/** Races called, which the whole town hears of; and courses drawn to practise, which take a moment to work out. */
const RACE_CALLS_PER_MIN = 8;
/**
 * In a race a car may seem to go this much faster than it can, over time: there is money on it.
 * ponytail: that and the gates are all that is checked; a client that lies could still take its corners flat out. Run
 * `stepCar` here on what is pressed, as the shooter does, if the stakes (`MAX_STAKE`) ever make that worth somebody's while.
 */
const RACE_SLACK = 1.03;
const keynoteBadge = (title: string) =>
  `📽️ Watch party! You were at the Tavern for ${title}. It's on your card now.`;
/** The keynote watch party: the schedule is asked of `town` this often (and pushed by it on a change). */
const KEYNOTES_EVERY_MS = 5 * 60_000;
/** Whoever is in the Tavern while a keynote is on gets its badge: looked at this often. */
const WATCH_EVERY = 50; // ticks
/** At the watch party, a bot in the crowd says something this often, and hops for joy about once in this many steps. */
const CHEER_EVERY_MS: [number, number] = [10_000, 25_000];
const HOP_ONE_IN = 25;
/** At most this many drops on one room's floor (an office holds `OFFICE_PIECES`). */
const DROPS_PER_ROOM = 30;
const REST_CHECK_EVERY = 10; // ticks
/**
 * `WORLD_PERF=1` (the load test, `scripts/perf/load.ts`): how long each tick took and how late it
 * started, in ms, on stdout once a second.
 */
const PERF = process.env.WORLD_PERF === "1" ? { tick: [] as number[], lag: [] as number[], at: 0 } : null;

function perfTick(began: number, ended: number): number {
  const now = performance.now();
  PERF!.tick.push(now - began);
  PERF!.lag.push(began - ended - TICK_MS);
  if (now - PERF!.at >= 1000) {
    console.log(`[perf] ${JSON.stringify({ tick: PERF!.tick, lag: PERF!.lag })}`);
    Object.assign(PERF!, { tick: [], lag: [], at: now });
  }
  return now;
}
/** Head counts go to every connection, so at most once a second: a burst of joins changes them every tick. */
const COUNTS_EVERY = 10; // ticks
/** How often the world is saved: a crash loses at most this much of where everyone stood. */
const SAVE_EVERY = 10; // ticks
/** How often the dungeon hears who's raiding. */
const RAIDERS_EVERY_MS = 1000;
/** Bots take a step every this many ticks: a stroll. */
const BOT_STEP_EVERY = 3;
/** How long a bot stands around between walks, and after saying something. */
const BOT_PAUSE_MS: [number, number] = [2_000, 12_000];
const BOT_TALK_PAUSE_MS = 4_000;
/** The chance a bot done with a walk tags along after someone online in town instead (by default), and for how long. */
const BOT_FOLLOW_CHANCE = 0.08;
const BOT_FOLLOW_MS: [number, number] = [20_000, 60_000];
/** How soon a bot that starts following someone says something to them. */
const BOT_GREET_MS: [number, number] = [3_000, 10_000];
/** The chance a bot done with a walk goes for coffee instead, and how many cups it has there. */
const BOT_COFFEE_CHANCE = 0.15;
const BOT_CUPS: [number, number] = [1, 3];

/** A bot's plans, kept in memory: a restart just starts it on a new walk. */
interface BotRun {
  path: Facing[];
  restUntil: number;
  sayAt: number;
  /** Who it's tagging along after, until `followUntil`. */
  following: number | null;
  followUntil: number;
  /** On its way to coffee: how to face the machine when it gets there. */
  coffee: Facing | null;
  /** Cups in its system after coffee, until it's said something about it. */
  cups: number;
}

const view = (p: WorldPlayer, online: boolean): PlayerView => ({
  id: p.id,
  name: p.name,
  look: p.look,
  level: p.level,
  companyId: p.companyId,
  ...(p.prestige && p.prestige.rank > 0 ? { prestige: p.prestige } : {}),
  liveAgents: p.liveAgents,
  online: online || isBot(p.id),
  coffeeUntil: p.coffeeUntil ?? 0,
  polseUntil: p.polseUntil ?? 0,
  specialUntil: p.specialUntil ?? 0,
  dozing: online && !!p.dozing,
  desk: p.desk ?? 0,
  // Only on their feet: a seat, a bed or a game puts the dance down (`stopDance`).
  dance: p.state === "idle" ? (p.dance ?? 0) : 0,
  danceSince: p.state === "idle" ? (p.danceSince ?? 0) : 0,
  ...(p.sneaking && p.state === "idle" && online ? { sneaking: true as const } : {}),
  // Fishing is on your feet at the bank, and only while you're there to hold the rod.
  angling: p.state === "idle" && online ? (p.angling ?? null) : null,
  landing: p.state === "idle" && online ? (p.landing ?? null) : null,
  x: p.x,
  y: p.y,
  facing: p.facing,
  state: p.state,
});

/** What everyone else is told of a player: their view without where they stand. */
const info = (p: WorldPlayer, online: boolean): PlayerInfo => {
  const { x: _x, y: _y, facing: _facing, state: _state, ...shared } = view(p, online);
  return shared;
};

const pos = (p: WorldPlayer): PlayerPos => [p.id, p.x, p.y, p.facing, p.state];

/** The world's memory (`c.vars`); its type is `Vars`. */
async function makeVars(d: TxSql) {
  const kept = await Kept.load<WorldState>(d, ["players"], freshWorld);
  const state = kept.value as Partial<WorldState>;
  for (const [key, value] of Object.entries(freshWorld())) (state as Record<string, unknown>)[key] ??= value;
  return {
    /** Where everyone is, and what else outlives a restart: saved from the loop (`SAVE_EVERY`). */
    state: kept.value,
    kept,
    /** Who each connection is, from when it connects (`callerOf`). */
    callers: new Map<string, Caller>(),
    /** The tick (`onWake`). */
    loop: null as Promise<void> | null,
    /** Open game connections per player. */
    online: new Map<number, number>(),
    /**
     * Each connection that has joined, by its id: whose it is, and its handle to send through. Kept as tabs
     * join and leave, not asked of RivetKit: `c.conns` builds a handle for each connection in its native side
     * and `conn.id` is another call each; with 300 players that was a seventh of the server's time.
     */
    tabs: new Map<string, Tab>(),
    /** Joined tabs indexed by userId and by current room, so sends never scan every connection. */
    tabsByUser: new Map<number, Set<Tab>>(),
    tabsByRoom: new Map<RoomId, Set<Tab>>(),
    /** Offline players that still need `settle()` checks (working, in arena, or not yet away). */
    settleWatch: new Set<number>(),
    /** Players indexed by room, so room queries and snapshots never scan every registered player. */
    playersByRoom: new Map<RoomId, Set<WorldPlayer>>(),
    playerRoom: new Map<number, RoomId>(),
    /** Cached town house views; reused across snapshots until `markHousesStale`. */
    cachedHouses: null as { inside: Houses; lights: number[] } | null,
    /** Room just returned by `join()` for a single-tab player, so `flush()` skips a duplicate snapshot. */
    joinedRoom: new Map<number, RoomId>(),
    /** Players that moved or changed room since the last tick. */
    dirty: new Set<number>(),
    /** The room each player was last announced in. */
    announced: new Map<number, RoomId>(),
    /** Players last announced as asleep at the Inn: counted there, not shown (see `counted`). */
    hidden: new Set<number>(),
    steps: new Map<number, { budget: number; at: number }>(),
    /**
     * When each online player last did something, for dozing off (`settle`). In memory, where `join` sets
     * it: kept, it would be a write on every step.
     */
    lastInput: new Map<number, number>(),
    /** When each player last did each thing that has a cooldown (`tooSoon`), so a held key can't flood anyone. */
    lastDid: new Map<number, Partial<Record<Deed, number>>>(),
    fishing: new Map<number, FishingCast>(),
    /** The fastelavn barrel as `town` last said (null off the day). */
    barrel: null as Barrel | null,
    chat: new RateLimiter(CHAT_PER_MIN, 60_000),
    /** Each room's recent chat, once a snapshot has asked for it (`chatOf`). */
    chatLines: new Memo<RoomId, ChatLine[]>(),
    dances: new RateLimiter(DANCES_PER_MIN, 60_000),
    sneaks: new RateLimiter(SNEAKS_PER_10S, 10_000),
    occupancy: "",
    /** How many are in the shooter, as last sent. */
    fpsCount: 0,
    /** The Battle Royale the arena last told of. */
    royale: null as RoyaleNews | null,
    /** And the breakout. */
    breakout: null as BreakoutNews | null,
    /** The last `houses` sent to town, as JSON. */
    houses: "",
    /** Someone in a house moved, changed or left since then: `houses` is worked out again. */
    housesStale: true,
    /** The last `raiders` sent to the dungeon, as JSON, and when. */
    raiders: "",
    raidersAt: 0,
    bots: new Map<number, BotRun>(),
    /** The outage picnic: one status check for everyone (`picnic.ts`), kept when a check fails. */
    outage: null as Outage | null,
    /** New models from OpenRouter's list (`launch.ts`): one read for everyone, kept when a read fails. */
    launches: [] as Launch[],
    /** Every pool model seen in that list (`graveyard.ts`, kept in SQLite), and the stones it shows. */
    plots: [] as Plot[],
    graves: [] as Stone[],
    /** The keynote watch parties (`keynote.ts`): `town`'s schedule, still to come or on, soonest first. */
    keynotes: [] as Keynote[],
    /** Counts `town`'s pushes, so a poll that was asked before the latest push can't put back the list it replaced. */
    keynotesPushed: 0,
    /** Badges for a keynote asked of `town` already (`keynoteId:userId`), so being there costs one call. */
    watched: new Set<string>(),
    cop: { burns: new Map(), ticketed: new Map(), chase: null, freeAt: 0 } as CopVars,
    /** Who has agents at work right now, as their computers last said (`agentsNow`). */
    agents: new AgentCounts(),
    /** Visits already sent to `town` today (`countVisit`), so a door in and out costs one write. */
    visited: { day: "", keys: new Set<string>() },
    /** The sky: one fetch for everyone (`weather.ts`), kept when a fetch fails. */
    weather: initialWeather(),
    /** The power grid: one read for everyone (`grid.ts`), kept when a read fails. */
    grid: initialGrid() as GridState,
    /** Green hours `town` has been told about, so each is sent until it lands, then not again. */
    greenSent: new Set<number>(),
    /** When each of `FEEDS` is read next; one that isn't here yet is due. */
    due: {} as Partial<Record<keyof typeof FEEDS, number>>,
    /** Minutes in the Tavern since the last flush (`tavernBeat`). */
    tavern: new TavernClock(),
    /** When the barkeep last mentioned an award. */
    remarkAt: 0,
    /** The Tavern's jukebox (`core/jukebox.ts`). In memory only. */
    jukebox: null as Jukebox,
    /** The last jukebox state sent to the room, to send again only when it changes. */
    jukeKey: "",
    /**
     * The Tavern's poker table (`core/poker.ts`). In memory only: the town holds the stacks (`town/poker.ts`)
     * and hands them back if this actor wakes without its table. Never kept, in snapshots or in logs: the
     * deck and the hole cards.
     */
    poker: newTable(),
    /** The last table sent to the room (its `v`), each player's hole cards last sent to them, and who is sitting down. */
    pokerSent: -1,
    pokerHole: new Map<number, string>(),
    pokerBusy: new Set<number>(),
    pokerFlushing: false,
    /** After a failed settle: not again before this. */
    pokerRetryAt: 0,
    pokerActs: new RateLimiter(POKER_PER_MIN, 60_000),
    /** The cars in town (`town-cars.ts`), and the walls they are driven into, built when first asked for. */
    fleet: newFleet(),
    ground: null as DriveGround | null,
    takes: new RateLimiter(TAKES_PER_MIN, 60_000),
    horns: new RateLimiter(HORNS_PER_MIN, 60_000),
    /** The street races (`town-races.ts`). In memory only: `town` holds the coins, and gives them back on a wake. */
    races: newRaces(),
    /** Who practises what (`town-practice.ts`). In memory only, and nothing hangs on it. */
    practices: newPractices(),
    raceActs: new RateLimiter(RACE_ACTS_PER_MIN, 60_000),
    raceCalls: new RateLimiter(RACE_CALLS_PER_MIN, 60_000),
    /** The course that grows with the town, worked out when first asked for since the town last changed. */
    limits: null as { of: DriveGround; route: Route | null } | null,
    /** The town as courses are drawn on it, likewise. */
    drawing: null as { of: DriveGround; ways: Ways } | null,
    /** How the things of the quarters that stay as they are left (`stays`) were left. In memory only. */
    things: {} as Record<string, ThingLeft>,
    uses: new RateLimiter(USES_PER_MIN, 60_000),
    /** The net cafe's roulette table: who holds a spot, the last spin, the recent pockets. In memory only. */
    roulette: newRoulette(),
    rouletteActs: new RateLimiter(ROULETTE_PER_MIN, 60_000),
  };
}

export const world = actor({
  createVars: (c) => makeVars(c.db),
  db: db({
    onMigrate: async (d) => {
      await d.execute(KEPT_TABLE);
      await d.execute(`CREATE TABLE IF NOT EXISTS chat (
        id INTEGER PRIMARY KEY, room TEXT NOT NULL, user_id INTEGER NOT NULL,
        name TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)`);
      await d.execute("CREATE INDEX IF NOT EXISTS chat_room ON chat (room, id)");
      // Bots used to talk in the chat; they only talk over their heads now.
      await d.execute("DELETE FROM chat WHERE user_id < 0");
      await migrateGraveyard(d);
    },
  }),
  onCreate: (c) => requireMain(c),
  onWake: async (c) => {
    const v = c.vars;
    const ctx = {
      vars: v,
      db: c.db,
      client: () => c.client(),
      broadcast: (name: string, ...args: unknown[]) => c.broadcast(name, ...args),
    };
    // Every floor, and every office's decor and size, are `town`'s: the world only keeps them in memory.
    // ponytail: `seed` sends everyone every time, for the floors; split it if that gets big.
    const seed = await main(c.client()).town.seed();
    // First start (or a wiped world): everyone too, put to bed.
    if (!v.state.seeded) {
      for (const p of seed.players) upsert(v.state, p, v);
      v.state.seeded = true;
    }
    // The companies are `town`'s whole: where each stands (`movePlots`), and what its people used by now.
    v.state.companies = Object.fromEntries(seed.companies.map((co) => [co.id, co]));
    v.state.offices = seed.offices;
    v.plots = await loadPlots(c.db);
    v.graves = stonesOf(v.plots);
    // The arena went down with the last world: whoever was in it is back on their feet.
    // Likewise the cars, which are memory: nobody is in one.
    for (const p of Object.values(v.state.players))
      if (p.state === "fps" || p.state === "drive") p.state = "idle";
    for (const id of Object.keys(v.state.players)) buildOffice(v.state, Number(id));
    delete (v.state as { drops?: unknown }).drops; // kept here before `seed` carried them
    placeBots(v.state);
    rebuildPlayerIndex(v);
    tidyInn(v);
    buildTown(v.state);
    for (const id of Object.keys(v.state.companies)) buildHq(v.state, Number(id));
    // Tidying and building move people without the index: it's made again from where they are now.
    rebuildPlayerIndex(v);
    // A release may have built where somebody was standing.
    const town = mapOf("town");
    for (const p of Object.values(v.state.players))
      if (p.room === "town" && !town.kind(p.x, p.y).walk && !town.kind(p.x, p.y).seat)
        Object.assign(p, nearestOpen(v, [p.x, p.y]) ?? townSpawn());
    watchOffline(v, Date.now());
    v.kept.markAllDirty("players");
    // `seed` is every floor: what was here before sleeping (a drop whose call failed, say) goes.
    for (const room of DROPS.keys()) setDrops(room, []);
    for (const d of seed.drops) lay(ctx, d);
    // What lies where a house stands since the last start goes back to whoever dropped it.
    const buried = liftMisplaced(ctx, "town");
    if (buried.length > 0)
      void main(c.client())
        .town.returnDrops(buried)
        .catch((err) => console.warn(`[drops] return: ${String(err)}`));
    // The company cars are `town`'s rows: parked by their houses again.
    for (const id of Object.keys(v.state.companies))
      parkCompany(
        v,
        Number(id),
        seed.cars.filter((car) => car.companyId === Number(id)),
      );
    takeNews(v.fleet);
    // The table is gone with the last actor: whoever the town still has seated gets their stack back.
    await main(c.client())
      .town.pokerRelease()
      .catch((err) => console.warn(`[poker] release: ${String(err)}`));
    // Likewise the roulette table: stakes of a round nobody remembers go back to their wallets.
    await main(c.client())
      .town.rouletteRefund()
      .catch((err) => console.warn(`[roulette] release: ${String(err)}`));
    // And the races.
    await main(c.client())
      .town.releaseRaces()
      .catch((err) => console.warn(`[races] release: ${String(err)}`));
    v.loop = background("world", async () => {
      const signal = c.abortSignal;
      let n = 0;
      let ended = performance.now();
      while (await waitForTick(signal, TICK_MS)) {
        const began = performance.now();
        const now = Date.now();
        if (++n % REST_CHECK_EVERY === 0) {
          for (const p of settle(v, now)) sendInfo(ctx, p, info(p, true));
          for (const car of beat(v.fleet, now)) emptyCar(ctx, car);
          // A computer gone silent takes its agents with it, and their player's tabs hear so.
          for (const id of v.agents.lapse(now)) tellAgents(ctx, id, [], now);
        }
        // With nobody to see them, the bots stand still (and their walks aren't saved).
        if (n % BOT_STEP_EVERY === 0 && v.online.size > 0) {
          for (const p of walkBots(v.state, v, now)) sendInfo(ctx, p, info(p, true));
          talkBots(ctx, now);
          cheerBots(ctx, now);
        }
        readFeeds(ctx, now);
        // When it's due (kept, so a restart doesn't read it again), and once at a time.
        if (now >= v.state.statue.nextAt) {
          v.state.statue = { ...v.state.statue, nextAt: now + STATUE_RETRY_MS };
          void refreshStatue(ctx, now);
        }
        if (n % WATCH_EVERY === 0) watchBeat(ctx, now);
        copBeat(ctx, now);
        tavernBeat(ctx, n, now);
        jukeboxBeat(ctx, now);
        pokerBeat(ctx, now);
        rouletteBeat(ctx, now);
        raceBeat(ctx, now);
        practiceBeat(ctx);
        flush(ctx);
        if (n % SAVE_EVERY === 0)
          void v.kept.save().catch((err) => console.warn(`[world] save: ${String(err)}`));
        if (n % COUNTS_EVERY === 0) {
          const heads = occupancy(v.state, v.online);
          const json = JSON.stringify(heads);
          if (json !== v.occupancy) {
            v.occupancy = json;
            c.broadcast("occupancy", heads);
          }
          sendFpsCount(ctx);
        }
        if (PERF) ended = perfTick(began, ended);
      }
    });
  },
  // Everything it kept is in memory until then: a stop that isn't a crash loses nothing.
  onSleep: async (c) => {
    const v = c.vars;
    await v.loop;
    for (const id of v.dirty) v.kept.markDirty("players", id);
    await v.kept.save();
  },
  onConnect: async (c, conn) => {
    const caller = await authenticate(conn.params as ConnParams | undefined, c.client());
    c.vars.callers.set(conn.id, caller);
  },
  onDisconnect: (c, conn) => {
    const v = c.vars;
    const connId = conn.id;
    v.callers.delete(connId);
    const s = removeTab(v, connId);
    // Only a tab that joined counted as its player being here.
    if (!s) return;
    const left = (v.online.get(s.userId) ?? 1) - 1;
    if (left > 0) {
      v.online.set(s.userId, left);
      return;
    }
    v.online.delete(s.userId);
    v.lastInput.delete(s.userId);
    v.fishing.delete(s.userId);
    v.joinedRoom.delete(s.userId);
    const p = v.state.players[s.userId];
    if (!p) return;
    const ctx = { vars: v, client: () => c.client() };
    stopFishing(p);
    pokerStandUp(ctx, p.id);
    rouletteLeave(ctx, p.id);
    const from = p.room;
    // Out of the car, beside it, so that is where they come back to.
    getOut(v, p);
    // Out of the shooter too: its own line went with this one, and it says so (`fpsLeave`), but later.
    if (p.state === "fps") p.state = "idle";
    // At a game table they stay put: the match decides what happens if they don't come back.
    if (p.state !== "playing") rest(p, restState(p, Date.now()), v);
    v.settleWatch.add(p.id);
    v.dirty.add(p.id);
    v.kept.markDirty("players", p.id);
    sendInfo(ctx, p, info(p, false), from);
  },
  actions: {
    /** Called once per game connection: wakes you up and returns your room. */
    join: async (c): Promise<Snapshot> => {
      const v = c.vars;
      const conn = c.conn;
      const connId = conn.id;
      const userId = requireUser(callerFrom(v.callers, connId));
      const p = must(v.state.players[userId], () => new UserError("Unknown player.", { code: "not_found" }));
      addTab(v, connId, { conn, userId });
      v.online.set(userId, (v.online.get(userId) ?? 0) + 1);
      v.settleWatch.delete(userId);
      const now = Date.now();
      v.lastInput.set(userId, now);
      if (p.dozing) {
        p.dozing = false;
        v.kept.markDirty("players", p.id);
      }
      if (stopDance(p)) v.kept.markDirty("players", p.id);
      p.sneaking = false;
      const from = p.room;
      const was = v.announced.get(p.id);
      const wasVisible = was !== undefined && !v.hidden.has(p.id);
      if (wake(v.state, p, v)) v.dirty.add(p.id);
      if (v.online.get(userId) === 1) v.joinedRoom.set(userId, p.room);
      const ctx = { vars: v, db: c.db };
      // Skip broadcasting `info` when nobody currently shows `p` in `p.room` (e.g. waking from dorm):
      // `flush()` will send `join` with their full `PlayerView`, and the joining tab receives `snapshot`.
      if (wasVisible && (was === p.room || was === from)) {
        sendInfo(ctx, p, info(p, true), from);
      } else {
        const officeTabs = v.tabsByRoom.get(`office:${p.id}`);
        if (officeTabs && officeTabs.size > 0) {
          const payload = info(p, true);
          for (const t of officeTabs) t.conn.send("info", payload);
        }
      }
      conn.send("outage", v.outage);
      conn.send("launches", v.launches);
      conn.send("graveyard", v.graves);
      conn.send("statue", shownStatue(v.state.statue));
      conn.send("grid", v.grid.grid);
      conn.send("keynotes", v.keynotes);
      conn.send("stars", starsOf(v.state.stars));
      conn.send("barrel", v.barrel);
      if (p.room === "inn") {
        sendJukebox(ctx, now, userId);
      }
      if (p.room === "basement") {
        sendPoker(ctx, now, userId);
        sendRoulette(ctx, userId);
      }
      return snapshot(v, p, chatOf(ctx, p.room));
    },

    step: (c, rawDir: unknown): StepResult => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.state.players[userId];
      if (!p || !isWay(rawDir)) return null;
      const now = Date.now();
      const ctx = { vars: v };
      touch(ctx, p, now);
      // At a game table: the arrow keys do nothing until the game ends.
      if (p.state === "playing" || p.state === "fps" || p.state === "drive") return correction(p);
      // At the poker table: leave it first (a hand in play is theirs to fold).
      if (pokerSeated(ctx, userId))
        return { notice: "🃏 You're at the poker table. Leave the table to get up." };
      // Back from being away: the first key press returns them to where they were.
      if (wake(v.state, p, v)) {
        v.dirty.add(p.id);
        return correction(p);
      }
      if (!spendStep(v, userId, p, now, stepCost(rawDir))) return correction(p);

      if (v.fishing.size > 0) v.fishing.delete(userId);
      const wasSeated = p.state !== "idle";
      p.facing = facingOf(rawDir, p.facing);
      p.state = "idle";
      v.dirty.add(p.id);
      // Walking off ends a dance (turning on the spot too: an arrow key is how you walk away), and puts the rod away.
      const danced = stopDance(p);
      if (stopFishing(p) || danced) sendInfo(ctx, p, info(p, true));
      const target = stepTarget(mapOf(p.room), p.x, p.y, rawDir);
      if (target.kind === "move") {
        if (p.room === "town" && onProp(v.state, v, target.x, target.y, now)) return correction(p);
        p.x = target.x;
        p.y = target.y;
        return null;
      }
      // A client never sends a diagonal it saw was blocked, so one that is has already walked: put it back.
      if (target.kind === "blocked") return wasSeated || isDiagonal(rawDir) ? correction(p) : null;
      const doors = p.companyId === null ? [] : doorsOf(v.state, p.companyId);
      const dest = portal(p.room, target, p.companyId, plots(v.state), doors);
      if ("notice" in dest) return { notice: dest.notice };
      Object.assign(p, dest);
      syncPlayerRoom(v, p);
      countVisit({ vars: v, client: () => c.client() }, p);
      return correction(p);
    },

    /**
     * A tapped arrow key: face that way without taking the step, so a tap only turns (see `turnStep`). Only on
     * your feet, and everyone in the room sees it (`moves`). It spends the step budget like a step.
     */
    turn: (c, rawDir: unknown): StepResult => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.state.players[userId];
      if (!p || !isFacing(rawDir) || p.state !== "idle") return null;
      const now = Date.now();
      const ctx = { vars: v };
      touch(ctx, p, now);
      if (!spendStep(v, userId, p, now)) return correction(p);
      p.facing = rawDir;
      v.dirty.add(p.id);
      if (stopDance(p)) sendInfo(ctx, p, info(p, true));
      return null;
    },

    /**
     * Ctrl: squat, or stand up again. Kept in memory and told to the room like a dance (`PlayerInfo.sneaking`); how
     * slowly they then walk is the client's. Only squatting is limited: standing up always gets through, or the last
     * of a flurry would leave them down.
     */
    sneak: (c, on: unknown): void => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.state.players[userId];
      const now = Date.now();
      if (!p || typeof on !== "boolean" || (on && p.state !== "idle") || !!p.sneaking === on) return;
      if (on && !v.sneaks.take(String(userId), now)) return;
      const ctx = { vars: v };
      touch(ctx, p, now);
      p.sneaking = on;
      sendInfo(ctx, p, info(p, true));
    },

    /** Space: a hop, shown to everyone in the room. Only on your feet, and one at a time. */
    jump: (c): void => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.state.players[userId];
      const now = Date.now();
      if (p?.state !== "idle" || tooSoon(v, userId, "jump", JUMP_MS, now)) return;
      const ctx = { vars: v };
      touch(ctx, p, now);
      sendToRoom(ctx, p.room, "jump", userId);
    },

    /**
     * Something to do with your pet (`PET_ACTS`): the room sees the pet react (`petPlay`, with the owner's id).
     * A stroke and a trick are free and only slowed (`PET_COOLDOWN_MS`); a treat costs coins out of the wallet and
     * is capped per day by `town.treat`. Returns the reason it didn't happen, or null.
     */
    petPlay: async (c, what: unknown): Promise<string | null> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p || !isPetAct(what)) return null;
      if (!p.look.pet) return "You don't have a pet with you.";
      // In their own office the pet is curled up in its bed (drawn on the client): let it sleep.
      if (ownerOfOffice(p.room) === userId) return "Your pet is asleep in its bed.";
      const now = Date.now();
      if (tooSoon(c.vars, userId, `pet:${what}`, PET_COOLDOWN_MS[what], now))
        return "Give your pet a moment.";
      touch(c, p, now);
      if (what === "treat") {
        try {
          const left = await main(c.client()).town.treat(userId);
          sendToRoom(c, p.room, "petPlay", { userId, act: what });
          return left === 0 ? "That was the last treat for today." : null;
        } catch (err) {
          const code = (err as { code?: string }).code;
          if (code === "limit" || code === "too_poor") return (err as Error).message;
          console.warn(`[pet] treat ${userId}: ${String(err)}`);
          return "That didn't work. Try again.";
        }
      }
      sendToRoom(c, p.room, "petPlay", { userId, act: what });
      return null;
    },

    /**
     * The dance bar: start a dance you know (a free one, or one in your bag), or stop with 0. It goes on until
     * you stop it, step, sit down or leave; everyone in the room sees it (`info.dance`).
     */
    dance: async (c, index: unknown): Promise<void> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p) return;
      const now = Date.now();
      limit(c.vars.dances, userId, "Slow down a little.", now);
      touch(c, p, now);
      if (index === 0) {
        if (stopDance(p)) {
          changed(c, p);
        }
        return;
      }
      const d = Number.isInteger(index) ? danceAt(index as number) : undefined;
      if (!d) throw new UserError("That's not a dance.", { code: "not_found" });
      const standing = () => {
        if (p.state !== "idle")
          throw new UserError("Get up first: you dance on your feet.", { code: "busy" });
      };
      standing();
      if (!isFree(d) && !(await main(c.client()).town.knowsDance(userId, danceId(d.index))))
        throw new UserError(`Learn ${d.name} at Thread & Token first.`, { code: "not_owned" });
      // They may have sat down or started a game while `town` answered.
      standing();
      p.dance = d.index;
      p.danceSince = now;
      changed(c, p);
    },

    /** E while facing a free seat: sits you on it (beds lie you down). */
    sit: (c, facing: unknown): StepResult => {
      const v = c.vars;
      const p = free({ conn: c.conn, vars: v });
      if (!p) return null;
      const userId = p.id;
      touch({ vars: v }, p, Date.now());
      const { x, y } = tileAhead(p, facing);
      const seat = mapOf(p.room).kind(x, y).seat;
      // A card-room chair is for the poker table (`pokerSit`), not for resting in.
      if (seat && mapOf(p.room).kind(x, y).poker) return { notice: "🃏 That chair is at the poker table." };
      // At an outage picnic the blankets are seats too, and sitting on one earns its badge.
      const outage = p.room === "town" && onBlanket(x, y) ? v.outage : null;
      const taken = roomHasPlayerAt(v, p.room, x, y);
      if (!seat && !outage) return null;
      if (taken) return { notice: "Someone's already there." };
      Object.assign(p, { x, y, state: "sit", facing: seat === "chair" ? "up" : "down" });
      p.sneaking = false;
      if (stopDance(p)) sendInfo({ vars: v }, p, info(p, true));
      v.dirty.add(p.id);
      // A bench is the day's bench quest, once per bench.
      if (seat === "bench") questEvent(c, userId, "bench", `bench:${p.room}:${x},${y}`);
      if (outage)
        void main(c.client())
          .town.picnicked(userId, outage.since)
          .then((fresh) => {
            if (fresh) c.conn.send("notice", { text: PICNIC_NOTICE } satisfies Notice);
          })
          .catch((err) => console.warn(`[picnic] ${userId}: ${String(err)}`));
      return correction(p);
    },

    /**
     * E while facing the fountain in the town square or the tip jar on the Tavern's bar: a coin in (1 coin out of the
     * wallet, `town.toss`). `tossed` says it went in, for the client to show it.
     */
    toss: async (c, facing: unknown): Promise<StepResult> => {
      const p = free(c);
      if (p?.room !== "town" && p?.room !== "inn") return null;
      touch(c, p, Date.now());
      const ahead = tileAhead(p, facing);
      if (mapOf(p.room).kind(ahead.x, ahead.y).tosses !== true) return null;
      const now = Date.now();
      const jar = p.room === "inn";
      const at = jar ? "🪙" : "⛲";
      if (tooSoon(c.vars, p.id, "toss", TOSS_MS, now)) return { notice: `${at} One coin at a time.` };
      try {
        await main(c.client()).town.toss(p.id);
      } catch (err) {
        if ((err as { code?: string }).code === "too_poor")
          return { notice: `${at} Not a coin to spare right now.` };
        console.warn(`[toss] ${p.id}: ${String(err)}`);
        return { notice: "That didn't work. Try again." };
      }
      return jar
        ? { notice: "🪙 Clink. A coin in the tip jar. The barkeep nods.", tossed: true }
        : { notice: "⛲ Plink. You toss a coin in and wish for a green CI.", tossed: true };
    },

    /**
     * E facing the fastelavn barrel on Fastelavn Sunday: a whack (`town.whack`). The one that breaks it makes its
     * player kattekonge; the town hears, and everyone who whacked it is told what they found.
     */
    whack: async (c, facing: unknown): Promise<StepResult> => {
      const p = free(c);
      if (p?.room !== "town") return null;
      const now = Date.now();
      touch(c, p, now);
      const ahead = tileAhead(p, facing);
      if (!isBarrel(ahead.x, ahead.y, now)) return null;
      if (tooSoon(c.vars, p.id, "whack", WHACK_MS, now)) return null;
      let r: Whack;
      try {
        r = await main(c.client()).town.whack(p.id);
      } catch (err) {
        console.warn(`[whack] ${p.id}: ${String(err)}`);
        return { notice: "That didn't work. Try again." };
      }
      keepBarrel(c, r.barrel);
      const { king, hits } = r.barrel;
      if (r.loot) {
        await announce(
          c,
          "town",
          `🐱 ${p.name} broke the fastelavn barrel and is kattekonge!`,
          0,
          "🪅",
        ).catch((err) => console.warn(`[whack] announce: ${String(err)}`));
        for (const l of r.loot)
          if (l.userId !== p.id)
            sendToUser(c, l.userId, "notice", { text: lootLine(l), open: "bag" } satisfies Notice);
        const mine = r.loot.find((l) => l.userId === p.id);
        return { notice: `🐱 You broke it: kattekonge! ${mine ? lootLine(mine) : ""}`.trim() };
      }
      if (king) return { notice: `🐱 Already broken. ${king.name} is kattekonge this year.` };
      return { notice: `🪅 Whack! ${HITS - hits} to go.` };
    },

    /**
     * E facing a Halloween doorstep on the 30th or 31st: a knock (`town.knock`), kept so it counts. The knock on
     * the night's last door makes its player sugar king: the bucket hat, and the town hears.
     */
    knock: async (c, facing: unknown): Promise<Knock | { notice: string } | null> => {
      const p = free(c);
      if (p?.room !== "town") return null;
      const now = Date.now();
      touch(c, p, now);
      const ahead = tileAhead(p, facing);
      const steps = doorSteps(mapOf("town"));
      const step = steps.find((s) => s.x === ahead.x && s.y === ahead.y);
      if (!step) return null;
      if (!trickOrTreatOn(now))
        return { notice: "🎃 Nobody answers. Trick-or-treat is on the 30th and 31st of October." };
      if (tooSoon(c.vars, p.id, "knock", KNOCK_MS, now)) return null;
      let r: Knock;
      try {
        r = await main(c.client()).town.knock(
          p.id,
          doorstepKey(step.door),
          steps.map((s) => doorstepKey(s.door)),
        );
      } catch (err) {
        console.warn(`[knock] ${p.id}: ${String(err)}`);
        return { notice: "That didn't work. Try again." };
      }
      if (r.king)
        await announce(
          c,
          "town",
          `🍬 ${p.name} knocked on every door tonight and is sugar king!`,
          0,
          "🎃",
        ).catch((err) => console.warn(`[knock] announce: ${String(err)}`));
      return r;
    },

    /** E while facing a coffee machine, or ordered at the Tavern's bar: one more cup, and everyone sees you shake. */
    drink: (c, facing: unknown): StepResult => {
      const p = free(c);
      if (!p) return null;
      const now = Date.now();
      touch(c, p, now);
      const ahead = tileAhead(p, facing);
      const at = mapOf(p.room).kind(ahead.x, ahead.y);
      if (!at.pours && !at.orders) return null;
      p.coffeeUntil = drinkCoffee(p.coffeeUntil ?? 0, now);
      changed(c, p, c.vars.online.has(p.id));
      if (p.room === "inn") questEvent(c, p.id, "coffee", `coffee:${now}`);
      const cups = Math.round(cupsLeft(p.coffeeUntil, now));
      return { notice: COFFEE_LINES[Math.min(cups, COFFEE_LINES.length) - 1]! };
    },

    /** E at the pølsevogn while it's open: a free rød pølse, and a quicker walk for a while. */
    eat: (c, facing: unknown): StepResult => {
      const p = free(c);
      if (p?.room !== "town") return null;
      const now = Date.now();
      touch(c, p, now);
      if (isFacing(facing)) p.facing = facing;
      if (!facesCart(p.x, p.y, p.facing)) return null;
      if (!cartOpen(now))
        return {
          notice: `🌭 Lukket. The pølsevogn opens ${POLSE.opens / 60}:00 to ${POLSE.closes / 60}:00.`,
        };
      if (hasPolse(p.polseUntil ?? 0, now)) return { notice: "🌭 You're still full from the last one." };
      p.polseUntil = now + POLSE.ms;
      changed(c, p, c.vars.online.has(p.id));
      return { notice: `🌭 One rød pølse, med det hele. You walk quicker for ${POLSE.ms / 60_000} minutes.` };
    },

    /** E on the Tavern's tap, or ordered at its bar: the day's special, free, and a glow or a jitter for `SPECIAL.ms`. */
    tavern: (c, facing: unknown): StepResult => {
      const p = free(c);
      if (p?.room !== "inn") return null;
      const now = Date.now();
      touch(c, p, now);
      const ahead = tileAhead(p, facing);
      const at = mapOf(p.room).kind(ahead.x, ahead.y);
      if (!at.serves && !at.orders) return null;
      if (hasSpecial(p.specialUntil ?? 0, now)) return { notice: "🍽 You've still got the last one in you." };
      p.specialUntil = serveUntil(now);
      changed(c, p, c.vars.online.has(p.id));
      const how = specialBuff(p.specialUntil) === "glow" ? "You glow" : "You buzz";
      return {
        notice: `${specialOn(new Date(now))}. On the house. ${how} for ${SPECIAL.ms / 60_000} minutes.`,
      };
    },

    fishingCast: (c, facing: unknown): CastReply => {
      const p = free(c);
      if (p?.room !== "town" || p.state !== "idle" || !isFacing(facing))
        return { ok: false, message: "Stand by the pond and face the water to fish." };
      const water = fishingWater(mapOf(p.room), p.x, p.y, facing);
      if (!water) return { ok: false, message: "Stand by the pond and face the water to fish." };
      if (iceOver(c.vars.weather))
        return { ok: false, message: "The pond is frozen. Come back when it thaws." };
      const now = Date.now();
      const pending = c.vars.fishing.get(p.id);
      if (pending && now < pending.endsAt) return { ok: true, cast: pending, now };
      if (tooSoon(c.vars, p.id, "cast", CAST_COOLDOWN_MS, now))
        return { ok: false, message: "Give the pond a moment before casting again." };
      touch(c, p, now);
      p.facing = facing;
      c.vars.dirty.add(p.id);
      const cast = newCast(p.x, p.y, water, now);
      c.vars.fishing.set(p.id, cast);
      p.angling = { waterX: cast.waterX, waterY: cast.waterY, biteAt: cast.biteAt, endsAt: cast.endsAt };
      p.landing = null;
      sendInfo(c, p, info(p, true));
      return { ok: true, cast, now };
    },

    fishingReel: async (c): Promise<ReelReply> => {
      const p = free(c);
      const cast = p && c.vars.fishing.get(p.id);
      if (!p || !cast) return { ok: false, message: "Cast a line first." };
      // Consume before awaiting the journal write: two tabs cannot claim the same fish.
      c.vars.fishing.delete(p.id);
      if (stopFishing(p)) {
        changed(c, p);
      }
      const now = Date.now();
      if (
        p.room !== "town" ||
        p.state !== "idle" ||
        p.x !== cast.x ||
        p.y !== cast.y ||
        iceOver(c.vars.weather)
      )
        return { ok: false, message: "Your line came loose. Cast again from the bank." };
      touch(c, p, now);
      const phase = fishingPhase(cast, now);
      if (phase !== "bite")
        return {
          ok: false,
          message:
            phase === "waiting" ? "Too soon! Wait for the bobber to dip." : "It got away! Try another cast.",
        };
      const caught = rollCatch(pondTime(now, c.vars.weather.kind));
      const landed = await main(c.client()).town.recordFish(p.id, caught);
      // Held up for the room to see, if they're still on the bank.
      if (p.x === cast.x && p.y === cast.y && p.state === "idle") {
        p.landing = { fish: caught.fish, waterX: cast.waterX, waterY: cast.waterY, at: Date.now() };
        changed(c, p);
      }
      return { ok: true, catch: caught, ...landed };
    },

    fishingCancel: (c): void => {
      const userId = requireUser(callerOf(c));
      c.vars.fishing.delete(userId);
      const p = c.vars.state.players[userId];
      // The rod goes away with the panel; a catch still being held up stays up for its moment.
      if (p?.angling) {
        p.angling = null;
        changed(c, p);
      }
    },

    /** The Tavern's jukebox: put a track on, if nothing plays and you've waited out your minute. */
    jukeboxPlay: (c, track: unknown): string | null => {
      const p = free(c);
      if (p?.room !== "inn") return "The jukebox is in the Tavern.";
      const now = Date.now();
      touch(c, p, now);
      const last = lastDidOf(c.vars, p.id);
      const r = start(c.vars.jukebox, String(track), p.id, last.track, now);
      if (!r.ok) {
        if (r.why === "busy") return "Something is already playing.";
        if (r.why === "cooldown") return "Give someone else a turn. One track a minute.";
        return "That track isn't on the jukebox.";
      }
      c.vars.jukebox = r.jukebox;
      last.track = now;
      sendJukebox(c, now);
      return null;
    },

    /** Vote to skip the track: two votes, or the majority of a small room. */
    jukeboxSkip: (c): string | null => {
      const p = free(c);
      if (p?.room !== "inn") return "The jukebox is in the Tavern.";
      const now = Date.now();
      touch(c, p, now);
      if (!c.vars.jukebox) return "Nothing is playing.";
      c.vars.jukebox = voteSkip(c.vars.jukebox, p.id, onlineIn(c.vars, "inn"));
      jukeboxBeat(c, now);
      return null;
    },

    /** E while facing a chair at the poker table: buys you in (the buy-in from your wallet) and sits you down. */
    pokerSit: async (c, facing: unknown): Promise<StepResult> => {
      const p = free(c);
      if (p?.room !== "basement") return null;
      const now = Date.now();
      touch(c, p, now);
      const ahead = tileAhead(p, facing);
      const at = chairAt(ahead.x, ahead.y);
      if (at < 0) return null;
      if (!c.vars.pokerActs.take(String(p.id), now)) return { notice: "🃏 Easy. One move at a time." };
      return pokerSitDown(c, p, at);
    },

    /**
     * The Games box's "Join" on the poker table: into the net cafe from anywhere and straight into a free chair, the
     * buy-in out of the wallet. If the buy-in fails they are in the net cafe all the same, with the reason as a notice.
     */
    pokerJoin: async (c): Promise<StepResult> => {
      const p = free(c);
      if (!p) return null;
      const now = Date.now();
      touch(c, p, now);
      if (!c.vars.pokerActs.take(String(p.id), now)) return { notice: "🃏 Easy. One move at a time." };
      const t = c.vars.poker;
      if (seatOf(t, p.id) >= 0) return { notice: "🃏 You're at the table already." };
      const chairs = pokerChairs();
      const at = chairs.findIndex((ch, i) => !t.seats[i] && !roomHasPlayerAt(c.vars, "basement", ch.x, ch.y));
      if (at < 0) return { notice: "🃏 The poker table is full." };
      toNetCafe(c, p);
      const sat = await pokerSitDown(c, p, at);
      if (sat && "notice" in sat) {
        c.conn.send("notice", { text: sat.notice } satisfies Notice);
        return correction(p);
      }
      return sat;
    },

    /** E on or facing a free spot at the roulette table: takes the spot (moving you onto it, facing the table). */
    rouletteSit: (c, facing: unknown): StepResult => {
      const p = free(c);
      if (!p || p.room !== "basement") return null;
      touch(c, p, Date.now());
      const ahead = tileAhead(p, facing);
      const r = c.vars.roulette;
      if (r.seats.some((s) => s.userId === p.id)) return null;
      const onSpot = spotAt(p.x, p.y);
      const spot = onSpot >= 0 ? onSpot : spotAt(ahead.x, ahead.y);
      if (spot < 0) return null;
      if (r.seats.length >= SPOTS) return { notice: "The table is full. You can watch." };
      if (rouletteTaken(c, p, spot)) return { notice: "Someone's already there." };
      const [x, y] = rouletteSpots()[spot]!;
      if (p.state === "sit" && (p.x !== x || p.y !== y)) return null;
      return rouletteSeat(c, p, spot);
    },

    /**
     * Roulette from anywhere: the table is always the net cafe's, shared with whoever else is playing, so starting
     * one takes you down there and onto the first free spot. If it is full you are in the net cafe all the same,
     * with the reason as a notice, and can watch.
     */
    rouletteJoin: (c): StepResult => {
      const p = free(c);
      if (!p) return null;
      touch(c, p, Date.now());
      const r = c.vars.roulette;
      if (r.seats.some((s) => s.userId === p.id)) return { notice: "You're at the table already." };
      if (pokerSeated(c, p.id)) return { notice: "🃏 Leave the poker table first." };
      const spots = rouletteSpots();
      const spot = spots.findIndex((_, i) => !rouletteTaken(c, p, i));
      toNetCafe(c, p);
      if (spot < 0 || r.seats.length >= SPOTS) {
        c.conn.send("notice", { text: "The roulette table is full. You can watch." } satisfies Notice);
        return correction(p);
      }
      return rouletteSeat(c, p, spot);
    },

    /** Gives up your spot at the roulette table (stakes still open this round go back to your wallet). */
    rouletteLeave: (c): null => {
      rouletteLeave(c, requireUser(callerOf(c)));
      return null;
    },

    /** Sets your whole bet set for this round (an empty list clears it); only while bets are open. The stakes leave your wallet now. */
    rouletteBet: async (c, raw: unknown): Promise<StepResult> => {
      const p = free(c);
      if (!p || p.room !== "basement") return null;
      const r = c.vars.roulette;
      const me = r.players.get(p.id);
      if (!me) return { notice: "Take a spot at the table first." };
      if (!c.vars.rouletteActs.take(String(p.id), Date.now())) return { notice: "Easy. One move at a time." };
      if (r.phase !== "betting" || r.busy || Date.now() >= r.phaseEndsAt)
        return { notice: "Bets are closed." };
      // A refund on its way would take back what they put down now.
      if (r.betting.has(p.id) || r.refunds.some((f) => f.userId === p.id)) return { notice: "One moment." };
      const round = r.round;
      r.betting.add(p.id);
      try {
        const out = await main(c.client()).town.rouletteBet(p.id, round, raw);
        if (r.players.get(p.id) === me && r.round === round) {
          me.bets = out.bets;
          sendRoulette(c);
        } else r.refunds.push({ userId: p.id, round });
        return null;
      } catch (err) {
        const code = (err as { code?: unknown }).code;
        if (code === "bad_bet" || code === "too_poor" || code === "closed")
          return { notice: (err as Error).message };
        console.warn(`[roulette] bet: ${String(err)}`);
        return { notice: "The table couldn't take that. Try again." };
      } finally {
        r.betting.delete(p.id);
      }
    },

    /** Says you are done betting; when every seated player is, the wheel spins early. */
    rouletteReady: (c, ready: unknown): StepResult => {
      const p = free(c);
      if (!p || p.room !== "basement") return null;
      const r = c.vars.roulette;
      const me = r.players.get(p.id);
      if (!me) return { notice: "Take a spot at the table first." };
      if (!c.vars.rouletteActs.take(String(p.id), Date.now())) return { notice: "Easy. One move at a time." };
      if (r.phase !== "betting" || r.busy || Date.now() >= r.phaseEndsAt)
        return { notice: "Bets are closed." };
      me.ready = ready === true;
      sendRoulette(c);
      return null;
    },

    /** The Tavern's poker table: take a bet or a fold (`type`, and `to` for a raise: the total bet on this street). */
    pokerAct: (c, type: unknown, to: unknown): string | null => {
      const p = free(c);
      if (p?.room !== "basement") return "The poker table is in the net cafe, downstairs at the Tavern.";
      const now = Date.now();
      touch(c, p, now);
      if (!c.vars.pokerActs.take(String(p.id), now)) return "Easy. One move at a time.";
      const t = c.vars.poker;
      const at = seatOf(t, p.id);
      if (at < 0 || t.seats[at]!.leaving) return "You're not at the poker table.";
      const action = parseAction(type, to);
      if (!action) return "That's not a move.";
      try {
        act(t, at, action, now);
      } catch (err) {
        if (err instanceof PokerError) return err.message;
        throw err;
      }
      pokerSync(c, now);
      return null;
    },

    /** Stands up from the poker table: a hand in play is folded, and your stack goes back to your wallet. */
    pokerLeave: (c): string | null => {
      const p = free(c);
      if (p?.room !== "basement") return "The poker table is in the net cafe, downstairs at the Tavern.";
      touch(c, p, Date.now());
      pokerStandUp(c, p.id);
      return null;
    },

    /**
     * G: the drop you're on (standing on it or a rug, sitting on a seat), else a piece nobody can be on
     * that you face. Off an office floor, only its owner takes anything. `town` puts it in your bag.
     */
    take: async (c): Promise<null | { notice: string; drop?: Drop }> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p || (p.state !== "idle" && p.state !== "sit")) return null;
      touch(c, p, Date.now());
      const map = mapOf(p.room);
      const { x: fx, y: fy } = tileAhead(p);
      const here = dropsIn(p.room);
      const on = here.find((d) => dropCovers(d, p.x, p.y) && (p.state === "sit" || map.walkable(p.x, p.y)));
      // Facing it: what blocks, or any piece of furniture, even a seat or a rug that you could stand on.
      const d =
        on ??
        here.find(
          (d) =>
            dropCovers(d, fx, fy) &&
            ((!map.walkable(fx, fy) && !map.kind(fx, fy).seat) || pieceOfDrop(d) !== undefined),
        );
      if (!d) return null;
      return takeDrop(c, p, userId, d);
    },

    /**
     * Undo of a placement: puts the furniture piece `id` back (same rules as `take`, but by id, so it needs
     * no facing). It is gone, someone else's, or not furniture: a notice, and nothing changes.
     */
    putBack: async (c, id: unknown): Promise<null | { notice: string; drop?: Drop }> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p || (p.state !== "idle" && p.state !== "sit")) return { notice: "Not now." };
      if (!Number.isInteger(id)) throw new UserError("Pick a piece.", { code: "bad_request" });
      touch(c, p, Date.now());
      const d = dropsIn(p.room).find((o) => o.id === id);
      if (!d || !pieceOfDrop(d)) return { notice: "That's gone." };
      return takeDrop(c, p, userId, d);
    },

    /**
     * Everything of yours in this room away: your office's pieces to your bag, or your company's building's
     * to the storeroom. Each piece on its own (one that `town` can't write down stays on the floor).
     */
    putAway: async (c): Promise<{ notice: string; count: number }> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p || (p.state !== "idle" && p.state !== "sit")) return { notice: "Not now.", count: 0 };
      touch(c, p, Date.now());
      const office = ownerOfOffice(p.room) === userId;
      const building =
        p.companyId !== null && (p.room === `hq:${p.companyId}` || p.room === `common:${p.companyId}`);
      if (!office && !building)
        return { notice: "Put things away in your own office or your company's building.", count: 0 };
      // They may walk out while the pieces are written down: this room is still the one being cleared.
      const { room } = p;
      const mine = dropsIn(room).filter(
        (d) => pieceOfDrop(d) && (office ? d.co === undefined : d.co === p.companyId),
      );
      let count = 0;
      let failed = 0;
      for (const d of mine) {
        // Someone else may have taken or moved it while the last one was written down.
        if (!dropsIn(room).some((o) => o.id === d.id)) continue;
        const took = await pickUp(c, d, userId, "putAway");
        if (took === null) failed++;
        else if (took) count++;
      }
      return { notice: putAwayNotice(count, failed, office), count };
    },

    /**
     * Moves a piece of furniture you may take (your office's, or your company's) to the tile (x, y), in one
     * step: it is on the floor the whole time, and if the spot is no good or `town` can't write it down, it
     * stays where it was. `x`, `y` is the piece's top-left tile. `rot` (0 to 3 quarter turns clockwise) turns it,
     * in place or as it moves, and a piece turned sideways lies down its column; left out, it is as turned as it was.
     */
    move: async (
      c,
      id: unknown,
      x: unknown,
      y: unknown,
      rot?: unknown,
    ): Promise<{ notice: string; drop?: Drop }> => {
      const userId = requireUser(callerOf(c));
      const p = c.vars.state.players[userId];
      if (!p || (p.state !== "idle" && p.state !== "sit")) return { notice: "Not now." };
      if (![id, x, y].every((n) => Number.isInteger(n)))
        throw new UserError("Pick a tile.", { code: "bad_request" });
      if (rot !== undefined && !(Number.isInteger(rot) && (rot as number) >= 0 && (rot as number) < 4))
        throw new UserError("Turn it a quarter, half or three quarters.", { code: "bad_request" });
      touch(c, p, Date.now());
      const d = dropsIn(p.room).find((o) => o.id === id);
      const piece = d && pieceOfDrop(d);
      if (!d || !piece) return { notice: "That's gone." };
      if (d.co !== undefined ? d.co !== p.companyId : ownerOfOffice(p.room) !== userId)
        return { notice: "Only its owner moves that." };
      const people = roomPlayers(c.vars, p.room);
      if (people.some((o) => o.state === "sit" && dropCovers(d, o.x, o.y)))
        return { notice: "Someone is on it." };
      if (rot && !canTurn(piece.ch)) return { notice: "That one hangs as it is." };
      const was = rotOf(d.rot);
      const turned = rotOf(rot ?? was);
      if (!furnitureFits(p.room, d, piece, x as number, y as number, people, turned))
        return { notice: "It doesn't fit there." };
      const { rot: _, ...rest } = d;
      const moved: Drop = { ...rest, x: x as number, y: y as number, ...(turned && { rot: turned }) };
      const { room } = d;
      setDrops(room, [...dropsIn(room).filter((o) => o.id !== d.id), moved]);
      const wrote = await main(c.client())
        .town.moved(moved)
        .catch((err) => {
          console.warn(`[move] ${d.id}: ${String(err)}`);
          return false;
        });
      // Taken or moved again meanwhile: that has told the room already.
      const isThere = dropsIn(room).includes(moved);
      if (!wrote) {
        if (isThere) lay(c, d);
        return { notice: "That didn't work. Try again." };
      }
      if (isThere) sendToRoom(c, room, "drop", moved);
      const still = moved.x === d.x && moved.y === d.y;
      const turnedOnly = turned !== was && (still || sideways(turned) !== sideways(was));
      return { notice: `${turnedOnly ? "Turned" : "Moved"} the ${dropName(moved)}.`, drop: moved };
    },

    say: async (c, rawText: unknown): Promise<void> => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const p = v.state.players[userId];
      const text = parseChatText(rawText);
      if (!p || !text) return;
      const now = Date.now();
      limit(v.chat, userId, "Slow down a little.", now);
      const ctx = { vars: v, db: c.db };
      touch(ctx, p, now);
      const line = await announce(ctx, p.room, text, userId, p.name);
      // People mentioned elsewhere hear about it; those in the room already see the line.
      const named = new Set(mentionsIn(text));
      if (named.size === 0) return;
      const players = v.state.players;
      for (const t of v.tabs.values()) {
        if (t.userId === userId) continue;
        const target = players[t.userId];
        if (!target || target.room === line.room) continue;
        if (named.has(target.name)) t.conn.send("mention", line);
      }
    },

    /**
     * From a player card or the rooms list: into their office, if they have one. Every office is open to everyone.
     * It bypasses their building's door on purpose: its exit leads into your own building.
     */
    visit: (c, targetId: unknown): StepResult => {
      const p = free(c);
      const owner = typeof targetId === "number" ? c.vars.state.players[targetId] : undefined;
      if (!p) return null;
      if (!owner || !hasOffice(owner))
        return {
          notice: owner?.id === p.id ? "You don't have an office yet." : "They don't have an office yet.",
        };
      touch(c, p, Date.now());
      const arrived = enter(c, p, roomEntry(`office:${owner.id}`));
      countVisit(c, p);
      return arrived;
    },

    // MARK: The shooter (`arena`)

    /**
     * `userId` goes into the shooter: out into the town, up from any seat or table, and from now on the arena's to
     * move. Answers with the houses, which are its walls, or why it can't be now.
     */
    fpsEnter: (c, userId: number): { houses: HouseAt[] } | { refused: string } => {
      requireInternal(callerOf(c));
      const v = c.vars;
      const p = v.state.players[userId];
      if (!p || !v.online.has(userId)) return { refused: "You have to be in town for that." };
      if (p.state === "playing") return { refused: "Finish your game first." };
      if (pokerSeated(c, userId)) return { refused: "Leave the poker table first." };
      rouletteLeave(c, userId);
      getOut(v, p);
      wake(v.state, p, v);
      const news = [stopDance(p), stopFishing(p), !!p.dozing].some(Boolean);
      p.dozing = false;
      if (p.room !== "town") Object.assign(p, townSpawn());
      p.state = "fps";
      p.sneaking = false;
      syncPlayerRoom(v, p);
      v.dirty.add(p.id);
      if (news) sendInfo(c, p, info(p, true));
      sendFpsCount(c);
      return { houses: housesNow(v.state) };
    },

    /** Out of it, on the nearest tile to where they stood (null: where they went in). */
    fpsLeave: (c, userId: number, at: [number, number] | null): void => {
      requireInternal(callerOf(c));
      const v = c.vars;
      const p = v.state.players[userId];
      if (p?.state !== "fps") return;
      p.state = "idle";
      if (at) Object.assign(p, nearestOpen(v, at) ?? {});
      v.lastInput.set(userId, Date.now());
      v.dirty.add(p.id);
      sendFpsCount(c);
    },

    /** From `arena`: a Battle Royale is coming, is on, or is over (null: there is none). Everyone is told. */
    fpsRoyale: (c, news: RoyaleNews | null): void => {
      requireInternal(callerOf(c));
      c.vars.royale = news;
      c.broadcast("royale", news);
    },

    /** From `arena`: a breakout's boss is coming, is out, or is done with (null: there is none). Everyone is told. */
    fpsBreakout: (c, news: BreakoutNews | null): void => {
      requireInternal(callerOf(c));
      c.vars.breakout = news;
      c.broadcast("breakout", news);
    },

    /** The houses as they stand now: the arena asks now and then, for a new one is a new wall. */
    fpsTown: (c): HouseAt[] => {
      requireInternal(callerOf(c));
      return housesNow(c.vars.state);
    },

    /** The raid panel's "Go to the dungeon": in through its gate, from anywhere. */
    enterDungeon: (c): StepResult => {
      const p = free(c);
      if (!p) return null;
      touch(c, p, Date.now());
      return enter(c, p, roomEntry("dungeon"));
    },

    /**
     * The rooms list: straight into a room, without walking there. Only where you could walk in yourself: your own
     * company's house and common room, and an office whose owner still has one.
     */
    goTo: (c, rawRoom: unknown): StepResult => {
      const p = free(c);
      const room = parseRoom(rawRoom);
      if (!p || !room || room === p.room) return null;
      const to = room === "town" ? townSpawn() : roomEntry(room);
      if (!canReturn(c.vars.state, p, to)) return { notice: "You can't get in there." };
      touch(c, p, Date.now());
      const arrived = enter(c, p, to);
      countVisit(c, p);
      return arrived;
    },

    /** After a game: back to where you were before it. */
    back: (c): StepResult => {
      const p = free(c);
      if (!p?.back) return null;
      // Somewhere they can't be any more: they stay where the game left them.
      if (canReturn(c.vars.state, p, p.back)) Object.assign(p, p.back);
      p.state = "idle";
      p.back = null;
      syncPlayerRoom(c.vars, p);
      c.vars.dirty.add(p.id);
      return correction(p);
    },

    /**
     * A match starts: its players gather in the town square. At a table, they're moved
     * there and held until it ends. In an arena (long games), their desk becomes their
     * rest spot: resting players sit down there, and online ones keep walking around.
     */
    gather: (c, id: number, game: GameId, players: number[], hold: boolean): void => {
      requireInternal(callerOf(c));
      const games = c.vars.state.games;
      const kind = hold ? "table" : "arena";
      const { w, h } = spotSize(kind, players.length);
      const host = c.vars.state.players[players[0]!];
      const from: [number, number] = host?.room === "town" ? [host.x, host.y] : TOWN_SPAWN;
      const map = mapOf("town");
      const others = Object.values(games).map((g) => g.spot);
      const at = findSpot(map, from, w, h, others) ?? findSpot(map, TOWN_SPAWN, w, h, others);
      if (!at) {
        console.warn(`[world] no room in town for match ${id}`);
        return;
      }
      const spot: Spot = { ...at, w, h, kind };
      const seats = seatsFor(spot, players.length);
      games[id] = {
        id,
        game,
        spot,
        players,
        seats,
        status: {},
        board: null,
        watchers: 0,
        headline: null,
        endsAt: null,
      };
      for (const [i, userId] of players.entries()) {
        const p = c.vars.state.players[userId];
        if (!p) continue;
        const seat = seats[i]!;
        // Out of the shooter for it: nobody is in two games at once.
        if (hold && p.state === "fps") {
          p.state = "idle";
          void main(c.client())
            .arena.drop(userId)
            .catch((err) => console.warn(`[arena] drop ${userId}: ${String(err)}`));
        }
        if (hold) {
          getOut(c.vars, p);
          // Remember where they were, like resting does, so Back takes them there after.
          // Resting players keep the spot they had before resting, or at least their bed.
          if (p.state === "idle" || p.state === "sit") p.back = spotOf(p, p.state);
          else p.back ??= restedSpot(p);
          Object.assign(p, { room: "town", x: seat.x, y: seat.y, facing: seat.facing, state: "playing" });
          syncPlayerRoom(c.vars, p);
          if (stopDance(p)) sendInfo(c, p, info(p, c.vars.online.has(p.id)));
        } else {
          p.arena = seat;
          if (!c.vars.online.has(p.id)) c.vars.settleWatch.add(p.id);
          if (p.state === "away" || p.state === "working") rest(p, "working", c.vars);
        }
        c.vars.dirty.add(p.id);
      }
      sendToScreens(c, "game", games[id]);
    },

    /** A match ended: the table goes, the players are free, the town hears who won. */
    release: async (c, id: number, winners: number[], line: string): Promise<void> => {
      requireInternal(callerOf(c));
      const g = c.vars.state.games[id];
      if (!g) return;
      delete c.vars.state.games[id];
      const now = Date.now();
      for (const userId of g.players) {
        const p = c.vars.state.players[userId];
        if (!p) continue;
        p.arena = null;
        if (p.state === "playing") p.state = "idle";
        // Offline, or resting at the arena: back to their own bed or desk, keeping where they were.
        if (!c.vars.online.has(p.id) || p.state === "away" || p.state === "working") {
          const before = p.back;
          rest(p, restState(p, now), c.vars);
          if (before) p.back = before;
          if (!c.vars.online.has(p.id)) c.vars.settleWatch.add(p.id);
        }
        c.vars.dirty.add(p.id);
      }
      sendToScreens(c, "gameOver", { id, winners });
      if (line) await announce(c, "town", line);
    },

    /** Something happened in a game, said out loud: a bubble over the player (or the table). */
    callout: (c, id: number, player: number | null, text: string): void => {
      requireInternal(callerOf(c));
      if (c.vars.state.games[id]) sendToRoom(c, "town", "callout", { id, userId: player, text });
    },

    /** The live status over each player's head, the scoreboard, and how many are watching. */
    gameStatus: (c, id: number, update: GameStatus): void => {
      requireInternal(callerOf(c));
      const g = c.vars.state.games[id];
      if (!g) return;
      Object.assign(g, update);
      sendToScreens(c, "game", g);
    },

    /** From `town`, for the admin page: what the plinth shows, what was read, the pin, and the next read. */
    statue: (c): StatueAdmin => {
      requireInternal(callerOf(c));
      const s = c.vars.state.statue;
      return { ...s, shown: shownStatue(s) };
    },

    /** From `town`, for the admin page: puts `leader` on the plinth over the ranking's, or (null) takes it off. */
    pinStatue: (c, leader: Leader | null): void => {
      requireInternal(callerOf(c));
      setStatue(c, withPin(c.vars.state.statue, leader, Date.now()));
    },

    /** From `town`. Returns drops a building that lost or gained a door had no place for, to give back. */
    setPlayer: async (c, core: PlayerCore): Promise<number[]> => {
      const v = c.vars;
      requireInternal(callerFrom(v.callers, c.conn.id));
      const old = v.state.players[core.id];
      const before = old?.companyId;
      const hadDoor = doorKey(old);
      const online = v.online.has(core.id);
      // Before `upsert` writes over it: every sync pushes, and most change nothing anyone sees.
      const shown = old && JSON.stringify(info(old, online));
      const tokensBefore = old?.todayTokens;
      const p = upsert(v.state, core, v);
      v.kept.markDirty("players", p.id);
      const from = p.room;
      if (before !== undefined && before !== p.companyId) {
        // The old company's car is no longer theirs to drive.
        const at = carOf(v.fleet, p.id);
        if (at?.seat === 0 && at.car.kind === "company") getOut(v, p);
        // Changed company: out of the old house (and out of any office with no company at all),
        // and resting players move to the new one.
        if (!online) rest(p, p.state === "working" ? "working" : "away", v);
        else if (
          (memberRoomOf(p.room) !== null && memberRoomOf(p.room) !== p.companyId) ||
          (p.companyId === null && ownerOfOffice(p.room) !== null)
        ) {
          Object.assign(p, townSpawn());
          syncPlayerRoom(v, p);
        }
        v.dirty.add(p.id);
      }
      const next = info(p, online);
      const ctx = { vars: v, db: c.db };
      if (JSON.stringify(next) !== shown) sendInfo(ctx, p, next, from);
      // More tokens show to nobody else, but `info` is what makes their own tabs read their stats again.
      else if (p.todayTokens !== tokensBefore)
        for (const t of v.tabsByUser.get(p.id) ?? []) t.conn.send("info", next);
      // A new name, level or look shows through the house's walls too.
      if (companyOfRoom(p.room) !== null) markHousesStale(v);
      const lifted: number[] = [];
      // A level that grew their office: the room grows right and down, so everyone inside stays valid.
      if (buildOffice(v.state, p.id)) lifted.push(...(await rebuildOffice(ctx, p.id)));
      // A door came, went or was renamed: in the old building and the new one.
      if (doorKey(p) !== hadDoor) {
        for (const id of new Set([before, p.companyId])) {
          if (id != null) lifted.push(...(await rebuildHq(ctx, id)));
        }
      }
      return lifted;
    },

    /**
     * From `town`, when an admin deletes an account: out of the world, and their tabs closed. Their drops
     * go, and so does what's on their office floor: returns those ids, for `town` to give back.
     */
    removePlayer: async (c, userId: number): Promise<number[]> => {
      const v = c.vars;
      requireInternal(callerFrom(v.callers, c.conn.id));
      const ctx = { vars: v, db: c.db };
      const drops = [...DROPS.values()]
        .flat()
        .filter((d) => (d.by === userId && d.co === undefined) || d.room === `office:${userId}`);
      for (const d of drops) lift(ctx, d);
      const ids = drops.map((d) => d.id);
      // Their office goes too; anyone inside stays until they leave.
      delete v.state.offices[userId];
      clearOffice(userId);
      const p = v.state.players[userId];
      if (!p) return ids;
      alight(v.fleet, userId, Date.now());
      const own = ownCar(v.fleet, userId);
      if (own) putOut(v, removeCar(v.fleet, own.id), own);
      sendToRoom(ctx, p.room, "moves", writeMoves({ room: p.room, join: [], m: [], leave: [userId] }));
      rouletteLeave(ctx, userId);
      // Before the player goes: it's their room that finds a tab in the index.
      for (const [id, tab] of [...v.tabs]) if (tab.userId === userId) removeTab(v, id);
      unindexPlayer(v, p);
      delete v.state.players[userId];
      v.kept.markDirty("players", userId);
      markHousesStale(v);
      for (const vars of [v.online, v.announced, v.steps, v.lastInput, v.lastDid, v.fishing, v.joinedRoom])
        vars.delete(userId);
      for (const set of [v.dirty, v.hidden]) set.delete(userId);
      for (const [id, who] of v.callers) {
        if (who.kind === "user" && who.userId === userId) {
          c.conns
            .get(id)
            ?.disconnect("deleted")
            .catch(() => {});
        }
      }
      if (p.companyId !== null) ids.push(...(await rebuildHq(ctx, p.companyId)));
      return ids;
    },

    /** From `town`. Returns drops the rebuilt town has no place for, to give back. */
    setCompany: (c, company: CompanyInfo): number[] => {
      requireInternal(callerOf(c));
      const before = c.vars.state.companies[company.id];
      if (before && JSON.stringify(before) === JSON.stringify(company)) return [];
      const tier = (co: CompanyInfo) => houseTier(co.topTokens30d ?? co.tokens30d, co.members);
      // A house built, moved or grown is new walls for the cars.
      const walls = before?.plot !== company.plot || tier(before) !== tier(company);
      c.vars.state.companies[company.id] = company;
      // Every member's sync sends it: most often only its tokens moved, which shows on the sign in town alone.
      // Whoever comes into town later has it from the snapshot.
      if (before && onlyTokensMoved(before, company)) {
        sendToRoom(c, "town", "companyToday", { id: company.id, todayTokens: company.todayTokens });
        return [];
      }
      c.broadcast("companies", Object.values(c.vars.state.companies));
      // The town's map is its plots: only a new company or a moved one rebuilds it.
      const moved = before?.plot !== company.plot;
      if (moved) buildTown(c.vars.state, c.vars.dirty);
      if (walls) {
        c.vars.ground = null;
        repark(c.vars.fleet, company.id, parkingAt(c.vars, company.id));
      }
      return moved ? liftMisplaced(c, "town") : [];
    },

    /** A company closed. Returns the drops on its building's floor, and any its plot had, to give back. */
    removeCompany: async (c, id: number): Promise<number[]> => {
      requireInternal(callerOf(c));
      parkCompany(c.vars, id, []);
      c.vars.ground = null;
      delete c.vars.state.companies[id];
      const drops = [...dropsIn(`hq:${id}`), ...dropsIn(`common:${id}`)];
      for (const d of drops) lift(c, d);
      buildTown(c.vars.state, c.vars.dirty);
      const ids = [...drops.map((d) => d.id), ...liftMisplaced(c, "town")];
      await rebuildHq(c, id);
      c.broadcast("companies", Object.values(c.vars.state.companies));
      return ids;
    },

    /** From `town`: an office's wallpaper or floor changed. Whoever is inside sees it. */
    setOfficeInfo: async (c, userId: number, office: Office): Promise<void> => {
      requireInternal(callerOf(c));
      const was = officeOf(c.vars.state, userId);
      if (JSON.stringify(was) === JSON.stringify(office)) return;
      c.vars.state.offices[userId] = office;
      if (buildOffice(c.vars.state, userId)) await rebuildOffice(c, userId);
    },

    /** From `town`, for the offices list: every office, as it is now. */
    openOffices: (c) => {
      const v = c.vars;
      requireInternal(callerFrom(v.callers, c.conn.id));
      const out: OpenOffice[] = [];
      for (const key in v.state.players) {
        const p = v.state.players[key]!;
        if (!hasOffice(p)) continue;
        out.push({
          id: p.id,
          name: p.name,
          level: p.level,
          company: v.state.companies[p.companyId!]?.name ?? "",
          tier: officeTier(p.level, officeOf(v.state, p.id).size),
          inside: onlineIn(v, `office:${p.id}`).length,
        });
      }
      return out;
    },

    /** From `town`: the keynote schedule, changed on the admin page. */
    setKeynotes: (c, list: Keynote[]): void => {
      requireInternal(callerOf(c));
      c.vars.keynotesPushed++;
      keepKeynotes(c, list);
    },

    /** From `town`: a line for one player's open tabs (a company application, a trade, an answer). */
    notify: (c, userId: number, notice: Notice): void => {
      requireInternal(callerOf(c));
      sendToUser(c, userId, "notice", notice);
    },

    /** From `town`: a line for everyone in the game (a toast), and in the town square's chat. */
    announceTown: async (c, text: string, open?: Notice["open"], remark?: string): Promise<void> => {
      requireInternal(callerOf(c));
      const notice: Notice = open ? { text, open } : { text };
      for (const t of c.vars.tabs.values()) t.conn.send("notice", notice);
      await announce(c, "town", text);
      if (remark) barkeepRemark(c, remark);
    },

    /** From `town`: what this week's kills dropped, for everyone (the dungeon flies it to their desk). */
    announceLoot: (c, news: LootNews[]): void => {
      requireInternal(callerOf(c));
      for (const t of c.vars.tabs.values()) t.conn.send("loot", news);
    },

    /**
     * From `town`: an item on the floor of the room its dropper is in. A hat or a pet goes on their tile,
     * or the nearest free one; furniture on the tile they face, or the nearest free floor tile to it
     * where it's in nobody's way (`noFurniture`) and walls nobody in.
     */
    placeDrop: (
      c,
      {
        id,
        item,
        by,
        co,
        onto,
      }: {
        id: number;
        item: string;
        by: number;
        co?: number;
        onto?: TileAt & { rot?: number };
      },
    ): Drop | { notice: string } => {
      requireInternal(callerOf(c));
      const p = c.vars.state.players[by];
      const full = { notice: "There's no room on the floor here." };
      if (p?.state === "drive") return { notice: "Get out of the car first." };
      if (p && shopOfRoom(p.room))
        return { notice: "The shopkeeper shakes her head: not on the shop floor." };
      // Company furniture goes only in its own building, or its common room upstairs.
      if (co !== undefined && p?.room !== `hq:${co}` && p?.room !== `common:${co}`)
        return { notice: "Go into your building to put it out." };
      const here = p ? dropsIn(p.room) : [];
      const cap =
        ownerOfOffice(p?.room ?? "town") === null && co === undefined ? DROPS_PER_ROOM : OFFICE_PIECES;
      if (!p || here.length >= cap) return full;
      // Touched grass is earned, not loot: only onto your own office's floor, where nobody else takes it.
      // A company's piece isn't tradeable, so `canDropIn` would refuse it: it was checked against its building above.
      if (co === undefined && !canDropIn(item, p.room, by))
        return { notice: "That one only goes down in your own office." };
      const map = mapOf(p.room);
      const piece = pieceOfDrop({ item });
      const w = piece?.w ?? 1;
      const rot = rotOf(onto?.rot);
      if (rot && (!piece || !canTurn(piece.ch))) return { notice: "That one hangs as it is." };
      const people = roomPlayers(c.vars, p.room);
      // One drop per tile; furniture lands on nobody, and not in anyone's way.
      const taken = new Set<string>();
      for (const d of here) {
        for (const [tx, ty] of dropTiles(d)) taken.add(`${tx},${ty}`);
      }
      // Nor in front of a poster, where it would hide it and keep anyone from taking it down.
      if (piece && !piece.wall) {
        for (const d of here) {
          if (!pieceOfDrop(d)?.wall) continue;
          for (const [tx, ty] of dropTiles(d)) taken.add(`${tx},${ty + 1}`);
        }
      }
      if (piece) {
        for (const o of people) taken.add(`${o.x},${o.y}`);
        for (const t of noFurniture(p.room, map)) taken.add(t);
      }
      const games = p.room === "town" ? Object.values(c.vars.state.games).map((g) => g.spot) : [];
      // Furniture: from the tile they face, so they choose where it goes. `findSpot` centres a TV on it:
      // facing right, that's one further, or it'd be over them.
      const [ax, ay] = piece ? DIRS[p.facing] : [0, 0];
      const from: [number, number] = [p.x + ax + (ax > 0 ? Math.floor(w / 2) : 0), p.y + ay];
      // Nor where it would leave anyone in the room no way out: the next spot over, then.
      // ponytail: a route per person per spot tried; fine for a room, flood from the exit if it isn't.
      const exit = map.find("x")[0];
      const wallsIn = (at: { x: number; y: number }) => {
        const next = withPieces([{ ch: piece!.ch, ...at }], map);
        return people.some((o) => !route(next, [o.x, o.y], exit!));
      };
      // A poster goes on the wall slot nearest them; it's wall already, so it blocks no one.
      // Furniture put down on a tile they picked (the ghost): that tile or none, by the same rules as `move`.
      if (
        onto &&
        piece &&
        !furnitureFits(
          p.room,
          { id, item, room: p.room, x: onto.x, y: onto.y, by },
          piece,
          onto.x,
          onto.y,
          people,
          rot,
        )
      )
        return { notice: "It doesn't fit there." };
      let spot =
        onto && piece
          ? { x: onto.x, y: onto.y }
          : piece?.wall
            ? wallSpot(map, p.x, w, piece.home)
            : findSpot(map, from, w, 1, games, taken);
      // In an office the door, the desk and every seat stay reachable too (`cutsOff`).
      const blocks = (at: { x: number; y: number }) =>
        wallsIn(at) || (ownerOfOffice(p.room) !== null && cutsOff(map, { ch: piece!.ch, ...at }));
      while (!onto && spot && piece && !piece.wall && exit && blocks(spot)) {
        taken.add(`${spot.x},${spot.y}`);
        spot = findSpot(map, from, w, 1, games, taken);
      }
      if (!spot)
        return piece?.wall
          ? { notice: "No bare wall left to hang it: it needs floor to stand on in front of it." }
          : full;
      const drop: Drop = {
        id,
        item,
        room: p.room,
        ...spot,
        by,
        ...(co !== undefined && { co }),
        ...(rot && { rot }),
      };
      lay(c, drop);
      return drop;
    },

    /** From `town`: whether a player stands at the garage's door, where cars are sold. */
    nearGarage: (c, userId: number): boolean => {
      requireInternal(callerOf(c));
      const p = c.vars.state.players[userId];
      return p?.room === "town" && byGarage(p.x, p.y);
    },

    /** From `town`: the company's cars are now these: new ones are parked by it, sold or closed ones go. */
    setCompanyCars: (c, companyId: number, cars: CompanyCar[]): void => {
      requireInternal(callerOf(c));
      parkCompany(c.vars, companyId, cars);
    },

    /** E by a car: behind its wheel if it is yours to drive and free, else beside whoever drives. */
    carEnter: (c, carId: unknown): CarAnswer => {
      const v = c.vars;
      const p = v.state.players[requireUser(callerOf(c))];
      const car = typeof carId === "number" ? v.fleet.cars.get(carId) : undefined;
      if (!p || !car) return { notice: "🚗 That car has gone." };
      const now = Date.now();
      touch(c, p, now);
      if (p.room !== "town" || (p.state !== "idle" && p.state !== "sit")) return { notice: "Not now." };
      const icon = iconOf(carModel(car.model)!);
      if (reachOf(car, p.x + 0.5, p.y + 0.5) > REACH) return { notice: `${icon} Walk up to it first.` };
      if (speedNow(car, now) >= STEP_OUT_SPEED) return { notice: `${icon} Wait for it to stop.` };
      const owner =
        car.kind === "company" ? v.state.companies[car.owner]?.name : v.state.players[car.owner]?.name;
      const got = board(v.fleet, car, p, owner ?? "someone else", now);
      if ("notice" in got) return got;
      getIn(c, p, car);
      return { car: shown(car), seat: got.seat };
    },

    /**
     * One of the cars you own, put on the nearest free road to you (at the garage, out on the forecourt), you at
     * its wheel. The one you had out goes.
     */
    carTake: async (c, model: unknown, paint: unknown): Promise<CarAnswer> => {
      const v = c.vars;
      const userId = requireUser(callerOf(c));
      const m = carModel(model);
      if (!m || !Number.isInteger(paint) || !PAINTS[paint as number])
        throw new UserError("There's no such car.", { code: "not_found" });
      if (!v.takes.take(String(userId), Date.now()))
        throw new UserError("Slow down a little.", { code: "rate_limited" });
      const owned = await main(c.client()).town.carsOf(userId);
      if (!owned.includes(m.id)) return { notice: `${iconOf(m)} You don't own a ${m.name}.` };
      // Asked now: they may have walked off, or got into something, while `town` answered.
      const p = v.state.players[userId];
      if (p?.room !== "town" || (p.state !== "idle" && p.state !== "sit"))
        return { notice: "🚗 Get out on your feet in town first." };
      const now = Date.now();
      touch(c, p, now);
      const ground = townGround(v);
      const [x, y] = byGarage(p.x, p.y) ? FORECOURT : [p.x + 0.5, p.y + 0.5];
      const others = obstacles(v.fleet, ownCar(v.fleet, userId)?.id);
      const spot = clearSpot({ ...ground, others }, x, y, m, TAKE_REACH);
      if (!spot) return { notice: "🚗 No road near here. Try out in the street, or at the garage." };
      const old = ownCar(v.fleet, userId);
      const { car, left } = takeOut(v.fleet, userId, m.id, paint as number, spot, now);
      if (old) putOut(v, left, old);
      getIn(c, p, car);
      return { car: shown(car), seat: 0 };
    },

    /**
     * From the driver, every `REPORT_MS`: where the car is now. Null when taken as said; else where it is after
     * all, for their game to go back to.
     */
    carReport: (c, raw: unknown) => {
      const v = c.vars;
      const userId = requireUser(callerFrom(v.callers, c.conn.id));
      const at = carOf(v.fleet, userId);
      if (at?.seat !== 0) return null;
      const { car } = at;
      const now = Date.now();
      v.lastInput.set(userId, now);
      const race = raceIn(v, userId, car);
      const practice = race ? undefined : practiceIn(v, userId, car);
      const was = { x: car.x, y: car.y, at: car.reportedAt };
      const pace = race ? paceIn(race, car, now) : practice && practicePace(practice, car);
      if (!report(car, raw, townGround(v), now, pace)) {
        const { x, y, a, steer, flags } = car;
        return { x, y, a, speed: 0, steer, flags };
      }
      v.fleet.moved.add(car.id);
      carry(v, car);
      if (race) raced(v.races, race, userId, was, car, was.at, now);
      if (practice) {
        const { pull } = tuned(carModel(car.model)!, practice.tune, courseIn(practice));
        practised(v.practices, practice, userId, was, car, was.at, now, pull);
      }
      return null;
    },

    /** Calls a race: `raw` says where, in what and for how much (`Call`). Whoever calls it is the first in it. */
    raceCall: async (c, raw: unknown): Promise<void> => {
      const p = atRaces(c);
      const call = checkCall(raw);
      if ("refused" in call) throw new UserError(call.refused, { code: "bad_race" });
      const { races } = c.vars;
      if (isRacing(races, p.id)) throw new UserError("You're in a race already.", { code: "racing" });
      const now = Date.now();
      if (!c.vars.raceCalls.take(String(p.id), now))
        throw new UserError("You've called a few already. Give it a minute.", { code: "rate_limited" });
      const route = routeFor(c.vars, call, raw, p.name);
      const course = courseOf(call.course, route);
      if (!course) throw new UserError("The town keeps within its roads for now.", { code: "bad_race" });
      if (raceOn(races, course))
        throw new UserError(`${course.name} is taken. Join that one, or race elsewhere.`, {
          code: "taken",
        });
      const race = openRace(races, nextRaceId(races, now), call, p.id, now, route);
      try {
        await putStake(c, race, p);
      } catch (err) {
        races.list.splice(races.list.indexOf(race), 1);
        throw err;
      }
    },

    /** The way Town Limits goes as the town stands, for its page; null while it would be the roads and nothing else. */
    raceRoute: (c): Route | null => {
      requireUser(callerOf(c));
      return limitsNow(c.vars);
    },

    /** Into a race somebody has called: its stake goes in the pot. */
    raceEnter: async (c, raceId: unknown): Promise<void> => {
      const p = atRaces(c);
      const race = raceById(c.vars, raceId);
      const refused = entryRefused(c.vars.races, race, p.id);
      if (refused !== null) throw new UserError(refused, { code: "no_entry" });
      await putStake(c, race!, p);
    },

    /** Out of a race that hasn't gone to the grid, stake and all; from there on one gets out of the car. */
    raceLeave: async (c, raceId: unknown): Promise<void> => {
      const p = atRaces(c);
      const race = raceById(c.vars, raceId);
      if (race?.phase !== "open" || !race.racers.some((r) => r.id === p.id))
        throw new UserError("It's too late to pull out.", { code: "too_late" });
      await pullOut(c, race, p.id);
    },

    /** From whoever called it: no more waiting. */
    raceStart: (c, raceId: unknown): void => {
      const p = atRaces(c);
      const race = raceById(c.vars, raceId);
      if (race?.phase !== "open" || race.by !== p.id)
        throw new UserError("That race isn't yours to start.", { code: "not_yours" });
      if (race.racers.length < fewest(race))
        throw new UserError("With coins on it, it takes two.", { code: "too_few" });
      race.until = Date.now();
      c.vars.races.isStale = true;
    },

    /** One bet on one racer, from somebody who only looks on, until the lights go out. */
    raceBet: async (c, raceId: unknown, on: unknown, amount: unknown): Promise<void> => {
      const p = atRaces(c);
      const { races } = c.vars;
      const race = raceById(c.vars, raceId);
      const refused = race ? betRefused(race, p.id, on, amount, Date.now()) : "That race has gone.";
      if (refused !== null) throw new UserError(refused, { code: "bad_bet" });
      if (race!.entering.has(p.id) || race!.betting.has(p.id))
        throw new UserError("One moment.", { code: "busy" });
      const bet = { userId: p.id, on: on as number, amount: amount as number };
      race!.betting.add(p.id);
      try {
        await main(c.client()).town.hold(raceBetsRef(race!.id), "bet", [bet]);
      } catch (err) {
        race!.betting.delete(p.id);
        throw err;
      }
      // Whoever they backed pulled out meanwhile, or it is over: their coins come straight back.
      if (race!.result || !race!.racers.some((r) => r.id === on)) {
        void giveBack(c, race!, "bet", [p.id]);
        throw new UserError("Too late: your bet is back.", { code: "too_late" });
      }
      race!.betting.delete(p.id);
      race!.bets.push(bet);
      races.isStale = true;
    },

    /**
     * To the start of a course, to practise it: `raw` says which and in what tune (a `Call`, its coins aside). Whoever is
     * at the same already is there too.
     */
    practise: (c, raw: unknown): SetOut => {
      const p = atRaces(c);
      const call = checkCall({ ...(raw as Call | null), stake: 0, split: "all" });
      if ("refused" in call) throw new UserError(call.refused, { code: "bad_race" });
      // Working out a drawing takes a moment, whatever it is for.
      if (call.course === DRAWN.id && !c.vars.raceCalls.take(String(p.id), Date.now()))
        throw new UserError("You've drawn a few already. Give it a minute.", { code: "rate_limited" });
      const route = routeFor(c.vars, call, raw, p.name);
      const course = courseOf(call.course, route);
      if (!course) throw new UserError("The town keeps within its roads for now.", { code: "bad_race" });
      return toStart(c, p, () =>
        practiceOf(c.vars.practices, { course: call.course, tune: call.tune, route }, course),
      );
    },

    /** Beside whoever is at practice `id`, on the same course. */
    practiseWith: (c, id: unknown): SetOut => {
      const p = atRaces(c);
      return toStart(c, p, () => c.vars.practices.list.find((q) => q.id === id));
    },

    /** Back to the start for another go. */
    practiseAgain: (c): SetOut => {
      const p = atRaces(c);
      return toStart(c, p, () => practiceWith(c.vars.practices, p.id));
    },

    /** Enough: one drives on from where one is, as one's car always goes. */
    practiseStop: (c): void => {
      stopPractice(c.vars.practices, atRaces(c).id);
    },

    /** Out beside the car, once it has all but stopped. */
    carLeave: (c): StepResult => {
      const v = c.vars;
      const p = v.state.players[requireUser(callerOf(c))];
      const at = p && carOf(v.fleet, p.id);
      if (!p || !at) return null;
      const now = Date.now();
      touch(c, p, now);
      if (speedNow(at.car, now) >= STEP_OUT_SPEED)
        return { notice: `${iconOf(carModel(at.car.model)!)} Stop first.` };
      getOut(v, p);
      return correction(p);
    },

    /** A passenger over into the empty driver's seat. */
    carShift: (c): CarAnswer => {
      const v = c.vars;
      const p = v.state.players[requireUser(callerOf(c))];
      if (!p) return { notice: "Not now." };
      const now = Date.now();
      touch(c, p, now);
      const got = shift(v.fleet, p, now);
      return "notice" in got ? got : { car: shown(got.car), seat: 0 };
    },

    /** The horn of the car you're in, for the town to hear. */
    carHorn: (c): void => {
      const v = c.vars;
      const userId = requireUser(callerOf(c));
      const at = carOf(v.fleet, userId);
      if (at && v.horns.take(String(userId), Date.now())) sendToRoom(c, "town", "horn", at.car.id);
    },

    /**
     * Use the thing of a quarter you stand or sit by (`district.ts`): everybody in town sees and hears it. Why not,
     * or null; too fast is said nothing about.
     */
    useThing: (c, id: unknown, way: unknown): string | null => {
      const v = c.vars;
      const p = v.state.players[requireUser(callerOf(c))];
      const thing = thingById(id);
      if (!p || !thing?.use) return "There's nothing to do with that.";
      if (!Number.isInteger(way) || (way as number) < 0 || (way as number) >= thing.use.ways)
        return "That isn't something it does.";
      if (p.room !== "town" || (p.state !== "idle" && p.state !== "sit")) return "Get up on your feet first.";
      const by = [...Object.values(DIRS), ...(thing.is === "floor" ? [[0, 0] as const] : [])];
      if (!by.some(([dx, dy]) => thingAt(p.x + dx, p.y + dy) === thing)) return "Walk up to it first.";
      const now = Date.now();
      if (!v.uses.take(String(p.id), now)) return null;
      touch(c, p, now);
      if (thing.use.stays) v.things[thing.id] = { way: way as number, at: now };
      sendToRoom(c, "town", "thingUsed", {
        thing: thing.id,
        way: way as number,
        userId: p.id,
      } satisfies ThingUsed);
      return null;
    },

    /** From `town`: the room a player stands in right now (null: not in the world), for what is sold where. */
    roomOfPlayer: (c, userId: number): string | null => {
      requireInternal(callerOf(c));
      return c.vars.state.players[userId]?.room ?? null;
    },

    /** From `town`: drops already on a floor (an office's desk and chair, at `OFFICE_LEVEL`). */
    placeDrops: (c, drops: Drop[]): void => {
      requireInternal(callerOf(c));
      for (const d of drops) lay(c, d);
    },

    /** From `town`'s sweeper: drops gone back to their droppers. */
    removeDrops: (c, ids: number[]): void => {
      requireInternal(callerOf(c));
      const gone = new Set(ids);
      for (const d of [...DROPS.values()].flat()) {
        if (gone.has(d.id)) lift(c, d);
      }
    },

    /** From `player`: what one of a player's computers says of its agents. Only their own tabs hear it. */
    agentsNow: (c, userId: number, computer: number, report: AgentsReport): void => {
      requireInternal(callerOf(c));
      const now = Date.now();
      c.vars.agents.say(userId, computer, report.running, now);
      tellAgents(c, userId, report.done, now);
    },

    /** From `player` after an ingest: offline players work at their desk while agents run. */
    activity: (
      c,
      userId: number,
      lastAt: number,
      liveAgents: number,
      burn: number,
      hourTokens: number,
    ): void => {
      const v = c.vars;
      requireInternal(callerFrom(v.callers, c.conn.id));
      const now = Date.now();
      v.cop.burns.set(userId, { id: userId, tokens: hourTokens, at: now });
      const p = v.state.players[userId];
      if (!p) return;
      p.lastAgentAt = Math.max(p.lastAgentAt, lastAt);
      // Of what everyone sees (`info`), only the agent count can change here.
      const changed = p.liveAgents !== liveAgents;
      p.liveAgents = liveAgents;
      p.burn = burn;
      v.kept.markDirty("players", userId);
      const online = v.online.has(userId);
      const from = p.room;
      if (!online) {
        v.settleWatch.add(p.id);
        const want = restState(p, now);
        if (p.state !== want) {
          rest(p, want, v);
          v.dirty.add(p.id);
          if (p.companyId !== null) markHousesStale(v);
        }
      }
      if (changed) sendInfo({ vars: v }, p, info(p, online), from);
    },
  },
});

// Plain functions over what the world keeps. The tick and the actions both use them.

/** What a player can only do so often. */
type Deed = "jump" | "toss" | "whack" | "knock" | "cast" | "track" | `pet:${PetAct}`;

/** When `userId` last did each thing, to read and to write. */
function lastDidOf(v: Pick<Vars, "lastDid">, userId: number): Partial<Record<Deed, number>> {
  const last = v.lastDid.get(userId) ?? {};
  v.lastDid.set(userId, last);
  return last;
}

/** Whether `userId` did `deed` less than `ms` ago. If not, they do it now. */
function tooSoon(v: Pick<Vars, "lastDid">, userId: number, deed: Deed, ms: number, now: number): boolean {
  const last = lastDidOf(v, userId);
  if (now - (last[deed] ?? 0) < ms) return true;
  last[deed] = now;
  return false;
}

/** Whether someone has an office: in a company, from `OFFICE_LEVEL`. */
const hasOffice = (p: PlayerCore) => p.companyId !== null && p.level >= OFFICE_LEVEL;

type Vars = Awaited<ReturnType<typeof makeVars>>;

/** What the plain functions use of the actor's context: its memory and the other actors. */
type Ctx = { vars: Vars; client: () => Parameters<typeof main>[0] };
/** A context that also reaches every tab at once (the feeds' news). */
type Broadcaster = Ctx & { broadcast(name: string, ...args: unknown[]): void };

type IndexVars = Pick<Vars, "state" | "tabs" | "tabsByUser" | "tabsByRoom" | "playersByRoom" | "playerRoom">;

function markHousesStale(v: Pick<Vars, "housesStale" | "cachedHouses">): void {
  v.housesStale = true;
  v.cachedHouses = null;
}

/** Puts `value` in the set at `key`. */
function addTo<K, T>(sets: Map<K, Set<T>>, key: K, value: T): void {
  const set = sets.get(key);
  if (set) set.add(value);
  else sets.set(key, new Set([value]));
}

/** Takes `value` out of the set at `key`; an empty set goes. */
function dropFrom<K, T>(sets: Map<K, Set<T>>, key: K, value: T): void {
  const set = sets.get(key);
  if (set?.delete(value) && set.size === 0) sets.delete(key);
}

function rebuildPlayerIndex(v: IndexVars): void {
  v.playersByRoom.clear();
  v.playerRoom.clear();
  for (const p of Object.values(v.state.players)) {
    addTo(v.playersByRoom, p.room, p);
    v.playerRoom.set(p.id, p.room);
  }
}

function addTab(v: IndexVars, connId: string, tab: Tab): void {
  if (v.tabs.has(connId)) removeTab(v, connId);
  v.tabs.set(connId, tab);
  addTo(v.tabsByUser, tab.userId, tab);
  const room = v.state.players[tab.userId]?.room;
  if (room !== undefined) addTo(v.tabsByRoom, room, tab);
}

function removeTab(v: IndexVars, connId: string): Tab | undefined {
  const tab = v.tabs.get(connId);
  if (!tab) return undefined;
  v.tabs.delete(connId);
  dropFrom(v.tabsByUser, tab.userId, tab);
  const room = v.playerRoom.get(tab.userId) ?? v.state.players[tab.userId]?.room;
  if (room !== undefined) dropFrom(v.tabsByRoom, room, tab);
  return tab;
}

/** Moves `p` and their tabs to the room they are in now. Whatever changes a player's room calls it in the same go. */
function syncPlayerRoom(v: IndexVars, p: WorldPlayer): void {
  const prev = v.playerRoom.get(p.id);
  if (prev === p.room) return;
  if (prev !== undefined) dropFrom(v.playersByRoom, prev, p);
  addTo(v.playersByRoom, p.room, p);
  v.playerRoom.set(p.id, p.room);
  for (const t of v.tabsByUser.get(p.id) ?? []) {
    if (prev !== undefined) dropFrom(v.tabsByRoom, prev, t);
    addTo(v.tabsByRoom, p.room, t);
  }
}

function unindexPlayer(v: IndexVars, p: WorldPlayer): void {
  const prev = v.playerRoom.get(p.id);
  if (prev === undefined) return;
  dropFrom(v.playersByRoom, prev, p);
  v.playerRoom.delete(p.id);
}

const roomPlayers = (v: IndexVars, room: RoomId): WorldPlayer[] => [...(v.playersByRoom.get(room) ?? [])];

/** The ids of everyone online in `room`. */
const onlineIn = (v: IndexVars & Pick<Vars, "online">, room: RoomId): number[] =>
  roomPlayers(v, room).flatMap((p) => (v.online.has(p.id) ? [p.id] : []));

const roomHasPlayerAt = (v: IndexVars, room: RoomId, x: number, y: number, exceptId?: number): boolean =>
  roomPlayers(v, room).some((o) => o.id !== exceptId && o.x === x && o.y === y);

/** Ticks in a minute, and in the five between flushes: the regulars' plaques (`TavernClock`). */
const MINUTE_TICKS = 600;
const FLUSH_TICKS = 5 * MINUTE_TICKS;

/** Once a minute, whoever is awake in the Tavern earns a minute; every five, `town` hears of them in one call. */
function tavernBeat(c: Ctx, n: number, now: number): void {
  const clock = c.vars.tavern;
  if (n % MINUTE_TICKS === 0) {
    const present = [...c.vars.online.keys()].filter((id) => {
      const p = c.vars.state.players[id];
      return p && counts(p);
    });
    clock.tick(present, now);
  }
  if (n % FLUSH_TICKS !== 0) return;
  const rows = clock.take();
  if (rows.length === 0) return;
  main(c.client())
    .town.tavernMinutes(dayKey(now), rows)
    .catch((err) => {
      clock.restore(rows);
      console.warn(`[tavern] minutes: ${String(err)}`);
    });
}

function upsert(s: WorldState, core: PlayerCore, v: IndexVars): WorldPlayer {
  const existing = s.players[core.id];
  if (existing) return Object.assign(existing, core);
  const p: WorldPlayer = {
    ...core,
    ...townSpawn(),
    state: "idle",
    lastAgentAt: 0,
    liveAgents: 0,
  };
  s.players[core.id] = p;
  rest(p, "away", v);
  p.back = null; // Nowhere to go back to: a new player wakes up at home.
  return p;
}

function plots(s: WorldState): Map<number, { id: number; name: string }> {
  const out = new Map<number, { id: number; name: string }>();
  for (const co of Object.values(s.companies)) out.set(co.plot, co);
  return out;
}

/**
 * Rebuilds the town for its companies. Anyone now standing inside a new house, or past the edge of a
 * town that shrank, goes back to the square.
 */
function buildTown(s: WorldState, dirty?: Set<number>): void {
  const town = setTown([...plots(s).keys()]);
  for (const p of Object.values(s.players)) {
    const where = p.state === "away" || p.state === "working" ? p.back : p;
    const tile = where?.room === "town" && !p.arena ? town.kind(where.x, where.y) : null;
    if (!tile || tile.walk || tile.seat) continue;
    Object.assign(where!, townSpawn());
    dirty?.add(p.id);
  }
}

/**
 * The doors in a company's building: its members from `OFFICE_LEVEL`, each at the slot stored for them. A
 * new owner takes the lowest free slot; one who left (or moved company, or lost the level) frees theirs, and
 * nobody else's moves.
 */
function doorsOf(s: WorldState, companyId: number): Door[] {
  const members = Object.values(s.players).filter((p) => p.companyId === companyId && hasOffice(p));
  const slots = s.doorSlots;
  const kept = new Map<number, number>();
  for (const [id, v] of Object.entries(slots)) {
    if (v.company !== companyId) continue;
    if (members.some((p) => p.id === Number(id))) kept.set(Number(id), v.slot);
    else delete slots[id];
  }
  const placed = assignSlots(
    members.map((p) => p.id),
    kept,
  );
  for (const [id, slot] of placed) slots[id] = { company: companyId, slot };
  return doorsFor(
    members.map((p) => ({
      userId: p.id,
      name: p.name,
      slot: placed.get(p.id)!,
    })),
  );
}

/** What puts a door in a building: their company and name, from `OFFICE_LEVEL`. */
const doorKey = (p?: PlayerCore) => (p && hasOffice(p) ? `${p.companyId}:${p.name}` : "");

/**
 * Rebuilds a company's building for its doors (a closed company's goes). Like `buildTown`, anyone now
 * inside a wall (a hallway that went) goes back to the entry.
 */
function buildHq(s: WorldState, companyId: number, dirty?: Set<number>): void {
  const room = `hq:${companyId}` as const;
  if (s.companies[companyId]) setHq(companyId, doorsOf(s, companyId));
  else HQS.delete(companyId);
  const map = mapOf(room);
  for (const p of Object.values(s.players)) {
    const where = p.state === "away" || p.state === "working" ? p.back : p;
    const tile = where?.room === room ? map.kind(where.x, where.y) : null;
    if (!tile || tile.walk || tile.seat) continue;
    Object.assign(where!, roomEntry(room));
    dirty?.add(p.id);
  }
}

/** Resting, `p` is at their desk while their agents ran in the last `WORKING_MS`, else in bed. */
const restState = (p: WorldPlayer, now: number): "working" | "away" =>
  now - p.lastAgentAt < WORKING_MS ? "working" : "away";

/** Where `p` is now, for coming back to. */
const spotOf = (p: WorldPlayer, state: "idle" | "sit"): NonNullable<WorldPlayer["back"]> => ({
  room: p.room,
  x: p.x,
  y: p.y,
  facing: p.facing,
  state,
});

/** Where a resting player goes back to by default: where they got up, which from the dorm is the Tavern's door. */
const restedSpot = (p: WorldPlayer): NonNullable<WorldPlayer["back"]> =>
  p.room === "upstairs" ? { ...roomEntry("inn"), state: "idle" } : spotOf(p, "idle");

/** Sends `p` to their bed (`away`) or desk (`working`) at home, remembering where they were. */
function rest(p: WorldPlayer, state: "away" | "working", v: IndexVars): void {
  if (p.state === "idle" || p.state === "sit") p.back = spotOf(p, p.state);
  stopDance(p);
  p.sneaking = false;
  // In a battle, they rest at their arena desk, typing away.
  if (p.arena) {
    Object.assign(p, { room: "town", x: p.arena.x, y: p.arena.y, facing: p.arena.facing, state: "working" });
    syncPlayerRoom(v, p);
    return;
  }
  const room = homeRoom(p.companyId);
  const taken = new Set<string>();
  for (const o of roomPlayers(v, room)) if (o.id !== p.id) taken.add(`${o.x},${o.y}`);
  Object.assign(p, restSpot(room, state, taken), { state });
  syncPlayerRoom(v, p);
}

/**
 * Whether `p` may go back to `to`: a tile you can stand or sit on (the map may have changed since), not
 * a house they've left, not an office that's gone.
 */
function canReturn(s: WorldState, p: WorldPlayer, to: Place): boolean {
  const tile = mapOf(to.room).kind(to.x, to.y);
  const house = memberRoomOf(to.room);
  const owner = ownerOfOffice(to.room);
  const o = owner === null ? undefined : s.players[owner];
  return (
    (!!tile.walk || !!tile.seat) &&
    (house === null || house === p.companyId) &&
    (owner === null || (!!o && hasOffice(o)))
  );
}

/**
 * Gets up a resting player: back where they were before resting, if they can
 * still be there (`canReturn`), else up where they lie. False if they weren't
 * resting.
 */
function wake(s: WorldState, p: WorldPlayer, v: IndexVars): boolean {
  if (p.state !== "away" && p.state !== "working") return false;
  const back = p.back;
  p.back = null;
  if (!back || !canReturn(s, p, back)) {
    // From their bed upstairs (no company, no home to wake in), they get up at the Tavern's door.
    Object.assign(p, p.room === "upstairs" ? roomEntry("inn") : {}, { state: "idle" });
    syncPlayerRoom(v, p);
    return true;
  }
  // Someone took their seat meanwhile, or it's gone: stand up there instead.
  const taken = roomHasPlayerAt(v, back.room, back.x, back.y, p.id);
  const seat = mapOf(back.room).kind(back.x, back.y).seat;
  Object.assign(p, back, { state: back.state === "sit" && seat && !taken ? "sit" : "idle" });
  syncPlayerRoom(v, p);
  return true;
}

/** Puts `p`'s rod away and their catch back: true if either was showing (their `info` changed). */
function stopFishing(p: WorldPlayer): boolean {
  if (!p.angling && !p.landing) return false;
  p.angling = null;
  p.landing = null;
  return true;
}

/** Ends `p`'s dance, if they're doing one; true if they were (their `info` changed). */
function stopDance(p: WorldPlayer): boolean {
  if (!p.dance) return false;
  p.dance = 0;
  p.danceSince = 0;
  return true;
}

/** Spends one step from `userId`'s budget (`takeStep`); false when it is used up. */
function spendStep(
  v: { steps: Map<number, { budget: number; at: number }> },
  userId: number,
  p: WorldPlayer,
  now: number,
  cost = 1,
): boolean {
  const s = v.steps.get(userId);
  const budget = takeStep(
    s ? s.budget : STEP_BURST,
    s ? s.at : 0,
    now,
    stepPace(p.polseUntil ?? 0, now),
    cost,
  );
  if (budget === null) return false;
  if (s) {
    s.budget = budget;
    s.at = now;
  } else {
    v.steps.set(userId, { budget, at: now });
  }
  return true;
}

/** The tile `p` faces after turning to `facing`, when that is a direction (an arrow key or a button's facing). */
function tileAhead(p: WorldPlayer, facing?: unknown): { x: number; y: number } {
  if (isFacing(facing)) p.facing = facing;
  const [dx, dy] = DIRS[p.facing];
  return { x: p.x + dx, y: p.y + dy };
}

/** Input from `p`: wakes them if they were dozing. */
function touch(c: Sender & { vars: Vars }, p: WorldPlayer, now: number): void {
  const v = c.vars;
  v.lastInput.set(p.id, now);
  if (!p.dozing) return;
  p.dozing = false;
  changed(c, p);
}

/** Offline players `settle` has to look at (working, in an arena, or not yet away), on wake. */
function watchOffline(v: Vars, now: number): void {
  v.settleWatch.clear();
  for (const p of Object.values(v.state.players)) {
    if (isBot(p.id) || v.online.has(p.id)) continue;
    if (p.state !== "away" || p.arena || now - p.lastAgentAt < WORKING_MS) v.settleWatch.add(p.id);
  }
}

/**
 * Idle players doze where they are (a second screen still shows the town); offline ones switch
 * between desk and bed as their agents start and stop. Returns who just dozed off.
 */
function settle(v: Vars, now: number): WorldPlayer[] {
  const dozed: WorldPlayer[] = [];
  const players = v.state.players;
  for (const id of v.online.keys()) {
    const p = players[id];
    if (!p || p.state === "playing" || p.state === "fps" || p.state === "drive" || isBot(id)) continue;
    // A dance goes on until it's stopped: nobody nods off in the middle of one.
    if (!p.dozing && !p.dance && now - (v.lastInput.get(id) ?? now) > IDLE_MS) {
      p.dozing = true;
      v.kept.markDirty("players", id);
      dozed.push(p);
    }
  }
  for (const id of v.settleWatch) {
    const p = players[id];
    if (!p || isBot(id) || v.online.has(id)) {
      v.settleWatch.delete(id);
      continue;
    }
    if (p.state === "playing") continue;
    const want = p.arena ? "working" : restState(p, now);
    if (p.state !== want) {
      rest(p, want, v);
      v.dirty.add(id);
    }
    if (p.state === "away" && !p.arena && want === "away") v.settleWatch.delete(id);
  }
  return dozed;
}

/** Anything standing in town at `now` that isn't on the map: nobody walks onto it. */
function onProp(
  s: WorldState,
  v: Pick<Vars, "launches" | "graves">,
  x: number,
  y: number,
  now = Date.now(),
): boolean {
  if (
    isCart(x, y) ||
    isTruck(x, y, now) ||
    isBarrel(x, y, now) ||
    isBonfire(x, y, now) ||
    isNytarProp(x, y, festiveAt(now)) ||
    (isStand(x, y) && activeLaunches(now, v.launches).length > 0) ||
    stoneAt(v.graves, x, y) !== undefined
  )
    return true;
  return Object.values(s.games).some((g) => propTiles(g.spot).some(([tx, ty]) => tx === x && ty === y));
}

/** A line in a room's chat: someone's (`say`), or the town's own by default (a game's result). */
async function announce(
  c: Sender & { vars: Pick<Vars, "chatLines">; db: Sql },
  room: RoomId,
  text: string,
  userId = 0,
  name = "🎮",
): Promise<ChatLine> {
  const at = Date.now();
  const [row] = await all<{ id: number }>(
    c.db,
    "INSERT INTO chat (room, user_id, name, text, at) VALUES (?, ?, ?, ?, ?) RETURNING id",
    room,
    userId,
    name,
    text,
    at,
  );
  const id = must(row, () => new Error("announce: the insert returned no row")).id;
  await c.db.execute("DELETE FROM chat WHERE room = ? AND id <= ?", room, id - CHAT_KEEP);
  const line: ChatLine = { id, room, userId, name, text };
  // A room whose chat is in memory gets the line there too (one that is not reads it from SQLite when asked).
  const kept = c.vars.chatLines.peek(room);
  if (kept)
    c.vars.chatLines.set(
      room,
      kept.then((lines) => withLine(lines, line)),
    );
  sendToRoom(c, room, "chat", line);
  return line;
}

/**
 * The Inn became the Tavern: whoever was saved where a bar or table stands now, or where the door can't
 * be reached (the barkeep's cell), goes back to bed or to the door. Seats that aren't any more stand up.
 */
function tidyInn(v: IndexVars): void {
  const s = v.state;
  const map = mapOf("inn");
  const door = roomEntry("inn");
  for (const p of Object.values(s.players)) {
    if (isBot(p.id)) continue;
    // Whoever slept in the Tavern's own beds before there was an upstairs goes up to theirs.
    if (p.room === "inn" && p.companyId === null && (p.state === "away" || p.state === "working")) {
      rest(p, p.state, v);
      continue;
    }
    if (p.room !== "inn") continue;
    const there = map.contains(p.x, p.y) && route(map, [p.x, p.y], [door.x, door.y]) !== null;
    if (there && !(p.state === "sit" && !map.kind(p.x, p.y).seat)) continue;
    if (p.state === "away" || p.state === "working") rest(p, p.state, v);
    else Object.assign(p, door, { state: "idle" });
  }
}

/** Puts every bot where it lives on wake (the square, unless it has a `home`), and drops bots no longer in `BOTS`. */
function placeBots(s: WorldState): void {
  for (const p of Object.values(s.players))
    if (isBot(p.id) && !BOTS.some((b) => b.id === p.id)) delete s.players[p.id];
  for (const b of BOTS)
    s.players[b.id] = {
      id: b.id,
      name: b.name,
      look: b.look,
      level: b.level,
      companyId: null,
      todayTokens: 0,
      prestige: NO_PRESTIGE,
      ...(b.home ?? townSpawn()),
      state: "idle",
      lastAgentAt: 0,
      liveAgents: 0,
    };
}

const runOf = (
  v: { bots: Map<number, BotRun> },
  id: number,
  every: [number, number],
  now: number,
): BotRun => {
  const run = v.bots.get(id) ?? {
    path: [],
    restUntil: now + between(BOT_PAUSE_MS),
    sayAt: now + between(every),
    following: null,
    followUntil: 0,
    coffee: null,
    cups: 0,
  };
  v.bots.set(id, run);
  return run;
};

/**
 * One step for each bot on a walk, following someone, or on its way to coffee; something new to do for
 * each that has stood around long enough. Returns the bots that just had coffee (they shake).
 */
function walkBots(s: WorldState, v: Vars, now: number): WorldPlayer[] {
  const map = mapOf("town");
  const inTown = onlineIn(v, "town");
  const drank: WorldPlayer[] = [];
  const live = liveKeynote(v.keynotes, now);
  /** Somewhere for a bot to step. */
  const isFree = (p: WorldPlayer, x: number, y: number) => {
    const { walk, portal } = map.kind(x, y);
    return !!walk && !portal && !onProp(s, v, x, y, now) && !isInCarsWay(v, p, x, y, now);
  };
  for (const b of BOTS) {
    const p = s.players[b.id];
    const run = runOf(v, b.id, b.every, now);
    if (p && GOERS.includes(b) && partyStep(v, p, run, live !== null)) continue;
    if (b.still || p?.room !== "town") continue;
    // A car stopped on it: out of there before anything else.
    const off = p.state === "sit" ? undefined : stepOff(v.fleet, [p.x, p.y], now, (x, y) => isFree(p, x, y));
    if (off) {
      const [dx, dy] = DIRS[off];
      Object.assign(p, { x: p.x + dx, y: p.y + dy, facing: off });
      Object.assign(run, { path: [], coffee: null });
      v.dirty.add(p.id);
      continue;
    }
    if (now < run.restUntil) continue;
    // An outage picnic: off to its seat on a blanket, and it sits there until it's over (`refreshOutage`).
    // A keynote on the Tavern's screen comes first for those going to it: they're on their way to the door.
    const seat =
      v.outage && !(live && GOERS.includes(b)) ? PICNIC_SEATS[BOTS.indexOf(b) % PICNIC_SEATS.length]! : null;
    if (seat && p.x === seat[0] && p.y === seat[1]) {
      if (p.state !== "sit") {
        Object.assign(p, { state: "sit", facing: "down" });
        v.dirty.add(p.id);
      }
      continue;
    }
    if (seat) {
      Object.assign(run, { following: null, coffee: null });
      if (run.path.length === 0) run.path = route(map, [p.x, p.y], seat) ?? [];
    }
    // Following someone: until they leave town or go offline, or it gets boring.
    if (run.following !== null && (now > run.followUntil || !inTown.includes(run.following))) {
      run.following = null;
      run.restUntil = now + between(BOT_PAUSE_MS);
      continue;
    }
    if (run.following === null && run.path.length === 0) {
      // At the coffee machine.
      if (run.coffee) {
        p.facing = run.coffee;
        run.coffee = null;
        for (let i = Math.round(between(BOT_CUPS)); i > 0; i--)
          p.coffeeUntil = drinkCoffee(p.coffeeUntil ?? 0, now);
        run.cups = Math.round(cupsLeft(p.coffeeUntil ?? 0, now));
        run.sayAt = Math.min(run.sayAt, now);
        run.restUntil = now + between(BOT_PAUSE_MS);
        v.dirty.add(p.id);
        drank.push(p);
        continue;
      }
      const roll = Math.random();
      const follow = b.followChance ?? BOT_FOLLOW_CHANCE;
      // Nobody gets two bots at once.
      const unclaimed = inTown.filter((id) => ![...v.bots.values()].some((r) => r.following === id));
      if (unclaimed.length > 0 && roll < follow) {
        run.following = pick(unclaimed);
        run.followUntil = now + between(BOT_FOLLOW_MS);
        run.sayAt = Math.min(run.sayAt, now + between(BOT_GREET_MS));
      } else if (roll < follow + BOT_COFFEE_CHANCE) {
        const trip = toCoffee(map, p.x, p.y);
        run.path = trip?.path ?? [];
        run.coffee = trip?.facing ?? null;
      } else run.path = stroll(map, p.x, p.y);
    }
    const leader = run.following === null ? null : s.players[run.following]!;
    // Right next to who it follows, it waits for them to move.
    const dir = leader ? chase(map, p.x, p.y, leader.x, leader.y) : run.path.shift();
    if (!dir) continue;
    const target = stepTarget(map, p.x, p.y, dir);
    p.facing = dir;
    // The town changed under it, a game table went up or a car stands there: give up on this walk.
    if (
      target.kind === "move" &&
      !onProp(s, v, target.x, target.y, now) &&
      !isInCarsWay(v, p, target.x, target.y, now)
    )
      Object.assign(p, { x: target.x, y: target.y });
    else Object.assign(run, { path: [], coffee: null });
    if (!leader && run.path.length === 0 && !run.coffee) run.restUntil = now + between(BOT_PAUSE_MS);
    v.dirty.add(p.id);
  }
  return drank;
}

/** A car stands on (x, y), and `p` isn't on their way out from under it. */
const isInCarsWay = (
  v: Pick<Vars, "fleet">,
  p: Pick<WorldPlayer, "x" | "y">,
  x: number,
  y: number,
  now: number,
): boolean => carOn(v.fleet, x, y, now) !== undefined && !carOn(v.fleet, p.x, p.y, now);

/** Where a bot strolls to: the old town, the square and the lanes, and never a roadway to stand about on. */
function stroll(map: GameMap, x: number, y: number): Facing[] {
  const botsMay = (tx: number, ty: number) =>
    !isRoadway(tx, ty) && (inOldTown(tx, ty) || map.at(tx, ty) === ":" || map.at(tx, ty) === ",");
  // One who has followed somebody out of bounds comes home.
  if (!botsMay(x, y)) return route(map, [x, y], TOWN_SPAWN) ?? [];
  const path = wander(map, x, y) ?? [];
  const [ex, ey] = path.reduce(([ax, ay], d) => [ax + DIRS[d][0], ay + DIRS[d][1]], [x, y]);
  return botsMay(ex, ey) ? path : [];
}

/** The town's characters who go to a watch party: the ones that wander (not the barkeep, the cop or shopkeepers). */
const GOERS = BOTS.filter((b) => !b.still && !b.home && b.id !== COP.id);

/**
 * A keynote on the Tavern's screen: a bot going to it walks to the Inn's door and in, then stands in the
 * crowd facing the screen until it's over, when it comes back out the door. True when that's all it does
 * this step; false leaves it to the walk (`walkBots`), with its path to the door set.
 */
function partyStep(v: Vars, p: WorldPlayer, run: BotRun, live: boolean): boolean {
  const door = outsideDoor("inn");
  if (p.room === "inn") {
    if (live) return true;
    Object.assign(p, door, { state: "idle" });
    syncPlayerRoom(v, p);
    run.path = [];
    v.dirty.add(p.id);
    return true;
  }
  if (!live || p.room !== "town") return false;
  Object.assign(run, { following: null, coffee: null });
  if (p.state === "sit") {
    p.state = "idle";
    v.dirty.add(p.id);
  }
  const walk =
    run.path.length || (p.x === door.x && p.y === door.y)
      ? run.path
      : route(mapOf("town"), [p.x, p.y], [door.x, door.y]);
  if (walk?.length) {
    run.path = walk;
    return false;
  }
  // At the door (or with no way to it): in, to the first free spot in the crowd.
  const taken = new Set<string>();
  for (const o of roomPlayers(v, "inn")) taken.add(`${o.x},${o.y}`);
  const [x, y] = CROWD.find(([cx, cy]) => !taken.has(`${cx},${cy}`)) ?? CROWD[0]!;
  Object.assign(p, { room: "inn", x, y, facing: "left", state: "idle" });
  syncPlayerRoom(v, p);
  run.path = [];
  v.dirty.add(p.id);
  return true;
}

/** The crowd at a watch party hops for joy now and then, if anyone is in the Tavern to see it. */
function cheerBots(c: Sender & { vars: Vars }, now: number): void {
  if (!liveKeynote(c.vars.keynotes, now) || !someoneIn(c, "inn")) return;
  for (const b of GOERS) {
    if (c.vars.state.players[b.id]?.room === "inn" && Math.random() * HOP_ONE_IN < 1)
      sendToRoom(c, "inn", "jump", b.id);
  }
}

/** Asks `town` for the keynote schedule (a failed call keeps what we had: `town` pushes changes anyway). */
async function refreshKeynotes(c: Broadcaster): Promise<void> {
  try {
    const pushed = c.vars.keynotesPushed;
    const list = await main(c.client()).town.keynotes();
    // A push came while we asked: it's newer than this answer.
    if (c.vars.keynotesPushed === pushed) keepKeynotes(c, list);
  } catch (err) {
    console.warn(`[keynotes] ${String(err)}`);
  }
}

/** A knock on a Halloween door at most this often per player. */
const KNOCK_MS = 400;

/** On Fastelavn the barrel is asked of `town` this often (whacks through this world keep it fresher). */
const BARREL_EVERY_MS = 60_000;

/** What a whacker found: "🪅 In the barrel: 🪙 12 and Cat ears." */
const lootLine = (l: { coins: number; items: string[] }): string =>
  `🪅 In the barrel: 🪙 ${l.coins}${l.items.map((i) => ` and ${itemById(i)?.name ?? i}`).join("")}.`;

/** The barrel off the day is nothing; on it, `town`'s (a failed call keeps what we had). */
async function refreshBarrel(c: Broadcaster, now: number): Promise<void> {
  if (!barrelUp(now)) return keepBarrel(c, null);
  try {
    keepBarrel(c, await main(c.client()).town.barrel());
  } catch (err) {
    console.warn(`[barrel] ${String(err)}`);
  }
}

/** Keeps the barrel and tells everyone when it changed. */
function keepBarrel(c: Broadcaster, b: Barrel | null): void {
  const was = c.vars.barrel;
  if (was === b || (was && b && was.hits === b.hits && was.king?.id === b.king?.id && was.year === b.year))
    return;
  c.vars.barrel = b;
  c.broadcast("barrel", b);
}

/** Keeps the schedule, and tells everyone when it changed: the screen goes up or down on its own clock. */
function keepKeynotes(c: Broadcaster, list: Keynote[]): void {
  if (sameKeynotes(list, c.vars.keynotes)) return;
  c.vars.keynotes = list;
  c.broadcast("keynotes", list);
}

/** While a keynote is on, whoever is awake in the Tavern gets its badge (once: `town` keeps the row). */
function watchBeat(c: Ctx, now: number): void {
  const live = liveKeynote(c.vars.keynotes, now);
  if (!live) {
    c.vars.watched.clear();
    return;
  }
  for (const id of c.vars.online.keys()) {
    const p = c.vars.state.players[id];
    const key = `${live.id}:${id}`;
    if (p?.room !== "inn" || p.dozing || c.vars.watched.has(key)) continue;
    c.vars.watched.add(key);
    main(c.client())
      .town.keynoteWatched(id, live.id)
      .then((fresh) => {
        if (fresh) sendToUser(c, id, "notice", { text: keynoteBadge(live.title) } satisfies Notice);
      })
      .catch((err) => {
        c.vars.watched.delete(key);
        console.warn(`[keynotes] ${id}: ${String(err)}`);
      });
  }
}

/** The barkeep says of a fresh award, if anyone is in the Tavern to hear it and he hasn't just spoken. */
function barkeepRemark(c: Sender & { vars: Vars }, text: string): void {
  const now = Date.now();
  if (!someoneIn(c, "inn") || !mayRemark(c.vars.remarkAt, now)) return;
  c.vars.remarkAt = now;
  sendToRoom(c, "inn", "bubble", { userId: BARKEEP.id, text });
}

/** Bots due a line say one over their heads (never in the chat), if anyone online is in the room to hear it. */
function talkBots(c: Sender & { vars: Vars }, now: number): void {
  const v = c.vars;
  const players = v.state.players;
  for (const b of BOTS) {
    const p = players[b.id];
    const run = runOf(v, b.id, b.every, now);
    if (!p || now < run.sayAt) continue;
    // In the Tavern, the watch party: the next keynote, or the one on (the crowd cheers more often).
    const keynote = p.room === "inn" ? keynoteTalk(v.keynotes, now) : undefined;
    run.sayAt = now + between(keynote?.live && GOERS.includes(b) ? CHEER_EVERY_MS : b.every);
    const leader = run.following === null ? null : players[run.following];
    const crowd = onlineIn(v, p.room).length;
    const text = lineFor(b, now, { leader, cups: run.cups, crowd, weather: v.weather.kind, keynote });
    run.cups = 0;
    if (crowd === 0) continue;
    run.restUntil = Math.max(run.restUntil, now + BOT_TALK_PAUSE_MS);
    sendToRoom(c, p.room, "bubble", { userId: b.id, text });
  }
}

/** How fast he runs after a speeder, how long before he gives up, and how long he stands writing. */
const COP_STEP_MS = 180;
const COP_WRITE_MS = 8_000;

/** What the cop knows, in memory: a restart forgets it, and `town` still stops a second ticket in a day. */
interface CopVars {
  /** Each player's last hour of tokens, from their last sync. */
  burns: Map<number, Burn>;
  /** The world day each player was last pulled over. */
  ticketed: Map<number, string>;
  chase: { id: number; tokens: number; until: number; stepAt: number } | null;
  /** Writing up the last one (or catching his breath) until then. */
  freeAt: number;
}

/**
 * Every tick: when he's free and someone in town is speeding (`speeder`), he takes over from his usual
 * stroll (`walkBots` leaves him be while `restUntil` is ahead) and runs to them; next to them, he writes
 * the ticket. Nothing is taken.
 */
function copBeat(c: Ctx, now: number): void {
  const cop = c.vars.state.players[COP.id];
  const run = c.vars.bots.get(COP.id);
  const v = c.vars.cop;
  if (cop?.room !== "town" || !run) return;
  const today = dayKey(now);
  const inTown = (id: number) => c.vars.online.has(id) && c.vars.state.players[id]?.room === "town";
  if (!v.chase) {
    if (run.following !== null || run.coffee || now < v.freeAt) return;
    for (const [id, b] of v.burns) {
      if (now - b.at > BURN_FRESH_MS) v.burns.delete(id);
    }
    const hit = speeder(
      v.burns.values(),
      now,
      (id) =>
        !inTown(id) ||
        v.ticketed.get(id) === today ||
        [...c.vars.bots.values()].some((r) => r.following === id),
    );
    if (!hit) return;
    v.chase = { id: hit.id, tokens: hit.tokens, until: now + COP_CHASE_MS, stepAt: now };
    Object.assign(run, {
      path: [],
      restUntil: now + COP_CHASE_MS + COP_WRITE_MS,
      sayAt: now + COP_CHASE_MS * 2,
    });
    sendToRoom(c, "town", "bubble", {
      userId: cop.id,
      text: pullOverLine(c.vars.state.players[hit.id]!.name),
    });
    return;
  }
  const hunt = v.chase;
  const target = c.vars.state.players[hunt.id];
  const done = () => {
    v.chase = null;
    v.freeAt = now + COP_WRITE_MS;
    Object.assign(run, { restUntil: now + COP_WRITE_MS, sayAt: now + between(COP.every) });
  };
  // Got away: out of town, offline, or just too quick.
  if (!target || !inTown(target.id) || now > hunt.until) {
    done();
    return;
  }
  if (now < hunt.stepAt) return;
  hunt.stepAt = now + COP_STEP_MS;
  const map = mapOf("town");
  const dir = chase(map, cop.x, cop.y, target.x, target.y);
  if (dir) {
    const to = stepTarget(map, cop.x, cop.y, dir);
    cop.facing = dir;
    if (
      to.kind === "move" &&
      !onProp(c.vars.state, c.vars, to.x, to.y, now) &&
      !isInCarsWay(c.vars, cop, to.x, to.y, now)
    )
      Object.assign(cop, { x: to.x, y: to.y });
    c.vars.dirty.add(cop.id);
    return;
  }
  // No way there.
  if (Math.abs(target.x - cop.x) + Math.abs(target.y - cop.y) > 1) {
    done();
    return;
  }
  // Caught up: face them and write it.
  if (target.x < cop.x) cop.facing = "left";
  else if (target.x > cop.x) cop.facing = "right";
  else cop.facing = target.y < cop.y ? "up" : "down";
  c.vars.dirty.add(cop.id);
  done();
  v.ticketed.set(target.id, today);
  const ticket = writeTicket(today, hunt.tokens);
  sendToRoom(c, "town", "bubble", { userId: cop.id, text: ticketLine(ticket) });
  main(c.client())
    .town.ticket(target.id, ticket)
    .then((count) => {
      if (count === null) return;
      sendToRoom(c, "town", "bubble", { userId: target.id, text: "🎫" });
      const text = `🎫 Ticket #${count} from Officer 429: ${chargeOf(ticket)}. Nothing taken: it's on your card.`;
      sendToUser(c, target.id, "notice", { text } satisfies Notice);
    })
    .catch((err) => console.warn("[world] ticket", err));
}

/** Someone stepped into another player's office: `town` counts them once a day for the open offices list. */
function countVisit(c: Ctx, p: WorldPlayer): void {
  const owner = ownerOfOffice(p.room);
  if (owner === null || owner === p.id) return;
  const now = Date.now();
  const day = dayKey(now);
  const seen = c.vars.visited;
  if (seen.day !== day) Object.assign(seen, { day, keys: new Set<string>() });
  const key = `${owner}:${p.id}`;
  if (seen.keys.has(key)) return;
  seen.keys.add(key);
  void main(c.client())
    .town.officeVisit(owner, p.id)
    .catch((err) => console.warn(`[office] visit ${p.id} to ${owner}: ${String(err)}`));
}

/** The caller, unless they're at a game table, in the shooter or in a car: there only that moves them. */
function free(c: { conn: { id: string }; vars: Pick<Vars, "state" | "callers"> }): WorldPlayer | null {
  const p = c.vars.state.players[requireUser(callerOf(c))];
  return p && p.state !== "playing" && p.state !== "fps" && p.state !== "drive" ? p : null;
}

/** How many are in the shooter. */
function inFps(s: WorldState, online: Map<number, number>): number {
  let n = 0;
  for (const id of online.keys()) if (s.players[id]?.state === "fps") n++;
  return n;
}

/** The number at the side of everyone's screen, when it has changed. */
function sendFpsCount(c: Broadcaster): void {
  const n = inFps(c.vars.state, c.vars.online);
  if (n === c.vars.fpsCount) return;
  c.vars.fpsCount = n;
  c.broadcast("fps", n);
}

const tierOf = (co: CompanyInfo): number => houseTier(co.topTokens30d ?? co.tokens30d, co.members);

/** Whether `b` is `a` with other token counts, and not enough of them for another house. */
function onlyTokensMoved(a: CompanyInfo, b: CompanyInfo): boolean {
  const { todayTokens, tokens30d, topTokens30d } = b;
  return (
    tierOf(a) === tierOf(b) &&
    JSON.stringify({ ...a, todayTokens, tokens30d, topTokens30d }) === JSON.stringify(b)
  );
}

/** Every company's house as the shooter knows it: where, and how grand. */
const housesNow = (s: WorldState): HouseAt[] =>
  Object.values(s.companies)
    .map((co) => ({ plot: co.plot, tier: tierOf(co) }))
    .sort((a, b) => a.plot - b.plot);

// MARK: Cars

/** The town as a car is driven into it, as it stands now. */
function townGround(v: Pick<Vars, "ground" | "state">): DriveGround {
  if (!v.ground) {
    const map = mapOf("town");
    v.ground = groundOf(map, townSolids(map, housesNow(v.state)));
  }
  return v.ground;
}

/** A company's house as its cars are parked by it. */
function parkingAt(v: Pick<Vars, "ground" | "state">, companyId: number): Parking {
  const map = mapOf("town");
  const plot = v.state.companies[companyId]?.plot;
  return {
    ground: townGround(v),
    door: plot === undefined ? undefined : stepOf(...doorOf(plot)).out,
    allow: (x, y) => ![ROAD, CROSSING].includes(map.at(Math.floor(x), Math.floor(y))),
  };
}

/** The company's cars are now these; whoever was in one that went is put out. */
function parkCompany(v: Vars, companyId: number, cars: readonly CompanyCar[]): void {
  const had = [...v.fleet.cars.values()].filter((car) => car.owner === companyId && car.kind === "company");
  const left = setCompanyCars(v.fleet, companyId, cars, parkingAt(v, companyId), Date.now());
  for (const car of had)
    putOut(
      v,
      left.filter((id) => car.seats.includes(id)),
      car,
    );
}

const headingOf = (a: number): Facing =>
  Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))
    ? Math.cos(a) > 0
      ? "right"
      : "left"
    : Math.sin(a) > 0
      ? "down"
      : "up";

/** Whoever is in the car is where it is: their tile is its own, for chat and counts. */
function carry(v: Pick<Vars, "state" | "dirty">, car: TownCar): void {
  const [x, y] = [Math.floor(car.x), Math.floor(car.y)];
  const facing = headingOf(car.a);
  for (const id of riders(car)) {
    const p = v.state.players[id];
    if (!p || (p.x === x && p.y === y && p.facing === facing && p.state === "drive")) continue;
    Object.assign(p, { x, y, facing, state: "drive" });
    v.dirty.add(id);
  }
}

/** Into the seat `board` gave them: no more dancing, fishing or sitting. */
function getIn(c: Sender & { vars: Vars }, p: WorldPlayer, car: TownCar): void {
  const news = [stopDance(p), stopFishing(p)].some(Boolean);
  c.vars.fishing.delete(p.id);
  p.state = "drive";
  carry(c.vars, car);
  c.vars.dirty.add(p.id);
  if (news) sendInfo(c, p, info(p, true));
}

/** Everybody out of one of the town's cars that has stood too long with them in it, and told why. */
function emptyCar(c: Sender & { vars: Vars }, car: TownCar): void {
  for (const id of riders(car)) {
    const p = c.vars.state.players[id];
    if (p) getOut(c.vars, p);
    sendToUser(c, id, "notice", {
      text: onTwoWheels(carModel(car.model)!)
        ? "🚲 You sat on it so long that somebody else would like a go."
        : "🚗 You sat in it so long that Bybil wants it back. It is their last one.",
    } satisfies Notice);
  }
}

/** Out of the car they are in, if any, onto their feet beside it. */
function getOut(v: Vars, p: WorldPlayer): void {
  const car = alight(v.fleet, p.id, Date.now());
  if (car) putOut(v, [p.id], car);
}

/** `ids`, out of `car`, stood beside it: by the left door, the right, behind, in front, else the nearest open tile. */
function putOut(v: Vars, ids: readonly number[], car: TownCar): void {
  const map = mapOf("town");
  const now = Date.now();
  const { length, width } = carModel(car.model)!;
  const [side, end] = [width / 2 + 0.6, length / 2 + 0.6];
  const around = [
    [-Math.PI / 2, side],
    [Math.PI / 2, side],
    [Math.PI, end],
    [0, end],
  ] as const;
  for (const id of ids) {
    const p = v.state.players[id];
    if (!p) continue;
    let to: { x: number; y: number } | null = null;
    for (const [turn, far] of around) {
      const x = Math.floor(car.x + Math.cos(car.a + turn) * far);
      const y = Math.floor(car.y + Math.sin(car.a + turn) * far);
      const kind = map.kind(x, y);
      if (!kind.walk || kind.portal || onProp(v.state, v, x, y) || carOn(v.fleet, x, y, now)) continue;
      to = { x, y };
      break;
    }
    Object.assign(p, to ?? nearestOpen(v, [Math.floor(car.x), Math.floor(car.y)]) ?? townSpawn());
    p.state = "idle";
    v.dirty.add(id);
  }
}

// MARK: Races

/** Whoever asks something of the races, as often as is let. */
function atRaces(c: Sender & { vars: Vars; conn: { id: string } }): WorldPlayer {
  const p = c.vars.state.players[requireUser(callerOf(c))];
  const now = Date.now();
  if (!p || !c.vars.raceActs.take(String(p.id), now))
    throw new UserError("Slow down a little.", { code: "rate_limited" });
  touch(c, p, now);
  return p;
}

/** The way a race goes, on a course that is worked out: drawn by whoever calls it, or round the town. */
function routeFor(
  v: Pick<Vars, "limits" | "drawing" | "ground" | "state" | "races">,
  call: Call,
  raw: unknown,
  by: string,
): Route | null {
  if (call.course === LIMITS.id) return limitsNow(v);
  if (call.course !== DRAWN.id) return null;
  const drawing = checkDrawing((raw as { drawing?: unknown }).drawing);
  if ("refused" in drawing) throw new UserError(drawing.refused, { code: "bad_race" });
  const of = townGround(v);
  if (v.drawing?.of !== of) v.drawing = { of, ways: drawWays(of) };
  const route = drawnRoute(v.drawing.ways, drawing, `${by}'s course`);
  if ("refused" in route) throw new UserError(route.refused, { code: "bad_race" });
  // Raced again by somebody else, it is still called after whoever drew it.
  const lay = layOf(courseOf(DRAWN.id, route)!);
  const before = v.races.list.find((r) => r.course === DRAWN.id && layOf(courseIn(r)) === lay);
  return before?.route ?? route;
}

/** Town Limits as the town stands now. */
function limitsNow(v: Pick<Vars, "limits" | "ground" | "state">): Route | null {
  const of = townGround(v);
  if (v.limits?.of !== of) {
    const lots = Object.values(v.state.companies).map((co) => lotOf(co.plot));
    v.limits = { of, route: townLimits(of, lots) };
  }
  return v.limits.route;
}

const raceById = (v: Pick<Vars, "races">, id: unknown): LiveRace | undefined =>
  v.races.list.find((r) => r.id === id);

/** The race `userId` drives `car` in, from the grid on. */
function raceIn(v: Pick<Vars, "races">, userId: number, car: TownCar): LiveRace | undefined {
  const race = raceWith(v.races, userId);
  return race && race.goAt !== null && race.cars.get(userId) === car.id ? race : undefined;
}

/** How fast a car goes in a race: not at all until the lights go out. */
function paceIn(race: Race, car: TownCar, now: number): Pace {
  const { top, width } = tuned(carModel(car.model)!, race.tune, courseIn(race));
  return { top: now < race.goAt! ? 0 : top, slack: RACE_SLACK, width };
}

/** The practice `userId` drives `car` in. */
function practiceIn(v: Pick<Vars, "practices">, userId: number, car: TownCar): LivePractice | undefined {
  const practice = practiceWith(v.practices, userId);
  return practice?.goes.get(userId)?.car === car.id ? practice : undefined;
}

/** Tuned as in a race, and with a car's ordinary slack: nothing hangs on it. */
function practicePace(practice: LivePractice, car: TownCar): Pace {
  const { top, width } = tuned(carModel(car.model)!, practice.tune, courseIn(practice));
  return { top, slack: SLACK, width };
}

/** `p` to the start of `find`'s practice, in what they would race in. */
function toStart(c: Ctx, p: WorldPlayer, find: () => LivePractice | undefined): SetOut {
  const v = c.vars;
  if (isOnGrid(v.races, p.id)) throw new UserError("You're in a race.", { code: "racing" });
  if (!canLineUp(v, p.id)) throw new UserError("Be out in town first.", { code: "not_in_town" });
  const practice = find();
  if (!practice) throw new UserError("They have stopped. Pick the course to go alone.", { code: "gone" });
  const now = Date.now();
  const others = [...practice.goes].flatMap(([id, go]) =>
    id === p.id ? [] : (v.fleet.cars.get(go.car) ?? []),
  );
  const at = startOf(courseIn(practice), others);
  const car = carToRace(c, p, at, practice.runners.length, now);
  putAt(v, car, at);
  const { run } = setOut(v.practices, practice, p, car, at);
  return { x: at.x, y: at.y, a: at.a, practice: practice.id, run };
}

/** A car somewhere else at once, standing; it is no further than that until its driver says so. */
function putAt(v: Vars, car: TownCar, at: { x: number; y: number; a: number }): void {
  moveCar(v.fleet, car, { x: at.x, y: at.y, a: at.a });
  car.budget = 0;
  car.reportedAt = Date.now();
  carry(v, car);
}

/** `p` into `race`, once their stake is in the pot. */
async function putStake(c: Ctx, race: LiveRace, p: WorldPlayer): Promise<void> {
  race.entering.add(p.id);
  try {
    if (race.stake > 0)
      await main(c.client()).town.hold(raceRef(race.id), "stake", [{ userId: p.id, amount: race.stake }]);
    enterRace(c.vars.races, race, p.id, p.name);
  } finally {
    race.entering.delete(p.id);
  }
}

/** How often coins are tried to be given back; what is still in a race when it is settled goes back then. */
const GIVE_BACK_TRIES = 5;

/**
 * `ids` get their stakes, or their bets, back. Until they have them they can neither enter nor bet again: the refund
 * would take that too.
 */
async function giveBack(
  c: Ctx,
  race: LiveRace,
  what: "stake" | "bet",
  ids: readonly number[],
): Promise<void> {
  if (ids.length === 0) return;
  const [ref, busy] =
    what === "stake" ? [raceRef(race.id), race.entering] : [raceBetsRef(race.id), race.betting];
  for (const id of ids) busy.add(id);
  for (let tries = 1; tries <= GIVE_BACK_TRIES; tries++) {
    try {
      await main(c.client()).town.refund(ref, [...ids]);
      break;
    } catch (err) {
      console.warn(`[races] refund: ${String(err)}`);
      await Bun.sleep(TABLE_RETRY_MS);
    }
  }
  for (const id of ids) busy.delete(id);
}

/** `id` out of a race not yet on the grid: their stake and the bets on them go back. */
async function pullOut(c: Ctx, race: LiveRace, id: number): Promise<void> {
  const name = race.racers.find((r) => r.id === id)?.name ?? "They";
  const backers = withdraw(c.vars.races, race, id);
  await Promise.all([
    race.stake > 0 && giveBack(c, race, "stake", [id]),
    giveBack(c, race, "bet", backers).then(() => {
      for (const backer of backers)
        sendToUser(c, backer, "notice", {
          text: `🏁 ${name} pulled out: your bet is back.`,
        } satisfies Notice);
    }),
  ]);
}

/** Each tick: every race on to where it should be by now, and everybody told when one has changed. */
function raceBeat(c: Broadcaster, now: number): void {
  const { races, fleet } = c.vars;
  if (races.list.length === 0 && !races.isStale) return;
  const isAtWheel = (id: number, car: number) => fleet.cars.get(car)?.seats[0] === id;
  for (const race of [...races.list]) {
    const next = beatRace(races, race, now, isAtWheel);
    if (next === "grid") lineUp(c, race, now);
    else if (next === "gone") {
      races.list.splice(races.list.indexOf(race), 1);
      races.isStale = true;
    }
    const isSettled = race.entering.size + race.betting.size === 0;
    if (race.result && !race.isPaid && !race.isPaying && now >= race.payAt && isSettled)
      void payRace(c, race);
  }
  const news = takeRaces(races);
  if (news) c.broadcast("races", news);
}

/** Each tick: who has got out has stopped practising, and everybody told when anything has changed. */
function practiceBeat(c: Broadcaster): void {
  const { practices, fleet } = c.vars;
  beatPractices(practices, (id, car) => fleet.cars.get(car)?.seats[0] === id);
  const news = takePractices(practices);
  if (news) c.broadcast("practices", news);
}

/** Whether `id` can be put in a car: online, out in town, and with nothing else on their hands. */
function canLineUp(v: Vars, id: number): boolean {
  const p = v.state.players[id];
  return !!p && v.online.has(id) && p.room === "town" && ["idle", "sit", "drive"].includes(p.state);
}

/** Everybody to the grid, in the car they drive, their own that is out, or a loaner. Who isn't in town is left out. */
function lineUp(c: Ctx, race: LiveRace, now: number): void {
  const v = c.vars;
  const course = courseIn(race);
  for (const { id } of race.racers.filter((r) => !canLineUp(v, r.id))) {
    void pullOut(c, race, id);
    sendToUser(c, id, "notice", {
      text: `🏁 ${course.name} went off without you: one has to be out in town.${race.stake > 0 ? " Your stake is back." : ""}`,
    } satisfies Notice);
  }
  if (race.racers.length < fewest(race)) {
    endRace(v.races, race, now, "Too few of them were in town.");
    return;
  }
  toGrid(v.races, race, now);
  for (const r of race.racers) {
    const p = v.state.players[r.id]!;
    const at = slotOf(course, r.slot);
    touch(c, p, now);
    // It was for this that they practised.
    stopPractice(v.practices, r.id);
    const car = carToRace(c, p, at, r.slot, now);
    putAt(v, car, at);
    r.car = car.model;
    race.cars.set(r.id, car.id);
  }
}

/** What `p` races in, them at its wheel: what they drive, a bycykel too, else their own that is out, else a loaner. */
function carToRace(
  c: Ctx,
  p: WorldPlayer,
  at: { x: number; y: number; a: number },
  slot: number,
  now: number,
) {
  const { fleet } = c.vars;
  const seat = carOf(fleet, p.id);
  if (seat?.seat === 0) return seat.car;
  if (seat) getOut(c.vars, p);
  // Only its owner drives it, so its wheel is free.
  let car = ownCar(fleet, p.id);
  if (car) board(fleet, car, p, p.name, now);
  else ({ car } = takeOut(fleet, p.id, LOANER, slot % PAINTS.length, at, now));
  getIn(c, p, car);
  return car;
}

/** Hands out a race's coins, or gives them all back when it was called off; tried again until `town` has done it. */
async function payRace(c: Ctx, race: LiveRace): Promise<void> {
  race.isPaying = true;
  const { town } = main(c.client());
  const { places, pot, bets: winnings, isBetsBack, calledOff } = race.result!;
  try {
    if (calledOff !== null)
      await Promise.all([town.refund(raceRef(race.id)), town.refund(raceBetsRef(race.id))]);
    else {
      const { id, tune, stake, bets } = race;
      const lay = layOf(courseIn(race));
      const racers = race.racers.map((r) => ({
        id: r.id,
        place: places.findIndex((group) => group.includes(r.id)) + 1,
        car: r.car!,
        ms: r.ms,
      }));
      race.record = await town.settleRace({
        id,
        lay,
        tune,
        stake,
        racers,
        pot,
        bets,
        winnings,
        isBetsBack,
      });
    }
    race.isPaid = true;
    c.vars.races.isStale = true;
  } catch (err) {
    console.warn(`[races] ${race.id}: ${String(err)}`);
    race.payAt = Date.now() + TABLE_RETRY_MS;
  } finally {
    race.isPaying = false;
  }
}

/** The open tile nearest `at` in town, for someone put down from the shooter in a flower bed or on a wall, or a car. */
function nearestOpen(v: Vars, [x, y]: [number, number]): { x: number; y: number } | null {
  const map = mapOf("town");
  const now = Date.now();
  for (let r = 0; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const kind = map.kind(x + dx, y + dy);
        if (
          kind.walk &&
          !kind.portal &&
          !onProp(v.state, v, x + dx, y + dy) &&
          !carOn(v.fleet, x + dx, y + dy, now)
        )
          return { x: x + dx, y: y + dy };
      }
  return null;
}

/**
 * Tells `town` `userId` did something a quest counts. Best effort, like `notify`.
 * Coffee drunk in the Tavern counts too (`drink`).
 */
function questEvent(
  c: { client(): Parameters<typeof main>[0] },
  userId: number,
  kind: string,
  key: string,
): void {
  void main(c.client())
    .town.questEvent(userId, kind, key)
    .catch((err) => console.warn(`[quests] ${userId}: ${String(err)}`));
}

/** Into the net cafe from wherever `p` is, for its tables. */
function toNetCafe(c: Parameters<typeof countVisit>[0], p: WorldPlayer): void {
  if (p.room === "basement") return;
  enter(c, p, roomEntry("basement"));
  countVisit(c, p);
}

/** Straight to `to` (a room's entry, say), on their feet: a dance ends, and the rod is put away. */
function enter(c: Sender & { vars: Vars }, p: WorldPlayer, to: Place): StepResult {
  const stopped = [stopDance(p), stopFishing(p)].some(Boolean);
  c.vars.fishing.delete(p.id);
  Object.assign(p, to, { state: "idle" });
  syncPlayerRoom(c.vars, p);
  c.vars.dirty.add(p.id);
  if (stopped) sendInfo(c, p, info(p, true));
  return correction(p);
}

const correction = (p: WorldPlayer): StepResult => ({
  x: p.x,
  y: p.y,
  facing: p.facing,
  state: p.state,
  room: p.room,
});

function occupancy(s: WorldState, online: Map<number, number>): Partial<Record<RoomId, number>> {
  const heads: Partial<Record<RoomId, number>> = {};
  const players = s.players;
  for (const id of online.keys()) {
    const room = players[id]?.room;
    if (room !== undefined) heads[room] = (heads[room] ?? 0) + 1;
  }
  return heads;
}

/**
 * Offline and asleep in the dorm (`DORM`: upstairs at the Tavern), where everyone without a company sleeps: sent as a head count, not
 * one by one, since there can be thousands. Company houses hold 50 at most, so they show everyone.
 */
const counted = (p: WorldPlayer, online: Map<number, number>) =>
  p.room === DORM && p.state === "away" && !online.has(p.id);

function asleepAtInn(v: IndexVars & { online: Map<number, number> }): number {
  return roomPlayers(v, DORM).filter((p) => counted(p, v.online)).length;
}

/** `SKY_SEASON`, read once: the town's season pinned for every client. */
const SEASON_PIN = pinnedSeason();
/** `THEME_PIN`, read once: the festive theme pinned for every client. */
const THEME_PIN = pinnedTheme();

function housesData(v: Vars): { inside: Houses; lights: number[] } {
  v.cachedHouses ??= { inside: houses(v), lights: officeLights(v.state) };
  return v.cachedHouses;
}

async function snapshot(v: Vars, self: WorldPlayer, chat: Promise<ChatLine[]>): Promise<Snapshot> {
  const s = v.state;
  const { online, weather } = v;
  // Now: by the time the chat is read, they may be somewhere else.
  const room = self.room;
  const owner = ownerOfOffice(room);
  const companyId = companyOfRoom(room);
  const players: PlayerView[] = roomPlayers(v, room)
    .filter((p) => !counted(p, online))
    .map((p) => view(p, online.has(p.id)));
  const townHouses = room === "town" ? housesData(v) : null;
  return {
    room,
    selfId: self.id,
    players,
    asleep: room === DORM ? asleepAtInn(v) : 0,
    companies: Object.values(s.companies),
    occupancy: occupancy(s, online),
    chat: await chat,
    houses: townHouses ? townHouses.inside : {},
    officeLights: townHouses ? townHouses.lights : [],
    games: Object.values(s.games),
    owner:
      owner === null
        ? null
        : {
            id: owner,
            name: s.players[owner]?.name ?? "Someone",
            desk: s.players[owner]?.desk ?? 0,
            tier: officeTier(s.players[owner]?.level ?? 0, officeOf(s, owner).size),
            ...decorOf(s, owner),
          },
    doors: companyId === null ? [] : doorsOf(s, companyId),
    drops: dropsIn(room),
    cars: room === "town" ? allCars(v.fleet) : "",
    races: allRaces(v.races),
    practices: allPractices(v.practices),
    things: room === "town" ? { ...v.things } : {},
    fps: inFps(s, online),
    royale: v.royale,
    breakout: v.breakout,
    agents: { running: v.agents.running(self.id, Date.now()), done: [] },
    weather,
    ...(SEASON_PIN === null ? {} : { seasonDay: SEASON_PIN }),
    ...(THEME_PIN === null ? {} : { festivePin: THEME_PIN }),
    raiders: room === "dungeon" ? raiders(s, Date.now()) : null,
    now: Date.now(),
  };
}

/**
 * Reads OpenRouter's model list, and tells everyone when the launches change (a stand going up or down)
 * or the graveyard does (someone buried, or dug up again).
 */
async function refreshLaunches(c: Broadcaster & { db: TxSql }, now: number): Promise<void> {
  const { launches, pool } = await checkModels(c.vars.launches, now);
  if (!sameLaunches(launches, c.vars.launches)) {
    // The town keeps which launches there were; a read it misses is sent again with the next change.
    void main(c.client())
      .town.launched(launches)
      .catch((err: unknown) => console.warn(`[launches] town: ${String(err)}`));
    c.vars.launches = launches;
    c.broadcast("launches", launches);
  }
  if (!pool) return;
  const changed = tend(c.vars.plots, pool, now);
  if (changed.length === 0) return;
  await savePlots(c.db, changed);
  c.vars.plots = withChanges(c.vars.plots, changed);
  const graves = stonesOf(c.vars.plots);
  if (sameStones(graves, c.vars.graves)) return;
  for (const g of graves) {
    if (!c.vars.graves.some((was) => was.id === g.id)) console.log(`[graveyard] ${g.id} is buried`);
  }
  c.vars.graves = graves;
  c.broadcast("graveyard", graves);
}

/** Reads the ranking, and tells everyone when the plinth's leader changes; a failed read keeps it and tries again sooner. */
async function refreshStatue(c: Broadcaster, now: number) {
  const leader = await readLeader();
  const next = afterRead(
    c.vars.state.statue,
    leader,
    now,
    now + (leader ? STATUE_EVERY_MS : STATUE_RETRY_MS),
  );
  setStatue(c, next);
}

/**
 * Keeps `next`, and when what the plinth shows changed, tells everyone; a new model on it has a bot
 * on the square say so (the unveiling itself is the clients', from `since`).
 */
function setStatue(c: Broadcaster, next: StatueState): void {
  const was = shownStatue(c.vars.state.statue);
  c.vars.state.statue = next;
  const shown = shownStatue(next);
  if (sameLeader(was.leader, shown.leader) && was.pinned === shown.pinned) return;
  c.broadcast("statue", shown);
  if (!shown.leader || sameLeader(was.leader, shown.leader)) return;
  const crier = BOTS.find((b) => !b.still && b.id !== COP.id && c.vars.state.players[b.id]?.room === "town");
  if (crier) sendToRoom(c, "town", "bubble", { userId: crier.id, text: unveilLine(shown.leader) });
}

/** What of the stars is sent. */
const starsOf = ({ count, show }: StarsState): Stars => ({ count, show });

/**
 * Reads the repo's GitHub stars and tells everyone when the count changes; passing a milestone sets off
 * the fireworks (the `show` in what's sent) and the town says so. A failed read keeps the last count.
 */
async function refreshStars(c: Broadcaster & { db: Sql }, now: number): Promise<void> {
  const count = await fetchStars();
  const prev = c.vars.state.stars;
  const next = readStars(prev, count, now);
  if (next === prev) return;
  c.vars.state.stars = next;
  const show = next.show?.at === prev.show?.at ? null : next.show;
  if (next.count !== prev.count || show) c.broadcast("stars", starsOf(next));
  if (show)
    await announce(c, "town", milestoneLine(show.milestone), 0, "⭐").catch((err) =>
      console.warn(`[stars] announce: ${String(err)}`),
    );
}

/**
 * Reads the status pages (or `PICNIC_OUTAGE`), and tells everyone when the picnic starts, changes or
 * ends. When it ends, whoever sat on a blanket (bots too) stands up.
 */
async function refreshOutage(c: Broadcaster, now: number): Promise<void> {
  const prev = c.vars.outage;
  const pinned = forced(now);
  const next =
    pinned === undefined ? await checkOutage(prev, now) : pinned && { ...pinned, since: prev?.since ?? now };
  if (sameOutage(next, c.vars.outage)) return;
  c.vars.outage = next;
  c.broadcast("outage", next);
  if (next) return;
  for (const p of roomPlayers(c.vars, "town")) {
    if (p.state === "sit" && onBlanket(p.x, p.y)) {
      p.state = "idle";
      c.vars.dirty.add(p.id);
    }
  }
}

/**
 * Everyone with agents running in the last `WORKING_MS`, busiest first. Their burn fades out as their
 * last sync gets old, so someone who stopped slows down before they leave their desk.
 */
function raiders(s: WorldState, now: number): Raiders {
  const ranked = sortBy(
    Object.values(s.players)
      .filter((p) => now - p.lastAgentAt < WORKING_MS)
      .map((p) => ({
        id: p.id,
        name: p.name,
        look: p.look,
        desk: p.desk ?? 0,
        agents: Math.max(1, p.liveAgents),
        burn: Math.round((p.burn ?? 0) * Math.max(0, 1 - (now - p.lastAgentAt) / WORKING_MS)),
      })),
    { by: "burn", order: "desc" },
    "id",
  );
  return { top: ranked.slice(0, RAIDERS_SHOWN), more: Math.max(0, ranked.length - RAIDERS_SHOWN) };
}

/** Sets the weather and tells everyone, if it changed. */
function setWeather(c: Broadcaster, next: Weather): void {
  if (sameWeather(next, c.vars.weather)) return;
  c.vars.weather = next;
  c.broadcast("weather", next);
}

/** Asks for the weather (keeping the pollen it has); a failed fetch keeps the last one. */
async function refreshWeather(c: Broadcaster): Promise<void> {
  const pinned = pinnedWeather();
  const next = pinned ?? (await fetchWeather());
  if (next) setWeather(c, pinned ?? { ...next, pollen: c.vars.weather.pollen });
}

/** Asks for the pollen, its own fetch once an hour; a failed one keeps the last count. A pinned sky has its own. */
async function refreshPollen(c: Broadcaster): Promise<void> {
  if (pinnedWeather()) return;
  const pollen = await fetchPollen();
  if (pollen !== null) setWeather(c, { ...c.vars.weather, pollen });
}

/**
 * Reads the grid, tells everyone if it changed, and hands `town` the green hours it hasn't had yet
 * (they pay: `town/grid.ts`). A failed read keeps the last grid; a failed hand-over is tried again next read.
 */
async function refreshGrid(c: Broadcaster, now: number): Promise<void> {
  const next = await checkGrid(c.vars.grid, now);
  const changed = JSON.stringify(next.grid) !== JSON.stringify(c.vars.grid.grid);
  c.vars.grid = next;
  if (changed) c.broadcast("grid", next.grid);
  const unsent = next.grid.green.filter((h) => !c.vars.greenSent.has(h));
  if (unsent.length === 0) return;
  try {
    await main(c.client()).town.greenHours(unsent);
    for (const h of unsent) c.vars.greenSent.add(h);
    for (const h of c.vars.greenSent) {
      if (!next.grid.green.includes(h)) c.vars.greenSent.delete(h);
    }
  } catch (err) {
    console.warn(`[grid] green hours: ${String(err)}`);
  }
}

type Feed = [everyMs: number, read: (c: Broadcaster & { db: TxSql }, now: number) => Promise<void>];

/** What the tick reads from outside, or asks `town` for, each on its own timer. */
const FEEDS = {
  outage: [OUTAGE_EVERY_MS, refreshOutage],
  launches: [LAUNCHES_EVERY_MS, refreshLaunches],
  keynotes: [KEYNOTES_EVERY_MS, refreshKeynotes],
  barrel: [BARREL_EVERY_MS, refreshBarrel],
  weather: [WEATHER_EVERY_MS, refreshWeather],
  pollen: [POLLEN_EVERY_MS, refreshPollen],
  grid: [GRID_EVERY_MS, refreshGrid],
  stars: [STARS_EVERY_MS, refreshStars],
} satisfies Record<string, Feed>;

/** Starts a read of each feed that is due; one that fails is read again in its turn. */
function readFeeds(c: Broadcaster & { db: TxSql }, now: number): void {
  for (const name of Object.keys(FEEDS) as (keyof typeof FEEDS)[]) {
    if (now < (c.vars.due[name] ?? 0)) continue;
    const [every, read]: Feed = FEEDS[name];
    c.vars.due[name] = now + every;
    void read(c, now).catch((err) => console.warn(`[${name}] refresh: ${String(err)}`));
  }
}

/** What's on a room's floor. `DROPS` is the world's only copy: `town` has them all for a restart (`seed`). */
const dropsIn = (room: RoomId): Drop[] => [...(DROPS.get(room) ?? [])];

/**
 * Onto the floor: in its room's map (`mapOf`: dropped seats seat, the coffee machine pours, the rest
 * blocks), and the room sees it.
 */
function lay(c: Sender, d: Drop): void {
  setDrops(d.room, [...dropsIn(d.room).filter((o) => o.id !== d.id), d]);
  sendToRoom(c, d.room, "drop", d);
}

/** Off the floor: out of the map, anyone sitting on it stands up there, and the room sees it go. */
function lift(c: Sender & { vars: Vars }, d: Drop): void {
  setDrops(
    d.room,
    dropsIn(d.room).filter((o) => o.id !== d.id),
  );
  for (const p of roomPlayers(c.vars, d.room))
    if (p.state === "sit" && dropCovers(d, p.x, p.y)) {
      p.state = "idle";
      c.vars.dirty.add(p.id);
    }
  sendToRoom(c, d.room, "pickup", { id: d.id });
}

/**
 * `d` off the floor and to `userId` in `town`: off the floor before asking, so nobody takes it twice meanwhile. False
 * when it was gone already; null when `town` couldn't write it down, and it lies where it was.
 */
async function pickUp(c: Ctx, d: Drop, userId: number, tag: string): Promise<boolean | null> {
  lift(c, d);
  return main(c.client())
    .town.pickUp(d.id, userId, d.room)
    .catch((err) => {
      console.warn(`[${tag}] ${d.id}: ${String(err)}`);
      lay(c, d);
      return null;
    });
}

/** A tile a piece's left end stands on. */
type TileAt = { x: number; y: number };

/**
 * Takes the drop `d` off `p`'s room: the owner's rule (an office floor is its owner's, a company's furniture its
 * members').
 */
async function takeDrop(
  c: Ctx,
  p: WorldPlayer,
  userId: number,
  d: Drop,
): Promise<null | { notice: string; drop?: Drop }> {
  const owner = ownerOfOffice(p.room);
  if (owner !== null && owner !== userId)
    return { notice: `That's ${c.vars.state.players[owner]?.name ?? "someone"}'s floor.` };
  // A company's furniture: its people move it, into the storeroom.
  if (d.co !== undefined && d.co !== p.companyId)
    return { notice: `That belongs to ${c.vars.state.companies[d.co]?.name ?? "the company"}.` };
  const took = await pickUp(c, d, userId, "take");
  if (took === null) return { notice: "That didn't work. Try again." };
  // False: the sweeper sent it home first, so it was gone already.
  if (!took) return null;
  return {
    notice: d.co === undefined ? `🎒 Took the ${dropName(d)}.` : `📦 The ${dropName(d)} is in the storeroom.`,
    drop: d,
  };
}

/**
 * After `room`'s map is rebuilt: drops it has no place for any more (on what's a wall or a door now, or
 * furniture where `noFurniture` says) come off the floor. Returns their ids, for `town` to give back.
 */
function liftMisplaced(c: Sender & { vars: Vars }, room: RoomId): number[] {
  const base = baseMap(room);
  const reserved = noFurniture(room, base);
  const out = dropsIn(room).filter((d) => {
    const piece = pieceOfDrop(d);
    if (piece?.wall) return !canHang(base, d.x, d.y, piece.w ?? 1, piece.home);
    for (const [tx, ty] of dropTiles(d)) {
      if (!base.walkable(tx, ty) || (piece && reserved.has(`${tx},${ty}`))) return true;
    }
    return false;
  });
  for (const d of out) lift(c, d);
  return out.map((d) => d.id);
}

/** Their wallpaper and floor, when they have any. */
const decorOf = (s: WorldState, userId: number) => {
  const { wall, floor } = officeOf(s, userId);
  return { ...(wall && { wall }), ...(floor && { floor }) };
};

/**
 * Sets an owner's office map from their level and decor (nothing under `OFFICE_LEVEL`). True if the map
 * changed, so its room needs a rebuild: `mapOf` and the client's ground go by the map object.
 */
function buildOffice(s: WorldState, userId: number): boolean {
  const before = OFFICE_MAPS.get(userId);
  const p = s.players[userId];
  if (p && p.level >= OFFICE_LEVEL)
    setOffice(userId, officeTier(p.level, officeOf(s, userId).size), decorOf(s, userId));
  else clearOffice(userId);
  return OFFICE_MAPS.get(userId) !== before;
}

/** An office grew or changed its look: drops it has no place for go back, and everyone inside sees it. */
async function rebuildOffice(c: Sender & { vars: Vars; db: Sql }, userId: number): Promise<number[]> {
  const lifted = liftMisplaced(c, `office:${userId}`);
  await resend(c, `office:${userId}`);
  return lifted;
}

/** Someone's office; plain while `town` has no row for it yet. */
const officeOf = (s: WorldState, userId: number): Office => s.offices[userId] ?? {};

/** Everyone inside each company house, for drawing them through its walls from town. */
function houses(v: IndexVars): Houses {
  const out: Houses = {};
  for (const [room, set] of v.playersByRoom) {
    const companyId = companyOfRoom(room);
    if (companyId !== null)
      out[companyId] = [...set].map(({ id, name, level, look, state }) => ({ id, name, level, look, state }));
  }
  return out;
}

/** Only an aggregate is shown outside: office occupants and their identities stay private. */
function officeLights(s: WorldState): number[] {
  const seen = new Set<number>();
  const players = s.players;
  for (const key in players) {
    const p = players[key]!;
    if (p.state === "working" && p.companyId !== null) seen.add(p.companyId);
  }
  return [...seen].sort((a, b) => a - b);
}

/**
 * A room's last `CHAT_HISTORY` lines, as its snapshot carries them: read from SQLite once, and kept up by
 * `announce` from then on. Read for every snapshot (each door, each join), a few hundred joins at once (a
 * deploy) overflow SQLite's queue, and those players are left without a room.
 */
function chatOf(c: { vars: Pick<Vars, "chatLines">; db: Sql }, room: RoomId): Promise<ChatLine[]> {
  return c.vars.chatLines.get(room, () =>
    all<ChatLine>(
      c.db,
      "SELECT id, room, user_id AS userId, name, text FROM chat WHERE room = ? ORDER BY id DESC LIMIT ?",
      room,
      CHAT_HISTORY,
    ).then((rows) => rows.reverse()),
  );
}

/** `lines` with `line` in its place by id (two lines said at once may land here in either order), newest last. */
const withLine = (lines: ChatLine[], line: ChatLine): ChatLine[] =>
  lines.some((l) => l.id === line.id)
    ? lines
    : [...lines, line].sort((a, b) => a.id - b.id).slice(-CHAT_HISTORY);

type Conn = { id: string; send(name: string, ...args: unknown[]): void };

interface Sender {
  vars: IndexVars;
}

function sendToRoom(c: Sender, room: RoomId, event: string, payload: unknown): void {
  const v = c.vars;
  const tabs = v.tabsByRoom.get(room);
  if (!tabs) return;
  for (const t of tabs) t.conn.send(event, payload);
}

/**
 * A match's public face (a `WorldGame`: headline, board, status, watchers, never its state) goes to the
 * town square, where it is played, and to the basement, whose big screen shows it live. Callouts stay
 * town-only: their avatars aren't down there.
 */
function sendToScreens(c: Sender, event: "game" | "gameOver", payload: unknown): void {
  sendToRoom(c, "town", event, payload);
  sendToRoom(c, "basement", event, payload);
}

/** `p` changed: kept with the next save, and everyone who sees them told. */
function changed(
  c: Sender & { vars: Pick<Vars, "announced" | "kept"> },
  p: WorldPlayer,
  online = true,
): void {
  c.vars.kept.markDirty("players", p.id);
  sendInfo(c, p, info(p, online));
}

/**
 * `p`'s `info`, to their own tabs and whoever can see them: in their room, the room they were just in
 * (`from`), or the one last told they're there (`announced`; `flush` moves them over next). The game
 * reads it only for someone it shows (`applyInfo`) and for itself. Sent to every connection, each sync
 * of each player (tokens today, agents) went to every tab, and a burst of joins cost joins × tabs.
 * Visitors to their office also need the info so empty desks keep up with the owner's setup.
 */
function sendInfo(
  c: Sender & { vars: Pick<Vars, "announced"> },
  p: WorldPlayer,
  payload: PlayerInfo,
  from = p.room,
): void {
  const v = c.vars;
  const was = v.announced.get(p.id);
  const at = p.room;
  const office: RoomId = `office:${p.id}`;
  // Fast path: staying in one room (no room transition) and nobody in their office.
  const officeTabs = office !== at ? v.tabsByRoom.get(office) : undefined;
  if (from === at && (was === undefined || was === at) && !officeTabs) {
    const roomTabs = v.tabsByRoom.get(at);
    if (roomTabs) for (const t of roomTabs) t.conn.send("info", payload);
    const own = v.tabsByUser.get(p.id);
    if (own) {
      for (const t of own) if (!roomTabs?.has(t)) t.conn.send("info", payload);
    }
    return;
  }
  const sent = new Set<Tab>();
  const sendSet = (set: Set<Tab> | undefined) => {
    if (!set) return;
    for (const t of set) {
      if (sent.has(t)) continue;
      sent.add(t);
      t.conn.send("info", payload);
    }
  };
  sendSet(v.tabsByUser.get(p.id));
  sendSet(v.tabsByRoom.get(at));
  if (from !== at) sendSet(v.tabsByRoom.get(from));
  if (was !== undefined && was !== at && was !== from) sendSet(v.tabsByRoom.get(was));
  if (officeTabs) sendSet(officeTabs);
}

/** To every tab `userId` has open. */
function sendToUser(c: Sender, userId: number, event: string, payload: unknown): void {
  const v = c.vars;
  const tabs = v.tabsByUser.get(userId);
  if (!tabs) return;
  for (const t of tabs) t.conn.send(event, payload);
}

/** `userId`'s own tabs: how many of their agents are at work, and which are done. */
function tellAgents(
  c: Sender & { vars: Pick<Vars, "agents"> },
  userId: number,
  done: AgentDone[],
  now: number,
): void {
  const running = c.vars.agents.running(userId, now);
  sendToUser(c, userId, "agents", { running, done } satisfies AgentsNow);
}

/** A player who changed room (a door, or sent to bed) gets the new room whole. */
async function sendSnapshot(c: Sender & { vars: Vars; db: Sql }, p: WorldPlayer): Promise<void> {
  sendToUser(c, p.id, "snapshot", await snapshot(c.vars, p, chatOf(c, p.room)));
}

/**
 * Everyone online in `room` gets it whole again: what's in it changed. One snapshot (and one read of
 * the chat) for all of them; only who they are differs.
 */
async function resend(c: Sender & { vars: Vars; db: Sql }, room: RoomId): Promise<void> {
  const v = c.vars;
  const tabs = v.tabsByRoom.get(room);
  if (!tabs || tabs.size === 0) return;
  let someone: WorldPlayer | undefined;
  for (const t of tabs) {
    const p = v.state.players[t.userId];
    if (p && p.room === room && v.online.has(p.id)) {
      someone = p;
      break;
    }
  }
  if (!someone) return;
  const snap = await snapshot(v, someone, chatOf(c, room));
  // Whoever left meanwhile gets their new room from `flush`.
  const current = v.tabsByRoom.get(room);
  if (!current) return;
  const now = Date.now();
  for (const t of current) {
    // Their agents are their own business, never those of whoever the snapshot was made for.
    const agents = { running: v.agents.running(t.userId, now), done: [] };
    t.conn.send("snapshot", { ...snap, selfId: t.userId, agents } satisfies Snapshot);
  }
}

/**
 * A company's doors changed: rebuild its building, and everyone inside sees it. Returns drops it has no
 * place for any more, for `town` to give back.
 */
async function rebuildHq(c: Sender & { vars: Vars; db: Sql }, companyId: number): Promise<number[]> {
  buildHq(c.vars.state, companyId, c.vars.dirty);
  const lifted = liftMisplaced(c, `hq:${companyId}`);
  await resend(c, `hq:${companyId}`);
  return lifted;
}

/** One tick: batched moves per room, and head counts when they change. */
function flush(c: Broadcaster & { db: Sql }): void {
  const v = c.vars;
  const { dirty, announced, online, hidden } = v;
  const s = v.state;
  if (dirty.size > 0) {
    const rooms = new Map<RoomId, Moves>();
    const at = (room: RoomId) => {
      let m = rooms.get(room);
      if (!m) {
        m = { room, join: [], m: [], leave: [] };
        rooms.set(room, m);
      }
      return m;
    };
    let recount = false;
    const seated = v.roulette.seats.length > 0;
    for (const id of dirty) {
      const p = s.players[id];
      if (!p) continue;
      syncPlayerRoom(v, p);
      v.kept.markDirty("players", id);
      if (seated) rouletteCheckSeat(c, p);
      const was = announced.get(id);
      // Unannounced since the world woke: they may have just left a house.
      if (
        was === undefined ||
        companyOfRoom(p.room) !== null ||
        companyOfRoom(was) !== null ||
        ownerOfOffice(p.room) !== null ||
        ownerOfOffice(was) !== null
      )
        markHousesStale(v);
      // Counted asleep at the Inn, they're a number to the room: they leave it when they fall asleep
      // there and join it when they wake up or sit down to work.
      const hide = counted(p, online);
      if (was === p.room && hidden.has(id) === hide) {
        if (!hide) at(p.room).m.push(pos(p));
        continue;
      }
      if (was && !hidden.has(id)) at(was).leave.push(id);
      if (hide) hidden.add(id);
      else {
        hidden.delete(id);
        at(p.room).join.push(view(p, online.has(id)));
      }
      // Unannounced since the world woke, they may have been asleep (and counted) where they were.
      recount ||= was === undefined || was === DORM || p.room === DORM;
      announced.set(id, p.room);
      const justJoined = v.joinedRoom.get(id);
      if (justJoined !== undefined) v.joinedRoom.delete(id);
      if (online.has(id) && was !== p.room && justJoined !== p.room)
        sendSnapshot(c, p)
          .then(() => {
            if (p.room === "basement") {
              sendPoker(c, Date.now(), id);
              sendRoulette(c, id);
            }
            if (was === "basement" && p.room !== "basement")
              sendToUser(c, id, "roulette", rouletteWire(newRoulette()));
            if (p.room !== "inn") return;
            sendJukebox(c, Date.now(), id);
          })
          .catch((err) => console.warn(`[world] snapshot for ${id}: ${String(err)}`));
    }
    dirty.clear();
    if (recount) at(DORM).asleep = asleepAtInn(v);
    // Send each dirty room's moves only to the tabs in that room, written once per room. When every live
    // connection is in one room, `broadcast` encodes CBOR once inside RivetKit.
    for (const [room, m] of rooms) {
      const tabs = v.tabsByRoom.get(room);
      if (!tabs || tabs.size === 0) continue;
      const wire = writeMoves(m);
      if (tabs.size === v.tabs.size && tabs.size === v.callers.size && tabs.size > 1) {
        c.broadcast("moves", wire);
        continue;
      }
      for (const t of tabs) t.conn.send("moves", wire);
    }
  }
  // What changed of the cars, written once for everyone in town.
  const cars = takeNews(v.fleet);
  if (cars !== null) sendToRoom(c, "town", "cars", cars);
  // Who's inside each house, when someone in one moved or changed (a rename or level-up too, from
  // `setPlayer`), for whoever is in town to see. Joining town, the snapshot has it anyway.
  if (v.housesStale && someoneIn(c, "town")) {
    v.housesStale = false;
    const { inside, lights } = housesData(v);
    const json = JSON.stringify([inside, lights]);
    if (json !== v.houses) {
      v.houses = json;
      sendToRoom(c, "town", "houses", inside);
      sendToRoom(c, "town", "officeLights", lights);
    }
  }
  // The dungeon's raiders, once a second, when someone there would see a change.
  const now = Date.now();
  if (now - v.raidersAt < RAIDERS_EVERY_MS) return;
  v.raidersAt = now;
  if (!someoneIn(c, "dungeon")) return;
  const list = raiders(s, now);
  const json = JSON.stringify(list);
  if (json === v.raiders) return;
  v.raiders = json;
  sendToRoom(c, "dungeon", "raiders", list);
}

/** What the room last heard, to tell when it changed: the track, its votes and what skipping needs. */
const jukeKey = (j: Jukebox, present: readonly number[]): string =>
  j ? `${j.startedAt}:${votesOf(j, present)}:${skipNeeded(present.length)}` : "";

/** The jukebox as the room hears it, to `userId` (just arrived) or everyone in the Tavern. */
function sendJukebox(c: Sender & { vars: Vars }, now: number, userId?: number): void {
  const j = c.vars.jukebox;
  // The jukebox's audience and electorate.
  const present = onlineIn(c.vars, "inn");
  const payload = j ? wire(j, c.vars.state.players[j.by]?.name ?? "Someone", present, now) : null;
  if (userId !== undefined) {
    sendToUser(c, userId, "jukebox", payload);
    return;
  }
  sendToRoom(c, "inn", "jukebox", payload);
  c.vars.jukeKey = jukeKey(j, present);
}

/** Each tick: a track that ended or was skipped (a voter may have walked out) stops; changed votes show. */
function jukeboxBeat(c: Sender & { vars: Vars }, now: number): void {
  if (!c.vars.jukebox && !c.vars.jukeKey) return;
  const present = onlineIn(c.vars, "inn");
  c.vars.jukebox = settleJukebox(c.vars.jukebox, present, now);
  if (jukeKey(c.vars.jukebox, present) !== c.vars.jukeKey) sendJukebox(c, now);
}

interface RouletteMem {
  seats: RouletteSeat[];
  last: RouletteSpin | null;
  history: number[];
  nextId: number;
  phase: RoulettePhase;
  round: number;
  phaseEndsAt: number;
  /** Seated players' bets and readiness (kept through the spin and result so everyone sees them). */
  players: Map<number, { userId: number; bets: Bet[]; ready: boolean }>;
  /** The roll is being fetched from the town: bets are closed. */
  busy: boolean;
  /** Not before: after a failed roll, when to try again. */
  retryAt: number;
  /** Players with a bet call in flight. */
  betting: Set<number>;
  /** The pocket that landed, added to the history when the result starts. */
  pending: number | null;
  /** Stakes to hand back (a player left during betting): the beat asks the town until it has done it. */
  refunds: { userId: number; round: number }[];
  /** The refunds are being asked for. */
  refunding: boolean;
  /** Not before: after a failed refund, when to try again. */
  refundAt: number;
}

/** How long a table (roulette, poker) waits after a failed call to `town` before it tries again. */
const TABLE_RETRY_MS = 2000;

const newRoulette = (): RouletteMem => ({
  seats: [],
  last: null,
  history: [],
  nextId: 1,
  phase: "idle",
  round: 0,
  phaseEndsAt: 0,
  players: new Map(),
  busy: false,
  retryAt: 0,
  betting: new Set(),
  pending: null,
  refunds: [],
  refunding: false,
  refundAt: 0,
});

/** The table as it is sent; someone outside the net cafe is told a new one (`newRoulette`): idle and empty. */
const rouletteWire = (r: RouletteMem): RouletteState => ({
  seats: r.seats,
  last: r.last,
  history: r.history,
  phase: r.phase,
  round: r.round,
  phaseEndsAt: r.phaseEndsAt,
  now: Date.now(),
  players: r.seats.flatMap((s) => {
    const pl = r.players.get(s.userId);
    return pl ? [pl] : [];
  }),
});

/** The table as the room sees it, to `userId` (just arrived) or everyone in the net cafe. */
function sendRoulette(c: Sender & { vars: Vars }, userId?: number): void {
  const state = rouletteWire(c.vars.roulette);
  if (userId !== undefined) sendToUser(c, userId, "roulette", state);
  else sendToRoom(c, "basement", "roulette", state);
}

/** Frees `userId`'s spot, if they hold one. Stakes still open (betting, not yet rolled) go back. */
function rouletteLeave(c: Sender & { vars: Vars }, userId: number): void {
  const r = c.vars.roulette;
  const at = r.seats.findIndex((s) => s.userId === userId);
  if (at < 0) return;
  r.seats.splice(at, 1);
  r.players.delete(userId);
  // The town decides: its refund finds nothing if the round already rolled (then they are simply paid).
  if (r.phase === "betting") r.refunds.push({ userId, round: r.round });
  sendRoulette(c);
}

/** Asks the town for the refunds owed; one that fails stays owed. Twice is safe: the first takes the bet's row. */
async function rouletteRefunds(c: Ctx): Promise<void> {
  const r = c.vars.roulette;
  r.refunding = true;
  for (const f of [...r.refunds]) {
    try {
      await main(c.client()).town.rouletteRefund(f.userId, f.round);
      r.refunds.splice(r.refunds.indexOf(f), 1);
    } catch (err) {
      console.warn(`[roulette] refund: ${String(err)}`);
      r.refundAt = Date.now() + TABLE_RETRY_MS;
    }
  }
  r.refunding = false;
}

/** Each tick: refunds what's owed, and moves the table to its next phase (see `nextPhase`). */
function rouletteBeat(c: Ctx, now: number): void {
  const r = c.vars.roulette;
  if (r.refunds.length > 0 && !r.refunding && now >= r.refundAt) void rouletteRefunds(c);
  if (r.busy || now < r.retryAt) return;
  const seated = [...r.players.values()];
  const next = nextPhase({
    phase: r.phase,
    now,
    endsAt: r.phaseEndsAt,
    seated: seated.length,
    betting: seated.filter((p) => p.bets.length > 0).length,
    allReady: seated.every((p) => p.ready),
  });
  if (!next) return;
  if (next === "spinning") {
    r.busy = true;
    const round = r.round;
    main(c.client())
      .town.rouletteResolve(round)
      .then(({ pocket, results }) => {
        r.last = {
          id: r.nextId++,
          pocket,
          color: colorOf(pocket),
          results: results as RouletteOutcome[],
          at: Date.now(),
        };
        r.pending = pocket;
        r.phase = "spinning";
        r.phaseEndsAt = Date.now() + SPIN_MS;
        r.busy = false;
        sendRoulette(c);
      })
      .catch((err) => {
        console.warn(`[roulette] resolve: ${String(err)}`);
        r.busy = false;
        r.retryAt = Date.now() + TABLE_RETRY_MS;
      });
    return;
  }
  if (next === "result" && r.pending !== null) {
    r.history = [r.pending, ...r.history].slice(0, ROULETTE_HISTORY);
    r.pending = null;
  }
  r.phase = next;
  if (next === "betting") {
    r.round++;
    for (const p of r.players.values()) Object.assign(p, { bets: [], ready: false });
  }
  r.phaseEndsAt = next === "betting" ? now + BETTING_MS : next === "result" ? now + RESULT_MS : 0;
  sendRoulette(c);
}

/** A seat is held only while its player stands on the spot, in the net cafe: leaving the room clears their table. */
function rouletteCheckSeat(c: Sender & { vars: Vars }, p: WorldPlayer): void {
  const seat = c.vars.roulette.seats.find((s) => s.userId === p.id);
  if (!seat) return;
  const on = p.room === "basement" && spotAt(p.x, p.y) === seat.spot;
  if (on) return;
  rouletteLeave(c, p.id);
  if (p.room !== "basement") sendToUser(c, p.id, "roulette", rouletteWire(newRoulette()));
}

/** Whether `userId` has a seat at the table and hasn't stood up (a leaver waits for their hand to end). */
function pokerSeated(c: { vars: Vars }, userId: number): boolean {
  const t = c.vars.poker;
  const at = seatOf(t, userId);
  return at >= 0 && !t.seats[at]!.leaving;
}

const pokerName = (c: Sender, id: number): string => c.vars.state.players[id]?.name ?? "Someone";

const parseAction = (type: unknown, to: unknown): Action | null => {
  if (type === "fold" || type === "check" || type === "call") return { type };
  if (type === "raise" && typeof to === "number" && Number.isInteger(to)) return { type, to };
  return null;
};

/** The reason a buy-in failed, in words to show: the town's own for the limit and for being short, else a shrug. */
function pokerWhy(err: unknown): string {
  const { code, message } = err as { code?: string; message?: string };
  return ["loss_limit", "too_poor", "seated"].includes(code ?? "") && message
    ? `🃏 ${message}`
    : "🃏 That didn't work. Try again.";
}

/** Whether roulette spot `spot` has a seat on it, or someone (other than `p`) standing on it. */
function rouletteTaken(c: Sender & { vars: Vars }, p: WorldPlayer, spot: number): boolean {
  const [x, y] = rouletteSpots()[spot]!;
  return (
    c.vars.roulette.seats.some((s) => s.spot === spot) || roomHasPlayerAt(c.vars, "basement", x, y, p.id)
  );
}

/** Puts `p` on roulette spot `spot`, facing the table, and tells the room. */
function rouletteSeat(c: Sender & { vars: Vars }, p: WorldPlayer, spot: number): StepResult {
  const [x, y] = rouletteSpots()[spot]!;
  const r = c.vars.roulette;
  // Above the table they look down at it, below it up.
  const table = rouletteTable();
  Object.assign(p, { x, y, state: "idle", facing: table && y < table.y ? "down" : "up" });
  if (stopDance(p)) sendInfo(c, p, info(p, true));
  c.vars.dirty.add(p.id);
  r.seats.push({ spot, userId: p.id, name: p.name });
  r.seats.sort((a, b) => a.spot - b.spot);
  r.players.set(p.id, { userId: p.id, bets: [], ready: false });
  sendRoulette(c);
  return correction(p);
}

/**
 * `p` sits at chair `at`: the seat is held while the town takes the buy-in, then dealt in from the
 * next hand. If the town says no, or they left meanwhile, nothing moves.
 */
async function pokerSitDown(c: Ctx, p: WorldPlayer, at: number): Promise<StepResult> {
  const t = c.vars.poker;
  const chair = pokerChairs()[at]!;
  if (seatOf(t, p.id) >= 0 || c.vars.pokerBusy.has(p.id))
    return { notice: "🃏 You're at the table already." };
  if (t.owed.some((o) => o.userId === p.id))
    return { notice: "🃏 Your last stack is still being counted out. One moment." };
  const taken = roomHasPlayerAt(c.vars, p.room, chair.x, chair.y);
  if (t.seats[at] || taken) return { notice: "Someone's already there." };
  sitDown(t, at, p.id);
  c.vars.pokerBusy.add(p.id);
  try {
    await main(c.client()).town.pokerSit(p.id);
  } catch (err) {
    release(t, at);
    return { notice: pokerWhy(err) };
  } finally {
    c.vars.pokerBusy.delete(p.id);
  }
  ready(t, at, Date.now());
  // They walked out (or closed the tab) while the town counted: the stack goes straight back.
  if (p.room !== "basement" || !c.vars.online.has(p.id)) {
    leave(t, at, Date.now());
    pokerSync(c, Date.now());
    return null;
  }
  Object.assign(p, { x: chair.x, y: chair.y, state: "sit", facing: chair.facing });
  if (stopDance(p)) sendInfo(c, p, info(p, true));
  c.vars.dirty.add(p.id);
  pokerSync(c, Date.now());
  return correction(p);
}

/** Stands `userId` up, if they sit at the table. */
function pokerStandUp(c: Ctx, userId: number): void {
  const t = c.vars.poker;
  const at = seatOf(t, userId);
  if (at < 0) return;
  leave(t, at, Date.now());
  pokerSync(c, Date.now());
}

/** The table as the room sees it, to `userId` (just arrived) or everyone in the net cafe. */
function sendPoker(c: Sender & { vars: Vars }, now: number, userId?: number): void {
  const state = pokerWire(c.vars.poker, now, (id) => pokerName(c, id));
  if (userId !== undefined) {
    sendToUser(c, userId, "poker", state);
    sendToUser(c, userId, "pokerHole", holeOf(c.vars.poker, userId));
    return;
  }
  sendToRoom(c, "basement", "poker", state);
  c.vars.pokerSent = c.vars.poker.v;
}

/** Everyone's own two cards, to them alone, when they change (a new deal, a fold-out clears them). */
function sendHoles(c: Sender & { vars: Vars }): void {
  const t = c.vars.poker;
  const { pokerHole: sent } = c.vars;
  const now = new Map(t.seats.flatMap((s) => (s ? [[s.userId, JSON.stringify(s.hole)] as const] : [])));
  for (const [id, json] of now) {
    if (sent.get(id) !== json) {
      sent.set(id, json);
      sendToUser(c, id, "pokerHole", JSON.parse(json));
    }
  }
  for (const id of [...sent.keys()]) {
    if (!now.has(id)) {
      sent.delete(id);
      sendToUser(c, id, "pokerHole", []);
    }
  }
}

/** After a change to the table: tell the room and the players, and the town about any coins that moved. */
function pokerSync(c: Ctx, now: number): void {
  const t = c.vars.poker;
  if (t.v !== c.vars.pokerSent) sendPoker(c, now);
  sendHoles(c);
  pokerFlush(c);
}

/**
 * Tells the town the stacks after a hand and pays the seats that left (their stacks go back to their wallets).
 * Only between hands, when the stacks are all in the seats; a call that fails is tried again after `TABLE_RETRY_MS`.
 */
function pokerFlush(c: Ctx): void {
  const t = c.vars.poker;
  if (c.vars.pokerFlushing || Date.now() < c.vars.pokerRetryAt) return;
  if (t.street !== null || (!t.dirty && t.owed.length === 0)) return;
  const sent = [...t.owed];
  const v = t.v;
  const stacks = t.seats.flatMap((s) => (s?.ready ? [{ userId: s.userId, stack: s.stack }] : []));
  c.vars.pokerFlushing = true;
  main(c.client())
    .town.pokerSettle({ stacks, out: sent })
    .then(() => settled(t, sent, v))
    .catch((err) => {
      console.warn(`[poker] settle: ${String(err)}`);
      c.vars.pokerRetryAt = Date.now() + TABLE_RETRY_MS;
    })
    .finally(() => {
      c.vars.pokerFlushing = false;
    });
}

/** Each tick: anyone who left the net cafe or went offline stands up, the clock runs, changes go out. */
function pokerBeat(c: Ctx, now: number): void {
  const t = c.vars.poker;
  if (t.seats.every((s) => s === null) && t.owed.length === 0 && t.v === c.vars.pokerSent) return;
  for (const [at, s] of t.seats.entries()) {
    const p = c.vars.state.players[s?.userId ?? -1];
    if (s && !s.leaving && s.ready && (!p || p.room !== "basement" || !c.vars.online.has(p.id)))
      leave(t, at, now);
  }
  tick(t, now);
  pokerSync(c, now);
}

/** Whether anyone online is in `room`. */
function someoneIn(c: { vars: IndexVars }, room: RoomId): boolean {
  const v = c.vars;
  return (v.tabsByRoom.get(room)?.size ?? 0) > 0;
}
