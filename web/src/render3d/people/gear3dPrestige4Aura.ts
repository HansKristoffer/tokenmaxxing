/**
 * Prestige track 4's legendary aura in 3D (`core/src/prestige.ts`, slot "aura"): Orbiting wireframe. Like the cases'
 * (`gear3dAura.ts`) the builder gets a frame at the middle of the body, scaled to the avatar's height (one unit is one
 * metre of a 0.95 m person), and registers a tick that moves its parts. Loaded by `gear3dPrestige4.ts`.
 */
import * as THREE from "three";
import { CUBE, OCTA, type Solid, TETRA } from "../../art/prestige-4.ts";
import { addGear } from "./gearModels.ts";
import { cached, cube, flatMaterials, mergeParts } from "./voxgear.ts";

const basic = flatMaterials();

const GOLD_LIGHT = "#f0c94a";
const IVORY = "#f5e6b8";
const GLOW = "#ffe38a";

const SOLIDS = [CUBE, OCTA, TETRA];

/** A solid drawn as thin gold bars along its edges, `r` metres to the unit and `t` thick. */
function bars(s: Solid, r: number, t: number): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0);
  return mergeParts(
    s.e.map(([a, b]) => {
      const p = new THREE.Vector3(...s.v[a]!).multiplyScalar(r);
      const q = new THREE.Vector3(...s.v[b]!).multiplyScalar(r);
      const len = p.distanceTo(q);
      const g = new THREE.BoxGeometry(t, len + t, t);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, q.clone().sub(p).normalize()));
      return g.translate(...p.add(q).multiplyScalar(0.5).toArray());
    }),
  );
}

/** A small cube at each corner of a solid. */
const corners = (s: Solid, r: number, t: number): THREE.BufferGeometry =>
  mergeParts(s.v.map(([x, y, z]) => new THREE.BoxGeometry(t, t, t).translate(x * r, y * r, z * r)));

/** The drafted circle: a ring of dashes with a longer tick every quarter, flat. */
function circle(r: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 18 === 0;
    const g = new THREE.BoxGeometry(long ? 0.034 : 0.012, 0.004, long ? 0.034 : 0.012);
    g.rotateY(a);
    parts.push(g.translate(Math.sin(a) * r, 0, Math.cos(a) * r));
  }
  return mergeParts(parts);
}

// Orbiting wireframe: a cube, an octahedron and a tetrahedron of gold bars circle the wearer at different heights, each
// turning as it goes, with a bright pen tip running along the edges of each as if it were being drawn. A drafted circle
// of dashes and ticks turns round the middle of the body.
addGear({
  "aura.703": (m, tick) => {
    const orbitRadius = 0.5;
    const radii = [0.07, 0.085, 0.08];
    const orbits = SOLIDS.map((s, i) => {
      const r = radii[i]!;
      const g = new THREE.Group();
      const frame = new THREE.Mesh(
        cached(`p4.frame${i}`, () => bars(s, r, 0.008)),
        basic(GOLD_LIGHT),
      );
      const joints = new THREE.Mesh(
        cached(`p4.joint${i}`, () => corners(s, r, 0.018)),
        basic(GLOW),
      );
      for (const o of [frame, joints]) {
        o.userData.noBlock = true;
        g.add(o);
      }
      // A white cube the size of a pen tip, moved along the solid's edges in the tick.
      const pen = cube(g, [0.022, 0.022, 0.022], basic("#ffffff"));
      m.add(g);
      return { g, s, r, pen, i };
    });
    const dash = new THREE.Mesh(
      cached("p4.circle", () => circle(orbitRadius)),
      basic(GLOW, 0.55),
    );
    dash.userData.noBlock = true;
    dash.position.y = 0.02;
    m.add(dash);
    // The pen ticks along a few ivory marks too.
    const marks = Array.from({ length: 4 }, () => cube(m, [0.014, 0.014, 0.014], basic(IVORY)));

    tick((t, _walking, walked) => {
      for (const o of orbits) {
        const a = (t + walked * 0.5) * 0.5 + (o.i * Math.PI * 2) / 3;
        o.g.position.set(
          Math.sin(a) * orbitRadius,
          Math.sin(t * 0.8 + o.i * 2.1) * 0.22 + (o.i - 1) * 0.04,
          Math.cos(a) * orbitRadius,
        );
        o.g.rotation.set(0.5 + o.i * 0.4, t * (0.9 + o.i * 0.15), t * 0.3);
        // The pen goes edge to edge, a new one every second or so.
        const k = t * 0.9 + o.i * 0.37;
        const e = Math.floor(k) % o.s.e.length;
        const f = k - Math.floor(k);
        const [va, vb] = o.s.e[e]!;
        const p = o.s.v[va]!;
        const q = o.s.v[vb]!;
        o.pen.position.set(
          (p[0] + (q[0] - p[0]) * f) * o.r,
          (p[1] + (q[1] - p[1]) * f) * o.r,
          (p[2] + (q[2] - p[2]) * f) * o.r,
        );
      }
      dash.rotation.y = -t * 0.25;
      marks.forEach((o, i) => {
        const a = -t * 0.25 + (i * Math.PI) / 2;
        o.position.set(
          Math.sin(a) * orbitRadius,
          0.035 + Math.sin(t * 2 + i) * 0.01,
          Math.cos(a) * orbitRadius,
        );
      });
    });
  },
});
