/** Where things are sold, and the menu, as pure data (no React). */
import { SHOPS, shopForSlot } from "@tokenmaxxing/core/shoprooms.ts";

/** "Buy hats at Thread & Token": where an item slot is sold, or null if it isn't sold in a shop. */
export function buyHint(slot: string, noun: string): string | null {
  const shop = shopForSlot(slot);
  return shop ? `Buy ${noun} at ${SHOPS[shop].name}` : null;
}

/** Plural nouns for the Bag's empty-slot hints. */
export const SLOT_NOUN: Record<string, string> = {
  outfit: "outfits",
  glasses: "glasses",
  hat: "hats",
  held: "things to hold",
  back: "back items",
  pet: "pets",
  petwear: "pet gear",
  furniture: "furniture",
};

/** Esc's menu: a button per panel. No store in it: buying happens at the shops (see "Shops"). */
export const MENU = [
  [{ kind: "map" }, "🗺 Map"],
  [{ kind: "garage" }, "🚗 My cars"],
  [{ kind: "races" }, "🏁 Street races"],
  [{ kind: "shops" }, "🧭 Shops"],
  [{ kind: "bag" }, "🎒 Bag and character"],
  [{ kind: "trades" }, "🔁 Trades"],
  [{ kind: "arcade" }, "🎮 Arcade"],
  [{ kind: "raid" }, "⚔️ Raid"],
  [{ kind: "openOffices" }, "🚪 Open offices"],
  [{ kind: "desk" }, "🖥 My desk"],
  [{ kind: "company" }, "🏢 Company"],
  [{ kind: "leaderboard" }, "🏆 Leaderboard"],
  [{ kind: "graphics" }, "🖼 Graphics"],
  [{ kind: "changelog" }, "📜 Changelog"],
] as const;
