/**
 * What a street race puts on the road, in 3D: a gantry with the course's name over a chequered line where it starts and
 * ends, for everybody in town, and for whoever drives in it the next gate as a curtain of light between two posts, the
 * one after it paler.
 */
import * as THREE from "three";
import { type RaceMark, raceMarks } from "../../drive/race.ts";
import { disposeObject } from "../engine/dispose.ts";
import { canvasTexture, centred, glow, Model, painted, toon } from "../kit/kit.ts";

const INK = "#16121f";
const PAPER = "#fbf7ef";
const GOLD = "#ffc83d";
/** Half the roadway, tiles. */
const ROADWAY = 2;
/** Under the banner, with room for a van. */
const HIGH = 2.5;
const BANNER = 0.62;
const CURTAIN = 1.7;

const chequer = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
): void => {
  for (let j = 0; j * s < h; j++)
    for (let i = 0; i * s < w; i++) {
      g.fillStyle = (i + j) % 2 ? INK : PAPER;
      g.fillRect(x + i * s, y + j * s, s, s);
    }
};

/** The line on the asphalt: two rows of squares. */
const paint = (): THREE.Texture => canvasTexture(2, 16, (g) => chequer(g, 0, 0, 2, 16, 1));

const banner = (name: string): THREE.Texture =>
  canvasTexture(
    1024,
    112,
    (g) => {
      chequer(g, 0, 0, 1024, 112, 28);
      g.fillStyle = PAPER;
      g.fillRect(168, 0, 688, 112);
      centred(g, name.toUpperCase(), 512, 60, "900 70px system-ui, sans-serif", INK, 640);
    },
    true,
  );

/** Along +x is the way one drives through it. */
function gantry(name: string, half: number): Model {
  const m = new Model();
  const long = half * 2 + 0.24;
  for (const s of [-1, 1]) {
    m.box([0.44, 0.16, 0.44], INK, [0, 0, s * half]);
    m.box([0.16, HIGH + BANNER, 0.16], toon("#b3211c"), [0, 0, s * half]);
    m.ball(0.13, glow(GOLD), [0, HIGH + BANNER + 0.12, s * half], [1, 1, 1], 10);
  }
  m.box([0.1, BANNER, long], INK, [0, HIGH, 0], 0);
  const face = painted(banner(name));
  for (const s of [-1, 1])
    m.plane(long - 0.06, BANNER - 0.06, face, [s * 0.056, HIGH + BANNER / 2, 0]).rotation.y =
      (s * Math.PI) / 2;
  const line = m.plane(0.9, Math.min(ROADWAY, half - 0.3) * 2, painted(paint()), [0, 0.03, 0]);
  line.rotation.x = -Math.PI / 2;
  return m;
}

/** Light standing on the road, gone at the top. */
const curtain = (): THREE.Texture =>
  canvasTexture(
    4,
    64,
    (g) => {
      const fade = g.createLinearGradient(0, 0, 0, 64);
      fade.addColorStop(0, "rgba(255, 255, 255, 0)");
      fade.addColorStop(1, "rgba(255, 255, 255, 1)");
      g.fillStyle = fade;
      g.fillRect(0, 0, 4, 64);
    },
    true,
  );

function gate(
  isNext: boolean,
  hasPosts: boolean,
  half: number,
): { root: Model; light: THREE.MeshBasicMaterial } {
  const m = new Model();
  const color = isNext ? GOLD : PAPER;
  const light = new THREE.MeshBasicMaterial({
    color,
    map: curtain(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const high = isNext ? CURTAIN : CURTAIN * 0.6;
  const veil = m.plane(half * 2, high, light, [0, high / 2, 0]);
  veil.rotation.y = Math.PI / 2;
  veil.receiveShadow = false;
  for (const s of hasPosts ? [-1, 1] : []) {
    m.box([0.12, high + 0.5, 0.12], INK, [0, 0, s * half], 0.02);
    m.ball(0.16, glow(color), [0, high + 0.6, s * half], [1, 1, 1], 10);
  }
  return { root: m, light };
}

interface Standing {
  root: Model;
  light?: THREE.MeshBasicMaterial;
  is: RaceMark["is"];
}

export class Races3D {
  readonly group = new THREE.Group();
  private readonly up = new Map<string, Standing>();

  constructor() {
    this.group.name = "races";
    Object.assign(this.group.userData, { nobatch: true, live: true });
  }

  private put(mark: RaceMark): Standing {
    const isLine = mark.is === "start" || mark.is === "finish";
    const made: Standing = {
      is: mark.is,
      ...(isLine
        ? { root: gantry(mark.name, mark.half) }
        : gate(mark.is === "next", !mark.isUnderGantry, mark.half)),
    };
    made.root.traverse((o) => Object.assign(o.userData, { live: true, nopick: true, noBlock: true }));
    this.group.add(made.root);
    this.up.set(mark.key, made);
    return made;
  }

  private take(key: string): void {
    const was = this.up.get(key);
    if (!was) return;
    was.root.removeFromParent();
    disposeObject(was.root);
    this.up.delete(key);
  }

  /** Once a frame in town; `offset` is from the town's tiles to the scene. */
  update(now: number, [ox, oz]: readonly [number, number], calm: boolean): void {
    const marks = raceMarks();
    for (const key of [...this.up.keys()]) if (!marks.some((m) => m.key === key)) this.take(key);
    for (const mark of marks) {
      const { root, light, is } = this.up.get(mark.key) ?? this.put(mark);
      root.position.set(mark.gate.x + ox, 0, mark.gate.y + oz);
      root.rotation.y = -mark.gate.a;
      if (light) light.opacity = is === "then" ? 0.28 : calm ? 0.75 : 0.72 + 0.18 * Math.sin(now / 170);
    }
  }

  clear(): void {
    for (const key of [...this.up.keys()]) this.take(key);
  }
}
