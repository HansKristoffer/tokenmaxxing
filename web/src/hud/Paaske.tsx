import { useSyncExternalStore } from "react";
import { huntNow, onHunt } from "../game/paaske.ts";
import { useHud } from "../store.ts";
import { useFestive } from "./Festive.tsx";

/**
 * Påske's egg hunt (`game/paaske.ts`): a small chip "🥚 3 / 8" in the town while the theme is on, how many of the day's
 * eight hidden eggs this browser has found, and a 🐥 once it has found all of them. Its count is in `localStorage`.
 */
export function PaaskeEggs() {
  const id = useFestive()?.id;
  const inTown = useHud((s) => s.room === "town");
  // Re-renders when an egg is found; `useFestive`'s own ticker covers the world day turning over. Off season nothing
  // asks for the hunt, which would lay out the day's eggs.
  useSyncExternalStore(onHunt, () => (id === "paaske" ? huntNow().found : 0));
  if (id !== "paaske" || !inTown) return null;
  const hunt = huntNow();
  return (
    <div
      className="paaske-eggs"
      role="status"
      title="Painted eggs hidden in the town today. Walk over one to pick it up."
    >
      {hunt.done ? "🐥" : "🥚"} {hunt.found} / {hunt.total}
    </div>
  );
}
