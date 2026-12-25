/**
 * The raid dungeon and its cast, in 3D: the dais, torches, war desks, the boss HP terminal and the doors; the
 * bosses (with a hit flash, HP bar and death); the raid's loot; the trophies and the shelf that holds them.
 * The 2D pixel grids are extruded (`voxels`), so each model is the same art, given depth.
 */
import { LOOT } from "@tokenmaxxing/core/loot.ts";
import { BOSSES } from "@tokenmaxxing/core/raid.ts";
import { SHELF_SLOTS, TROPHIES } from "@tokenmaxxing/core/trophies.ts";
import * as THREE from "three";
import { LOOT_GLASSES, LOOT_HATS, LOOT_OUTFITS } from "../../art/loot.ts";
import { C } from "../../art/palette.ts";
import type { Palette } from "../../art/pixels.ts";
import { TROPHY_ART } from "../../art/trophy-art.ts";
import { disposeObject } from "../engine/dispose.ts";
import { type Asset, light } from "../furniture/furniture.ts";
import { fireCard } from "../kit/fire.ts";
import {
  canvasTexture,
  geometryDetail,
  glass,
  glow,
  liveModel,
  Model,
  ticks,
  tint,
  toon,
  type V3,
} from "../kit/kit.ts";
import { petFrom2D } from "../pets/pets3d.ts";
import { buildStairs } from "../rooms/exits3d.ts";
import { buildBoss, buildTrophy, flash, type Sculpt } from "./bossvox.ts";

// MARK: Dungeon colours (web/src/art/tiles.ts)

const STONE = {
  floor: "#2f2b3a",
  floorDark: "#24212d",
  floorLight: "#3b3647",
  dais: "#4a4459",
  daisDark: "#2a2633",
  daisLight: "#5d5670",
  rune: "#b98cff",
  wall: "#3a3446",
  wallDark: "#2a2533",
  wallTop: "#1c1924",
} as const;

const GOLD = "#f5c842";
const GOLD_DARK = "#c9971f";
const GOLD_LIGHT = "#fff1a8";

// MARK: Pixel grids to 3D

interface Cell {
  mesh: THREE.Mesh;
  ch: string;
  mat: THREE.Material;
}

interface Voxels {
  model: Model;
  cells: Cell[];
  /** Width and height in world units. */
  w: number;
  h: number;
}

interface VoxelOpts {
  /** Depth per colour key (default 0.2). */
  depth?: number | ((ch: string) => number);
  /** Keys that glow (eyes, flames, gems). */
  glows?: string;
  /** Rows start this far up (default 0). */
  y?: number;
  /** Flip left to right. */
  flip?: boolean;
  /** A key to colour as a ghost (translucent). */
  ghost?: boolean;
  /** A ghost drawn in dark opaque paint instead, so many of them can share a draw call (the game's shelf). */
  solidGhost?: boolean;
}

/**
 * Extrudes a string grid: each run of one colour in a row becomes one box, `px` a pixel. The model is
 * centred on x and z, its bottom row on y = 0, facing +z (the front of the grid).
 */
function voxels(rows: readonly string[], pal: Palette, px: number, opts: VoxelOpts = {}): Voxels {
  const m = new Model();
  const cells: Cell[] = [];
  const width = Math.max(...rows.map((r) => r.length));
  const H = rows.length;
  const depthOf = (ch: string) => (typeof opts.depth === "function" ? opts.depth(ch) : (opts.depth ?? 0.2));
  // A "." is empty space unless the palette gives it a colour.
  const isDrawn = (ch: string): boolean => pal[ch] !== undefined && !(ch === "." && !(ch in pal));

  if (opts.ghost && opts.solidGhost) {
    // One dark paint, so only the shape and depth matter: the biggest boxes that cover it, not one per colour.
    const paint = toon(tint("#14101c", -0.2));
    const grid = rows.map((row) => {
      const line = opts.flip ? [...row].reverse().join("") : row;
      return [...line].map((ch) => (isDrawn(ch) ? depthOf(ch) : null));
    });
    const used = grid.map((row) => row.map(() => false));
    grid.forEach((row, r) => {
      for (let x = 0; x < row.length; x++) {
        const d = row[x];
        if (d == null || used[r]![x]) continue;

        // The run of this depth along the row, then as many rows below as have the same run.
        let n = 1;
        while (x + n < row.length && row[x + n] === d && !used[r]![x + n]) n++;
        const runBelowMatches = (rr: number) =>
          Array.from({ length: n }, (_, i) => grid[rr]![x + i] === d && !used[rr]![x + i]).every(Boolean);
        let h = 1;
        while (r + h < grid.length && runBelowMatches(r + h)) h++;

        for (let dy = 0; dy < h; dy++) {
          for (let dx = 0; dx < n; dx++) used[r + dy]![x + dx] = true;
        }
        const mesh = m.box(
          [n * px, h * px, d],
          paint,
          [(x + n / 2 - width / 2) * px, (H - r - h / 2) * px + (opts.y ?? 0) - px / 2, 0],
          0,
        );
        cells.push({ mesh, ch: ".", mat: mesh.material as THREE.Material });
      }
    });
    return { model: m, cells, w: width * px, h: H * px };
  }

  // A ghost is glass; a glowing key is lit; anything else is toon-shaded paint.
  const paintOf = (ch: string, colour: string) => {
    if (opts.ghost) return glass(colour.startsWith("rgba") ? "#14101c" : colour, 0.35);
    if (opts.glows?.includes(ch)) return glow(colour);
    return toon(colour);
  };
  rows.forEach((row, r) => {
    const line = opts.flip ? [...row].reverse().join("") : row;
    let x = 0;
    while (x < line.length) {
      const ch = line[x]!;
      let n = 1;
      while (x + n < line.length && line[x + n] === ch) n++;
      const colour = pal[ch];
      if (colour !== undefined && isDrawn(ch)) {
        const d = depthOf(ch);
        const mesh = m.box(
          [n * px, px, d],
          paintOf(ch, colour),
          [(x + n / 2 - width / 2) * px, (H - 1 - r) * px + (opts.y ?? 0), 0],
          0,
        );
        cells.push({ mesh, ch, mat: mesh.material as THREE.Material });
      }
      x += n;
    }
  });
  return { model: m, cells, w: width * px, h: H * px };
}

/** Runs `fn` every frame while the model hangs in a scene. */
function tick(m: THREE.Object3D, fn: (t: number) => void): void {
  ticks.push((t) => {
    if (m.parent) fn(t);
  });
}

/** A few gold stars that come and go round `at`: a legendary's sparkle. */
function sparkle(m: Model, at: V3, color: string, n = 4, spread = 0.45): void {
  const stars = Array.from({ length: n }, () => m.box([0.04, 0.04, 0.04], glow(color), at, 0));
  tick(m, (t) => {
    stars.forEach((s, i) => {
      const k = (((t / 1.1 + i * 0.27) % 1) + 1) % 1;
      const a = i * 1.7 + Math.floor(t / 1.1 + i * 0.27) * 2.3;
      s.position.set(
        at[0] + Math.cos(a) * spread,
        at[1] + Math.sin(a * 1.3) * spread * 0.5 + k * 0.2,
        at[2] + Math.sin(a) * spread * 0.6,
      );
      s.scale.setScalar(k < 0.6 ? 1.6 - k * 2 : 0.001);
    });
  });
}

/** Turns a mesh group to face the camera about y, whatever turns its parents have. */
function billboard(group: THREE.Object3D, mesh: THREE.Mesh): void {
  const here = new THREE.Vector3();
  const q = new THREE.Quaternion();
  mesh.onBeforeRender = (_r, _s, camera) => {
    group.getWorldPosition(here);
    const yaw = Math.atan2(camera.position.x - here.x, camera.position.z - here.z);
    group.parent?.getWorldQuaternion(q);
    group.rotation.y = yaw - new THREE.Euler().setFromQuaternion(q, "YXZ").y;
  };
}

const compact = (n: number): string => {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
};

// MARK: Bosses

/** The index of a boss in `BOSSES`; an id the table does not have is the first boss. */
export const bossIndexOf = (bossId: string): number =>
  Math.max(
    0,
    BOSSES.findIndex((b) => b.id === bossId),
  );

const hpColour = (share: number): string => {
  if (share > 0.5) return "#72bf52";
  if (share > 0.2) return "#e9b73d";
  return "#e06c5f";
};

/** A boss on its dais: hovering, with its name and HP over it. `hit`, `kill` and `spawn` drive a fight. */
export class BossActor {
  readonly root = liveModel();
  private readonly body = new Model();
  private sc: Sculpt;
  private readonly plate: Model;
  private readonly plateTex: THREE.CanvasTexture;
  private readonly floats: { m: Model; at: number }[] = [];
  private readonly trophy: Model;
  private bossIndex: number;
  private now = 0;
  private hitAt = -10;
  private fellAt = -10;
  private arriveAt = -10;
  private attackAt = -10;
  private nextAttack = 5;
  private taunt = { text: "", at: -100 };
  private nextTaunt = 3;
  /** The real raid's words for the plate (a rung's name with its numeral, the week-over line), taunts and quiet. */
  private info: { name: string; emoji: string } | null = null;
  private banner: string | null = null;
  private taunts: readonly string[] | null = null;
  private quiet = false;
  private bar = true;
  private veil: THREE.Mesh | null = null;
  hp = 1;
  maxHp = 1;
  rung = 1;
  silhouette: boolean;
  /** The 2D constants: a hit flashes for 450 ms, a fall takes 1.6 s, an arrival 0.7 s. */
  static HURT = 0.45;
  static FALL = 1.6;
  static ARRIVE = 0.7;

  constructor(
    bossId = "rate-limit",
    opts: {
      silhouette?: boolean;
      hp?: number;
      maxHp?: number;
      rung?: number;
      taunts?: boolean;
      plate?: boolean;
    } = {},
  ) {
    this.silhouette = opts.silhouette ?? false;
    this.bossIndex = bossIndexOf(bossId);
    this.maxHp = opts.maxHp ?? 2e9;
    this.hp = opts.hp ?? this.maxHp * 0.8;
    this.rung = opts.rung ?? this.bossIndex + 1;
    this.root.add(this.body);
    this.root.cyl(0.85, 0.02, "#15121b", [0, 0, 0], 0.85, 24).castShadow = false;
    this.sc = buildBoss(this.bossId, this.silhouette);
    this.body.add(this.sc.root);
    this.trophy = new Model();
    this.trophy.add(bossTrophy());
    this.trophy.visible = false;
    this.root.add(this.trophy);

    this.plate = new Model();
    this.plate.position.y = this.sc.height + 0.55;
    this.plateTex = canvasTexture(320, 76, () => {}, true);
    const face = this.plate.plane(2.8, 0.665, glow("#fff", this.plateTex), [0, 0, 0]);
    this.plate.visible = opts.plate !== false;
    this.root.add(this.plate);
    billboard(this.plate, face);
    this.draw();
    if (opts.taunts === false) this.nextTaunt = Infinity;
    this.root.userData.boss = this;
    ticks.push((t) => this.update(t));
  }

  get bossId(): string {
    return BOSSES[this.bossIndex]!.id;
  }

  get boss(): (typeof BOSSES)[number] {
    return BOSSES[this.bossIndex]!;
  }

  get fallen(): boolean {
    return this.now - this.fellAt < 1e5 && this.fellAt > 0;
  }

  /**
   * The real raid's state, for the plate: its name and rung, HP, the line that replaces the title when the week is
   * over, and its own taunts. Nothing floats and nothing flashes; `flinch` is a hit.
   */
  setInfo(o: {
    name: string;
    emoji: string;
    rung: number;
    hp: number;
    maxHp: number;
    banner?: string | null;
    taunts?: readonly string[];
    bar?: boolean;
  }): void {
    const same =
      this.info?.name === o.name &&
      this.info.emoji === o.emoji &&
      this.rung === o.rung &&
      this.hp === o.hp &&
      this.maxHp === o.maxHp &&
      this.banner === (o.banner ?? null) &&
      this.bar === (o.bar ?? true);
    this.info = { name: o.name, emoji: o.emoji };
    this.rung = o.rung;
    this.hp = o.hp;
    this.maxHp = o.maxHp;
    this.banner = o.banner ?? null;
    this.bar = o.bar ?? true;
    this.taunts = o.taunts ?? null;
    if (!same) this.draw();
  }

  /** Week over, or nobody fighting: no taunts, and a dark veil over the boss. */
  setQuiet(on: boolean): void {
    if (on === this.quiet) return;
    this.quiet = on;
    if (on && !this.veil) {
      this.veil = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 14, 10),
        new THREE.MeshBasicMaterial({ color: "#0b0912", transparent: true, opacity: 0.5, depthWrite: false }),
      );
      this.veil.scale.set(1, 1.15, 0.9);
      this.veil.userData.nopick = true;
      this.veil.castShadow = false;
      this.root.add(this.veil);
    }
    if (this.veil) {
      this.veil.visible = on;
      this.veil.position.y = this.sc.height * 0.5;
    }
  }

  /** A hit that landed: the boss flashes and shakes, and `text` floats off it (`gold` for the viewer's own). */
  flinch(text?: string, gold = false): void {
    // The killing blow's numbers float over the falling boss.
    if (text) this.float(text, gold ? "#ffd35c" : "#ff8a7a");
    if (!this.fallen) this.hitAt = this.now;
  }

  /** A real hit: the boss flashes white, shakes, and `dmg` floats off it. */
  hit(dmg = 0): void {
    if (this.fallen) return;
    this.hitAt = this.now;
    if (dmg > 0) {
      this.hp = Math.max(0, this.hp - dmg);
      this.float(`-${compact(dmg)}`);
      this.draw();
    }
  }

  /** The boss falls: it slumps, shrinks away, and the town's trophy rises where it stood. */
  kill(): void {
    if (this.fallen) return;
    this.hp = 0;
    // `fallen` needs a positive fall time, so a fall at clock 0 is stored as 0.001.
    this.fellAt = this.now || 0.001;
    this.trophy.visible = true;
    this.draw();
  }

  /** The next rung's boss drops onto the dais (a new `bossId` or the same one again). */
  spawn(bossId: string, rung: number, maxHp: number): void {
    this.bossIndex = bossIndexOf(bossId);
    this.rung = rung;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.fellAt = -10;
    this.arriveAt = this.now;
    this.trophy.visible = false;
    this.body.remove(this.sc.root);
    // Out of its white flash first, or its own materials would be missed.
    this.flash(false);
    disposeObject(this.sc.root);
    this.sc = buildBoss(this.bossId, this.silhouette);
    this.body.add(this.sc.root);
    this.plate.position.y = this.sc.height + 0.55;
    this.body.scale.set(1, 1, 1);
    this.body.rotation.z = 0;
    this.nextAttack = this.now + 3;
    this.draw();
  }

  say(text: string): void {
    this.taunt = { text, at: this.now };
    this.draw();
  }

  /** HP left, 0 to 1. */
  get share(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  private float(text: string, colour = "#ff8a7a"): void {
    const tex = canvasTexture(
      128,
      40,
      (g) => {
        g.fillStyle = "#2b2433";
        g.beginPath();
        g.roundRect(2, 2, 124, 36, 12);
        g.fill();
        g.font = "800 24px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = colour;
        g.fillText(text, 64, 21);
      },
      true,
    );
    const m = new Model();
    const face = m.plane(0.9, 0.28, glow("#fff", tex));
    billboard(m, face);
    m.position.set((Math.random() - 0.5) * 0.9, 1.4, 0.3);
    this.root.add(m);
    this.floats.push({ m, at: this.now });
  }

  private draw(): void {
    const g = (this.plateTex.image as HTMLCanvasElement).getContext("2d")!;
    const W = 320;
    g.clearRect(0, 0, W, 76);
    const fell = this.fallen;
    const talking = !this.quiet && this.now - this.taunt.at < 4.5 && this.taunt.text;
    const who = this.info ?? this.boss;
    g.fillStyle = "rgba(20, 24, 34, 0.94)";
    g.beginPath();
    g.roundRect(0, 0, W, 76, 14);
    g.fill();
    g.font = "800 22px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = fell || this.banner ? GOLD : "#ffd35c";
    // Later lines win: the fall over the banner, the banner over a taunt, and a taunt over the name.
    let title = `${who.emoji} ${who.name} · Rung ${this.rung}`;
    if (talking) title = `“${this.taunt.text}”`;
    if (this.banner) title = this.banner;
    if (fell) title = `🏆 ${who.name} fell!`;
    g.fillText(title, W / 2, 22, W - 16);
    if (this.bar) {
      g.fillStyle = "#5b1f1a";
      g.fillRect(16, 44, W - 32, 18);
      const share = fell ? 0 : this.share;
      g.fillStyle = hpColour(share);
      g.fillRect(16, 44, Math.max(0, (W - 32) * share), 18);
      g.font = "700 15px system-ui, sans-serif";
      g.fillStyle = "#ffffff";
      g.fillText(fell ? "0 HP" : `${compact(this.hp)} / ${compact(this.maxHp)}`, W / 2, 54);
    }
    this.plateTex.needsUpdate = true;
  }

  private flash(on: boolean): void {
    flash(this.sc.root, on);
  }

  private update(t: number): void {
    if (!this.root.parent) return;
    this.now = t;
    const hurt = t - this.hitAt < BossActor.HURT && !this.fallen;
    // The hit flash blinks white every 70 ms while the hit lasts.
    this.flash(hurt && Math.floor(t / 0.07) % 2 === 0);
    const bob = this.fallen ? 0 : Math.sin(t * 2.4) * 0.03;
    let y = 0.1 + bob;
    const arrive = Math.min(1, Math.max(0, (t - this.arriveAt) / BossActor.ARRIVE));
    y += (1 - arrive) ** 2 * 3;
    let fall = 0;
    this.body.scale.set(1, 1, 1);
    if (this.fallen) {
      const u = (t - this.fellAt) / BossActor.FALL;
      fall = Math.min(1, u * 1.6);
      if (u > 1) this.body.scale.setScalar(Math.max(0.001, 1 - (u - 1) * 2));
      y = 0.02;
      this.trophy.position.set(1.15, 0.04 + Math.min(1, u * 3) * 0.35, 0.3);
      this.trophy.rotation.y = t * 1.2;
    }
    if (!this.fallen && t >= this.nextAttack && arrive >= 1) {
      this.attackAt = t;
      this.nextAttack = t + 6 + Math.random() * 4;
    }
    const attack = t - this.attackAt < 1.6 ? (t - this.attackAt) / 1.6 : -1;
    const landing = arrive < 1 ? 0 : 1;
    this.sc.update({
      t,
      hurt: hurt ? 1 - (t - this.hitAt) / BossActor.HURT : 0,
      attack: attack * landing,
      fall,
    });
    this.body.rotation.z = 0;
    const shake = hurt ? 0.04 : 0;
    this.body.position.set((Math.random() - 0.5) * shake * 2, y, (Math.random() - 0.5) * shake * 2);
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]!;
      const k = (t - f.at) / 1.8;
      if (k >= 1) {
        this.root.remove(f.m);
        disposeObject(f.m);
        this.floats.splice(i, 1);
        continue;
      }
      f.m.position.y = 1.4 + k * 1.1;
      f.m.scale.setScalar(k > 0.7 ? Math.max(0.01, 1 - (k - 0.7) / 0.3) : 1);
    }
    if (t >= this.nextTaunt && !this.fallen && !this.quiet) {
      const taunts = this.taunts?.length ? this.taunts : this.boss.taunts;
      this.say(taunts[Math.floor(Math.random() * taunts.length)]!);
      this.nextTaunt = t + 25;
    }
    if (this.taunt.text && t - this.taunt.at > 4.5) {
      this.taunt.text = "";
      this.draw();
    }
  }
}

function bossTrophy(): Model {
  const m = new Model();
  m.add(buildTrophy());
  return m;
}

// MARK: Room props

function dais(): Model {
  const m = new Model();
  m.box([5, 0.12, 3], STONE.daisDark, [0, 0, 0], 0.02);
  m.box([4.7, 0.16, 2.7], STONE.dais, [0, 0.12, 0], 0.03);
  m.box([4.7, 0.025, 0.06], STONE.daisLight, [0, 0.275, 1.32], 0);
  // Runes on the front edge.
  const runes: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = glow(STONE.rune);
    runes.push(mat);
    m.box([0.22, 0.04, 0.02], mat, [-1.9 + i * 0.76, 0.18, 1.36], 0);
  }
  for (const sx of [-1, 1]) {
    m.box([0.16, 0.36, 0.16], STONE.daisLight, [sx * 2.2, 0.28, 1.2], 0.02);
    m.ball(0.07, glow(STONE.rune), [sx * 2.2, 0.7, 1.2]);
  }
  const base = new THREE.Color(STONE.rune);
  const dim = base.clone().multiplyScalar(0.45);
  tick(m, (t) =>
    runes.forEach((r, i) => {
      r.color.copy(dim).lerp(base, 0.5 + 0.5 * Math.sin(t * 2 + i * 0.9));
    }),
  );
  light(m, [0, 1.6, 0.4], STONE.rune, 5, 7);
  return m;
}

function torch(): Model {
  const m = new Model();
  // Bracket on the wall (the wall is behind, at z = 0).
  m.box([0.2, 0.34, 0.04], C.metal, [0, 1.05, 0.02], 0.01);
  m.cyl(0.03, 0.4, C.woodDark, [0, 1.1, 0.12], 0.03, 8).rotation.x = -0.25;
  m.cyl(0.05, 0.12, C.metal, [0, 1.5, 0.19], 0.09, 10);
  const outer = glow("#e9733d");
  const inner = glow("#ffd35c");
  const flame = m.ball(0.1, outer, [0, 1.7, 0.19], [1, 1.5, 1], 8);
  const core = m.ball(0.055, inner, [0, 1.66, 0.2], [1, 1.5, 1], 8);
  const tip = m.cyl(0.05, 0.14, outer, [0, 1.72, 0.19], 0.005, 8);
  if (geometryDetail()) {
    flame.visible = core.visible = tip.visible = false;
    const f = fireCard(0.38, 0.66, false);
    f.position.set(0, 1.55, 0.19);
    m.add(f);
  }
  const l = new THREE.PointLight("#ff9a4a", 7, 6.5, 1.5);
  l.position.set(0, 1.75, 0.5);
  l.userData.night = 7;
  m.add(l);
  tick(m, (t) => {
    const f = 0.85 + 0.15 * Math.sin(t * 17.3) * Math.sin(t * 6.1) + 0.05 * Math.sin(t * 41);
    l.intensity = 7 * f;
    flame.scale.set(1, 1.3 + 0.35 * f, 1);
    core.scale.set(1, 1.3 + 0.3 * f, 1);
    tip.scale.set(1, 0.7 + 0.8 * f, 1);
    tip.rotation.z = Math.sin(t * 9) * 0.25;
  });
  return m;
}

function warDesk(): Model {
  const m = new Model();
  m.box([0.96, 0.08, 0.7], C.metalLight, [0, 0.62, 0], 0.02);
  m.box([0.96, 0.04, 0.7], C.metal, [0, 0.58, 0], 0.01);
  for (const sx of [-1, 1]) m.box([0.07, 0.58, 0.55], "#3b4252", [sx * 0.42, 0, 0], 0.02);
  m.box([0.8, 0.28, 0.03], "#3b4252", [0, 0.28, -0.3], 0.01);
  // The laptop, shut.
  m.box([0.42, 0.02, 0.3], C.stoneDark, [0, 0.7, 0.08], 0.01);
  m.box([0.42, 0.025, 0.3], "#3b4252", [0, 0.72, 0.08], 0.01);
  return m;
}

function raiderSeat(): Model {
  const m = new Model();
  const seat = "#3b4252";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = m.box([0.035, 0.03, 0.2], "#2b2433", [Math.sin(a) * 0.1, 0.02, Math.cos(a) * 0.1]);
    leg.rotation.y = a;
  }
  m.cyl(0.025, 0.25, C.metalLight, [0, 0.03, 0], 0.025, 8);
  m.box([0.4, 0.07, 0.38], seat, [0, 0.28, 0], 0.03);
  // Backrest behind the sitter, who faces the boss (-z).
  m.box([0.38, 0.4, 0.07], seat, [0, 0.36, 0.17], 0.035);
  m.box([0.34, 0.04, 0.02], STONE.rune, [0, 0.66, 0.2], 0);
  return m;
}

function frameDoor(slab: string, trim: string): Model {
  const m = new Model();
  for (const sx of [-1, 1]) m.box([0.1, 1.9, 0.18], trim, [sx * 0.46, 0, 0], 0.02);
  m.box([1.02, 0.1, 0.18], trim, [0, 1.9, 0], 0.02);
  m.box([0.82, 1.9, 0.08], slab, [0, 0, -0.02], 0.02);
  m.box([0.82, 0.04, 0.1], tint(slab, -0.2), [0, 0.9, -0.02], 0);
  for (const [y, h] of [
    [0.12, 0.7],
    [1.0, 0.72],
  ] as const) {
    m.box([0.6, h, 0.02], tint(slab, 0.1), [0, y, 0.03], 0.01);
  }
  m.ball(0.045, GOLD, [0.3, 0.95, 0.07], [1, 1, 0.8]);
  return m;
}

function officeDoor(): Model {
  const m = frameDoor("#4f8fe0", C.woodDark);
  m.box([0.4, 0.4, 0.015], glow("#8fe3ff"), [0, 1.15, 0.045], 0);
  const tex = canvasTexture(
    64,
    20,
    (g) => {
      g.fillStyle = "#c9971f";
      g.fillRect(0, 0, 64, 20);
      g.fillStyle = "#2b2433";
      g.font = "800 12px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("OFFICE", 32, 11);
    },
    true,
  );
  m.plane(0.36, 0.11, glow("#fff", tex), [0, 0.82, 0.045]);
  return m;
}

/** The dungeon's own way out: stone stairs up into the light (the shared `buildStairs`, on the floor tile before the wall). */
function dungeonExit(): Model {
  const m = new Model();
  const stairs = buildStairs({
    dir: "up",
    wall: STONE.wallTop,
    wood: STONE.wallTop,
    tread: tint(C.stone, 0.4),
    plate: "OUT",
  });
  stairs.position.z = 0.5;
  m.add(stairs);
  return m;
}

/** The wall terminal, a green CRT whose right-hand screen is the raid boss's HP. `set(share)` moves it. */
export interface Terminal extends Model {
  set: (share: number | null) => void;
}
/** The boss HP bar's colour on the wall terminal: green above half, amber above a fifth, else red. */
const terminalColour = (share: number): string => {
  if (share > 0.5) return "#3ddc84";
  if (share > 0.2) return "#f5d14a";
  return "#e8584f";
};

function terminal(): Terminal {
  const m = new Model() as Terminal;
  const W = 64;
  const H = 40;
  let share: number | null = 0.62;
  const tex = canvasTexture(W, H, () => {});
  const paint = (t: number) => {
    const g = (tex.image as HTMLCanvasElement).getContext("2d")!;
    g.fillStyle = "#0e1f17";
    g.fillRect(0, 0, W, H);
    g.font = "bold 7px monospace";
    g.fillStyle = "#3ddc84";
    g.fillText("BOSS HP", 4, 9);
    g.fillStyle = "#12301f";
    g.fillRect(4, 14, W - 8, 12);
    if (share !== null) {
      g.fillStyle = terminalColour(share);
      g.fillRect(4, 14, Math.max(1, Math.round((W - 8) * share)), 12);
      g.fillStyle = "#e4f5fd";
      g.fillText(`${Math.round(share * 100)}%`, 4, 35);
    } else {
      g.fillStyle = "#2f7a4f";
      g.fillRect(4 + (Math.floor(t * 2) % (W - 8)), 19, 2, 2);
    }
    g.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
    tex.needsUpdate = true;
  };
  paint(0);
  m.set = (s) => {
    share = s;
    paint(0);
  };
  m.box([0.78, 0.6, 0.3], C.metal, [0, 0.95, 0.15], 0.03);
  m.box([0.78, 0.04, 0.3], C.metalLight, [0, 1.514, 0.15], 0.01);
  m.box([0.34, 0.22, 0.2], C.metal, [0, 0.75, 0.1], 0.02);
  m.box([0.64, 0.46, 0.04], "#0e1f17", [0, 1.02, 0.31], 0.01);
  m.plane(0.6, 0.375, glow("#fff", tex), [0, 1.22, 0.335]);
  m.box([0.05, 0.05, 0.02], glow("#3ddc84"), [0.3, 0.98, 0.33], 0);
  tick(m, (t) => {
    if (share === null) paint(t);
  });
  return m;
}

/** A plaque on the wall for a boss that fell this week. */
export function plaque(bossIndex = 0): Model {
  const b = BOSSES[bossIndex]!;
  const m = new Model();
  m.box([0.86, 0.5, 0.05], C.woodDark, [0, 1.3, 0.025], 0.02);
  const tex = canvasTexture(
    96,
    52,
    (g) => {
      g.fillStyle = GOLD;
      g.fillRect(0, 0, 96, 52);
      g.fillStyle = GOLD_DARK;
      g.fillRect(0, 0, 96, 2);
      g.fillRect(0, 50, 96, 2);
      g.fillStyle = "#2b2433";
      g.font = "26px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(b.emoji, 48, 18);
      g.font = "800 10px system-ui, sans-serif";
      g.fillText(`Rung ${bossIndex + 1}`, 48, 42);
    },
    true,
  );
  m.plane(0.76, 0.41, glow("#fff", tex), [0, 1.55, 0.055]);
  return m;
}

/** The dark plinth the Golden Hourglass and the Golden Rebase stand on. */
function plinth(m: Model): void {
  m.box([0.5, 0.2, 0.34], "#3a3546", [0, 0, 0], 0.03);
  m.box([0.5, 0.025, 0.34], "#5a5468", [0, 0.2, 0], 0.01);
}

/** The Golden Hourglass: gold frame, sand that never runs out, on a dark plinth. */
function hourglass(): Model {
  const m = new Model();
  plinth(m);
  m.box([0.46, 0.07, 0.3], GOLD, [0, 0.22, 0], 0.02);
  m.box([0.46, 0.07, 0.3], GOLD, [0, 0.98, 0], 0.02);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) m.cyl(0.018, 0.7, GOLD_DARK, [sx * 0.2, 0.28, sz * 0.12], 0.018, 8);
  }
  const sand = "#f2c46b";
  m.cyl(0.18, 0.34, glass("#e9f6fb", 0.5), [0, 0.29, 0], 0.025, 16);
  m.cyl(0.025, 0.34, glass("#e9f6fb", 0.5), [0, 0.63, 0], 0.18, 16);
  m.cyl(0.15, 0.1, sand, [0, 0.3, 0], 0.08, 14);
  m.cyl(0.03, 0.14, sand, [0, 0.4, 0], 0.02, 6);
  m.cyl(0.1, 0.1, sand, [0, 0.82, 0], 0.15, 14);
  sparkle(m, [0, 0.7, 0], GOLD_LIGHT, 4, 0.4);
  return m;
}

/** The Golden Rebase: a gold cup on a plinth, with one clean line of commits across it. */
function rebase(): Model {
  const m = new Model();
  plinth(m);
  m.cyl(0.05, 0.22, GOLD_DARK, [0, 0.22, 0], 0.05, 10);
  m.cyl(0.13, 0.05, GOLD_DARK, [0, 0.42, 0], 0.13, 14);
  m.cyl(0.1, 0.38, GOLD, [0, 0.46, 0], 0.22, 18);
  m.cyl(0.095, 0.02, GOLD_LIGHT, [0, 0.83, 0], 0.215, 18);
  for (const sx of [-1, 1]) {
    m.ball(0.075, GOLD_DARK, [sx * 0.3, 0.72, 0], [0.5, 1, 1], 10);
    m.box([0.1, 0.04, 0.04], GOLD_DARK, [sx * 0.24, 0.72, 0], 0);
  }
  // One straight history: four commits on a line.
  m.box([0.34, 0.025, 0.02], "#2b2433", [0, 0.66, 0.2], 0);
  for (const x of [-0.14, -0.05, 0.05, 0.14]) m.box([0.03, 0.09, 0.03], "#2b2433", [x, 0.625, 0.2], 0);
  m.ball(0.03, glow("#5aa8ff"), [-0.14, 0.67, 0.21]);
  m.ball(0.03, glow("#5aa8ff"), [0.14, 0.67, 0.21]);
  sparkle(m, [0, 0.7, 0], GOLD_LIGHT, 4, 0.4);
  return m;
}

// MARK: Loot

/** The height of a pedestal's top, where a loot item floats over. */
const PEDESTAL_TOP = 0.2;

/** The `nth` loot item of its slot, from the table's order. */
const lootItems = (() => {
  const seen: Record<string, number> = {};
  return LOOT.filter((l) => l.slot !== "furniture").map((l) => {
    const nth = (seen[l.slot] ?? -1) + 1;
    seen[l.slot] = nth;
    return { ...l, nth };
  });
})();

function outfitDummy(nth: number): Model {
  const o = LOOT_OUTFITS[nth]!;
  const m = new Model();
  m.cyl(0.04, 0.9, "#6b4a34", [0, 0, 0], 0.04, 8);
  m.box([0.1, 0.04, 0.1], "#6b4a34", [0, 0, 0], 0.01);
  m.box([0.5, 0.52, 0.26], o.colors[0], [0, 0.45, 0], 0.05);
  m.box([0.5, 0.06, 0.27], o.colors[1], [0, 0.45, 0], 0.02);
  for (const sx of [-1, 1]) m.box([0.12, 0.42, 0.14], o.colors[1], [sx * 0.31, 0.5, 0], 0.04);
  m.box([0.4, 0.2, 0.22], o.pants, [0, 0.3, 0], 0.03);
  m.ball(0.15, "#e9d8c4", [0, 1.12, 0]);
  const px = 0.03;
  const front = voxels(o.over.down, o.pal, px, { depth: 0.04 });
  front.model.position.set(0, 0.97 - front.h, 0.14);
  m.add(front.model);
  const back = voxels(o.over.up, o.pal, px, { depth: 0.04 });
  back.model.position.set(0, 0.97 - back.h, -0.14);
  back.model.rotation.y = Math.PI;
  m.add(back.model);
  return m;
}

/** The piece itself (no pedestal), standing at the origin. */
function lootBody(l: (typeof lootItems)[number]): Model {
  const item = new Model();
  if (l.slot === "hat") {
    const a = LOOT_HATS[l.nth]!;
    item.add(voxels(a.rows.down, a.pal, 0.045, { depth: 0.3 }).model);
    item.position.y = PEDESTAL_TOP + 0.45;
  } else if (l.slot === "glasses") {
    const a = LOOT_GLASSES[l.nth]!;
    item.add(voxels(a.rows.down, a.pal, 0.05, { depth: 0.1 }).model);
    item.position.y = PEDESTAL_TOP + 0.5;
  } else if (l.slot === "outfit") {
    item.add(outfitDummy(l.nth));
    item.scale.setScalar(0.8);
    item.position.y = PEDESTAL_TOP + 0.05;
  } else {
    // The 3D pet of that species (sand golem, goldfish, forked cat, ghost), as it would walk the town.
    const pet = petFrom2D(7 + l.nth);
    pet.root.scale.setScalar(1.05);
    pet.root.rotation.y = -Math.PI / 4;
    tick(item, (t) => pet.update(t));
    item.add(pet.root);
    item.position.y = PEDESTAL_TOP + 0.15;
  }
  return item;
}

/** A raid drop by its shop id (`hat.28`, `furn.Y`), as a model that stands at the origin; null for an id the raid doesn't drop. */
export function lootModel(id: string): Model | null {
  if (id === "furn.Y") return hourglass();
  if (id === "furn.V") return rebase();
  const l = lootItems.find((q) => q.id === id);
  if (!l) return null;
  const m = new Model();
  m.add(lootBody(l));
  return m;
}

// MARK: Trophies

const PLINTH_KEYS = "kK";

const TROPHY_SIZE = 7;

/** The palette keys that glow on a trophy, for the trophies that have any. */
const TROPHY_GLOWS = new Map<string, string>([
  ["leet", "ga"],
  ["zeros", "ga"],
  ["3am", "w"],
  ["newyear", "w"],
]);

/** One trophy: its 7x8 pixel art extruded, on a small base. An unearned one is a ghost of the same shape. */
export function trophy(id: string, earned = true, px = 0.1, solidGhost = false): Model {
  const art = TROPHY_ART[id];
  const m = new Model();
  if (!art) return m;
  const v = voxels(art.rows, art.pal, px, {
    depth: (ch) => (PLINTH_KEYS.includes(ch) ? 0.36 : 0.2),
    ghost: !earned,
    solidGhost,
    glows: TROPHY_GLOWS.get(id) ?? "",
  });
  v.model.position.y = 0.03;
  m.add(v.model);
  m.box([TROPHY_SIZE * px + 0.12, 0.03, 0.44], earned ? "#6b4a34" : "#4a3c38", [0, 0, 0], 0.01);
  if (earned && (id === "billion" || id === "jackpot")) sparkle(m, [0, v.h * 0.6, 0], GOLD_LIGHT, 3, 0.3);
  return m;
}

/** The shelf: four tiles wide, six glass-fronted shelves of seven (`SHELF_SLOTS`). */
export function trophyShelf(earned: ReadonlySet<string>, solidGhost = false): Model {
  const m = new Model();
  const W = 3.9;
  const rowH = 0.4;
  const rows = SHELF_SLOTS / 7;
  const H = rows * rowH + 0.18;
  const D = 0.46;
  const wood = C.woodDark;
  m.box([W - 0.008, H - 0.008, 0.04], "#5e3d28", [0, 0, -D / 2 + 0.014], 0.01);
  for (const sx of [-1, 1]) m.box([0.07, H - 0.008, D - 0.008], wood, [sx * (W / 2 - 0.039), 0.004, 0], 0.02);
  m.box([W, 0.09, D], C.wood, [0, 0, 0], 0.02);
  m.box([W, 0.09, D + 0.02], C.woodLight, [0, H - 0.09, 0], 0.02);
  for (let s = 1; s < rows; s++)
    m.box([W - 0.1, 0.035, D - 0.04], C.woodLight, [0, 0.09 + s * rowH - 0.035, 0], 0.01);
  TROPHIES.forEach((t, i) => {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const tr = trophy(t.id, earned.has(t.id), 0.045, solidGhost);
    tr.position.set((col - 3) * 0.5, 0.09 + (rows - 1 - row) * rowH, 0.02);
    m.add(tr);
  });
  const pane = m.plane(W - 0.14, H - 0.2, glass("#dff3ff", 0.1), [0, H / 2, D / 2 - 0.01]);
  pane.castShadow = false;
  const glintMat = glow("#ffffff");
  glintMat.transparent = true;
  glintMat.opacity = 0.14;
  for (const gx of [-1.1, 1.0]) {
    const glint = m.plane(0.1, H - 0.4, glintMat, [gx, H / 2, D / 2 - 0.005]);
    glint.rotation.z = 0.35;
  }
  return m;
}

export const DUNGEON_ASSETS: readonly Asset[] = [
  { id: "tile:Z", name: "Boss dais", price: 0, w: 5, d: 3, build: dais },
  { id: "tile:j", name: "Torch", price: 0, w: 1, d: 1, build: torch },
  { id: "tile:l", name: "War desk", price: 0, w: 1, d: 1, build: warDesk },
  {
    id: "tile:r",
    name: "Raider's seat",
    price: 0,
    w: 1,
    d: 1,
    build: raiderSeat,
    seat: { at: [0, 0.35, 0], turn: Math.PI },
  },
  { id: "tile:R", name: "Office door", price: 0, w: 1, d: 1, build: officeDoor },
  { id: "dungeon:exit", name: "Dungeon exit", price: 0, w: 1, d: 1, build: dungeonExit },
  { id: "tile:M", name: "Wall terminal (boss HP)", price: 0, w: 1, d: 1, build: terminal },
  { id: "tile:Y", name: "Golden Hourglass", price: 0, w: 1, d: 1, build: hourglass },
  { id: "tile:V", name: "Golden Rebase", price: 0, w: 1, d: 1, build: rebase },
  {
    id: "tile:U",
    name: "Trophy shelf",
    price: 0,
    w: 4,
    d: 1,
    build: () => trophyShelf(new Set(TROPHIES.filter((_, i) => i % 4 !== 3).map((t) => t.id))),
  },
];
