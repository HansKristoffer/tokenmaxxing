import { registerRoomPrep } from "./rooms.ts";

/**
 * The hand-built rooms are separate code, fetched when somebody is about to walk in (`prepareRoom`, `preloadRoom`),
 * so the first frame needs the town and nothing else. A prep imports the room's builder module, which registers
 * itself.
 */
const skinned = () => import("./room-skin.ts");
for (const k of [
  "inn",
  "upstairs",
  "basement",
  "hq",
  "shop-furniture",
  "shop-clothes",
  "shop-barber",
  "shop-pets",
  "shop-natmarked",
  "shop-market",
  "shop-guns",
  "julemarked",
])
  registerRoomPrep(k, skinned);
registerRoomPrep("dungeon", () => import("../dungeon/room-dungeon.ts"));
for (const k of ["office", "common"]) registerRoomPrep(k, () => import("./room-furnished.ts"));
