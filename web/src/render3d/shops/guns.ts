/**
 * Arsenalet, the gun shop. From the street: a plank shed under a tin roof with an M4 the length of a car for a sign, a
 * wall of sandbags, a straw target, and at the side a hatch with the light on, where whoever is in the middle of a fight
 * buys without going in (`core/src/fps/hatch.ts`). Inside: five guns on a pegboard wall with their prices, five dummies
 * in camouflage, crates of nothing in particular, and Gerda.
 *
 * A static shell like Torvehallen's: E on a rack opens the Shop page. The guns are the shooter's own models.
 */
import { GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { CAMO_BASE } from "@tokenmaxxing/core/locker.ts";
import { SHOPKEEPERS } from "@tokenmaxxing/core/shopkeepers.ts";
import { GUN_WALL, SHOP_DISPLAY_CHAR, SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import { lookWith } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { buildCaseBox } from "../case-box3d.ts";
import { gunModel } from "../fps/guns3d.ts";
import { type Asset, light } from "../furniture/furniture.ts";
import { clad } from "../kit/cladding.ts";
import { Model, ticks, tint } from "../kit/kit.ts";
import { panel } from "../kit/panel.ts";
import type { Avatar } from "../people/avatar.ts";
import { avatarFor } from "../people/gear3d.ts";
import { exitDoorway } from "../rooms/exits3d.ts";
import { Room } from "../rooms/room.ts";
import { nightGlow } from "../town/props.ts";
import type { ShopItem, ShopSpec } from "./furniture.ts";

const PLANK = "#66734a";
const PLANK_D = "#4a5436";
const TIN = "#7d868c";
const TIN_D = "#5c656c";
const BAG = "#c2a878";
const BAG_D = "#a78f62";
const AMBER = "#f0a93c";
const STEEL = "#3b424d";
const INK = "#23262e";
const WOOD = "#a57b4e";
const WOOD_D = "#6b4a2d";
const PEG = "#b98d5c";
const LIT = "#ffe2a4";

const W = SHOPS.guns.w;
const D = SHOPS.guns.d;

/** One of the shooter's guns as a thing on a wall: `long` tiles from end to end, its muzzle to the right. */
function mounted(id: GunId, long: number): THREE.Object3D {
  const { root } = gunModel(id);
  // It hangs still here, so the room's batches take it in.
  delete root.userData.live;
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  root.position.sub(middle);
  holder.add(root);
  holder.rotation.y = Math.PI / 2;
  const out = new THREE.Group();
  out.add(holder);
  out.scale.setScalar(long / size.z);
  return out;
}

/** Painted letters on a board. */
function board(w: number, h: number, text: string, ink: string, back: string, lit = false) {
  return panel(
    w,
    h,
    (g, cw, ch) => {
      g.fillStyle = back;
      g.fillRect(0, 0, cw, ch);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 ${Math.round(ch * 0.66)}px ui-monospace, Menlo, monospace`;
      g.fillStyle = ink;
      g.fillText(text, cw / 2, ch * 0.54, cw * 0.92);
    },
    { px: 110, lit, smooth: true, frame: INK },
  );
}

/** Sandbags laid like bricks: `n` along, `rows` up. */
function sandbags(m: Model, x: number, z: number, n: number, rows: number): void {
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n - (r % 2); i++) {
      const bag = m.box(
        [0.4, 0.16, 0.24],
        (i + r) % 3 ? BAG : BAG_D,
        [x + (i + (r % 2) / 2) * 0.41, r * 0.145, z + ((i * 7 + r) % 3) * 0.012],
        0.06,
      );
      bag.rotation.y = (((i * 5 + r * 3) % 4) - 1.5) * 0.03;
    }
}

/** An ammunition crate with rope handles and a stencil that says what everybody hopes is not in it. */
function crate(words: string): Model {
  const m = new Model();
  m.box([0.8, 0.44, 0.56], clad(PLANK, "boards"), [0, 0, 0], 0.015);
  for (const y of [0.02, 0.36]) m.box([0.84, 0.06, 0.6], PLANK_D, [0, y, 0], 0.01);
  for (const s of [-1, 1]) m.box([0.03, 0.05, 0.22], BAG, [s * 0.42, 0.24, 0], 0.01);
  const text = board(0.6, 0.15, words, "#f6e7c4", PLANK_D);
  text.position.set(0, 0.15, 0.285);
  m.add(text);
  return m;
}

/** Straw, three rings and a few holes, on two legs. */
function target(): Model {
  const m = new Model();
  for (const s of [-1, 1]) {
    const leg = m.box([0.05, 1, 0.05], WOOD_D, [s * 0.24, 0, -0.06], 0.008);
    leg.rotation.x = 0.12;
  }
  m.box([0.78, 0.78, 0.12], "#d8b865", [0, 0.42, 0], 0.03);
  for (const [size, color] of [
    [0.66, "#f4efe4"],
    [0.46, "#c8483f"],
    [0.26, "#f4efe4"],
    [0.1, "#c8483f"],
  ] as const) {
    const depth = 0.13 + (0.66 - size) * 0.03;
    m.box([size, size, depth], color, [0, 0.81 - size / 2, 0], 0.004);
  }
  for (const [x, y] of [
    [0.1, 0.95],
    [-0.16, 0.7],
    [0.24, 0.62],
  ] as const)
    m.box([0.03, 0.03, 0.15], INK, [x, y, 0.004], 0.002);
  return m;
}

/** From the street: five tiles by four, the door in the middle of the front, facing +z. */
function exterior(): Model {
  const m = new Model();
  m.name = "building:guns";
  const [w, d, h] = [4.9, 3.6, 2.1];
  m.box([w + 0.2, 0.14, d + 0.2], "#8d857c", [0, 0, -d / 2], 0.02);
  m.box([w, h - 0.14, d], clad(PLANK, "boards"), [0, 0.14, -d / 2], 0.02);
  for (const x of [-2.42, 2.42]) m.box([0.12, h - 0.14, 0.08], PLANK_D, [x, 0.14, 0.02], 0.01);
  m.box([w + 0.04, 0.1, 0.06], PLANK_D, [0, h - 0.12, 0.02], 0.01);
  // A tin roof, low at the back: one sheet with its ribs.
  const roof = m.part([0, h + 0.16, -d / 2]);
  roof.rotation.x = -0.1;
  roof.box([w + 0.5, 0.07, d + 0.5], TIN, [0, 0, 0], 0.01);
  for (let i = 0; i < 13; i++)
    roof.box([0.07, 0.04, d + 0.52], i % 2 ? TIN : TIN_D, [-w / 2 - 0.12 + i * 0.428, 0.06, 0], 0.008);
  // The sign: the name on the front, and on the roof what it is about.
  const name = board(2.9, 0.42, "ARSENALET", AMBER, INK, true);
  name.position.set(0, h + 0.02, 0.2);
  m.add(name);
  for (const x of [-1.1, 1.1]) m.box([0.08, 0.95, 0.08], STEEL, [x, h + 0.1, -0.5], 0.01);
  const sign = mounted("m4", 3.3);
  sign.position.set(0, h + 1.42, -0.5);
  sign.rotation.z = 0.06;
  m.add(sign);

  // The door: steel, a slot to look out of, light under it.
  m.box([1.3, 1.62, 0.1], INK, [0, 0.14, 0.01], 0.01);
  m.box([1.12, 1.5, 0.08], "#6d7880", [0, 0.14, 0.05], 0.01);
  for (const y of [0.36, 0.9, 1.42]) m.box([1.06, 0.05, 0.1], TIN_D, [0, y, 0.05], 0.006);
  const slot = m.box([0.44, 0.09, 0.02], LIT, [0, 1.22, 0.095], 0.004);
  nightGlow(slot, "#ffd592");
  m.ball(0.04, AMBER, [0.42, 0.82, 0.12], [1, 1, 1], 6);
  m.box([1.5, 0.1, 0.46], "#8d857c", [0, 0, 0.24], 0.02);

  // Left: a barred window with a gun to dream about.
  m.box([1.34, 0.94, 0.07], INK, [-1.62, 0.62, 0], 0.01);
  const pane = m.box([1.2, 0.8, 0.05], LIT, [-1.62, 0.69, 0.02], 0.004);
  nightGlow(pane, "#ffd592");
  const shown = mounted("sniper", 1.05);
  shown.position.set(-1.62, 1.1, 0.09);
  m.add(shown);
  for (let i = 0; i < 6; i++) m.box([0.03, 0.82, 0.03], STEEL, [-2.14 + i * 0.208, 0.68, 0.12], 0.004);

  // Right: the hatch, its shutter propped open, a counter to lean on, and the light on for whoever is in a hurry.
  m.box([1.5, 1.02, 0.06], INK, [1.62, 0.72, 0], 0.01);
  const inside = m.box([1.36, 0.88, 0.04], LIT, [1.62, 0.79, 0.02], 0.004);
  nightGlow(inside, "#ffcf7a");
  for (const [id, x, y] of [
    ["smg", 1.28, 1.36],
    ["revolver", 1.98, 1.4],
    ["shotgun", 1.62, 1.12],
  ] as const) {
    const gun = mounted(id, id === "shotgun" ? 0.95 : 0.42);
    gun.position.set(x, y, 0.08);
    m.add(gun);
  }
  m.box([1.6, 0.07, 0.42], clad(WOOD, "boards"), [1.62, 0.76, 0.18], 0.01);
  m.box([1.6, 0.05, 0.44], WOOD_D, [1.62, 0.71, 0.18], 0.01);
  const shutter = m.box([1.56, 0.05, 0.72], clad(PLANK, "boards"), [0, 0, 0], 0.01);
  shutter.position.set(1.62, 1.84, 0.36);
  shutter.rotation.x = -0.24;
  for (const s of [-1, 1]) {
    const prop = m.box([0.03, 0.62, 0.03], STEEL, [0, 0, 0], 0.004);
    prop.position.set(1.62 + s * 0.7, 1.55, 0.36);
    prop.rotation.x = 0.85;
  }
  const buy = board(0.62, 0.2, "BUY", INK, AMBER, true);
  buy.position.set(1.62, 0.42, 0.06);
  m.add(buy);

  sandbags(m, -2.35, 0.42, 5, 3);
  const straw = target();
  straw.position.set(2.75, 0, -0.75);
  straw.rotation.y = 0.5;
  m.add(straw);
  const box = crate("NOT BUGS");
  box.position.set(-2.95, 0, -0.6);
  box.rotation.y = Math.PI / 2 - 0.12;
  m.add(box);
  light(m, [1.6, 1.5, 0.9], "#ffcf7a", 2, 5);
  return m;
}

/** Two tiles of the wall: pegboard, a lamp, the gun, and under it what it costs. */
function gunBay(id: GunId): Model {
  const m = new Model();
  const z = -0.42;
  m.box([1.94, 1.36, 0.06], clad(PEG, "boards"), [0, 0.72, z], 0.01);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 5; j++)
      m.box([0.03, 0.03, 0.01], tint(PEG, -0.3), [-0.84 + i * 0.21, 0.86 + j * 0.24, z + 0.032], 0.002);
  m.box([1.98, 0.06, 0.1], WOOD_D, [0, 2.06, z], 0.01);
  const strip = m.box([1.5, 0.03, 0.08], LIT, [0, 2.02, z + 0.08], 0.004);
  strip.castShadow = false;
  nightGlow(strip, "#ffffff");
  const gun = mounted(id, id === "revolver" ? 1.05 : id === "smg" ? 1.3 : 1.72);
  gun.position.set(0, 1.42, z + 0.13);
  m.add(gun);
  for (const x of [-0.42, 0.42]) m.box([0.05, 0.05, 0.14], STEEL, [x, 1.28, z + 0.08], 0.006);
  // The drawers under it, and the price on them.
  m.box([1.94, 0.66, 0.74], clad(WOOD, "boards"), [0, 0, -0.1], 0.015);
  m.box([1.98, 0.05, 0.78], WOOD_D, [0, 0.66, -0.1], 0.01);
  for (const x of [-0.48, 0.48]) {
    m.box([0.86, 0.24, 0.02], tint(WOOD, 0.08), [x, 0.08, 0.275], 0.006);
    m.box([0.2, 0.03, 0.04], STEEL, [x, 0.19, 0.29], 0.006);
  }
  const price = board(0.86, 0.22, `${GUNS[id].name} ${GUNS[id].price}`, INK, AMBER);
  price.position.set(0, 0.38, 0.3);
  m.add(price);
  return m;
}

/** A dummy in camouflage, on a round foot. */
function dummy(outfit: number, hat: number, glasses: number): Avatar {
  const a = avatarFor(lookWith({ style: 0, skin: 1, hair: 4, outfit, hat, glasses }));
  a.expression = "sleep";
  return a;
}

/** The counter: planks and steel, a till, a mat, and a bell nobody rings twice. */
function counter(w: number): Model {
  const m = new Model();
  m.box([w - 0.04, 0.88, 0.7], clad(PLANK, "boards"), [0, 0, 0], 0.02);
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) m.box([0.12, 0.9, 0.74], STEEL, [x, 0, 0], 0.01);
  m.box([w + 0.08, 0.06, 0.84], "#6d7880", [0, 0.88, 0], 0.01);
  const till = m.part([-1.9, 0.94, -0.05]);
  till.box([0.44, 0.2, 0.36], STEEL, [0, 0, 0], 0.02);
  const screen = till.box([0.32, 0.12, 0.02], "#ffcf7a", [0, 0.2, 0.02], 0.004);
  screen.rotation.x = -0.4;
  nightGlow(screen, "#fff0c8");
  m.box([1.3, 0.015, 0.5], "#3d4a33", [0.2, 0.94, 0.02], 0.004);
  const gun = mounted("pistol", 0.42);
  gun.rotation.x = -Math.PI / 2;
  gun.position.set(0.1, 0.99, 0.02);
  m.add(gun);
  const free = board(0.44, 0.14, "FREE", "#f6e7c4", "#4f6a35");
  free.position.set(0.62, 1.03, 0.1);
  free.rotation.x = -0.5;
  m.add(free);
  m.cyl(0.07, 0.04, AMBER, [1.7, 0.94, 0.12], 0.05, 10);
  light(m, [0, 1.9, 0.2], "#ffe2a8", 1, 5);
  return m;
}

/** Steel, an amber edge, a sign, and the case itself where everybody walks into it. */
function casePlinth(): Model {
  const m = new Model();
  m.box([1.7, 0.34, 0.84], STEEL, [0, 0, 0], 0.02);
  m.box([1.74, 0.05, 0.88], AMBER, [0, 0.34, 0], 0.01);
  m.box([1.5, 0.03, 0.7], INK, [0, 0.38, 0], 0.008);
  const box = buildCaseBox(false, "ship-it");
  box.position.set(0, 0.41, 0);
  box.rotation.y = 0.16;
  box.scale.setScalar(1.12);
  m.add(box);
  const sign = board(1.1, 0.2, "PAINT 75", INK, AMBER);
  sign.position.set(0, 0.17, 0.43);
  m.add(sign);
  light(m, [0, 1.9, 0.5], "#ffe2a8", 1.4, 4);
  return m;
}

const asset = (id: string, name: string, w: number, d: number, build: () => Model): Asset => ({
  id,
  name,
  price: 0,
  w,
  d,
  build,
});

function buildInterior(): ReturnType<ShopSpec["buildInterior"]> {
  const room = new Room(W, D, { floor: "#8f8a80", wall: "#6f7658", stripe: "#5d6449", bare: true });
  const { rows } = SHOPS.guns;
  const rack = SHOP_DISPLAY_CHAR.guns;

  // The wall: a bay to every two tiles of rack, in the order the plan has them.
  const wall = rows[2]!;
  const bays = [...wall].flatMap((ch, x) => (ch === rack ? [x] : []));
  for (const [i, id] of GUN_WALL.entries())
    room.place(
      asset(`guns:bay-${id}`, GUNS[id].name, 2, 1, () => gunBay(id)),
      bays[i * 2]! - 1,
      0,
    );

  // Down the sides: a dummy to a rack, each in a pattern of its own.
  const stands = SHOPS.guns.displays.filter(([, , tab]) => tab === "camo");
  const wears: [outfit: number, hat: number, glasses: number][] = [
    [0, CAMO_BASE, 0],
    [3, CAMO_BASE + 1, CAMO_BASE],
    [1, 0, 0],
    [4, CAMO_BASE + 1, 0],
    [2, 0, CAMO_BASE],
    [0, CAMO_BASE + 1, CAMO_BASE],
  ];
  const dummies: Avatar[] = [];
  for (const [i, [x, y]] of stands.entries()) {
    const [outfit, hat, glasses] = wears[i % wears.length]!;
    const a = dummy(CAMO_BASE + outfit, hat, glasses);
    a.root.position.set(x - 0.5, 0.12, y - 1.5);
    a.root.rotation.y = x < W / 2 ? Math.PI / 2 : -Math.PI / 2;
    room.group.add(a.root);
    dummies.push(a);
    room.place(
      asset(`guns:foot-${x}-${y}`, "Dummy", 1, 1, () => {
        const foot = new Model();
        foot.cyl(0.4, 0.1, STEEL, [0, 0, 0], 0.4, 14);
        foot.cyl(0.42, 0.03, AMBER, [0, 0, 0], 0.42, 14);
        return foot;
      }),
      x - 1,
      y - 2,
    );
  }

  // The case of paint, on a plinth with a lamp of its own, over its two tiles.
  const [caseAt] = SHOPS.guns.displays.filter(([, , tab]) => tab === "case");
  if (caseAt) room.place(asset("guns:case", "Ship It case", 2, 1, casePlinth), caseAt[0] - 1, caseAt[1] - 2);

  // Everything else on the plan: the counter, and crates.
  const words = ["NOT BUGS", "3 AM CALLS", "SEMICOLONS", "TABS", "SPACES", "EDGE CASES", "HOTFIXES"];
  let n = 0;
  for (const [y, row] of rows.entries())
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "¢" && row[x - 1] !== "¢") {
        let long = 0;
        while (row[x + long] === "¢") long++;
        room.place(
          asset("guns:counter", "Counter", long, 1, () => counter(long)),
          x - 1,
          y - 2,
        );
      }
      if (row[x] !== "‡") continue;
      const what = words[n++ % words.length]!;
      room.place(
        asset(`guns:crate-${x}-${y}`, "Crate", 1, 1, () => {
          const m = crate(what);
          if (n % 3 === 0) {
            const top = crate(words[(n + 2) % words.length]!);
            top.position.set(0.04, 0.44, -0.02);
            top.rotation.y = 0.18;
            top.scale.setScalar(0.86);
            m.add(top);
          }
          return m;
        }),
        x - 1,
        y - 2,
      );
    }
  room.hang(board(3.4, 0.4, "ARSENALET", AMBER, INK, true), W / 2, 2.3);

  const [kx, kz] = SHOPS.guns.keeper;
  const keeper = avatarFor(SHOPKEEPERS.find((k) => k.name === SHOPS.guns.keeperName)!.look);
  keeper.root.position.set(kx - 0.5, 0.02, kz - 1.6);
  room.group.add(keeper.root);

  const [dx, dz] = SHOPS.guns.door;
  const door = exitDoorway({ outside: true, wall: "#6f7658", leaf: "#6d7880" });
  door.position.set(dx - 0.5, 0, D + 0.5);
  door.rotation.y = Math.PI;
  room.group.add(door);
  const lamps = new Model();
  light(lamps, [W * 0.28, 2.2, 3.6], "#ffe2a8", 1.1, 8);
  light(lamps, [W * 0.72, 2.2, 3.6], "#ffe2a8", 1.1, 8);
  room.group.add(lamps);

  let last = 0;
  ticks.push((t) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    keeper.update(dt, t);
    for (const a of dummies) a.update(dt, 0);
  });

  const [cx, cz] = SHOPS.guns.counter;
  return { room, displays: [], shopkeeper: keeper, counter: [cx - 1, cz - 2], door: [dx - 1, dz - 2] };
}

const NO_ITEMS: ShopItem[] = [];

export const SHOP_GUNS: ShopSpec = {
  id: "guns",
  name: "Arsenalet",
  sign: "ARSENALET",
  items: NO_ITEMS,
  exterior,
  footprint: { w: 5, d: 4 },
  buildInterior,
};
