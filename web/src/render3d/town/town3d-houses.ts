/**
 * The buildings of the town: a company's house by tier (basement hatch to mansion, in the company's own
 * colours, with its name on a sign and its logo across the roof) and the Tavern. Faithful to
 * `web/src/art/buildings.ts`. Every model faces +z with its origin on the ground at the middle of its
 * front wall, the door in the middle: the door tile lies just in front of it.
 */

import { type Brand, houseTierName } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { light } from "../furniture/furniture.ts";
import { clad } from "../kit/cladding.ts";
import {
  canvasTexture,
  geometryDetail,
  glow,
  Model,
  painted,
  seeded,
  ticks,
  tint,
  toon,
} from "../kit/kit.ts";
import { plant } from "./foliage3d.ts";
import { bush, hedge, mailbox, nightGlow } from "./props.ts";

interface Style {
  wall: string;
  roof: string;
  trim: string;
}

/** The house styles of the 2D art, by tier (a company without a brand wears these). */
const HOUSE_STYLES: readonly Style[] = [
  { wall: C.woodLight, roof: C.wood, trim: C.woodDark },
  { wall: C.woodLight, roof: "#7a5a44", trim: C.woodDark },
  { wall: "#f3e7cf", roof: C.roofRed, trim: C.woodDark },
  { wall: C.white, roof: "#4f7fd0", trim: "#3b62a8" },
  { wall: "#fbf4e6", roof: "#4a4f63", trim: "#8a6d3b" },
  { wall: "#f6ecd6", roof: "#3f7a78", trim: "#d4a93a" },
];

const FLOOR = 1.0;
const PLINTH = 0.2;

/** How bright a logo board shines at night on the full tiers, as a share of its paint. */
const LOGO_NIGHT = 0.2;
/** Each logo once it has loaded, or the redraws waiting for it. */
const logos = new Map<string, HTMLImageElement | (() => void)[]>();

/** A company logo fitted into a box, smoothly; `again` runs once it has loaded. */
export function drawLogo(
  g: CanvasRenderingContext2D,
  src: string,
  w: number,
  h: number,
  again: () => void,
): void {
  const known = logos.get(src);
  if (known === undefined) {
    const waiting = [again];
    logos.set(src, waiting);
    const img = new Image();
    img.onload = () => {
      logos.set(src, img);
      for (const redraw of waiting) redraw();
    };
    img.src = src;
    return;
  }
  // Every board built while it loads repaints, not just the first. A town rebuilt meanwhile would keep a blank one.
  if (Array.isArray(known)) {
    known.push(again);
    return;
  }
  // Fit the logo inside the box, keeping its proportions and centring it.
  const scale = Math.min(w / (known.naturalWidth || w), h / (known.naturalHeight || h));
  const iw = (known.naturalWidth || w) * scale;
  const ih = (known.naturalHeight || h) * scale;
  g.imageSmoothingEnabled = true;
  g.drawImage(known, (w - iw) / 2, (h - ih) / 2, iw, ih);
}

/**
 * A board with the company's logo, `w`×`h` inside a frame, standing on the floor of its own model and facing +z.
 * The logo sits in a margin on the brand's plaque colour, and the board lights up at night so it reads after dark.
 */
function logoBoard(brand: Brand, w: number, h: number, frame: string): Model {
  const m = new Model();
  m.box([w + 0.12, h + 0.12, 0.08], frame, [0, 0, 0], 0.02);
  const cw = Math.round(w * 96);
  const ch = Math.round(h * 96);
  const pad = Math.round(Math.min(cw, ch) * 0.1);
  const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = brand.plaque;
    g.fillRect(0, 0, cw, ch);
    if (!brand.logo) return;
    g.save();
    g.translate(pad, pad);
    drawLogo(g, brand.logo, cw - 2 * pad, ch - 2 * pad, () => {
      draw(g);
      tex.needsUpdate = true;
    });
    g.restore();
  };
  const tex = canvasTexture(cw, ch, draw, true);
  tex.userData.mutable = true;
  const face = m.plane(w, h, painted(tex, geometryDetail() ? "#ebe7df" : "#ffffff"), [
    0,
    (h + 0.12) / 2,
    0.045,
  ]);
  const lit = glow("#fff", tex);
  // The full tiers' night is darker than a white board at full strength: it outshone the town.
  if (geometryDetail()) lit.color.setScalar(LOGO_NIGHT);
  nightGlow(face, lit);
  return m;
}

/**
 * The logo as big as the roof takes it, flat on the front slope of a `gableRoof` (eaves at `y`) in `roof`'s
 * frame. The front slope faces the camera, so this is what you see of a house from across the town.
 */
function roofLogo(
  roof: Model,
  brand: Brand,
  w: number,
  d: number,
  y: number,
  rise: number,
  frame: string,
): void {
  const half = d / 2 + 0.2;
  const slope = Math.atan2(rise, half);
  const length = Math.hypot(half, rise);
  const h = Math.min(1.3, length * 0.6);
  const bw = Math.min(w - 0.8, h * (w >= 7 ? 2.6 : 2.2));
  // The board's bottom edge, along the slope up from the eave, centring it; lifted clear of the shingle courses.
  const up = (length - (h + 0.12)) / 2;
  const lift = 0.08;
  const board = logoBoard(brand, bw, h, frame);
  board.position.set(
    0,
    y + up * Math.sin(slope) + lift * Math.cos(slope),
    half - up * Math.cos(slope) + lift * Math.sin(slope),
  );
  board.rotation.x = slope - Math.PI / 2;
  roof.add(board);
}

/** A single sheet of overlapping shingles, tinted by each company's roof colour. */
let shingles: THREE.CanvasTexture | undefined;
export function roofTiles(): THREE.CanvasTexture {
  if (shingles) return shingles;
  shingles = canvasTexture(
    128,
    96,
    (g) => {
      const rnd = seeded(47);
      g.fillStyle = "#ababab";
      g.fillRect(0, 0, 128, 96);
      for (let y = 0; y < 96; y += 16) {
        const offset = y % 32 ? -8 : 0;
        for (let i = 0; i < 8; i++) {
          const x = offset + i * 16;
          const tone = 219 + Math.floor(rnd() * 32);
          const tile = (left: number) => {
            g.fillStyle = `rgb(${tone},${tone},${tone})`;
            g.fillRect(left, y + 1, 15, 14);
            g.fillStyle = "rgba(0,0,0,0.11)";
            g.fillRect(left, y + 1, 15, 3);
            g.fillStyle = "#ffffff";
            g.fillRect(left + 1, y + 14, 13, 1);
          };
          tile(x);
          if (x < 0) tile(x + 128);
        }
      }
    },
    true,
  );
  shingles.wrapS = THREE.RepeatWrapping;
  shingles.userData.shared = true;
  return shingles;
}

/** A roof's paint after some winters: a company's colour, but no longer the brightest thing in town. */
const weathered = (color: string): string =>
  `#${new THREE.Color(color).lerp(new THREE.Color("#7d766e"), 0.16).getHexString()}`;

/** A gable roof over a `w`×`d` house with eaves at `y`; the ridge runs along x. Returns the rise. */
function gableRoof(
  m: Model,
  w: number,
  d: number,
  y: number,
  color: string,
  gable: string,
  wall: "clap" | "plaster" = "clap",
): number {
  const half = d / 2 + 0.2;
  const rise = Math.min(1.25, d * 0.42);
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(0, rise);
  shape.lineTo(half, 0);
  shape.lineTo(-half, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w + 0.3, bevelEnabled: false });
  geo.translate(0, 0, -(w + 0.3) / 2);
  // The two slopes share the same rise. Run the courses along the ridge and meet the eaves on a full row.
  const position = geo.getAttribute("position");
  const normal = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) > 0) uv.setXY(i, position.getZ(i) / 3.2, position.getY(i) / rise);
    else uv.setXY(i, 0.06, 0.08);
  }
  const mesh = new THREE.Mesh(
    geo,
    geometryDetail() ? clad(weathered(color), "tile") : painted(roofTiles(), color),
  );
  mesh.rotation.y = Math.PI / 2;
  mesh.position.y = y;
  mesh.castShadow = mesh.receiveShadow = true;
  m.add(mesh);
  const trim = tint(color, -0.36);
  m.box([w + 0.44, 0.12, 0.16], trim, [0, y + rise - 0.055, 0], 0.025);
  for (const s of [-1, 1]) {
    m.box([w + 0.38, 0.09, 0.1], trim, [0, y - 0.055, s * (half - 0.025)], 0.01);
    for (const end of [-1, 1]) {
      const edge = m.box(
        [0.075, 0.1, Math.hypot(half, rise)],
        trim,
        [end * (w / 2 + 0.18), y + rise / 2 - 0.075, (s * half) / 2],
        0,
      );
      edge.rotation.x = s * Math.atan(rise / half);
    }
  }
  const end = new THREE.Shape();
  end.moveTo(-d / 2, 0);
  end.lineTo(0, rise - 0.12);
  end.lineTo(d / 2, 0);
  // End panels sit outside the roof caps; a second solid prism would overlap the roof's underside.
  const eg = new THREE.ShapeGeometry(end);
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(eg, clad(gable, wall));
    face.rotation.y = (s * Math.PI) / 2;
    face.position.set(s * ((w + 0.3) / 2 + 0.008), y, 0);
    face.receiveShadow = true;
    m.add(face);
  }
  return rise;
}

/**
 * A window on a wall face (a part looking along +z), centred at `x`, sill at `y`. `home` (0 to 1) is who is behind it at
 * night, on the full tiers: nobody at the low end, then someone with only a lamp on.
 */
function windowOn(face: Model, x: number, y: number, trim: string, box = false, home = 1): void {
  face.box([0.5, 0.56, 0.05], C.white, [x, y - 0.04, 0], 0.015);
  const pane = face.box([0.38, 0.44, 0.05], "#a8dcf7", [x, y + 0.02, 0.01], 0.005);
  pane.userData.officeWindow = true;
  pane.castShadow = false;
  if (home > 0.3 || !geometryDetail()) nightGlow(pane, home > 0.46 ? "#ffd98a" : "#c98f4e");
  face.box([0.03, 0.44, 0.06], C.white, [x, y + 0.02, 0.01]).userData.detailSize = 0.03;
  face.box([0.38, 0.03, 0.06], C.white, [x, y + 0.22, 0.01]).userData.detailSize = 0.03;
  face.box([0.58, 0.05, 0.1], C.white, [x, y - 0.06, 0.03], 0.01);
  for (const s of [-1, 1]) {
    face.box([0.1, 0.54, 0.03], tint(trim, 0.05), [x + s * 0.33, y - 0.03, 0.02], 0.01);
  }
  if (!box) return;
  if (geometryDetail()) {
    // A window box with flowers in it.
    face.box([0.54, 0.1, 0.15], C.woodDark, [x, y - 0.17, 0.09], 0.01);
    const greens = plant("sill", Math.round((x + 9) * 31));
    greens.position.set(x, y - 0.08, 0.1);
    face.add(greens);
  } else face.box([0.5, 0.08, 0.12], C.leafLight, [x, y - 0.12, 0.08], 0.03);
}

/** The front door in the middle of a wall, in the company's trim colour. */
function doorOn(m: Model, trim: string, width = 0.62): void {
  m.box([width, 0.98, 0.07], C.white, [0, 0, 0], 0.02);
  m.box([width - 0.1, 0.9, 0.07], tint(trim, -0.1), [0, 0, 0.02], 0.015);
  for (const y of [0.1, 0.52]) m.box([width - 0.26, 0.32, 0.02], tint(trim, 0.12), [0, y, 0.06], 0.01);
  m.ball(0.03, "#e9b73d", [width / 2 - 0.12, 0.45, 0.1]);
  m.box([0.85, 0.08, 0.36], C.stoneLight, [0, 0, 0.1], 0.02);
  nightGlow(m.box([0.08, 0.16, 0.08], "#f4e6c0", [width / 2 + 0.18, 0.7, 0.07], 0.02), "#ffe28a");
}

/** A run of picket fence `len` long round `x`: two rails, pointed pickets no two quite alike, a post at each end. */
function pickets(part: Model, x: number, len: number): void {
  const wood = ["#b98d63", "#c39a70", "#ae825a", "#bd946b"];
  for (const y of [0.13, 0.29]) part.box([len, 0.045, 0.03], "#a47a53", [x, y, -0.02], 0.005);
  const n = Math.max(2, Math.round(len / 0.165));
  for (let i = 0; i < n; i++) {
    const at = x - len / 2 + ((i + 0.5) / n) * len;
    const r = Math.abs(Math.sin((at + x * 3.7) * 91.7 + len * 13));
    const tall = 0.35 + r * 0.035;
    const board = part.box([0.088, tall, 0.022], wood[Math.floor(r * 3.99)]!, [at, 0.03, 0.012], 0.006);
    board.rotation.z = (r - 0.5) * 0.03;
    // Its point: a little square stood on its corner, half sunk in the board's top.
    const tip = part.box(
      [0.062, 0.062, 0.021],
      wood[Math.floor(r * 3.99)]!,
      [at, tall - 0.012, 0.012],
      0.004,
    );
    tip.rotation.z = Math.PI / 4;
  }
  for (const s of [-1, 1]) {
    part.box([0.1, 0.46, 0.1], "#9b7049", [x + (s * len) / 2, 0, 0], 0.012);
    part.box([0.13, 0.035, 0.13], "#ad8259", [x + (s * len) / 2, 0.46, 0], 0.01);
  }
}

/**
 * One run of the lot's fence, as the 2D art draws it: a thick rail and chunky posts every half tile, in ink-edged
 * light wood.
 */
function picket(m: Model, x0: number, x1: number, z: number, alongZ = false, solid = false): void {
  const part = alongZ ? m.part([z, 0, 0], -Math.PI / 2) : m.part([0, 0, z]);
  const a = Math.min(x0, x1);
  const len = Math.abs(x1 - x0);
  if (geometryDetail()) {
    pickets(part, (x0 + x1) / 2, len);
    return;
  }
  if (solid) {
    // The side runs are drawn solid in 2D: a board the length of the run.
    part.box([len, 0.34, 0.07], C.ink, [(x0 + x1) / 2, 0.05, 0], 0.01);
    part.box([len - 0.06, 0.28, 0.08], C.woodLight, [(x0 + x1) / 2, 0.08, 0], 0.005);
  }
  const n = Math.max(1, Math.round(len / 0.5));
  for (let i = 0; i <= n; i++) {
    // The side runs' end posts are the front and back runs' corner posts: leave them out so they don't share faces.
    if (alongZ && (i === 0 || i === n)) continue;
    const x = a + (i / n) * len;
    part.box([0.2, 0.42, 0.1], C.ink, [x, 0, 0], 0.01);
    part.box([0.1, 0.34, 0.12], C.woodLight, [x, 0.04, 0], 0.005);
  }
  if (!solid) {
    part.box([len, 0.14, 0.076], C.ink, [(x0 + x1) / 2, 0.22, 0.01], 0.005).userData.detailSize = 0.14;
    part.box(
      [len - 0.008, 0.06, 0.096],
      C.woodLight,
      [(x0 + x1) / 2, 0.26, 0.008],
      0.003,
    ).userData.detailSize = 0.06;
  }
}

/** The lot's fence, as in 2D: back, sides, and the front with a gap for the path to the door. */
function yard(m: Model): void {
  // On the 2D lot's lines, in the model's frame (its z = 0 is a quarter tile below the door tile's top): the
  // lot's rails sit 2.3 and 6.65 tiles down its 7 x 5 tiles, the posts a fifth of a tile in from the sides, the
  // gap is -0.75..+0.625 tile round the door.
  picket(m, -3.3, 3.3, -3.95);
  picket(m, -3.3, -0.75, 0.4);
  picket(m, 0.625, 3.3, 0.4);
  picket(m, -3.95, 0.4, -3.3, true, true);
  picket(m, -3.95, 0.4, 3.3, true, true);
}

/** A company's name as a sign shows it: names over 16 characters are cut to 15 and an ellipsis. */
function signName(name: string): string {
  return name.length > 16 ? `${name.slice(0, 15)}…` : name;
}

/** A signpost in the front garden: the company's name on a plank. */
function nameSign(m: Model, name: string, at: [number, number], trim: string): void {
  m.box([0.07, 1.0, 0.07], C.woodDark, [at[0], 0, at[1]], 0.02);
  const tex = canvasTexture(
    320,
    72,
    (g) => {
      g.fillStyle = "#2b2433";
      g.beginPath();
      g.roundRect(0, 0, 320, 72, 14);
      g.fill();
      g.strokeStyle = trim;
      g.lineWidth = 4;
      g.strokeRect(5, 5, 310, 62);
      g.fillStyle = "#ffe28a";
      g.font = "800 34px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(signName(name), 160, 38);
    },
    true,
  );
  const board = m.part([at[0], 0.7, at[1] + 0.05]);
  board.box([1.3, 0.3, 0.05], "#2b2433", [0, 0, 0], 0.01);
  board.plane(1.24, 0.28, glow("#fff", tex), [0, 0.15, 0.03]);
}

/** A name board over the door, on a facade. */
function nameBoard(m: Model, name: string, y: number, trim: string): void {
  const board = m.part([0, y, 0.02]);
  const tex = canvasTexture(
    320,
    64,
    (g) => {
      g.fillStyle = "#2b2433";
      g.beginPath();
      g.roundRect(0, 0, 320, 64, 14);
      g.fill();
      g.fillStyle = "#ffe28a";
      g.font = "800 34px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(signName(name), 160, 34);
    },
    true,
  );
  board.box([1.4, 0.28, 0.05], trim, [0, 0, 0], 0.01);
  board.plane(1.3, 0.22, glow("#fff", tex), [0, 0.14, 0.03]);
}

/** A lantern on a post. */
function lantern(m: Model, x: number, z: number): void {
  m.box([0.05, 0.5, 0.05], C.woodDark, [x, 0, z]);
  nightGlow(m.box([0.14, 0.18, 0.14], C.lamp, [x, 0.5, z], 0.03), "#ffe28a");
  m.box([0.18, 0.04, 0.18], "#2b2433", [x, 0.68, z], 0.01);
}

/**
 * A company's house by tier (0 basement hatch … 5 mansion) with the lot's yard, fence, bushes and mailbox.
 * `brand` recolours roof, walls and trim and hangs the logo plaque; without it the tier's own style.
 */
export function companyHouse(tier: number, name: string, brand: Brand | null): Model {
  const t = Math.max(0, Math.min(tier, HOUSE_STYLES.length - 1));
  const base = HOUSE_STYLES[t]!;
  const s: Style = brand ? { wall: brand.wall, roof: brand.roof, trim: brand.trim } : base;
  const m = new Model();
  m.name = `house:${houseTierName(t)}`;

  if (t === 0) return basement(m, name, s, brand);

  const spec = [
    null,
    { w: 3, d: 2.1, floors: 1 },
    { w: 5, d: 2.8, floors: 1 },
    { w: 5, d: 3.0, floors: 2 },
    { w: 7, d: 3.3, floors: 2 },
    { w: 7, d: 3.5, floors: 3 },
  ][t]!;
  const { w, d, floors } = spec;
  const h = floors * FLOOR + PLINTH + 0.05;
  const wide = t >= 4;

  if (!wide) yard(m);
  // Walls on a stone plinth, with a band between floors.
  m.box([w + 0.15, PLINTH, d + 0.15], C.stone, [0, 0, -d / 2], 0.02);
  if (t === 1) {
    // Planks.
    m.box([w, h - PLINTH, d], clad(s.wall, "boards"), [0, PLINTH, -d / 2], 0.02);
    for (let x = -w / 2 + 0.25; x < w / 2 && !geometryDetail(); x += 0.25) {
      m.box([0.015, h - PLINTH - 0.04, 0.02], tint(s.wall, -0.14), [x, PLINTH + 0.02, 0.01]);
    }
  } else {
    m.box([w - 0.008, h - PLINTH - 0.008, d - 0.016], clad(s.wall, "clap"), [0, PLINTH, -d / 2], 0.02);
    // The full tiers' weatherboards are the material's own.
    for (let y = PLINTH + 0.15; y < h - 0.1 && !geometryDetail(); y += 0.2) {
      m.box([w + 0.005, 0.012, d + 0.005], tint(s.wall, -0.07), [0, y, -d / 2], 0.002);
    }
  }
  for (let f = 1; f < floors; f++) {
    m.box(
      [w + 0.05, 0.07, d + 0.05],
      t >= 4 ? s.trim : tint(s.wall, -0.14),
      [0, PLINTH + f * FLOOR, -d / 2],
      0.01,
    );
  }
  const eave = h;
  const roofGroup = m.part([0, 0, -d / 2]);
  const rise = gableRoof(roofGroup, w, d, eave, s.roof, tint(s.wall, -0.04));
  if (t === 1) roofGroup.rotation.z = 0.035;

  // Windows: the most that fit, an odd number so the middle one sits over the door.
  let n = 1;
  while ((n + 2) * 0.5 + (n + 1) * 0.5 <= w - 0.3) n += 2;
  const step = (w - 0.6) / Math.max(1, n);
  const face = m.part([0, 0, 0]);
  // The same windows every night: a company's own.
  const home = geometryDetail() ? seeded([...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) : () => 1;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < n; i++) {
      if (f === 0 && i === (n - 1) / 2) continue;
      const x = n === 1 ? 0 : -((n - 1) * step) / 2 + i * step;
      windowOn(face, x, 0.52 + PLINTH + f * FLOOR - 0.05, s.trim, f === 0 && t === 2, home());
    }
  }

  const side = (sign: number) => {
    const sf = m.part([sign * (w / 2), 0, -d / 2], (sign * Math.PI) / 2);
    const cols = Math.max(1, Math.floor(d / 1.2));
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const x = -((cols - 1) * 0.55) + c * 1.1;
        windowOn(sf, x, 0.52 + PLINTH + f * FLOOR - 0.05, s.trim, false, home());
      }
    }
  };
  side(1);
  side(-1);

  // The door, a chimney, flower boxes, a portico.
  const door = m.part([0, PLINTH, 0]);
  doorOn(door, s.trim);
  if (t <= 3) {
    const cx = w / 2 - 0.55;
    m.box(
      [0.36, 0.5 + rise + 0.25, 0.36],
      t === 1 ? C.metalLight : clad("#b0443a", "brick"),
      [cx, eave, -d / 2 - 0.2],
      0.03,
    );
    m.box(
      [0.46, 0.08, 0.46],
      t === 1 ? C.metal : "#8a3a32",
      [cx, eave + 0.75 + rise * 0.5, -d / 2 - 0.2],
      0.02,
    );
    if (t % 2) smokes(m.part([cx, 0, -d / 2 - 0.2]), eave + 0.85 + rise * 0.5);
  }
  if (wide) {
    // Two columns and a lintel framing the door, a balcony ledge over it.
    for (const x of [-0.62, 0.62]) {
      m.cyl(0.1, 1.15, C.white, [x, PLINTH, 0.28], 0.1, 14);
      m.box([0.28, 0.06, 0.28], C.stoneLight, [x, PLINTH, 0.28], 0.01);
    }
    m.box([1.6, 0.1, 0.5], s.trim, [0, PLINTH + 1.15, 0.2], 0.02);
    m.box([1.7, 0.05, 0.6], C.white, [0, PLINTH + 1.25, 0.2], 0.015);
    for (const x of [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78])
      m.box([0.03, 0.2, 0.03], C.white, [x, PLINTH + 1.3, 0.46]);
    m.box([1.7, 0.04, 0.04], C.white, [0, PLINTH + 1.5, 0.46]);
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) m.add(placed(bush(Math.round(x * 31) + t), x, 0.3));
    m.add(placed(hedge(2.0, 0.45, 0.4), -2.4, 0.5));
    m.add(placed(hedge(2.0, 0.45, 0.4), 2.4, 0.5));
    m.box([w + 0.08, 0.06, d + 0.08], s.trim, [0, h - 0.04, -d / 2], 0.01);
  } else {
    m.add(placed(bush(7 + t), -w / 2 - 0.2, 0.3));
    m.add(placed(bush(9 + t), w / 2 + 0.2, 0.3));
  }

  // The name on its sign; the logo across the roof.
  if (floors >= 2) nameBoard(m, name, PLINTH + (wide ? 0.96 : 1.02), s.trim);
  else nameSign(m, name, [1.5, 0.35], s.trim);
  if (brand?.logo != null) roofLogo(roofGroup, brand, w, d, eave, rise, s.trim);

  if (t === 5) tower(m, d, h, rise, s, brand);

  // The mailbox, in the company's colours.
  const mb = mailbox(brand?.roof ?? s.roof);
  mb.position.set(-1.35, 0, 0.5);
  m.add(mb);
  return m;
}

/** How wide and deep the house of a tier is, walls and steps, from the middle of its front wall. */
export function houseFootprint(tier: number): { w: number; d: number; front: number } {
  const t = Math.max(0, Math.min(tier, HOUSE_STYLES.length - 1));
  const [w, d] = [
    [3.2, 1.6],
    [3, 2.1],
    [5, 2.8],
    [5, 3.0],
    [7, 3.3],
    [7, 3.5],
  ][t] as [number, number];
  return { w: w + 0.1, d: d + (t ? 0 : -0.5), front: t >= 4 ? 0.75 : t ? 0.12 : 0.45 };
}

/** Marks the top of a chimney, `y` up `m`, for the town to raise smoke from. */
function smokes(m: Model, y: number): void {
  m.part([0, y, 0]).userData.smoke = true;
}

/** Puts a model at a spot and gives it back. */
function placed<T extends THREE.Object3D>(o: T, x: number, z: number): T {
  o.position.set(x, 0, z);
  return o;
}

/** The mansion's tower: two windows high with a pointed roof and a flag in the plaque colour. */
function tower(m: Model, d: number, h: number, rise: number, s: Style, brand: Brand | null): void {
  const tw = 1.7;
  const th = 1.9;
  const top = h + rise * 0.7;
  const t = m.part([0, 0, -d + 0.9]);
  t.box([tw, top + th - 0.2, tw], clad(s.wall, "clap"), [0, 0.1, 0], 0.02);
  t.box([tw + 0.1, 0.08, tw + 0.1], s.trim, [0, top + 0.2, 0], 0.01);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.85, 1.0, 4), toon(s.roof));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = top + th + 0.35;
  roof.castShadow = true;
  t.add(roof);
  t.box([tw + 0.3, 0.1, tw + 0.3], s.trim, [0, top + th - 0.25, 0], 0.02);
  // The flag.
  t.cyl(0.015, 0.7, C.metal, [0, top + th + 0.8, 0], 0.015, 6);
  const flag = t.box([0.5, 0.3, 0.02], brand?.plaque ?? "#e25d5d", [0.26, top + th + 1.2, 0], 0.005);
  ticks.push((time) => (flag.rotation.y = Math.sin(time * 3) * 0.18));
  const face = t.part([0, 0, tw / 2]);
  windowOn(face, 0, top - 0.3, s.trim);
  windowOn(face, 0, top + 0.6, s.trim);
}

/**
 * The cellar of the lowest tier: a hatch with its doors swung open, a barred window, a signpost and the logo's
 * billboard.
 */
function basement(m: Model, name: string, s: Style, brand: Brand | null): Model {
  yard(m);
  m.box([2.3, 0.2, 1.5], C.stoneDark, [0, 0, -0.35], 0.03);
  m.box([1.8, 0.02, 1.1], "#1f1b19", [0, 0.2, -0.35]);
  ["#5a5048", "#4a423c", "#3a3430", "#2c2724"].forEach((c, i) => {
    m.box([1.7, 0.012, 0.22], c, [0, 0.225 + i * 0.001, -0.02 - i * 0.26]);
  });
  // Both leaves swung open, hinged at the frame.
  for (const sx of [-1, 1]) {
    const door = m.part([sx * 1.55, 0.05, -0.35]);
    door.box([0.12, 1.15, 0.75], s.roof, [0, 0, 0], 0.02);
    door.rotation.z = sx * 1.1;
    door.box([0.14, 0.04, 0.75], tint(s.roof, -0.25), [0, 0.6, 0]);
  }
  // The barred window in its stone box.
  m.box([1.0, 0.45, 0.55], C.stoneDark, [-2.25, 0, -0.2], 0.03);
  const win = m.part([-2.25, 0.12, 0.1]);
  win.box([0.7, 0.26, 0.04], "#9fd3ef", [0, 0, 0]);
  nightGlow(win.box([0.66, 0.22, 0.02], "#9fd3ef", [0, 0.02, 0.02], 0.005), "#ffd98a");
  for (const x of [-0.2, 0, 0.2]) win.box([0.02, 0.28, 0.04], C.ink, [x, 0, 0.03]);
  lantern(m, 1.45, 0.3);
  m.add(placed(bush(3), -3.0, 0.1));
  m.add(placed(bush(4), 3.0, 0.1));
  nameSign(m, name, [-1.7, 0.35], s.trim);
  if (brand?.logo != null) {
    // No roof to carry it: a billboard on two posts behind the hatch, facing the street.
    for (const x of [-0.9, 0.9]) m.box([0.09, 0.85, 0.09], C.woodDark, [x, 0, -2.75], 0.02);
    const board = logoBoard(brand, 2.4, 1.1, s.trim);
    board.position.set(0, 0.75, -2.65);
    m.add(board);
  }
  const mb = mailbox(brand?.roof ?? s.roof);
  mb.position.set(-1.0, 0, 0.5);
  m.add(mb);
  return m;
}

/** The Tavern: a green-roofed inn, seven tiles wide, with its sign, lanterns and barrels. The door goes to `inn`. */
export function tavernBuilding(): Model {
  const m = new Model();
  m.name = "building:inn";
  const [w, d, h] = [6.8, 3.2, 1.9];
  const wall = "#e9d7b5";
  const roofC = "#408868";
  m.box([w + 0.2, 0.22, d + 0.2], C.stone, [0, 0, -d / 2], 0.02);
  m.box([w, h - 0.22, d], clad(wall, "plaster"), [0, 0.22, -d / 2], 0.02);
  // Timber framing.
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 8) {
    m.box([0.12, h - 0.22, 0.05], C.woodDark, [x, 0.22, 0], 0.01);
  }
  m.box([w + 0.05, 0.12, 0.06], C.woodDark, [0, h - 0.14, 0], 0.01);
  m.box([w + 0.05, 0.1, 0.06], C.woodDark, [0, 0.22, 0], 0.01);
  const roofGroup = m.part([0, 0, -d / 2]);
  gableRoof(roofGroup, w, d, h, roofC, tint(wall, -0.04), "plaster");

  // Windows: two a side of the door.
  const face = m.part([0, 0, 0.02]);
  for (const x of [-2.7, -1.5, 1.5, 2.7]) windowOn(face, x, 0.7, C.woodDark, true);
  const side = m.part([w / 2, 0, -d / 2], Math.PI / 2);
  windowOn(side, 0, 0.7, C.woodDark);
  const west = m.part([-w / 2, 0, -d / 2], -Math.PI / 2);
  windowOn(west, 0, 0.7, C.woodDark);
  // The double door, with a lit lantern each side and a timber lintel behind the sign.
  const door = m.part([0, 0.22, 0.02]);
  door.box([1.3, 1.25, 0.08], C.woodDark, [0, 0, 0], 0.03);
  for (const x of [-0.31, 0.31]) {
    door.box([0.56, 1.1, 0.06], C.wood, [x, 0, 0.03], 0.02);
    door.box([0.36, 0.4, 0.02], C.woodLight, [x, 0.55, 0.07], 0.01);
    door.ball(0.03, "#e9b73d", [x > 0 ? -0.07 : 0.07, 0.55, 0.1]);
  }
  door.box([1.54, 0.12, 0.16], C.woodDark, [0, 1.18, 0.035], 0.015);
  door.box([1.7, 0.12, 0.5], C.stoneLight, [0, 0, 0.18], 0.02);
  for (const x of [-1.05, 1.05]) {
    m.box([0.05, 0.18, 0.05], C.metal, [x, 1.02, 0.1]);
    nightGlow(m.box([0.16, 0.22, 0.16], "#f5d98a", [x, 0.82, 0.14], 0.04), "#ffe28a");
  }
  // The sign above the door, and the hanging sign.
  const sign = canvasTexture(
    384,
    80,
    (g) => {
      g.fillStyle = "#3a2a1c";
      g.beginPath();
      g.roundRect(0, 0, 384, 80, 16);
      g.fill();
      g.strokeStyle = "#d4a93a";
      g.lineWidth = 5;
      g.strokeRect(6, 6, 372, 68);
      g.fillStyle = "#ffe28a";
      g.font = "900 46px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("THE TAVERN", 192, 44);
    },
    true,
  );
  m.box([2.12, 0.46, 0.12], "#3a2a1c", [0, h - 0.58, 0.16], 0.025);
  m.plane(2.06, 0.42, glow("#fff", sign), [0, h - 0.35, 0.23]);
  const hang = m.part([2.05, h - 0.35, 0.3]);
  hang.box([0.04, 0.04, 0.5], C.woodDark, [0, 0.1, -0.2]);
  const swing = hang.part([0, 0, 0]);
  swing.box([0.5, 0.42, 0.05], C.flowerYellow, [0, -0.45, 0], 0.02);
  swing.box([0.14, 0.18, 0.06], "#b57c4b", [-0.04, -0.4, 0.04], 0.02);
  swing.box([0.1, 0.05, 0.07], C.white, [-0.04, -0.2, 0.04]);
  ticks.push((time) => (swing.rotation.z = Math.sin(time * 1.6) * 0.08));
  // The chimney, with smoke.
  const chimney = m.part([-2.3, h, -d / 2 + 0.6]);
  chimney.box([0.45, 1.72, 0.45], clad("#a36a50", "brick"), [0, 0, 0], 0.03);
  chimney.box([0.55, 0.12, 0.55], clad("#7a4a38", "brick"), [0, 1.62, 0], 0.02);
  chimney.box([0.34, 0.02, 0.34], "#3a2a1c", [0, 1.74, 0], 0);
  smokes(chimney, 1.8);
  // Medium's smoke is three balls; the full tiers' is in `life3d.ts`.
  const puffs = (geometryDetail() ? [] : [0, 1, 2]).map(() =>
    chimney.ball(0.14, "#f1efe9", [0, 1.85, 0], [1, 0.8, 1], 8),
  );
  ticks.push((time) => {
    puffs.forEach((p, i) => {
      const f = (time * 0.3 + i / 3) % 1;
      p.position.set(f * 0.55, 1.85 + f * 1.1, 0);
      p.scale.setScalar(0.6 + Math.sin(f * Math.PI) * 0.65 - f * 0.6);
    });
  });
  // Barrels and a bench by the door.
  for (const [x, z] of [
    [-2.2, 0.45],
    [-1.9, 0.62],
  ] as const) {
    m.cyl(0.2, 0.42, C.wood, [x, 0, z], 0.22, 12);
    m.cyl(0.215, 0.03, C.ink, [x, 0.12, z], 0.215, 12);
    m.cyl(0.215, 0.03, C.ink, [x, 0.3, z], 0.215, 12);
  }
  m.box([0.9, 0.06, 0.3], C.woodLight, [2.2, 0.32, 0.5], 0.02);
  for (const x of [1.8, 2.6]) m.box([0.06, 0.32, 0.26], C.woodDark, [x, 0, 0.5], 0.01);
  light(m, [0, 1.0, 0.8], "#ffcf7a", 3, 6);
  return m;
}
