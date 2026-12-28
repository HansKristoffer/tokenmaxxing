/**
 * The old town's shared pieces: cheap shapes (a townhouse gets about a thousand triangles, so a chamfered box is a
 * luxury), roofs that sag, windows, doors, lanterns, flowers and painted signs. All of it is still, all of it bakes, and
 * whatever has the same measures is one geometry.
 *
 * Medium draws leaner: what is only the front of something (a beam, a cornice) is a plane, a window with its bars and
 * shutters is one picture, and what would be a pixel or two is left out.
 */
import * as THREE from "three";
import { type Cladding, clad } from "../kit/cladding.ts";
import {
  canvasTexture,
  geometryDetail,
  glow,
  type Model,
  painted,
  seeded,
  tint,
  toon,
  type V3,
} from "../kit/kit.ts";
import { plant } from "./foliage3d.ts";
import { nightGlow } from "./props.ts";
import { roofTiles } from "./town3d-houses.ts";

export const WHITE = "#f7f2e4";
export const IRON = "#2f2c33";
export const WOOD = "#8a5f38";
export const WOOD_DARK = "#57402c";
export const STONE = "#a9a49b";
export const STONE_LIGHT = "#cfc8b8";
export const SANDSTONE = "#e3d3ae";
export const COPPER = "#5fae95";
export const GOLD = "#e8b84a";
/** What the kit paints window glass with by day (`kit/cladding.ts` reflects the sky in it). */
export const PANE = "#a8dcf7";
export const LIT = "#ffc069";
/** Pantiles, four firings of them. */
export const [RED, BRICKY, ORANGE, BROWN] = ["#b8573b", "#a94b37", "#c4673f", "#9d4636"] as const;
/** Black glazed tiles, red ones two hundred winters have been at, and slate. */
export const TARRED = "#5f4a45";
export const MOSSY = "#8f6a4c";
export const SLATE = "#5d6673";

/** The full tiers' detail, or Medium's. */
export const full = (): boolean => geometryDetail() === 1;
export type Paint = string | THREE.Material;
export type Outline = readonly (readonly [number, number])[];

/** Medium draws nothing smaller than this: it is a pixel or two there. */
const TOO_SMALL = 0.26;
/** A square-edged box, its bottom centre at (x, y, z). */
export function block(m: Model, w: number, h: number, d: number, p: Paint, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = m.box([w, h, d], p, [x, y, z], 0);
  if (!full() && Math.max(w, h, d) < TOO_SMALL) mesh.removeFromParent();
  return mesh;
}
/** The same, of which only the front (+z) will ever be seen: a beam in a wall, a cornice, a door's leaf. */
export function trim(m: Model, w: number, h: number, d: number, p: Paint, x = 0, y = 0, z = 0): THREE.Mesh {
  if (full()) return block(m, w, h, d, p, x, y, z);
  return m.plane(w, h, p, [x, y + h / 2, z + d / 2]);
}

const shapes = new Map<string, THREE.BufferGeometry>();
/** The geometry for `key`, made once. */
function shaped(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = shapes.get(key);
  if (!g) {
    g = make();
    g.userData.shared = true;
    shapes.set(key, g);
  }
  return g;
}

export function addMesh(
  m: Model,
  g: THREE.BufferGeometry,
  p: Paint,
  at: V3 = [0, 0, 0],
  shadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(g, typeof p === "string" ? toon(p) : p);
  mesh.position.set(...at);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  m.add(mesh);
  return mesh;
}

/** A ring or an arc of one, standing up and facing +z: hoops, coils, tyres. */
export function hoop(m: Model, r: number, thick: number, p: Paint, at: V3, arc = Math.PI * 2): THREE.Mesh {
  const g = shaped(`hoop${r},${thick},${arc}`, () =>
    full() ? new THREE.TorusGeometry(r, thick, 5, 12, arc) : new THREE.TorusGeometry(r, thick, 3, 7, arc),
  );
  return addMesh(m, g, p, at);
}

/** Flat faces, each three or more corners anticlockwise seen from outside, made once for the same corners. */
export function faces(
  m: Model,
  list: readonly (readonly V3[])[],
  p: Paint,
  shadow = true,
  uvOf?: (p: V3) => [number, number],
): THREE.Mesh {
  const g = shaped(
    `faces${uvOf ? "t" : ""}${list.map((f) => f.map((c) => c.map((n) => n.toFixed(3)).join()).join(";")).join("|")}`,
    () => {
      const pos: number[] = [];
      const uv: number[] = [];
      for (const f of list)
        for (let i = 1; i + 1 < f.length; i++)
          for (const c of [f[0]!, f[i]!, f[i + 1]!]) {
            pos.push(...c);
            uv.push(...(uvOf ? uvOf(c) : ([c[0] + c[2], c[1]] as const)));
          }
      const made = new THREE.BufferGeometry();
      made.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      made.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      made.computeVertexNormals();
      return made;
    },
  );
  return addMesh(m, g, p, [0, 0, 0], shadow);
}

const shapeOf = (points: Outline) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
/** A flat outline in x and y, `depth` thick, its back at z = 0. */
export function slab(m: Model, points: Outline, depth: number, p: Paint, at: V3 = [0, 0, 0]): THREE.Mesh {
  const g = shaped(`slab${points.join()};${depth}`, () =>
    depth
      ? new THREE.ExtrudeGeometry(shapeOf(points), { depth, bevelEnabled: false, curveSegments: 1 })
      : new THREE.ShapeGeometry(shapeOf(points), 1),
  );
  return addMesh(m, g, p, at, depth > 0.03);
}
/** The same, of which only the front will ever be seen. */
export function trimSlab(m: Model, points: Outline, depth: number, p: Paint, at: V3 = [0, 0, 0]): THREE.Mesh {
  return full() ? slab(m, points, depth, p, at) : slab(m, points, 0, p, [at[0], at[1], at[2] + depth]);
}

/** The outline of a round-headed opening `w` wide and `h` high, its foot's middle at the origin. */
export function arch(w: number, h: number, steps = 7): [number, number][] {
  const r = w / 2;
  const spring = Math.max(0, h - r);
  const out: [number, number][] = [
    [-r, 0],
    [r, 0],
  ];
  const n = full() ? steps : 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    out.push([Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  return out;
}
/** Only the round of it, from right to left. */
export const archTop = (w: number, h: number, steps = 7): [number, number][] => arch(w, h, steps).slice(2);

/** A small square bead, `r` to its corners or so: blossoms, bulbs, knobs. The Voxel style's own idea of round. */
export function bead(m: Model, r: number, p: Paint, x: number, y: number, z: number): THREE.Mesh {
  const s = Math.round(r * 155) / 100;
  const mesh = m.box([s, s, s], p, [x, y - s / 2, z], 0);
  mesh.castShadow = r > 0.07;
  if (!full()) mesh.removeFromParent();
  return mesh;
}

/** A many-sided point `w` across its flats and `h` high on (x, y, z): four sides unless told. `top` cuts it off. */
export function spike(
  m: Model,
  w: number,
  h: number,
  p: Paint,
  x: number,
  y: number,
  z: number,
  sides = 4,
  top = 0,
): THREE.Mesh {
  const g = shaped(`spike${w},${h},${sides},${top}`, () => {
    const k = 1 / Math.cos(Math.PI / sides) / 2;
    const c = new THREE.CylinderGeometry(top * k, w * k, h, sides, 1, false);
    c.rotateY(Math.PI / sides);
    c.translate(0, h / 2, 0);
    // Flat faces, so that tiles and stones lie true on them.
    const flat = c.toNonIndexed();
    flat.computeVertexNormals();
    c.dispose();
    return flat;
  });
  return addMesh(m, g, p, [x, y, z]);
}
/** A round wall in `sides` flat faces, which masonry lies true on; a cylinder smears it. */
export const drum = (
  m: Model,
  r: number,
  h: number,
  p: Paint,
  x: number,
  y: number,
  z: number,
  top = r,
  sides = 10,
): THREE.Mesh =>
  spike(m, r * 2 * Math.cos(Math.PI / sides), h, p, x, y, z, sides, top * 2 * Math.cos(Math.PI / sides));

/** A house's walls: its side's outline (z across, y up) run along x from `x0` to `x1`. */
export function walls(m: Model, x0: number, x1: number, profile: Outline, p: Paint): THREE.Mesh {
  const g = shaped(`walls${x1 - x0};${profile.join()}`, () =>
    new THREE.ExtrudeGeometry(shapeOf(profile.map(([z, y]) => [-z, y])), {
      depth: x1 - x0,
      bevelEnabled: false,
    }).rotateY(Math.PI / 2),
  );
  return addMesh(m, g, p, [x0, 0, 0]);
}

const roofs = new Map<string, THREE.MeshToonMaterial>();
/** Medium's roofs wear the same painted tiles as the companies', in fewer colours: each is a draw of its own. */
const LEAN_ROOF: Record<string, string> = { [BRICKY]: RED, [MOSSY]: BROWN };
function roofPaint(color: string, stuff: Cladding): THREE.Material {
  if (full() || stuff !== "tile") return clad(color, stuff);
  const c = LEAN_ROOF[color] ?? color;
  let p = roofs.get(c);
  if (!p) {
    p = painted(roofTiles(), c);
    p.userData.shared = true;
    roofs.set(c, p);
  }
  return p;
}

export interface SaddleSpec {
  /** The ends of the ridge along x, and the eaves at the front (the greater z) and the back. */
  x0: number;
  x1: number;
  front: number;
  back: number;
  eave: number;
  rise: number;
  /** How far the left end, the middle and the right end have settled: an old roof. */
  dip?: readonly [number, number, number];
  color: string;
  stuff?: Cladding;
  thick?: number;
}
/** A roof with its ridge along x: two slopes, their undersides and verges, and a ridge course. */
export function saddle(m: Model, r: SaddleSpec): void {
  const { x0, x1, front, back, eave, rise, color, stuff = "tile", thick = 0.09 } = r;
  const mid = (back + front) / 2;
  const [l, c, e] = r.dip ?? [0, 0, 0];
  // Medium's roofs are straight.
  const bent = r.dip !== undefined && full();
  const xs = bent ? [x0, (x0 * 2 + x1) / 3, (x0 + x1 * 2) / 3, x1] : [x0, x1];
  const dy = bent ? [-l, -c, -c * 0.9, -e] : [-l, -e];
  const top: V3[][] = [];
  const under: V3[][] = [];
  const down = (p: V3): V3 => [p[0], p[1] - thick, p[2]];
  const lo = (k: number, edge: number): V3 => [xs[k]!, eave + dy[k]! * 0.7, edge];
  const hi = (k: number): V3 => [xs[k]!, eave + rise + dy[k]!, mid];
  for (let i = 0; i + 1 < xs.length; i++) {
    for (const [edge, isFront] of [
      [front, true],
      [back, false],
    ] as const) {
      const [a, b] = isFront ? [i, i + 1] : [i + 1, i];
      const q = [lo(a, edge), lo(b, edge), hi(b), hi(a)] as const;
      top.push([...q]);
      // The tiles' thickness at the eave, and what one sees from below.
      under.push([down(q[0]), down(q[1]), q[1], q[0]]);
      if (full()) under.push([down(q[0]), down(q[3]), down(q[2]), down(q[1])]);
    }
    const [ya, yb] = [eave + rise + dy[i]!, eave + rise + dy[i + 1]!];
    const long = xs[i + 1]! - xs[i]!;
    const cap = m.box(
      [Math.hypot(long, yb - ya) + 0.015, 0.09, 0.14],
      tint(color, stuff === "tile" ? -0.22 : -0.12),
      [0, 0, 0],
      0,
    );
    cap.position.set(xs[i]! + long / 2, (ya + yb) / 2 - 0.03, mid);
    cap.rotation.z = Math.atan2(yb - ya, long);
  }
  const last = xs.length - 1;
  for (const [edge, isFront] of [
    [front, true],
    [back, false],
  ] as const) {
    const [left, right] = [lo(0, edge), lo(last, edge)];
    under.push(isFront ? [down(hi(0)), down(left), left, hi(0)] : [down(left), down(hi(0)), hi(0), left]);
    under.push(
      isFront
        ? [down(right), down(hi(last)), hi(last), right]
        : [down(hi(last)), down(right), right, hi(last)],
    );
  }
  faces(m, top, roofPaint(color, stuff), true, ([x, y]) => [
    x / 3.2,
    Math.min(1, Math.max(0, (y - eave) / rise)),
  ]);
  faces(m, under, tint(color, -0.38), full());
}

// MARK: Light

let home = seeded(1);
let lamps = 0;
/**
 * Seeds who is in behind the windows: a house's own evenings, the same every night. The light field holds a limited
 * number of lamps for the whole town (`MAX_LAMPS` in lightfield.ts), so all lit panes glow but only the first `n` of a
 * house light the street, each for the rest of them.
 */
export function whoIsHome(seed: number, n = 1): void {
  home = seeded(seed);
  lamps = n;
}
/** Lights something at night; it only shines on what is round it when `lamp` says how strongly. */
export function lit(mesh: THREE.Mesh, night: string | THREE.Material, lamp = 0, reach = 3): void {
  nightGlow(mesh, night);
  if (lamp) Object.assign(mesh.userData, { lamp, reach });
  else mesh.userData.noLamp = true;
}
/** A lit window: the first of a house's to be lit stands for the others of its front. */
const pane = (mesh: THREE.Mesh, night: string | THREE.Material): void =>
  lit(mesh, night, lamps-- > 0 ? 2.4 : 0, 4.2);

/** Bulb glass by day: unlit, or its shaded side reads as a grey stone on a wire. */
const BULB = new THREE.MeshBasicMaterial({ color: "#fff0c2" });
BULB.userData.shared = true;
/** A bulb or lamp glass that lights at night. Medium keeps them: they are its strings of light. */
export function bulb(m: Model, x: number, y: number, z: number, r = 0.045, lamp = 0): void {
  const s = Math.round(r * (full() ? 155 : 210)) / 100;
  const mesh = m.box([s, s, s], BULB, [x, y - s / 2, z], 0);
  mesh.castShadow = false;
  lit(mesh, "#ffd060", lamp, 3.6);
}
/** A wall lantern on an iron arm out of the face at `z`, its lamp at height `y`. */
export function wallLantern(m: Model, x: number, y: number, z: number): void {
  block(m, 0.03, 0.03, 0.2, IRON, x, y + 0.2, z + 0.09);
  lit(m.box([0.13, 0.17, 0.13], "#f4e6c0", [x, y, z + 0.17], 0), "#ffdf96", 1.8, 3.4);
  spike(m, 0.2, 0.1, IRON, x, y + 0.17, z + 0.17);
}

// MARK: Pictures

const pictures = new Map<string, THREE.MeshToonMaterial>();
/** A painted picture, cached by `key`: small enough to share an atlas with the others. */
export function picture(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
): THREE.MeshToonMaterial {
  let p = pictures.get(key);
  if (!p) {
    const t = canvasTexture(w, h, draw, true);
    t.userData.shared = true;
    p = painted(t);
    p.userData.shared = true;
    pictures.set(key, p);
  }
  return p;
}
const shining = new Map<THREE.Texture, THREE.MeshBasicMaterial>();
/** The same picture lit from inside, as bright as `k`. */
export function shine(p: THREE.MeshToonMaterial, k = 1): THREE.MeshBasicMaterial {
  let s = shining.get(p.map!);
  if (!s) {
    s = glow("#ffffff", p.map!);
    s.color.setScalar(k);
    s.userData.shared = true;
    shining.set(p.map!, s);
  }
  return s;
}

const WORDS = "800 {} Georgia, serif";
/** Words on a board, `w` by `h` units, facing +z with its middle at (x, y, z). `line` rules a frame round them. */
export function lettering(
  m: Model,
  text: string,
  w: number,
  h: number,
  at: V3,
  bg = "#2b2433",
  fg = "#ffe9a8",
  line = true,
  font = WORDS,
): THREE.Mesh {
  // No longer than an atlas takes.
  const cw = Math.min(256, Math.round(w * 160));
  const ch = Math.round((cw * h) / w);
  const paint = picture(`text:${text}:${bg}:${fg}:${cw}x${ch}:${line}`, cw, ch, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, cw, ch);
    g.strokeStyle = g.fillStyle = fg;
    if (line) {
      g.lineWidth = Math.max(2, ch * 0.05);
      g.strokeRect(ch * 0.08, ch * 0.08, cw - ch * 0.16, ch * 0.84);
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = font.replace("{}", `${Math.round(ch * 0.7)}px`);
    g.fillText(text, cw / 2, ch * 0.55, cw - ch * 0.4);
  });
  return m.plane(w, h, paint, at);
}

/** Tarred fishing net. */
export const netting = (): THREE.MeshToonMaterial =>
  picture("net", 96, 96, (g) => {
    g.fillStyle = "#6d8f86";
    g.fillRect(0, 0, 96, 96);
    g.strokeStyle = "#2f4a4c";
    g.lineWidth = 3;
    for (let i = -96; i < 192; i += 13) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 96, 96);
      g.moveTo(i, 96);
      g.lineTo(i + 96, 0);
      g.stroke();
    }
  });

// MARK: Windows and doors

/** A box of flowers under a window, `w` wide, its top at `y`. */
export function flowerBox(m: Model, x: number, y: number, z: number, w: number, seed: number): void {
  if (!full()) {
    m.box([w, 0.14, 0.13], "#8f7f4c", [x, y - 0.1, z + 0.08], 0);
    return;
  }
  block(m, w, 0.1, 0.13, WOOD, x, y - 0.12, z + 0.08);
  const greens = plant("sill", seed * 7 + 3);
  greens.position.set(x, y - 0.03, z + 0.09);
  greens.scale.x = w / 0.54;
  m.add(greens);
}

export interface WindowSpec {
  w?: number;
  h?: number;
  frame?: string;
  /** Panes across and down. */
  bars?: readonly [number, number];
  /** What lights it at night; null stays dark; unset, it depends who is home. */
  lit?: string | null;
  sill?: boolean;
  shutters?: string;
  /** A box of flowers under it, by its seed. */
  box?: number;
  round?: boolean;
  curtains?: string;
}

/** Medium's window: frame, glass, bars, curtains and shutters in one picture. `glass` is the daylight, or who is in. */
function windowPicture(
  o: Required<Pick<WindowSpec, "w" | "h" | "frame" | "bars">> & WindowSpec,
  wide: number,
  glass: string,
): THREE.MeshToonMaterial {
  const { w, h, frame, bars, shutters, curtains, round } = o;
  const k = 64;
  const [cw, ch] = [Math.round(wide * k), Math.round((h + 0.09) * k)];
  return picture(`window:${[w, h, frame, bars, shutters, curtains, round, glass].join(":")}`, cw, ch, (g) => {
    g.fillStyle = shutters ?? frame;
    g.fillRect(0, 0, cw, ch);
    const [fw, x0] = [(w + 0.09) * k, (cw - (w + 0.09) * k) / 2];
    g.fillStyle = frame;
    g.fillRect(x0, 0, fw, ch);
    const [gx, gy, gw, gh] = [x0 + 0.045 * k, 0.045 * k, w * k, h * k];
    g.save();
    if (round) {
      g.beginPath();
      g.moveTo(gx, gy + gh);
      g.lineTo(gx, gy + gw / 2);
      g.arc(gx + gw / 2, gy + gw / 2, gw / 2, Math.PI, 0);
      g.lineTo(gx + gw, gy + gh);
      g.clip();
    }
    g.fillStyle = glass;
    g.fillRect(gx, gy, gw, gh);
    if (curtains) {
      g.fillStyle = curtains;
      for (const [a, b] of [
        [gx, 0.4],
        [gx + gw, -0.4],
      ] as const) {
        g.beginPath();
        g.moveTo(a, gy);
        g.lineTo(a + b * gw, gy);
        g.lineTo(a, gy + gh);
        g.fill();
      }
    }
    g.fillStyle = frame;
    for (let i = 1; i < bars[0]; i++) g.fillRect(gx + (i * gw) / bars[0] - 1, gy, 2, gh);
    for (let i = 1; i < bars[1]; i++) g.fillRect(gx, gy + (i * gh) / bars[1] - 1, gw, 2);
    g.restore();
  });
}

/** A window on a wall face whose plane is `z`, centred at `x`, its sill at `y`. */
export function windowAt(m: Model, x: number, y: number, z: number, o: WindowSpec = {}): void {
  const { w = 0.36, h = 0.46, frame = WHITE, bars = [2, 2], sill = true } = o;
  const r = home();
  const light = o.lit === undefined ? (r > 0.52 ? LIT : r > 0.34 ? "#b9793a" : null) : o.lit;
  if (o.box) flowerBox(m, x, y - 0.03, z, w + 0.14, o.box);
  if (!full()) {
    const wide = o.shutters ? w * 2 + 0.23 : w + 0.09;
    const spec = { ...o, w, h, frame, bars };
    const flat = m.plane(wide, h + 0.09, windowPicture(spec, wide, "#8fc4de"), [x, y + h / 2, z + 0.03]);
    if (light) pane(flat, shine(windowPicture(spec, wide, light), 0.92));
    return;
  }
  let glass: THREE.Mesh;
  if (o.round) {
    slab(m, arch(w + 0.09, h + 0.07), 0.04, frame, [x, y - 0.03, z - 0.015]);
    glass = slab(m, arch(w, h), 0, PANE, [x, y, z + 0.028]);
  } else {
    block(m, w + 0.09, h + 0.09, 0.05, frame, x, y - 0.045, z);
    glass = m.plane(w, h, PANE, [x, y + h / 2, z + 0.028]);
  }
  if (light) pane(glass, light);
  if (o.shutters)
    for (const s of [-1, 1])
      block(
        m,
        w * 0.46,
        h + 0.06,
        0.03,
        clad(o.shutters, "boards"),
        x + s * (w * 0.73 + 0.07),
        y - 0.03,
        z + 0.015,
      );
  const hh = o.round ? h - 0.04 : h;
  for (let i = 1; i < bars[0]; i++)
    m.plane(0.024, hh, frame, [x - w / 2 + (i * w) / bars[0], y + hh / 2, z + 0.034]);
  for (let i = 1; i < bars[1]; i++) m.plane(w, 0.024, frame, [x, y + (i * h) / bars[1], z + 0.037]);
  if (o.curtains)
    for (const s of [-1, 1])
      slab(
        m,
        [
          [0, 0],
          [-s * 0.05, 0],
          [-s * w * 0.42, h],
          [0, h],
        ],
        0,
        o.curtains,
        [x + (s * w) / 2, y, z + 0.031],
      );
  if (sill && !o.box) block(m, w + 0.16, 0.045, 0.1, STONE_LIGHT, x, y - 0.075, z + 0.02);
}

export interface DoorSpec {
  w?: number;
  h?: number;
  color: string;
  frame?: string;
  kind?: "plank" | "half" | "double" | "arch";
  steps?: number;
}
/** A door in the wall face whose plane is `z`, its sill at `y`, with its steps down to the street. */
export function doorAt(m: Model, x: number, y: number, z: number, o: DoorSpec): void {
  const { w = 0.56, h = 0.98, color, frame = WHITE, kind = "plank", steps = 1 } = o;
  const dark = tint(color, -0.32);
  const boards = clad(color, "boards");
  if (kind === "arch") {
    trimSlab(m, arch(w + 0.18, h + 0.1), 0.06, clad(frame, "stone"), [x, y, z - 0.03]);
    trimSlab(m, arch(w, h), 0.03, boards, [x, y, z + 0.02]);
    trim(m, 0.025, h - 0.03, 0.02, dark, x, y, z + 0.05);
    if (full())
      for (const s of [-1, 1])
        for (const v of [0.22, 0.6])
          block(m, w * 0.36, 0.035, 0.015, IRON, x + s * w * 0.3, y + h * v, z + 0.05);
    bead(m, 0.028, GOLD, x + 0.06, y + 0.44, z + 0.07);
  } else {
    trim(m, w + 0.14, h + 0.08, 0.05, frame, x, y, z);
    if (kind === "half") {
      trim(m, w, h * 0.5, 0.04, boards, x, y, z + 0.02);
      // The upper leaf stands open: a room behind it, and an elbow's worth of shelf.
      lit(m.plane(w, h * 0.48, "#4a372a", [x, y + h * 0.75, z + 0.03]), "#ffb75e");
      if (full()) {
        const leaf = m.part([x + w / 2, y + h * 0.52, z + 0.03], 0.85);
        block(leaf, w, h * 0.46, 0.035, boards, w / 2, 0, 0);
        block(m, w + 0.06, 0.035, 0.1, dark, x, y + h * 0.5, z + 0.05);
      }
    } else {
      const n = kind === "double" ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const at = x + (i - (n - 1) / 2) * (w / n);
        trim(m, w / n - 0.02, h - 0.02, 0.04, boards, at, y, z + 0.02);
        if (full())
          for (const [v, k] of [
            [0.1, 0.34],
            [0.56, 0.3],
          ] as const)
            block(m, w / n - 0.18, h * k, 0.015, dark, at, y + h * v, z + 0.055);
      }
      bead(m, 0.028, GOLD, x + (n === 2 ? 0.06 : w * 0.34), y + 0.46, z + 0.08);
    }
  }
  for (let i = 0; i < (full() ? steps : 1); i++) {
    const [wide, high] = [w + 0.34 - i * 0.08, (y * (steps - i)) / steps + 0.02];
    m.box([wide, high, 0.22 + 0.16 * i], clad(STONE_LIGHT, "stone"), [x, 0, z + 0.1 + i * 0.08], 0);
  }
}

/** A little gabled window in a roof: its sill at `y`, its front at `z`, running back `deep`. */
export function dormer(
  m: Model,
  x: number,
  y: number,
  z: number,
  o: { w?: number; h?: number; wall: string; roof: string; deep?: number },
): void {
  const { w = 0.56, h = 0.44, wall, roof, deep = 0.75 } = o;
  const p = m.part([x, y, z]);
  const outline: Outline = [
    [-w / 2, 0],
    [w / 2, 0],
    [w / 2, h],
    [0, h + w * 0.42],
    [-w / 2, h],
  ];
  walls(p.part([0, 0, 0], -Math.PI / 2), -deep, 0, outline, clad(wall, "plaster"));
  windowAt(p, 0, 0.1, 0.01, { w: w - 0.24, h: h - 0.1, sill: false });
  saddle(p.part([0, 0, 0], Math.PI / 2), {
    x0: -0.1,
    x1: deep,
    front: w / 2 + 0.09,
    back: -w / 2 - 0.09,
    eave: h - 0.03,
    rise: w * 0.42 + 0.06,
    color: roof,
    thick: 0.05,
  });
}

/** A brick chimney from `y` up to `top`, with its pots; `smoke` marks it for the town to raise smoke from. */
export function chimney(
  m: Model,
  x: number,
  y: number,
  z: number,
  top: number,
  o: { w?: number; color?: string; pots?: number; smoke?: boolean; lean?: number } = {},
): void {
  const { w = 0.32, color = "#a5523f", pots = 1 } = o;
  const p = m.part([x, y, z]);
  p.rotation.z = o.lean ?? 0;
  p.box([w, top - y, w], clad(color, "brick"), [0, 0, 0], 0);
  p.box([w + 0.1, 0.07, w + 0.1], tint(color, -0.22), [0, top - y - 0.05, 0], 0);
  if (full())
    for (let i = 0; i < pots; i++)
      p.cyl(0.07, 0.17, "#c9714e", [(i - (pots - 1) / 2) * 0.17, top - y, 0], 0.055, 6);
  if (o.smoke) p.part([0, top - y + 0.2, 0]).userData.smoke = true;
}
