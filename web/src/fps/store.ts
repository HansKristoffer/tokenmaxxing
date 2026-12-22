/** What the shooter's HUD shows (`FpsHud.tsx`), kept apart from the town's: it changes many times a second. */
import type { BossDamage, Breakout } from "@tokenmaxxing/core/fps/breakout.ts";
import { GUN_IDS, type GunId, isGunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { Royale } from "@tokenmaxxing/core/fps/royale.ts";
import type { FighterInfo, KillNews, Score } from "@tokenmaxxing/core/fps/wire.ts";
import { type Skins, skinAt } from "@tokenmaxxing/core/skins.ts";
import { clamp } from "hanzio";
import { useSyncExternalStore } from "react";
import { storage } from "../storage.ts";
import type { DoneLine } from "./agents.ts";
import type { FpsMode } from "./live.ts";

/** How somebody likes to play, kept on this device. */
export interface FpsSettings {
  /** Times the usual turn for a push of the mouse. */
  sensitivity: number;
  invertY: boolean;
  /** The picture's width in degrees, on a 16 by 9 screen. */
  fov: number;
  volume: number;
  /** The crosshair's colour. */
  crosshair: string;
  /** Aim by holding the button down, or press once for in and once for out. */
  holdAim: boolean;
  /** What they like to carry, dearest wish first. */
  guns: GunId[];
  /** The paint they like on each. What they don't own (any more) is left off by the server. */
  skins: Skins;
}
export const FPS_KEY = "tokenmaxxing.fps";
export const CROSSHAIRS = ["#6dff8f", "#ffffff", "#ffe14a", "#4fe3ff", "#ff6ad5", "#ff5a4a"];
export const FOV = { min: 70, max: 115, usual: 92 } as const;

const USUAL: FpsSettings = {
  sensitivity: 1,
  invertY: false,
  fov: FOV.usual,
  volume: 0.8,
  crosshair: CROSSHAIRS[0]!,
  holdAim: true,
  // Of everything one could own, this is the one to learn on.
  guns: ["m4"],
  skins: {},
};

/** Paint on the gun it is made for; anything else is none. */
function parseSkins(raw: unknown): Skins {
  const out: Skins = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const id of GUN_IDS) {
    const index = (raw as Record<string, unknown>)[id];
    if (typeof index === "number" && skinAt(index)?.gun === id) out[id] = index;
  }
  return out;
}

/** Whatever was stored, as settings: anything odd falls back on the usual. */
export function parseSettings(raw: string | null): FpsSettings {
  try {
    const s = (JSON.parse(raw ?? "{}") ?? {}) as Partial<Record<keyof FpsSettings, unknown>>;
    const num = (v: unknown, lo: number, hi: number, other: number) =>
      typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : other;
    return {
      sensitivity: num(s.sensitivity, 0.1, 6, USUAL.sensitivity),
      invertY: s.invertY === true,
      fov: num(s.fov, FOV.min, FOV.max, USUAL.fov),
      volume: num(s.volume, 0, 1, USUAL.volume),
      crosshair: CROSSHAIRS.find((c) => c === s.crosshair) ?? USUAL.crosshair,
      holdAim: s.holdAim !== false,
      guns: Array.isArray(s.guns) ? s.guns.filter(isGunId) : USUAL.guns,
      skins: parseSkins(s.skins),
    };
  } catch {
    // Settings that do not parse count as none saved.
    return { ...USUAL };
  }
}

/** A line of the feed: who did for whom. */
export interface FeedLine extends KillNews {
  key: number;
  at: number;
}

interface FpsState {
  mode: FpsMode;
  /** Going in: the picture and the line are still being fetched. */
  entering: boolean;
  /** The mouse is let go: the pause menu is up, and nothing you press moves you. */
  paused: boolean;
  /** Times Escape was pressed on the pause menu, which can't let you back in: the button that can says so. */
  nudged: number;
  /** Typing in the chat: the mouse is let go here too, but you stand in the fight where you stood. */
  chatting: boolean;
  /** The mouse can't be caught here (some app windows): unseen, it steers from where it is instead. */
  loose: boolean;
  hp: number;
  alive: boolean;
  /** When you come back, on the page's clock (ms). */
  backAt: number;
  killedBy: KillNews | null;
  gun: GunId;
  slots: readonly (GunId | null)[];
  /** At Arsenalet's hatch: guns can be bought, and changed at once. */
  atHatch: boolean;
  /** The guns that are yours to pick from. */
  owned: readonly GunId[];
  /** The skins that are yours, and what is on your guns. */
  ownedSkins: readonly number[];
  skins: Skins;
  rounds: number;
  reloading: boolean;
  aiming: boolean;
  scoped: boolean;
  /** Half the cone a shot may stray in, in degrees: how wide the crosshair stands. */
  spread: number;
  roster: readonly FighterInfo[];
  score: Score | null;
  /** The Battle Royale you are waiting for, in, or looking on at. */
  royale: Royale | null;
  /** The breakout that is coming, on, or just over. */
  breakout: Breakout | null;
  bossDamage: BossDamage;
  bossHit: { gun: GunId; damage: number; head: boolean; at: number } | null;
  /** How far one got in a Battle Royale, 1 the winner; null while one is still at it, or never was. */
  place: number | null;
  /** The server's clock less this page's, ms. */
  skew: number;
  feed: readonly FeedLine[];
  /** Agents of yours that finished lately. */
  done: readonly DoneLine[];
  /** Tab is down. */
  board: boolean;
  /** Who is being watched, watching. */
  watching: number | null;
  /** The round-trip time, ms. */
  ping: number;
  settings: FpsSettings;
}

let state: FpsState = {
  mode: "off",
  entering: false,
  paused: false,
  nudged: 0,
  chatting: false,
  loose: false,
  hp: 100,
  alive: true,
  backAt: 0,
  killedBy: null,
  gun: "pistol",
  slots: [null, "pistol", "knife"],
  atHatch: false,
  owned: ["knife", "pistol"],
  ownedSkins: [],
  skins: {},
  rounds: 0,
  reloading: false,
  aiming: false,
  scoped: false,
  spread: 0,
  roster: [],
  score: null,
  royale: null,
  breakout: null,
  bossDamage: {},
  bossHit: null,
  place: null,
  skew: 0,
  feed: [],
  done: [],
  board: false,
  watching: null,
  ping: 0,
  settings: parseSettings(storage.getItem(FPS_KEY)),
};
const listeners = new Set<() => void>();

export const fps = {
  get: () => state,
  /** Changes what differs; nobody hears of a set that changes nothing. */
  set(patch: Partial<FpsState>) {
    const keys = Object.keys(patch) as (keyof FpsState)[];
    if (keys.every((k) => Object.is(state[k], patch[k]))) return;
    state = { ...state, ...patch };
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  settings(patch: Partial<FpsSettings>) {
    const settings = { ...state.settings, ...patch };
    storage.setItem(FPS_KEY, JSON.stringify(settings));
    fps.set({ settings });
  },
};

/** Is the mouse for turning and shooting, and nothing else? Then there is no cursor to be seen. */
export const isFighting = (): boolean => state.mode === "play" && !state.paused && !state.chatting;

export function useFps<T>(select: (s: FpsState) => T): T {
  return useSyncExternalStore(fps.subscribe, () => select(state));
}
