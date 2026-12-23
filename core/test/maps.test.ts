import { afterEach, describe, expect, test } from "bun:test";
import { BARKEEP, BARKEEP_HOME } from "../src/barkeep.ts";
import { ALL_CASE_PIECES } from "../src/cases.ts";
import { julemarkedOn } from "../src/december.ts";
import { HOME_PIECES } from "../src/home.ts";
import { JULE_GATE_DOOR, STALLS } from "../src/julemarked.ts";
import {
  doorOf,
  freePlot,
  frontOf,
  type GameMap,
  LEGEND,
  lotOf,
  MAPS,
  movedPlots,
  PLAZA,
  plotAt,
  stepOf,
  TOWN_SPAWN,
  townMap,
} from "../src/maps.ts";
import { COMPANY_FURNITURE, hqMap } from "../src/office.ts";
import { POSTERS } from "../src/posters.ts";
import {
  displayTab,
  SHOP_DOOR_CHAR,
  SHOP_IDS,
  SHOP_ROOM,
  SHOP_TABS,
  SHOPS,
  SUPPLIES_DESK,
} from "../src/shoprooms.ts";
import {
  baseMap,
  commonOfRoom,
  companyOfRoom,
  mapOf,
  memberRoomOf,
  portal,
  RAIDERS_SHOWN,
  roomEntry,
  route,
  setDrops,
} from "../src/world.ts";

/** Every tile of `map` whose legend entry says `key`: its portals (doors and stairs), or its seats. */
const tilesWith = (map: GameMap, key: "portal" | "seat") =>
  map.rows.flatMap((row, ry) =>
    Array.from(row, (_, rx) => row[rx]!).flatMap((ch, rx) =>
      LEGEND[ch]?.[key] ? [{ ch, x: rx + map.x0, y: ry + map.y0 }] : [],
    ),
  );

const AROUND = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

/** Tiles you can walk onto or stand next to (to sit, read or open a door) from (x, y). */
function reachable(map: GameMap, x: number, y: number): Set<string> {
  const seen = new Set([`${x},${y}`]);
  const queue = [[x, y] as [number, number]];
  while (queue.length) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of AROUND) {
      const nx = cx + dx;
      const ny = cy + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (map.walkable(nx, ny)) queue.push([nx, ny]);
    }
  }
  return seen;
}

/** Whether a tile the walk reached lies beside (x, y), so someone can stand there and face it. */
const reachableBeside = (map: GameMap, seen: Set<string>, x: number, y: number) =>
  AROUND.some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`) && map.walkable(x + dx, y + dy));

describe("maps", () => {
  for (const map of Object.values(MAPS)) {
    test(`${map.id}: rectangular, every tile in the legend`, () => {
      for (const row of map.rows) expect(row.length).toBe(map.width);
      for (const row of map.rows) for (const ch of row) expect(LEGEND[ch]).toBeDefined();
    });
  }

  test("town: grows around its companies, and the spawn reaches every door, bench and the Inn", () => {
    // A dozen companies, with a clearing left by one that closed.
    const plots = Array.from({ length: 12 }, (_, i) => i).filter((p) => p !== 4);
    const town = townMap(plots);
    for (const row of town.rows) expect(row.length).toBe(town.width);
    for (const row of town.rows) for (const ch of row) expect(LEGEND[ch]).toBeDefined();
    expect(town.walkable(...TOWN_SPAWN)).toBe(true);
    const seen = reachable(town, ...TOWN_SPAWN);
    expect(town.find("D")).toHaveLength(plots.length);
    for (const plot of plots) {
      expect(town.at(...doorOf(plot))).toBe("D");
      expect(seen.has(doorOf(plot).join(","))).toBe(true);
    }
    for (const ch of ["I", "B", "N", "o", "G"])
      for (const t of town.find(ch)) expect(seen.has(t.join(","))).toBe(true);
    expect(town.x0).toBeLessThan(0);
  });

  test("town: what is tall stands north of the square, and south of it there is only lawn and paving", () => {
    // The camera looks from the south-east: a building south of the square would hide it behind its roof.
    const town = townMap([]);
    for (const ch of ["H", "I", "Ŵ", "~"])
      for (const [x, y] of town.find(ch)) if (x <= 20) expect(y).toBeLessThan(PLAZA.top);
    for (let y = PLAZA.bottom + 1; y < 18; y++)
      for (let x = 1; x < 20; x++) expect('.:"').toContain(town.at(x, y));
    // The Inn's door leads straight down into the square, and the square out to the road south of it.
    const [ix, iy] = town.find("I")[0]!;
    for (let y = iy + 1; y <= PLAZA.top; y++) expect(town.walkable(ix, y)).toBe(true);
    for (let y = PLAZA.bottom; y <= 18; y++) expect(town.walkable(TOWN_SPAWN[0], y)).toBe(true);
    expect(town.at(...TOWN_SPAWN)).toBe(":");
  });

  test("town: a new company gets the lowest free site: a clearing first, else the next one out", () => {
    expect(freePlot([])).toBe(0);
    expect(freePlot([0, 1, 2])).toBe(3);
    expect(freePlot([0, 2, 3])).toBe(1);
  });

  test("town: nobody's house moves when the town grows, and nothing of it is built over", () => {
    const few = townMap([0, 1, 2]);
    const many = townMap(Array.from({ length: 40 }, (_, i) => i));
    for (const plot of [0, 1, 2]) {
      const { x, y, w, h } = lotOf(plot);
      for (let ty = y; ty < y + h; ty++)
        for (let tx = x; tx < x + w; tx++) {
          expect("HD").toContain(many.at(tx, ty));
          expect(many.at(tx, ty)).toBe(few.at(tx, ty));
        }
    }
    // The lanes of a small town are all still there in a big one.
    for (const [x, y] of few.find(",")) expect(many.at(x, y)).toBe(",");
  });

  test("town: a company's door leads to it, and to nobody else", () => {
    townMap([0, 1, 2, 3, 4, 5]);
    for (let plot = 0; plot < 6; plot++) expect(plotAt(...doorOf(plot))).toBe(plot);
    expect(plotAt(...TOWN_SPAWN)).toBeNull();
    // Both ways a house can face, so there is a street with corners in it.
    expect(new Set([0, 1, 2, 3, 4, 5].map((p) => frontOf(...doorOf(p))))).toEqual(new Set(["down", "right"]));
  });

  test("town: no two buildings touch, and none stands in another's front garden", () => {
    const lots = [...SHOP_IDS, "julemarked" as const, ...Array.from({ length: 60 }, (_, i) => i)].map(lotOf);
    for (const [i, a] of lots.entries()) {
      const { out } = stepOf(...a.door);
      for (const [j, b] of lots.entries()) {
        if (i === j) continue;
        const apart = a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y;
        expect(apart).toBe(true);
        const [ox, oy] = out;
        expect(ox >= b.x && ox < b.x + b.w && oy >= b.y && oy < b.y + b.h).toBe(false);
      }
    }
  });

  test("town: the same tiles every time, whatever order the plots come in", () => {
    expect(townMap([3, 0, 5, 1]).rows).toEqual(townMap([0, 1, 3, 5]).rows);
  });

  test("town: everywhere there is grass to stand on, you can walk to", () => {
    for (const n of [0, 7, 40]) {
      const town = townMap(Array.from({ length: n }, (_, i) => i));
      const seen = reachable(town, ...TOWN_SPAWN);
      for (const ch of [".", '"', ",", ":"])
        for (const t of town.find(ch)) expect(seen.has(t.join(",")), `${n}: ${ch} ${t}`).toBe(true);
    }
  });

  test("town: companies from when it was a grid of blocks get sites, nearest the square first, once", () => {
    const old = (bx: number, by: number) => (by + 500) * 1000 + (bx + 500);
    const moved = movedPlots([old(4, 4), old(2, 0), old(-1, 0)]);
    expect(moved.get(old(4, 4))).toBe(2);
    expect(new Set(moved.values())).toEqual(new Set([0, 1, 2]));
    // One that already has a site keeps it, and nobody else gets it.
    expect(movedPlots([0, old(2, 0), 2])).toEqual(new Map([[old(2, 0), 1]]));
    expect(movedPlots([0, 1, 7]).size).toBe(0);
  });

  test("dungeon: a war desk in front of every seat, one per raider shown, all on aisles you can walk", () => {
    const map = MAPS.dungeon;
    expect(map.find("x")).toHaveLength(1);
    const seats = map.find("r");
    expect(seats).toHaveLength(RAIDERS_SHOWN);
    const entry = roomEntry("dungeon");
    const seen = reachable(map, entry.x, entry.y);
    for (const [x, y] of seats) {
      expect(map.at(x, y - 1)).toBe("l");
      expect(seen.has(`${x},${y}`)).toBe(true);
    }
    // You can walk up to the boss.
    expect(map.find("Z").some((t) => seen.has(t.join(",")))).toBe(true);
  });

  for (const id of ["hq", "inn", "basement"] as const) {
    test(`${id}: one exit, and every bed and chair is reachable from it`, () => {
      const map = MAPS[id];
      expect(map.find("x")).toHaveLength(1);
      const entry = roomEntry(id === "hq" ? "hq:1" : id);
      const seen = reachable(map, entry.x, entry.y);
      for (const ch of ["b", "c"]) for (const t of map.find(ch)) expect(seen.has(t.join(","))).toBe(true);
    });
  }

  describe("the net cafe's tables", () => {
    const map = MAPS.basement;
    const entry = roomEntry("basement");
    const seen = reachable(map, entry.x, entry.y);
    const box = (ch: string) => {
      const t = map.find(ch);
      const xs = t.map(([x]) => x);
      const ys = t.map(([, y]) => y);
      return [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1, t.length];
    };

    test("one 4x2 poker table with six chairs, one 3x2 roulette table with four spots on each side", () => {
      expect(box("♠")).toEqual([4, 2, 8]);
      expect(map.find("♣")).toHaveLength(6);
      expect(box("♦")).toEqual([3, 2, 6]);
      expect(box("♥")).toEqual([4, 4, 8]);
      expect(map.kind(...map.find("♥")[0]!).roulette).toBe(true);
      expect(map.walkable(...map.find("♦")[0]!)).toBe(false);
      expect(map.walkable(...map.find("♠")[0]!)).toBe(false);
    });

    test("the spots sit right above and below the table, and every walkable tile is reachable from the stairs", () => {
      const table = map.find("♦");
      const top = Math.min(...table.map(([, y]) => y));
      const bottom = Math.max(...table.map(([, y]) => y));
      const rows = map.find("♥").map(([, y]) => y);
      expect(rows.filter((y) => y === top - 1)).toHaveLength(4);
      expect(rows.filter((y) => y === bottom + 1)).toHaveLength(4);
      const spotXs = map.find("♥").map(([x]) => x);
      for (const [x] of table) expect(spotXs).toContain(x);
      for (let y = 0; y < map.height; y++)
        for (let x = 0; x < map.width; x++)
          if (map.walkable(x, y)) expect(seen.has(`${x},${y}`), `${x},${y}`).toBe(true);
    });

    test("the Tavern has neither table", () => {
      for (const ch of ["♠", "♣", "♦", "♥"]) expect(MAPS.inn.find(ch)).toHaveLength(0);
    });
  });

  describe("the Tavern", () => {
    const map = MAPS.inn;
    const entry = roomEntry("inn");
    const seen = reachable(map, entry.x, entry.y);
    const cells = (ch: string) => map.find(ch);

    test("28x19 (26x16 inside), one exit, the door steps in just above it", () => {
      expect([map.width, map.height]).toEqual([28, 19]);
      expect(map.name).toBe("The Tavern");
      expect(cells("x")).toEqual([[13, 18]]);
      expect([entry.x, entry.y]).toEqual([13, 17]);
      expect(map.walkable(entry.x, entry.y)).toBe(true);
    });

    test("every chair, stool, sofa and bench is reachable from the door", () => {
      for (const ch of ["c", "v", "s", "B"]) {
        expect(cells(ch).length).toBeGreaterThan(0);
        for (const t of cells(ch)) expect(seen.has(t.join(","))).toBe(true);
      }
    });

    test("the bar is sealed: the barkeep's cell can't be reached from the room", () => {
      expect(map.walkable(BARKEEP_HOME.x, BARKEEP_HOME.y)).toBe(true);
      expect(seen.has(`${BARKEEP_HOME.x},${BARKEEP_HOME.y}`)).toBe(false);
      expect(BARKEEP.home).toEqual(BARKEEP_HOME);
      // Everything behind the bar line is rug or shelf, never `_`.
      for (let x = 1; x <= 9; x++) expect(map.at(x, 3)).toBe("=");
      for (const t of cells("=").filter(([x, y]) => y === 3 && x < 10))
        expect(seen.has(t.join(","))).toBe(false);
    });

    test("the boards, the tap, the tip jar and the coat stands are all there, each walkable up to", () => {
      for (const ch of [
        "a",
        "y",
        "$",
        "m",
        "A",
        "P",
        "f",
        "n",
        "e",
        "h",
        "K",
        "o",
        "z",
        "J",
        "O",
        "S",
        "u",
      ]) {
        expect(cells(ch).length).toBeGreaterThan(0);
        const standable = cells(ch).some(([x, y]) => reachableBeside(map, seen, x, y));
        expect(standable).toBe(true);
      }
      expect(cells("A")).toHaveLength(4);
      expect(cells("P")).toHaveLength(2);
      expect(LEGEND.y!.serves).toBe(true);
      expect(LEGEND.$!.tosses).toBe(true);
      // The tip jar sits on the bar, within the tap's run; no fountain indoors.
      expect(cells("$")).toEqual([[8, 4]]);
      expect(cells("F")).toHaveLength(0);
      // The stage is walkable; the stairs are in the corners.
      expect(LEGEND.e!.walk).toBe(true);
      expect(cells("S")).toEqual([[26, 16]]);
      expect(cells("u")).toEqual([[1, 17]]);
    });

    test("the stage can be walked across", () => {
      for (const t of cells("e")) expect(seen.has(t.join(","))).toBe(true);
    });
  });
});

describe("the shops", () => {
  const none = new Map();
  const towns = [townMap([]), townMap(Array.from({ length: 12 }, (_, i) => i))];

  test("they stand where they are however many companies there are", () => {
    for (const id of SHOP_IDS) {
      const [door] = towns[0]!.find(SHOP_DOOR_CHAR[id]);
      expect(towns[1]!.find(SHOP_DOOR_CHAR[id])).toEqual([door!]);
      expect(lotOf(id).door).toEqual(door!);
    }
  });

  test("a town of a few hundred companies builds, quickly, and every door can be walked to", () => {
    const plots = Array.from({ length: 300 }, (_, i) => i);
    const started = performance.now();
    const town = townMap(plots);
    expect(performance.now() - started).toBeLessThan(5000);
    expect(town.width * town.height).toBeLessThan(100_000);
    const seen = reachable(town, ...TOWN_SPAWN);
    for (const ch of [...SHOP_IDS.map((id) => SHOP_DOOR_CHAR[id]), "D"])
      for (const door of town.find(ch)) expect(seen.has(door.join(","))).toBe(true);
    expect(town.find("D")).toHaveLength(plots.length);
  });

  for (const [i, town] of towns.entries()) {
    test(`town ${i}: each storefront has one door, reachable from the spawn, and a 5x4 front`, () => {
      const seen = reachable(town, ...TOWN_SPAWN);
      for (const id of SHOP_IDS) {
        const doors = town.find(SHOP_DOOR_CHAR[id]);
        expect(doors).toHaveLength(1);
        expect(seen.has(doors[0]!.join(","))).toBe(true);
        expect(LEGEND[SHOP_DOOR_CHAR[id]]!.portal).toBe(true);
        const [dx, dy] = doors[0]!;
        // The door is in the middle of the front's bottom row, and the street below it is open.
        expect(town.at(dx - 2, dy)).toBe("Ħ");
        expect(town.at(dx + 2, dy - 3)).toBe("Ħ");
        expect(town.walkable(dx, dy + 1)).toBe(true);
        expect(town.find("Ħ")).toHaveLength(SHOP_IDS.length * 19);
      }
    });
  }

  for (const id of SHOP_IDS) {
    const shop = SHOPS[id];
    const map = MAPS[SHOP_ROOM[id]];
    const entry = roomEntry(SHOP_ROOM[id]);
    const seen = reachable(map, entry.x, entry.y);

    test(`${id}: ${shop.w}x${shop.d} inside like the 3D room, one exit, the entry steps in above it`, () => {
      expect([map.width, map.height]).toEqual([shop.w + 2, shop.d + 3]);
      for (const row of map.rows) expect(row.length).toBe(map.width);
      expect(map.name).toBe(shop.name);
      expect(map.find("x")).toEqual([shop.door]);
      expect([entry.x, entry.y]).toEqual([shop.door[0], shop.door[1] - 1]);
      expect(map.walkable(entry.x, entry.y)).toBe(true);
    });

    test(`${id}: the counter, the keeper's spot, every seat and every display can be reached`, () => {
      expect(map.kind(...shop.counter).counter).toBe(true);
      expect(map.walkable(...shop.keeper)).toBe(true);
      expect(shop.displays.length).toBeGreaterThan(0);
      expect(reachableBeside(map, seen, ...shop.counter)).toBe(true);
      for (const [x, y, tab] of shop.displays) {
        expect(map.kind(x, y).shop).toBe(id);
        expect(displayTab(id, x, y)).toBe(tab);
        expect(reachableBeside(map, seen, x, y)).toBe(true);
      }
      for (const s of tilesWith(map, "seat"))
        expect(seen.has(`${s.x},${s.y}`) || reachableBeside(map, seen, s.x, s.y)).toBe(true);
    });

    test(`${id}: every display opens a tab this shop carries`, () => {
      for (const [, , tab] of shop.displays)
        expect(tab === "look" ? id === "barber" : SHOP_TABS[id].includes(tab)).toBe(true);
    });

    test(`${id}: the door leads in from the town and back out below the storefront`, () => {
      const [dx, dy] = MAPS.town.find(SHOP_DOOR_CHAR[id])[0]!;
      expect(portal("town", { ch: SHOP_DOOR_CHAR[id], x: dx, y: dy }, null, none)).toEqual(entry);
      expect(portal(SHOP_ROOM[id], { ch: "x", x: shop.door[0], y: shop.door[1] }, null, none)).toEqual({
        room: "town",
        x: dx,
        y: dy + 1,
        facing: "down",
      });
    });
  }

  test("the Tavern: its size, its ways out and its seats", () => {
    expect([MAPS.inn.width, MAPS.inn.height]).toEqual([28, 19]);
    expect(
      tilesWith(MAPS.inn, "portal")
        .map((d) => d.ch)
        .sort(),
    ).toEqual(["S", "u", "x"]);
    expect(tilesWith(MAPS.inn, "seat").length).toBeGreaterThan(20);
  });
});

describe("Møbelhuset sells everything a room needs, at displays you walk up to", () => {
  const shop = SHOPS.furniture;
  const map = MAPS[SHOP_ROOM.furniture];
  const entry = roomEntry(SHOP_ROOM.furniture);
  const seen = reachable(map, entry.x, entry.y);

  test("it has tabs for furniture, wallpaper and floors, monitors and company supplies", () => {
    expect(SHOP_TABS.furniture).toEqual(["furniture", "decor", "desk", "company"]);
    for (const tab of SHOP_TABS.furniture)
      expect(shop.displays.filter(([, , t]) => t === tab).length).toBeGreaterThanOrEqual(5);
  });

  test("the monitor setups, the wallpaper and floor samples and the supplies desk each open their tab", () => {
    expect(displayTab("furniture", 3, 3)).toBe("desk");
    expect(displayTab("furniture", 15, 3)).toBe("desk");
    expect(displayTab("furniture", 0, 3)).toBe("decor");
    expect(displayTab("furniture", 0, 18)).toBe("decor");
    const [sx, sy] = SUPPLIES_DESK;
    expect(displayTab("furniture", sx, sy)).toBe("company");
    expect(displayTab("furniture", sx + 1, sy)).toBe("company");
  });

  test("a customer can stand at every tab's display tiles", () => {
    for (const tab of SHOP_TABS.furniture) {
      const tiles = shop.displays.filter(([, , t]) => t === tab);
      expect(tiles.filter(([x, y]) => reachableBeside(map, seen, x, y)).length).toBe(tiles.length);
    }
    const [sx, sy] = SUPPLIES_DESK;
    expect(map.kind(sx, sy).shop).toBe("furniture");
    expect(reachableBeside(map, seen, sx, sy) && reachableBeside(map, seen, sx + 1, sy)).toBe(true);
  });
});

describe("the Julemarked", () => {
  const none = new Map();
  const at = (iso: string) => Date.parse(iso);
  const town = townMap([]);

  test("its gate stands by the square, where it always stood, however many companies there are", () => {
    expect(town.find(JULE_GATE_DOOR)).toHaveLength(3);
    expect(townMap([0, 1, 2, 3, 4, 5, 6, 7]).find(JULE_GATE_DOOR)).toEqual([...town.find(JULE_GATE_DOOR)]);
    const seen = reachable(town, ...TOWN_SPAWN);
    for (const door of town.find(JULE_GATE_DOOR)) expect(seen.has(door.join(","))).toBe(true);
  });

  test("its tile characters are its own: no legend entry of anything else, and every one answers E with a legend entry", () => {
    const chars = [JULE_GATE_DOOR, "Ǻ", "Ȝ", ...STALLS.map((s) => s.ch)];
    expect(new Set(chars).size).toBe(chars.length);
    const others = new Set(
      [...HOME_PIECES, ...ALL_CASE_PIECES, ...POSTERS, ...COMPANY_FURNITURE].map((p) => p.ch),
    );
    for (const ch of chars) {
      expect(others.has(ch)).toBe(false);
      expect(LEGEND[ch]).toBeDefined();
      expect(Object.values(SHOP_DOOR_CHAR)).not.toContain(ch);
    }
    expect(LEGEND[JULE_GATE_DOOR]?.portal).toBe(true);
    for (const s of STALLS) expect(LEGEND[s.ch]?.text).toBeTruthy();
  });

  test("the market is a walled courtyard with one exit, its stalls and tree reachable and in front of free floor", () => {
    const map = MAPS.julemarked;
    expect(map.find("x")).toHaveLength(1);
    const entry = roomEntry("julemarked");
    expect(map.walkable(entry.x, entry.y)).toBe(true);
    const seen = reachable(map, entry.x, entry.y);
    for (const s of STALLS) {
      expect(map.find(s.ch)).toHaveLength(15);
      // Its counter row is faced from the floor below.
      for (let dx = 0; dx < 5; dx++) expect(seen.has(`${s.x + dx},${s.y + 2}`)).toBe(true);
    }
    expect(map.find("Ȝ")).toHaveLength(4);
  });

  test("the gate leads in only while the market is open, and the market leads back out through it", () => {
    const [door] = town.find(JULE_GATE_DOOR);
    const gate = { ch: JULE_GATE_DOOR, x: door![0], y: door![1] };
    const open = at("2026-11-13T12:00:00Z");
    expect(portal("town", gate, null, none, [], open)).toEqual(roomEntry("julemarked"));
    const shut = portal("town", gate, null, none, [], at("2026-07-01T12:00:00Z"));
    expect(shut).toHaveProperty("notice");
    const out = portal("julemarked", { ch: "x", x: 11, y: 15 }, null, none, [], open);
    if ("notice" in out) throw new Error(out.notice);
    expect(out).toMatchObject({ room: "town", facing: "down" });
    expect(town.walkable(out.x, out.y)).toBe(true);
  });

  test("julemarkedOn: J-dag through 26 December, Copenhagen time", () => {
    // J-dag 2026 is Friday 6 November.
    expect(julemarkedOn(at("2026-11-05T12:00:00Z"))).toBe(false);
    expect(julemarkedOn(at("2026-11-05T22:30:00Z"))).toBe(false); // 23:30 on 5 November in Copenhagen
    expect(julemarkedOn(at("2026-11-05T23:30:00Z"))).toBe(true); // 00:30 on J-dag
    expect(julemarkedOn(at("2026-11-13T12:00:00Z"))).toBe(true);
    expect(julemarkedOn(at("2026-12-24T12:00:00Z"))).toBe(true);
    expect(julemarkedOn(at("2026-12-26T22:30:00Z"))).toBe(true); // 23:30 on the 26th
    expect(julemarkedOn(at("2026-12-26T23:30:00Z"))).toBe(false); // 00:30 on the 27th
    expect(julemarkedOn(at("2027-01-10T12:00:00Z"))).toBe(false);
    expect(julemarkedOn(at("2026-10-31T12:00:00Z"))).toBe(false);
    // The earliest J-dag (1 November 2024) and the day before the next one (7 November 2025).
    expect(julemarkedOn(at("2024-10-31T12:00:00Z"))).toBe(false);
    expect(julemarkedOn(at("2024-11-01T12:00:00Z"))).toBe(true);
    expect(julemarkedOn(at("2024-12-26T12:00:00Z"))).toBe(true);
    expect(julemarkedOn(at("2024-12-27T12:00:00Z"))).toBe(false);
    expect(julemarkedOn(at("2025-11-06T12:00:00Z"))).toBe(false); // J-dag 2025 is the 7th
    expect(julemarkedOn(at("2025-11-07T12:00:00Z"))).toBe(true);
  });
});

describe("the company common room", () => {
  const plots = new Map([[9, { id: 7, name: "Arox" }]]);
  const map = MAPS.common;
  afterEach(() => setDrops("common:7", []));

  // `route` ends one step short of a blocked tile: a way to a neighbour of the tile means someone can face it.
  const standable = (x: number, y: number) => {
    const entry = roomEntry("common:7");
    return [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ].some(([dx, dy]) => {
      const [nx, ny] = [x + dx!, y + dy!];
      return map.walkable(nx, ny) && route(map, [entry.x, entry.y], [nx, ny]) !== null;
    });
  };

  test("24x14, one exit, rectangular, every tile in the legend", () => {
    expect([map.width, map.height]).toEqual([24, 14]);
    expect(map.name).toBe("Common room");
    expect(map.find("x")).toEqual([[11, 13]]);
    for (const row of map.rows) for (const ch of row) expect(LEGEND[ch]).toBeDefined();
  });

  test("room ids: common:<company> is its own room, owned by that company", () => {
    expect(commonOfRoom("common:7")).toBe(7);
    expect(companyOfRoom("common:7")).toBeNull();
    expect(memberRoomOf("common:7")).toBe(7);
    expect(memberRoomOf("hq:7")).toBe(7);
    expect(memberRoomOf("inn")).toBeNull();
    expect(baseMap("common:7")).toBe(MAPS.common);
  });

  test("stairs both ways: the house's `u` goes up, the common room's exit comes back below it", () => {
    const [ux, uy] = MAPS.hq.find("u")[0]!;
    expect(MAPS.hq.at(ux, uy)).toBe("u");
    expect(hqMap([]).at(ux, uy)).toBe("u");
    expect(MAPS.hq.walkable(ux, uy - 1)).toBe(true);
    const up = portal("hq:7", { ch: "u", x: ux, y: uy }, 7, plots);
    expect(up).toEqual(roomEntry("common:7"));
    expect(up).toMatchObject({ room: "common:7", x: 11, y: 12, facing: "up" });
    const [ex, ey] = map.find("x")[0]!;
    const down = portal("common:7", { ch: "x", x: ex, y: ey }, 7, plots);
    expect(down).toEqual({ room: "hq:7", x: ux, y: uy - 1, facing: "up" });
    expect(mapOf("hq:7").walkable(ux, uy - 1)).toBe(true);
  });

  test("members only: another company's stairs and a freelancer's are locked", () => {
    const [ux, uy] = MAPS.hq.find("u")[0]!;
    expect(portal("hq:7", { ch: "u", x: ux, y: uy }, 8, plots)).toEqual({
      notice: "🔒 The common room is for members only.",
    });
    expect("notice" in portal("hq:7", { ch: "u", x: ux, y: uy }, null, plots)).toBe(true);
  });

  test("the house's own exit still goes out the door", () => {
    expect(
      portal("hq:7", { ch: "x", x: 11, y: 13 }, 7, new Map([[9, { id: 7, name: "Arox" }]])),
    ).toMatchObject({
      room: "town",
    });
  });

  test("every seat can be walked up to from the stairs, and seats are proper sit anchors", () => {
    const seats = map.rows.flatMap((row, y) =>
      [...row].flatMap((ch, x) => (map.kind(x, y).seat ? [{ x, y, ch }] : [])),
    );
    expect(seats.length).toBeGreaterThanOrEqual(12);
    // A long sofa, armchairs, beanbags and kitchen stools.
    for (const ch of ["s", "μ", "ε", "v"]) expect(seats.some((s) => s.ch === ch)).toBe(true);
    for (const seat of seats) {
      expect(LEGEND[seat.ch]!.seat).toBeDefined();
      expect(map.walkable(seat.x, seat.y)).toBe(false);
      expect(standable(seat.x, seat.y)).toBe(true);
    }
  });

  test("the zones hold what they say, and everything is reachable", () => {
    const ZONES = {
      stage: { x: 1, y: 4, w: 6, h: 2 },
      lounge: { x: 8, y: 7, w: 8, h: 5 },
      kitchen: { x: 15, y: 2, w: 8, h: 2 },
      games: { x: 17, y: 7, w: 5, h: 3 },
      petCorner: { x: 1, y: 11, w: 3, h: 2 },
      wall: { x: 7, y: 1, w: 4, h: 1 },
    };
    const at = (z: { x: number; y: number; w: number; h: number }) =>
      Array.from({ length: z.h }, (_, j) =>
        Array.from({ length: z.w }, (_, i) => map.at(z.x + i, z.y + j)).join(""),
      ).join("");
    expect(at(ZONES.stage)).toContain("ξξ");
    expect(at(ZONES.stage).split("e").length).toBeGreaterThan(8);
    expect(at(ZONES.lounge)).toContain("tt");
    expect(at(ZONES.lounge)).toContain("ssssss");
    expect(at(ZONES.kitchen)).toContain("ψπππααo");
    expect(at(ZONES.games)).toContain("θθθ");
    expect(at(ZONES.games)).toContain("φφ");
    expect(at(ZONES.petCorner)).toContain("Q");
    expect(at(ZONES.wall)).toBe("ΘΘΘΘ");
    expect(map.find("Θ")).toHaveLength(4);
    expect(map.find("Ψ").length).toBeGreaterThanOrEqual(6);
    // The stage is walkable; the coffee machine and the espresso bar pour.
    expect(LEGEND.e!.walk).toBe(true);
    expect(LEGEND.o!.pours && LEGEND.α!.pours).toBe(true);
    for (const ch of ["e", "ψ", "π", "α", "o", "θ", "φ", "Q", "t", "ξ", "Θ", "k", "Ψ"])
      expect(map.find(ch).some(([x, y]) => standable(x, y))).toBe(true);
  });

  test("company furniture put out here is drawn into the room; its legend chars exist", () => {
    const sofa = COMPANY_FURNITURE.find((f) => f.art === "beanbag")!;
    setDrops("common:7", [
      { id: 1, item: `furn.${sofa.ch}`, room: "common:7", x: 3, y: 9, by: 1, at: 0, co: 7 },
    ]);
    expect(mapOf("common:7").at(3, 9)).toBe(sofa.ch);
    expect(mapOf("common:7").kind(3, 9).seat).toBe("sofa");
    // The same map object until something changes; the house stays untouched.
    expect(mapOf("common:7")).toBe(mapOf("common:7"));
    expect(mapOf("hq:7").at(3, 9)).not.toBe(sofa.ch);
  });
});
