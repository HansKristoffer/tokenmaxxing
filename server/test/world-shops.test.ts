import { describe, expect, test } from "bun:test";
import { julemarkedOn } from "@tokenmaxxing/core/december.ts";
import { JULE_GATE_DOOR } from "@tokenmaxxing/core/julemarked.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { SHOPKEEPERS } from "@tokenmaxxing/core/shopkeepers.ts";
import { SHOP_ROOM, SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import { outsideDoor, roomEntry, route } from "@tokenmaxxing/core/world.ts";
import { eventually } from "./eventually.ts";
import { admin, rich, signUp } from "./rivet.ts";
import { arrivedIn, connect, toShop, walk, walkToDoor } from "./world-client.ts";

describe("the shops", () => {
  test("the case leaderboard is readable only inside Natmarked, including with shop test shortcuts enabled", async () => {
    const u = await rich("caseboard", 1000);
    await expect(u.town.caseLeaderboard()).rejects.toMatchObject({ code: "not_in_shop" });
    const c = await toShop(u.token, "natmarked");
    await u.town.openCases("night-market", 1);
    expect(await u.town.caseLeaderboard()).toContainEqual({
      userId: u.userId,
      name: u.name,
      spent: 75,
      opened: 1,
      cases: { "night-market": 1 },
    });
    const last = c.events.snapshots.at(-1)!.players.find((p) => p.id === u.userId)!;
    await walk(c.conn, route(MAPS[SHOP_ROOM.natmarked], [last.x, last.y], SHOPS.natmarked.door)!);
    await expect(u.town.caseLeaderboard()).rejects.toMatchObject({ code: "not_in_shop" });
    await c.conn.dispose();
  });

  test("the Christmas market's case and goods are refused outside it", async () => {
    const u = await rich("jule", 1000);
    await admin().adminStrictShops(u.userId);
    await expect(u.town.openCases("julemarked", 1)).rejects.toMatchObject({ code: "not_in_shop" });
    for (const id of ["held.900", "hat.900", "pet.901", "furn.Ѫ"])
      await expect(u.town.buy(id)).rejects.toMatchObject({ code: "not_in_shop" });
  });

  // The gate takes you in only while the market is open (J-dag to 26 December). What the market sells, and for
  // how much, is checked all year in julemarked-sales.test.ts.
  test.skipIf(!julemarkedOn(Date.now()))("the gate leads into the market, where its goods sell", async () => {
    const u = await rich("stall", 1000);
    await admin().adminStrictShops(u.userId);
    const c = await connect(u.token);
    const steps = await walkToDoor(c, MAPS.town.find(JULE_GATE_DOOR)[1]!);
    expect(steps.at(-1)).toMatchObject({ room: "julemarked" });
    await arrivedIn(c, "julemarked");
    expect((await u.town.openCases("julemarked", 1)).wallet.balance).toBe(900);
    expect((await u.town.buy("held.900")).balance).toBe(870);
    await c.conn.dispose();
  });

  test("a storefront's door leads into the shop, where the shopkeeper minds the counter", async () => {
    const c = await toShop((await signUp("shop")).token, "pets");
    const snap = c.events.snapshots.at(-1)!;
    const wren = SHOPKEEPERS.find((k) => k.home?.room === SHOP_ROOM.pets)!;
    expect(wren.name).toBe("Wren");
    expect(snap.players.find((p) => p.id === wren.id)).toMatchObject({
      x: SHOPS.pets.keeper[0],
      y: SHOPS.pets.keeper[1],
    });
    await c.conn.dispose();
  });

  test("the shop is a public room: chat reaches those inside, not the street, and the exit leads back out", async () => {
    const one = await toShop((await signUp("shop")).token, "clothes");
    const two = await signUp("shop");
    const other = await connect(two.token);
    await one.conn.say("anyone in town?");
    await Bun.sleep(100);
    expect(other.events.chat.map((l) => l.text)).not.toContain("anyone in town?");
    await one.conn.say("nice hats");
    await eventually(() => expect(one.events.chat.map((l) => l.text)).toContain("nice hats"));
    expect(other.events.chat.map((l) => l.text)).not.toContain("nice hats");
    const entry = roomEntry(SHOP_ROOM.clothes);
    const out = await walk(
      one.conn,
      route(MAPS[SHOP_ROOM.clothes], [entry.x, entry.y], MAPS[SHOP_ROOM.clothes].find("x")[0]!)!,
    );
    expect(out.at(-1)).toEqual({ ...outsideDoor("clothes"), state: "idle" });
    await one.conn.dispose();
    await other.conn.dispose();
  });

  test("a stray drop in a shop is refused", async () => {
    const u = await rich("shop", 1000);
    await u.town.buy("hat.1");
    const c = await toShop(u.token, "pets");
    expect(await u.town.drop("hat.1")).toMatchObject({ notice: expect.stringContaining("shop floor") });
    expect(c.events.drops).toHaveLength(0);
    await c.conn.dispose();
  });

  test("buying is done in the shop that sells it: not in the street, not in another shop", async () => {
    const u = await rich("shop", 1000);
    // The test server sells anywhere; this player is held to the rule.
    await admin().adminStrictShops(u.userId);
    // Not in the world at all: nowhere to be buying from.
    await expect(u.town.buy("hat.1")).rejects.toMatchObject({ code: "not_in_shop" });
    const c = await toShop(u.token, "pets");
    // In the pet shop: a hat is Thread & Token's, furniture is Møbelhuset's.
    await expect(u.town.buy("hat.1")).rejects.toMatchObject({
      code: "not_in_shop",
      message: expect.stringContaining("Thread & Token"),
    });
    await expect(u.town.buy("furn.p")).rejects.toMatchObject({ code: "not_in_shop" });
    await expect(u.town.buyDesk("dual")).rejects.toMatchObject({ code: "not_in_shop" });
    await expect(u.town.buyDecor("wall", "nyhavn")).rejects.toMatchObject({ code: "not_in_shop" });
    expect((await u.town.wallet()).owned).not.toContain("hat.1");
    // Here a pet is sold.
    expect((await u.town.buy("pet.2")).owned).toContain("pet.2");
    await c.conn.dispose();
  });

  test("outside every shop nothing is sold", async () => {
    const u = await rich("shop", 1000);
    await admin().adminStrictShops(u.userId);
    const c = await connect(u.token);
    await expect(u.town.buy("pet.2")).rejects.toMatchObject({ code: "not_in_shop" });
    await expect(u.town.buyPiece("furn.ρ")).rejects.toMatchObject({ code: "not_in_shop" });
    await expect(u.town.buy("furn.p")).rejects.toMatchObject({
      message: expect.stringContaining("Møbelhuset"),
    });
    await c.conn.dispose();
  });
});
