/**
 * Hooks the 3D renderer's world up to the real shops: `installShops(world)` mounts the buy panel on a `GameBackend`
 * wired to the live connection and HUD store. The renderer calls `open(shop, item)` when a shelf is picked and
 * `dispose()` when it goes.
 */
import { world as gameWorld } from "../../game/world.ts";
import { refreshMe, refreshWallet, town } from "../../net.ts";
import { hud } from "../../store.ts";
import type { ShopId, ShopItem } from "./catalog.ts";
import { createGameBackend, type GameNet, type GameStore } from "./gameBackend.ts";
import { mountShopPanel, type ShopPanel } from "./shopPanel.ts";
import type { ShopWorld } from "./world.ts";

export type { ShopWorld } from "./world.ts";

export interface InstalledShops {
  panel: ShopPanel;
  open(shop: ShopId, item: ShopItem): void;
  dispose(): void;
}

const realNet = (): GameNet => ({
  buy: (id) => town.buy(id),
  buyDecor: (kind, id) => town.buyDecor(kind, id),
  setDecor: (kind, id) => town.setDecor(kind, id),
  buyDesk: (id) => town.buyDesk(id),
  setDesk: (id) => town.setDesk(id),
  buyPiece: (id) => town.buyPiece(id),
  placePiece: (id) => town.placePiece(id),
  setLook: (look) => town.setLook(look),
  drop: (id) => town.drop(id),
  decorOwned: () => town.decorOwned(),
  deskOwned: () => town.deskOwned(),
  bag: () => town.bag(),
  refreshMe,
  refreshWallet,
});

const realStore = (): GameStore => ({
  me: () => hud.get().me,
  wallet: () => hud.get().wallet,
  // No stats until the server's first answer: the shops read level 1 until then.
  level: () => hud.get().stats?.level ?? 1,
  decorInUse: () => ({ wall: gameWorld.owner?.wall, floor: gameWorld.owner?.floor }),
  setWallet: (wallet) => hud.set({ wallet }),
  setMe: (me) => hud.set({ me }),
  subscribe: (f) => hud.subscribe(f),
});

export function installShops(world: ShopWorld): InstalledShops {
  const panel = mountShopPanel(world, createGameBackend({ net: realNet(), store: realStore(), world }));
  return {
    panel,
    open: (shop, item) => panel.open(shop, item),
    dispose: () => panel.dispose(),
  };
}
