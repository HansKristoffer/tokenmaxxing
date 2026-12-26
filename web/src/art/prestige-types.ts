import type { Art } from "./editions.ts";
import type { Pen } from "./pixels.ts";
import type { Back, BackView, Outfit } from "./wardrobe.ts";

/**
 * The shared helpers for back items, symmetric sprites and auras. They live here, not in `wardrobe.ts`, because
 * `wardrobe.ts` imports `prestige.ts` and a track importing `wardrobe.ts` at run time would make an import cycle.
 */

/** An empty 16×16 frame, then `rows` dropped in at row `y`. */
export const frameAt = (rows: string[], y: number): string[] => [...Array<string>(y).fill(""), ...rows];
/** A back view that has only a front layer. */
export const frontView = (front: string[]): BackView => ({ front });
/** `rows` shifted a column to the right, for a flap or a lantern that swings out. */
export const nudge = (rows: string[]): string[] => rows.map((r) => (r ? `.${r.slice(0, 15)}` : r));

/** The right half of a symmetric sprite, mirrored out of its left half. */
export const mirrored = (half: readonly string[]): string[] => half.map((r) => r + [...r].reverse().join(""));

/** The middle of the character on an aura's frame (`CA_X` and `CA_Y` in `case-aura.ts`, plus half its 16 pixels). */
export const CX = 14;
export const CY = 14;
export const TAU = Math.PI * 2;
/** Frames in an aura's loop. */
export const FRAMES = 8;
/** Draws frame `f` of an aura on the case-aura frame (`CA_W`×`CA_H` in `case-aura.ts`). */
export type AuraDraw = (p: Pen, f: number) => void;

/** One prestige track's 2D wearables (`core/src/prestige.ts`); `prestige.ts` files them under their look indices. */
export interface TrackArt {
  /** Keyed like `FISHING_HATS`: `down`, `side` and `up` views of a 16-wide head piece. */
  hat: Art;
  outfit: Outfit;
  back: Back;
  aura: AuraDraw;
}
