import { effectiveDesk } from "@tokenmaxxing/core/desks.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { companyOfRoom } from "@tokenmaxxing/core/world.ts";
import { world } from "../../game/world.ts";
import { disposeObject } from "../engine/dispose.ts";
import { withTicks } from "../kit/kit.ts";
import { fleetDesk } from "./hq3d.ts";
import type { Placed } from "./room.ts";

/** How often the desks look at who sits at them (ms): a sitter's screens change in a blink, not a frame. */
const LOOK_EVERY_MS = 250;

/**
 * The screens on a room's desks, as the 2D game has them: whoever sits at a desk (on the chair below it) brings the
 * setup they chose, never less than the house's fleet tier; an empty desk shows the fleet's.
 * In a personal room, every desk keeps the owner's chosen setup, even while they are away. The desks are kept out
 * of the room's static batches (`live`) so their models can change.
 */
export class DeskSetups {
  private readonly desks: {
    x: number;
    y: number;
    model: Placed["model"];
    tier: number;
    seed: number;
    /** What moves the setup on it now: its scrolling screens and lights. */
    ticks: ((t: number) => void)[];
  }[] = [];
  private lastLookAt = -Infinity;

  /**
   * `inset` is what a room tile's (x, z) adds to be the map tile's: (1, 2) in a house, (1, 1) in an office. `fleet` is
   * the house's desk tier when the world doesn't say.
   */
  constructor(
    private readonly map: GameMap,
    placed: readonly Placed[],
    inset: readonly [number, number],
    private readonly fleet?: number,
  ) {
    let seed = 3;
    for (const p of placed) {
      if (p.asset.id !== "desk" && p.asset.id !== "office-desk") continue;
      p.model.userData.live = true;
      this.desks.push({
        x: p.x + inset[0],
        y: p.z + inset[1],
        model: p.model,
        tier: -1,
        seed: seed++,
        ticks: [],
      });
    }
    this.look();
  }

  /** Once a frame: `nowMs` is the frame's time and `t` the same in seconds, as the room's ticks get it. */
  update(nowMs: number, t: number): void {
    if (nowMs - this.lastLookAt >= LOOK_EVERY_MS) {
      this.lastLookAt = nowMs;
      this.look();
    }
    for (const d of this.desks) for (const tick of d.ticks) tick(t);
  }

  /** Puts on each desk the setup it should have now. */
  private look(): void {
    if (!this.desks.length) return;
    const fleet = world.companies.get(companyOfRoom(world.room) ?? -1)?.deskFleet ?? this.fleet;

    // Map tile index -> the desk each working or sitting avatar has chosen.
    const seated = new Map<number, number | undefined>();
    for (const a of world.avatars.values()) {
      if (a.state === "working" || a.state === "sit") seated.set(this.map.index(a.x, a.y), a.info.desk);
    }

    for (const d of this.desks) {
      // A personal room's owner picks the setup; otherwise whoever sits on the chair below the desk does.
      const chairBelow = this.map.at(d.x, d.y + 1) === "c" ? this.map.index(d.x, d.y + 1) : -1;
      const sitterDesk = world.owner?.desk ?? (chairBelow < 0 ? undefined : seated.get(chairBelow));
      const tier = effectiveDesk(sitterDesk, fleet);
      if (tier === d.tier) continue;

      d.tier = tier;
      const next = withTicks(() => fleetDesk(tier, d.seed));
      d.ticks = next.ticks;

      // Copies the children first: removing from `children` while looping over it skips every other one.
      for (const c of [...d.model.children]) {
        d.model.remove(c);
        disposeObject(c);
      }
      for (const c of [...next.value.children]) d.model.add(c);
    }
  }
}
