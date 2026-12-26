// bun scripts/qa/flicker.mjs [medium|high|ultra] [--view eye|above] [--part 1/3] [--every 9] [--dpr 2] [--at x,y;x,y] [--out dir]:
// what flickers in town as the camera moves, all over it, from eye level or from above. At each stop the world is held
// still and the camera moved by a sixth of a pixel and a third of a millimetre at a time. A pixel flickers when it goes
// somewhere none of its neighbours were: two surfaces on one plane, a texture finer than the screen, noise in the
// shading. What is there is named by a ray, and the worst of it listed. Pictures of the worst stops go in `out`.
import { writeFileSync } from "node:fs";
import { arg, launch, openGame, outDir, ready, reopen, signUp, toTown } from "./lib.mjs";

const tier = ["medium", "high", "ultra"].includes(process.argv[2]) ? process.argv[2] : "medium";
const eye = arg("view", "eye") === "eye";
const every = Number(arg("every", "9"));
const [part, parts] = arg("part", "1/1").split("/").map(Number);
const at = arg("at", "")
  .split(";")
  .filter(Boolean)
  .map((s) => s.split(",").map(Number));
const out = outDir("flicker");
// `--dpr 2`: as sharp as a laptop's screen, of which thin things ask less.
const dpr = Number(arg("dpr", "1"));
const [W, H] = [1200 * dpr, 750 * dpr];

const browser = await launch();
const page = await openGame(browser, await signUp("fl"), tier, {
  viewport: { width: W / dpr, height: H / dpr },
  dpr,
});
await ready(page);
await toTown(page);
await reopen(page, `?sky=${arg("sky", "2026-10-14T13:30")}&weather=${arg("weather", "clear")}`);
await page.waitForFunction(() => window.__r3d?.stage?.view.outdoors, null, { timeout: 60_000 });
await page.waitForTimeout(3000);

const stops = await page.evaluate(
  ({ every, at, part, parts, eye }) => {
    const m = window.__tm.world.map;
    const all = [];
    if (at.length) all.push(...at);
    else
      // The same places however far the town has grown.
      for (let y = Math.ceil(m.y0 / every) * every; y < m.y0 + m.height - 2; y += every)
        for (let x = Math.ceil(m.x0 / every) * every; x < m.x0 + m.width - 2; x += every) {
          // The nearest tile one can stand on.
          let best = null;
          for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++)
              if (m.contains(x + dx, y + dy) && m.walkable(x + dx, y + dy)) {
                const d = dx * dx + dy * dy;
                if (!best || d < best[2]) best = [x + dx, y + dy, d];
              }
          if (best) all.push(best.slice(0, 2));
        }
    return all
      .flatMap(([x, y]) =>
        eye
          ? [0, 1, 2, 3].map((q) => [x, y, q * 90 + ((((x * 7 + y * 13) % 90) + 90) % 90)])
          : [[x, y, (((x + y) % 4) + 4) % 4]],
      )
      .filter((_, i) => at.length || i % parts === part - 1);
  },
  { every, at, part, parts, eye },
);

await page.evaluate(
  ({ eye, W, H }) => {
    const tm = window.__tm;
    const r = window.__r3d;
    tm.still(true);
    const t0 = performance.now();
    let tick = 0;
    const canvas = r.pipe.renderer.domElement;
    const copy = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
    /** Draws a frame of the very same moment and reads how light each of its pixels is. */
    const draw = (isRead) => {
      r.frame(t0 + tick++ * 0.001);
      if (!isRead) return null;
      copy.drawImage(canvas, 0, 0, W, H);
      const d = copy.getImageData(0, 0, W, H).data;
      const lum = new Uint8ClampedArray(W * H);
      for (let p = 0; p < lum.length; p++)
        lum[p] = 0.3 * d[p * 4] + 0.59 * d[p * 4 + 1] + 0.11 * d[p * 4 + 2];
      return { lum, d };
    };
    const V = r.chase.camera.position.constructor;
    let pose = null;
    if (eye) {
      if (!tm.hud.get().followView) tm.viewHooks.swap();
      r.chase.update = () => {
        const c = r.chase.camera;
        c.position.copy(pose.at);
        c.lookAt(pose.look);
        c.fov = 55;
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
        r.chase.heading = pose.yaw;
        r.chase.focus.set(c.position.x, c.position.z);
      };
    } else {
      r.rig.update = () => {
        const c = r.rig.camera;
        const middle = pose.at;
        c.position.copy(middle).addScaledVector(pose.back, 60);
        c.lookAt(middle);
        c.updateMatrixWorld();
      };
    }
    const shown = (o) => {
      for (let a = o; a; a = a.parent) if (!a.visible) return false;
      return o.isMesh && o.layers.mask !== 0;
    };
    const describe = (o) => {
      const names = [];
      for (let a = o; a && names.length < 4; a = a.parent)
        if (a.name || a === o) names.push(a.name || a.geometry?.type?.replace("Geometry", "") || a.type);
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const map = m?.map ? ` tex ${m.map.image?.width}x${m.map.image?.height} min${m.map.minFilter}` : "";
      return `${names.join("<")} ${m?.type?.replace("Material", "")}${m?.vertexColors ? " vc" : ` #${m?.color?.getHexString() ?? ""}`}${m?.transparent ? " glass" : ""}${map}`;
    };
    const hitsAt = (px, py) => {
      r.caster.layers.enableAll();
      const c = eye ? r.chase.camera : r.rig.camera;
      r.caster.near = 0;
      r.caster.far = 400;
      r.caster.setFromCamera({ x: ((px + 0.5) / W) * 2 - 1, y: 1 - ((py + 0.5) / H) * 2 }, c);
      return r.caster
        .intersectObject(r.stage.scene, true)
        .filter((h) => shown(h.object))
        .slice(0, 3);
    };
    window.__look = ([tx, ty, turn]) => {
      const [x, z] = r.stage.view.toWorld(tx, ty);
      const yaw = (turn * Math.PI) / 180;
      const side = new V(-Math.sin(yaw), 0, Math.cos(yaw));
      const set = (i) => {
        if (eye) {
          const from = new V(x, 1.9, z).addScaledVector(side, i * 0.00035);
          const px = ((55 * Math.PI) / 180 / H) * (i / 6);
          pose = {
            at: from,
            yaw,
            look: from.clone().add(new V(Math.cos(yaw + px), -0.16 + px * 0.6, Math.sin(yaw + px))),
          };
        } else {
          const c = r.rig.camera;
          const px = (c.top - c.bottom) / c.zoom / H;
          const a = Math.PI / 4 + (turn * Math.PI) / 2;
          const back = new V(Math.cos(a) * 0.82, 0.58, Math.sin(a) * 0.82).normalize();
          const right = new V(-Math.sin(a), 0, Math.cos(a));
          pose = { back, at: new V(x, 0, z).addScaledVector(right, (px * i) / 6) };
        }
      };
      set(0);
      for (let i = 0; i < 4; i++) draw(false);
      const frames = [];
      for (let i = 0; i < 6; i++) {
        set(i);
        frames.push(draw(true));
      }
      const a = frames[0].lum;
      const last = frames[5].lum;
      const flick = new Uint8Array(W * H);
      let count = 0;
      for (let y = 2; y < H - 2; y++)
        for (let x = 2; x < W - 2; x++) {
          const p = y * W + x;
          // What the neighbours were, in the first frame or the last.
          let lo = 255;
          let hi = 0;
          for (let dy = -W; dy <= W; dy += W)
            for (let dx = -1; dx <= 1; dx++) {
              const [u, v] = [a[p + dy + dx], last[p + dy + dx]];
              if (u < lo) lo = u;
              if (v < lo) lo = v;
              if (u > hi) hi = u;
              if (v > hi) hi = v;
            }
          let turns = 0;
          let was = 0;
          let out = 0;
          for (let i = 1; i < 6; i++) {
            const l = frames[i].lum[p];
            const d = l - frames[i - 1].lum[p];
            if (Math.abs(d) > 9) {
              const s = Math.sign(d);
              if (was && s !== was) turns++;
              was = s;
            }
            out = Math.max(out, l - hi, lo - l);
          }
          // Out of its neighbours' range, or back and forth, though the camera only went one way.
          if (out > 9 || turns >= 2) {
            flick[p] = 1;
            count++;
          }
        }
      const CELL = 24;
      const cells = new Map();
      for (let p = 0; p < flick.length; p++)
        if (flick[p]) {
          const k = Math.floor(p / W / CELL) * 1000 + Math.floor((p % W) / CELL);
          const c = cells.get(k) ?? { n: 0, sample: [] };
          c.n++;
          if (c.sample.length < 40) c.sample.push(p);
          cells.set(k, c);
        }
      const found = [...cells.values()]
        .filter((c) => c.n >= 12)
        .sort((p, q) => q.n - p.n)
        .slice(0, 10)
        .map((c) => {
          const p = c.sample[Math.floor(c.sample.length / 2)];
          const hits = hitsAt(p % W, Math.floor(p / W));
          const [h, h2] = hits;
          const tile = h ? r.stage.view.toTile(h.point.x, h.point.z) : null;
          return {
            n: c.n,
            px: [p % W, Math.floor(p / W)],
            what: h ? describe(h.object) : "sky",
            far: h ? +h.distance.toFixed(1) : null,
            tile,
            y: h ? +h.point.y.toFixed(3) : null,
            // Something right behind it: two surfaces on one plane.
            gap: h2 ? +(h2.distance - h.distance).toFixed(4) : null,
            behind: h2 ? describe(h2.object) : null,
          };
        });
      return { count, found, last: { d: frames[0].d, flick } };
    };
    window.__shot = async (last) => {
      const g = new OffscreenCanvas(W, H);
      const o = new ImageData(new Uint8ClampedArray(last.d), W, H);
      for (let p = 0; p < last.flick.length; p++) if (last.flick[p]) o.data.set([0, 255, 255], p * 4);
      g.getContext("2d").putImageData(o, 0, 0);
      const b = new Uint8Array(await (await g.convertToBlob({ type: "image/png" })).arrayBuffer());
      let s = "";
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      return btoa(s);
    };
  },
  { eye, W, H },
);

// PREP=js: run in the page first, to try a change without rebuilding.
if (process.env.PREP) await page.evaluate(process.env.PREP);

const seen = [];
for (const stop of stops) {
  const got = await page.evaluate(async (stop) => {
    const { count, found, last } = window.__look(stop);
    return { count, found, png: count > 1500 ? await window.__shot(last) : null };
  }, stop);
  const name = stop.map((n) => Math.round(n)).join("_");
  if (got.png)
    writeFileSync(`${out}/${tier}-${eye ? "eye" : "above"}-${name}.png`, Buffer.from(got.png, "base64"));
  seen.push({ stop, count: got.count, found: got.found });
}
await browser.close();
const total = seen.reduce((n, s) => n + s.count, 0);
console.log(
  `${tier} ${eye ? "eye" : "above"}: ${stops.length} views, ${Math.round(total / stops.length)} flickering pixels a view`,
);
const what = new Map();
for (const s of seen)
  for (const f of s.found) {
    const k = `${f.what}${f.gap !== null && f.gap < 0.05 ? `  || ON ${f.behind}` : ""}`;
    const e = what.get(k) ?? { n: 0, views: new Set(), eg: f, stop: s.stop };
    e.n += f.n;
    e.views.add(s.stop.join());
    if (f.n > e.eg.n) Object.assign(e, { eg: f, stop: s.stop });
    what.set(k, e);
  }
for (const [k, e] of [...what].sort((a, b) => b[1].n - a[1].n).slice(0, 28))
  console.log(
    `${String(e.n).padStart(7)} px in ${String(e.views.size).padStart(3)} views  ${k}\n            e.g. from ${e.stop.map((n) => Math.round(n))} at tile ${e.eg.tile} y ${e.eg.y}, ${e.eg.far} away, gap ${e.eg.gap}`,
  );
writeFileSync(`${out}/${tier}-${eye ? "eye" : "above"}-${part}.json`, JSON.stringify(seen));
process.exit(0);
