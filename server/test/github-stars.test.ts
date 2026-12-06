import { afterEach, expect, mock, test } from "bun:test";
import { STARS_API } from "@tokenmaxxing/core/stars.ts";
import { fetchStars } from "../src/github-stars.ts";
import { stubFetch } from "./stub-fetch.ts";

afterEach(() => {
  mock.restore();
  delete process.env.GITHUB_TOKEN;
});

test("reads stargazers_count from the repo, with the token when there is one", async () => {
  const asked = stubFetch(() => ({ stargazers_count: 412 }));
  expect(await fetchStars()).toBe(412);
  process.env.GITHUB_TOKEN = "ghp_x";
  expect(await fetchStars()).toBe(412);
  const calls = asked.mock.calls as unknown as [string, { headers: Record<string, string> }][];
  expect(calls.map(([url]) => url)).toEqual([STARS_API, STARS_API]);
  expect(calls[0]![1].headers.authorization).toBeUndefined();
  expect(calls[1]![1].headers.authorization).toBe("Bearer ghp_x");
  stubFetch(() => ({ message: "Not Found" }));
  expect(await fetchStars()).toBeNull();
});
