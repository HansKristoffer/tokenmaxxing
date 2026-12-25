/**
 * Voxel folk: people built from cubes, like a MagicaVoxel character pack. Each body part is one mesh of its
 * cubes' outer faces, darker where cubes meet (ambient occlusion), and the face is pixel art laid over the
 * front of the head, so it still changes with the mood.
 *
 * In cubes: legs 9 tall (bending at the knee), a body 8 tall, a 7×7×7 head and a cube of hair on top.
 */
import * as THREE from "three";
import { alive } from "../engine/shade.ts";
import { type Model, tint, toon, type V3 } from "../kit/kit.ts";
import type { Avatar } from "./avatar.ts";
import { faceTexture, voxelGlasses } from "./faces.ts";

export type Age = "young" | "adult" | "senior";
export type Top = "tee" | "hoodie" | "blazer" | "cardigan";
export type Hat = "none" | "cap" | "beanie" | "headphones" | "crown";
export interface Look {
  skin: string;
  hair: string;
  /** 0 short, 1 spiky, 2 bob, 3 bun, 4 ponytail. */
  style: number;
  outfit: [string, string];
  pants: string;
  hat: Hat;
  age: Age;
  top: Top;
  /** 0 none, 1 a moustache, 2 a full beard. */
  beard: number;
  glasses: boolean;
  /** The town cop wears the officer's uniform over the rest. */
  officer?: boolean;
  /** Hair is tucked away: a hat from `gear3d.ts` covers it. */
  covered?: boolean;
  /** Extra cosmetics (`gear3d.ts`: `lookFrom2D` fills this in); the base look draws without it. */
  gear?: Gear;
}

/** What `gear3d.ts` adds to an avatar: built once the body exists, then moved every frame. */
export interface Gear {
  dress(a: Avatar): void;
  update?(a: Avatar, dt: number, t: number): void;
  /** False when `update` has nothing to move (the avatar can then be frozen while it rests). */
  readonly animated?: boolean;
}

/** What `voxel` hands back to `Avatar`: the joints it poses, and the face it repaints. */
export interface Rig {
  legs: [Model, Model];
  knees: [Model, Model];
  arms: [Model, Model];
  head: Model;
  /** Hip height: how far a sitter drops. */
  hip: number;
  /** Standing height, to the top of the head. */
  height: number;
  faces: THREE.MeshToonMaterial[];
}

const WHITE = "#fbf7ef";
const INK = "#2b2433";

/** How much a person has aged: how much grey, and how far they hunch. */
const AGING: Record<Age, { grey: number; hunch: number }> = {
  young: { grey: 0, hunch: 0 },
  adult: { grey: 0, hunch: 0 },
  senior: { grey: 0.7, hunch: 0.14 },
};
const GREY = new THREE.Color("#dcd8d4");
/** A colour gone `f` of the way to grey, as hair does. */
function greyed(hex: string, f: number): string {
  return `#${new THREE.Color(hex).lerp(GREY, f).getHexString()}`;
}

/** One cube, in metres. */
const V = 0.045;
const HIP = 9;
const BODY = 8;
const HEAD = 7;

const VOX = alive(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(WHITE).gradientMap }));

type Axis = 0 | 1 | 2;
/** The six sides of a cube: the axis it faces along, and its corners, wound to face outwards. */
const SIDES = ([0, 1, 2] as const).flatMap((axis) =>
  [1, -1].map((sign) => {
    const normal: V3 = [0, 0, 0];
    normal[axis] = sign;
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const [u, w] = [(axis + 1) % 3, (axis + 2) % 3] as Axis[];
    return { axis, sign, normal, u: u!, w: w!, corners: sign > 0 ? corners : corners.reverse() };
  }),
);

/** Packs integer voxel coordinates in [-128, 127] into one integer key (zero string allocations). */
const voxKey = (x: number, y: number, z: number): number => ((x + 128) << 16) | ((y + 128) << 8) | (z + 128);

const TONE_SPREAD = 0.09;
const cubeTone = (x: number, y: number, z: number): number => {
  const h = Math.imul(x * 73856093 + y * 19349663 + z * 83492791, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** A grid of coloured cubes; the cube at (x, y, z) fills [x, x+1] on each axis. */
class Voxels {
  private readonly cells = new Map<number, THREE.Color>();

  has(x: number, y: number, z: number): boolean {
    return this.cells.has(voxKey(x, y, z));
  }

  /** Fills the `w`×`h`×`d` box from (x, y, z). */
  fill(x: number, y: number, z: number, w: number, h: number, d: number, color: string): this {
    const c = new THREE.Color(color);
    const xEnd = x + w;
    const yEnd = y + h;
    const zEnd = z + d;
    for (let i = x; i < xEnd; i++) {
      const ki = (i + 128) << 16;
      for (let j = y; j < yEnd; j++) {
        const kij = ki | ((j + 128) << 8);
        for (let k = z; k < zEnd; k++) this.cells.set(kij | (k + 128), c);
      }
    }
    return this;
  }

  /** Recolours the cubes already in the box. */
  paint(x: number, y: number, z: number, w: number, h: number, d: number, color: string): this {
    const c = new THREE.Color(color);
    const xEnd = x + w;
    const yEnd = y + h;
    const zEnd = z + d;
    for (let i = x; i < xEnd; i++) {
      const ki = (i + 128) << 16;
      for (let j = y; j < yEnd; j++) {
        const kij = ki | ((j + 128) << 8);
        for (let k = z; k < zEnd; k++) {
          const key = kij | (k + 128);
          if (this.cells.has(key)) this.cells.set(key, c);
        }
      }
    }
    return this;
  }

  /** The faces no other cube covers, as one mesh, with `origin` (in cubes) at its local origin. */
  mesh(origin: V3): THREE.Mesh {
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const ox = origin[0];
    const oy = origin[1];
    const oz = origin[2];
    const cells = this.cells;
    for (const [key, c] of cells) {
      const cx = (key >>> 16) - 128;
      const cy = ((key >>> 8) & 255) - 128;
      const cz = (key & 255) - 128;
      // No two cubes are quite the same: a little lighter or darker, by where they sit.
      const tone = 1 + (cubeTone(cx, cy, cz) - 0.5) * TONE_SPREAD;
      const cr = c.r * tone;
      const cg = c.g * tone;
      const cb = c.b * tone;
      for (let s = 0; s < SIDES.length; s++) {
        const side = SIDES[s]!;
        const nx = side.normal[0];
        const ny = side.normal[1];
        const nz = side.normal[2];
        const outX = cx + nx;
        const outY = cy + ny;
        const outZ = cz + nz;
        if (cells.has(voxKey(outX, outY, outZ))) continue;
        const base = position.length / 3;
        const axis = side.axis;
        const step = side.sign > 0 ? 1 : 0;
        const uAxis = side.u;
        const wAxis = side.w;
        const corners = side.corners;
        for (let ci = 0; ci < 4; ci++) {
          const du = corners[ci]![0]!;
          const dw = corners[ci]![1]!;
          let px = cx;
          let py = cy;
          let pz = cz;
          if (step) {
            if (axis === 0) px++;
            else if (axis === 1) py++;
            else pz++;
          }
          if (du) {
            if (uAxis === 0) px++;
            else if (uAxis === 1) py++;
            else pz++;
          }
          if (dw) {
            if (wAxis === 0) px++;
            else if (wAxis === 1) py++;
            else pz++;
          }
          position.push((px - ox) * V, (py - oy) * V, (pz - oz) * V);
          normal.push(nx, ny, nz);
          // A corner is darker for each cube beside it in the layer the face looks into.
          const su = du ? 1 : -1;
          const sw = dw ? 1 : -1;
          const ux = outX + (uAxis === 0 ? su : 0);
          const uy = outY + (uAxis === 1 ? su : 0);
          const uz = outZ + (uAxis === 2 ? su : 0);
          const wx = outX + (wAxis === 0 ? sw : 0);
          const wy = outY + (wAxis === 1 ? sw : 0);
          const wz = outZ + (wAxis === 2 ? sw : 0);
          const blockU = cells.has(voxKey(ux, uy, uz));
          const blockW = cells.has(voxKey(wx, wy, wz));
          let open: number;
          if (blockU && blockW) {
            open = 0;
          } else {
            const dx = ux + (wAxis === 0 ? sw : 0);
            const dy = uy + (wAxis === 1 ? sw : 0);
            const dz = uz + (wAxis === 2 ? sw : 0);
            open = 3 - (blockU ? 1 : 0) - (blockW ? 1 : 0) - (cells.has(voxKey(dx, dy, dz)) ? 1 : 0);
          }
          const f = 0.7 + (0.3 * open) / 3;
          color.push(cr * f, cg * f, cb * f);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, VOX);
    m.castShadow = m.receiveShadow = true;
    // Already cubes: the Voxel render style leaves them be.
    m.userData.noBlock = true;
    return m;
  }
}

/** The 7×7 front of a head, for a pixel face. */
const FACE = new THREE.PlaneGeometry(HEAD * V, HEAD * V).translate(0, (HEAD * V) / 2, 0);
FACE.userData.shared = true;

function face(head: Model, faces: Rig["faces"]): void {
  const material = new THREE.MeshToonMaterial({
    map: faceTexture("neutral"),
    transparent: true,
    depthWrite: false,
    gradientMap: toon(WHITE).gradientMap,
  });
  faces.push(material);
  const m = new THREE.Mesh(FACE, material);
  m.position.z = 3.5 * V + 0.002;
  head.add(m);
}

/** The officer's uniform, also on the hat and the sleeves. */
const NAVY = "#2c3e6b";

function torso(look: Look, skin: string): Voxels {
  const [main, dark] = look.outfit;
  const t = new Voxels().fill(-3, 0, -2, 7, BODY, 4, main);
  // The front is the layer at z = 1.
  const front = (x: number, y: number, w: number, h: number, c: string) => t.paint(x, y, 1, w, h, 1, c);
  t.paint(-3, 0, -2, 7, 1, 4, look.pants);
  if (look.officer) {
    t.paint(-3, 1, -2, 7, BODY - 1, 4, NAVY);
    t.paint(-3, 0, -2, 7, 1, 4, INK);
    for (const y of [2, 4, 6]) front(0, y, 1, 1, "#e9b73d");
    front(-2, 5, 1, 1, "#e9b73d");
    front(-1, 7, 3, 1, WHITE);
    return t;
  }
  switch (look.top) {
    case "tee":
      front(-1, 7, 3, 1, skin);
      front(0, 6, 1, 1, skin);
      break;
    case "hoodie": {
      const shade = tint(main, -0.15);
      t.fill(-2, 5, -3, 5, 3, 1, shade);
      front(-2, 1, 5, 2, shade);
      front(-1, 5, 1, 2, WHITE);
      front(1, 5, 1, 2, WHITE);
      front(0, 7, 1, 1, skin);
      break;
    }
    case "blazer":
      front(0, 2, 1, 6, WHITE);
      front(0, 3, 1, 4, dark);
      front(-1, 5, 1, 3, tint(main, -0.2));
      front(1, 5, 1, 3, tint(main, -0.2));
      break;
    case "cardigan":
      t.paint(-3, 1, -2, 7, 1, 4, tint(main, -0.15));
      front(-1, 7, 3, 1, WHITE);
      front(0, 6, 1, 1, WHITE);
      for (const y of [2, 4]) front(0, y, 1, 1, dark);
      break;
  }
  return t;
}

/** Long sleeves end in hands; a tee's stop short of the elbow. */
function arm(look: Look, skin: string, cane: boolean): Voxels {
  const [main] = look.outfit;
  const shortSleeves = !look.officer && look.top === "tee";
  const a = new Voxels().fill(-1, -8, -1, 2, 8, 2, skin);
  a.paint(-1, shortSleeves ? -3 : -6, -1, 2, shortSleeves ? 3 : 6, 2, look.officer ? NAVY : main);
  // A walking stick, from the hand to the floor.
  if (cane) a.fill(-1, -17, 1, 1, 10, 1, "#7a4a2a").fill(-1, -7, 1, 1, 1, 1, "#7a4a2a");
  return a;
}

// A head is cubes with x and z from -3 to 3 and y from 0 to 6; its face is the z = 3 layer.
function hair(h: Voxels, look: Look, c: string, recede: boolean, hatted: boolean): void {
  if (recede) {
    h.paint(-3, 2, -3, 7, 4, 1, c);
    h.paint(-3, 3, -3, 1, 3, 4, c).paint(3, 3, -3, 1, 3, 4, c);
    return;
  }
  h.fill(-3, 7, -3, 7, 1, 7, c);
  h.paint(-3, 6, -3, 7, 1, 7, c);
  h.paint(-3, 2, -3, 7, 5, 1, c);
  h.paint(-3, 4, -3, 1, 3, 7, c).paint(3, 4, -3, 1, 3, 7, c);
  if (hatted) return;
  switch (look.style) {
    case 1:
      for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 3; z++) if ((x * 3 + z * 5 + 9) % 4 === 0) h.fill(x, 8, z, 1, 1, 1, c);
      break;
    case 2:
      h.fill(-4, 1, -3, 1, 7, 6, c).fill(4, 1, -3, 1, 7, 6, c).fill(-3, 0, -4, 7, 8, 1, c);
      h.paint(-3, 5, 3, 2, 1, 1, c).paint(2, 5, 3, 2, 1, 1, c);
      break;
    case 3:
      h.fill(-1, 8, -2, 3, 2, 3, c);
      break;
    case 4:
      h.fill(-1, 6, -4, 3, 1, 1, c).fill(0, 1, -4, 1, 5, 1, c);
      break;
  }
}

function hat(h: Voxels, look: Look): void {
  const [main, dark] = look.outfit;
  if (look.officer) {
    h.fill(-3, 7, -3, 7, 2, 7, NAVY).fill(-3, 7, 4, 7, 1, 1, INK).paint(0, 8, 3, 1, 1, 1, "#e9b73d");
    return;
  }
  switch (look.hat) {
    case "cap":
      h.fill(-3, 7, -3, 7, 2, 7, main).fill(-3, 7, 4, 7, 1, 2, dark);
      break;
    case "beanie":
      h.fill(-3, 7, -3, 7, 2, 7, "#e25d5d").fill(-2, 9, -2, 5, 1, 5, "#e25d5d");
      h.paint(-3, 6, -3, 7, 1, 7, "#b8443f").fill(0, 10, 0, 1, 1, 1, WHITE);
      break;
    case "headphones":
      h.fill(-3, 8, 0, 7, 1, 1, INK).fill(-4, 4, 0, 1, 4, 1, INK).fill(4, 4, 0, 1, 4, 1, INK);
      h.fill(-4, 2, -1, 1, 3, 3, INK).fill(4, 2, -1, 1, 3, 3, INK);
      h.fill(-5, 3, 0, 1, 1, 1, "#3ddc84").fill(5, 3, 0, 1, 1, 1, "#3ddc84");
      break;
    case "crown": {
      const gold = "#e9b73d";
      for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 3; z++)
          if (Math.abs(x) === 3 || Math.abs(z) === 3) h.fill(x, 7, z, 1, 1, 1, gold);
      for (const [x, z] of [
        [-3, -3],
        [3, -3],
        [-3, 3],
        [3, 3],
        [0, 3],
        [0, -3],
        [-3, 0],
        [3, 0],
      ] as const)
        h.fill(x, 8, z, 1, 1, 1, gold);
      h.paint(0, 7, 3, 1, 1, 1, "#e25d5d");
      break;
    }
    case "none":
      break;
  }
}

/**
 * A handlebar: a bar one cube proud of the face across the nose's row, its ends dropping a row and then
 * curling up past the cheeks, a cube out at each side. Wider than the mouth, which is the row below.
 */
function moustache(h: Voxels, hair: string): void {
  const tip = tint(hair, -0.18);
  h.fill(-3, 2, 4, 3, 1, 1, hair).fill(1, 2, 4, 3, 1, 1, hair);
  h.fill(-3, 1, 4, 1, 1, 1, hair).fill(3, 1, 4, 1, 1, 1, hair);
  h.fill(-4, 2, 3, 1, 2, 1, tip).fill(4, 2, 3, 1, 2, 1, tip);
}

function humanHead(h: Voxels, look: Look, skin: string, hairColor: string): void {
  // The nose is drawn on the face: a cube of it hid half the mouth from this high a camera. A moustache hangs on one.
  if (look.beard) h.fill(0, 2, 4, 1, 1, 1, tint(skin, -0.1));
  h.fill(-4, 2, 0, 1, 2, 1, skin).fill(4, 2, 0, 1, 2, 1, skin);
  const hatted = look.hat !== "none" || !!look.officer || !!look.covered;
  hair(h, look, hairColor, look.age === "senior" && look.style <= 1, hatted && look.hat !== "headphones");
  if (look.beard >= 1) moustache(h, hairColor);
  if (look.beard >= 2) {
    h.paint(-3, 0, 3, 7, 1, 1, hairColor);
    h.paint(-3, 1, 3, 2, 1, 1, hairColor).paint(2, 1, 3, 2, 1, 1, hairColor);
    h.paint(-3, 0, -2, 1, 4, 6, hairColor).paint(3, 0, -2, 1, 4, 6, hairColor);
    h.fill(-2, -1, 1, 5, 1, 3, hairColor);
  }
  hat(h, look);
}

export function voxel(b: Model, look: Look): Rig {
  const age = AGING[look.age];
  const senior = look.age === "senior";
  const skin = look.skin;
  const faces: Rig["faces"] = [];

  const knees: Model[] = [];
  let shoe = "#3a3a48";
  if (senior) shoe = "#5a3a2a";
  else if (look.officer) shoe = INK;
  const legs = [-1, 1].map((s) => {
    const leg = b.part([s * 2 * V, HIP * V, 0]);
    leg.add(new Voxels().fill(-1, -4, -1, 3, 4, 3, look.pants).mesh([0.5, 0, 0.5]));
    const knee = leg.part([0, -4 * V, 0]);
    const shin = new Voxels().fill(-1, -5, -1, 3, 5, 3, look.pants).fill(-1, -5, -1, 3, 2, 4, shoe);
    if (!senior) shin.paint(-1, -5, -1, 3, 1, 4, WHITE);
    knee.add(shin.mesh([0.5, 0, 0.5]));
    knees.push(knee);
    return leg;
  }) as [Model, Model];

  const chest = b.part([0, HIP * V, 0]);
  chest.rotation.x = age.hunch;
  const body = torso(look, skin);
  chest.add(body.mesh([0.5, 0, 0]));
  const arms = [-1, 1].map((s) => {
    const a = chest.part([s * 4.5 * V, BODY * V, 0]);
    a.add(arm(look, skin, senior && s > 0).mesh([0, 0, 0]));
    return a;
  }) as [Model, Model];

  const neck = chest.part([0, BODY * V, 0]);
  neck.rotation.x = -age.hunch * 1.2;
  const head = neck.part();
  const h = new Voxels().fill(-3, 0, -3, HEAD, HEAD, HEAD, skin);
  humanHead(h, look, skin, greyed(look.hair, age.grey));
  face(head, faces);
  if (look.glasses) {
    const specs = new THREE.Mesh(
      FACE,
      new THREE.MeshToonMaterial({ map: voxelGlasses(), transparent: true, depthWrite: false }),
    );
    specs.position.z = 3.5 * V + 0.004;
    head.add(specs);
  }
  head.add(h.mesh([0.5, 0, 0.5]));
  return {
    legs,
    knees: knees as [Model, Model],
    arms,
    head,
    hip: HIP * V,
    height: (HIP + BODY + HEAD + 1) * V,
    faces,
  };
}
