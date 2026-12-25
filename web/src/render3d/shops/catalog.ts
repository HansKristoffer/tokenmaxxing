/**
 * The shops as the world sees them: one registry over the shops' own specs (`ShopSpec`, `types.ts`), and the kept
 * room of each. Tiles are the room's own; the world adds `SHOP_INSET`.
 */

import type { ShopId } from "@tokenmaxxing/core/shoprooms.ts";
import * as THREE from "three";
import { disposeObject } from "../engine/dispose.ts";
import { type Tick, ticks, withTicks } from "../kit/kit.ts";
import type { Room } from "../rooms/room.ts";
import { SHOP_BARBER } from "./barber.ts";
import { SHOP_CLOTHES } from "./clothes.ts";
import { SHOP_FURNITURE } from "./furniture.ts";
import { SHOP_GUNS } from "./guns.ts";
import { SHOP_MARKET } from "./market.ts";
import { SHOP_NATMARKED } from "./natmarked.ts";
import { SHOP_PETS } from "./pets.ts";
import type { ShopInterior, ShopItem, ShopSpec } from "./types.ts";

/** The ids, the rooms and the storefronts' door tiles are the game's own. */
export {
  SHOP_DOOR_CHAR,
  SHOP_IDS,
  SHOP_INSET,
  SHOP_ROOM,
  type ShopId,
} from "@tokenmaxxing/core/shoprooms.ts";
export type { ShopItem };

export const SHOP_SPECS: Record<ShopId, ShopSpec> = {
  furniture: SHOP_FURNITURE,
  clothes: SHOP_CLOTHES,
  barber: SHOP_BARBER,
  pets: SHOP_PETS,
  natmarked: SHOP_NATMARKED,
  market: SHOP_MARKET,
  guns: SHOP_GUNS,
};

export interface ShopDisplay {
  item: ShopItem;
  /** The room's own tile. */
  tile: [number, number];
  /** Where the item stands, in the room's own units (for picking it with the pointer). */
  pos: THREE.Vector3;
}

export interface ShopRoom {
  id: ShopId;
  room: Room;
  displays: ShopDisplay[];
  /** The room's own tile. */
  door: [number, number];
  /** Whatever the shop gives beyond the contract (the market's `slots`). */
  extra: unknown;
}

const cache = new Map<ShopId, ShopRoom>();

/** Drops the kept room, so the next `shopRoom` builds a fresh one (the real game frees a room when you leave it). */
export const forgetShopRoom = (id: ShopId): void => {
  cache.delete(id);
};

/**
 * Interiors being built ahead, a slice at a time (`warmShop`), and those finished and waiting for the player to
 * walk in, each with the ticks its slices registered: they belong to the room that takes it.
 */
const warming = new Map<ShopId, { slices: Generator<void, ShopInterior, void>; ticks: Tick[] }>();
const warmed = new Map<ShopId, { built: ShopInterior; ticks: Tick[] }>();

/** The shop has an interior that can be built ahead, and it is not built yet. */
export const shopNeedsWarm = (id: ShopId): boolean =>
  !!SHOP_SPECS[id].slices && !warmed.has(id) && !cache.has(id);

/**
 * Builds a bit of the shop's interior ahead of the player walking in (one slice per call), when its spec can
 * be sliced. True when there is nothing more to do: it is ready, or can only be built whole.
 */
export function warmShop(id: ShopId): boolean {
  const spec = SHOP_SPECS[id];
  if (!spec.slices || warmed.has(id) || cache.has(id)) return true;
  let warm = warming.get(id);
  if (!warm) {
    warm = { slices: spec.slices(), ticks: [] };
    warming.set(id, warm);
  }
  const step = withTicks(() => warm.slices.next());
  warm.ticks.push(...step.ticks);
  if (step.value.done) {
    warming.delete(id);
    warmed.set(id, { built: step.value.value, ticks: warm.ticks });
    return true;
  }
  return false;
}

/** A renderer leaving 3D must release unfinished and unused shop interiors too. */
export function dropWarmedShops(): void {
  const cancelled = new Error("Shop preparation cancelled");
  for (const pending of warming.values()) {
    // Throwing into the generator runs the rest of its build code, which ends in the `cancelled` error we expect.
    withTicks(() => {
      try {
        pending.slices.throw(cancelled);
      } catch (error) {
        if (error !== cancelled) throw error;
      }
    });
  }
  warming.clear();
  for (const { built } of warmed.values()) disposeObject(built.room.group);
  warmed.clear();
}

export function shopRoom(id: ShopId): ShopRoom {
  const cached = cache.get(id);
  if (cached) return cached;

  const spec = SHOP_SPECS[id];
  let ahead = warmed.get(id);
  warmed.delete(id);

  // A warm interior the player has not reached yet is finished now, in one go.
  const pending = warming.get(id);
  warming.delete(id);
  if (pending) {
    let step = pending.slices.next();
    while (!step.done) step = pending.slices.next();
    ahead = { built: step.value, ticks: pending.ticks };
  }
  // What animates an interior built ahead goes to the room being built now, as a fresh build's would.
  if (ahead) ticks.push(...ahead.ticks);

  const built = ahead?.built ?? spec.buildInterior();
  const shop: ShopRoom = {
    id,
    room: built.room,
    displays: built.displays.map(({ item, at, world }) => ({
      item,
      tile: at,
      pos: new THREE.Vector3(...world),
    })),
    door: built.door,
    extra: built,
  };
  cache.set(id, shop);
  return shop;
}
