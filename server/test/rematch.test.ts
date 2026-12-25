import { expect, test } from "bun:test";
import type { Lobby } from "@tokenmaxxing/core/games/wire.ts";
import { arcade } from "../src/actors/arcade.ts";
import { callFrom, fakeClient, unsaved } from "./fake-actor.ts";

test("a rematch whose match can't start is a table like any other: leaving it gives both stakes back", async () => {
  const live = {
    id: 1,
    game: "spr",
    players: [1, 2],
    stake: 10,
    split: "all",
    options: {},
    startedAt: Date.now(),
    betsCloseAt: 0,
    bets: [],
    outcome: { places: [[1], [2]] },
    endedAt: Date.now(),
    rematch: [2],
  };
  const state = { nextId: 2, tables: {}, matches: { 1: live }, names: { 1: "ada", 2: "bo" } };
  const held: string[] = [];
  const refunded: string[] = [];
  const town = {
    hold: async (ref: string) => void held.push(ref),
    refund: async (ref: string) => void refunded.push(ref),
  };
  const client = {
    ...fakeClient({ town, world: { notify: async () => {} } }),
    match: { create: () => Promise.reject(new Error("engine timeout")) },
  };
  const ctx = {
    ...callFrom({ kind: "user", userId: 1, via: "token" }, undefined, { state, kept: unsaved }),
    conns: new Map(),
    client: () => client,
  } as never;
  const { rematch, lobby, leave } = arcade.config.actions!;

  await expect(rematch(ctx, 1)).rejects.toThrow("engine timeout");
  expect(held).toEqual(["table:2"]);
  expect(((await lobby(ctx)) as Lobby).me.table).toBe(2);
  await leave(ctx, 2);
  expect(refunded).toEqual(["table:2"]);
});
