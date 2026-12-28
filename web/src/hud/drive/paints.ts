/** The paint each car stands in: the one last put on it, kept on this device, else the one it looks most itself in. */
import { PAINTS } from "@tokenmaxxing/core/cars.ts";
import { storage } from "../../storage.ts";

const SHOWN_IN: Record<string, number> = {
  corollama: 8,
  finetuno: 9,
  vollmo: 6,
  gpti: 4,
  defuser: 7,
  tensla: 5,
  bllmw: 0,
  mustang: 1,
  prompsche: 2,
  contextach: 3,
  f40: 0,
  veyrun: 1,
  priors: 7,
  transit: 5,
  transformer: 6,
  mergecedes: 4,
  maxxi: 6,
  commando: 4,
  r1: 1,
};
const KEY = "tokenmaxxing.carPaint";

export type Paints = Readonly<Record<string, number>>;

export function savedPaints(): Paints {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? "{}");
    return typeof saved === "object" && saved !== null ? (saved as Paints) : {};
  } catch {
    // Not ours, or cut short: every car as it comes.
    return {};
  }
}
export const keepPaints = (paints: Paints): void => storage.setItem(KEY, JSON.stringify(paints));

export const paintOf = (model: string, paints: Paints = savedPaints()): number => {
  const paint = paints[model] ?? SHOWN_IN[model] ?? 0;
  return PAINTS[paint] ? paint : 0;
};
