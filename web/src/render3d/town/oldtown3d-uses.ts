/**
 * What moves in the old town: the bells and the duck on the hour, the flags by the sun, the boats on the water, and
 * everything somebody uses. As in Lille By nothing here is told of a use: each piece reads which way it went and how
 * long ago (`game/oldtown.ts`, which also has the sounds) and is where it must be by then.
 */
import * as THREE from "three";
import {
  BARRIER,
  bellsNow,
  FROM_THE_WELL,
  flagsFly,
  GULLS_FLY,
  organTune,
  usedNow,
} from "../../game/oldtown.ts";
import { Model, toon } from "../kit/kit.ts";
import type { LiveFrame } from "../rooms/rooms.ts";
import { duck, gull } from "./oldtown3d-bits.ts";
import { block, full } from "./oldtown3d-kit.ts";
import { PIGS_WATER } from "./oldtown3d-things.ts";
import { DUCK_IN, DUCK_OUT, type TownHall } from "./townhall3d.ts";

type Move = (f: LiveFrame) => void;
const { smoothstep, lerp } = THREE.MathUtils;
/** Up and down again: 0 at both ends of `over` seconds, 1 in the middle. */
const arc = (secs: number, over: number): number =>
  secs > 0 && secs < over ? Math.sin((secs / over) * Math.PI) : 0;

/**
 * Runs `move` for `over` seconds after each use of thing `name`, and a last time at `over`, where it has to leave
 * everything at rest.
 */
function during(
  name: string,
  over: (way: number) => number,
  move: (secs: number, way: number) => void,
): Move {
  let isStill = true;
  return () => {
    const u = usedNow(name);
    if (!u) return;
    const ends = over(u.way);
    if (u.secs >= ends && isStill) return;
    isStill = u.secs >= ends;
    move(Math.min(u.secs, ends), u.way);
  };
}

const HEART = [
  [0, 0],
  [0.11, 0.12],
  [0.1, 0.19],
  [0.05, 0.21],
  [0, 0.17],
  [-0.05, 0.21],
  [-0.1, 0.19],
  [-0.11, 0.12],
] as const;
const NOTE = [
  [0, 0],
  [0.07, 0],
  [0.09, 0.05],
  [0.09, 0.2],
  [0.17, 0.16],
  [0.17, 0.21],
  [0.07, 0.27],
  [0.07, 0.08],
  [0, 0.08],
  [-0.02, 0.04],
] as const;
/** Small flat shapes that rise and are gone: hearts, notes. All of a kind are one draw, and none when none is up. */
class Floaters {
  readonly mesh: THREE.InstancedMesh;
  private readonly at = new THREE.Object3D();
  constructor(outline: readonly (readonly [number, number])[], color: string, n: number) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const paint = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape, 1), paint, n);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    Object.assign(this.mesh.userData, { live: true, nopick: true, noBlock: true });
  }
  start(): void {
    this.mesh.count = 0;
  }
  /** One at (x, y, z), `k` of the way through its time. It faces the camera of the game, which never turns. */
  add(x: number, y: number, z: number, k: number): void {
    if (k <= 0 || k >= 1 || this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.at.position.set(x + Math.sin(k * 9) * 0.06, y + k * 0.8, z);
    this.at.rotation.y = Math.PI / 4;
    this.at.scale.setScalar(Math.min(1, k * 6, (1 - k) * 3));
    this.at.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, this.at.matrix);
  }
  show(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Where the gulls of the harbour sit when nobody rings, in tiles, how high and which way they look. */
const PERCHES = [
  [31.8, 0, 47, 0.4],
  [30.1, 0, 54.8, 2],
  [35.6, 0, 44.7, -0.8],
  [42.1, 0.33, 60.9, 1.2],
  [47.9, 0.33, 59, -1.4],
] as const;
/** The gulls: on the boards and the piles until the fog bell sends them round the harbour. */
function gulls(root: Model): Move {
  const birds = PERCHES.slice(0, full() ? undefined : 3).map(([x, y, z, turn]) => {
    const b = gull();
    b.position.set(x, y, z);
    b.rotation.y = turn;
    b.userData.rigid = true;
    root.add(b);
    return b;
  });
  // Folded wings are on the bird; these are the open ones.
  const wings = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 0.02, 0.13).translate(0.18, 0, 0),
    toon("#a9b4bf"),
    birds.length * 2,
  );
  Object.assign(wings.userData, { live: true, nopick: true });
  wings.frustumCulled = false;
  wings.visible = false;
  root.add(wings);
  const wing = new THREE.Object3D();
  const at = new THREE.Matrix4();
  return during(
    "fog-bell",
    () => GULLS_FLY,
    (secs) => {
      wings.visible = secs < GULLS_FLY;
      birds.forEach((b, i) => {
        const [x, y, z, turn] = PERCHES[i]!;
        // Not all of them at once, and home again before it is over.
        const k =
          smoothstep(secs, i * 0.12, 1.4 + i * 0.12) * (1 - smoothstep(secs, GULLS_FLY - 1.8, GULLS_FLY));
        const a = secs * (1.1 + i * 0.13) + i;
        const r = 3.1 + i * 0.55;
        b.position.set(
          x + k * (Math.cos(a) * r - 1.2),
          y + k * (2.6 + i * 0.4 + Math.sin(a * 1.3) * 0.7),
          z + k * Math.sin(a) * r,
        );
        b.rotation.y = k > 0.01 ? Math.PI - a : turn;
        b.updateMatrix();
        const beat = Math.sin(secs * 13 + i * 2) * 0.6 * k + 0.15;
        for (const s of [0, 1]) {
          wing.position.set(0, 0.17, 0);
          wing.rotation.set(0, s * Math.PI, beat);
          wing.scale.setScalar(Math.max(0.001, k));
          wing.updateMatrix();
          wings.setMatrixAt(i * 2 + s, at.multiplyMatrices(b.matrix, wing.matrix));
        }
      });
      wings.instanceMatrix.needsUpdate = true;
    },
  );
}

/** The bells of the town hall and the duck, who comes out for the hour. */
function tower({ bells, duck: bird }: TownHall): Move {
  /** Seconds the last stroke takes to die down. */
  const fades = 5;
  let isStill = false;
  return ({ calm }) => {
    const { secs, beat, strokes, isHour } = bellsNow();
    const rung = beat * strokes;
    const isOver = secs > rung + fades;
    if (isOver && isStill) return;
    isStill = isOver;
    const force = isOver ? 0 : smoothstep(secs, 0, 0.3) * Math.exp(-Math.max(0, secs - rung) * 0.9);
    bells.forEach((b, i) => {
      // The hour is the big one's alone.
      const own = i === 0 ? 0.55 : isHour ? 0 : 0.8;
      b.rotation.x = -Math.cos((secs / beat) * Math.PI * 2 + i * 1.7) * (calm ? own / 3 : own) * force;
    });
    const out =
      isHour && !isOver ? smoothstep(secs, 0, 1.2) * (1 - smoothstep(secs, rung + 1.5, rung + 3)) : 0;
    bird.position.z = lerp(DUCK_IN, DUCK_OUT, out);
    // It nods at every stroke.
    bird.rotation.x = out > 0.9 ? arc(secs % beat, 0.5) * 0.35 : 0;
  };
}

/** Dannebrog is up from the morning to sunset (`flagTimes`); at the harbour mouth the pennant has the night. */
function flags(root: THREE.Object3D): Move {
  const [day, night]: THREE.Object3D[][] = [[], []];
  root.traverse((o) => {
    if (o.name === "flag") day!.push(o);
    if (o.name === "pennant") night!.push(o);
  });
  let isUp: boolean | null = null;
  return () => {
    const now = flagsFly();
    if (now === isUp) return;
    isUp = now;
    for (const o of day!) o.visible = now;
    for (const o of night!) o.visible = !now;
  };
}

function usbStick(): Model {
  const m = new Model();
  block(m, 0.12, 0.07, 0.26, "#3f6f8c", 0, 0, 0);
  m.box([0.09, 0.05, 0.1], "#c9ced4", [0, 0.01, 0.17], 0);
  return m;
}
/**
 * The two wells are one: a shout down the friars' comes up in Grisebrønden, and nobody says so. An echo, bubbles, a
 * USB stick for a while, or a rubber duck, which swims there until the next shout.
 */
function fromTheWell(pigs: Model): Move {
  const guests = [usbStick(), duck()].map((g, i) => {
    g.scale.setScalar(i ? 0.72 : 1);
    g.userData.rigid = true;
    g.visible = false;
    pigs.add(g);
    return g;
  });
  const foam = new THREE.MeshBasicMaterial({ color: "#e6fbff", transparent: true, depthWrite: false });
  const n = 9;
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.88, 1, 20).rotateX(-Math.PI / 2), foam, 3);
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 7, 5), foam, n);
  for (const m of [rings, bubbles]) {
    Object.assign(m.userData, { live: true, nopick: true, noBlock: true });
    m.visible = false;
    pigs.add(m);
  }
  const at = new THREE.Matrix4();
  // Between the sow's stone and the piglet that leaks.
  const [x, z] = [0.1, 0.74];
  return ({ t }) => {
    const u = usedNow("well");
    if (!u) return;
    const secs = u.secs - FROM_THE_WELL.after;
    const isUp = secs > 0 && (u.way === 3 || secs < FROM_THE_WELL.stays);
    const left = Math.min(1, FROM_THE_WELL.stays - secs);
    rings.visible = isUp && u.way === 0;
    bubbles.visible = isUp && u.way === 1;
    guests.forEach((g, i) => {
      g.visible = isUp && u.way === i + 2;
    });
    if (rings.visible) {
      for (let i = 0; i < 3; i++) {
        const k = (secs * 0.6 + i / 3) % 1;
        const r = (0.05 + k * 0.42) * left;
        rings.setMatrixAt(i, at.makeScale(r, 1, r * 0.55).setPosition(x, PIGS_WATER + 0.02, z));
      }
      rings.instanceMatrix.needsUpdate = true;
    }
    if (bubbles.visible) {
      for (let i = 0; i < n; i++) {
        const k = (secs * 0.9 + i * 0.37) % 1;
        const s = left * (0.4 + k) * (k > 0.85 ? 0 : 1);
        at.makeScale(s, s, s).setPosition(
          x + Math.sin(i * 2.4) * 0.22,
          PIGS_WATER + k * 0.12,
          z + Math.cos(i * 1.7) * 0.1,
        );
        bubbles.setMatrixAt(i, at);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    }
    const guest = guests[u.way - 2];
    if (!guest?.visible) return;
    // Round the sow, between her stone and the rim; it comes up from below, and what does not stay sinks again.
    const a = t * 0.3 + 0.4;
    const deep = (1 - smoothstep(secs, 0, 0.5)) * 0.4 + (u.way === 3 ? 0 : 1 - Math.max(0, left)) * 0.3;
    guest.position.set(
      Math.sin(a) * 0.76,
      PIGS_WATER - 0.03 - deep + Math.sin(t * 2.2) * 0.012,
      Math.cos(a) * 0.76,
    );
    guest.rotation.set(Math.sin(t * 1.7) * 0.06, a + Math.PI / 2, Math.cos(t * 1.9) * 0.06);
  };
}

export interface OldTownParts {
  /** Everything, in tiles; what is made here to move is put in it. */
  root: Model;
  hall: TownHall;
  boats: readonly Model[];
  /** The model of thing `name` of `OLD_TOWN_THINGS`. */
  thing: (name: string) => Model;
}

/** All of it: call what comes back once a frame. */
export function oldTownUses({ root, hall, boats, thing }: OldTownParts): Move {
  const piece = (of: string, name: string): THREE.Object3D => {
    const p = thing(of).getObjectByName(name);
    if (!p) throw new Error(`${of} has no ${name}`);
    return p;
  };
  const hearts = new Floaters(HEART, "#e0466a", 3);
  const notes = new Floaters(NOTE, "#e8b84a", 6);
  root.add(hearts.mesh, notes.mesh);

  const cord = piece("bell-rope", "cord");
  const lid = piece("pillory", "lid");
  const sow = piece("pigs", "sow");
  const sowTurn = sow.rotation.y;
  const [crank, monkey, coins] = ["crank", "monkey", "coins"].map((n) => piece("organ", n));
  const arm = piece("barrier", "arm");
  const ginger = piece("ginger-cat", "cat");
  const chair = piece("grey-cat", "chair");
  const bell = piece("fog-bell", "bell");
  const bucket = piece("well", "bucket");
  const swing = (secs: number, over: number, pace: number) => Math.sin(secs * pace) * (1 - secs / over) ** 2;

  // Ripe ones, from the square, at whoever has it coming.
  const tomatoes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 7, 5), toon("#d8392f"), 3);
  Object.assign(tomatoes.userData, { live: true, nopick: true });
  tomatoes.visible = false;
  thing("pillory").add(tomatoes);
  const at = new THREE.Matrix4();

  const moves: Move[] = [
    tower(hall),
    flags(root),
    gulls(root),
    fromTheWell(thing("pigs")),
    during(
      "bell-rope",
      () => 7.5,
      (secs) => {
        cord.position.y = secs < 7.5 ? -0.22 * arc(secs % 1.5, 0.8) : 0;
      },
    ),
    during(
      "pillory",
      () => 4,
      (secs) => {
        lid.position.y = 1.11 + 0.22 * smoothstep(secs, 0, 0.35) * (1 - smoothstep(secs, 0.38, 0.5));
        tomatoes.visible = secs > 0.7 && secs < 4;
        for (let i = 0; i < 3; i++) {
          const fly = secs - 0.75 - i * 0.4;
          const k = Math.min(1, Math.max(0, fly / 0.35));
          const slid = Math.max(0, fly - 0.35);
          const s = fly < 0 ? 0 : 1;
          at.makeScale(s * (1 + (k === 1 ? 0.5 : 0)), s, k === 1 ? 0.4 : s);
          at.setPosition(
            lerp(0.6 - i * 0.5, -0.28 + i * 0.27, k),
            lerp(0.8, 1.05, k) + Math.sin(k * Math.PI) * 0.5 - slid * (0.08 + i * 0.05),
            lerp(2.6, 0.06, k),
          );
          tomatoes.setMatrixAt(i, at);
        }
        tomatoes.instanceMatrix.needsUpdate = true;
      },
    ),
    during(
      "pigs",
      () => 2.4,
      (secs, way) => {
        const k = arc(secs, 2.4);
        // She nods, shakes her head at it, or leans.
        sow.rotation.set(
          way === 0 ? Math.abs(Math.sin(secs * 5)) * 0.14 * k : 0,
          sowTurn + (way === 1 ? Math.sin(secs * 13) * 0.13 * k : 0),
          way === 2 ? 0.2 * k : 0,
        );
      },
    ),
    during(
      "organ",
      (way) => organTune(way).secs,
      (secs, way) => {
        const { secs: over } = organTune(way);
        const isOver = secs >= over;
        crank!.rotation.x = isOver ? 0 : secs * 7;
        monkey!.position.y = 0.82 + (isOver ? 0 : Math.abs(Math.sin(secs * 6)) * 0.09);
        monkey!.rotation.y = isOver ? 0 : Math.sin(secs * 3) * 0.6;
        coins!.position.y = 0.11 + arc(secs, 0.5) * 0.24;
      },
    ),
    during(
      "barrier",
      () => BARRIER.up + BARRIER.waits + BARRIER.down,
      (secs) => {
        const down = secs - BARRIER.up - BARRIER.waits;
        const lifted = down < 0 ? smoothstep(secs, 0, BARRIER.up) : 1 - smoothstep(down, 0, BARRIER.down);
        arm.rotation.x = lifted * 1.25;
      },
    ),
    during(
      "ginger-cat",
      () => 3,
      (secs) => {
        // A back pushed up into the hand, and purring.
        ginger.scale.set(1, 1 + arc(secs, 1.2) * 0.22 + Math.sin(secs * 40) * 0.012 * (1 - secs / 3), 1);
      },
    ),
    during(
      "grey-cat",
      () => 6,
      (secs) => {
        chair.rotation.x = swing(secs, 6, 3.4) * 0.16;
      },
    ),
    during(
      "fog-bell",
      () => 6,
      (secs) => {
        bell.rotation.x = swing(secs, 6, 7) * 0.7;
      },
    ),
    during(
      "well",
      () => 4,
      (secs) => {
        bucket.rotation.z = swing(secs, 4, 5) * 0.16;
      },
    ),
  ];
  if (full())
    moves.push(({ t, calm }) => {
      boats.forEach((b, i) => {
        const k = calm ? 0.3 : 1;
        b.rotation.z = Math.sin(t * 0.8 + i * 1.9) * 0.035 * k;
        b.rotation.x = Math.sin(t * 0.63 + i * 2.6) * 0.012 * k;
      });
    });

  const [pigs, cat, chairAt, organ] = ["pigs", "ginger-cat", "grey-cat", "organ"].map(
    (n) => thing(n).position,
  );
  let hadFloaters = false;
  return (f) => {
    for (const move of moves) move(f);
    hearts.start();
    notes.start();
    const since = (name: string) => usedNow(name)?.secs ?? Number.POSITIVE_INFINITY;
    hearts.add(pigs!.x, 1.4, pigs!.z + 0.4, since("pigs") / 1.8);
    hearts.add(cat!.x + 0.3, 0.55, cat!.z + 0.4, since("ginger-cat") / 1.8);
    hearts.add(chairAt!.x, 0.9, chairAt!.z, since("grey-cat") / 1.8);
    const played = usedNow("organ");
    if (played && played.secs < organTune(played.way).secs)
      for (let i = 0; i < 4; i++)
        notes.add(organ!.x - 0.2 + (i % 3) * 0.25, 1.1, organ!.z + 0.1, (played.secs / 2 + i / 4) % 1);
    const has = hearts.mesh.count + notes.mesh.count > 0;
    if (has || hadFloaters) {
      hearts.show();
      notes.show();
    }
    hadFloaters = has;
  };
}
