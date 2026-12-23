/**
 * What moves in Lille By (`lilleby3d.ts`) when somebody uses it: the bell, Dannebrog, the ducks and the hens, the ball
 * and the rest. Nothing here is told of a use: each piece reads which way it went and how long ago (`usedNow` in
 * `game/lilleby.ts`, which also has the sounds) and is where it must be by then, so everybody in town sees the same.
 */
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { BALL_BACK, BALL_FLIGHT, dannebrogNow, GNOME_AWAY, usedNow } from "../../game/lilleby.ts";
import { weatherNow } from "../../game/sky.ts";
import { mergeStill } from "../engine/merge3d.ts";
import { canvasTexture, type Model, toon, type V3 } from "../kit/kit.ts";
import type { LiveFrame } from "../rooms/rooms.ts";
import { ICE } from "./cold3d.ts";
import * as gardens from "./lilleby3d-gardens.ts";
import * as green from "./lilleby3d-green.ts";
import * as houses from "./lilleby3d-houses.ts";
import { dannebrog, FLAG_RATIO, isFull, P, vimpel } from "./lilleby3d-shapes.ts";
import { WATER_LEVEL } from "./terrain3d.ts";

/** Puts something at (x, y), a point of the town in tiles (a tile's middle is a half further), turned and lifted. */
export type Place = <O extends THREE.Object3D>(o: O, x: number, y: number, turn?: number, up?: number) => O;
type World = (x: number, y: number, up: number) => THREE.Vector3;
type Move = (f: LiveFrame) => void;

const QUARTER = Math.PI / 2;
/** Where the pond's surface lies: Medium's is a sheet on the ground. */
export const pondLevel = (): number => (isFull() ? WATER_LEVEL : 0.035);

// Where what is used stands, `[x, y, turn]` in tiles.
const CHURCH = [49, -17] as const;
export const FLAG = [58.5, -9.6] as const;
export const DUCK_HOUSE = [61.3, -7, 0.6] as const;
export const STALL = [52.5, -5.45, QUARTER] as const;
export const POST = [62.5, 0.5, 0.35] as const;
export const VAN = [59.5, 0.05] as const;
export const GOAL_AT = [65.35, -1, -QUARTER] as const;
export const DUNG = [55, -1.45] as const;
export const COOP = [57, -1.6] as const;
export const STUMP = [70.4, -8.5] as const;
export const TRAMPOLINE = [69, -4] as const;
const TABLE = [61.5, -11.5] as const;
const TRACTOR = [54, 0.45] as const;
const RADIO = [70.4, -10.45] as const;
const BIKE = [66.5, -12.5, -0.35] as const;
const GLASSHOUSE = [67, -1] as const;
export const KRO = [62.5, -14.12] as const;

/** Past this many tiles from the village nobody sees it move. */
const SIGHT = 45;
const VILLAGE = [60, -8] as const;

const { smoothstep, lerp, clamp } = THREE.MathUtils;
/** So many seconds ago that everything is long since over; endless ones have no sine. */
const LONG_AGO = 1e6;
/** Seconds since `name` was used. */
const since = (name: string): number => Math.min(LONG_AGO, usedNow(name)?.secs ?? LONG_AGO);
/** Up and down again: 0 at both ends of `over` seconds, 1 in the middle. */
const arc = (secs: number, over: number): number =>
  secs > 0 && secs < over ? Math.sin((secs / over) * Math.PI) : 0;

/** A model that moves as one: its pieces merged, and left alone by the batching. */
function moving(m: Model): Model {
  // The merging goes by patches of ground that meet at the origin: not astride them.
  m.position.set(50, 0, 50);
  mergeStill(m);
  m.userData.live = true;
  return m;
}
/** A point of `at`'s own model in the town: `[x, y, turn]` in tiles, and where in the model. */
function within([x, y, turn = 0]: readonly [number, number, number?], [mx, , mz]: V3): [number, number] {
  return [x + mx * Math.cos(turn) + mz * Math.sin(turn), y - mx * Math.sin(turn) + mz * Math.cos(turn)];
}

/** A few soft balls of one colour, for smoke and worse. Those not shown this frame are gone. */
class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private readonly at = new THREE.Matrix4();
  constructor(n: number, color: string, opacity: number) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    mat.userData.soft = true;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.userData.live = this.mesh.userData.nopick = this.mesh.userData.noBlock = true;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  start(): void {
    this.mesh.count = 0;
  }
  add(p: THREE.Vector3, r: number, dx = 0, dy = 0, dz = 0): void {
    this.at.makeScale(r, r * 0.85, r).setPosition(p.x + dx, p.y + dy, p.z + dz);
    this.mesh.setMatrixAt(this.mesh.count++, this.at);
  }
  show(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function bell(place: Place): Move {
  const [x, up, z] = houses.BELL_AT;
  const swinging = place(moving(houses.churchBell()), CHURCH[0] + x, CHURCH[1] + z, 0, up);
  // As long as the three strokes last, and a little after by itself.
  const [stroke, rung] = [2.1, 4.6];
  return ({ calm }) => {
    const secs = since("tower");
    const force = secs > rung + 6 ? 0 : smoothstep(secs, 0, 0.3) * Math.exp(-Math.max(0, secs - rung) * 0.9);
    swinging.rotation.x = -Math.cos((secs / stroke) * Math.PI * 2) * (calm ? 0.25 : 0.7) * force;
  };
}

/** Jackdaws (alliker): they sit along the tower's ridge until the bell sends them up, and come back when it is quiet. */
function jackdaws(place: Place): Move {
  const n = isFull() ? 7 : 3;
  const black = toon("#26272d");
  const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.08, 0.26), black, n);
  const wings = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.27, 0.02, 0.13).translate(0.14, 0, 0),
    black,
    n * 2,
  );
  const flock = new THREE.Group();
  flock.add(bodies, wings);
  flock.userData.live = flock.userData.nopick = true;
  // As far as they ever fly from where they sit.
  for (const mesh of [bodies, wings]) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
  const [x, up, z] = houses.TOWER_RIDGE;
  place(flock, CHURCH[0] + x, CHURCH[1] + z, 0, up);
  const bird = new THREE.Object3D();
  const wing = new THREE.Object3D();
  bird.add(wing);
  let isPerched = false;
  return ({ t }) => {
    const secs = since("tower");
    const isOver = secs > 17;
    if (isOver && isPerched) return;
    isPerched = isOver;
    for (let i = 0; i < n; i++) {
      const k =
        smoothstep(secs, 0.15 + i * 0.07, 1.6 + i * 0.07) *
        (1 - smoothstep(secs, 11 + i * 0.4, 15 + i * 0.3));
      const a = secs * 1.5 + i * 0.9;
      const r = 2.1 + i * 0.22;
      bird.position.set(
        k * Math.cos(a) * r,
        k * (0.7 + Math.sin(a * 0.7 + i) * 0.5),
        lerp((i - (n - 1) / 2) * (1.6 / n), Math.sin(a) * r, k),
      );
      bird.rotation.y = k > 0.01 ? -a : i * 2.1;
      wing.rotation.set(0, 0, 0);
      bird.updateMatrixWorld(true);
      bodies.setMatrixAt(i, bird.matrixWorld);
      for (const s of [0, 1]) {
        const beat = k > 0.01 ? 0.25 + Math.sin(t * 17 + i * 2) * 0.75 : -1.35;
        wing.rotation.set(0, s * Math.PI, beat);
        wing.updateMatrixWorld(true);
        wings.setMatrixAt(i * 2 + s, wing.matrixWorld);
      }
    }
    bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  };
}

/** Dannebrog, or vimplen while it is down (`dannebrogNow`): up and down the pole, blowing as the town's wind does. */
function flag(place: Place): Move {
  const wide = 1.5;
  const cloth = new THREE.PlaneGeometry(wide, wide * FLAG_RATIO, 10, 3).translate(
    wide / 2,
    (-wide * FLAG_RATIO) / 2,
    0,
  );
  const rest = Float32Array.from(cloth.getAttribute("position").array);
  const big = new THREE.Mesh(cloth, dannebrog());
  const long = new THREE.Mesh(vimpel(1.9, 0.17), big.material);
  const flying = new THREE.Group();
  flying.userData.live = true;
  flying.add(big, long);
  for (const m of [big, long]) m.castShadow = true;
  // A cloth's middle moves: culled by where it hung to begin with, it would blink out.
  cloth.boundingSphere = new THREE.Sphere(new THREE.Vector3(), wide * 1.5);
  place(flying, FLAG[0], FLAG[1]);
  const [top, foot] = [green.POLE_HIGH - 0.12, 1.1];
  let heading: number | null = null;
  return ({ t, dt, calm }) => {
    const flies = dannebrogNow();
    const { isUp } = flies;
    const secs = Math.min(LONG_AGO, flies.secs);
    const tug = arc(flies.tugSecs, 0.9);
    const flagUp = isUp ? smoothstep(secs, 1.2, 4) : 1 - smoothstep(secs, 0, 2.7);
    const pennantUp = isUp ? 1 - smoothstep(secs, 0, 1.1) : smoothstep(secs, 2.8, 4.2);
    big.visible = flagUp > 0;
    long.visible = pennantUp > 0;
    big.position.y = lerp(foot + 0.4, top, flagUp);
    // Pulled at when it may not come down, vimplen dips and lifts its tail.
    long.position.y = lerp(foot, top, pennantUp) - tug * 0.22;
    const { windDir, windMs } = weatherNow();
    // It points the way the wind goes, and hangs down the pole when there is none.
    const from = (windDir * Math.PI) / 180;
    const to = Math.atan2(-Math.cos(from), -Math.sin(from));
    heading ??= to;
    heading += Math.atan2(Math.sin(to - heading), Math.cos(to - heading)) * Math.min(1, dt * 0.6);
    flying.rotation.y = heading + Math.sin(t * 0.7) * 0.06;
    const blow = clamp(windMs / 7, 0.12, 1);
    const droop = (1 - blow) * 1.25 + 0.06;
    long.rotation.z = -droop * 0.8 + Math.sin(t * 2.3) * 0.04 + tug * 0.7;
    if (!big.visible) return;
    const p = cloth.getAttribute("position");
    const pace = calm ? 0 : t * (2.2 + blow * 4);
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [rest[i * 3]!, rest[i * 3 + 1]!];
      const f = x / wide;
      p.setXYZ(
        i,
        x * Math.cos(droop * f),
        y - x * Math.sin(droop * f),
        Math.sin(f * 6.2 - pace + y * 0.6) * 0.11 * wide * Math.sqrt(f) * (0.35 + 0.65 * blow),
      );
    }
    p.needsUpdate = true;
    cloth.computeVertexNormals();
  };
}

/** Where the feed lands, off the end of the jetty. */
const FEED = [62.6, -6.4] as const;
/** The ducks: a mother and hers, and two drakes. On the ice they walk. */
function ducks(place: Place): Move {
  const [mother, drake] = [moving(green.duck(false)), moving(green.duck(true))];
  const flock = (
    [
      [false, 1],
      [false, 0.55],
      [false, 0.55],
      [true, 1.05],
      [true, 1],
    ] as const
  ).map(([isDrake, size]) => {
    const d = (isDrake ? drake : mother).clone();
    d.scale.setScalar(size);
    return place(d, ...FEED);
  });
  // On its own round, slowly: the small ones in their mother's wake.
  const roam = (i: number, t: number): [number, number] => {
    const late = i < 3 ? i * 0.9 : i * 7;
    const a = (t - late) * (i < 3 ? 0.16 : -0.11) + (i < 3 ? 0 : i * 1.7);
    const r = i < 3 ? 1 : 0.72;
    return [62.3 + Math.cos(a) * 1.35 * r, -6 + Math.sin(a) * 1.15 * r + Math.sin(a * 2.3) * 0.12];
  };
  const spot = (i: number, t: number, secs: number): [number, number] => {
    const k =
      smoothstep(secs, 0.5 + i * 0.12, 2 + i * 0.15) * (1 - smoothstep(secs, 8 + i * 0.5, 12 + i * 0.5));
    const [x, y] = roam(i, t);
    const a = i * 1.26;
    return [lerp(x, FEED[0] + Math.cos(a) * 0.42, k), lerp(y, FEED[1] + Math.sin(a) * 0.34, k)];
  };
  const oats = [0.3, 0.21, 0.25].map((r, i) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.86, r, 18).rotateX(-QUARTER),
      new THREE.MeshBasicMaterial({ color: "#e8f6fa", transparent: true, depthWrite: false }),
    );
    ring.userData.live = ring.userData.nopick = true;
    return place(ring, FEED[0] + (i - 1) * 0.32, FEED[1] + (i % 2) * 0.3, 0, pondLevel() + 0.02);
  });
  return ({ t }) => {
    const secs = since("feeder");
    const isIce = ICE.value > 0.5;
    flock.forEach((d, i) => {
      const [x, y] = spot(i, t, secs);
      const [fx, fy] = spot(i, t + 0.08, secs + 0.08);
      place(d, x, y, 0, pondLevel() + (isIce ? 0.06 : 0.01) + Math.sin(t * 2.1 + i) * 0.006);
      const isGoing = Math.hypot(fx - x, fy - y) > 0.002;
      d.rotation.y = isGoing ? Math.atan2(fx - x, fy - y) : Math.atan2(FEED[0] - x, FEED[1] - y);
      // Tails up while there is something to be had.
      const isEating = secs > 2 && secs < 8;
      d.rotation.x = isEating ? Math.max(0, Math.sin(t * 5 + i * 1.8)) * 0.5 : 0;
    });
    oats.forEach((ring, i) => {
      const f = (secs - 0.55 - i * 0.22) / 1.5;
      ring.visible = f > 0 && f < 1 && !isIce;
      ring.scale.setScalar(0.3 + f * 1.5);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - f);
    });
  };
}

function table(place: Place): Move {
  const set = place(moving(green.glasses()), ...TABLE, 0, green.TABLE_TOP);
  return () => {
    const secs = since("table");
    const up = smoothstep(secs, 0, 0.45) * (1 - smoothstep(secs, 1.5, 2.1));
    set.position.y = green.TABLE_TOP + 0.34 * up;
    // They meet over the middle of the table.
    set.scale.z = 1 - 0.45 * up * (1 - smoothstep(secs, 0.6, 1));
  };
}

function stall(place: Place, goods: green.Goods): Move {
  const [tx, ty, tz] = green.TRAY_AT;
  const home = within(STALL, [tx, ty, tz]);
  const tray = place(moving(green.tray(goods.tray, goods.load)), ...home, STALL[2], ty);
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 8), toon(P.gold));
  coin.userData.live = true;
  const tin = within(STALL, green.TIN_AT);
  // Seconds until a new tray is out.
  const again = 45;
  return () => {
    const secs = since("stall");
    const taken = smoothstep(secs, 0.05, 0.5);
    const [gx, gy] = within(STALL, [tx, ty, tz + taken * 0.5]);
    const isBack = secs > again;
    place(tray, isBack ? home[0] : gx, isBack ? home[1] : gy, STALL[2], ty + (isBack ? 0 : taken * 0.25));
    tray.visible = secs < 0.5 || isBack;
    tray.scale.setScalar(isBack ? smoothstep(secs, again, again + 0.4) || 1 : 1);
    const f = secs / 0.6;
    coin.visible = f < 1;
    const [cx, cy] = within(STALL, [0.3, 0, lerp(0.9, green.TIN_AT[2], f)]);
    place(
      coin,
      f < 1 ? cx : tin[0],
      f < 1 ? cy : tin[1],
      0,
      lerp(0.75, green.TIN_AT[1], f) + arc(f, 1) * 0.35,
    );
    coin.rotation.x = secs * 22;
  };
}

function van(place: Place): Move {
  const on = ([x, up, z]: V3): [number, number, number, number] => [VAN[0] + x, VAN[1] + z, 0, up];
  const swinging = place(moving(green.vanBell()), ...on(green.VAN_BELL));
  const flap = place(moving(green.vanFlap()), ...on(green.VAN_FLAP));
  const cone = place(moving(green.vanCone()), ...on(green.VAN_CONE));
  return () => {
    const secs = since("van");
    const fade = secs < 8 ? Math.exp(-Math.max(0, secs - 1.2) * 2) : 0;
    swinging.rotation.x = Math.sin(secs * Math.PI * 2 * 2.4) * 0.8 * fade;
    flap.rotation.z = -0.42 + (secs < 4 ? Math.sin(secs * 13) * 0.4 * Math.exp(-secs * 1.7) : 0);
    cone.rotation.y = Math.PI * 4 * smoothstep(secs, 0, 4);
  };
}

/** Where the ball lies ready, and where it goes in, off the bar, and through the glass: x, height, y. */
const READY: V3 = [63.9, 0.12, -0.9];
const NET: V3 = [65.62, 0.5, -1.25];
const BAR: V3 = [65.02, 1.16, -1];
const PANE: V3 = [66.35, 1.2, -1];
/** The ball's way after a kick: at these seconds it is there, and gets there in an arc this high. */
type Leg = readonly [secs: number, at: V3, high: number];
const LEGS: readonly (readonly Leg[])[] = [
  [
    [BALL_FLIGHT, NET, 0.25],
    [0.95, [65.45, 0.12, -1.25], 0],
    [3.6, [65.4, 0.12, -1.2], 0],
    [BALL_BACK - 1, READY, 0],
  ],
  [
    [BALL_FLIGHT, BAR, 0.2],
    [1.25, [62.7, 0.12, -1.9], 0.5],
    [1.7, [62.3, 0.12, -2.2], 0.22],
    [3.2, [62.2, 0.12, -2.2], 0],
    [BALL_BACK - 2, READY, 0],
  ],
  [
    [BALL_FLIGHT + 0.15, PANE, 0.75],
    [1.2, [66.7, 0.3, -0.95], 0],
    [BALL_BACK - 1.6, [66.75, 0.3, -0.95], 0],
    // Somebody throws it back out.
    [BALL_BACK - 0.6, READY, 1.7],
  ],
];
/** Seconds until there is glass in the roof again. */
const MENDED = 40;
function football(place: Place): Move {
  const ball = place(moving(green.football()), READY[0], READY[2], 0, READY[1]);
  const { mesh: net, rest } = green.net();
  net.userData.live = true;
  place(net, ...GOAL_AT);
  const panes = place(moving(houses.loosePanes()), ...GLASSHOUSE);
  const shards = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(0.09),
    toon("#e4f6fb"),
    isFull() ? 9 : 5,
  );
  shards.userData.live = shards.userData.nopick = true;
  shards.frustumCulled = false;
  place(shards, PANE[0], PANE[2], 0, PANE[1]);
  const bit = new THREE.Object3D();
  const [from, now] = [new THREE.Vector3(), new THREE.Vector3()];
  const hung = net.geometry.getAttribute("position");
  let wasPushed = false;
  return () => {
    const used = usedNow("goal");
    const secs = since("goal");
    const way = used?.way ?? 0;
    from.set(...READY);
    now.set(...READY);
    let begun = 0;
    for (const [until, at, high] of secs < BALL_BACK ? LEGS[way]! : []) {
      if (secs < until) {
        const f = (secs - begun) / (until - begun);
        now.set(...at);
        now.lerpVectors(from, now, f);
        now.y += arc(f, 1) * high;
        break;
      }
      from.set(...at);
      now.copy(from);
      begun = until;
    }
    place(ball, now.x, now.z, 0, now.y);
    ball.rotation.z = -now.x * 8;
    ball.rotation.x = now.z * 8;
    // The net gives, and swings back.
    const push = way === 0 && secs > BALL_FLIGHT ? Math.exp(-(secs - BALL_FLIGHT) * 2.4) : 0;
    const isPushed = push > 0.02;
    if (isPushed || wasPushed) {
      for (let i = 0; i < hung.count; i++) {
        const [x, y, z] = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
        const near = Math.exp(-((x + 0.25) ** 2 + (y - NET[1]) ** 2) * 3.5);
        hung.setZ(i, z - near * push * 0.3 * Math.cos((secs - BALL_FLIGHT) * 11));
      }
      hung.needsUpdate = true;
    }
    wasPushed = isPushed;
    const broken = way === 2 ? secs - BALL_FLIGHT - 0.15 : Number.POSITIVE_INFINITY;
    panes.visible = broken < 0 || broken > MENDED;
    shards.visible = broken > 0 && broken < 6;
    if (!shards.visible) return;
    for (let i = 0; i < shards.count; i++) {
      const a = i * 2.4;
      const fall = Math.min(broken, 0.75);
      bit.position.set(
        Math.cos(a) * fall * 0.75,
        Math.max(0.04 - PANE[1], fall * (1.3 + (i % 3) * 0.4) - fall * fall * 5),
        Math.sin(a) * fall * 0.75,
      );
      bit.rotation.set(fall * 9 + i, fall * 7, i);
      bit.updateMatrix();
      shards.setMatrixAt(i, bit.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  };
}

function trampoline(place: Place): Move {
  const rest = 0.045;
  const mat = place(moving(gardens.trampolineMat()), ...TRAMPOLINE, 0, rest);
  return () => {
    const secs = since("trampoline");
    // It throws one up, and shivers after.
    mat.position.y = rest + (secs < 1.5 ? Math.abs(Math.sin(secs * 16)) * 0.09 * Math.exp(-secs * 3) : 0);
  };
}

/** Notes off Kaj's radio, one after another over the hedge, while P4 is on. */
function radio(place: Place): Move {
  const mats = ["♪", "♫"].map((glyph) => {
    const map = canvasTexture(
      64,
      64,
      (g) => {
        g.clearRect(0, 0, 64, 64);
        g.font = "900 56px Arial, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.lineWidth = 8;
        g.lineJoin = "round";
        g.strokeStyle = "#fffaf0";
        g.strokeText(glyph, 32, 34);
        g.fillStyle = "#c8452e";
        g.fillText(glyph, 32, 34);
      },
      true,
    );
    return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
  });
  const notes = [0, 1, 2].map((i) => {
    const note = new THREE.Sprite(mats[i % 2]);
    note.userData.live = note.userData.nopick = true;
    return place(note, ...RADIO);
  });
  const rises = 3.4;
  return ({ t }) => {
    const isOn = usedNow("radio")?.way === 1;
    notes.forEach((note, i) => {
      note.visible = isOn;
      if (!isOn) return;
      const f = (t / rises + i / notes.length) % 1;
      place(note, RADIO[0] + Math.sin(f * 6 + i * 2) * 0.22, RADIO[1] - f * 0.3, 0, 0.9 + f * 1.5);
      note.scale.setScalar(0.38 * Math.sin(Math.min(1, f * 5) * QUARTER) * (1 - smoothstep(f, 0.75, 1)));
    });
  };
}

/** From the hatch, down the ramp and out at the yard's gate; then each hen to a patch of the green she thinks is hers. */
const RUN: readonly (readonly [number, number])[] = [
  within(COOP, [gardens.HATCH_AT[0], 0, 0.3]),
  within(COOP, gardens.RAMP_FOOT),
  [54.6, -0.5],
  [53, -1.6],
  [52.9, -3.4],
  [54.1, -4.3],
];
const PATCHES: readonly (readonly [number, number])[] = [
  [56.4, -7.9],
  [58.3, -5.6],
  [57.2, -3.6],
  [60.2, -2.5],
  [54.8, -7.4],
];
const HEN_PACE = { out: 1.7, home: 2.4 };
/** The hens. Shut in they are not there to be seen. */
function hens(place: Place): Move {
  const [hx, hy, hz] = gardens.HATCH_AT;
  const hatch = place(moving(gardens.henHatch()), ...within(COOP, [hx, hy, hz]), 0, hy);
  const colors = ["#a8562f", "#b9683a", "#f2ece0", "#a8562f", "#7d3f26"];
  const flock = PATCHES.map((patch, i) => {
    const way = [...RUN, patch];
    const legs = way.slice(1).map(([x, y], k) => Math.hypot(x - way[k]![0], y - way[k]![1]));
    const long = legs.reduce((a, b) => a + b, 0);
    // How far along she is, in tiles.
    return { hen: place(moving(gardens.hen(colors[i]!)), ...way[0]!), way, legs, long, gone: 0 };
  });
  let isPlaced = false;
  return ({ t, dt }) => {
    const used = usedNow("coop");
    const secs = since("coop");
    const isOut = used?.way === 1;
    hatch.position.y =
      hy + gardens.HATCH_UP * (isOut ? smoothstep(secs, 0, 0.4) : 1 - smoothstep(secs, 4.6, 5));
    flock.forEach((h, i) => {
      if (!isPlaced && secs === LONG_AGO) h.gone = isOut ? h.long : 0;
      const isWaiting = secs < 0.4 + i * (isOut ? 0.45 : 0.15);
      if (!isWaiting) h.gone = clamp(h.gone + (isOut ? HEN_PACE.out : -HEN_PACE.home) * dt, 0, h.long);
      h.hen.visible = h.gone > 0;
      if (!h.hen.visible) return;
      let [k, left] = [0, h.gone];
      while (k < h.legs.length - 1 && left > h.legs[k]!) left -= h.legs[k++]!;
      const [[ax, ay], [bx, by]] = [h.way[k]!, h.way[k + 1]!];
      const f = left / h.legs[k]!;
      const isThere = h.gone >= h.long;
      if (isThere) {
        // Round her patch in her own time, a peck at each stop.
        const a = t * 0.35 + i * 2 + Math.sin(t * 0.9 + i) * 0.6;
        const [x, y] = [bx + Math.cos(a) * 0.34 - Math.cos(i * 2) * 0.34, by + Math.sin(a) * 0.3];
        place(h.hen, x, y, -a);
        h.hen.rotation.x = Math.max(0, Math.sin(t * 1.9 + i * 1.3) - 0.35) * 1.1;
        return;
      }
      const up = k === 0 ? (1 - f) * 0.24 : 0;
      place(h.hen, lerp(ax, bx, f), lerp(ay, by, f), 0, up + Math.abs(Math.sin(t * 16 + i)) * 0.05);
      h.hen.rotation.set(0, Math.atan2(bx - ax, by - ay) + (isOut ? 0 : Math.PI), 0);
    });
    isPlaced = true;
  };
}

function tractor(place: Place, world: World, smoke: Puffs): Move {
  const it = place(moving(gardens.tractor()), ...TRACTOR);
  const pipe = world(...within(TRACTOR, gardens.EXHAUST), gardens.EXHAUST[1]);
  const runs = 8.5;
  return ({ calm }) => {
    const secs = since("tractor");
    const shake = secs < runs && !calm ? Math.min(1, secs) : 0;
    it.position.y = Math.abs(Math.sin(secs * 21)) * 0.014 * shake;
    it.rotation.x = Math.sin(secs * 43) * 0.007 * shake;
    for (let i = 0; secs < runs + 2.5 && i < 14; i++) {
      // A puff every so often, and a big one at the end.
      const isLast = i === 13;
      const age = secs - (isLast ? 8.3 : 0.9 + i * 0.55);
      if (age < 0 || age > 2) continue;
      smoke.add(pipe, (isLast ? 0.16 : 0.07) + age * 0.13, age * 0.25, 0.05 + age * 0.6, -age * 0.12);
    }
  };
}

function dung(place: Place, world: World, whiff: Puffs): Move {
  const [fx, fy, fz] = gardens.FORK_AT;
  const fork = place(moving(gardens.dungFork()), ...within(DUNG, [fx, fy, fz]), 0, fy);
  const heap = world(...DUNG, 0.6);
  const [n, lasts] = [6, 22];
  const flies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), toon("#1f1b1c"), 7);
  flies.userData.live = flies.userData.nopick = true;
  flies.frustumCulled = false;
  place(flies, ...DUNG, 0, 0.75);
  const at = new THREE.Matrix4();
  return ({ t }) => {
    const secs = since("dung");
    // It digs in, comes up and turns over.
    fork.rotation.set(
      0.2 + arc(secs, 1) * 0.5,
      0,
      -0.32 + smoothstep(secs, 0.25, 0.8) * arc(secs, 1.4) * 1.9,
    );
    fork.position.y = fy + arc(secs, 1.4) * 0.35;
    // Off towards the long table, as it always is.
    for (let i = 0; secs < lasts && i < n; i++) {
      const f = clamp((secs - 0.5 - i * 0.9) / 13, 0, 1);
      const r = (0.2 + f * 0.5) * Math.sin(f * Math.PI);
      if (r > 0.02) whiff.add(heap, r, f * 6.4, Math.sin(secs * 1.1 + i * 2) * 0.1 + f * 0.5, -f * 8.6);
    }
    flies.visible = secs > 0.8 && secs < 18;
    if (!flies.visible) return;
    for (let i = 0; i < flies.count; i++)
      flies.setMatrixAt(
        i,
        at.makeTranslation(
          Math.sin(t * (3 + i * 0.4) + i * 2) * 0.5,
          Math.sin(t * (4.1 + i * 0.3) + i) * 0.22,
          Math.cos(t * (2.7 + i * 0.5) + i * 3) * 0.4,
        ),
      );
    flies.instanceMatrix.needsUpdate = true;
  };
}

/** Nothing comes. A leaf blows past. */
function bus(place: Place): Move {
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.012, 0.08), toon("#c98a3a"));
  leaf.userData.live = leaf.userData.nopick = true;
  place(leaf, 63, 2.2);
  const [leaves, takes] = [6.5, 3.2];
  return () => {
    const f = (since("bus") - leaves) / takes;
    leaf.visible = f > 0 && f < 1;
    if (!leaf.visible) return;
    place(leaf, 61.8 + f * 7, 2.3 + Math.sin(f * 9) * 0.25, f * 11, 0.08 + Math.abs(Math.sin(f * 8)) * 0.4);
    leaf.rotation.z = f * 17;
  };
}

/** In at the slot, and out again underneath. */
function letter(place: Place): Move {
  const [, slot, front] = green.SLOT_AT;
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.14), toon(P.white));
  card.userData.live = card.userData.nopick = true;
  place(card, POST[0], POST[1], POST[2]);
  const lies = 25;
  return () => {
    const secs = since("post");
    const isIn = secs < 0.35;
    card.visible = isIn || (secs > 0.75 && secs < lies);
    if (!card.visible) return;
    const z = isIn ? lerp(front + 0.25, front - 0.05, secs / 0.35) : 0.12;
    const fall = clamp((secs - 0.75) / 0.25, 0, 1);
    place(
      card,
      ...within(POST, [0, 0, z]),
      POST[2] + (isIn ? 0 : fall * 0.7),
      isIn ? slot : lerp(0.48, 0.03, fall ** 2),
    );
  };
}

function bikeBell(place: Place): Move {
  const [x, up, z] = green.BIKE_BELL;
  const it = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), toon(P.gold));
  it.userData.live = true;
  place(it, ...within(BIKE, [x, up, z]), 0, up);
  return () => {
    const secs = since("bike");
    it.scale.setScalar(secs < 0.6 ? 1 + 0.35 * Math.abs(Math.sin(secs * 18)) * (1 - secs / 0.6) : 1);
  };
}

/** Kaj's gnome: on his stump, or wherever somebody last put him, until he comes home by himself. */
function gnome(place: Place): Move {
  const him = moving(gardens.gnome());
  // By way: where, and how high up.
  const spots: readonly (readonly [readonly [number, number], number])[] = [
    [within(DUCK_HOUSE, green.DUCK_HOUSE_STEP), pondLevel() + green.DUCK_HOUSE_STEP[1]],
    [within(KRO, houses.KRO_RIDGE), houses.KRO_RIDGE[1]],
    [within(COOP, gardens.COOP_ROOF), gardens.COOP_ROOF[1]],
    [within(VAN, green.VAN_ROOF), green.VAN_ROOF[1]],
  ];
  place(him, ...STUMP, 0.6, gardens.STUMP_HIGH);
  return () => {
    const used = usedNow("gnome");
    const secs = since("gnome");
    const isAway = used !== null && secs > 0.15 && secs < GNOME_AWAY;
    // Gone in a blink, there in another; and the same when he comes home.
    const pop = secs < 0.15 ? 1 - secs / 0.15 : smoothstep(secs - (isAway ? 0 : GNOME_AWAY), 0.4, 0.6);
    him.visible = pop > 0.01;
    him.scale.setScalar(Math.max(0.01, pop) * (isAway ? 1.25 : 1));
    if (isAway) {
      const [at, up] = spots[used.way]!;
      // He looks at the camera, as if he had always stood there.
      place(him, ...at, Math.PI / 4, up);
    } else place(him, ...STUMP, 0.6, gardens.STUMP_HIGH);
  };
}

/** Everything in the village that moves, `update`d once a frame while one is near enough to see it. */
export class LilleByUses {
  private readonly moves: Move[];
  private readonly smoke = new Puffs(16, "#6d7076", 0.75);
  private readonly whiff = new Puffs(8, "#a9b52e", 0.5);
  private readonly middle: THREE.Vector3;

  constructor(place: Place, world: World, group: THREE.Object3D, look: SeasonLook) {
    this.middle = world(...VILLAGE, 0);
    group.add(this.smoke.mesh, this.whiff.mesh);
    this.moves = [
      bell(place),
      jackdaws(place),
      flag(place),
      ducks(place),
      table(place),
      stall(place, green.goodsOf(look)),
      van(place),
      football(place),
      trampoline(place),
      radio(place),
      hens(place),
      tractor(place, world, this.smoke),
      dung(place, world, this.whiff),
      bus(place),
      letter(place),
      bikeBell(place),
      gnome(place),
    ];
  }

  update(f: LiveFrame): void {
    if (f.me && Math.hypot(f.me[0] - this.middle.x, f.me[1] - this.middle.z) > SIGHT) return;
    this.smoke.start();
    this.whiff.start();
    for (const move of this.moves) move(f);
    this.smoke.show();
    this.whiff.show();
  }
}
