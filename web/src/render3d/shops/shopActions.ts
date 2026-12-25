/**
 * What an item in any of the shops means to the player: how it is gated (level, boss drop, price),
 * whether they have it, and what they can do with it (place it, apply it, try it on, wear it, adopt it).
 * The buy panel (`shopPanel.ts`) shows this; `PanelHooks` is what it needs of the world.
 */
import { type Rarity, rarityOf } from "@tokenmaxxing/core/rarity.ts";
import { itemById } from "@tokenmaxxing/core/shop.ts";
import { SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import type { ShopId, ShopItem } from "./catalog.ts";
import { metaOf } from "./clothes-items.ts";
import { FACE_ROWS, HAIR_ROWS, SKIN_ROWS, STYLE_ROWS } from "./data/barber.ts";
import { FURNITURE_SHOP_ROWS } from "./data/furniture.ts";
import { CATALOG_PETS } from "./data/pets.ts";
import type { ShopBackend } from "./gameBackend.ts";
import { done, type Outcome, purchaseOf } from "./purchase.ts";
import type { ShopWorld } from "./world.ts";

/** What the buy panel needs of the world: showing a look for now, and the render style of its 3D preview. */
export type PanelHooks = Pick<ShopWorld, "previewLook" | "renderStyle">;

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
  rarity?: Rarity;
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

/** The shops' own lines: the showroom's shorter ones, and those for what core has none for. */
const BLURBS = new Map(
  [...FURNITURE_SHOP_ROWS, ...STYLE_ROWS, ...HAIR_ROWS, ...SKIN_ROWS, ...FACE_ROWS].map((r) => [
    r.id,
    r.blurb,
  ]),
);

/** Company furniture and the posters are paid from the company wallet. */
const isPiece = (item: ShopItem): boolean => purchaseOf(item.id).kind === "piece";

type Described = Pick<ItemInfo, "rarity" | "blurb" | "gate"> & { have?: boolean };

/** A look for a pet: the server holds no variation, holding the pet (`setLook` checks it) unlocks every look. */
function describeLook(item: ShopItem, backend: ShopBackend): Described {
  const parent = petOf(item.id);
  if (parent && backend.owns(parent.id))
    return { gate: { kind: "free" }, blurb: "A look for your pet.", have: true };
  return {
    gate: { kind: "needs", what: parent?.name ?? "the pet" },
    have: false,
    blurb: "A look for a pet you already have.",
  };
}

function describe(shop: ShopId, item: ShopItem, backend: ShopBackend): Described {
  if (purchaseOf(item.id).kind === "variant") return describeLook(item, backend);

  // Decor, desks and the free looks are no items of core's; the clothes shop gives its free tees a rarity.
  const it = itemById(item.id);
  let rarity = metaOf.get(item.id)?.rarity;
  if (it) rarity = it.slot === "furniture" ? undefined : rarityOf(it);
  const blurb = BLURBS.get(item.id) || it?.blurb;
  const gated = (gate: Gate): Described => ({ rarity, blurb, gate });

  const { level, price } = item;
  if (it?.earned) return gated({ kind: "feat", how: it.earned });
  if (it?.loot) return gated({ kind: "boss", boss: pretty(it.loot.boss) });
  if (level !== undefined && backend.level() >= level) return gated({ kind: "earned", level });
  // A desk with a price can be bought before its level; everything else with a level is only ever given.
  if (level !== undefined && price <= 0) return gated({ kind: "level", level });
  if (price <= 0) return gated({ kind: "free" });
  // The barber's own goods are all free: the faces are bought at the clothes shop (`shopOf`).
  if (shop === "barber") return gated({ kind: "elsewhere", price, seller: SHOPS.clothes.name });
  return gated({
    kind: "price",
    price: backend.priceOf(item),
    ...(level !== undefined && { freeAt: level }),
  });
}

export function infoOf(shop: ShopId, item: ShopItem, backend: ShopBackend): ItemInfo {
  const d = describe(shop, item, backend);
  const g = d.gate;
  const count = backend.count(item.id);
  const again = backend.stackable(item.id);

  // A stackable item is held when any are; a one-off when it is free, earned or owned.
  const heldOnce = g.kind === "free" || g.kind === "earned" || backend.owns(item.id);
  const have = d.have ?? (again ? count > 0 : heldOnce);

  return {
    group: item.group ?? "",
    rarity: d.rarity,
    blurb: d.blurb,
    gate: g,
    have,
    again: again && g.kind === "price",
    count,
    inUse: backend.inUse(item.id),
    pays: isPiece(item) ? "company" : "me",
  };
}

export interface Action {
  label: string;
  /** Toast text when it worked and the backend had nothing to say. */
  done: string;
  run: () => Promise<Outcome>;
  primary?: boolean;
}

/** The things to do with an item the player has. */
export function actionsOf(shop: ShopId, item: ShopItem, hooks: PanelHooks, backend: ShopBackend): Action[] {
  const out: Action[] = [];

  const equip =
    (on = true) =>
    () =>
      backend.equip(item, on);
  const tryIt = async (): Promise<Outcome> => {
    hooks.previewLook(backend.preview(item));
    return done();
  };

  if (shop === "furniture") {
    if (item.group === "Wallpaper") {
      out.push({
        label: "Put on my Office walls",
        primary: true,
        done: `${item.name} is up in your Office`,
        run: equip(),
      });
    } else if (item.group === "Floors") {
      out.push({
        label: "Lay it in my Office",
        primary: true,
        done: `${item.name} is down in your Office`,
        run: equip(),
      });
    } else if (item.group === "Desks") {
      // A desk is a setup you switch to, not a piece you put down.
      out.push({
        label: "Use this desk",
        primary: true,
        done: `Your ${item.name.toLowerCase()} setup is ready`,
        run: equip(),
      });
    } else if (isPiece(item)) {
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
      done: `Trying on ${item.name} (close the card to take it off)`,
      run: tryIt,
    });
    out.push({ label: "Wear", primary: true, done: `You are wearing ${item.name}`, run: equip() });
    // A free tee is what is left when an outfit comes off, so it has nothing to take off.
    if (backend.inUse(item.id) && purchaseOf(item.id).kind !== "free")
      out.push({ label: "Take off", done: `${item.name} is off`, run: equip(false) });
  } else if (shop === "barber") {
    out.push({ label: "Try it", done: "Have a look in the mirror", run: tryIt });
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
