/**
 * The money and keepsakes side of the shops, as the buy panel (`shopPanel.ts`) and the item actions
 * (`shopActions.ts`) see it (`ShopBackend`), and the real game's one. Every write answers with an `Outcome` and never
 * throws, so the panel can toast a refusal and roll back. Coins, the bag, the look and the company wallet are the
 * server's, read from the HUD store; a purchase makes the same calls the Shop page, the Decorate and Desk panels and
 * the company shop make (`town.buy`, `buyDecor`, `buyDesk`, `buyPiece`, `setLook`, `setDecor`, `setDesk`). The UI is
 * optimistic: coins and ownership move at once and are put back, with the server's own words, if it refuses.
 * Everything outside (the connection, the store, the renderer) comes in through `GameDeps`, so it runs in tests.
 */
import { offSeason } from "@tokenmaxxing/core/costumes.ts";
import { DECORS } from "@tokenmaxxing/core/decor.ts";
import { itemById, type MerchKind, merchPrice } from "@tokenmaxxing/core/shop.ts";
import type { Look } from "@tokenmaxxing/core/world.ts";
import type { Me, MyCompany, Wallet } from "@tokenmaxxing/server/registry";
import type { Look2D } from "../people/gear3d.ts";
import { done, equipOf, fail, failOf, lookWith, type Outcome, purchaseOf, wornIn } from "./purchase.ts";
import type { ShopItem } from "./types.ts";
import type { ShopWorld } from "./world.ts";

export interface ShopBackend {
  /** My coins. */
  coins(): number;
  /** The company wallet, or null when there is none to spend (no company). */
  companyCoins(): number | null;
  level(): number;
  /** I hold it, or its parent does (a pet's variation), or it is mine to use (decor, a desk). */
  owns(id: string): boolean;
  /** How many I hold that can be put down: furniture in the bag, company pieces in the storeroom. */
  count(id: string): number;
  /** Another can be bought while I hold one (furniture). */
  stackable(id: string): boolean;
  /** It is on me, my pet, my walls or my desk right now. */
  inUse(id: string): boolean;
  /** What `item` costs me: merch is free to its company's own staff. */
  priceOf(item: ShopItem): number;
  /** Pays for `item` and, for what has a use, puts it to use. Coins go down at once and back if refused. */
  buy(item: ShopItem): Promise<Outcome>;
  /** The look `item` would give me (for the fitting room and the barber's mirror), or null if it changes none. */
  preview(item: ShopItem): Look2D | null;
  /** Makes use of an item I have: wear, apply, adopt, put on the walls, place in the Office. */
  equip(item: ShopItem, on?: boolean): Promise<Outcome>;
  /** Reloads what the server knows (owned decor, desks, the wallet); the panel calls it when it opens. */
  refresh(): Promise<void>;
  /** `f` runs when coins, ownership or the look change; returns the unsubscribe. */
  onChange(f: () => void): () => void;
}

/** The server calls the shops use (the `town` connection's, by the same names). */
export interface GameNet {
  buy(id: string): Promise<Wallet>;
  buyDecor(kind: string, id: string): Promise<Wallet>;
  setDecor(kind: string, id: string | null): Promise<void>;
  buyDesk(id: string): Promise<Wallet>;
  setDesk(id: string): Promise<void>;
  buyPiece(id: string): Promise<{ notice: string; company: MyCompany }>;
  setLook(look: Look): Promise<void>;
  decorOwned(): Promise<string[]>;
  deskOwned(): Promise<{ owned: string[]; using: string }>;
  /** The wallpaper and floor my Office has on: null for the plain ones. */
  decorNow(): Promise<{ wall: string | null; floor: string | null }>;
  refreshMe(): Promise<void>;
  refreshWallet(): Promise<void>;
}

/** The HUD store, as far as the shops read and write it. */
export interface GameStore {
  me(): Me | null;
  wallet(): Wallet | null;
  level(): number;
  setWallet(w: Wallet): void;
  setMe(me: Me): void;
  subscribe(f: () => void): () => void;
}

export interface GameDeps {
  net: GameNet;
  store: GameStore;
  world: ShopWorld;
}

const PLAIN = { wall: DECORS.wall[0]!.id, floor: DECORS.floor[0]!.id };
const isFurniture = (id: string) => itemById(id)?.slot === "furniture";

/** The reason the shop gives for an item the player cannot buy: where it is earned, or why it is not for sale. */
function unsoldMessage(item: ShopItem, why: string): string {
  if (why === "level") return "That one is earned at a level, not bought.";
  if (why === "case") return "That one only comes out of a case.";
  if (why === "loot") return "That one drops in the raid.";
  if (why === "edition") return "Only the traveling merchant sells that.";
  if (why === "season") return offSeason(itemById(item.id)!.holiday!);
  return "That one is earned, not bought.";
}

export function createGameBackend({ net, store, world }: GameDeps): ShopBackend {
  let decorOwned = new Set<string>();
  let decorOn: { wall: string | null; floor: string | null } = { wall: null, floor: null };
  let desks = { owned: new Set<string>(["laptop"]), using: "laptop" };
  const listeners = new Set<() => void>();
  let unsub: (() => void) | null = null;
  const changed = () => {
    for (const f of listeners) f();
  };

  const owned = (): readonly string[] => store.wallet()?.owned ?? [];
  const look = (): Look => store.me()?.look as Look;

  /** What the server says I have: decor and desks in their own lists (a level gives some), the rest in the bag. */
  const owns = (id: string): boolean => {
    const p = purchaseOf(id);
    if (p.kind === "free") return true;
    if (p.kind === "piece") return false;
    const eq = equipOf(id);
    if (eq.kind === "decor") return decorOwned.has(`${eq.decor}.${eq.id}`);
    if (eq.kind === "desk") return desks.owned.has(eq.id);
    return owned().includes(p.kind === "variant" ? `pet.${p.pet}` : id);
  };

  const count = (id: string): number => {
    const p = purchaseOf(id);
    if (p.kind === "piece") return store.me()?.company?.stored.find((s) => s.item === id)?.count ?? 0;
    if (isFurniture(id)) return store.wallet()?.bag.find((r) => r.item === id)?.count ?? 0;
    return owns(id) ? 1 : 0;
  };

  const stackable = (id: string): boolean => purchaseOf(id).kind === "piece" || isFurniture(id);

  const inUse = (id: string): boolean => {
    const eq = equipOf(id);
    if (eq.kind === "decor") return (decorOn[eq.decor] ?? PLAIN[eq.decor]) === eq.id;
    if (eq.kind === "desk") return desks.using === eq.id;
    const l = store.me()?.look;
    return l ? wornIn(l, id) : false;
  };

  /**
   * Writes `next` as my look: on the avatar and in the HUD at once, to the server. The old look comes back if
   * the server refuses.
   */
  async function commitLook(next: Look): Promise<Outcome> {
    const me = store.me();
    if (!me) return fail("Not signed in yet.");
    store.setMe({ ...me, look: next });
    world.previewLook(next);
    try {
      await net.setLook(next);
    } catch (err) {
      store.setMe(me);
      world.previewLook(null);
      return failOf(err);
    }
    // Saved. A failed re-read changes nothing about that, and the next one catches up.
    await net.refreshMe().catch(() => {});
    return done();
  }

  async function applyDecorTo(kind: "wall" | "floor", id: string): Promise<Outcome> {
    const before = decorOn[kind];
    decorOn = { ...decorOn, [kind]: id };
    changed();
    try {
      await net.setDecor(kind, id === PLAIN[kind] ? null : id);
      return done();
    } catch (err) {
      decorOn = { ...decorOn, [kind]: before };
      changed();
      return failOf(err);
    }
  }

  async function applyDeskTo(id: string): Promise<Outcome> {
    const before = desks.using;
    desks = { ...desks, using: id };
    changed();
    try {
      await net.setDesk(id);
      return done();
    } catch (err) {
      desks = { ...desks, using: before };
      changed();
      return failOf(err);
    }
  }

  function place(id: string): Outcome {
    if (count(id) < 1) return fail("You have none to put down: buy one first.");
    const company = purchaseOf(id).kind === "piece";
    if (!world.startPlacement(id, company))
      return fail(company ? "Put it out from your building." : "Not signed in yet.");
    return done(`Pick a tile in your ${company ? "building" : "Office"}`);
  }

  /** Re-reads what the server holds. One failed read keeps its list as it was; the others still land. */
  async function refresh(): Promise<void> {
    const got = await Promise.allSettled([
      net.decorOwned(),
      net.deskOwned(),
      net.decorNow(),
      net.refreshWallet(),
      net.refreshMe(),
    ]);
    const [decor, desk, on] = got;
    if (decor.status === "fulfilled") decorOwned = new Set(decor.value);
    if (desk.status === "fulfilled") desks = { owned: new Set(desk.value.owned), using: desk.value.using };
    if (on.status === "fulfilled") decorOn = on.value;
    changed();
  }

  /** Merch is priced by its kind, and cheaper for the company's own staff. */
  const priceOf = (item: ShopItem): number => {
    const p = purchaseOf(item.id);
    if (p.kind !== "merch") return item.price;
    return merchPrice(item.id.split(".")[2] as MerchKind, store.me()?.company?.id === p.companyId);
  };

  async function buy(item: ShopItem): Promise<Outcome> {
    const p = purchaseOf(item.id);
    const me = store.me();
    const w = store.wallet();
    if (!me || !w) return fail("Not signed in yet.");

    switch (p.kind) {
      case "unsold":
        return fail(unsoldMessage(item, p.why));
      case "unknown":
        return fail("That one is not in this town's shop.");
      case "free":
      case "variant":
        return fail("That one comes free.");
      default:
    }
    if (!stackable(item.id) && owns(item.id)) return fail("You have that already.");

    const price = priceOf(item);

    const company = me.company;
    if (p.kind === "piece") {
      if (!company) return fail("Join a company first: its furniture is paid from the company wallet.");
      if (company.wallet < price) return fail("The company wallet can't cover that yet.");
    } else if (w.balance < price) {
      return fail(`Not enough coins yet: you need 🪙 ${price - w.balance} more.`);
    }

    // Optimistic: spend now, put it back if the server says no.
    const before = { wallet: w, me };
    if (p.kind === "piece") {
      store.setMe({ ...me, company: { ...company!, wallet: company!.wallet - price } });
    } else {
      const nextOwned = stackable(item.id) ? w.owned : [...w.owned, item.id];
      store.setWallet({ ...w, balance: w.balance - price, owned: nextOwned });
    }

    try {
      switch (p.kind) {
        case "item":
        case "merch":
          store.setWallet(await net.buy(p.id));
          break;
        case "decor":
          store.setWallet(await net.buyDecor(p.decor, p.id));
          decorOwned.add(`${p.decor}.${p.id}`);
          break;
        case "desk":
          store.setWallet(await net.buyDesk(p.id));
          desks.owned.add(p.id);
          break;
        case "piece": {
          const r = await net.buyPiece(p.id);
          store.setMe({ ...store.me()!, company: r.company });
          changed();
          return done(r.notice);
        }
        default:
      }
    } catch (err) {
      // Only what was spent from: the other may have been read again meanwhile.
      if (p.kind === "piece") store.setMe(before.me);
      else store.setWallet(before.wallet);
      return failOf(err);
    }

    // What was bought goes on, as on the Shop page: the first one worn, a piece of furniture waits to be placed.
    const eq = equipOf(item.id);
    let used: Outcome = done();
    if (eq.kind === "decor") used = await applyDecorTo(eq.decor, eq.id);
    else if (eq.kind === "desk") used = await applyDeskTo(eq.id);
    else if (eq.kind === "wear") used = await commitLook(lookWith(look(), eq));
    changed();

    if (!used.ok) return done(`Bought ${item.name}, but ${used.message}`);
    return done(price > 0 ? `Bought ${item.name} for 🪙 ${price}` : `${item.name} is yours`);
  }

  async function equip(item: ShopItem, on = true): Promise<Outcome> {
    const eq = equipOf(item.id);
    const p = purchaseOf(item.id);
    if (!owns(item.id) && eq.kind !== "none" && p.kind !== "piece")
      return fail(p.kind === "unsold" ? "You haven't earned that yet." : "Buy that first.");
    switch (eq.kind) {
      case "decor":
        return applyDecorTo(eq.decor, eq.id);
      case "desk":
        return applyDeskTo(eq.id);
      case "place":
        return place(item.id);
      case "none":
        return fail("That one is not in this town's shop.");
      default: {
        if (!store.me()) return fail("Not signed in yet.");
        return commitLook(lookWith(look(), eq, on));
      }
    }
  }

  return {
    coins: () => store.wallet()?.balance ?? 0,
    companyCoins: () => store.me()?.company?.wallet ?? null,
    level: () => store.level(),
    owns,
    count,
    stackable,
    inUse,
    priceOf,
    buy,
    preview(item) {
      const eq = equipOf(item.id);
      const changesLook = eq.kind === "wear" || eq.kind === "restyle" || eq.kind === "pet";
      return changesLook ? lookWith(look(), eq) : null;
    },
    equip,
    refresh,
    onChange(f) {
      listeners.add(f);
      unsub ??= store.subscribe(changed);
      return () => {
        listeners.delete(f);
        if (listeners.size === 0) {
          unsub?.();
          unsub = null;
        }
      };
    },
  };
}
