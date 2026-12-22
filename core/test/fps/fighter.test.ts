import { describe, expect, test } from "bun:test";
import { DUCKED, isClear, KEY, RADIUS, RUN, SPRINT, TICK_RATE, ticksOf } from "../../src/fps/body.ts";
import { type Command, type Fighter, newFighter, stepFighter } from "../../src/fps/fighter.ts";
import { damageOf, GUN_IDS, GUNS, type GunId, loadoutOf, type Slot } from "../../src/fps/guns.ts";
import { castPerson, castTown, lookOf } from "../../src/fps/rays.ts";
import { type Solid, Solids, townSolids } from "../../src/fps/solids.ts";
import { lotOf, stepOf, TOWN_SPAWN, townMap } from "../../src/maps.ts";

const field = { x0: 0, z0: 0, x1: 100, z1: 100 };
const open = new Solids([], field);
const block = (x0: number, z0: number, x1: number, z1: number, y1: number, y0 = 0): Solid => ({
  x0,
  z0,
  x1,
  z1,
  y0,
  y1,
  stuff: "stone",
});
const everything = new Set(GUN_IDS);
const holding = (id: GunId) => loadoutOf(everything, [id]);

/** Runs `f` for `ticks` with `keys` down. */
function run(
  f: Fighter,
  solids: Solids,
  ticks: number,
  keys = 0,
  yaw = 0,
  slot: Slot = f.arms.slot,
  from = 1,
) {
  const out = [];
  for (let i = 0; i < ticks; i++) {
    const cmd: Command = { seq: from + i, keys, yaw, pitch: 0, slot };
    out.push(stepFighter(f, cmd, solids));
  }
  return out;
}

describe("moving", () => {
  test("gets up to speed in a blink and stops as fast, the same way every time", () => {
    const f = newFighter(50, 50, holding("knife"));
    run(f, open, 20, KEY.forward);
    const pace = GUNS[f.arms.guns[f.arms.slot]!].pace;
    expect(f.body.vz).toBeGreaterThan(RUN * pace * 0.95);
    expect(f.body.vx).toBeCloseTo(0);
    run(f, open, 20);
    expect(f.body.vz).toBeLessThan(0.2);
    const again = newFighter(50, 50, holding("knife"));
    run(again, open, 20, KEY.forward);
    run(again, open, 20);
    expect(again.body).toEqual(f.body);
  });

  test("right is to the right as you look, whichever way that is", () => {
    const south = newFighter(50, 50, holding("m4"));
    run(south, open, 30, KEY.right, 0);
    expect(south.body.x).toBeLessThan(49);
    const east = newFighter(50, 50, holding("m4"));
    run(east, open, 30, KEY.right, Math.PI / 2);
    expect(east.body.z).toBeGreaterThan(51);
  });

  test("two keys at once are no faster than one", () => {
    const f = newFighter(50, 50, holding("m4"));
    run(f, open, 60, KEY.forward | KEY.right);
    expect(Math.hypot(f.body.vx, f.body.vz)).toBeLessThanOrEqual(RUN * GUNS.m4.pace + 0.01);
  });

  test("sprints forward only, and not while the gun is busy", () => {
    const f = newFighter(50, 50, holding("m4"));
    run(f, open, 60, KEY.forward | KEY.sprint);
    expect(f.body.vz).toBeGreaterThan(SPRINT * GUNS.m4.pace * 0.95);
    run(f, open, 60, KEY.back | KEY.sprint);
    expect(-f.body.vz).toBeLessThan(RUN + 0.01);
    f.arms.reload = 60;
    run(f, open, 30, KEY.forward | KEY.sprint);
    expect(f.body.sprinting).toBe(false);
  });

  test("a wall stops you and lets you slide along it; nobody ever ends up inside one", () => {
    const wall = new Solids([block(40, 52, 60, 53, 2)], field);
    const f = newFighter(50, 50, holding("m4"));
    run(f, wall, 120, KEY.forward | KEY.right);
    expect(f.body.z).toBeCloseTo(52 - RADIUS, 3);
    expect(f.body.x).toBeLessThan(48);
  });

  test("a jump clears a stone wall and a picket fence, and lands on a boulder; a house's wall it does not", () => {
    for (const [high, over] of [
      [0.5, true],
      [0.46, true],
      [1.25, false],
    ] as const) {
      const s = new Solids([block(40, 51, 60, 51.3, high)], field);
      const f = newFighter(50, 49.6, holding("m4"));
      run(f, s, 14, KEY.forward);
      run(f, s, 90, KEY.forward | KEY.jump);
      expect(f.body.z > 51.5).toBe(over);
    }
    const boulder = new Solids([block(49, 51, 51, 53, 0.58)], field);
    const f = newFighter(50, 49.4, holding("m4"));
    run(f, boulder, 12, KEY.forward);
    run(f, boulder, 24, KEY.forward | KEY.jump);
    run(f, boulder, 20);
    expect(f.body.y).toBeCloseTo(0.58);
    expect(f.body.onGround).toBe(true);
  });

  test("holding jump is one jump", () => {
    const f = newFighter(50, 50, holding("m4"));
    run(f, open, 60, KEY.jump);
    expect(f.body.onGround).toBe(true);
  });

  test("ducks under a beam, and stays down until there is room to stand", () => {
    const beam = new Solids([block(45, 51, 55, 53, 2, DUCKED + 0.05)], field);
    const f = newFighter(50, 50, holding("m4"));
    run(f, beam, 60, KEY.forward);
    expect(f.body.z).toBeLessThan(51);
    run(f, beam, 60, KEY.forward | KEY.duck);
    expect(f.body.z).toBeGreaterThan(51.3);
    run(f, beam, 30);
    expect(f.body.duck).toBe(1);
    run(f, beam, 90, KEY.forward);
    expect(f.body.duck).toBe(0);
  });

  test("the edge of the ground is the edge", () => {
    const f = newFighter(99, 50, holding("m4"));
    run(f, open, 120, KEY.forward | KEY.sprint, Math.PI / 2);
    expect(f.body.x).toBeCloseTo(field.x1 - RADIUS);
  });
});

describe("shooting", () => {
  const shots = (id: GunId, ms: number, tap = false) => {
    const f = newFighter(50, 50, holding(id));
    const slot = GUNS[id].slot;
    run(f, open, 90, 0, 0, slot);
    let n = 0;
    for (let i = 0; i < (ms * TICK_RATE) / 1000; i++) {
      const keys = tap && i % 2 ? 0 : KEY.fire;
      if (run(f, open, 1, keys, 0, slot, 1000 + i)[0]!.shot) n++;
    }
    return { n, f };
  };

  test("no faster than the gun allows, however fast the finger", () => {
    for (const id of GUN_IDS) {
      const most = Math.ceil(TICK_RATE / ticksOf(GUNS[id].gapMs)) + 1;
      expect(shots(id, 1000, true).n, id).toBeLessThanOrEqual(most);
      expect(shots(id, 1000, true).n, id).toBeGreaterThan(0);
    }
  });

  test("held down, an automatic goes on and the others fire once", () => {
    expect(shots("m4", 1000).n).toBeGreaterThan(8);
    for (const id of ["pistol", "revolver", "shotgun", "sniper"] as const)
      expect(shots(id, 1000).n, id).toBe(1);
  });

  test("a magazine runs out, reloads by itself, and there is always another", () => {
    const { n, f } = shots("m4", 4500);
    expect(n).toBeGreaterThanOrEqual(GUNS.m4.mag);
    expect(f.arms.reload > 0 || f.arms.rounds[0] > 0).toBe(true);
    run(f, open, Math.ceil((GUNS.m4.reloadMs * TICK_RATE) / 1000) + 5);
    expect(f.arms.rounds[0]).toBe(GUNS.m4.mag);
  });

  test("changing guns drops a reload, and takes its time", () => {
    const f = newFighter(50, 50, holding("m4"));
    run(f, open, 60);
    f.arms.rounds[0] = 3;
    run(f, open, 2, KEY.reload);
    expect(f.arms.reload).toBeGreaterThan(0);
    expect(run(f, open, 1, KEY.fire, 0, 1)[0]).toMatchObject({ swapped: true, shot: null });
    expect(f.arms.reload).toBe(0);
    run(f, open, 60, 0, 0, 0);
    expect(f.arms.rounds[0]).toBe(3);
  });

  test("the gun climbs as it fires and comes back when it stops", () => {
    const { f } = shots("m4", 900);
    expect(f.arms.kickPitch).toBeGreaterThan(0.05);
    run(f, open, 60);
    expect(Math.abs(f.arms.kickPitch)).toBeLessThan(0.001);
  });

  test("aim, stand and duck to shoot straight; run or jump and you don't", () => {
    const cone = (keys: number, warm = 40) => {
      const f = newFighter(50, 50, holding("m4"));
      run(f, open, 60);
      run(f, open, warm, keys);
      return run(f, open, 1, keys | KEY.fire)[0]!.shot!.spread;
    };
    const still = cone(0);
    expect(cone(KEY.aim)).toBeLessThan(still);
    expect(cone(KEY.duck)).toBeLessThan(still);
    expect(cone(KEY.forward)).toBeGreaterThan(still * 3);
    expect(cone(KEY.jump, 6)).toBeGreaterThan(cone(KEY.forward));
  });
});

describe("what a hit does", () => {
  test("the free pistol kills with one to the head up close, and four to the body", () => {
    expect(damageOf(GUNS.pistol, "head", 5)).toBeGreaterThanOrEqual(100);
    expect(Math.ceil(100 / damageOf(GUNS.pistol, "body", 5))).toBe(4);
  });

  test("nothing but the sniper, the revolver's head shot and a shotgun in the face kills in one from afar", () => {
    expect(damageOf(GUNS.sniper, "body", 60)).toBeGreaterThanOrEqual(100);
    expect(damageOf(GUNS.sniper, "leg", 60)).toBeLessThan(100);
    for (const id of ["pistol", "smg", "m4"] as const)
      expect(damageOf(GUNS[id], "head", 60)).toBeLessThan(100);
    expect(damageOf(GUNS.shotgun, "body", 2) * GUNS.shotgun.pellets).toBeGreaterThanOrEqual(100);
    expect(damageOf(GUNS.shotgun, "body", 15) * GUNS.shotgun.pellets).toBeLessThan(40);
  });

  test("a loadout is what you own of what you asked for, and never empty-handed", () => {
    expect(loadoutOf(new Set())).toEqual([null, "pistol", "knife"]);
    expect(loadoutOf(new Set(["m4", "smg"]), ["smg"])).toEqual(["smg", "pistol", "knife"]);
    expect(loadoutOf(new Set(["smg"]), ["sniper", "revolver"])).toEqual(["smg", "pistol", "knife"]);
  });
});

describe("lines of fire", () => {
  test("a bullet stops at the first thing in its way, and goes over what is lower", () => {
    const s = new Solids([block(40, 55, 60, 55.4, 0.5), block(40, 60, 60, 61, 3)], field);
    const at = (y: number, pitch: number) => {
      const [dx, dy, dz] = lookOf(0, pitch);
      return castTown({ x: 50, y, z: 50, dx, dy, dz }, s, 100);
    };
    expect(at(0.4, 0)!.at).toBeCloseTo(5);
    expect(at(1, 0)).toMatchObject({ at: 10, nz: -1 });
    expect(at(1, -0.5)).toMatchObject({ stuff: "dirt", ny: 1 });
    expect(at(1, 0.5)).toBeNull();
  });

  test("head, chest and legs are where they look like they are, and lower on somebody who ducks", () => {
    const who = { x: 50, y: 0, z: 60, duck: 0 };
    const zone = (y: number, duck = 0) =>
      castPerson({ x: 50, y, z: 50, dx: 0, dy: 0, dz: 1 }, { ...who, duck }, 100)?.zone ?? null;
    expect([zone(0.95), zone(0.6), zone(0.2), zone(1.25)]).toEqual(["head", "body", "leg", null]);
    expect(zone(0.95, 1)).toBeNull();
    expect(zone(0.65, 1)).toBe("head");
  });
});

describe("the town as a floor plan", () => {
  const plots = [0, 1, 2, 3, 4, 5];
  const map = townMap(plots);
  const solids = townSolids(
    map,
    plots.map((plot, i) => ({ plot, tier: i })),
  );

  test("the square is open, every doorstep can be stood on, and nobody stands in a house", () => {
    expect(isClear(TOWN_SPAWN[0] + 0.5, TOWN_SPAWN[1] + 0.5, solids)).toBe(true);
    for (const plot of plots) {
      const { door, front, x, y, w, h } = lotOf(plot);
      const [ox, oy] = stepOf(...door).out;
      expect(isClear(ox + 0.5, oy + 0.5, solids), `step ${plot}`).toBe(true);
      // The house stands against its front, so just behind the door there is wall (the cellar has a hatch).
      const [ix, iz] = front === "down" ? [door[0] + 0.5, door[1] - 0.6] : [door[0] - 0.6, door[1] + 0.5];
      expect(isClear(ix, iz, solids), `in ${plot}`).toBe(false);
      expect(ix > x && ix < x + w && iz > y && iz < y + h).toBe(true);
    }
  });

  test("a bullet across the square meets the Tavern's wall, not its door", () => {
    const [ix, iy] = map.find("I")[0]!;
    const hit = castTown({ x: ix + 0.5, y: 1, z: iy + 3, dx: 0, dy: 0, dz: -1 }, solids, 50);
    expect(hit).toMatchObject({ stuff: "plaster", nz: 1 });
    expect(hit!.at).toBeCloseTo(2.6);
  });
});
