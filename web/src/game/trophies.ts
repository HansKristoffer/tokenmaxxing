import type { Trophy } from "@tokenmaxxing/core/trophies.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { SHELF_H, trophyShelf } from "../art/trophies.ts";
import { town } from "../net.ts";
import { hud } from "../store.ts";
import type { Frame } from "./frame.ts";
import { earnedBy, noteShelf, watchShelf } from "./trophy-shelf.ts";
import { world } from "./world.ts";

/** Asks for someone's trophies again; the shelf and its panel both show the answer. */
export async function loadTrophies(owner: number): Promise<Trophy[]> {
  const trophies = await town.trophies(owner);
  noteShelf(owner, trophies);
  return trophies;
}

/** In an office: its owner's shelf, on its row (the first `U` from the top left) against the back wall. */
export function drawTrophies({ g, items }: Frame) {
  const owner = world.owner?.id;
  const at = owner === undefined ? null : world.map.find("U")[0];
  if (owner === undefined || !at) return;
  void watchShelf(owner, Date.now(), loadTrophies);
  const [x, y] = at;
  const sprite = trophyShelf(earnedBy(owner));
  items.push({
    y: y * TILE + TILE - 1,
    draw: () => g.drawImage(sprite, x * TILE, (y + 1) * TILE - SHELF_H),
  });
}

/** E at the shelf: the list of what's on it and when each came. */
export function openTrophies(): void {
  const owner = world.owner;
  if (owner) hud.set({ panel: { kind: "trophies", userId: owner.id, name: owner.name } });
}
