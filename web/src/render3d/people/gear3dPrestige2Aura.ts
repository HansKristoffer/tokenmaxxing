/**
 * Prestige track 2's legendary aura in 3D (`core/src/prestige.ts`, slot "aura"): Orbiting token sigil. Like the cases'
 * (`gear3dAura.ts`) the builder gets a frame at the middle of the body, scaled to the avatar's height (one unit is one
 * metre of a 0.95 m person), and registers a tick that moves its parts. Loaded by `gear3dPrestige2.ts`; the 2D art is
 * in `art/prestige-2.ts`.
 */
import * as THREE from "three";
import { seeded } from "../kit/kit.ts";
import { addGear } from "./gearModels.ts";
import { cube, flatMaterials, smooth } from "./voxgear.ts";

const basic = flatMaterials();

const CYAN = "#22d3ee";
const GLOW = "#8cf0ff";
const PALE = "#d8fbff";
const DEEP = "#0e8aa6";

/** The point at angle `a` on a flat circle of radius `r`. */
const around = (a: number, r: number): [number, number, number] => [Math.cos(a) * r, 0, Math.sin(a) * r];

// Orbiting token sigil: a ring of cyan dashes with four rune ticks inside it turns slowly round the wearer on a tilted
// plane, a thin orbit crosses it at another angle with three coin-like tokens riding it (each turning over as it goes,
// with a short fading trail), and a few stars twinkle further out.
addGear({
  "aura.701": (m, tick) => {
    const rnd = seeded(702);

    // The sigil: the group is tipped, and its dashes turn inside it about its own axis.
    const sigil = new THREE.Group();
    sigil.rotation.set(0.32, 0, -0.12);
    m.add(sigil);
    const spin = new THREE.Group();
    sigil.add(spin);
    const ringRadius = 0.46;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = cube(spin, [0.012, 0.012, 0.11], basic(i % 2 ? CYAN : GLOW), around(a, ringRadius));
      d.rotation.y = -a;
      // A faint cap at each end of a dash.
      for (const s of [-1, 1]) cube(d, [1.4, 1.4, 0.12], basic(PALE), [0, 0, s * 0.5]);
    }
    // Ticks inside the ring, a counter-turning inner wheel.
    const wheel = new THREE.Group();
    sigil.add(wheel);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      cube(wheel, [0.01, 0.01, 0.05], basic(CYAN, 0.8), around(a, 0.36)).rotation.y = -a;
      cube(wheel, [0.014, 0.014, 0.014], basic(GLOW, 0.8), around(a + 0.5, 0.36));
    }

    // The orbit and its tokens, on a plane tipped the other way.
    const orbit = new THREE.Group();
    orbit.rotation.set(-0.5, 0, 0.35);
    m.add(orbit);
    const orbitRadius = 0.4;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      cube(orbit, [0.006, 0.006, 0.05], basic(CYAN, 0.35), around(a, orbitRadius)).rotation.y = -a;
    }
    const tokens = [0, 1, 2].map((i) => {
      const g = new THREE.Group();
      orbit.add(g);
      // A coin standing on edge facing outward: a deep rim, a pale face, a bright glint.
      const face = new THREE.Group();
      g.add(face);
      cube(face, [0.075, 0.075, 0.02], basic(CYAN));
      cube(face, [0.05, 0.05, 0.026], basic(PALE));
      cube(face, [0.034, 0.012, 0.03], basic(DEEP));
      const trail = [1, 2, 3].map((j) => {
        const size = 0.03 - j * 0.006;
        return cube(orbit, [size, size, size], basic(GLOW, 0.5 - j * 0.12));
      });
      return { g, face, trail, p: i / 3 };
    });

    // Stars further out.
    const stars = Array.from({ length: 12 }, () => {
      const o = cube(m, [1, 1, 1], basic(rnd() < 0.5 ? PALE : GLOW));
      const a = rnd() * Math.PI * 2;
      const r = 0.5 + rnd() * 0.18;
      o.position.set(Math.cos(a) * r, (rnd() - 0.5) * 1.0, Math.sin(a) * r);
      return { o, w: rnd() * 6, s: 0.7 + rnd() * 0.8 };
    });

    tick((t, _walking, walked) => {
      const run = t + walked * 0.5;
      spin.rotation.y = -run * 0.35;
      wheel.rotation.y = run * 0.6;
      sigil.position.y = Math.sin(t * 0.9) * 0.012;
      // The orbit holds still in its plane; only the tokens go round it (one lap in about ten seconds).
      for (const k of tokens) {
        const a = run * 0.62 + k.p * Math.PI * 2;
        k.g.position.set(...around(a, orbitRadius));
        // Far-side tokens (z < 0 in the orbit's frame) are smaller; the near ones swell a little.
        const near = (Math.sin(a) + 1) / 2;
        const size = 0.78 + near * 0.4;
        k.g.scale.setScalar(size);
        k.face.rotation.y = -a + Math.PI / 2 + Math.sin(t * 1.6 + k.p * 9) * 0.5;
        k.trail.forEach((tr, j) => {
          tr.position.set(...around(a - (j + 1) * 0.16, orbitRadius));
        });
      }
      for (const s of stars) {
        const tw = smooth(0.55, 1, Math.sin(t * s.s * 1.8 + s.w) * 0.5 + 0.5);
        s.o.scale.setScalar(0.003 + tw * 0.022);
        s.o.rotation.set(t, t * 0.8, 0);
      }
    });
  },
});
