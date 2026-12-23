import { DANCES } from "@tokenmaxxing/core/dances.ts";
import { route } from "@tokenmaxxing/core/world.ts";
import { controls } from "../fps/keys.ts";
import { live } from "../fps/live.ts";
import { enter, fpsState, leave, watch } from "../fps/session.ts";
import { fps } from "../fps/store.ts";
import { conn, town } from "../net.ts";
import { graphics } from "../settings/graphics.ts";
import { storage } from "../storage.ts";
import { hud } from "../store.ts";
import { camera, viewHooks } from "./camera.ts";
import { festiveNow } from "./festive.ts";
import { ghost, undoStack } from "./furniture.ts";
import { walkTo } from "./input.ts";
import { myPetTile } from "./pets.ts";
import { holdStill, perf, pickTile } from "./stage.ts";
import { wayNow } from "./things.ts";
import { self, showMyDance, world } from "./world.ts";

/**
 * A handle for the QA scripts (`scripts/qa`) to drive the real game: `localStorage["tokenmaxxing.qa"] = "1"`
 * turns it on as `window.__tm`. Nothing here is used by the game itself.
 */
export function exposeForQa(): void {
  if (!storage.getItem("tokenmaxxing.qa")) return;
  Object.defineProperty(window, "__tmTown", { get: () => town });
  const tm = {
    world,
    self,
    hud,
    graphics,
    camera,
    viewHooks,
    perf,
    still: holdStill,
    pickTile,
    petTile: myPetTile,
    walkTo,
    route,
    ghost,
    undoStack,
    dances: DANCES,
    showMyDance,
    conn: () => conn,
    wayNow,
    fps: { enter, leave, watch, live, controls, store: fps, state: fpsState },
  };
  // Live (Object.assign would copy the value): the festive theme now, `{ id, intensity, days }` or null.
  Object.defineProperty(tm, "festive", { get: festiveNow });
  Object.assign(window, { __tm: tm });
}
