import { expect, test } from "bun:test";
import type { Look } from "@tokenmaxxing/core/world.ts";
import type { Me, Wallet } from "@tokenmaxxing/server/registry";
import type { ShopItem } from "../src/render3d/shops/catalog.ts";
import { createGameBackend, type GameNet } from "../src/render3d/shops/gameBackend.ts";
import { BARE_LOOK } from "./support.ts";

const wallet = (balance: number, owned: string[] = []): Wallet => ({
  balance,
  today: 0,
  streak: 1,
  launches: [],
  green: 0,
  owned,
  items: owned.length,
  bag: owned.map((item) => ({ item, count: 1 })),
  quests: [],
  trading: false,
});
const item = (id: string, price = 100): ShopItem => ({ id, name: id, price, preview: () => null as never });
const err = (code: string, message: string) => Object.assign(new Error(message), { code });

function setup(
  opts: {
    balance?: number;
    owned?: string[];
    company?: { wallet: number; stored?: { item: string; count: number }[] } | null;
    level?: number;
    /** Whether a placement can start where the player is. */
    canPlace?: boolean;
  } = {},
) {
  let w = wallet(opts.balance ?? 500, opts.owned);
  // What the server holds; the store's copy moves ahead of it while a call is out.
  let server = w;
  let me = {
    userId: 1,
    name: "me",
    look: BARE_LOOK,
    company: opts.company === undefined ? null : { id: 7, wallet: 0, stored: [], ...opts.company },
    application: null,
  } as Me;
  const calls: string[] = [];
  const preview: (Look | null)[] = [];
  let reject: Error | null = null;
  let offline = false;
  const take = () => {
    if (reject) throw reject;
  };
  const net: GameNet = {
    buy: async (id) => {
      calls.push(`buy ${id}`);
      take();
      server = wallet(server.balance - 100, [...server.owned, id]);
      return server;
    },
    buyDecor: async (k, id) => {
      calls.push(`buyDecor ${k} ${id}`);
      take();
      server = wallet(server.balance - 60, server.owned);
      return server;
    },
    setDecor: async (k, id) => {
      calls.push(`setDecor ${k} ${id}`);
      take();
    },
    buyDesk: async (id) => {
      calls.push(`buyDesk ${id}`);
      take();
      server = wallet(server.balance - 120, server.owned);
      return server;
    },
    setDesk: async (id) => void calls.push(`setDesk ${id}`),
    buyPiece: async (id) => {
      calls.push(`buyPiece ${id}`);
      take();
      const company = { ...(me.company as object), wallet: 0 } as never;
      return { notice: "Bought it.", company };
    },
    setLook: async (l) => {
      calls.push(`setLook ${JSON.stringify([l.outfit, l.pet, l.petVariant, l.petwear])}`);
      take();
    },
    decorOwned: async () => ["wall.plain", "floor.boards"],
    deskOwned: async () => ({ owned: ["laptop"], using: "laptop" }),
    decorNow: async () => ({ wall: "nyhavn", floor: null }),
    refreshMe: async () => {
      if (offline) throw new Error("offline");
    },
    refreshWallet: async () => {},
  };
  const b = createGameBackend({
    net,
    world: {
      previewLook: (l) => void preview.push(l as Look | null),
      renderStyle: () => ({ style: "voxel", pixelSize: 1, night: false }),
      startPlacement: (id, company) => {
        calls.push(`place ${id}${company ? " for the company" : ""}`);
        return opts.canPlace ?? true;
      },
    },
    store: {
      me: () => me,
      wallet: () => w,
      level: () => opts.level ?? 5,
      setWallet: (x) => {
        w = x;
      },
      setMe: (x) => {
        me = x;
      },
      subscribe: () => () => {},
    },
  });
  return {
    b,
    calls,
    preview,
    wallet: () => w,
    me: () => me,
    setMe: (next: Me) => {
      me = next;
    },
    dropLine: () => {
      offline = true;
    },
    reject: (e: Error | null) => {
      reject = e;
    },
  };
}

test("buying spends coins, owns it and puts it on", async () => {
  const t = setup();
  const r = await t.b.buy(item("outfit.9", 100));
  expect(r.ok).toBe(true);
  expect(t.calls).toEqual(["buy outfit.9", "setLook [9,0,0,0]"]);
  expect(t.wallet().balance).toBe(400);
  expect(t.b.owns("outfit.9")).toBe(true);
  expect(t.me().look.outfit).toBe(9);
});

test("a refusal puts the coins back and says why", async () => {
  const t = setup();
  t.reject(err("too_poor", "Not enough coins: it costs 100."));
  const r = await t.b.buy(item("outfit.9"));
  expect(r).toEqual({ ok: false, message: "Not enough coins: it costs 100." });
  expect(t.wallet().balance).toBe(500);
  expect(t.b.owns("outfit.9")).toBe(false);
});

test("short of coins, owned, locked and companyless never reach the server", async () => {
  const no = (message: string) => ({ ok: false as const, message });
  const poor = setup({ balance: 50 });
  expect(await poor.b.buy(item("outfit.9"))).toEqual(no("Not enough coins yet: you need 🪙 50 more."));
  const has = setup({ owned: ["outfit.9"] });
  expect(await has.b.buy(item("outfit.9"))).toEqual(no("You have that already."));
  expect(await has.b.buy(item("outfit.12", 0))).toEqual(no("That one is earned at a level, not bought."));
  expect(await has.b.buy(item("pet.2.black", 0))).toEqual(no("That one comes free."));
  const solo = setup();
  expect(await solo.b.buy(item("furn.ε", 35))).toEqual(
    no("Join a company first: its furniture is paid from the company wallet."),
  );
  const broke = setup({ company: { wallet: 10 } });
  expect(await broke.b.buy(item("furn.ε", 35))).toEqual(no("The company wallet can't cover that yet."));
  for (const t of [poor, has, solo, broke]) expect(t.calls).toEqual([]);
});

test("company furniture is paid from the company wallet", async () => {
  const t = setup({ company: { wallet: 100 } });
  const r = await t.b.buy(item("furn.ε", 35));
  expect(r).toEqual({ ok: true, message: "Bought it." });
  expect(t.calls).toEqual(["buyPiece furn.ε"]);
  expect(t.wallet().balance).toBe(500);
  expect(t.b.companyCoins()).toBe(0);
});

test("a pet's variations are free to the holder and set through the look", async () => {
  const t = setup({ owned: ["pet.2"] });
  expect(t.b.owns("pet.2.tuxedo")).toBe(true);
  expect(t.b.owns("pet.3.husky")).toBe(false);
  const r = await t.b.equip(item("pet.2.tuxedo", 0));
  expect(r.ok).toBe(true);
  expect(t.calls).toEqual(["setLook [0,2,2,0]"]);
  expect(t.b.inUse("pet.2.tuxedo")).toBe(true);
  expect(await t.b.equip(item("pet.3.husky", 0))).toEqual({
    ok: false,
    message: "Buy that first.",
  });
});

test("a look the server refuses rolls back on the avatar and in the store", async () => {
  const t = setup({ owned: ["outfit.9"] });
  t.reject(err("not_owned", "You don't have one in your bag."));
  const r = await t.b.equip(item("outfit.9"));
  expect(r).toEqual({ ok: false, message: "You don't have one in your bag." });
  expect(t.me().look.outfit).toBe(0);
  expect(t.preview.at(-1)).toBeNull();
});

test("decor and desks are bought, then used", async () => {
  const t = setup({ level: 12 });
  await t.b.refresh();
  expect(t.b.owns("decor.wall.plain")).toBe(true);
  expect(t.b.owns("decor.wall.hygge")).toBe(false);
  expect((await t.b.buy(item("decor.wall.hygge", 40))).ok).toBe(true);
  expect(t.calls).toEqual(["buyDecor wall hygge", "setDecor wall hygge"]);
  expect(t.b.inUse("decor.wall.hygge")).toBe(true);
  expect((await t.b.buy(item("desk.triple", 120))).ok).toBe(true);
  expect(t.calls.slice(2)).toEqual(["buyDesk triple", "setDesk triple"]);
  expect(t.b.inUse("desk.triple")).toBe(true);
  await t.b.equip(item("decor.wall.plain", 0));
  expect(t.calls.at(-1)).toBe("setDecor wall null");
});

test("the wallpaper on my Office is the one in use, and stays so when the server refuses another", async () => {
  const t = setup();
  await t.b.refresh();
  expect(t.b.inUse("decor.wall.nyhavn")).toBe(true);
  expect(t.b.inUse("decor.wall.plain")).toBe(false);
  expect(t.b.inUse("decor.floor.boards")).toBe(true);
  t.reject(err("offline", "No answer."));
  expect((await t.b.equip(item("decor.wall.plain", 0))).ok).toBe(false);
  expect(t.b.inUse("decor.wall.nyhavn")).toBe(true);
});

test("furniture waits to be placed, and is put down by the placement mode", async () => {
  const t = setup();
  expect(await t.b.equip(item("furn.p", 20))).toMatchObject({ ok: false });
  await t.b.buy(item("furn.p", 20));
  expect(t.b.count("furn.p")).toBe(1);
  expect(t.b.stackable("furn.p")).toBe(true);
  expect(await t.b.equip(item("furn.p", 20))).toEqual({ ok: true, message: "Pick a tile in your Office" });
  expect(t.calls).toEqual(["buy furn.p", "place furn.p"]);
});

test("a company piece that cannot be put out from here says where to go", async () => {
  const company = { wallet: 0, stored: [{ item: "furn.ε", count: 1 }] };
  const t = setup({ company, canPlace: false });
  expect(await t.b.equip(item("furn.ε", 35))).toEqual({
    ok: false,
    message: "Put it out from your building.",
  });
  expect(t.calls).toEqual(["place furn.ε for the company"]);
});

test("a pet worn in another look is the one in use", () => {
  const t = setup({ owned: ["pet.2"] });
  t.setMe({ ...t.me(), look: { ...BARE_LOOK, pet: 2, petVariant: 2 } });
  expect([t.b.inUse("pet.2"), t.b.inUse("pet.2.tuxedo"), t.b.inUse("pet.2.black")]).toEqual([
    true,
    true,
    false,
  ]);
});

test("a saved look stays on when the re-read after it fails", async () => {
  const t = setup({ owned: ["outfit.9"] });
  t.dropLine();
  expect((await t.b.equip(item("outfit.9"))).ok).toBe(true);
  expect(t.me().look.outfit).toBe(9);
});

test("a refused buy leaves what else changed meanwhile alone", async () => {
  const t = setup();
  t.reject(err("too_poor", "Not enough coins yet."));
  const buying = t.b.buy(item("outfit.9"));
  t.setMe({ ...t.me(), name: "renamed" });
  expect((await buying).ok).toBe(false);
  expect(t.me().name).toBe("renamed");
});

test("a company's own people get its merch free", async () => {
  const tee = item("merch.7.tee", 120);
  expect(setup().b.priceOf(tee)).toBe(120);
  const staff = setup({ balance: 0, company: { wallet: 0 } });
  expect(staff.b.priceOf(tee)).toBe(0);
  expect(await staff.b.buy(tee)).toEqual({ ok: true, message: "merch.7.tee is yours" });
});
