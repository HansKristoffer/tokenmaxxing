import { afterEach, expect, mock, spyOn, test } from "bun:test";
import type { Launch } from "@tokenmaxxing/core/launch.ts";
import { readJson } from "../src/feeds.ts";
import { fetchStars } from "../src/github-stars.ts";
import { checkGrid, initialGrid } from "../src/grid.ts";
import { checkModels } from "../src/launch.ts";
import { checkOutage, forced } from "../src/picnic.ts";
import { PricingCache } from "../src/pricing.ts";
import { readLeader } from "../src/statue.ts";
import { fetchPollen, fetchWeather } from "../src/weather.ts";
import { stubFetch } from "./stub-fetch.ts";

const SWITCHES = ["FEEDS", "GRID_FEED", "LAUNCH_FEED", "STATUE_FEED", "GITHUB_STARS", "PICNIC_OUTAGE"];
afterEach(() => {
  mock.restore();
  for (const name of SWITCHES) delete process.env[name];
});

const double = (body: unknown) => (typeof body === "number" ? body * 2 : null);

test("a read is what parse makes of it, or null when it can't be had", async () => {
  stubFetch(() => 21);
  expect(await readJson("https://feed.test", double, 1_000)).toBe(42);
  for (const [reply, ok] of [
    [21, false], // an error page
    ["21", true], // a shape parse doesn't know
    [new Error("offline"), true],
    [new SyntaxError("not JSON"), true],
  ] as const) {
    stubFetch(() => reply, ok);
    expect(await readJson("https://feed.test", double, 1_000)).toBeNull();
  }
});

test("a feed that breaks is logged once, with why, and once more when it works again", async () => {
  const warned = spyOn(console, "warn").mockImplementation(() => {});
  const logged = spyOn(console, "log").mockImplementation(() => {});
  const read = () => readJson("https://logged.test/v1?key=secret", double, 1_000);
  stubFetch(() => new Error("offline"));
  await read();
  await read();
  expect(warned.mock.calls).toEqual([["[feeds] logged.test/v1: offline, keeping what we had"]]);
  stubFetch(() => 21);
  await read();
  await read();
  expect(logged.mock.calls).toEqual([["[feeds] logged.test/v1 answers again"]]);
  process.env.FEEDS = "off";
  await read();
  expect(warned).toHaveBeenCalledTimes(1);
});

const prevLaunches: Launch[] = [
  {
    provider: "kimi",
    model: "K3",
    id: "",
    price: { input: null, output: null, cache: null },
    tagline: "Hi.",
    at: 1,
  },
];
const hadGrid = { grid: { ...initialGrid().grid, green: [1] }, pricesAt: 1 };

test("each feed's own off switch: grid and launches clear, statue and stars keep the last, a picnic ends", async () => {
  const fetched = stubFetch(() => new Error("fetched"));
  Object.assign(process.env, {
    GRID_FEED: "off",
    LAUNCH_FEED: "off",
    STATUE_FEED: "off",
    GITHUB_STARS: "off",
  });
  expect(await checkGrid(hadGrid, 10)).toEqual(initialGrid());
  expect(await checkModels(prevLaunches, 10)).toEqual({ launches: [], pool: null });
  expect(await readLeader()).toBeNull();
  expect(await fetchStars()).toBeNull();
  process.env.GITHUB_STARS = "480";
  expect(await fetchStars()).toBe(480);
  process.env.GITHUB_STARS = "lots";
  expect(await fetchStars()).toBeNull();
  process.env.PICNIC_OUTAGE = "claude";
  expect(forced(1)).toEqual({ down: ["Claude"], since: 1 });
  process.env.PICNIC_OUTAGE = "off";
  expect(forced(1)).toBeNull();
  delete process.env.PICNIC_OUTAGE;
  expect(forced(1)).toBeUndefined();
  expect(fetched).not.toHaveBeenCalled();
});

test("FEEDS=off turns every feed off at once, and pins still win", async () => {
  const fetched = stubFetch(() => new Error("fetched"));
  process.env.FEEDS = "off";
  expect(await checkGrid(hadGrid, 10)).toEqual(initialGrid());
  expect(await checkModels(prevLaunches, 10)).toEqual({ launches: [], pool: null });
  expect(await readLeader()).toBeNull();
  expect(await fetchStars()).toBeNull();
  expect(forced(1)).toBeNull();
  expect(await checkOutage(null, 1)).toBeNull();
  expect(await fetchWeather()).toBeNull();
  expect(await fetchPollen()).toBeNull();
  expect((await new PricingCache().refreshFromUpstream()).failed).toBe(true);
  expect(fetched).not.toHaveBeenCalled();

  process.env.GITHUB_STARS = "480";
  process.env.PICNIC_OUTAGE = "openai";
  expect(await fetchStars()).toBe(480);
  expect(forced(1)).toEqual({ down: ["OpenAI"], since: 1 });
});
