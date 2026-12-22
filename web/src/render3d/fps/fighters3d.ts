/**
 * Everybody in the shooter, as they look from outside: the town's own voxel people, with a gun, a bib in their side's
 * colour and somewhere to be. They are drawn from the arena's word (`fps/live.ts`), not the world's, to those who play,
 * those who watch and whoever happens to be crossing the square.
 */
import { GUN_IDS, GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { FighterInfo, Team } from "@tokenmaxxing/core/fps/wire.ts";
import { skinAt } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { live } from "../../fps/live.ts";
import type { Ghost } from "../../fps/others.ts";
import { isRoyale } from "../../fps/session.ts";
import { fps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { nameOf, TEAM_COLOR } from "../../hud/fps/teams.ts";
import { disposeObject } from "../engine/dispose.ts";
import type { Overlay } from "../engine/overlay.ts";
import { Model, toon } from "../kit/kit.ts";
import { Avatar } from "../people/avatar.ts";
import { lookFrom2D } from "../people/gear3d.ts";
import { finishMaterial } from "./finishes.ts";
import { type Dressed, type GunModel, gunModel } from "./guns3d.ts";

/** Guns in other people's hands are a little larger than life, so you can tell which it is. */
const GUN_SCALE = 1.18;
/** How long a body lies there. Shorter than it takes to come back (`RESPAWN_MS`), as it is the same body. */
const LIE_MS = 2500;
const FALL_MS = 520;
/** A voxel (`voxel.ts`). */
const V = 0.045;
/** From above, the town's camera, a name shows this near you (tiles); friends show at any distance. */
const NAME_FAR = 26;

interface Shape {
  geometry: THREE.BufferGeometry;
  /** What a finish is painted on, for a gun that has one. */
  coat: THREE.BufferGeometry | null;
  hold: GunModel["hold"];
  fore: THREE.Vector3;
  muzzle: THREE.Vector3;
}
const shapes = new Map<string, Shape>();
const paint = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon("#fff").gradientMap });
paint.userData.shared = true;

const KEPT_PLAIN = ["position", "normal", "color"];
const KEPT_COATED = [...KEPT_PLAIN, "uv"];
/** Several parts as one, larger than life; null for none. */
function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const g = mergeGeometries(parts)!;
  g.scale(GUN_SCALE, GUN_SCALE, GUN_SCALE);
  g.userData.shared = true;
  for (const p of parts) p.dispose();
  return g;
}

/** A gun as one mesh, and one more for its paint: nobody across the square sees its magazine come out. */
function shapeOf(id: GunId, skin?: Dressed): Shape {
  const key = `${skin?.shape ?? id}|${skin?.finish ?? ""}`;
  let s = shapes.get(key);
  if (s) return s;
  const g = gunModel(id, skin);
  const coat = skin && finishMaterial(skin.finish);
  g.root.updateMatrixWorld(true);
  const [plain, coated]: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  g.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const isCoat = mesh.material === coat;
    let part = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (part.index) part = part.toNonIndexed();
    for (const name of Object.keys(part.attributes))
      if (!(isCoat ? KEPT_COATED : KEPT_PLAIN).includes(name)) part.deleteAttribute(name);
    if (isCoat) return void coated.push(part);
    const { color } = mesh.material as THREE.MeshToonMaterial;
    const n = part.attributes.position!.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(colors, i * 3);
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    plain.push(part);
  });
  s = {
    geometry: joined(plain) ?? new THREE.BufferGeometry(),
    coat: joined(coated),
    hold: g.hold,
    fore: g.fore.clone().multiplyScalar(GUN_SCALE),
    muzzle: g.muzzle.clone().multiplyScalar(GUN_SCALE),
  };
  shapes.set(key, s);
  return s;
}

interface Rig {
  id: number;
  sig: string;
  avatar: Avatar;
  root: THREE.Group;
  gun: THREE.Mesh;
  /** The paint on it, over the same bones. */
  coat: THREE.Mesh;
  holds: GunId | null;
  /** The skin on what they hold (`skins.ts`). */
  skin: number | null;
  flash: THREE.Mesh;
  shield: THREE.Mesh;
  bib: THREE.Object3D | null;
  tag: HTMLDivElement;
  tagKey: string;
  x: number;
  z: number;
  placed: boolean;
  shotAt: number;
  reloadAt: number;
  /** When they fell, and which way: null while they stand. */
  fell: { at: number; yaw: number; y: number } | null;
  seen: number;
}

const ease = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);

export class Fighters3D {
  readonly group = new THREE.Group();
  private readonly rigs = new Map<number, Rig>();
  private frame = 0;
  private readonly v = new THREE.Vector3();
  private readonly flashShape = new THREE.OctahedronGeometry(0.075, 0);
  private readonly flashPaint = new THREE.MeshBasicMaterial({
    color: new THREE.Color(5, 3.6, 1.6),
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly shieldShape = new THREE.SphereGeometry(0.72, 14, 10);
  private readonly shieldPaint = new THREE.MeshBasicMaterial({
    color: "#9fdcff",
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  constructor(private readonly overlay: Overlay) {
    this.group.name = "fighters";
    this.group.userData.live = true;
    for (const m of [this.flashShape, this.flashPaint, this.shieldShape, this.shieldPaint])
      m.userData.shared = true;
  }

  private create(info: FighterInfo, sig: string): Rig {
    const avatar = new Avatar(lookFrom2D(info.look, { level: info.level }));
    avatar.pose = "armed";
    const { mount } = avatar.arm();
    const gun = new THREE.Mesh(shapeOf("pistol").geometry, paint);
    const coat = new THREE.Mesh(shapeOf("pistol").geometry, paint);
    coat.visible = false;
    for (const m of [gun, coat]) {
      m.castShadow = true;
      m.userData.noBlock = true;
    }
    gun.add(coat);
    const flash = new THREE.Mesh(this.flashShape, this.flashPaint);
    flash.visible = false;
    flash.userData.noBlock = true;
    mount.add(gun, flash);
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    root.add(avatar.root);
    const shield = new THREE.Mesh(this.shieldShape, this.shieldPaint);
    shield.position.y = 0.56;
    shield.scale.y = 1.05;
    shield.visible = false;
    shield.userData.nopick = shield.userData.noBlock = shield.userData.live = true;
    root.add(shield);
    this.group.add(root);
    const tag = this.overlay.make("fps-tag");
    tag.style.display = "none";
    return {
      id: info.id,
      sig,
      avatar,
      root,
      gun,
      coat,
      holds: null,
      skin: null,
      flash,
      shield,
      bib: null,
      tag,
      tagKey: "",
      x: 0,
      z: 0,
      placed: false,
      shotAt: -1e9,
      reloadAt: 0,
      fell: null,
      seen: 0,
    };
  }

  private remove(r: Rig): void {
    r.root.removeFromParent();
    disposeObject(r.root);
    r.tag.remove();
    this.rigs.delete(r.id);
  }

  clear(): void {
    for (const r of [...this.rigs.values()]) this.remove(r);
  }

  dispose(): void {
    this.clear();
    for (const m of [this.flashShape, this.flashPaint, this.shieldShape, this.shieldPaint]) m.dispose();
    this.group.removeFromParent();
  }

  /** Where the end of somebody's gun is, in the town's units; null when they aren't drawn. */
  muzzleOf(id: number, into: THREE.Vector3): THREE.Vector3 | null {
    const r = this.rigs.get(id);
    if (!r?.holds || !r.root.visible) return null;
    r.gun.updateWorldMatrix(true, false);
    return into.copy(shapeOf(r.holds).muzzle).applyMatrix4(r.gun.matrixWorld);
  }

  /** They fired: it jumps in their hands. */
  fired(id: number, now: number): void {
    const r = this.rigs.get(id);
    if (r) r.shotAt = now;
  }

  /** `offset` takes the arena's tiles to the town's units. `eye`: in first person. */
  update(
    now: number,
    dt: number,
    offset: readonly [number, number],
    camera: THREE.Camera,
    eye: boolean,
  ): void {
    const frame = ++this.frame;
    const { roster } = fps.get();
    const infos = new Map(roster.map((f) => [f.id, f]));
    for (const g of live.ghosts.values()) {
      const info = infos.get(g.id);
      if (!info) continue;
      const r = this.rigOf(info);
      r.seen = frame;
      r.fell = null;
      this.stand(r, g, info, now, dt, offset);
      this.label(r, g, info, camera, eye);
    }
    for (const f of live.falls) {
      const info = infos.get(f.id);
      if (!info) continue;
      const r = this.rigOf(info);
      const { ghost: g, from } = f;
      // Backwards, away from the shot.
      const yaw = from ? Math.atan2(from.x - g.x, from.z - g.z) : g.yaw;
      r.fell = { at: now, yaw, y: g.y };
      [r.x, r.z] = [g.x + offset[0], g.z + offset[1]];
    }
    live.falls.length = 0;
    for (const r of this.rigs.values()) {
      if (r.seen === frame) continue;
      if (r.fell && now - r.fell.at < LIE_MS && infos.has(r.id)) this.lie(r, r.fell, now, dt);
      else if (infos.has(r.id)) {
        // Kept for when they come back: making a person takes a while.
        r.root.visible = false;
        r.placed = false;
        r.tag.style.display = "none";
      } else this.remove(r);
    }
  }

  private rigOf(info: FighterInfo): Rig {
    const sig = JSON.stringify([info.look, info.level >= 100]);
    let r = this.rigs.get(info.id);
    if (r && r.sig !== sig) {
      this.remove(r);
      r = undefined;
    }
    if (!r) {
      r = this.create(info, sig);
      this.rigs.set(info.id, r);
    }
    return r;
  }

  private stand(
    r: Rig,
    g: Ghost,
    info: FighterInfo,
    now: number,
    dt: number,
    offset: readonly [number, number],
  ): void {
    const { avatar, root } = r;
    const { stance } = avatar.arm();
    const [x, z] = [g.x + offset[0], g.z + offset[1]];
    const moved = r.placed ? Math.hypot(x - r.x, z - r.z) : 0;
    [r.x, r.z, r.placed] = [x, z, true];
    root.visible = g.id !== live.through;
    root.position.set(x, g.y, z);
    root.rotation.set(0, g.yaw, 0);
    root.scale.setScalar(1);

    this.arm(r, g.gun, info.skins[g.gun] ?? null);
    const shape = shapeOf(g.gun);
    const k = ease(dt, 70);
    stance.hold = shape.hold;
    stance.fore.copy(shape.fore);
    stance.pitch = g.pitch;
    stance.duck = g.duck;
    stance.heading = g.heading;
    stance.aim += ((g.aiming || now - r.shotAt < 350 ? 1 : 0) - stance.aim) * k;
    stance.sprint += ((g.sprinting ? 1 : 0) - stance.sprint) * k;
    stance.air += ((g.onGround ? 0 : 1) - stance.air) * k;
    if (g.reloading) r.reloadAt ||= now;
    else r.reloadAt = 0;
    stance.reload = r.reloadAt ? Math.min(1, (now - r.reloadAt) / GUNS[g.gun].reloadMs) : null;
    const since = now - r.shotAt;
    stance.kick =
      g.gun === "knife" ? Math.max(0, Math.sin(Math.min(1, since / 260) * Math.PI)) : Math.exp(-since / 70);
    r.flash.visible = since < 45 && g.gun !== "knife";
    if (r.flash.visible) {
      r.flash.position.copy(shape.muzzle);
      r.flash.rotation.z = now;
      r.flash.scale.set(1, 1, 1.9);
    }
    r.shield.visible = g.shielded;
    // In a Battle Royale nobody has a side, or a bib.
    this.dress(r, isRoyale() ? null : (live.teams.get(g.id) ?? null));
    avatar.expression = since < 400 ? "focus" : "neutral";
    avatar.update(dt / 1000, now / 1000, g.onGround ? moved : 0);
  }

  private arm(r: Rig, id: GunId, worn: number | null): void {
    if (r.holds === id && r.skin === worn) return;
    r.holds = id;
    r.skin = worn;
    const skin = skinAt(worn);
    const { geometry, coat } = shapeOf(id, skin);
    r.gun.geometry = geometry;
    r.coat.visible = coat !== null;
    if (!coat || !skin) return;
    r.coat.geometry = coat;
    r.coat.material = finishMaterial(skin.finish);
  }

  /** A bib in the side's colour, over whatever they wear. */
  private dress(r: Rig, team: Team | null): void {
    if ((r.bib?.userData.team ?? null) === team) return;
    r.bib?.removeFromParent();
    r.bib = null;
    if (!team) return;
    const bib = new Model();
    bib.box([7.7 * V, 5.4 * V, 5 * V], toon(TEAM_COLOR[team]), [0, 1.7 * V, -0.5 * V], 0.008);
    bib.box([7.85 * V, 0.55 * V, 5.15 * V], toon("#f7f3ea"), [0, 2.7 * V, -0.5 * V], 0.004);
    // Over the shoulders too: from above that is what there is to see.
    for (const s of [-1, 1])
      bib.box([1.7 * V, 1.2 * V, 5 * V], toon(TEAM_COLOR[team]), [s * 2.7 * V, 7 * V, -0.5 * V], 0.006);
    bib.userData.team = team;
    bib.userData.live = true;
    bib.traverse((o) => {
      o.userData.noBlock = true;
    });
    r.avatar.arms[0].parent!.add(bib);
    r.bib = bib;
  }

  /** Over backwards, a bounce, a while on the ground, and gone in a pop. */
  private lie(r: Rig, fell: NonNullable<Rig["fell"]>, now: number, dt: number): void {
    const { root, avatar } = r;
    const t = Math.min(1, (now - fell.at) / FALL_MS);
    const drop = t < 0.72 ? (t / 0.72) ** 2 : 1 - 0.09 * Math.sin(((t - 0.72) / 0.28) * Math.PI);
    const left = LIE_MS - (now - fell.at);
    root.visible = true;
    root.position.set(
      r.x - Math.sin(fell.yaw) * 0.25 * t,
      fell.y * (1 - t) + 0.1 * drop,
      r.z - Math.cos(fell.yaw) * 0.25 * t,
    );
    root.rotation.set(-1.5 * drop, fell.yaw, 0.12 * t);
    root.scale.setScalar(Math.min(1, Math.max(0.01, left / 220)));
    r.flash.visible = r.shield.visible = false;
    r.tag.style.display = "none";
    r.placed = false;
    const { stance } = avatar.arm();
    stance.pitch *= 0.9;
    stance.duck *= 0.85;
    stance.aim = stance.sprint = stance.kick = 0;
    stance.reload = null;
    stance.air = Math.max(0, 1 - t);
    avatar.expression = "surprised";
    avatar.update(dt / 1000, now / 1000, 0);
  }

  /** Friends by name wherever they are; to those who only look on, everybody near. */
  private label(r: Rig, g: Ghost, info: FighterInfo, camera: THREE.Camera, eye: boolean): void {
    const isMine = !isRoyale() && info.team === live.myTeam;
    const isFriend = live.mode === "play" && isMine && g.id !== world.selfId;
    // Whoever is out of it, or never was in it, may know who is who.
    const looksOn = live.mode !== "play" || (!fps.get().alive && live.through !== world.selfId);
    const isShown = root(r).visible && (isFriend || looksOn);
    if (!isShown || (!eye && this.farFromMe(g))) {
      if (r.tag.style.display !== "none") r.tag.style.display = "none";
      return;
    }
    const key = `${info.name}|${info.team}`;
    if (r.tagKey !== key) {
      r.tagKey = key;
      r.tag.textContent = nameOf(info);
      r.tag.style.setProperty("--team", TEAM_COLOR[info.team]);
    }
    this.v.set(r.x, g.y + 1.34 - 0.33 * g.duck, r.z);
    this.overlay.place(r.tag, this.v, camera);
  }

  private farFromMe(g: Ghost): boolean {
    const me = world.avatars.get(world.selfId);
    return !!me && Math.hypot(me.x - g.x, me.y - g.z) > NAME_FAR;
  }
}

const root = (r: Rig): THREE.Object3D => r.root;

/** Every gun made ready, so the first one drawn is not a hitch. */
export function warmGuns(): void {
  for (const id of GUN_IDS) shapeOf(id);
}
