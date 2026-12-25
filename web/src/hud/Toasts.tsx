import { type LootNews, lootById, oddsText } from "@tokenmaxxing/core/loot.ts";
import type { Sale } from "@tokenmaxxing/core/market.ts";
import type { ChatLine, Notice } from "@tokenmaxxing/core/world.ts";
import { useEffect, useState } from "react";
import { roomName, world } from "../game/world.ts";
import { hud, TOAST_ORDER, toast, useHud } from "../store.ts";
import { coins } from "./format.ts";
import { ToastButton } from "./ui.tsx";

/** The toast queue (`toast`), in its fixed order: each line a button that dismisses its toast and opens what it's about. */
export function Toasts() {
  const toasts = useHud((s) => s.toasts);
  const [, tick] = useState(0);
  const now = Date.now();
  const live = toasts
    .filter((t) => now - t.at <= t.ms)
    .sort((a, b) => TOAST_ORDER.indexOf(a.key) - TOAST_ORDER.indexOf(b.key));
  // Re-rendered when the next one is due to go.
  const next = Math.min(...live.map((t) => t.at + t.ms));
  useEffect(() => {
    if (next === Number.POSITIVE_INFINITY) return;
    const id = setTimeout(() => tick((n) => n + 1), next - Date.now() + 50);
    return () => clearTimeout(id);
  }, [next]);
  return live.flatMap((t) =>
    t.lines.map((line, i) => (
      <ToastButton
        // biome-ignore lint/suspicious/noArrayIndexKey: a toast's lines are fixed once it is up
        key={`${t.key} ${t.at} ${i}`}
        open={t.open}
        className={t.className}
        dismiss={() => hud.set((s) => ({ toasts: s.toasts.filter((x) => x.key !== t.key) }))}
      >
        {line}
      </ToastButton>
    )),
  );
}

const NOTICE_ICONS = {
  company: "🏢",
  trades: "🔁",
  bag: "🎒",
  quests: "🧾",
  hallOfFame: "🏆",
  tournament: "🏆",
  collection: "📖",
  market: "🧺",
} as const;

/** A line for me from the server (a company application, a trade); a click opens what it's about. */
export function toastNotice({ open, text }: Notice): void {
  toast("notice", [open ? `${NOTICE_ICONS[open]} ${text}` : text], {
    open: open && (open === "market" ? { kind: "market", tab: "shelf" } : { kind: open }),
  });
}

/** Someone @-mentioned me from another room. */
export function toastMention(line: ChatLine): void {
  toast(
    "mention",
    [
      <>
        💬 <strong>{line.name}</strong> mentioned you in {roomName(line.room)}: {line.text}
      </>,
    ],
    { open: { kind: "card", userId: line.userId } },
  );
}

/** Things of mine that sold in Torvehallen while I was away: one line, which opens my shelf. */
export function toastSales(sales: Sale[]): void {
  const total = sales.reduce((sum, s) => sum + s.price, 0);
  const sold = sales.length === 1 ? "Your item sold" : `${sales.length} of your items sold`;
  toast("market", [`🧺 ${sold} for ${coins(total)}`], {
    open: { kind: "market", tab: "shelf" },
  });
}

/** At most this many drops are named in the loot toast. */
const NEWS_SHOWN = 3;

/** What the last kill dropped, for everyone outside the dungeon: someone else's luck. Mine comes as a notice. */
export function toastLoot(news: LootNews[]): void {
  // In the dungeon it flies to their desk with their name on it instead.
  if (hud.get().room === "dungeon") return;
  const theirs = news.filter((n) => n.userId !== world.selfId);
  if (theirs.length === 0) return;
  const shown = theirs.slice(0, NEWS_SHOWN);
  const more = theirs.length - shown.length;
  const line = (
    <>
      {shown.map((n) => {
        const item = lootById(n.item);
        return (
          <span key={`${n.userId} ${n.item}`} className={`rarity-text rarity-${item?.rarity ?? "common"}`}>
            ✨ {n.name} got the {item?.name ?? n.item} ({oddsText(n.odds)})!
          </span>
        );
      })}
      {more > 0 && <span className="muted">…and {more} more</span>}
    </>
  );
  toast("loot", [line], { open: { kind: "raid" }, className: "loot-toast", ms: 10_000 });
}
