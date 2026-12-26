/**
 * Every worn item's 3D model, by item id (`hat.270`, `glasses.12`, `held.3`, `back.5`, `aura.300`, `outfit.703`).
 * Each content file adds its own with `addGear`; `gear3d.ts` loads them all and dresses a look from here.
 */
import type { AuraBuilder } from "./gear3dAura.ts";
import type { BackBuilder, HeldBuilder, OutfitBuilder } from "./gear3dBody.ts";
import type { Build } from "./gear3dHead.ts";

/** A hat that is more than its builder. */
export interface HatModel {
  /** None for the hats the avatar draws itself (`BASE_HATS` in `gear3d.ts`). */
  build?: Build;
  /** It covers the crown: the hair's fringe, spikes and bun are tucked away under it. */
  coversHair?: true;
  /**
   * Extra head-local height on a voxel head. A narrow crown or a flat brim partway down the builders' round head
   * would sink into the full-width cube of hair; helmets, headbands and crowns wrap the head and need none.
   */
  lift?: number;
}

/**
 * What moves worn gear, with the clock in seconds. `walked` is how many of those seconds they spent walking: what goes
 * faster on the move adds it to `t`, since a factor on `t` that changes would throw the part somewhere else.
 */
export type Tick = (t: number, walking: boolean, walked: number) => void;

export interface GearTable {
  [id: `hat.${number}`]: Build | HatModel;
  [id: `glasses.${number}`]: Build;
  [id: `held.${number}`]: HeldBuilder;
  [id: `back.${number}`]: BackBuilder;
  [id: `aura.${number}`]: AuraBuilder;
  [id: `outfit.${number}`]: OutfitBuilder;
}

/** Read through `gear3d.ts`, which loads every content file first. */
export const GEAR: GearTable = {};

/** Registers `models`; an id registered twice is a mistake. */
export function addGear(models: GearTable): void {
  for (const id of Object.keys(models)) if (id in GEAR) throw new Error(`gear: ${id} is registered twice`);
  Object.assign(GEAR, models);
}

/** Outfits by look index: `table[n]` is `outfit.<base + n>`. */
export function outfitsFrom(base: number, table: Record<number, OutfitBuilder>): GearTable {
  const out: GearTable = {};
  for (const [n, build] of Object.entries(table)) out[`outfit.${base + Number(n)}`] = build;
  return out;
}
