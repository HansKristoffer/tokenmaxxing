import { expect, test } from "bun:test";
import { IDLE_MS, MIN_PLAYERS, WAIT_MS } from "@tokenmaxxing/core/tournament.ts";
import { town } from "../src/actors/town.ts";
import { callFrom, fakeClient, townVars } from "./fake-actor.ts";
import { addUser, townDb } from "./memory-sql.ts";

test("the town hears a bracket start or be called off, even when the sign-up that found it is refused", async () => {
  const { sql } = await townDb();
  for (let id = 1; id <= MIN_PLAYERS + 1; id++) await addUser(sql, id);
  const said: string[] = [];
  const client = fakeClient({ world: { announceTown: async (line: string) => void said.push(line) } });
  const vars = await townVars();
  const as = (userId: number) =>
    ({ ...callFrom({ kind: "user", userId, via: "token" }, sql, vars), client: () => client }) as never;
  const { tournamentOpen, tournamentJoin } = town.config.actions!;

  await tournamentOpen(as(1), "spr", 8);
  for (let id = 2; id <= MIN_PLAYERS; id++) await tournamentJoin(as(id), true);
  await sql.execute("UPDATE tournaments SET created_at = created_at - ?", WAIT_MS);
  said.length = 0;
  await expect(tournamentJoin(as(MIN_PLAYERS + 1), true)).rejects.toThrow("No bracket is taking names");
  expect(said).toEqual([expect.stringContaining("tournament is on in the basement")]);

  await sql.execute("UPDATE tournaments SET updated_at = updated_at - ?", IDLE_MS + 60_000);
  said.length = 0;
  await expect(tournamentJoin(as(1), true)).rejects.toThrow("No bracket is taking names");
  expect(said).toEqual([expect.stringContaining("was called off")]);
});
