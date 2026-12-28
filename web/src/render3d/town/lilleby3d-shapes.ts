/**
 * The shapes and paints Lille By (`lilleby3d.ts`) is put together from: thatch with its crossed oak sticks, red tiles,
 * stepped gables, round-headed openings, small-paned windows, painted boards, white fences and field stones. Medium gets
 * the same shapes in fewer triangles.
 */
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import {
  canvasTexture,
  geometryDetail,
  type Model,
  type Paint,
  painted,
  seeded,
  toon,
  type V3,
} from "../kit/kit.ts";
import { nightGlow } from "./props.ts";

export const P = {
  lime: "#f3eee2",
  yellow: "#e7b04c",
  brick: "#a9513b",
  tile: "#a55541",
  straw: "#b7a078",
  ridge: "#8d7a58",
  tar: "#2d2a2c",
  oak: "#7a5a3e",
  plank: "#a8794e",
  green: "#2f6a4e",
  blue: "#4d8496",
  red: "#c8102e",
  white: "#fbf7ef",
  gold: "#e6b93f",
  granite: "#8f8c88",
  steel: "#8b9298",
  leaf: "#4d8243",
  pane: "#a8dcf7",
} as const;

/** What a lit window looks like after dark. */
const LAMPLIT = "#ffd98a";
export const SANS = "'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

/** On High and Ultra. What only decorates is left off Medium. */
export const isFull = (): boolean => geometryDetail() === 1;

export function put(
  to: THREE.Object3D,
  shape: THREE.BufferGeometry,
  paint: Paint,
  at: V3 = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, typeof paint === "string" ? toon(paint) : paint);
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}

const shapes = new Map<string, THREE.BufferGeometry>();
/** A shape made once, however often it is put up or the town is built again. */
function known(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const at = `${key}|${geometryDetail()}`;
  let shape = shapes.get(at);
  if (!shape) {
    shape = make();
    shape.userData.shared = true;
    shapes.set(at, shape);
  }
  return shape;
}
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

interface Copy {
  shape: THREE.BufferGeometry;
  at: THREE.Matrix4;
}
const turned = new THREE.Quaternion();
const angles = new THREE.Euler();
const place = (at: V3, turn: V3, size: V3): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    turned.setFromEuler(angles.set(...turn)),
    new THREE.Vector3(...size),
  );
/**
 * Small things that belong together, made as one mesh to a paint: a fence is a hundred boxes, and the town looks at every
 * mesh several times before it is drawn. `into` puts down what has been piled up.
 */
export class Pile {
  private readonly byPaint = new Map<Paint, Copy[]>();
  /** Where what is added from now on hangs: a stem that leans, a grave. */
  frame: THREE.Matrix4 | null = null;

  /** Stands `at`, and leans by `turn`. */
  lean(at: V3, turn: V3 = [0, 0, 0]): void {
    this.frame = place(at, turn, [1, 1, 1]);
  }
  add(shape: THREE.BufferGeometry, paint: Paint, at: V3, turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]): void {
    const matrix = place(at, turn, size);
    if (this.frame) matrix.premultiply(this.frame);
    const copies = this.byPaint.get(paint) ?? [];
    this.byPaint.set(paint, copies);
    copies.push({ shape, at: matrix });
  }
  /** A box with its bottom centre at `at`, as `Model.box` has it, without the bevel. */
  box(size: V3, paint: Paint, at: V3, turn?: V3): void {
    this.add(UNIT_BOX, paint, at, turn, size);
  }
  into(m: THREE.Object3D): void {
    for (const [paint, copies] of this.byPaint) put(m, joined(copies), paint);
    this.byPaint.clear();
  }
  /** All of it as one shape, for what is put up more than once in one paint. */
  shape(): THREE.BufferGeometry {
    return joined([...this.byPaint.values()].flat());
  }
}
const point = new THREE.Vector3();
const facing = new THREE.Matrix3();
function joined(copies: readonly Copy[]): THREE.BufferGeometry {
  const points = copies.reduce((n, c) => n + c.shape.getAttribute("position").count, 0);
  const corners = copies.reduce((n, c) => n + c.shape.index!.count, 0);
  const [pos, nor, uv] = [
    new Float32Array(points * 3),
    new Float32Array(points * 3),
    new Float32Array(points * 2),
  ];
  const index = new Uint16Array(corners);
  let [v, i] = [0, 0];
  for (const { shape, at } of copies) {
    facing.getNormalMatrix(at);
    const [p, n, u] = ["position", "normal", "uv"].map((name) => shape.getAttribute(name));
    for (let k = 0; k < shape.index!.count; k++) index[i++] = shape.index!.getX(k) + v;
    for (let k = 0; k < p!.count; k++, v++) {
      point
        .fromBufferAttribute(p!, k)
        .applyMatrix4(at)
        .toArray(pos, v * 3);
      point
        .fromBufferAttribute(n!, k)
        .applyMatrix3(facing)
        .normalize()
        .toArray(nor, v * 3);
      uv[v * 2] = u!.getX(k);
      uv[v * 2 + 1] = u!.getY(k);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return out;
}

/** A solid of one outline, `[z, y]` corners, pushed along x with its middle at the origin. */
function prism(outline: readonly (readonly [number, number])[], long: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: long, bevelEnabled: false })
    .translate(0, 0, -long / 2)
    .rotateY(Math.PI / 2);
}

/**
 * A house's walls with its gables, its ridge along x: `h` to the eaves and `rise` more to the ridge. Under a hipped roof
 * the gables are cut off flat at `cut` of the rise.
 */
export function walls(
  m: Model,
  w: number,
  d: number,
  h: number,
  rise: number,
  paint: Paint,
  cut = 1,
  from = 0,
): void {
  const z = (d / 2) * (1 - cut);
  const top: [number, number][] =
    cut < 1
      ? [
          [z, h + rise * cut],
          [-z, h + rise * cut],
        ]
      : [[0, h + rise]];
  put(m, prism([[-d / 2, from], [d / 2, from], [d / 2, h], ...top, [-d / 2, h]], w), paint);
}

/** A tiled saddle roof with its ridge along x; `board` paints the boards at its gables, `ends` past the walls. */
export function tiled(
  m: Model,
  w: number,
  d: number,
  y: number,
  rise: number,
  color: string,
  over = 0.14,
  ends = 0,
  board?: string,
): void {
  const slope = Math.atan2(rise, d / 2);
  const len = Math.hypot(d / 2, rise) + over;
  for (const s of [-1, 1]) {
    const lie = m.part([0, y + rise + 0.03, 0]);
    lie.rotation.x = s * slope;
    lie.box([w + ends * 2, 0.07, len], clad(color, "tile"), [0, 0, (s * len) / 2], 0);
    for (const e of board ? [-1, 1] : [])
      lie.box([0.06, 0.13, len], board!, [e * (w / 2 + ends), -0.05, (s * len) / 2], 0);
  }
  if (!isFull()) {
    m.box([w + ends * 2, 0.1, 0.14], "#8a4030", [0, y + rise, 0], 0);
    return;
  }
  const ridge = m.cyl(0.075, w + ends * 2, clad("#8a4030", "tile"), [0, 0, 0], 0.075, 6);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set((w + ends * 2) / 2, y + rise + 0.06, 0);
}

/** World units one repeat of the straw covers. */
const STRAW_SPAN = 1.7;
let strawMap: THREE.CanvasTexture | null = null;
const straws = new Map<string, THREE.MeshToonMaterial>();
/** Straw: stalks down the slope, a darker line where each course ends. Its paint tints it. */
function straw(color: string): THREE.MeshToonMaterial {
  if (!strawMap) {
    strawMap = canvasTexture(
      256,
      256,
      (g) => {
        const rnd = seeded(77);
        g.fillStyle = "#e6e0d2";
        g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 2600; i++) {
          const v = Math.round(178 + rnd() * 77);
          g.fillStyle = `rgba(${v},${v - 6},${v - 22},0.6)`;
          g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.6, 14 + rnd() * 34);
        }
        for (let y = 0; y < 256; y += 64)
          for (let x = 0; x < 256; x += 3) {
            g.fillStyle = `rgba(74,56,30,${0.1 + rnd() * 0.2})`;
            g.fillRect(x, y + rnd() * 6, 3, 3 + rnd() * 7);
          }
      },
      true,
    );
    strawMap.wrapS = strawMap.wrapT = THREE.RepeatWrapping;
    strawMap.userData.shared = true;
  }
  let paint = straws.get(color);
  if (!paint) {
    paint = painted(strawMap, color);
    paint.userData.shared = true;
    straws.set(color, paint);
  }
  return paint;
}

/** The lower of two, rounded over where they meet. */
const softMin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** How thick the straw is, how far it hangs over a gable, and how steep it is hipped. */
const THICK = 0.2;
const GABLE_OVER = 0.24;
const HIP = 1.25;

interface Thatch {
  /** The gables are hipped down to this much of the rise; 1 is no hip. */
  cut?: number;
  /** How far it hangs over the eaves. */
  over?: number;
  /** Kragetræer: pairs of oak sticks crossed over the ridge, that hold it down. */
  sticks?: boolean;
  color?: string;
}

/** A thatched roof over a `w` by `d` house with its eaves at `y`, the ridge along x: thick, and soft at every edge. */
export function thatch(
  m: Model,
  w: number,
  d: number,
  y: number,
  rise: number,
  { cut = 1, over = 0.3, sticks = true, color = P.straw }: Thatch = {},
): void {
  const [W, D] = [w / 2 + GABLE_OVER, d / 2 + over];
  const k = rise / (d / 2);
  const under = (x: number, z: number): number => {
    const slope = rise - k * Math.sqrt(z * z + 0.012);
    if (cut >= 1) return slope;
    return softMin(slope, rise * cut + (W - Math.abs(x)) * HIP - GABLE_OVER * 1.1, 0.16);
  };
  // Closer together at the ends, where the hip is.
  const [nx, nz] = isFull() ? [12, 8] : [6, 4];
  const spread = (n: number, reach: number, power: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const f = (i / n) * 2 - 1;
      return reach * Math.sign(f) * Math.abs(f) ** power;
    });
  const xs = spread(nx, W, 0.62);
  const zs = spread(nz, D, 1.25);
  const pos: number[] = [];
  const uv: number[] = [];
  const row = nx + 1;
  for (const lift of [THICK, 0])
    for (const z of zs)
      for (const x of xs) {
        // The upper sheet draws down a little at its rim: a cut edge, worn round.
        const isRim = lift > 0 && Math.max(Math.abs(x) / W, Math.abs(z) / D) > 0.985;
        pos.push(x, y + under(x, z) + lift * 1.25 - (isRim ? 0.05 : 0), z);
        uv.push(x / STRAW_SPAN, (-Math.abs(z) * Math.hypot(1, k)) / STRAW_SPAN);
      }
  const sheet = row * (nz + 1);
  const faces: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * row + i;
      faces.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      // Underneath, only what shows past the walls; from above nobody sees even that.
      if (!isFull()) continue;
      if (i && j && i < nx - 1 && j < nz - 1) continue;
      const b = sheet + a;
      faces.push(b, b + 1, b + row, b + 1, b + row + 1, b + row);
    }
  put(m, shaped(pos, uv, faces), straw(color));
  // The cut edge of the straw, all the way round.
  const rim = [
    ...Array.from({ length: nx }, (_, i) => i),
    ...Array.from({ length: nz }, (_, j) => j * row + nx),
    ...Array.from({ length: nx }, (_, i) => nz * row + nx - i),
    ...Array.from({ length: nz }, (_, j) => (nz - j) * row),
  ];
  const [epos, euv, efaces]: [number[], number[], number[]] = [[], [], []];
  rim.forEach((a, n) => {
    for (const s of [0, sheet]) epos.push(...pos.slice((a + s) * 3, (a + s) * 3 + 3));
    euv.push(n * 0.16, 0, n * 0.16, 0.14);
    const [p, q] = [n * 2, ((n + 1) % rim.length) * 2];
    efaces.push(p, q, p + 1, q, q + 1, p + 1);
  });
  put(m, shaped(epos, euv, efaces), straw("#8d7448"));
  // The ridge (mønningen): a fold of straw over the top.
  const long = w + GABLE_OVER * 2 - (cut >= 1 ? 0 : ((rise * (1 - cut) + THICK) / HIP) * 2);
  const high = y + rise + THICK * 1.25;
  const lean = Math.atan(k);
  for (const s of [-1, 1]) {
    const fold = m.part([0, high + 0.05, 0]);
    fold.rotation.x = s * lean;
    fold.box([long, 0.07, 0.36], straw(P.ridge), [0, -0.035, s * 0.17], 0);
  }
  if (!sticks) return;
  const n = Math.max(2, Math.round(long / (isFull() ? 0.44 : 1.3)));
  const pairs = new Pile();
  // Each stick lies up one slope and sticks out over the other.
  const foot = 0.4;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1])
      pairs.box(
        [0.05, 0.56, 0.05],
        P.oak,
        [
          ((i + 0.5) / n - 0.5) * (long - 0.1) + s * 0.028,
          high + 0.1 - foot * Math.sin(lean),
          -s * foot * Math.cos(lean),
        ],
        [s * (Math.PI / 2 - lean), 0, 0],
      );
  pairs.into(m);
}

function shaped(pos: number[], uv: number[], faces: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

/** A stepped gable (kamtakker), `w` wide on a wall that ends at `y`, in the XY plane: each step under its own tiles. */
export function stepped(
  m: Model,
  w: number,
  y: number,
  rise: number,
  steps: number,
  thick: number,
  paint: Paint,
): void {
  const n = isFull() ? steps : Math.ceil(steps * 0.6);
  const up = (rise + 0.26) / n;
  const widthOf = (i: number) => w * (1 - i / n) + 0.04;
  const gable = new Pile();
  for (let i = 0; i < n; i++) {
    const [wide, next, top] = [widthOf(i), widthOf(i + 1), y + (i + 1) * up];
    gable.box([wide, up, thick], paint, [0, y + i * up, 0]);
    // The tiles lie on what sticks out past the step above.
    if (i === n - 1) gable.box([wide + 0.06, 0.05, thick + 0.07], P.tile, [0, top, 0]);
    for (const s of isFull() && i < n - 1 ? [-1, 1] : []) {
      const ledge = (wide - next) / 2;
      gable.box([ledge + 0.03, 0.05, thick + 0.07], P.tile, [s * (next / 2 + ledge / 2 + 0.015), top, 0]);
    }
  }
  gable.into(m);
}

/** Segments in half a round arch. */
const archSegments = (): number => (isFull() ? 6 : 3);

/** A round-headed shape, `w` by `h`, in the XY plane with its foot at `at`: `deep` thick, or only its face. */
export function arched(m: Model, w: number, h: number, mat: Paint, at: V3, deep = 0): THREE.Mesh {
  const shape = known(`arch${w},${h},${deep}`, () => {
    const r = w / 2;
    const s = new THREE.Shape();
    s.moveTo(-r, 0);
    s.lineTo(r, 0);
    s.lineTo(r, h - r);
    s.absarc(0, h - r, r, 0, Math.PI, false);
    s.lineTo(-r, 0);
    const curveSegments = archSegments();
    return deep
      ? new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments }).translate(
          0,
          0,
          -deep / 2,
        )
      : new THREE.ShapeGeometry(s, curveSegments);
  });
  return put(m, shape, mat, at);
}

/** A flower's round flat head facing +z, `r` across its half, a dot of `heart` in it. */
export function flowerHead(on: Pile, r: number, color: string, [x, y, z]: V3, heart?: string): void {
  const petals = known("petals", () => new THREE.CircleGeometry(1, isFull() ? 7 : 5));
  on.add(petals, color, [x, y, z], [-0.15, 0, 0], [r, r, 1]);
  if (heart && isFull()) on.add(petals, heart, [x, y, z + 0.01], [-0.15, 0, 0], [r * 0.36, r * 0.36, 1]);
}

/** The wall left over a round-headed opening `gap` wide, `w` by `h` with the arch springing at its foot. */
export function spandrel(
  m: Model,
  w: number,
  h: number,
  gap: number,
  deep: number,
  mat: Paint,
  at: V3,
): void {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-gap / 2, 0);
  s.absarc(0, 0, gap / 2, Math.PI, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  const extruded = new THREE.ExtrudeGeometry(s, {
    depth: deep,
    bevelEnabled: false,
    curveSegments: archSegments(),
  });
  put(m, extruded.translate(0, 0, -deep / 2), mat, at);
}

/** A pane that is lit from inside after dark. */
export function pane(m: Model, size: V3, at: V3): void {
  const [w, h, thick] = size;
  const glass = isFull()
    ? m.box(size, P.pane, at, 0)
    : m.plane(w, h, P.pane, [at[0], at[1] + h / 2, at[2] + thick / 2 + 0.01]);
  glass.castShadow = false;
  nightGlow(glass, LAMPLIT);
}

/** A village window, two by three small panes in a white frame, its sill's middle at `at`. */
export function sash(m: Model, at: V3, w = 0.46, h = 0.58): void {
  const frame = known(`sash${w},${h}`, () => {
    const wood = new Pile();
    wood.box([w + 0.1, h + 0.1, 0.05], P.white, [0, -0.05, 0]);
    if (isFull()) {
      wood.box([0.035, h, 0.055], P.white, [0, 0, 0.018]);
      for (const y of [h / 3, (h * 2) / 3]) wood.box([w, 0.028, 0.055], P.white, [0, y - 0.014, 0.018]);
      wood.box([w + 0.18, 0.04, 0.12], P.white, [0, -0.08, 0.03]);
    }
    return wood.shape();
  });
  const f = m.part(at);
  put(f, frame, P.white);
  pane(f, [w, h, 0.05], [0, 0, 0.012]);
}

/** Pixels to a unit of a painted board. */
const BOARD_PX = 220;
const signs = new Map<string, THREE.MeshToonMaterial>();
/**
 * A painted board facing +z with its middle at `at`: `draw` gets its canvas and how big that is. `name` is its own in the
 * village: it is painted once, however many of it hang there and however often the town is built.
 */
export function board(
  m: Model,
  name: string,
  w: number,
  h: number,
  at: V3,
  draw: (g: CanvasRenderingContext2D, W: number, H: number) => void,
  px = BOARD_PX,
): THREE.Mesh {
  let paint = signs.get(name);
  if (!paint) {
    const [W, H] = [Math.round(w * px), Math.round(h * px)];
    const map = canvasTexture(W, H, (g) => draw(g, W, H), true);
    paint = painted(map);
    map.userData.shared = paint.userData.shared = true;
    signs.set(name, paint);
  }
  return m.plane(w, h, paint, at);
}

interface Lettering {
  color: string;
  weight?: string;
  family?: string;
  /** As wide as it may get. */
  max?: number;
}
/** A line of lettering `size` pixels high, its middle at (x, y). */
export function letter(
  g: CanvasRenderingContext2D,
  words: string,
  x: number,
  y: number,
  size: number,
  { color, weight = "700", family = SERIF, max }: Lettering,
): void {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${family}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(words, x, y, max);
}
export function fill(g: CanvasRenderingContext2D, color: string, W: number, H: number): void {
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
}

/** A white picket fence (stakit), `len` along x with its middle at the origin. */
export function stakit(m: Model, len: number, high: number, every: number): void {
  const wood = new Pile();
  if (isFull()) {
    for (const y of [0.13, high - 0.13]) wood.box([len, 0.045, 0.03], P.white, [0, y, -0.025]);
    const n = Math.max(2, Math.round(len / every));
    for (let i = 0; i < n; i++)
      wood.box([0.075, high - 0.05 + (i % 2) * 0.012, 0.024], P.white, [
        ((i + 0.5) / n - 0.5) * len,
        0.05,
        0,
      ]);
    for (const s of [-1, 1]) wood.box([0.09, high + 0.08, 0.09], P.white, [(s * len) / 2, 0, -0.02]);
  } else {
    // A rail and a few broad pales, enough to see through.
    wood.box([len, 0.06, 0.05], P.white, [0, high - 0.12, 0]);
    const n = Math.round(len);
    for (let i = 0; i <= n; i++) wood.box([0.13, high, 0.06], P.white, [(i / n - 0.5) * len, 0, 0]);
  }
  wood.into(m);
}

const stones = new Map<number, THREE.BufferGeometry>();
/** How many different field stones there are. */
const STONES = 6;
/** A field stone of a few faces about a unit across, flat side down; `isFine` for one that is looked at by itself. */
function fieldstone(seed: number, isFine: boolean): THREE.BufferGeometry {
  const k = seed % STONES;
  const detail = isFine && isFull() ? 1 : 0;
  const known = stones.get(k + detail * STONES);
  if (known) return known;
  const g = new THREE.IcosahedronGeometry(0.5, detail);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const f =
      1 + 0.16 * Math.sin(x * 5.1 + k * 2) + 0.13 * Math.sin(z * 6.3 + k * 3.1) + 0.1 * Math.sin(y * 4.7 + k);
    p.setXYZ(i, x * f, Math.max(0, y * f + 0.36), z * f);
  }
  g.computeVertexNormals();
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  g.userData.shared = true;
  stones.set(k + detail * STONES, g);
  return g;
}

interface Stone {
  color?: string;
  turn?: number;
  isFine?: boolean;
}
export function stone(
  m: Model,
  seed: number,
  at: V3,
  size: V3,
  { color = P.granite, turn = seed * 1.7, isFine = false }: Stone = {},
): THREE.Mesh {
  const s = put(m, fieldstone(seed, isFine), clad(color, "rock"), at);
  s.scale.set(...size);
  s.rotation.y = turn;
  return s;
}

/** A length of the churchyard's dyke along x: two courses of field stones, the big ones at the bottom. */
export function dyke(m: Model, len: number, seed: number): void {
  const rnd = seeded(seed);
  if (!isFull()) {
    m.box([len, 0.4, 0.42], "#847f7c", [0, 0, 0], 0);
    m.box([len * 0.55, 0.1, 0.36], "#a69c8f", [(rnd() - 0.5) * len * 0.4, 0.4, 0], 0);
    return;
  }
  const tones = ["#97918a", "#847f7c", "#a69c8f", "#8f817b", "#7d8088"];
  m.box([len, 0.3, 0.26], clad("#6b6861", "rock"), [0, 0, 0], 0);
  // Two tones to a length, and other ones in the next.
  const pick = Math.floor(rnd() * tones.length);
  const pair = [pick, pick + 1 + Math.floor(rnd() * (tones.length - 1))].map((k) =>
    clad(tones[k % tones.length]!, "rock"),
  );
  const field = new Pile();
  const course = (n: number, y: number, tall: number, deep: number) => {
    for (let i = 0; i < n; i++)
      field.add(
        fieldstone(Math.floor(rnd() * STONES), false),
        pair[Math.floor(rnd() * 2)]!,
        [((i + 0.5) / n - 0.5) * len, y, (rnd() - 0.5) * 0.04],
        [0, (rnd() - 0.5) * 0.5, 0],
        [(len / n) * 1.22, tall * (0.92 + rnd() * 0.2), deep],
      );
  };
  course(Math.round(len * 1.7), -0.02, 0.37, 0.5);
  course(Math.round(len * 1.2), 0.25, 0.27, 0.42);
  field.into(m);
}

let flagPaint: THREE.MeshToonMaterial | null = null;
/** Dannebrog in its own proportions, 28 by 37 with a cross 4 wide, seen from both sides. */
export function dannebrog(): THREE.MeshToonMaterial {
  if (flagPaint) return flagPaint;
  const px = 4;
  const map = canvasTexture(
    37 * px,
    28 * px,
    (g) => {
      fill(g, P.red, 37 * px, 28 * px);
      g.fillStyle = "#ffffff";
      g.fillRect(12 * px, 0, 4 * px, 28 * px);
      g.fillRect(0, 12 * px, 37 * px, 4 * px);
    },
    true,
  );
  flagPaint = painted(map);
  flagPaint.side = THREE.DoubleSide;
  map.userData.shared = flagPaint.userData.shared = true;
  return flagPaint;
}
/** Its height for a width. */
export const FLAG_RATIO = 28 / 37;

/** The long pennant (vimpel) that flies when Dannebrog does not: a pointed strip from the origin along +x. */
export function vimpel(long: number, high: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, 0, -high, 0, long, -high * 0.9, long * 0.08], 3),
  );
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0.5], 2));
  g.computeVertexNormals();
  return g;
}

/** A crown in gold, `s` high, its foot at `at`: over the kro's name, the kringle, the horn on the post box. */
export function crown(m: Model, at: V3, s: number): void {
  const c = m.part(at);
  c.box([s * 1.5, s * 0.28, 0.05], P.gold, [0, 0, 0], 0);
  for (const x of isFull() ? [-0.6, 0, 0.6] : [0]) {
    c.box([s * 0.2, s * (x ? 0.4 : 0.62), 0.045], P.gold, [x * s, s * 0.26, 0], 0).rotation.z = -x * 0.35;
    c.box([s * 0.22, s * 0.2, 0.055], "#d8343c", [x * s * 1.18, s * (x ? 0.62 : 0.84), 0], 0).rotation.z =
      Math.PI / 4;
  }
}
