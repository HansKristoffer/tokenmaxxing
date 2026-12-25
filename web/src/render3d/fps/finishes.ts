/**
 * The paint on a gun (`core/src/skins.ts`), put on part by part: a finish is one sheet, and every box of the gun it is made
 * for has its own pieces of it for its sides, its top and its two ends (`plan`), so nothing runs on from one part to the
 * next that wasn't meant to. What goes on each piece is `livery.ts`'s to say. The gun in your hands, the one across the
 * square and its picture in the bag (`gunpics.ts`) are all this sheet. Some finishes bolt a little more onto the gun
 * (`fittings`), and the legendary ones move (`finishClock`).
 */
import { type FinishId, SKINS } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import { type Model, painted, toon } from "../kit/kit.ts";
import { addPatch } from "../kit/patches.ts";
import { type GunModel, gunModel } from "./guns3d.ts";
import { KNIVES } from "./knives3d.ts";
import { coats, decorate, type Part, type View } from "./livery.ts";
import { STEEL, STEEL_LIGHT } from "./metals.ts";

/** Tiles to a texel, and how many a sheet is. */
const TEXEL = 0.002;
export const SHEET = { w: 512, h: 512 };
/** The clock of what moves, in seconds. The renderer winds it. */
export const finishClock = { value: 0 };

type Rect = { x: number; y: number; w: number; h: number };
/** A box of the gun, and where on the sheet each way of looking at it is. */
type Cut = { part: Part; faces: Record<View, Rect> };

/** What a finish adds to the gun, on both sides of it. Each piece rides on the part it is fastened to. */
function fittings(gun: GunModel, id: FinishId) {
  // Fittings use millimetres in the coordinate system of the part they ride on.
  const add = (on: Model, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) => {
    const mesh = on.box(
      [w / 1000, h / 1000, d / 1000],
      toon(STEEL),
      [x / 1000, (y - h / 2) / 1000, z / 1000],
      0.0004,
    );
    mesh.userData.fitting = lit ? "light" : "frame";
  };
  for (const s of [-1, 1]) {
    if (id === "aurora" || id === "build") {
      for (let i = 0; i < 5; i++)
        add(gun.root, s * 19, 67, 138 + i * 25, 4, 8, 14, i === 4 || id === "aurora");
      if (gun.mag) add(gun.mag as Model, s * 11.5, -30, 0, 2, 43, 9, true);
    }
    if (id === "cop" || id === "cache") {
      add(gun.root, s * 18, 72, 76, 5, 8, 88);
      add(gun.root, s * 21, 72, 76, 2, 4, 78, true);
    }
    if (id === "trace") for (let i = 0; i < 3; i++) add(gun.root, s * 9, 64, 395 + i * 21, 4, 14, 9, i === 2);
    if (id === "freeze") add(gun.root, s * 16, 31, -106, 3, 7, 93, true);
    if (id === "batch" && gun.mag) add(gun.mag as Model, s * 22, 0, -12, 2, 23, 4, true);
    if (id === "window") for (let i = 0; i < 4; i++) add(gun.root, s * 18, 44, 55 + i * 23, 4, 19, 14, true);
    if (id === "pipe") for (let i = 0; i < 5; i++) add(gun.root, s * 10, 66, 261 + i * 17, 4, 16, 6, true);
    if (id === "load" && gun.mag)
      for (let i = 0; i < 3; i++) add(gun.mag as Model, s * 22, 0, -12 + i * 12, 3, 18, 6, true);
    if (id === "prompt" && gun.bolt) add(gun.bolt as Model, s * 13.5, 0, 40, 2, 6, 36, true);
  }
}

function boxes(gun: GunModel, id: FinishId) {
  fittings(gun, id);
  gun.root.updateMatrixWorld(true);
  const list: THREE.Mesh[] = [];
  gun.root.traverse((o) => {
    if (o instanceof THREE.Mesh) list.push(o);
  });
  return list;
}

/** Cuts the sheet up between the gun's boxes. */
function plan(gun: GunModel, meshes: THREE.Mesh[]): Cut[] {
  const pieces: Rect[] = [];
  const rect = (a: number, b: number) => {
    const r = {
      x: 0,
      y: 0,
      w: Math.max(2, Math.round(a / (1000 * TEXEL))),
      h: Math.max(2, Math.round(b / (1000 * TEXEL))),
    };
    pieces.push(r);
    return r;
  };
  const cuts = meshes.map((mesh) => {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(1000).round();
    const { x, y, z } = g
      .boundingBox!.getCenter(new THREE.Vector3())
      .applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(1000)
      .round();
    const { x: w, y: h, z: d } = size;
    const part: Part = {
      x,
      y,
      z,
      w,
      h,
      d,
      metal: `#${(mesh.material as THREE.MeshToonMaterial).color.getHexString()}`,
      fitting: mesh.userData.fitting,
      group: mesh.parent === gun.mag ? "mag" : mesh.parent === gun.bolt ? "bolt" : "body",
    };
    return { part, faces: { side: rect(d, h), top: rect(d, w), back: rect(w, h), front: rect(w, h) } };
  });
  // Pack long strips together. The margin keeps neighbouring colours out of the mipmaps.
  let x = 0,
    y = 0,
    line = 0;
  for (const r of pieces.sort((a, b) => b.h - a.h)) {
    if (x + r.w + 4 > SHEET.w) {
      x = 0;
      y += line;
      line = 0;
    }
    r.x = x + 2;
    r.y = y + 2;
    x += r.w + 4;
    line = Math.max(line, r.h + 4);
    if (y + line > SHEET.h) throw new Error("Finish sheet is full");
  }
  return cuts;
}
function canvas() {
  const c = document.createElement("canvas");
  c.width = SHEET.w;
  c.height = SHEET.h;
  return c;
}
function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.anisotropy = 4;
  t.userData.shared = true;
  return t;
}
function make(id: FinishId, cuts: Cut[]) {
  const base = canvas(),
    light = canvas();
  const g = base.getContext("2d")!,
    e = light.getContext("2d")!;
  const coat = coats[id];
  for (const { faces, part } of cuts)
    for (const view of Object.keys(faces) as View[]) {
      const { x, y, w, h } = faces[view];
      for (const pen of [g, e]) {
        pen.save();
        pen.translate(x, y);
        pen.beginPath();
        pen.rect(0, 0, w, h);
        pen.clip();
      }
      decorate(id, part, view, w, h, g, e);
      g.restore();
      e.restore();
    }
  const material = painted(texture(base));
  material.userData.shared = true;
  if (coat.glow) {
    material.emissiveMap = texture(light);
    material.emissive.set(0xffffff);
    material.emissiveIntensity = 1.1;
  }
  // The merged third-person gun keeps vertex colours. On animated coats these carry the original
  // gun coordinates, so a pulse can travel across the moving parts without jumping between UV islands.
  if (coat.motion) {
    material.vertexColors = true;
    addPatch(material, `finish-${id}`, (shader) => {
      shader.uniforms.uFinishTime = finishClock;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uFinishTime;")
        .replace("#include <color_fragment>", "")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
 totalEmissiveRadiance *= ${coat.motion};`,
        );
    });
  }
  return { cuts, material, base, light: coat.glow ? light : null, picture: null as HTMLCanvasElement | null };
}
const cache = new Map<FinishId, ReturnType<typeof make>>();
function ready(id: FinishId) {
  let entry = cache.get(id);
  if (!entry) {
    const skin = SKINS.find((s) => s.finish === id)!;
    const gun = skin.shape ? KNIVES[skin.shape]() : gunModel(skin.gun);
    entry = make(id, plan(gun, boxes(gun, id)));
    cache.set(id, entry);
  }
  return entry;
}

/** The one material of a finish. */
export function finishMaterial(id: FinishId) {
  return ready(id).material;
}

/** Its sheet as a picture shows it, where nothing glows: the light is simply added. */
export function finishSheet(id: FinishId) {
  const entry = ready(id);
  if (!entry.light) return entry.base;
  if (!entry.picture) {
    const c = canvas(),
      g = c.getContext("2d")!;
    g.drawImage(entry.base, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.68;
    g.drawImage(entry.light, 0, 0);
    entry.picture = c;
  }
  return entry.picture;
}

/** Puts a finish on the gun it is made for. `gun` is one of its own (`gunModel`), and is changed. */
export function putOn(gun: GunModel, id: FinishId) {
  const meshes = boxes(gun, id);
  const entry = cache.get(id) ?? make(id, plan(gun, meshes));
  cache.set(id, entry);
  const p = new THREE.Vector3(),
    n = new THREE.Vector3();
  meshes.forEach((mesh, k) => {
    const { faces, part } = entry.cuts[k]!;
    // Keep the original kit geometry immutable. Its normals can be shared across the edge of two
    // faces, so choose the projection once per triangle, never once per corner.
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.userData = {};
    const pos = g.attributes.position!,
      nor = g.attributes.normal!;
    const uv = new Float32Array(pos.count * 2),
      phase = entry.material.vertexColors ? new Float32Array(pos.count * 3) : null;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    for (let i = 0; i < pos.count; i += 3) {
      n.set(0, 0, 0);
      for (let j = i; j < i + 3; j++) n.add(p.fromBufferAttribute(nor, j));
      const x = Math.abs(n.x),
        y = Math.abs(n.y),
        z = Math.abs(n.z);
      const face = z > x && z > y ? (n.z > 0 ? "front" : "back") : y > x ? "top" : "side";
      const r = faces[face];
      for (let j = i; j < i + 3; j++) {
        p.fromBufferAttribute(pos, j);
        box.getParameter(p, p);
        let u = face === "side" || face === "top" ? p.z : p.x;
        if (id === "cop" && part.metal === STEEL_LIGHT && face === "side" && n.x > 0) u = 1 - u;
        const v = face === "top" ? p.x : p.y;
        uv[j * 2] = (r.x + 0.45 + u * (r.w - 0.9)) / SHEET.w;
        uv[j * 2 + 1] = 1 - (r.y + 0.45 + (1 - v) * (r.h - 0.9)) / SHEET.h;
        if (phase)
          p.fromBufferAttribute(pos, j)
            .applyMatrix4(mesh.matrixWorld)
            .toArray(phase, j * 3);
      }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (phase) g.setAttribute("color", new THREE.BufferAttribute(phase, 3));
    mesh.geometry = g;
    mesh.material = entry.material;
  });
}
