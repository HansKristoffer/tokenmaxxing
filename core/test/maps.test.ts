import { afterEach, describe, expect, test } from "bun:test";
import { BARKEEP, BARKEEP_HOME } from "../src/barkeep.ts";
import { ALL_CASE_PIECES } from "../src/cases.ts";
import { julemarkedOn } from "../src/december.ts";
import { HOME_PIECES } from "../src/home.ts";
import { JULE_GATE_DOOR, JULEMARKED_BLOCK, STALLS } from "../src/julemarked.ts";
import {
  blocksOutward,
  doorOf,
  frontier,
  type GameMap,
  julemarkedBlock,
  LEGEND,
  MAPS,
  PLAZA,
  plotBlock,
  plotId,
  SHOP_BLOCKS,
  shopBlocks,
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
    // Companies on every side, with a gap left by one that closed (a park).
    let plots: number[] = [];
    for (let i = 0; i < 12; i++) plots.push(frontier(plots)[i % 3]!);
    plots = plots.filter((_, i) => i !== 4);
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
      for (const [, y] of town.find(ch)) expect(y).toBeLessThan(PLAZA.top);
    for (let y = PLAZA.bottom + 1; y < 18; y++)
      for (let x = 1; x < 20; x++) expect('.:"').toContain(town.at(x, y));
    // The Inn's door leads straight down into the square, and the square out to the road south of it.
    const [ix, iy] = town.find("I")[0]!;
    for (let y = iy + 1; y <= PLAZA.top; y++) expect(town.walkable(ix, y)).toBe(true);
    for (let y = PLAZA.bottom; y <= 18; y++) expect(town.walkable(TOWN_SPAWN[0], y)).toBe(true);
    expect(town.at(...TOWN_SPAWN)).toBe(":");
  });

  test("town: you can build on any empty block next to it, nearest the square first", () => {
    const first = frontier([]);
    expect(first).toHaveLength(5); // around the 2×2 core, less the blocks Natmarked, Torvehallen and the Julemarked gate stand on
    expect(first).not.toContain(plotId(0, 0));
    const next = frontier([plotId(2, 0)]);
    expect(next).toContain(plotId(3, 0));
    expect(next).not.toContain(plotId(2, 0));
    for (const p of next) expect(plotId(...plotBlock(p))).toBe(p);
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
  const corner = new Set([plotId(0, 0), plotId(1, 0), plotId(0, 1), plotId(1, 1)]);
  const reservedShops = new Set([
    ...SHOP_IDS.map((id) => plotId(...SHOP_BLOCKS[id])),
    plotId(...JULEMARKED_BLOCK),
  ]);
  // A busy town, so the shops sit among companies on every side.
  const plots: number[] = [];
  for (let i = 0; i < 12; i++) plots.push(frontier(plots)[i % 3]!);
  const towns = [townMap([]), townMap(plots)];

  test("companies never build on a shop's block", () => {
    const blocks = SHOP_IDS.map((id) => plotId(...SHOP_BLOCKS[id]));
    expect(frontier([]).filter((p) => blocks.includes(p))).toEqual([]);
    for (const p of plots) expect(blocks).not.toContain(p);
  });

  test("a company that held a shop's block before the shop moves the shop, not the house", () => {
    const held = plotId(...SHOP_BLOCKS.natmarked);
    const old = [held, ...frontier([held]).slice(0, 4)];
    const placed = shopBlocks(old);
    expect(placed.natmarked).not.toEqual(SHOP_BLOCKS.natmarked);
    expect(old).not.toContain(plotId(...placed.natmarked));
    expect(new Set(Object.values(placed).map(([x, y]) => plotId(x, y))).size).toBe(SHOP_IDS.length);
    expect(frontier(old)).not.toContain(plotId(...placed.natmarked));
    expect(frontier(old)).not.toContain(held);
    const town = townMap(old);
    expect(town.find("Ħ")).toHaveLength(SHOP_IDS.length * 19);
    for (const id of SHOP_IDS) expect(town.find(SHOP_DOOR_CHAR[id])).toHaveLength(1);
    expect(town.find("D")).toHaveLength(old.length);
    expect(reachable(town, ...TOWN_SPAWN).has(town.find(SHOP_DOOR_CHAR.natmarked)[0]!.join(","))).toBe(true);
  });

  describe("growing the town", () => {
    const fromSquare = ([bx, by]: [number, number]) => Math.hypot(bx + 0.5 - 1, by + 0.5 - 1);
    const take = (n: number) => {
      const out: [number, number][] = [];
      for (const block of blocksOutward()) {
        out.push(block);
        if (out.length === n) break;
      }
      return out;
    };

    test("blocksOutward goes nearest the square first, ties by plot number, each block once", () => {
      const first = take(600);
      expect(new Set(first.map(([x, y]) => plotId(x, y))).size).toBe(600);
      // The same order as sorting a window that is certainly wide enough.
      const window: [number, number][] = [];
      for (let by = -15; by <= 16; by++) for (let bx = -15; bx <= 16; bx++) window.push([bx, by]);
      const sorted = window.sort((a, b) => fromSquare(a) - fromSquare(b) || plotId(...a) - plotId(...b));
      expect(first).toEqual(sorted.slice(0, 600));
      // The core is the nearest four.
      expect(new Set(first.slice(0, 4).map(([x, y]) => plotId(x, y)))).toEqual(
        new Set([plotId(0, 0), plotId(1, 0), plotId(0, 1), plotId(1, 1)]),
      );
    });

    test("a shop that is moved takes the nearest free block, wherever that is", () => {
      // A company on three shop blocks and on every block nearer the square than a few free ones.
      const held = [SHOP_BLOCKS.natmarked, SHOP_BLOCKS.market, SHOP_BLOCKS.pets].map(([x, y]) =>
        plotId(x, y),
      );
      const near = take(40)
        .map(([x, y]) => plotId(x, y))
        .filter((p) => !reservedShops.has(p));
      const plots = [...new Set([...held, ...near])].filter((p) => !corner.has(p));
      const placed = shopBlocks(plots);
      const wanted = take(300)
        .map(([x, y]) => plotId(x, y))
        .filter((p) => !plots.includes(p) && !corner.has(p) && !reservedShops.has(p));
      // Moved in the shops' own order: the pet shop, Natmarked, the hall.
      expect([placed.pets, placed.natmarked, placed.market].map(([x, y]) => plotId(x, y))).toEqual(
        wanted.slice(0, 3),
      );
      // The shops that kept their blocks did not move.
      expect(placed.furniture).toEqual(SHOP_BLOCKS.furniture);
    });

    test("a town of a few hundred companies builds, quickly, and every door can be walked to", () => {
      const plots: number[] = [];
      while (plots.length < 300) plots.push(frontier(plots)[0]!);
      const started = performance.now();
      const town = townMap(plots);
      expect(performance.now() - started).toBeLessThan(500);
      expect(town.width * town.height).toBeLessThan(300_000);
      const seen = reachable(town, ...TOWN_SPAWN);
      for (const id of SHOP_IDS) {
        const [door] = town.find(SHOP_DOOR_CHAR[id]);
        expect(door, id).toBeDefined();
        expect(seen.has(door!.join(","))).toBe(true);
      }
      expect(town.find("D")).toHaveLength(plots.length);
    });

    test("the shops still find blocks when the houses reach far out", () => {
      const far: number[] = [];
      for (let by = -12; by <= 13; by++)
        for (let bx = -12; bx <= 13; bx++) if (!corner.has(plotId(bx, by))) far.push(plotId(bx, by));
      const placed = shopBlocks(far);
      const ids = SHOP_IDS.map((id) => plotId(...placed[id]));
      expect(new Set(ids).size).toBe(SHOP_IDS.length);
      for (const [bx, by] of Object.values(placed)) {
        expect(Number.isInteger(bx) && Number.isInteger(by)).toBe(true);
        expect(far).not.toContain(plotId(bx, by));
      }
      const town = townMap(far);
      const seen = reachable(town, ...TOWN_SPAWN);
      for (const id of SHOP_IDS) expect(seen.has(town.find(SHOP_DOOR_CHAR[id])[0]!.join(","))).toBe(true);
    });
  });

  describe("a town with every block round the square taken", () => {
    // A company can hold any block, the shops' included, so this is the worst case for the shops.
    const full: number[] = [];
    for (let by = -4; by <= 5; by++)
      for (let bx = -4; bx <= 5; bx++) if (!corner.has(plotId(bx, by))) full.push(plotId(bx, by));

    test("every shop still gets a block of its own, outside the houses", () => {
      const placed = shopBlocks(full);
      const ids = SHOP_IDS.map((id) => plotId(...placed[id]));
      for (const [bx, by] of Object.values(placed)) {
        expect(Number.isInteger(bx)).toBe(true);
        expect(Number.isInteger(by)).toBe(true);
      }
      expect(new Set(ids).size).toBe(SHOP_IDS.length);
      for (const id of ids) {
        expect(full).not.toContain(id);
        expect(corner.has(id)).toBe(false);
      }
    });

    test("and each door is reachable from the spawn, with the street below it open", () => {
      const town = townMap(full);
      const seen = reachable(town, ...TOWN_SPAWN);
      for (const id of SHOP_IDS) {
        const doors = town.find(SHOP_DOOR_CHAR[id]);
        expect(doors).toHaveLength(1);
        const [dx, dy] = doors[0]!;
        expect(seen.has(`${dx},${dy}`)).toBe(true);
        expect(town.walkable(dx, dy + 1)).toBe(true);
      }
    });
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

  test("its gate stands on a reserved block next to the square, and companies never build there", () => {
    expect(frontier([])).not.toContain(plotId(...JULEMARKED_BLOCK));
    expect(town.find(JULE_GATE_DOOR)).toHaveLength(3);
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

  test("a company that held the gate's block keeps it, and the gate moves", () => {
    const held = plotId(...JULEMARKED_BLOCK);
    const moved = julemarkedBlock([held]);
    expect(plotId(...moved)).not.toBe(held);
    expect(frontier([held])).not.toContain(plotId(...moved));
    const shops = Object.values(shopBlocks([held])).map(([x, y]) => plotId(x, y));
    expect(shops).not.toContain(plotId(...moved));
    expect(townMap([held]).find(JULE_GATE_DOOR)).toHaveLength(3);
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
  const plots = new Map([[1000, { id: 7, name: "Arox" }]]);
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
      portal("hq:7", { ch: "x", x: 11, y: 13 }, 7, new Map([[1000, { id: 7, name: "Arox" }]])),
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
