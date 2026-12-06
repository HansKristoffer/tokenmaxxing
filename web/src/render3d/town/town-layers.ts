import { Agustusan3d } from "./agustusan3d.ts";
import { Barrel3d } from "./barrel3d.ts";
import { Befrielsen3d } from "./befrielsen3d.ts";
import { Bonfire3d } from "./bonfire3d.ts";
import { Christmas3d } from "./christmas3d.ts";
import { FestiveNpc3d } from "./festive-npc3d.ts";
import { HalloweenTown3d } from "./halloween3d.ts";
import { Midsommer3d } from "./midsommer3d.ts";
import { Nytar3d } from "./nytar3d.ts";
import { Paaske3d } from "./paaske3d.ts";
import { Pumpkins } from "./pumpkins3d.ts";
import type { LayerCtx, TownLayer } from "./seasonal3d.ts";
import { Truck3d } from "./truck3d.ts";

/**
 * The 3D town's seasonal layers, in the order they are updated. One with `afterBatch` goes into the room's extras,
 * added after the room is batched, instead of the room's group.
 */
export const TOWN_LAYERS: readonly { new (at: LayerCtx): TownLayer; readonly afterBatch?: boolean }[] = [
  Pumpkins,
  Befrielsen3d,
  FestiveNpc3d,
  HalloweenTown3d,
  Christmas3d,
  Nytar3d,
  Paaske3d,
  Agustusan3d,
  Truck3d,
  Barrel3d,
  Bonfire3d,
  Midsommer3d,
];
