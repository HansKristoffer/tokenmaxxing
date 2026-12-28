/**
 * Nusantara Mini (`core/src/districts/nusantara-mini.ts`) in 3D: a small Indonesia round a lake, with the orchestra in a
 * hall on the water in the middle of it. This file says what draws each thing and how it is turned; the models are in
 * `nusantaramini3d-houses.ts`, `-yard.ts`, `-music.ts`, `-water.ts` and `-plants.ts`, and what moves when somebody uses
 * it is in `nusantaramini3d-uses.ts`. The ground, the lake and the lanes are the town's own; the brick ways lie on them.
 *
 * Everything is placed in the quarter's own tiles, (0, 0) its north-west corner: x runs east and z south.
 */
import type { Thing } from "@tokenmaxxing/core/district.ts";
import { NUSANTARA_MINI } from "@tokenmaxxing/core/districts/nusantara-mini.ts";
import * as THREE from "three";
import * as houses from "./nusantaramini3d-houses.ts";
import {
  isLean,
  Kit,
  leaveOutUndersides,
  mesh,
  painted,
  pattern,
  seeded,
  stone,
  type V3,
} from "./nusantaramini3d-kit.ts";
import * as music from "./nusantaramini3d-music.ts";
import * as plants from "./nusantaramini3d-plants.ts";
import { type Live, NusantaraUses } from "./nusantaramini3d-uses.ts";
import * as water from "./nusantaramini3d-water.ts";
import * as yard from "./nusantaramini3d-yard.ts";
import type { BuildQuarter, Quarter3d, QuarterCtx } from "./quarter3d.ts";
import { WATER_LEVEL } from "./terrain3d.ts";

const [X0, Y0] = NUSANTARA_MINI.box;
const EAST = Math.PI / 2;
const NORTH = Math.PI;
type P2 = readonly [number, number];

/** What stands still: what draws it, which way its front is turned (south, unless it says), and its middle, when that is not its tiles'. */
interface Still {
  make: (isCold: boolean) => Kit;
  turn?: number;
  at?: P2;
}
// biome-ignore format: a catalogue reads best one to a line
const STILL: Record<string, Still> = {
  "wall-n1": { make: () => houses.brickWall(11) },
  "wall-n2": { make: () => houses.brickWall(10) },
  "wall-w1": { make: () => houses.brickWall(8), turn: EAST },
  "wall-w2": { make: () => houses.brickWall(8.9), turn: EAST },
  // One gapura over both its posts; the gate's cut faces look at each other over the way in.
  "gapura-w": { make: houses.gapura, at: [13, 0.5] },
  "gate-n": { make: houses.candiBentar, turn: NORTH, at: [1, 12] },
  "gate-s": { make: houses.candiBentar, at: [1, 14] },
  "hedge-s1": { make: () => plants.pucukMerah(10, 5) },
  "hedge-s2": { make: () => plants.pucukMerah(10, 8) },
  "hedge-e": { make: () => plants.pagar(24), turn: EAST },
  "penjor-w": { make: houses.penjor, at: [11.7, 25.3] },
  "penjor-e": { make: houses.penjor, turn: NORTH, at: [14.3, 25.7] },
  "rumah-gadang": { make: houses.rumahGadang },
  rangkiang: { make: houses.rangkiang },
  lesung: { make: yard.lesung },
  candi: { make: houses.candi },
  beringin: { make: () => plants.beringin(12), at: [11.4, 1.3] },
  kamboja: { make: (isCold) => plants.kamboja(3, isCold) },
  bangku: { make: houses.stoneBench },
  kelir: { make: yard.wayang },
  tikar: { make: () => yard.tikar(3, 2, "#d6343a") },
  "tikar-hall": { make: () => yard.tikar(2, 2, "#2f7f5a") },
  tongkonan: { make: houses.tongkonan },
  "kopi-toraja": { make: yard.kopiToraja },
  batik: { make: yard.batikLine },
  vat: { make: yard.vats },
  "lantern-w1": { make: yard.damarKurung },
  "lantern-w2": { make: yard.damarKurung },
  "lantern-n1": { make: yard.damarKurung },
  "lantern-n2": { make: yard.damarKurung },
  jukung: { make: yard.jukung, at: [5.75, 19], turn: -0.12 },
  sate: { make: yard.sate, turn: EAST },
  warung: { make: yard.warung, turn: EAST },
  krupuk: { make: yard.krupuk, turn: EAST },
  bakso: { make: yard.bakso },
  meja: { make: yard.table },
  "kursi-1": { make: () => yard.stool() },
  "kursi-2": { make: () => yard.stool("#2f7fc4") },
  ronda: { make: houses.posRonda, turn: EAST },
  kentongan: { make: yard.kentonganFrame, turn: EAST },
  // One becak on two tiles: where one sits, and where the bell is.
  becak: { make: yard.becak, at: [8, 24.5] },
  islands: { make: yard.mapBoard, turn: NORTH },
  bale: { make: houses.baleBengong },
  layangan: { make: yard.kiteReel },
  dangau: { make: houses.dangau, turn: NORTH },
  honai: { make: houses.honai },
  bambu: { make: () => plants.bambu(9, 1.6) },
  "kelapa-1": { make: () => plants.kelapa(4, 3.5), turn: -0.6 },
  "kelapa-2": { make: () => plants.kelapa(9, 3.9), turn: 2.4 },
  "pisang-1": { make: (isCold) => plants.pisang(6, 3, isCold) },
  "pisang-2": { make: (isCold) => plants.pisang(14, 2, isCold) },
};
/**
 * The quarter's regions, and which things stand in each: it is built a region at a time (`nusantaraSteps`). What `STILL`
 * does not know is drawn with something else: the steps with their house, the second post and the bell with theirs, the
 * rice all at once, and what moves at the end.
 */
const REGIONS: Record<string, string[]> = {
  edge: words(
    "wall-n1 wall-n2 wall-w1 wall-w2 gapura-w gapura-e gate-n gate-s hedge-s1 hedge-s2 hedge-e penjor-w penjor-e",
  ),
  sumatra: words("rumah-gadang tangga rangkiang lesung angkot"),
  garden: words("candi beringin kamboja bangku kelir tikar"),
  toraja: words("tongkonan kopi-toraja"),
  hall: words(
    "gong kenong demung saron kendang bonang tikar-hall lantern-w1 lantern-w2 lantern-n1 lantern-n2",
  ),
  kitchen: words("jukung sate warung krupuk bakso meja kursi-1 kursi-2 batik vat"),
  south: words("ronda kentongan becak becak-bell angklung-1 angklung-2 islands bale layangan honai bambu"),
  rice: words(
    "sawah-1 sawah-2 sawah-3 sawah-4 sawah-5 sawah-6 dangau tali kelapa-1 kelapa-2 pisang-1 pisang-2",
  ),
};
function words(names: string): string[] {
  return names.split(" ");
}

/** How high one sits on each, and which way one looks, when that is not up from its foot and out over the front. */
// biome-ignore format: a list of seats reads best one to a line
const SEATS: Record<string, { y: number; turn: number }> = {
  bangku: { y: 0.36, turn: 0 },
  tikar: { y: 0.05, turn: NORTH },
  "tikar-hall": { y: 0.05, turn: 0.9 },
  "kursi-1": { y: yard.STOOL_SEAT, turn: EAST },
  "kursi-2": { y: yard.STOOL_SEAT, turn: -EAST },
  ronda: { y: houses.RONDA_SEAT, turn: EAST },
  becak: { y: yard.BECAK_SEAT, turn: EAST },
  bale: { y: houses.BALE_SEAT, turn: NORTH },
  dangau: { y: houses.DANGAU_SEAT, turn: -EAST },
};

/** The four bridges and the hall, over the lake: their middles, and how they are turned. */
const OVER_WATER: readonly { make: () => Kit; at: P2; turn?: number }[] = [
  { make: water.brickBridge, at: [8, 13] },
  { make: water.timberBridge, at: [18, 13] },
  { make: water.timberBridge, at: [13, 9], turn: EAST },
  { make: water.bambooBridge, at: [13, 18.5] },
  { make: houses.pendopo, at: [13, 13] },
];
/** No reeds and no grass through a floor. */
const FLOORS: readonly (readonly [number, number, number, number])[] = [
  [9, 10, 17, 16],
  [7, 12, 9, 14],
  [17, 12, 19, 14],
  [12, 8, 14, 10],
  [12, 16, 14, 21],
  [0, 12, 7, 14],
  [12, 0, 14, 8],
  [12, 21, 14, 26],
  [5, 17.6, 7, 20.4],
];
/** Low green in the corners nobody needs, and flowers where the houses and the terraces leave a strip by the fence. */
const CORNERS: readonly P2[] = [
  [2.5, 14.7],
  [18.6, 5.3],
  [8.5, 1.5],
  [23.5, 20.6],
  [2.5, 11.5],
];
const FLOWERS: readonly (readonly [number, number, number])[] = [
  [23.5, 2.7, 1],
  [23.4, 4.6, 1.2],
  [23.5, 6.2, 0.9],
  [18.4, 24.4, 1.1],
  [19.5, 24.6, 0.9],
  [1.6, 7.6, 0.8],
];

/** Brick in herringbone between two kerbs of andesite, from the gate, from the north and from the beach to the lake. */
function paving(): Kit {
  const m = new Kit();
  const bricks = pattern("bata", 64, 64, (g) => {
    const rnd = seeded(3);
    g.fillStyle = "#7a4a38";
    g.fillRect(0, 0, 64, 64);
    for (let y = -2; y < 10; y++)
      for (let x = -2; x < 10; x++) {
        const k = (((x + y) % 4) + 4) % 4;
        g.fillStyle = ["#b4604a", "#bf6e52", "#a9573f", "#c47a5c"][Math.floor(rnd() * 4)]!;
        if (k === 0) g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 15, 7);
        if (k === 2) g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 7, 15);
      }
  });
  const paint = painted(bricks);
  const KERB = stone("#a7a296");
  for (const [u, v, w, d] of [
    [0, 12, 7, 2],
    [12, 0, 2, 8],
    [12, 21, 2, 5],
  ] as const) {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
    mesh(m, g, paint, [u + w / 2, 0.022, v + d / 2]).castShadow = false;
    const isAcross = w > d;
    for (const s of [0.1, 1.9]) {
      const at: V3 = isAcross ? [u + w / 2, -0.015, v + s] : [u + s, -0.015, v + d / 2];
      m.box(isAcross ? [w, 0.05, 0.2] : [0.2, 0.05, d], KERB, at).castShadow = false;
    }
  }
  return m;
}

/**
 * The quarter in steps, a region each and none of them long, for whoever builds a town without stopping the picture: run
 * them in their order, and then `done`.
 */
export function nusantaraSteps(ctx: QuarterCtx): {
  steps: readonly (readonly [name: string, run: () => void])[];
  done: () => Quarter3d;
} {
  const group = new THREE.Group();
  group.name = "nusantara-mini";
  const [ox, oz] = ctx.toWorld(X0, Y0).map((c) => c - 0.5) as [number, number];
  group.position.set(ox, 0, oz);
  const isCold = ctx.look.dormant > 0.5;
  const put = <O extends THREE.Object3D>(o: O, u: number, v: number, turn = 0, y = 0): O => {
    o.position.set(u, y, v);
    o.rotation.y = turn;
    group.add(o);
    return o;
  };
  const named = new Map<string, Thing>(NUSANTARA_MINI.things.map((t) => [t.id.split(".")[1]!, t]));
  const middle = (name: string): P2 => {
    const { x, y, w, h } = named.get(name)!;
    return [x - X0 + w / 2, y - Y0 + h / 2];
  };
  const seats: Quarter3d["seats"][number][] = [];
  const stood = new Map<string, Kit>();

  const flames: THREE.Mesh[] = [];
  // The rope over the rice, from its post to the scarecrow.
  const [rx, rz] = middle("tali");
  const [[sx, sz], up] = [water.SCARECROW.at, water.SCARECROW.up];
  const along = (t: number): V3 => [
    rx + (sx - rx) * t,
    0.86 + up * t - 0.16 * Math.sin(t * Math.PI),
    rz + (sz - rz) * t,
  ];

  /** The things of a region, each on its own tiles, with the seats on them and the grass kept down under them. */
  const region = (names: readonly string[]) => {
    for (const name of names) {
      const t = named.get(name);
      if (!t) continue;
      const { x, y, w, h, high } = t;
      const [px, pz] = [ox + x - X0, oz + y - Y0];
      ctx.footprint(px, pz, px + w, pz + h);
      if (high > 1) ctx.shade(px + w / 2, pz + h / 2, Math.max(w, h) * 0.62);
      const seat = SEATS[name];
      if (seat)
        for (let ty = y; ty < y + h; ty++)
          for (let tx = x; tx < x + w; tx++) seats.push({ at: ctx.toWorld(tx, ty), ...seat });
      const still = STILL[name];
      if (!still) continue;
      const model = put(still.make(isCold), ...(still.at ?? middle(name)), still.turn);
      model.name = name;
      stood.set(name, model);
    }
  };
  const whole = (make: () => Kit) => {
    const m = make();
    m.name = make.name;
    group.add(m);
  };
  /** What a region has beside its things. */
  const beside: Record<string, () => void> = {
    edge: () => {
      // Torches on the gate's plinth, two to the street and two within.
      for (const u of [0.24, 1.76])
        for (const v of [11.2, 14.8]) {
          const { model, flame } = yard.obor(0.86);
          put(model, u, v, 0, 0.42);
          flames.push(flame);
        }
      whole(paving);
    },
    hall: () => {
      for (const [u0, v0, u1, v1] of FLOORS) ctx.footprint(ox + u0, oz + v0, ox + u1, oz + v1);
      for (const { make, at, turn } of OVER_WATER) put(make(), ...at, turn).name = make.name;
    },
    kitchen: () => {
      // Bulbs from the warung over the yard to the guard post.
      const wires = new Kit();
      yard.bulbs(wires, [2.98, 1.8, 20.1], [9.3, 2.05, 23.1], 9);
      yard.bulbs(wires, [2.98, 1.8, 23.9], [9.3, 2.05, 23.2], 9);
      group.add(wires);
      if (isCold) {
        put(yard.heater(), 4.5, 23.4);
        put(yard.orangSalju(), 3.6, 14.9, 0.6);
      }
    },
    rice: () => {
      whole(water.sawah);
      put(yard.scarecrow(up, isCold), sx, sz, 0.5);
      const rope = new Kit();
      rope.box([0.07, 0.92, 0.07], "#9c8244", [rx, 0, rz]);
      yard.wire(
        rope,
        Array.from({ length: 5 }, (_, i) => along(i / 4)),
      );
      group.add(rope);
      CORNERS.forEach(([u, v], i) => void put(plants.semak(2 + i * 3, isCold), u, v));
      for (const [u, v, size] of FLOWERS) put(plants.kembangSepatu(Math.round(u * 31 + v * 7), size), u, v);
    },
  };
  const steps = Object.entries(REGIONS).map(([name, names]) => {
    const run = () => {
      region(names);
      beside[name]?.();
    };
    return [name, run] as const;
  });
  let uses: NusantaraUses | null = null;
  steps.push(["islands", () => whole(water.archipelago)], ["moving", () => (uses = moving())]);

  function moving(): NusantaraUses {
    /** Something that moves, in the frame of the thing it belongs to. */
    const on = <O extends THREE.Object3D>(name: string, o: O, [x, y, z]: V3): O => {
      const base = stood.get(name)!;
      base.updateMatrix();
      const at = new THREE.Vector3(x, y, z).applyMatrix4(base.matrix);
      return put(o, at.x, at.z, base.rotation.y, at.y);
    };
    const spot = (name: string, at: V3): V3 => {
      const base = stood.get(name)!;
      base.updateMatrix();
      return new THREE.Vector3(...at).applyMatrix4(base.matrix).toArray();
    };
    const [bars, kettles, shakers] = [
      new music.StruckSet("bar", 14),
      new music.StruckSet("kettle", 13),
      new music.StruckSet("angklung", 8),
    ];
    group.add(bars.mesh, kettles.mesh, shakers.mesh);
    const stand = (name: string, { frame, struck }: music.Played, set: music.StruckSet, turn = 0): number =>
      set.add(put(frame, ...middle(name), turn), struck);
    const gong = music.gongStand();
    const frame = put(gong.frame, ...middle("gong"));
    for (const g of gong.gongs) put(g, frame.position.x + g.position.x, frame.position.z, 0, g.position.y);
    const racks = [music.angklung(true), music.angklung(false)];
    for (const { frame: f, struck } of racks) music.ribbons(f, struck);
    const first: Live["first"] = {
      demung: stand("demung", music.saron(1), bars),
      saron: stand("saron", music.saron(0.8), bars),
      bonang: stand("bonang", music.bonang(), kettles, EAST),
      kenong: stand("kenong", music.kenong(), kettles),
      "angklung-1": stand("angklung-1", racks[0]!, shakers, EAST),
      "angklung-2": stand("angklung-2", racks[1]!, shakers, EAST),
    };
    const kendang = put(music.kendang(), ...middle("kendang"), NORTH);
    const bell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.05, 0),
      new Kit().ball(0.05, "#d3a050").material,
    );
    bell.userData.live = bell.userData.plain = true;
    const cloth = yard.cloth(painted(yard.batikPaint("plain")));
    const dipped = cloth.children[0] as THREE.Mesh;
    dipped.userData.live = true;
    on("batik", cloth, yard.DIPPED);

    const lanterns: Live["lanterns"] = [
      ...["lantern-w1", "lantern-w2"].map((n) => ({
        at: spot(n, [0, yard.PAPER_Y, 0]),
        size: 1,
        isMinded: false,
      })),
      ...water.BRIDGE_LANTERNS.map(([x, y, z]) => ({
        at: [13 + x, y + LOW, 18.5 + z] as V3,
        size: SMALL,
        isMinded: true,
      })),
      ...[13.95, 12.05].map((v) => ({
        at: [18.95, 0.44 + LOW - 0.36, v] as V3,
        size: SMALL,
        isMinded: true,
      })),
      ...["lantern-n2", "lantern-n1"].map((n) => ({
        at: spot(n, [0, yard.PAPER_Y, 0]),
        size: 1,
        isMinded: false,
      })),
    ];
    // The small ones stand on the bridges' own posts.
    for (const { at, size } of lanterns)
      if (size === SMALL)
        put(yard.damarKurung(), at[0], at[2], 0, at[1] - yard.PAPER_Y * SMALL).scale.setScalar(SMALL);

    const waterY = isLean() ? 0.03 : WATER_LEVEL;
    const [kx, kz] = middle("krupuk");
    return new NusantaraUses({
      group,
      gongs: gong.gongs,
      bars,
      kettles,
      shakers,
      first,
      kendang,
      kentongan: on("kentongan", yard.kentongan(), yard.LOG),
      pestle: on("lesung", yard.pestle(), yard.PESTLE),
      angkot: put(yard.angkot(), ...middle("angkot"), NORTH),
      bowl: on("bakso", yard.bowl(), yard.BOWL),
      bell: on("becak", bell, yard.BELL),
      dipped,
      lanterns,
      tins: [1, 2, 3, 4, 5].map((i): V3 => {
        const [x, y, z] = along(i / 6);
        return [x, y - 0.08, z];
      }),
      flags: [11.5, 14.5].map((u): V3 => [u, 3.3, 0.5]),
      flames,
      from: {
        coals: spot("sate", yard.COALS),
        krupuk: [kx, 0.85, kz],
        pot: spot("bakso", [0.2, 0.92, 0]),
        paddle: spot("jukung", [-0.25, 0.05, 0.1]),
        vat: spot("vat", [-0.16, 0.5, -0.1]),
        trough: spot("lesung", yard.PESTLE),
        reel: spot("layangan", [0.1, 0.44, 0]),
        screen: spot("kelir", [0, yard.KELIR.y, 0.04]),
      },
      waterY,
    });
  }

  return {
    steps,
    done: () => {
      leaveOutUndersides(group);
      return { group, seats, update: (f) => uses?.update(f), dispose: () => uses?.dispose() };
    },
  };
}

export const nusantaraMini3d: BuildQuarter = (ctx) => {
  const { steps, done } = nusantaraSteps(ctx);
  for (const [, run] of steps) run();
  return done();
};
/** The bridges' lanterns: how much smaller, and how far over the deck their paper begins. */
const SMALL = 0.72;
const LOW = 0.74;

/** Every thing this file draws, for the test that none in the data is forgotten. */
export const DRAWN: readonly string[] = Object.values(REGIONS).flat();
