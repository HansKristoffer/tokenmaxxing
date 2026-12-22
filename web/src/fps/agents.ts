/**
 * What your own agents are at (`core/src/agents-now.ts`), for whoever is in the shooter meanwhile: how many are in the
 * middle of a turn, and a word when one is done and waits for you.
 */
import type { AgentDone, AgentsNow } from "@tokenmaxxing/core/agents-now.ts";
import { hud } from "../store.ts";
import { sounds } from "./sound.ts";
import { fps } from "./store.ts";

/** How long the word stays up, and how many at a time. */
export const DONE_MS = 11_000;
const DONE_MOST = 3;

export interface DoneLine extends AgentDone {
  key: number;
  /** When it was put up, on this page's clock. */
  up: number;
}
let key = 0;

export function heardOfAgents({ running, done }: AgentsNow): void {
  hud.set({ agentsRunning: running });
  // In the town the agents have their own ways of being seen: this is for who has their back to them.
  if (done.length === 0 || fps.get().mode === "off") return;
  const now = Date.now();
  const lines = done.map((d): DoneLine => ({ ...d, key: ++key, up: now }));
  fps.set({ done: [...fps.get().done.filter((d) => now - d.up < DONE_MS), ...lines].slice(-DONE_MOST) });
  sounds.done();
}
