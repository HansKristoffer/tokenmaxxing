import { describe, expect, test } from "bun:test";
import { doorOf, GameMap, MAPS, stepOf, townMap } from "../src/maps.ts";
import { doorsFor, setHq } from "../src/office.ts";
import { MAX_PET_LOOKS, PET_VARIANTS, petLooks, wearPet } from "../src/pets.ts";
import { addDays, dayKey, rangeDays } from "../src/range.ts";
import { itemById } from "../src/shop.ts";
import {
  CUP_MS,
  cupsLeft,
  type Drop,
  defaultLook,
  drinkCoffee,
  facingOf,
  houseTier,
  LOOK_OPTIONS,
  MAX_CUPS,
  type Moves,
  mapOf,
  mentionsIn,
  namesIn,
  outsideDoor,
  ownPieceAt,
  type PlayerPos,
  type PlayerView,
  parseLook,
  parseRoom,
  portal,
  RUN_STEP_MS,
  readMoves,
  restSpot,
  roomEntry,
  route,
  STEP_BURST,
  setDrops,
  stepCost,
  stepTarget,
  takeStep,
  writeMoves,
} from "../src/world.ts";

describe("steps", () => {
  const town = townMap([0]);

  test("walks onto open ground, not into trees, water or furniture", () => {
    expect(stepTarget(town, 9, 11, "down")).toEqual({ kind: "move", x: 9, y: 12 });
    expect(stepTarget(town, town.x0 + 1, 2, "left").kind).toBe("blocked"); // the thicket round the town
    expect(stepTarget(town, 8, 10, "right").kind).toBe("blocked"); // fountain
  });

  test("a door is a portal", () => {
    const [x, y] = doorOf(0);
    const [ox, oy] = stepOf(x, y).out;
    expect(stepTarget(town, ox, oy, ox > x ? "left" : "up")).toEqual({ kind: "portal", ch: "D", x, y });
  });

  test("the step budget allows a short burst, then running pace", () => {
    let budget: number | null = 4;
    let t = 0;
    for (let i = 0; i < 4; i++) budget = takeStep(budget!, t, t);
    expect(budget).toBe(0);
    expect(takeStep(0, t, t + 10)).toBeNull(); // teleport-fast
    t += RUN_STEP_MS;
    expect(takeStep(0, 0, t)).not.toBeNull();
  });
});

describe("diagonal steps", () => {
  const room = (rows: string[]) => new GameMap("town", "Test", rows, 0, 0);

  test("go onto plain floor with both sides open: no corner of a wall is cut", () => {
    const map = room(["...", "...", "..."]);
    expect(stepTarget(map, 1, 1, "up-right")).toEqual({ kind: "move", x: 2, y: 0 });
    expect(stepTarget(room([".T.", "...", "..."]), 1, 1, "up-right").kind).toBe("blocked");
    expect(stepTarget(room(["...", "..T", "..."]), 1, 1, "up-right").kind).toBe("blocked");
    expect(stepTarget(room(["..T", "...", "..."]), 1, 1, "up-right").kind).toBe("blocked");
  });

  test("never into a door or a seat", () => {
    for (const ch of ["D", "B"])
      expect(stepTarget(room([`..${ch}`, "...", "..."]), 1, 1, "up-right").kind).toBe("blocked");
  });

  test("keep the facing when it is one of the two", () => {
    expect(facingOf("up-right", "right")).toBe("right");
    expect(facingOf("up-right", "up")).toBe("up");
    expect(facingOf("up-right", "left")).toBe("up");
    expect(facingOf("left", "up")).toBe("left");
  });

  test("cost their length, so the budget lets nobody get further by going diagonally", () => {
    /** How far a cheater who asks every 10 ms gets in ten seconds. */
    const ground = (cost: number) => {
      let budget = STEP_BURST;
      let at = 0;
      let gone = 0;
      for (let now = 0; now <= 10_000; now += 10) {
        const next = takeStep(budget, at, now, 1, cost);
        if (next === null) continue;
        budget = next;
        at = now;
        gone += cost;
      }
      return gone;
    };
    expect(ground(stepCost("up-left"))).toBeLessThanOrEqual(ground(1) + stepCost("up-left"));
  });

  test("a route takes them only when asked, and only where they are safe", () => {
    const map = room(["....", "....", "....", "...."]);
    expect(route(map, [0, 0], [3, 3])).toHaveLength(6);
    expect(route(map, [0, 0], [3, 3], undefined, { diagonals: true })).toEqual([
      "down-right",
      "down-right",
      "down-right",
    ]);
    // Round a tree: straight past its corner.
    const tree = room(["..", "T."]);
    expect(route(tree, [0, 0], [1, 1], undefined, { diagonals: true })).toEqual(["right", "down"]);
    // What is avoided is not cut past either, and the last step into a desk is straight.
    expect(route(map, [0, 0], [1, 1], (x, y) => x === 1 && y === 0, { diagonals: true })).toEqual([
      "down",
      "right",
    ]);
    const desk = room(["...", "...", "..T"]);
    expect(route(desk, [0, 0], [2, 2], undefined, { diagonals: true })!.at(-1)).toMatch(/^(down|right)$/);
  });
});

describe("coffee", () => {
  test("cups stack, wear off, and top out", () => {
    const now = 1_000_000;
    const one = drinkCoffee(0, now);
    expect(cupsLeft(one, now)).toBe(1);
    expect(cupsLeft(drinkCoffee(one, now), now)).toBe(2);
    expect(cupsLeft(one, now + CUP_MS / 2)).toBe(0.5);
    expect(cupsLeft(one, now + CUP_MS * 2)).toBe(0);
    let until = 0;
    for (let i = 0; i < MAX_CUPS + 3; i++) until = drinkCoffee(until, now);
    expect(cupsLeft(until, now)).toBe(MAX_CUPS);
  });
});

describe("portals", () => {
  const plot = 3;
  const plots = new Map([[plot, { id: 7, name: "Arox" }]]);
  const [x, y] = doorOf(plot);
  const door = { ch: "D", x, y };
  const exit = { ch: "x", x: 0, y: 0 };

  test("your own house lets you in; others are locked; an empty one says so", () => {
    expect(portal("town", door, 7, plots)).toEqual(roomEntry("hq:7"));
    expect(portal("town", door, 8, plots)).toEqual({ notice: "🔒 Arox's house. Members only." });
    expect("notice" in portal("town", door, 7, new Map())).toBe(true);
  });

  test("leaving a house puts you outside its door; the Inn works for everyone", () => {
    const [ox, oy] = stepOf(x, y).out;
    const facing = ox > x ? "right" : "down";
    expect(portal("hq:7", exit, 7, plots)).toEqual({ room: "town", x: ox, y: oy, facing });
    expect(portal("town", { ch: "I", x: 13, y: 14 }, null, plots)).toEqual(roomEntry("inn"));
    expect(portal("inn", exit, null, plots)).toEqual(outsideDoor("inn"));
  });

  test("the gate in the square goes down to the raid dungeon, and its exit back up to the gate", () => {
    const [gx, gy] = MAPS.town.find("G")[0]!;
    expect(portal("town", { ch: "G", x: gx, y: gy }, null, plots)).toEqual(roomEntry("dungeon"));
    expect(portal("dungeon", exit, 7, plots)).toEqual({ room: "town", x: gx, y: gy + 1, facing: "down" });
    expect(MAPS.town.walkable(gx, gy + 1)).toBe(true);
  });

  test("bo's door takes you to bo's office; its exit to below the door for a member, or the Inn", () => {
    const doors = doorsFor([
      { userId: 4, name: "ada", slot: 0 },
      { userId: 9, name: "bo", slot: 1 },
    ]);
    const bo = doors[1]!;
    expect(portal("hq:3", { ch: "R", x: bo.x, y: bo.y }, 3, plots, doors)).toEqual(roomEntry("office:9"));
    expect(portal("hq:5", { ch: "R", x: bo.x, y: bo.y }, 3, plots, [])).toEqual({
      notice: "That door isn't yours to open.",
    });
    expect(portal("office:9", exit, 3, plots, doors)).toEqual({
      room: "hq:3",
      x: bo.x,
      y: bo.y + 1,
      facing: "down",
    });
    expect(portal("office:9", exit, 3, plots, [])).toEqual(roomEntry("hq:3")); // no door: the entry
    expect(portal("office:9", exit, null, plots, [])).toEqual(roomEntry("inn"));
  });
});

describe("drops", () => {
  const drop = (id: number, item: string, x: number, y: number, room: Drop["room"] = "inn"): Drop => ({
    id,
    item,
    room,
    x,
    y,
    by: 1,
    at: 0,
  });

  test("dropped furniture is in the room's map, kept until the drops change; a pet isn't", () => {
    setDrops("inn", [drop(1, "furn.s", 2, 6), drop(2, "furn.t", 5, 6), drop(3, "pet.1", 8, 6)]);
    const map = mapOf("inn");
    expect([2, 5, 6, 8].map((x) => map.at(x, 6))).toEqual(["s", "t", "t", "_"]);
    expect(stepTarget(map, 2, 7, "up").kind).toBe("blocked");
    expect(MAPS.inn.at(2, 6)).toBe("_");
    expect(mapOf("inn")).toBe(map);
    setDrops("inn", [drop(3, "pet.1", 8, 6)]);
    expect(mapOf("inn")).toBe(MAPS.inn);
    setDrops("inn", []);
  });

  test("a parcel coming or going keeps the map; furniture makes a new one", () => {
    setDrops("inn", [drop(1, "furn.s", 2, 6)]);
    const map = mapOf("inn");
    setDrops("inn", [drop(1, "furn.s", 2, 6), drop(2, "hat.1", 8, 6)]);
    expect(mapOf("inn")).toBe(map);
    setDrops("inn", [drop(1, "furn.s", 2, 6), drop(2, "hat.1", 8, 6), drop(3, "furn.p", 5, 6)]);
    expect(mapOf("inn")).not.toBe(map);
    expect(mapOf("inn").at(5, 6)).toBe("p");
    setDrops("inn", []);
  });

  test("a room's own map changing shows through, drops and all", () => {
    setDrops("hq:77", [drop(1, "furn.d", 2, 4, "hq:77")]);
    expect(mapOf("hq:77").at(2, 4)).toBe("d");
    setHq(77, doorsFor([{ userId: 1, name: "ada", slot: 0 }]));
    expect([mapOf("hq:77").at(3, -3), mapOf("hq:77").at(2, 4)]).toEqual(["R", "d"]);
    setDrops("hq:77", []);
  });
});

describe("rest spots", () => {
  test("the first free bed, then the floor", () => {
    const beds = MAPS.hq.find("b");
    const first = restSpot("hq:1", "away", new Set());
    expect([first.x, first.y]).toEqual(beds[0]!);
    const taken = new Set(beds.map(([x, y]) => `${x},${y}`));
    const overflow = restSpot("hq:1", "away", taken);
    expect(MAPS.hq.at(overflow.x, overflow.y)).toBe("_");
    expect(overflow.x % 2).toBe(1); // a tile between neighbours
  });

  test("every bed gets one sleeper before any bed gets two (a bed is two tiles deep)", () => {
    const taken = new Set<string>();
    const beds = new Set<string>();
    const bedOf = ([x, y]: [number, number]) =>
      MAPS.hq.at(x, y - 1) === "b" ? `${x},${y - 1}` : `${x},${y}`;
    const count = MAPS.hq.find("b").length / 2;
    for (let i = 0; i < count; i++) {
      const spot = restSpot("hq:1", "away", taken);
      taken.add(`${spot.x},${spot.y}`);
      beds.add(bedOf([spot.x, spot.y]));
    }
    expect(beds.size).toBe(count);
  });

  test("working players get a chair, facing their table", () => {
    const spot = restSpot("inn", "working", new Set());
    expect(MAPS.inn.at(spot.x, spot.y)).toBe("c");
    expect(spot.facing).toBe("up");
  });

  test("the Tavern's overflow sleeps on the floor, never behind the bar", () => {
    const taken = new Set(["b", "c"].flatMap((ch) => MAPS.inn.find(ch).map(([x, y]) => `${x},${y}`)));
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const spot = restSpot("inn", "away", taken);
      const key = `${spot.x},${spot.y}`;
      expect(MAPS.inn.at(spot.x, spot.y)).toBe("_");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      taken.add(key);
    }
  });
});

describe("looks and houses", () => {
  test("default looks are valid and parse round-trips", () => {
    for (let i = 0; i < 50; i++) expect(parseLook(defaultLook(i))).toEqual(defaultLook(i));
    expect(parseLook({ style: 99, skin: 0, hair: 0, outfit: 0 })).toBeNull();
  });

  test("pet variants: old looks parse, out-of-range and petless variants are refused", () => {
    const old = { style: 1, skin: 2, hair: 3, outfit: 4, glasses: 0, hat: 0, pet: 3 };
    expect(parseLook(old)).toEqual({
      ...old,
      held: 0,
      back: 0,
      petwear: 0,
      petVariant: 0,
      merch: 0,
      merchWorn: 0,
    });
    const dog = { ...old, held: 0, back: 0, petwear: 0, petVariant: petLooks(3) - 1, merch: 0, merchWorn: 0 };
    expect(parseLook(dog)).toEqual(dog);
    expect(parseLook({ ...old, petVariant: petLooks(3) })).toBeNull();
    expect(parseLook({ ...old, petVariant: -1 })).toBeNull();
    expect(parseLook({ ...old, petVariant: 1.5 })).toBeNull();
    expect(parseLook({ ...old, pet: 0, petVariant: 1 })).toBeNull();
    // The duck has fewer looks than the dog.
    expect(parseLook({ ...old, pet: 1, petVariant: petLooks(1) })).toBeNull();
    expect(parseLook({ ...old, pet: 1, petVariant: petLooks(1) - 1 })).not.toBeNull();
    expect(LOOK_OPTIONS.petVariant).toBe(MAX_PET_LOOKS);
  });

  test("merch: nothing worn is none, and a hoodie over a tee is just the hoodie", () => {
    const base = { style: 1, skin: 2, hair: 3, outfit: 4 };
    expect(parseLook({ ...base, merch: 7, merchWorn: 1 | 4 })).toMatchObject({ merch: 7, merchWorn: 5 });
    expect(parseLook({ ...base, merch: 7, merchWorn: 0 })).toMatchObject({ merch: 0, merchWorn: 0 });
    expect(parseLook({ ...base, merch: 0, merchWorn: 4 })).toMatchObject({ merch: 0, merchWorn: 0 });
    // Both tops saved, one drawn: the hoodie, with whatever else goes with it.
    expect(parseLook({ ...base, merch: 7, merchWorn: 1 | 2 | 8 })).toMatchObject({
      merch: 7,
      merchWorn: 2 | 8,
    });
    expect(parseLook({ ...base, merch: 7, merchWorn: 3 })).toEqual(
      parseLook({ ...base, merch: 7, merchWorn: 2 }),
    );
    // Only the four pieces' bits are a look, and a company is a whole, non-negative number.
    expect(parseLook({ ...base, merch: 7, merchWorn: 16 })).toBeNull();
    expect(parseLook({ ...base, merch: -1, merchWorn: 1 })).toBeNull();
    expect(parseLook({ ...base, merch: 1.5, merchWorn: 1 })).toBeNull();
  });

  test("wearing another pet starts from its original look, so the server never sees an out-of-range one", () => {
    const base = {
      style: 1,
      skin: 2,
      hair: 3,
      outfit: 4,
      glasses: 0,
      hat: 0,
      held: 0,
      back: 0,
      petwear: 0,
      merch: 0,
      merchWorn: 0,
    };
    // A dog in its 12th look, then the shop puts a dragon on: the dog's number would be out of range.
    const dog = { ...base, pet: 3, petVariant: 11 };
    expect(parseLook(wearPet(dog, 4))).toEqual({ ...base, pet: 4, petVariant: 0 });
    expect(parseLook({ ...dog, pet: 4 })).toBeNull();
    // The same pet keeps its look; no pet at all is variant 0.
    expect(wearPet(dog, 3)).toEqual(dog);
    expect(wearPet({ ...base, pet: 0, petVariant: 0 }, 1)).toEqual({ ...base, pet: 1, petVariant: 0 });
  });

  test("houses follow the top five users, averaged over as many of them as there are", () => {
    expect(houseTier(0, 0)).toBe(0);
    expect(houseTier(0, 1)).toBe(0);
    expect(houseTier(499e6, 5)).toBe(0); // under 100M each
    expect(houseTier(500e6, 5)).toBe(1); // exactly 100M each: a shack
    expect(houseTier(500e6, 40)).toBe(1); // past five, the rest don't count
    expect(houseTier(5e9, 1)).toBe(3); // one heavy user alone: their own 5B, a house
    expect(houseTier(3e9, 3)).toBe(2); // three people: 1B each, a cottage
    expect(houseTier(200e9, 5)).toBe(5);
  });
});

describe("world days", () => {
  test("Copenhagen midnight, across DST", () => {
    expect(dayKey(Date.UTC(2026, 6, 1, 21, 59))).toBe("2026-07-01"); // 23:59 CEST
    expect(dayKey(Date.UTC(2026, 6, 1, 22, 0))).toBe("2026-07-02"); // 00:00 CEST
    expect(dayKey(Date.UTC(2026, 0, 1, 22, 59))).toBe("2026-01-01"); // 23:59 CET
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  test("ranges are inclusive world days", () => {
    const now = Date.UTC(2026, 8, 29, 12);
    expect(rangeDays("today", now)).toEqual({ from: "2026-09-29", to: "2026-09-29" });
    expect(rangeDays("7d", now)).toEqual({ from: "2026-09-23", to: "2026-09-29" });
    expect(rangeDays("all", now).from).toBeNull();
  });
});

test("mentions in chat need the @; invite fields take names either way", () => {
  expect(mentionsIn("hey @Ada and @bo, not cy")).toEqual(["ada", "bo"]);
  expect(namesIn("@Ada bo, @cy  @ada")).toEqual(["ada", "bo", "cy"]);
  expect(namesIn("  ")).toEqual([]);
});

describe("pet variants", () => {
  test("petLooks counts the original and every variation", () => {
    expect(petLooks(0)).toBe(1);
    expect(petLooks(99)).toBe(1);
    expect(petLooks(1)).toBe(PET_VARIANTS[1]!.length + 1);
  });

  test("the ids are unique per pet and only for pets the shop sells", () => {
    for (const [pet, ids] of Object.entries(PET_VARIANTS)) {
      expect(new Set(ids).size).toBe(ids.length);
      expect(itemById(`pet.${pet}`)).toBeDefined();
      for (const id of ids) expect(id).toMatch(/^[a-z]+$/);
    }
  });
});

describe("ownPieceAt", () => {
  const at = (item: string, x: number, y: number, co?: number): Drop => ({
    id: x * 10 + y,
    item,
    room: "common:3",
    x,
    y,
    by: 1,
    at: 0,
    ...(co !== undefined && { co }),
  });
  const beanbag = at("furn.ε", 5, 5, 3);
  test("a company piece, a seat or a rug too, is the one faced; mine, not another company's", () => {
    expect(ownPieceAt("common:3", { x: 5, y: 6, facing: "up" }, [beanbag], 1, 3)).toBe(beanbag);
    expect(ownPieceAt("common:3", { x: 5, y: 7, facing: "up" }, [beanbag], 1, 3)).toBeUndefined();
    expect(ownPieceAt("common:3", { x: 5, y: 6, facing: "up" }, [beanbag], 1, 4)).toBeUndefined();
    expect(ownPieceAt("common:3", { x: 5, y: 5, facing: "down" }, [beanbag], 1, 3)).toBe(beanbag);
  });
  test("in an office, only the owner's; hats are not furniture", () => {
    const grass = { ...at("furn.g", 3, 3), room: "office:7" as const };
    const hat = at("hat.1", 3, 4);
    expect(ownPieceAt("office:7", { x: 4, y: 3, facing: "left" }, [grass], 7, null)).toBe(grass);
    expect(ownPieceAt("office:7", { x: 4, y: 3, facing: "left" }, [grass], 8, null)).toBeUndefined();
    expect(ownPieceAt("office:7", { x: 3, y: 5, facing: "up" }, [hat], 7, null)).toBeUndefined();
  });
});

test("a room id from the wire is one of ours, or nothing", () => {
  expect(parseRoom("town")).toBe("town");
  expect(parseRoom("shop-pets")).toBe("shop-pets");
  expect(parseRoom("office:12")).toBe("office:12");
  expect(parseRoom("common:3")).toBe("common:3");
  for (const bad of ["", "office:", "office:0", "office:-1", "hq:1x", "attic", 7, null])
    expect(parseRoom(bad)).toBeNull();
});

test("moves as text read back as they were written, whatever the room, the pose or the count", () => {
  const view = { id: 9, name: 'a "b", c;d\ne', look: { hair: "x" }, x: 3, y: -2 } as unknown as PlayerView;
  const cases: Moves[] = [
    { room: "town", join: [], m: [], leave: [] },
    { room: "office:12", join: [view], m: [[9, 3, -2, "left", "sit"]], leave: [4, 5] },
    { room: "upstairs", join: [], m: [], leave: [], asleep: 0 },
    {
      room: "hq:3",
      join: [],
      leave: [],
      asleep: 41,
      // Every facing and every state, bots (negative ids) and tiles left of the map's origin.
      m: (["up", "down", "left", "right"] as const).flatMap((facing, i) =>
        (["idle", "sit", "away", "working", "playing"] as const).map((state, j): PlayerPos => [
          i % 2 ? -(i * 5 + j) : i * 5 + j + 1000,
          j - 2,
          i * 40,
          facing,
          state,
        ]),
      ),
    },
  ];
  for (const moves of cases) {
    const text = writeMoves(moves);
    expect(typeof text).toBe("string");
    expect(readMoves(text)).toEqual(moves);
  }
});
