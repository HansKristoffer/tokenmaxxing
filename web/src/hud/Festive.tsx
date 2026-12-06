import type { Festive } from "@tokenmaxxing/core/festive.ts";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import { useEffect, useSyncExternalStore } from "react";
import { festiveNow, festiveUrlPinned } from "../game/festive.ts";
import { festiveGreeting } from "../game/festive-palette.ts";
import { skyNow } from "../game/sky.ts";
import { graphics } from "../settings/graphics.ts";
import { storage } from "../storage.ts";
import { toast, useHud } from "../store.ts";
import { useTicker } from "./ui.tsx";

/** The festive theme now, refreshed every 20 s and the moment the setting or the server's pin changes. */
export function useFestive(): Festive | null {
  // A theme that starts while the page is open shows up within 20 s, with no reload.
  useTicker(20_000);
  // `festiveNow` reads the pin from the store itself; this subscription only re-renders the caller on a change.
  useHud((s) => s.festivePin);
  useSyncExternalStore(graphics.subscribe, () => graphics.get().overrides.seasonal);
  return festiveNow();
}

/** `data-festive="halloween"` on the page root while a theme is on, for the HUD stylesheet's accent. */
export function FestiveAccent() {
  const id = useFestive()?.id;
  useEffect(() => {
    if (id) document.documentElement.dataset.festive = id;
    else delete document.documentElement.dataset.festive;
    return () => {
      delete document.documentElement.dataset.festive;
    };
  }, [id]);
  return null;
}

/** Once a day, on the first visit in a theme's window, a toast: "Happy Halloween", "6 sleeps to Christmas". */
export function useFestiveNews(): void {
  const id = useFestive()?.id;
  useEffect(() => {
    const now = festiveNow();
    if (!id || now?.id !== id) return;
    const key = `festive-seen:${now.id}:${dayKey(skyNow())}`;
    // A URL pin (dev, QA) shows it every load, and leaves no flag.
    if (!festiveUrlPinned) {
      if (storage.getItem(key)) return;
      storage.setItem(key, "1");
    }
    toast("festive", [festiveGreeting(now)], { className: "festive-toast" });
  }, [id]);
}
