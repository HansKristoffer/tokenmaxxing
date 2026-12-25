import { describe, expect, test } from "bun:test";
import { levelFor, MAX_LEVEL } from "../src/format.ts";
import { PRESTIGE_TRACKS, prestigeTag, RUN_LEVELS } from "../src/prestige.ts";
import {
  canPrestige,
  claimableBetween,
  type PrestigeTaken,
  playerPrestigeView,
  rewardsUnlocked,
  runCoinsPaid,
  runProgress,
  runStart,
} from "../src/prestige-run.ts";

const B = 1e9;
/** The first `n` prestiges, each begun where the run before it ended. */
const taken = (n: number): PrestigeTaken[] =>
  Array.from({ length: n }, (_, i) => ({ startedAt: runStart(i + 1) }));

describe("prestige runs", () => {
  test("Hans: 142B, first journey done, the first prestige banks what he earned past the cap", () => {
    expect(levelFor(142 * B)).toBe(MAX_LEVEL);
    expect(canPrestige(142 * B, [])).toBe(true);
    expect(taken(1)[0]!.startedAt).toBe(50 * B);
    expect(playerPrestigeView(73.4 * B, taken(1)).runLevel).toBe(23);
    expect(runProgress(73.5 * B, 50 * B)).toMatchObject({ level: 23, into: 0.5 * B });
    // 92B into a 50-level run: done, so the second prestige is open, and it lands at run level 42.
    expect(playerPrestigeView(142 * B, taken(1)).runLevel).toBe(RUN_LEVELS);
    expect(canPrestige(142 * B, taken(1))).toBe(true);
    expect(playerPrestigeView(144 * B, taken(2)).runLevel).toBe(44);
  });

  test("not eligible below the cap or past the last track", () => {
    expect(canPrestige(49 * B, [])).toBe(false);
    const all = PRESTIGE_TRACKS.length;
    const capped = runStart(all + 1);
    expect(canPrestige(capped, taken(all - 1))).toBe(true);
    expect(canPrestige(capped, taken(all))).toBe(false);
    expect(playerPrestigeView(capped, taken(all))).toEqual({
      rank: all,
      runLevel: RUN_LEVELS,
      nextTrack: undefined,
      canPrestige: false,
    });
  });

  test("run level caps at 50 and the next prestige needs a full run", () => {
    expect(canPrestige(99 * B, taken(1))).toBe(false);
    expect(runProgress(500 * B, 50 * B)).toEqual({ level: 50, into: 0, toNext: 0 });
    expect(canPrestige(100 * B, taken(1))).toBe(true);
    // Surplus banks: run II began at 100B.
    expect(runProgress(120 * B, taken(2)[1]!.startedAt).level).toBe(20);
  });

  test("rewards unlock at their levels and diff for toasts", () => {
    expect(rewardsUnlocked(1, 0).map((r) => r.kind)).toEqual(["tag"]);
    expect(rewardsUnlocked(1, 10).map((r) => r.kind)).toEqual(["tag", "hat"]);
    expect(rewardsUnlocked(1, 50).map((r) => r.kind)).toEqual([
      "tag",
      "hat",
      "outfit",
      "petwear",
      "back",
      "aura",
      "trophy",
    ]);
    expect(claimableBetween(1, 9, 20).rewards.map((r) => r.kind)).toEqual(["hat", "outfit"]);
    // Levels 10 to 20 pay 390 coins: 480 for the first 20 less the 90 for the first 9.
    expect(claimableBetween(1, 9, 20).coins).toBe(390);
    expect(runCoinsPaid(50)).toBe(2200);
  });

  test("a second run shows its own level and the track after it", () => {
    const v = playerPrestigeView(125 * B, taken(2));
    expect(v).toMatchObject({ rank: 2, runLevel: 25, canPrestige: false });
    expect(v.nextTrack?.rank).toBe(3);
    expect(prestigeTag(2)).toBe("Prestige II · Cosmic");
    const items = [...rewardsUnlocked(1, RUN_LEVELS), ...rewardsUnlocked(2, v.runLevel)];
    expect(items.flatMap((r) => ("itemId" in r ? [r.itemId] : []))).toEqual([
      "hat.700",
      "outfit.700",
      "back.700",
      "aura.700",
      "hat.701",
      "outfit.701",
    ]);
  });
});
