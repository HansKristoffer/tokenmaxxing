/** What stands about in the old town's streets, and has a tile to itself: lamps, benches, bollards, limes, cafés. */
import { clad } from "../kit/cladding.ts";
import { geometryDetail, Model, tint, type V3 } from "../kit/kit.ts";
import { plant } from "./foliage3d.ts";
import { faces, WHITE, WOOD, WOOD_DARK } from "./oldtown3d-kit.ts";
import { nightGlow } from "./props.ts";

/** All that is cast in iron is painted this green, and the benches a shade lighter. */
const IRONWORK = "#2f4a42";
const BENCH = "#3f6a55";
const IRON = "#2f2c33";
const GILT = "#e8b84a";

/** A street lamp as they were: a lantern on a fluted iron post. */
export function oldLamp(): Model {
  const m = new Model();
  m.cyl(0.13, 0.16, IRONWORK, [0, 0, 0], 0.09, 8);
  m.cyl(0.05, 1.5, IRONWORK, [0, 0.16, 0], 0.036, 6);
  m.cyl(0.075, 0.05, IRONWORK, [0, 0.62, 0], 0.075, 8);
  m.box([0.4, 0.03, 0.03], IRONWORK, [0, 1.5, 0], 0);
  m.box([0.19, 0.04, 0.19], IRONWORK, [0, 1.68, 0], 0);
  // Four panes, wider at the top, and a hat.
  const glass = m.cyl(0.12, 0.3, "#f4e6c0", [0, 1.72, 0], 0.19, 4);
  glass.rotation.y = Math.PI / 4;
  // It hangs high over what it lights: for the light field, stronger and further than its small panes would say.
  Object.assign(glass.userData, { street: true, lamp: 3.2, reach: 5.4 });
  nightGlow(glass, "#ffe3a0");
  m.cyl(0.255, 0.16, IRONWORK, [0, 2.02, 0], 0.01, 4).rotation.y = Math.PI / 4;
  m.box([0.055, 0.055, 0.055], GILT, [0, 2.17, 0], 0);
  return m;
}

/** A bench in the old town's green, facing +z. */
export function townBench(): Model {
  const m = new Model();
  for (const x of [-0.5, 0.5]) {
    m.box([0.05, 0.34, 0.36], IRON, [x, 0, 0], 0);
    m.box([0.05, 0.4, 0.05], IRON, [x, 0.32, -0.18], 0).rotation.x = -0.16;
  }
  if (geometryDetail()) {
    for (const z of [-0.12, 0, 0.12]) m.box([1.2, 0.045, 0.1], BENCH, [0, 0.34, z], 0);
    for (const y of [0.46, 0.6]) m.box([1.2, 0.1, 0.04], BENCH, [0, y, -0.2 - (y - 0.46) * 0.2], 0);
  } else {
    m.box([1.2, 0.045, 0.34], BENCH, [0, 0.34, 0], 0);
    m.box([1.2, 0.24, 0.04], BENCH, [0, 0.46, -0.21], 0);
  }
  return m;
}

/** An iron post nobody drives past, as high as the solids say (`TOWN_HEIGHTS.bollard`). */
export function bollard(): Model {
  const m = new Model();
  m.cyl(0.09, 0.5, IRONWORK, [0, 0, 0], 0.07, 7);
  m.cyl(0.1, 0.05, IRONWORK, [0, 0.4, 0], 0.1, 7);
  m.box([0.13, 0.12, 0.13], IRONWORK, [0, 0.48, 0], 0);
  return m;
}

/** A pollarded lime in a bed in the cobbles: a bare stem and one clipped head, small enough to see past. */
export function lime(seed: number): Model {
  const m = new Model();
  const h = 1.55;
  m.box([0.92, 0.05, 0.92], clad("#cfc8b8", "stone"), [0, 0, 0], 0);
  m.box([0.74, 0.06, 0.74], "#5e3d28", [0, 0, 0], 0);
  m.cyl(0.07, h, "#6f5a47", [0, 0, 0], 0.055, 7);
  if (geometryDetail()) {
    const crown = plant("beech", seed, 0.62);
    crown.position.y = h - 0.75;
    m.add(crown);
  } else {
    for (const [x, y, z, r, c] of [
      [0, 0.25, 0, 0.5, 0],
      [0.26, 0.1, 0.18, 0.34, 0.12],
      [-0.24, 0.16, 0.2, 0.32, -0.1],
      [0.04, 0.12, -0.28, 0.33, -0.06],
      [0.03, 0.56, 0.04, 0.3, 0.16],
    ] as const)
      m.ball(r, tint("#6f9f55", c), [x, h + y, z], [1, 0.85, 1], 8);
  }
  return m;
}

/** A café table under a parasol of `colour` and white, with something half drunk on it. */
export function cafeTable(colour: string): Model {
  const m = new Model();
  const isFull = geometryDetail() === 1;
  m.cyl(0.18, 0.04, IRON, [0, 0, 0], 0.16, 10);
  m.cyl(0.03, 0.5, IRON, [0, 0.03, 0], 0.03, 6);
  m.cyl(0.36, 0.04, "#f4efe4", [0, 0.52, 0], 0.36, 14);
  if (isFull)
    for (const [x, z, cup] of [
      [0.16, 0.1, WHITE],
      [-0.16, 0.06, "#c9774f"],
    ] as const) {
      m.cyl(0.075, 0.015, WHITE, [x, 0.56, z], 0.075, 8);
      m.cyl(0.04, 0.07, cup, [x, 0.57, z], 0.05, 8);
    }
  m.cyl(0.024, 1.62, WOOD, [0, 0.54, 0], 0.024, 6);
  const top = m.part([0, 1.86, 0]);
  const panels = 8;
  const at = (i: number, r: number, y: number): V3 => {
    const a = (i / panels) * Math.PI * 2;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const [rim, low] = [1.02, -0.11];
  for (const [k, paint] of [colour, WHITE].entries()) {
    const cloth: V3[][] = [];
    for (let i = k; i < panels; i += 2) {
      cloth.push([at(i, rim, 0), at(i + 1, rim, 0), [0, 0.36, 0]]);
      cloth.push([at(i, rim, low), at(i + 1, rim, low), at(i + 1, rim, 0), at(i, rim, 0)]);
      // From under it.
      if (isFull) cloth.push([at(i + 1, rim, 0), at(i, rim, 0), [0, 0.32, 0]]);
    }
    faces(top, cloth, paint);
  }
  m.box([0.08, 0.08, 0.08], GILT, [0, 2.2, 0], 0);
  return m;
}

/** A bentwood café chair, looking along +z. */
export function cafeChair(): Model {
  const m = new Model();
  for (const x of [-0.14, 0.14])
    for (const z of [-0.13, 0.13]) m.box([0.03, 0.32, 0.03], WOOD_DARK, [x, 0, z], 0);
  m.cyl(0.19, 0.04, "#d8b27a", [0, 0.32, 0], 0.19, 10);
  for (const x of geometryDetail() ? [-0.15, 0, 0.15] : [-0.15, 0.15])
    m.box([0.028, 0.32, 0.028], WOOD_DARK, [x, 0.34, -0.17], 0);
  m.box([0.34, 0.05, 0.03], WOOD_DARK, [0, 0.62, -0.17], 0);
  return m;
}
