/**
 * What the shooter's picture is drawn from, frame by frame: where the eye is, what the hands do, what flew past. The
 * session (`session.ts`) writes it, the renderer (`render3d/fps/`) and the sounds read it. No React and no three.js:
 * the town's own pages load this too, to show the fighters who pass by.
 */
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { HitNews, SeenShot, Team } from "@tokenmaxxing/core/fps/wire.ts";
import type { Foe, Orb } from "./foes.ts";
import type { Ghost } from "./others.ts";

export type FpsMode = "off" | "play" | "watch";

/** What the hands are at. Times are the frame clock's, ms. */
export interface Hands {
  gun: GunId;
  /** The paint on it (`skins.ts`). */
  skin: number | null;
  /** 0 just taken out, 1 up. */
  drawn: number;
  /** How far through a reload, or null. */
  reload: number | null;
  /** Aiming, 0 to 1. */
  aim: number;
  firedAt: number;
  /** Shots fired in all, so a frame that missed one still kicks. */
  shots: number;
  speed: number;
  onGround: boolean;
  sprinting: boolean;
  duck: number;
  /** Landed at this moment, this hard (tiles a second). */
  landedAt: number;
  landedHard: number;
  empty: boolean;
  /** Holding it up to the light since this moment; before the beginning of time for not at all. */
  lookedAt: number;
}

/** A shot to draw and to hear: yours at once, others' as the server tells. */
export interface ShotFx extends SeenShot {
  /** Where it was fired from; none given means from the ghost's gun. */
  from: { x: number; y: number; z: number } | null;
  mine: boolean;
}

export const live = {
  mode: "off" as FpsMode,
  /** The eye in tiles (y up), where it looks, and how wide: `fov` is the picture's height in degrees. */
  eye: { x: 0, y: 1, z: 0 },
  yaw: 0,
  pitch: 0,
  roll: 0,
  fov: 62,
  /** How much narrower that is for aiming: 1 not at all, 0.5 is twice as near. */
  zoom: 1,
  /** Looking through a telescope: no hands, a black ring (the HUD's). */
  scoped: false,
  /** Null while dead, or watching from outside. */
  hands: null as Hands | null,
  /** Whose eyes these are, so their body is left out of the picture. */
  through: null as number | null,
  /** Everybody the arena shows, where they are now. */
  ghosts: new Map<number, Ghost>() as ReadonlyMap<number, Ghost>,
  teams: new Map<number, Team>() as ReadonlyMap<number, Team>,
  myTeam: null as Team | null,
  /** When the renderer last drew through these eyes (frame clock); 0 before the first time. */
  drawnAt: 0,
  /** Where a place in the town is on the page, CSS pixels: the renderer's, once it draws this. */
  toScreen: null as ((x: number, y: number, z: number) => [number, number] | null) | null,
  /** Things that happened since the last frame; whoever draws them empties the list. */
  shots: [] as ShotFx[],
  hits: [] as HitNews[],
  /** Hits you took, and which way they came from as you look: 0 ahead, positive to the left. */
  hurts: [] as { angle: number; damage: number }[],
  /** Who fell, and where they stood: a body to lay down. */
  falls: [] as { id: number; ghost: Ghost; from: { x: number; z: number } | null }[],
  /** A breakout's boss and its robots, where they are now, and their orbs on the way. */
  foes: new Map<number, Foe>() as ReadonlyMap<number, Foe>,
  orbs: [] as readonly Orb[],
  /** Orbs that came to an end since the last frame. */
  bursts: [] as Orb[],
  /** How hard the ground shakes under the eye, 0 to 1: whoever makes it shake adds to it, and it dies down. */
  quake: 0,
};

/** What moves the picture when it is not you: the least that is polite to the stomach. */
export const still = { reduceMotion: false };
