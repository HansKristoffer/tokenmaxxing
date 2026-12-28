/** Practising in this window (`drive/practice.ts`): my own clock and gates, late news of the last go, and what is said. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Practice, Runner } from "@tokenmaxxing/core/practice.ts";
import { courseOf, gatesIn, gatesOf } from "@tokenmaxxing/core/races.ts";
import {
  gatesBehind,
  hearPractices,
  myPractice,
  practiceClock,
  practiceFrame,
  practiceNow,
  practised,
  setOut,
} from "../src/drive/practice.ts";
import { meansToQuit, myCourse, raceMarks } from "../src/drive/race.ts";
import { world } from "../src/game/world.ts";
import { goSays, whoSays } from "../src/hud/drive/races.ts";
import { hud } from "../src/store.ts";

const ME = 1;
const drag = courseOf("drag")!;
const runner = (more: Partial<Runner> = {}): Runner => ({
  id: ME,
  name: "ada",
  car: "r1",
  run: 1,
  ms: null,
  best: null,
  ...more,
});
const practice = (id: number, ...runners: Runner[]): Practice => ({
  id,
  course: "drag",
  tune: "level",
  route: null,
  runners,
});
const at = (id: number, run: number) => ({ x: 0, y: 0, a: 0, practice: id, run });
const body = (x: number, y: number) => ({ x, y, a: 0, vx: 0, vy: 0, steer: 0 });
/** Through every gate of it. */
const round = (p: Practice) => {
  for (const g of gatesOf(drag)) practised(p, { x: g.x - 1, y: g.y }, { x: g.x + 1, y: g.y });
};

const self = world.selfId;
const { jukeSettings } = hud.get();
beforeEach(() => {
  world.selfId = ME;
  // Gates chime, and there is nothing here to chime with.
  hud.set({ races: [], practices: [], jukeSettings: { ...jukeSettings, muted: true } });
});
afterEach(() => {
  world.selfId = self;
  hud.set({ races: [], practices: [], jukeSettings });
});

test("the clock waits for me, the gates count as I go through them, and the time is the server's", async () => {
  setOut(at(1, 1));
  const mine = practice(1, runner());
  hearPractices([practice(9, runner({ id: 2 })), mine]);
  expect(myPractice()).toBe(mine);
  // Standing there is no time.
  practised(mine, { x: 5, y: 5 }, { x: 5, y: 5 });
  await Bun.sleep(20);
  expect(practiceClock(mine)).toBe(0);
  const next = () => raceMarks().find((m) => m.is === "next")?.gate;
  expect(next()).toBe(gatesOf(drag)[0]!);
  expect(myCourse()).toEqual({ course: drag, passed: 0 });
  round(mine);
  expect(gatesBehind()).toBe(gatesIn(drag));
  expect(next()).toBeUndefined();
  await Bun.sleep(20);
  expect(practiceClock(mine)).toBeGreaterThanOrEqual(15);
  const home = practice(1, runner({ ms: 6_760, best: 6_760 }));
  hearPractices([home]);
  expect(practiceClock(home)).toBe(6_760);
  practiceFrame(0, body(0, 0));
  expect(practiceNow()).toMatchObject({ id: 1, done: 6_760, before: null });
  // Up for a while, and one drives on.
  practiceFrame(60_000, body(0, 0));
  expect(practiceNow().done).toBeNull();
});

test("again is from nothing, whatever is still said of the last go, or of the practice before", () => {
  setOut(at(1, 1));
  hearPractices([practice(1, runner({ ms: 7_000, best: 6_900 }))]);
  setOut(at(1, 2));
  const late = myPractice()!;
  expect(practiceClock(late)).toBe(0);
  expect(gatesBehind()).toBe(0);
  practiceFrame(0, body(0, 0));
  expect(practiceNow()).toMatchObject({ done: null, before: 6_900 });
  // Elsewhere, on the first go there, with the old one not yet gone.
  setOut(at(2, 1));
  round(late);
  expect(practiceClock(late)).toBeLessThan(1_000);
  const there = practice(2, runner({ ms: 5_000, best: 5_000 }));
  hearPractices([there]);
  expect(practiceClock(there)).toBe(5_000);
  practiceFrame(0, body(0, 0));
  expect(practiceNow().before).toBeNull();
});

test("the wrong way is said, and getting out is one's own affair", () => {
  setOut(at(3, 1));
  const mine = practice(3, runner());
  hearPractices([mine]);
  const g = gatesOf(drag)[0]!;
  practised(mine, { x: g.x - 3, y: g.y }, { x: g.x - 2, y: g.y });
  practiceFrame(0, body(g.x - 2, g.y));
  expect(practiceNow().isLost).toBe(false);
  practiceFrame(0, body(g.x - 20, g.y));
  expect(practiceNow().isLost).toBe(true);
  expect(meansToQuit(0)).toBe(true);
  hearPractices([]);
  practiceFrame(0, null);
  expect(practiceNow().id).toBeNull();
  expect(raceMarks()).toEqual([]);
});

test("how a go went, and who is at it", () => {
  const book = { ms: 6_500, name: "Bo" };
  expect(goSays(7_000, null, null)).toBe("Your first time round");
  expect(goSays(6_760, 7_000, book)).toBe("0.24 s better than your best · 0.26 s off Bo's race");
  expect(goSays(6_400, 6_300, book)).toBe("0.10 s off your best · faster than anybody has raced it");
  expect(whoSays([])).toBe("");
  expect(whoSays(["Ada"])).toBe("Ada");
  expect(whoSays(["Ada", "Bo"])).toBe("Ada and Bo");
  expect(whoSays(["Ada", "Bo", "Cy"])).toBe("Ada and 2 more");
});
