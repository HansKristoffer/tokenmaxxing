/** A street race in this window: held until the lights, gates counted at once and by the server's word, and what is said. */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { groundOf } from "@tokenmaxxing/core/drive.ts";
import { townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { drawWays } from "@tokenmaxxing/core/race-draw.ts";
import {
  courseOf,
  gatesIn,
  gatesOf,
  type Race,
  type Racer,
  type Route,
  resultOf,
  slotOf,
} from "@tokenmaxxing/core/races.ts";
import {
  drove,
  hearRaces,
  heldAt,
  meansToQuit,
  myRace,
  orderOf,
  raceFrame,
  raceMarks,
  raceNow,
} from "../src/drive/race.ts";
import { world } from "../src/game/world.ts";
import { factsOf, ordinal, stageOf, takenBy, verdictOf } from "../src/hud/drive/races.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { hud } from "../src/store.ts";

// What one draws on is the town as it is today, which asks the page what day that is.
installHeadlessGlobals();
const { bones, withStroke } = await import("../src/hud/drive/drawing.ts");

const ME = 1;
const drag = courseOf("drag")!;
const racer = (id: number, more: Partial<Racer> = {}): Racer => ({
  id,
  name: `p${id}`,
  car: "corollama",
  slot: id - 1,
  passed: 0,
  ms: null,
  isOut: false,
  ...more,
});
let nextId = 1;
const race = (more: Partial<Race> = {}): Race => ({
  id: nextId++,
  route: null,
  course: "drag",
  tune: "level",
  stake: 100,
  split: "all",
  by: 2,
  phase: "racing",
  until: 0,
  goAt: Date.now() - 1_000,
  racers: [racer(1), racer(2)],
  bets: [],
  result: null,
  isPaid: false,
  record: null,
  ...more,
});
/** Over, with p2 home first. */
const lost = (more: Partial<Race> = {}): Race => {
  const over = race({ phase: "over", racers: [racer(1, { ms: 9_000 }), racer(2, { ms: 8_000 })], ...more });
  return { ...over, result: resultOf(over) };
};

const self = world.selfId;
beforeEach(() => {
  world.selfId = ME;
  hud.set({ races: [], banner: null, panel: null, toasts: [] });
});
afterEach(() => {
  world.selfId = self;
  hud.set({ races: [], banner: null, panel: null, toasts: [] });
});

/** From a tile before gate `n` to one past it. */
const over = (n: number) => {
  const g = gatesOf(drag)[n]!;
  return [
    { x: g.x - 1, y: g.y },
    { x: g.x + 1, y: g.y },
  ] as const;
};

describe("driving in one", () => {
  test("I am held in my slot until the lights go out, and mine is no race before the grid or once I'm home", () => {
    const grid = race({ phase: "grid", goAt: Date.now() + 5_000 });
    hud.set({ races: [grid] });
    expect(myRace()).toBe(grid);
    expect(heldAt(grid)).toEqual(slotOf(drag, 0));
    expect(heldAt(race())).toBeNull();
    hud.set({
      races: [race({ phase: "open", goAt: null }), race({ racers: [racer(1, { ms: 5 }), racer(2)] })],
    });
    expect(myRace()).toBeNull();
  });

  test("a gate counts as I go through it; one the server never saw is taken back", () => {
    const now = race();
    hud.set({ races: [now] });
    const next = () => raceMarks().find((m) => m.is === "next")?.gate;
    drove(now, ...over(0), 0);
    expect(next()).toBe(gatesOf(drag)[1]!);
    expect(orderOf(now)).toEqual([1, 2]);
    drove(now, ...over(0), 1_000);
    expect(next()).toBe(gatesOf(drag)[1]!);
    drove(now, ...over(0), 2_500);
    expect(next()).toBe(gatesOf(drag)[0]!);
    // And one it saw before I did is mine.
    now.racers[0]!.passed = 3;
    drove(now, ...over(0), 2_600);
    expect(next()).toBe(gatesOf(drag)[3]!);
  });

  test("going away from the gate is said", () => {
    const now = race();
    hud.set({ races: [now] });
    const at = { ...gatesOf(drag)[0]!, vx: 0, vy: 0, steer: 0 };
    drove(now, at, { x: at.x - 2, y: at.y }, 0);
    raceFrame(1_000, { ...at, x: at.x - 8 });
    expect(raceNow().isLost).toBe(false);
    raceFrame(2_000, { ...at, x: at.x - 14 });
    expect(raceNow().isLost).toBe(true);
  });

  test("getting out has to be meant, in a race", () => {
    expect(meansToQuit(10_000)).toBe(true);
    hud.set({ races: [race()] });
    expect([meansToQuit(20_000), meansToQuit(21_000), meansToQuit(40_000)]).toEqual([false, true, false]);
  });

  test("everybody sees the lines of a race, and only its racers its gates", () => {
    hud.set({ races: [race({ racers: [racer(2), racer(3)] })] });
    expect(raceMarks().map((m) => m.is)).toEqual(["start", "finish"]);
    hud.set({ races: [race({ racers: [racer(1, { passed: gatesIn(drag) - 1 }), racer(2)] })] });
    expect(raceMarks().map((m) => [m.is, m.isUnderGantry])).toEqual([
      ["start", false],
      ["finish", false],
      ["next", true],
    ]);
  });
});

describe("on the course that grows", () => {
  /** East along the coast road for forty tiles, then north. */
  const route: Route = { line: [0, 148, 160, 148, 160, 0, 0, 148], gates: [0, 20, 60] };

  test("a race goes the way it was called on, its gates between the houses' walls", () => {
    hud.set({ races: [race({ course: "limits", route, racers: [racer(1), racer(2)] })] });
    const marks = raceMarks();
    expect(marks.map((m) => m.name)).toEqual(["Town Limits", "Town Limits", "Town Limits"]);
    const [start, next, then] = marks;
    expect(start!.gate).toMatchObject({ x: 0, y: 37 });
    expect(next!.isUnderGantry).toBe(true);
    expect(then!.gate).toMatchObject({ x: 20, y: 37 });
    expect(then!.half).toBeLessThan(start!.half);
    expect(factsOf(courseOf("limits", route)!)).toContain("one lap");
  });
});

describe("drawing one", () => {
  const map = townMap([]);
  const ways = drawWays(groundOf(map, townSolids(map, [])));

  test("of a stroke only its shape is kept", () => {
    const east = Array.from({ length: 30 }, (_, i): [number, number] => [i, Math.sin(i) * 0.4]);
    expect(bones(east)).toHaveLength(2);
    const round = [...east, ...Array.from({ length: 20 }, (_, i): [number, number] => [29, i])];
    expect(bones(round)).toHaveLength(3);
    // Back to where it began is no point.
    expect(bones([...round, ...round.toReversed()]).length).toBeGreaterThanOrEqual(3);
  });

  test("a click is a point, a drag its corners, and where no car goes nothing", () => {
    // On Fælledvej, and along it to Outer Road.
    const one = withStroke([], [[60, 5]], ways);
    expect(one).toHaveLength(2);
    const two = withStroke(
      one,
      Array.from({ length: 17 }, (_, i): [number, number] => [60 + i, 5]),
      ways,
    );
    expect(two).toHaveLength(4);
    expect(two.at(-2)! / 2).toBeCloseTo(76, 0);
    // In the walled old town, by the fountain.
    expect(withStroke(two, [[9, 11]], ways)).toBe(two);
  });
});

describe("what is heard", () => {
  test("a call is cried out once, and not to whoever made it", () => {
    const open = race({ phase: "open", goAt: null, racers: [racer(2)] });
    hearRaces([open]);
    expect(hud.get().banner?.text).toBe("🏁 p2 calls Coast Road Drag for 🪙 100");
    hud.set({ banner: null });
    hearRaces([{ ...open }]);
    hearRaces([{ ...open }, race({ phase: "open", goAt: null, by: ME })]);
    expect(hud.get().banner).toBeNull();
  });

  test("the grid shuts whatever I had open", () => {
    const open = race({ phase: "open", goAt: null });
    hud.set({ races: [open], panel: { kind: "bag" } });
    hearRaces([{ ...open, phase: "grid", goAt: Date.now() + 9_000 }]);
    expect(hud.get().panel).toBeNull();
  });

  test("coins that moved are mine if I raced or bet, once they are paid; and a backer is told", () => {
    const over = lost();
    hud.set({ races: [over] });
    expect(hearRaces([{ ...over }])).toBe(false);
    expect(hearRaces([{ ...over, isPaid: true }])).toBe(true);
    expect(hearRaces([{ ...over, isPaid: true }])).toBe(false);

    const watched = lost({
      racers: [racer(2, { ms: 8_000 }), racer(3, { ms: 9_000 })],
      bets: [
        { userId: ME, on: 2, amount: 20 },
        { userId: 9, on: 3, amount: 10 },
      ],
    });
    hud.set({ races: [watched] });
    expect(hearRaces([{ ...watched, isPaid: true }])).toBe(true);
    expect(hud.get().toasts.at(-1)?.lines[0]).toBe("🏁 p2 came through: 🪙 30 for your 20.");
  });
});

describe("in words", () => {
  test("how it went", () => {
    expect(verdictOf(race(), ME)).toBeNull();
    expect(verdictOf(lost(), ME)).toEqual({
      title: "2nd",
      line: "0:09.00 · Your 🪙 100 went to somebody faster",
    });
    expect(verdictOf({ ...lost(), record: { id: 2, ms: 8_000 } }, 2)).toEqual({
      title: "1st",
      line: "0:08.00 · You take 🪙 200 · A new best time",
    });
    const alone = lost({ stake: 0, racers: [racer(1, { ms: 9_000 })] });
    expect(verdictOf(alone, ME)).toMatchObject({ title: "0:09.00" });
    expect(takenBy(lost(), 2)).toBe(200);
  });

  test("numbers, courses and stages", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
    ]);
    expect(factsOf(drag)).toBe("262 m · one way · no turns");
    expect(factsOf(courseOf("ring")!)).toBe("1,792 m · 2 laps · 8 turns");
    expect(stageOf(race({ phase: "open", until: 5_400 }), 0)).toBe("off in 6 s");
  });
});
