import type { StepResult } from "@tokenmaxxing/core/world.ts";
import { hud } from "../store.ts";
import { type Avatar, self, world } from "./world.ts";

/** Told when the server put me somewhere else than where I thought: a walk under way is planned anew from there. */
export const corrected: { by?: (me: Avatar) => void } = {};

/** Said when a request never reached the server. */
const UNHEARD = "That didn't get through. Try again.";

/** The server's answer to a move: a notice, a correction, or another room (its snapshot follows). */
export function send(result: Promise<StepResult>): void {
  result
    .then((r) => {
      if (!r) {
        world.portalPending = false;
        return;
      }
      if ("notice" in r) {
        world.portalPending = false;
        hud.set({ dialog: r.notice });
        return;
      }
      const me = self();
      // Same room: the server disagreed (too fast, a seat); take its word. Another room: a snapshot follows.
      if (me && r.room === world.room) {
        Object.assign(me, { x: r.x, y: r.y, facing: r.facing, state: r.state, from: null });
        corrected.by?.(me);
        world.portalPending = false;
      }
    })
    .catch(() => {
      world.portalPending = false;
      hud.set({ dialog: UNHEARD });
    });
}

/** Takes me to another room without walking: the panel closes, and the view fades out until the answer (`send`). */
export function travel(result: Promise<StepResult>): void {
  hud.set({ panel: null });
  world.portalPending = true;
  send(result);
}
