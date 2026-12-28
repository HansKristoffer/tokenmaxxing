import type { CaseShopId } from "@tokenmaxxing/core/cases.ts";
import type { Barrel } from "@tokenmaxxing/core/fastelavn.ts";
import type { BreakoutNews } from "@tokenmaxxing/core/fps/breakout.ts";
import type { RoyaleNews } from "@tokenmaxxing/core/fps/royale.ts";
import type { GameId } from "@tokenmaxxing/core/games/types.ts";
import type { Frame, Lobby, MatchChatLine } from "@tokenmaxxing/core/games/wire.ts";
import type { JukeboxNow } from "@tokenmaxxing/core/jukebox.ts";
import type { ShopStallId } from "@tokenmaxxing/core/julemarked-shop.ts";
import type { Keynote } from "@tokenmaxxing/core/keynote.ts";
import type { Listing, MyMarket, Sale } from "@tokenmaxxing/core/market.ts";
import type { Outage } from "@tokenmaxxing/core/picnic.ts";
import type { Card, PokerState } from "@tokenmaxxing/core/poker.ts";
import type { Practice } from "@tokenmaxxing/core/practice.ts";
import type { QuestBoard } from "@tokenmaxxing/core/quests.ts";
import type { Race } from "@tokenmaxxing/core/races.ts";
import type { RouletteState } from "@tokenmaxxing/core/roulette.ts";
import type { Item } from "@tokenmaxxing/core/shop.ts";
import { CALM, type Weather } from "@tokenmaxxing/core/sky.ts";
import type { Stars } from "@tokenmaxxing/core/stars.ts";
import type { TournamentBoard } from "@tokenmaxxing/core/tournament.ts";
import type { ChatLine, CompanyInfo, Notice, RoomId } from "@tokenmaxxing/core/world.ts";
import type { Me, Raid, Today, Wallet } from "@tokenmaxxing/server/registry";
import { type ReactNode, useSyncExternalStore } from "react";
import type { Prompt } from "./game/follow.ts";
import { storage } from "./storage.ts";

/** A tab of the Shop page: an item slot, or one of Møbelhuset's: wallpaper and floors, monitors, company supplies. */
export type ShopPageTab = Item["slot"] | "decor" | "desk" | "company" | "camo" | "case";

/** The garage's sides (`hud/drive/Garage.tsx`). */
export type GarageTab = "mine" | "showroom" | "company";

/** Set on the first visit to town (see FirstVisit in hud/Hud.tsx). */
export const FIRST_VISIT_KEY = "tokenmaxxing.pickedCompany";

export type Panel =
  | { kind: "leaderboard" }
  /** The shooter's scoreboard (`hud/fps/FpsBoard.tsx`). */
  | { kind: "fpsBoard" }
  /** `focus: "capy"`: my own card at its Capy field (the app menu's Connect Capy…). */
  | { kind: "card"; userId: number; focus?: "capy" }
  | { kind: "companyCard"; companyId: number }
  | { kind: "company" }
  | { kind: "companyShop" }
  | { kind: "merch"; companyId: number }
  | { kind: "shop"; tab?: ShopPageTab; stall?: ShopStallId }
  | { kind: "shops" }
  /** Natmarked's counter and shelves: the cases on sale (`hud/CaseShop.tsx`). `shelf`: the one E was pressed on, whose case it opens on. */
  | { kind: "caseShop"; shelf?: number; shop?: CaseShopId }
  /** Natmarked's entrance board: available only while inside the hall. */
  | { kind: "caseLeaderboard" }
  /** Torvehallen's counter: what is on display (the default), or my own shelf and sales (`hud/Market.tsx`). */
  | { kind: "market"; tab?: "display" | "shelf" }
  /** E on a display slot in the hall: a listing's item, price and seller with Buy, or an empty slot to fill. */
  | { kind: "marketSlot"; slot: number }
  /** The net cafe's roulette table from the sidelines (`hud/Roulette.tsx`); a spot at it docks the table instead. */
  | { kind: "rouletteWatch" }
  /** A read-only view of the net cafe's poker table (`hud/PokerWatch.tsx`). */
  | { kind: "pokerWatch" }
  | { kind: "merchant" }
  | { kind: "julekalender" }
  | { kind: "bag"; tab?: "you" | "pet" | "things" }
  | { kind: "arcade" }
  | { kind: "retro"; cabinet: number }
  | { kind: "newTable"; invite?: number; inviteName?: string; game?: GameId }
  | { kind: "match"; id: number }
  | { kind: "trade"; userId: number }
  | { kind: "trades" }
  | { kind: "paper" }
  | { kind: "pamphlet" }
  | { kind: "tombstone"; id: string }
  | { kind: "keynote" }
  | { kind: "stars" }
  | { kind: "trophies"; userId: number; name: string }
  | { kind: "openOffices" }
  | { kind: "directory" }
  | { kind: "decor" }
  | { kind: "desk" }
  | { kind: "raid" }
  | { kind: "quests" }
  /** The Tavern's bar: order a coffee or the special from the barkeep (`hud/Bar.tsx`). */
  | { kind: "bar" }
  | { kind: "tournament" }
  | { kind: "requests" }
  | { kind: "hallOfFame" }
  | { kind: "collection" }
  | { kind: "regulars" }
  | { kind: "jukebox" }
  | { kind: "fishing" }
  /** The next prestige: what it gives, what is kept, and the confirm (`hud/Prestige.tsx`). */
  | { kind: "prestige" }
  | { kind: "graphics" }
  /** Cars: mine, the ones for sale and the company's. */
  | { kind: "garage"; tab?: GarageTab }
  /** Street races (`hud/drive/Races.tsx`): the race with this id, or whichever is on. */
  | { kind: "races"; race?: number }
  /** The whole island (`hud/drive/MapPanel.tsx`); `at`: something to find on it. */
  | { kind: "map"; at?: { name: string; x: number; y: number } }
  /** In a car this is the driver's own (`hud/drive/DriveMenu.tsx`), unless `isTown`. */
  | { kind: "menu"; isTown?: true }
  | { kind: "changelog" };

/** The jukebox's mute and volume, kept on this device. */
export interface JukeSettings {
  muted: boolean;
  volume: number;
}
export const JUKE_KEY = "tokenmaxxing.jukebox";

const DEFAULT_VOLUME = 0.6;

function loadJukeSettings(): JukeSettings {
  try {
    const s = JSON.parse(storage.getItem(JUKE_KEY) ?? "{}") as Partial<JukeSettings>;
    const volume = typeof s.volume === "number" ? Math.min(1, Math.max(0, s.volume)) : DEFAULT_VOLUME;
    return { muted: s.muted === true, volume };
  } catch {
    // Saved settings that do not parse fall back to the defaults.
    return { muted: false, volume: DEFAULT_VOLUME };
  }
}

/** Game panels keep the chat usable beside them. */
export const chatBeside = (panel: Panel | null): boolean =>
  panel?.kind === "arcade" || panel?.kind === "newTable" || panel?.kind === "match";

/** Everything the React HUD shows. The canvas world keeps its own state in `game/world.ts`. */
interface HudState {
  status: "connecting" | "ready" | "signedOut" | "expired" | "offline";
  me: Me | null;
  stats: Today["me"] | null;
  wallet: Wallet | null;
  /** Today's quests and the week's. */
  questBoard: QuestBoard | null;
  /** The basement's tournament: the live bracket, and the champion (who has a title in chat). */
  tournament: TournamentBoard | null;
  /** This week's boss and the town's fight with it. */
  raid: Raid | null;
  /** Today's top players by tokens, with me appended when I'm outside them. */
  board: Today["top"];
  room: RoomId;
  occupancy: Partial<Record<RoomId, number>>;
  /** How many are in the shooter right now. */
  fps: number;
  /** The Battle Royale that is coming, on, or just over in it. */
  royale: RoyaleNews | null;
  /** The raid coming out into the town, loose in it, or just seen off. */
  breakout: BreakoutNews | null;
  /** The street races being called, driven and just over. */
  races: Race[];
  /** Who practises which course. */
  practices: Practice[];
  /** Your own agents in the middle of a turn, on every computer of yours. */
  agentsRunning: number;
  companies: CompanyInfo[];
  chat: ChatLine[];
  panel: Panel | null;
  /** A line of text at the bottom (inspecting things, locked doors). */
  dialog: string | null;
  /** Facing one of my own pieces of furniture: what G and M do to it (null: none). */
  pieceHint: string | null;
  /** What the keys do right now, on the bottom line (`game/prompt.ts`). */
  prompts: Prompt[];
  /** The town is seen from behind me (`game/follow.ts`). */
  followView: boolean;
  /** The mouse in the follow view (`game/mouse.ts`): caught (a dot in the middle), or the line asking for it. */
  mouseLook: "caught" | "freed" | null;
  /** The thing in town I stand at whose ways have keys (an instrument), and the last line it said (`game/things.ts`). */
  thingKeys: string | null;
  thingLine: { text: string; at: number } | null;
  /** The dance I'm doing (`DANCES`), 0 for none: lit on the dance bar. */
  dancing: number;
  /** My pet's menu (stroke, treat, trick) is open over the world. */
  petMenu: boolean;
  /** The room name, shown briefly on entering. */
  banner: { text: string; at: number } | null;
  /** Bumped to ask the chat input to take focus. */
  chatFocus: number;
  /** A line from the server for me: someone asked to join my company, or offered me a trade. */
  notice: (Notice & { at: number }) | null;
  /** Tables, games and where I am in them, live from the arcade. */
  lobby: Lobby | null;
  /** The open match panel's latest frame. */
  frame: Frame | null;
  /** The open match's own chat. */
  matchChat: MatchChatLine[];
  /** How far my clock is ahead of the server's, for countdowns. */
  clockSkew: number;
  /** The table of an invite that just came in, shown as a toast. */
  inviteTable: number | null;
  /** The weather over Copenhagen, from the server. */
  weather: Weather;
  /** The day of the year the server pins the town's season to (`SKY_SEASON`), or null for the date's own. */
  seasonDay: number | null;
  /** The festive theme the server pins (`THEME_PIN`, pin text for `parseFestivePin`), or null for the clock's. */
  festivePin: string | null;
  /** The project's GitHub stars and the last milestone's fireworks (`world` sends `stars`). */
  stars: Stars;
  /** The fastelavn barrel on Fastelavn Sunday: its whacks and its king; null the rest of the year (`barrel`). */
  barrel: Barrel | null;
  /** Whose status page says they're down, for the picnic; null when nobody is (`outage`). Read it with `outageNow`. */
  outage: Outage | null;
  /** The keynotes to come or on, soonest first (`keynotes`). Read them with `useKeynotes`. */
  keynotes: Keynote[];
  /** What the Tavern's jukebox is playing for the room, or null (`world` sends `jukebox`). */
  jukebox: JukeboxNow | null;
  jukeSettings: JukeSettings;
  /** The net cafe's poker table as the room sees it, and when it arrived (its clocks are counted from then); null away from the net cafe. */
  poker: (PokerState & { at: number }) | null;
  /** My two cards at the poker table (`world` sends `pokerHole` to me alone). */
  pokerHole: Card[];
  /** The net cafe's roulette table as the room sees it, and when it arrived; null away from the net cafe. */
  roulette: (RouletteState & { at: number }) | null;
  /**
   * Torvehallen as I last read it (`net.ts` `refreshMarket`, every few seconds while I'm in the hall and
   * when the panel opens): everything on display, by slot, and my own listings and sales. `at` is when.
   */
  market: { listings: Listing[]; mine: MyMarket | null; at: number } | null;
  /**
   * My sales in the hall that I have been told of, newest first and kept on this device (the server only keeps
   * the ones I haven't heard of).
   */
  marketLog: Sale[];
  /** The toasts up or lately gone (`toast`, `hud/Toasts.tsx`). */
  toasts: Toast[];
}

let state: HudState = {
  status: "connecting",
  me: null,
  stats: null,
  wallet: null,
  questBoard: null,
  tournament: null,
  raid: null,
  board: [],
  room: "town",
  occupancy: {},
  fps: 0,
  royale: null,
  breakout: null,
  races: [],
  practices: [],
  agentsRunning: 0,
  companies: [],
  chat: [],
  panel: null,
  dialog: null,
  pieceHint: null,
  prompts: [],
  followView: false,
  mouseLook: null,
  thingKeys: null,
  thingLine: null,
  dancing: 0,
  petMenu: false,
  banner: null,
  chatFocus: 0,
  jukebox: null,
  jukeSettings: loadJukeSettings(),
  poker: null,
  pokerHole: [],
  roulette: null,
  market: null,
  marketLog: [],
  toasts: [],
  notice: null,
  lobby: null,
  frame: null,
  matchChat: [],
  clockSkew: 0,
  inviteTable: null,
  weather: CALM,
  seasonDay: null,
  festivePin: null,
  stars: { count: null, show: null },
  barrel: null,
  outage: null,
  keynotes: [],
};
const listeners = new Set<() => void>();

export const hud = {
  get: () => state,
  set(patch: Partial<HudState> | ((s: HudState) => Partial<HudState>)) {
    state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** The kinds of toast in the queue, in the order they stack. */
export const TOAST_ORDER = [
  "mention",
  "notice",
  "market",
  "quest",
  "prestige",
  "raid-fell",
  "loot",
  "festive",
] as const;

interface Toast {
  /** One of each kind at a time: a new one replaces the old. */
  key: (typeof TOAST_ORDER)[number];
  /** Each a button of its own; a click on any dismisses them all. */
  lines: ReactNode[];
  /** What a click opens. */
  open?: Panel;
  className?: string;
  /** How long it stays up. */
  ms: number;
  at: number;
}

/** Shows a toast for `ms` (8 s unless said), in place of any of its kind still up. */
export function toast(
  key: Toast["key"],
  lines: ReactNode[],
  { open, className, ms = 8000 }: Pick<Partial<Toast>, "open" | "className" | "ms"> = {},
): void {
  const at = Date.now();
  hud.set((s) => ({
    toasts: [
      ...s.toasts.filter((t) => t.key !== key && at - t.at <= t.ms),
      { key, lines, open, className, ms, at },
    ],
  }));
}

export function useHud<T>(select: (s: HudState) => T): T {
  return useSyncExternalStore(hud.subscribe, () => select(state));
}
