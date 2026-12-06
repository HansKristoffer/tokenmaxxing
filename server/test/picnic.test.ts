import { afterEach, describe, expect, mock, test } from "bun:test";
import { STATUS_PAGES, TOUCHED_GRASS } from "@tokenmaxxing/core/picnic.ts";
import { checkOutage } from "../src/picnic.ts";
import { bag, takeOut } from "../src/town/coins.ts";
import { markPicnic, picnicsOf } from "../src/town/picnic.ts";
import { migrate } from "../src/town/schema.ts";
import { memorySql } from "./memory-sql.ts";
import { stubFetch } from "./stub-fetch.ts";

/** Answers each status page from `replies` (a URL missing from it fails). */
const pages = (replies: Record<string, unknown>) =>
  stubFetch((url) => (url in replies ? replies[url] : new Error("offline")));

const indicator = (i: string) => ({ status: { indicator: i }, components: [] });

describe("checkOutage", () => {
  afterEach(() => mock.restore());

  test("reads both pages: one fetch round for the whole world", async () => {
    const seen: string[] = [];
    stubFetch((url) => {
      seen.push(url);
      return indicator(url === STATUS_PAGES.Claude ? "major" : "none");
    });
    expect(await checkOutage(null, 10)).toEqual({ down: ["Claude"], since: 10 });
    expect(seen.sort()).toEqual(Object.values(STATUS_PAGES).sort());
  });

  test("all clear is no outage", async () => {
    pages({ [STATUS_PAGES.Claude]: indicator("none"), [STATUS_PAGES.OpenAI]: indicator("minor") });
    expect(await checkOutage(null, 10)).toBeNull();
  });

  test("failed requests and odd replies keep the last answer", async () => {
    const prev = { down: ["OpenAI" as const], since: 5 };
    pages({});
    expect(await checkOutage(prev, 10)).toEqual(prev);
    pages({ [STATUS_PAGES.OpenAI]: "<html>" });
    expect(await checkOutage(prev, 10)).toEqual(prev);
  });
});

test("the badge comes once per outage, and counts outages", async () => {
  const { sql } = memorySql();
  await migrate(sql);
  expect(await markPicnic(sql, 1, 1000)).toBe(true);
  expect(await markPicnic(sql, 1, 1000)).toBe(false);
  expect(await markPicnic(sql, 2, 1000)).toBe(true);
  expect(await markPicnic(sql, 1, 9000)).toBe(true);
  expect(await picnicsOf(sql, 1)).toBe(2);
  expect(await picnicsOf(sql, 3)).toBe(0);
});

test("each outage's badge brings a patch of Touched grass, once, and it can go down in an office", async () => {
  const { sql } = memorySql();
  await migrate(sql);
  expect(await markPicnic(sql, 1, 1000, 5)).toBe(true);
  // Sitting down again (or on the other blanket) in the same outage: no second patch.
  expect(await markPicnic(sql, 1, 1000, 6)).toBe(false);
  expect(await bag(sql, 1)).toEqual([{ item: TOUCHED_GRASS, count: 1 }]);
  expect(await markPicnic(sql, 1, 9000, 7)).toBe(true);
  expect(await bag(sql, 1)).toEqual([{ item: TOUCHED_GRASS, count: 2 }]);
  expect(await bag(sql, 2)).toEqual([]);
  // A reward, but furniture: it leaves the bag for the floor (`world` lands it only in their own office).
  expect(await takeOut(sql, 1, TOUCHED_GRASS, 8)).toBeGreaterThan(0);
  expect(await bag(sql, 1)).toEqual([{ item: TOUCHED_GRASS, count: 1 }]);
});
