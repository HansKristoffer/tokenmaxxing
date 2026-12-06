import type { Facing, StepResult } from "@tokenmaxxing/core/world.ts";
import { agustusan } from "./agustusan.ts";
import { befrielsen } from "./befrielsen.ts";
import { christmas } from "./christmas.ts";
import { fastelavn } from "./fastelavn.ts";
import { festiveNpc } from "./festive-npc.ts";
import type { Frame } from "./frame.ts";
import { pumpkins } from "./halloween.ts";
import { jdag } from "./jdag.ts";
import { midsommer } from "./midsommer.ts";
import { nytar } from "./nytar.ts";
import { paaske } from "./paaske.ts";
import { sankthans } from "./sankthans.ts";
import { spooky } from "./spooky.ts";

/**
 * A seasonal thing in the 2D town (a holiday's scenery, a festive theme's NPC): what it draws, lights, blocks and
 * answers E. Each says itself when it is there; `render.ts` and `input.ts` go through `TOWN_EVENTS` in order.
 */
export interface TownEvent {
  draw?(f: Frame): void;
  /**
   * Its glow over the night's tint (`drawLight`), at `strength` (the lamps'), in world space: while the lamps
   * glow, or from dusk on with `dusk`.
   */
  light?(g: CanvasRenderingContext2D, strength: number, now: number): void;
  dusk?: boolean;
  /** Called for each house as it is drawn, with its window panes in sprite pixels. */
  windows?(f: Frame, panes: readonly Pane[], at: { left: number; top: number; bottom: number }): void;
  /** Whether a step onto (x, y) is no step. */
  blocks?(x: number, y: number): boolean;
  /** Which walks go round what it blocks: every one, or only a click-to-walk. Others walk into it and stop. */
  avoid?: "always" | "click";
  /** A step it blocks is not told to the server at all (which does not block it, and would walk us through). */
  unsent?: boolean;
  /** E on (x, y), facing `facing`: true, or the promise of the answer, when it took it. */
  interact?(
    x: number,
    y: number,
    facing: Facing,
    send: (r: Promise<StepResult>) => void,
  ): boolean | Promise<void>;
  /** Answers E before the town's own things do (Halloween's knock before the paper on the Tavern's step). */
  early?: boolean;
}

export interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** In drawing order (it matters where sprites meet on a row), which is also the order E asks them in. */
export const TOWN_EVENTS: readonly TownEvent[] = [
  spooky,
  pumpkins,
  christmas,
  befrielsen,
  jdag,
  fastelavn,
  sankthans,
  midsommer,
  festiveNpc,
  nytar,
  paaske,
  agustusan,
];
