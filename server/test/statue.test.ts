import { afterEach, expect, mock, test } from "bun:test";
import { LMARENA_ROWS, RANKING } from "@tokenmaxxing/core/statue.ts";
import { readLeader } from "../src/statue.ts";
import { stubFetch } from "./stub-fetch.ts";

const rows = {
  rows: [
    {
      row: {
        model_name: "Gemini 4 Argon (High)",
        organization: "google",
        rating: 1525.7,
        rank: 1,
        category: "overall",
        leaderboard_publish_date: "2026-10-22",
      },
    },
  ],
};
afterEach(() => mock.restore());

test("reads the #1 off LMArena's rows", async () => {
  stubFetch((url) => (url === LMARENA_ROWS ? rows : new Error(`unexpected ${url}`)));
  expect(await readLeader()).toEqual({
    model: "Gemini 4 Argon (High)",
    org: "google",
    ranking: RANKING,
    score: 1525.7,
    asOf: "2026-10-22",
  });
  stubFetch(() => ({ error: "temporary internal issue" }));
  expect(await readLeader()).toBeNull();
});
