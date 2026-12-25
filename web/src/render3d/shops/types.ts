/** What every shop implements (`ShopSpec`) and what it sells (`ShopItem`). `catalog.ts` holds the shops themselves. */
import type { ShopId } from "@tokenmaxxing/core/shoprooms.ts";
import type { Model } from "../kit/kit.ts";
import type { Room } from "../rooms/room.ts";

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  level?: number;
  group?: string;
  /** A small 3D model of the item (for shelves/rails/pens and for the buy panel). */
  preview: () => Model;
}

export interface ShopInterior {
  room: Room;
  displays: {
    item: ShopItem;
    /** The room's own tile where a click means 'browse this item'. */
    at: [number, number];
    /** The middle of the item, in the room's own frame: where the pointer finds it. */
    world: [number, number, number];
  }[];
  /** The room's own tile. */
  door: [number, number];
}

export interface ShopSpec {
  id: ShopId;
  /** The storefront for the town: about 5x4 tiles, a door on its south face. Built facing +z. */
  exterior: () => Model;
  /** The walkable interior. */
  buildInterior: () => ShopInterior;
  /** The same interior built in slices (a yield between pieces), for shops heavy enough to hitch a frame. */
  slices?: () => Generator<void, ShopInterior, void>;
}
