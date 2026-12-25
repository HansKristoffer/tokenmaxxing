import { expect, test } from "bun:test";
import { ITEMS } from "@tokenmaxxing/core/shop.ts";
import { avatarFor } from "../src/render3d/people/gear3d.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { lowestOf } from "./support.ts";

installHeadlessGlobals();

const bare = { style: 0, skin: 0, hair: 0, outfit: 0 };
const hatIndex = (name: string) => {
  const item = ITEMS.find((i) => i.slot === "hat" && i.name === name);
  if (!item) throw new Error(`Missing hat: ${name}`);
  return item.index;
};
const gear = (name: string) => {
  const frame = avatarFor({ ...bare, hat: hatIndex(name) }).head.getObjectByName("hat-gear");
  if (!frame) throw new Error(`Missing hat frame: ${name}`);
  return frame;
};

test("brims and narrow crowns sit on the hair, never down in it", () => {
  // The top of the voxel hair is 0.36 above the head origin: a hat may sink a hair's breadth into it.
  for (const name of [
    "Julehue",
    "Santa hat",
    "Prompt wizard hat",
    "Archmage hat",
    "Cowboy coder hat",
    "Heksehat",
    "Strå-hat",
    "Nytårshat",
    "Lucky lure hat",
    "Hourglass hat",
    "Smørrebrød hat",
    "Lego brick hat",
    "Gløgg mug hat",
    "Danish flag cap",
    "Friday deploy stetson",
    "Borrowed-token tricorn",
    "Pirate tricorn",
  ]) {
    expect(lowestOf(gear(name)), name).toBeGreaterThan(0.34);
  }
  // The kasa's cone reaches down past the hair, outside it.
  expect(lowestOf(gear("Straw kasa"))).toBeGreaterThan(0.25);
});

test("head-wrapping hats keep their original fit", () => {
  expect(gear("Viking helmet").position.y).toBeCloseTo(0.1825);
});
