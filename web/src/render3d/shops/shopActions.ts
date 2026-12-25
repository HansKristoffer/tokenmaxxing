/**
 * What an item in any of the four shops means to the player: how it is gated (level, boss drop, price),
 * whether they have it, and what they can do with it (place it, apply it, try it on, wear it, adopt it).
 * The buy panel (`shopPanel.ts`) shows this; `PanelHooks` is what it needs of the world.
 */
import { RARITY_COLOR } from "@tokenmaxxing/core/rarity.ts";
import { SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import type { Look2D } from "../people/gear3d.ts";
import type { ShopId, ShopItem } from "./catalog.ts";
import { metaOf } from "./clothes-items.ts";
import { FACE_ROWS, HAIR_ROWS, SKIN_ROWS, STYLE_ROWS } from "./data/barber.ts";
import { FURNITURE_SHOP_ROWS } from "./data/furniture.ts";
import { CATALOG_PETS, SHOP_PETWEAR } from "./data/pets.ts";
import type { ShopBackend } from "./gameBackend.ts";
import { done, type Outcome } from "./purchase.ts";

export const RARITY_COLOUR: Record<string, string> = RARITY_COLOR;

/**
 * What the buy panel needs of the world (`ShopWorld`, `world.ts`): showing a look for now, and the render
 * style of its 3D preview.
 */
export interface PanelHooks {
  /** Shows `look` on the player for now (null puts the saved one back). */
  previewLook(look: Look2D | null): void;
  /** The render style of the world, for the 3D preview. */
  renderStyle(): { style: "classic" | "voxel"; pixelSize: number; night: boolean };
}

export type Gate =
  | { kind: "free" }
  /** `freeAt`: a desk that is also given at that level. */
  | { kind: "price"; price: number; freeAt?: number }
  /** Shown here, sold in the shop called `seller`. */
  | { kind: "elsewhere"; price: number; seller: string }
  | { kind: "earned"; level: number }
  | { kind: "level"; level: number }
  | { kind: "boss"; boss: string }
  /** Earned by doing something (`how`, in core's words). */
  | { kind: "feat"; how: string }
  | { kind: "needs"; what: string };

export interface ItemInfo {
  rarity?: string;
  blurb?: string;
  group: string;
  gate: Gate;
  /** The player can use it right now: free, earned or bought (and its prerequisites held). */
  have: boolean;
  /** Another can be bought while one is held (furniture), so Buy stays next to the item's actions. */
  again: boolean;
  /** How many are held and could be put down (furniture, company pieces). */
  count: number;
  /** It is on the player right now. */
  inUse: boolean;
  /** Where the coins come from: the player's, or the company wallet's. */
  pays: "me" | "company";
}

const pretty = (s: string) => s.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** The pet a look belongs to: `pet.2.calico` is `pet.2`. */
const petOf = (id: string) => CATALOG_PETS.find((p) => p.id === id.split(".").slice(0, 2).join("."));

/** Company furniture and the posters are paid from the company wallet. */
const COMPANY_GROUPS = new Set(["Company", "Posters"]);
export const paysFrom = (shop: ShopId, item: ShopItem): "me" | "company" =>
  shop === "furniture" && COMPANY_GROUPS.has(item.group ?? "") ? "company" : "me";

type Described = Omit<ItemInfo, "have" | "again" | "count" | "inUse" | "pays"> & { have?: boolean };

function describe(shop: ShopId, item: ShopItem, level: number, backend: ShopBackend): Described {
  const group = item.group ?? "";
  let rarity: string | undefined;
  let blurb: string | undefined;
  let lvl = item.level;
  let boss: string | undefined;
  if (shop === "furniture") {
    const r = FURNITURE_SHOP_ROWS.find((x) => x.id === item.id);
    blurb = r?.blurb;
    lvl = r?.level;
    if (r?.earned) return { group, blurb, gate: { kind: "feat", how: r.earned } };
  } else if (shop === "clothes") {
    const m = metaOf.get(item.id);
    rarity = m?.rarity;
    lvl = m?.level;
    boss = m?.boss;
    if (m?.free) return { group, rarity, gate: { kind: "free" } };
  } else if (shop === "barber") {
    const r = [...STYLE_ROWS, ...HAIR_ROWS, ...SKIN_ROWS, ...FACE_ROWS].find((x) => x.id === item.id);
    rarity = r?.rarity;
    blurb = r?.blurb;
    lvl = r?.level;
  } else {
    const w = SHOP_PETWEAR.find((x) => x.id === item.id);
    rarity = w?.rarity;
    blurb = w?.blurb;
    const parts = item.id.split(".");
    if (parts.length === 3) {
      const parent = petOf(item.id);
      // The server holds no variation: holding the pet (`setLook` checks it) unlocks every look.
      const have = !!parent && backend.owns(parent.id);
      if (!have)
        return {
          group,
          gate: { kind: "needs", what: parent?.name ?? "the pet" },
          have: false,
          blurb: "A look for a pet you already have.",
        };
      return { group, gate: { kind: "free" }, blurb: "A look for your pet.", have: true };
    }
  }
  if (boss) return { group, rarity, blurb, gate: { kind: "boss", boss: pretty(boss) } };
  if (lvl !== undefined && level >= lvl)
    return { group, rarity, blurb, gate: { kind: "earned", level: lvl } };
  // A desk with a price can be bought before its level; everything else with a level is only ever given.
  if (lvl !== undefined && item.price <= 0)
    return { group, rarity, blurb, gate: { kind: "level", level: lvl } };
  if (item.price <= 0) return { group, rarity, blurb, gate: { kind: "free" } };
  // The barber's own goods are all free: the faces are bought at the clothes shop (`shopOf`).
  if (shop === "barber")
    return {
      group,
      rarity,
      blurb,
      gate: { kind: "elsewhere", price: item.price, seller: SHOPS.clothes.name },
    };
  const price = backend.priceOf(item);
  return { group, rarity, blurb, gate: { kind: "price", price, ...(lvl !== undefined && { freeAt: lvl }) } };
}

export function infoOf(shop: ShopId, item: ShopItem, backend: ShopBackend): ItemInfo {
  const d = describe(shop, item, backend.level(), backend);
  const g = d.gate;
  const count = backend.count(item.id);
  const again = backend.stackable(item.id);

  // A stackable item is held when any are; a one-off when it is free, earned or owned.
  const heldOnce = g.kind === "free" || g.kind === "earned" || backend.owns(item.id);
  const have = d.have ?? (again ? count > 0 : heldOnce);

  return {
    group: d.group,
    rarity: d.rarity,
    blurb: d.blurb,
    gate: g,
    have,
    again: again && g.kind === "price",
    count,
    inUse: backend.inUse(item.id),
    pays: paysFrom(shop, item),
  };
}

export interface Action {
  label: string;
  /** Toast text when it worked and the backend had nothing to say. */
  done: string;
  run: () => Promise<Outcome>;
  primary?: boolean;
  /** Hovering or pressing and holding shows it without keeping it (try-ons). */
  preview?: () => void;
}

/** The things to do with an item the player has. */
export function actionsOf(shop: ShopId, item: ShopItem, hooks: PanelHooks, backend: ShopBackend): Action[] {
  const out: Action[] = [];

  const equip =
    (on = true) =>
    () =>
      backend.equip(shop, item, on);
  const show = (): void => hooks.previewLook(backend.preview(shop, item));
  const tryIt = async (): Promise<Outcome> => {
    show();
    return done();
  };

  if (shop === "furniture") {
    const row = FURNITURE_SHOP_ROWS.find((r) => r.id === item.id);
    if (!row) return out;
    if (row.group === "Wallpaper") {
      out.push({
        label: "Put on my Office walls",
        primary: true,
        done: `${row.name} is up in your Office`,
        run: equip(),
      });
    } else if (row.group === "Floors") {
      out.push({
        label: "Lay it in my Office",
        primary: true,
        done: `${row.name} is down in your Office`,
        run: equip(),
      });
    } else if (row.group === "Desks") {
      // A desk is a setup you switch to, not a piece you put down.
      out.push({
        label: "Use this desk",
        primary: true,
        done: `Your ${item.name.toLowerCase()} setup is ready`,
        run: equip(),
      });
    } else if (COMPANY_GROUPS.has(row.group)) {
      out.push({
        label: "Put out in the company house",
        primary: true,
        done: `The ${item.name} is out`,
        run: equip(),
      });
    } else {
      out.push({
        label: "Place in my Office",
        primary: true,
        done: `Pick a tile in your Office for the ${item.name}`,
        run: equip(),
      });
    }
  } else if (shop === "clothes") {
    out.push({
      label: "Try on",
      preview: show,
      done: `Trying on ${item.name} (close the card to take it off)`,
      run: tryIt,
    });
    out.push({ label: "Wear", primary: true, done: `You are wearing ${item.name}`, run: equip() });
    // A free tee is what is left when an outfit comes off, so it has nothing to take off.
    if (backend.inUse(item.id) && !metaOf.get(item.id)?.free)
      out.push({ label: "Take off", done: `${item.name} is off`, run: equip(false) });
  } else if (shop === "barber") {
    out.push({ label: "Try it", preview: show, done: "Have a look in the mirror", run: tryIt });
    if (backend.owns(item.id))
      out.push({ label: "Apply", primary: true, done: `Done: ${item.name}`, run: equip() });
  } else if (item.id.startsWith("petwear.")) {
    out.push({ label: "Put on my pet", primary: true, done: "Your pet is dressed", run: equip() });
    out.push({ label: "Take off", done: "Gear off", run: equip(false) });
  } else if (item.id.startsWith("pet.")) {
    out.push({
      label: item.id.split(".").length === 3 ? "Use this look" : "Take it home",
      primary: true,
      done: "Your pet trots after you",
      run: equip(),
    });
  }
  return out;
}
