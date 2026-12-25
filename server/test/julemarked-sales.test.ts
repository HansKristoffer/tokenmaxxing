import { expect, test } from "bun:test";
import { town } from "../src/actors/town.ts";
import { setBalance, type Wallet } from "../src/town/coins.ts";
import { callFrom, fakeClient, townVars } from "./fake-actor.ts";
import { addUser, townDb } from "./memory-sql.ts";

/** `town` in this process, and a player with 1,000 coins inside the Christmas market, whose gate opens in winter only. */
async function atTheMarket() {
  const { sql } = await townDb();
  await addUser(sql, 1);
  await setBalance(sql, 1, 1000, Date.now());
  const vars = { ...(await townVars()), strictShops: new Set([1]) };
  const ctx = {
    ...callFrom({ kind: "user", userId: 1, via: "app" }, sql, vars),
    client: () => fakeClient({ world: { roomOfPlayer: async () => "julemarked" } }),
  };
  const { buy, openCases } = town.config.actions!;
  return {
    buy: (id: string): Promise<Wallet> => buy(ctx as never, id),
    openCases: (id: string): Promise<{ wallet: Wallet }> => openCases(ctx as never, id, 1),
  };
}

test("Nissens bod sells the Julemarked case inside the market, and no other", async () => {
  const { openCases } = await atTheMarket();
  expect((await openCases("julemarked")).wallet.balance).toBe(900);
  await expect(openCases("night-market")).rejects.toMatchObject({ code: "not_in_shop" });
});

test("the market's three coin stalls sell their goods inside it, and only theirs", async () => {
  const { buy } = await atTheMarket();
  expect((await buy("held.900")).balance).toBe(970);
  expect((await buy("furn.Ѫ")).balance).toBe(850);
  expect((await buy("pet.901")).balance).toBe(610);
  // Nothing the case gives, and nothing the other shops sell, is on a stall.
  await expect(buy("hat.800")).rejects.toMatchObject({ code: "not_for_sale" });
  await expect(buy("hat.1")).rejects.toMatchObject({ code: "not_in_shop" });
});
