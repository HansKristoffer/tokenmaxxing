/**
 * What the shops need from the 3D renderer's world, as a small interface the renderer implements and hands to
 * `installShops` (`index.ts`): showing a look on the local player's avatar without saving it, and entering the
 * Office placement mode for a bought piece.
 * Everything that costs or saves goes to the server through the `ShopBackend`, never through here.
 */
import type { Look2D } from "../people/gear3d.ts";

export interface ShopWorld {
  /** Shows `look` on the local player for now; null puts the saved one back. Never saved. */
  previewLook(look: Look2D | null): void;
  /** The render style of the world, for the buy panel's 3D preview. */
  renderStyle(): { style: "classic" | "voxel"; pixelSize: number; night: boolean };
  /**
   * Enters the Office placement mode for the personal furniture piece `itemId` (a core item id, `furn.<ch>`),
   * taking the player to their Office first if need be, or with `company` for a piece of the company's. The
   * renderer ends it with a drop through the same call the Bag uses (`town.drop`). False when it cannot start: a
   * company piece is put out from inside the building.
   */
  startPlacement(itemId: string, company?: boolean): boolean;
}
