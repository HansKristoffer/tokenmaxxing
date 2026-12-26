/**
 * The shooter as this window has it: going in and out, playing, looking over somebody's shoulder, and seeing the
 * fighters go by while you walk the town. It keeps the line to the `arena` actor, steps you ahead of its word
 * (`predict.ts`) and fills in what the renderer, the sounds and the HUD draw from (`live.ts`, `store.ts`).
 */
import { RESPAWN_MS } from "@tokenmaxxing/core/fps/arena.ts";
import { straysOf } from "@tokenmaxxing/core/fps/arms.ts";
import { eyeOf, ticksOf } from "@tokenmaxxing/core/fps/body.ts";
import type { Breakout } from "@tokenmaxxing/core/fps/breakout.ts";
import { shootFoe } from "@tokenmaxxing/core/fps/breakout.ts";
import { aimOf, type Command, PITCH_MAX } from "@tokenmaxxing/core/fps/fighter.ts";
import { FREE_GUNS, GUN_IDS, GUNS, type GunId, type Loadout } from "@tokenmaxxing/core/fps/guns.ts";
import { hatchOf, isAtHatch } from "@tokenmaxxing/core/fps/hatch.ts";
import { castPerson, castTown, lookOf as rayOf } from "@tokenmaxxing/core/fps/rays.ts";
import type { Royale } from "@tokenmaxxing/core/fps/royale.ts";
import { type Solids, townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import {
  type FighterInfo,
  type HitNews,
  type HurtNews,
  type KillNews,
  readTick,
  type Score,
  type SeenShot,
  type Truth,
  writeBatch,
} from "@tokenmaxxing/core/fps/wire.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import type { Item } from "@tokenmaxxing/core/shop.ts";
import { type Skins, skinAt } from "@tokenmaxxing/core/skins.ts";
import type { BoardRow, FpsEntry, FpsTown, FpsWelcome } from "@tokenmaxxing/server/registry";
import { errorText } from "../errors.ts";
import { catchMouse } from "../game/mouse.ts";
import { world } from "../game/world.ts";
import { type ArenaConn, openArena, refreshMe } from "../net.ts";
import { approach, turnToward } from "../render3d/people/motion.ts";
import { graphics } from "../settings/graphics.ts";
import { hud } from "../store.ts";
import { Foes } from "./foes.ts";
import { bindKeys, controls, dropMouse, release, takeKeys, turnAtEdge } from "./keys.ts";
import { type Hands, live } from "./live.ts";
import { Head, heightOf } from "./look.ts";
import { type Ghost, Others } from "./others.ts";
import { Pace } from "./pace.ts";
import { Predictor, TickClock } from "./predict.ts";
import { sounds } from "./sound.ts";
import { type FeedLine, fps, isFighting } from "./store.ts";

/**
 * Ticks to a message, moving and doing nothing. A message costs the server more than what is in it, and nobody sees the
 * difference: the others are shown by when they were somewhere (`Seen.age`), not by when word of it came.
 */
const SEND_EVERY = 3;
const SEND_IDLE = 9;
/** The picture widens a little at a run. */
const RUN_WIDER = 1.05;
/** Dead, how slowly the picture turns to whoever did it (`approach`). */
const TURN_TO_MS = 325;
/** The feed shows a line this long, and so many. */
export const FEED_MS = 6000;
const FEED_MOST = 5;
/** Looking over a shoulder, how long an empty picture waits for its owner to come back. */
const WAIT_FOR_MS = 4500;
/** The line stays up a little after the last fighter goes: they often come back. */
const LINGER_MS = 20_000;

let stage: HTMLElement | null = null;
let line: ArenaConn | null = null;
/** What the open line is for, as the server was last told. */
let lineMode: "none" | "town" | "close" | "play" = "none";
let idleSince = 0;
let solids: Solids | null = null;
/** Where guns are sold without going in. */
let hatch: ReturnType<typeof hatchOf> = null;
let me: Predictor | null = null;
let guns: Loadout = [null, "pistol", "knife"];
const others = new Others();
const foes = new Foes();
/** Orbs the server says burst on somebody: the next frame does. */
const popped = new Set<number>();
const clock = new TickClock();
const head = new Head();
const pace = new Pace();
let seq = 0;
let outbox: Command[] = [];
/** When each batch went out, to time its answer. */
const sentAt = new Map<number, number>();
let last = 0;
let feedKey = 0;
/** The mouse has been caught at least once here: a refusal is the browser being slow, not unable. */
let hasCaught = false;
let lastKill: KillNews | null = null;
/** When each of the others last fired: it shows them on the radar for a moment. */
const heard = new Map<number, number>();
/** Where you fell, and which way you were looking: the picture goes on from there. */
let fell: { at: number; x: number; y: number; z: number; yaw: number; pitch: number } | null = null;
let drawnAt = 0;
let gunShown: GunId | null = null;
/** Watching: since when there is nobody to see through. */
let emptySince = 0;
/** Out of a Battle Royale, or too late for it: looking over the others' shoulders until it is over. */
let lookingOn = false;
/** Just put down somewhere new: which way to look is worked out with the next word of where. */
let isDropped = false;
/** How long the picture stays where you fell before it goes on to somebody else. */
const FALL_FOR_MS = 2800;

const newHands = (): Hands => ({
  gun: "pistol",
  skin: null,
  drawn: 1,
  reload: null,
  aim: 0,
  shots: 0,
  speed: 0,
  onGround: true,
  sprinting: false,
  duck: 0,
  landedAt: 0,
  landedHard: 0,
  empty: false,
  lookedAt: -1e9,
});
let hands = newHands();

// MARK: The line

function openLine(): ArenaConn {
  if (line) return line;
  const c = openArena();
  line = c;
  let wasOpen = false;
  c.on("tick", (wire: string, truth?: Truth) => {
    const tick = readTick(wire);
    others.hear(tick, performance.now());
    foes.hear(tick, solids);
    for (const id of tick.popped) popped.add(id);
    if (truth) settle(truth);
  });
  c.on("roster", (r: FighterInfo[]) => setRoster(r));
  c.on("score", (s: Score) => fps.set({ score: s }));
  c.on("royale", (r: Royale | null) => onRoyale(r));
  c.on("breakout", (b: Breakout | null) => onBreakout(b));
  c.on("town", (t: FpsTown) => buildTown(t));
  c.on("kill", (k: KillNews) => onKill(k));
  c.on("hit", (h: HitNews) => onHit(h));
  c.on("hurt", (h: HurtNews) => onHurt(h));
  c.on("out", (why: string) => goneOut(why));
  c.onOpen(() => {
    // Back after the line fell: the server let go of you with it.
    if (wasOpen) void rejoin();
    wasOpen = true;
  });
  return c;
}

function closeLine(): void {
  line?.dispose();
  line = null;
  lineMode = "none";
  others.clear();
  foes.clear();
  popped.clear();
  live.foes = foes.foes;
  live.orbs = [];
  setRoster([]);
  fps.set({ breakout: null, bossDamage: {}, bossHit: null });
  live.shots.length = live.falls.length = live.bursts.length = 0;
}

async function rejoin(): Promise<void> {
  const { mode } = fps.get();
  if (mode === "play") await goIn().catch((e) => goneOut(errorText(e)));
  else if (lineMode !== "none") await look(mode === "watch" ? "close" : "town").catch(() => {});
}

function setRoster(roster: FighterInfo[]): void {
  live.teams = new Map(roster.map((f) => [f.id, f.team]));
  live.myTeam = roster.find((f) => f.id === world.selfId)?.team ?? null;
  fps.set({ roster });
}

function buildTown(t: FpsTown): void {
  const map = townMap(t.houses.map((h) => h.plot));
  solids = townSolids(map, t.houses, t.props);
  hatch = hatchOf(map);
  if (me) me.solids = solids;
}

function welcome(w: FpsWelcome): void {
  buildTown(w);
  setRoster(w.roster);
  fps.set({ score: w.score, royale: w.royale, breakout: w.breakout, skew: w.now - Date.now() });
}

function onRoyale(r: Royale | null): void {
  const was = fps.get().royale;
  fps.set({ royale: r });
  if (r?.phase === "on" && was?.phase !== "on") {
    sounds.horn();
    // Put down somewhere new, all of you: nothing of before is worth keeping.
    fell = null;
    lookingOn = false;
    isDropped = true;
    fps.set({ killedBy: null, feed: [], watching: null, place: null });
  }
  if (r?.phase === "over" && was?.phase === "on") sounds.horn();
}

function onBreakout(b: Breakout | null): void {
  const was = fps.get().breakout;
  fps.set(b?.phase === "over" ? { breakout: b } : { breakout: b, bossDamage: {}, bossHit: null });
  if (b?.phase === "over" && was?.phase !== "over") {
    if (b.won) sounds.fanfare();
    else sounds.horn();
  }
}
/** The raid is out, or just seen off: everyone is on the same side. */
export const isBreakout = (): boolean => (fps.get().breakout?.phase ?? "soon") !== "soon";

/** The Battle Royale is on, or its winner is being cheered: no sides, no coming back. */
export const isRoyale = (): boolean => (fps.get().royale?.phase ?? "soon") !== "soon";

/** The last seconds before it begins, out loud. */
let ticked = 0;
function countDown(): void {
  const { royale, breakout, skew } = fps.get();
  const coming = royale?.phase === "soon" ? royale : breakout?.phase === "soon" ? breakout : null;
  if (!coming) return;
  const left = Math.ceil((coming.startsAt - Date.now() - skew) / 1000);
  if (left > 0 && left <= 5 && left !== ticked) sounds.tick();
  ticked = left;
}

/** Calls a Battle Royale. Whoever isn't in the shooter goes in first. Call it from a click. */
export async function callRoyale(): Promise<void> {
  if (fps.get().mode !== "play") await enter();
  if (lineMode === "play") await line?.royale().catch((e) => hud.set({ dialog: errorText(e) }));
}

/** Opens the raid's gate: its boss comes out. Whoever isn't in the shooter goes in first. Call it from a click. */
export async function callBreakout(): Promise<void> {
  if (fps.get().mode !== "play") await enter();
  if (lineMode === "play") await line?.breakout().catch((e) => hud.set({ dialog: errorText(e) }));
}

// MARK: In and out

/** How many pixels the town was drawn with before all this: it gets them back. */
let usualScale: number | null = null;

function setMode(mode: typeof live.mode): void {
  if (mode !== "off") usualScale ??= graphics.get().runtime.scaleMul;
  else if (usualScale !== null) {
    graphics.setRuntime({ scaleMul: usualScale });
    usualScale = null;
  }
  pace.reset(usualScale ?? 1);
  live.mode = mode;
  live.through = null;
  live.hands = null;
  live.scoped = false;
  graphics.setRuntime({ shooter: mode !== "off" });
  document.documentElement.classList.toggle("fps", mode !== "off");
  fps.set({ mode, board: false, chatting: false, killedBy: null, watching: null, scoped: false, feed: [] });
}

/** Asks to play. Call it from a click: the mouse is caught at once, while the browser still allows it. */
export async function enter(): Promise<void> {
  if (fps.get().entering || fps.get().mode === "play" || !stage) return;
  hud.set({ panel: null, dialog: null, petMenu: false });
  fps.set({ entering: true, paused: false });
  sounds.wake();
  const caught = catchMouse(stage);
  try {
    setMode("play");
    // On Low the 3D is still to be fetched: nobody stands in the fight waiting for that.
    await import("../render3d/index.ts");
    askedAt = performance.now();
    await goIn();
    if (!(await caught)) loosen();
  } catch (e) {
    goneOut(errorText(e));
  }
}

/** When this window went in. Until it has drawn a picture since, it does nothing, and nobody can hurt it (`Arena.join`). */
let askedAt = 0;
/** Longer than this for the first picture, and there won't be one. */
const PICTURE_MS = 30_000;

/** Whether there is a picture to play by. Takes the cover off with the first one. */
function hasPicture(now: number): boolean {
  if (live.drawnAt > askedAt) {
    if (fps.get().entering) fps.set({ entering: false });
    return true;
  }
  if (graphics.get().runtime.failed3d !== null || now - askedAt > PICTURE_MS) {
    leave();
    hud.set({ dialog: "The shooter needs 3D graphics, and they wouldn't start here." });
  }
  return false;
}

async function goIn(): Promise<void> {
  const { settings } = fps.get();
  const entry: FpsEntry = await openLine().enter(settings.guns, settings.skins);
  lineMode = "play";
  welcome(entry);
  fps.set({ bossDamage: entry.bossDamage, bossHit: null });
  guns = entry.guns;
  me = new Predictor(solids!, guns);
  outbox = [];
  sentAt.clear();
  fell = null;
  hands = newHands();
  controls.slot = guns[0] ? 0 : 1;
  controls.pitch = 0;
  fps.set({ slots: guns, owned: [...FREE_GUNS, ...entry.owned], hp: 100, alive: true, killedBy: null });
  fps.set({ skins: entry.skins, ownedSkins: entry.ownedSkins });
}

/** Without the mouse caught: it steers from where it is, unless it is only the browser wanting another click. */
function loosen(): void {
  if (hasCaught) fps.set({ paused: true });
  else fps.set({ loose: true });
}

export function leave(): void {
  if (fps.get().mode === "off") return;
  if (lineMode === "play") void line?.leave().catch(() => {});
  goneOut(null);
}

/** Back in the town, for whatever reason. */
function goneOut(why: string | null): void {
  setMode("off");
  me = null;
  fell = null;
  lineMode = "none";
  release();
  if (document.pointerLockElement) document.exitPointerLock();
  fps.set({ paused: false, entering: false });
  if (why) hud.set({ dialog: why });
}

export function pause(): void {
  if (fps.get().mode !== "play" || fps.get().paused) return;
  release();
  fps.set({ paused: true, chatting: false, nudged: 0 });
  if (document.pointerLockElement) document.exitPointerLock();
}

/** From the pause menu's button. */
export async function resume(): Promise<void> {
  if (!stage || fps.get().mode !== "play") return;
  if (fps.get().loose) {
    void catchMouse(stage);
    return fps.set({ paused: false });
  }
  // Right after Escape a browser says no for a second or so: ask again until it doesn't.
  for (let i = 0; i < 4; i++) {
    if (await catchMouse(stage)) return fps.set({ paused: false });
    await new Promise((done) => setTimeout(done, 400));
  }
  if (!hasCaught) fps.set({ loose: true, paused: false });
}

/** Over to the chat: the cursor is back while you type, and what you held down is let go. */
function openChat(): void {
  release();
  fps.set({ chatting: true });
  if (document.pointerLockElement) document.exitPointerLock();
}

/** Said, or thought better of: the mouse is caught again. Where the browser won't have that, it is the pause menu. */
export async function shutChat(): Promise<void> {
  if (!fps.get().chatting) return;
  fps.set({ chatting: false });
  if (!stage || fps.get().mode !== "play" || (await catchMouse(stage))) return;
  if (isFighting()) loosen();
}

/** Other guns, dearest wish first: in your hands at once at the start of a life, else from the next. */
export async function carry(wish: GunId[]): Promise<void> {
  fps.settings({ guns: wish });
  if (lineMode !== "play" || !line) return;
  const now = await line.loadout(wish);
  if (!now) return;
  guns = now;
  fps.set({ slots: now });
  // Handed over the counter, it is the one you hold.
  const picked = wish[0];
  if (fps.get().atHatch && picked && now.includes(picked)) controls.slot = GUNS[picked].slot;
  else if (!guns[controls.slot]) controls.slot = 1;
}

/** Other paint on your guns, there at once. Out of a fight it is kept for the next one. */
export async function paint(wish: Skins): Promise<void> {
  fps.settings({ skins: wish });
  if (lineMode !== "play" || !line) return;
  const skins = await line.paint(wish);
  if (skins) fps.set({ skins });
}

/** Buys something off the hatch; a gun goes into your hands at once. Throws with what the shop had to say. */
export async function buyAtHatch(item: Item): Promise<void> {
  if (!line || lineMode !== "play") return;
  const { owned, wallet } = await line.buy(item.id);
  hud.set({ wallet });
  fps.set({ owned: [...FREE_GUNS, ...owned] });
  if (item.slot !== "gun") return void refreshMe();
  const id = GUN_IDS[item.index]!;
  await carry([id, ...guns.filter((g): g is GunId => g !== null && GUNS[g].slot !== GUNS[id].slot)]);
}

/** The scoreboard as it stands. Over the open line, or one opened to ask. */
export async function readBoard(): Promise<BoardRow[]> {
  if (line) return line.board();
  const c = openArena();
  try {
    return await c.board();
  } finally {
    void c.dispose();
  }
}

/** You have changed clothes: the others are told. */
export const dressed = (): void => void line?.dress().catch(() => {});

/** Over somebody's shoulder: `id`'s, or whoever is there. */
export async function watch(id: number | null = null): Promise<void> {
  if (fps.get().mode === "play") return;
  hud.set({ panel: null, dialog: null, petMenu: false });
  sounds.wake();
  try {
    setMode("watch");
    emptySince = 0;
    fps.set({ watching: id, paused: false });
    await look("close");
  } catch (e) {
    goneOut(errorText(e));
  }
}

async function look(mode: "close" | "town"): Promise<void> {
  lineMode = mode;
  const w = await openLine().watch(mode);
  if (w) welcome(w);
}

function nextToWatch(step: 1 | -1): void {
  const ids = [...others.ghosts.keys()].filter((id) => id !== world.selfId).sort((a, b) => a - b);
  if (ids.length === 0) return;
  const at = ids.indexOf(fps.get().watching ?? -1);
  fps.set({ watching: ids[(at + step + ids.length) % ids.length]! });
}

// MARK: News

function settle(t: Truth): void {
  if (!me || fps.get().mode !== "play") return;
  const now = performance.now();
  const wasAlive = me.alive;
  const wasPlaced = me.placed;
  me.settle(t, guns);
  const sent = sentAt.get(t.seq);
  if (sent !== undefined) {
    for (const s of sentAt.keys()) if (s <= t.seq) sentAt.delete(s);
    const { ping } = fps.get();
    fps.set({ ping: Math.round(ping ? ping + (now - sent - ping) * 0.1 : now - sent) });
  }
  if ((!wasAlive || !wasPlaced || isDropped) && me.alive) {
    isDropped = false;
    // Back on your feet: look into the town, not at the nearest hedge.
    fell = null;
    hands = newHands();
    drawnAt = now;
    head.reset();
    controls.pitch = 0;
    controls.slot = guns[0] ? 0 : 1;
    if (solids) controls.yaw = openView(me.fighter.body.x, me.fighter.body.z, solids);
    fps.set({ killedBy: null });
    sounds.respawn();
  }
  fps.set({ hp: t.hp, alive: t.hp > 0 });
}

/** The way with the most room to run from (x, z): at the height of a knee, or it would be over the nearest wall. */
function openView(x: number, z: number, town: Solids): number {
  let best = 0;
  let longest = 0;
  for (let i = 0; i < 16; i++) {
    const yaw = (i / 16) * Math.PI * 2;
    const [dx, dy, dz] = rayOf(yaw, 0);
    const at = castTown({ x, y: 0.4, z, dx, dy, dz }, town, 40)?.at ?? 40;
    if (at > longest) [longest, best] = [at, yaw];
  }
  return best;
}

function onKill(k: KillNews): void {
  lastKill = k;
  const now = Date.now();
  const lineOf: FeedLine = { ...k, key: ++feedKey, at: now };
  const feed = [...fps.get().feed.filter((f) => now - f.at < FEED_MS), lineOf].slice(-FEED_MOST);
  fps.set({ feed });
  if (k.victim !== world.selfId || fps.get().mode !== "play" || !me) return;
  const { body } = me.fighter;
  fell = {
    at: performance.now(),
    x: body.x,
    y: body.y + eyeOf(body.duck),
    z: body.z,
    yaw: controls.yaw,
    pitch: controls.pitch,
  };
  const { royale } = fps.get();
  fps.set({
    alive: false,
    hp: 0,
    // Everyone still at it, and you were the last to go of the rest.
    place: isRoyale() && royale ? royale.alive : null,
    watching: k.killer,
    backAt: performance.now() + RESPAWN_MS,
    killedBy: k,
  });
  sounds.died();
}

function onHit(h: HitNews): void {
  if (h.boss) {
    const { gun, total } = h.boss;
    fps.set({
      bossDamage: { ...fps.get().bossDamage, [gun]: total },
      bossHit: { gun, damage: h.damage, head: h.head, at: performance.now() },
    });
  }
  live.hits.push(h);
  sounds.hit(h);
}

function onHurt(h: HurtNews): void {
  if (!me) return;
  const { body } = me.fighter;
  // Which way it came from, as you look: 0 ahead, positive to the left.
  // The circle has no side it comes from.
  if (h.by !== null || h.foe) {
    const angle = Math.atan2(h.x - body.x, h.z - body.z) - controls.yaw;
    head.flinch(angle, Math.min(1, 0.35 + h.damage / 60));
    live.hurts.push({ angle, damage: h.damage });
  }
  fps.set({ hp: h.hp });
  sounds.hurt(h.damage);
}

// MARK: Frames

/** Runs the shooter for a frame. True when it has the picture: the town's own walking waits. */
export function fpsFrame(now: number): boolean {
  const dt = last ? Math.min(250, now - last) : 16;
  last = now;
  tendLine(now);
  const { mode, entering } = fps.get();
  if (lineMode !== "none") {
    live.ghosts = others.update(now, laidDown);
    foes.update(others.shownAt(now), others.serverNow(now), fps.get().ping, now, popped, (orb) =>
      live.bursts.push(orb),
    );
    popped.clear();
    live.foes = foes.foes;
    live.orbs = foes.orbs;
    for (const shot of others.takeShots(now)) {
      // Your own you have already seen.
      if (shot.id === world.selfId && mode === "play") continue;
      live.shots.push({ ...shot, from: null, mine: false });
      if (shot.gun !== "knife") heard.set(shot.id, now);
      sounds.shot(shot.gun, muzzleOf(shot), false);
      if (shot.id === live.through) {
        hands.shots++;
      }
    }
  }
  // Nobody draws them just now (the 2D town in a hidden tab): they are not worth keeping.
  if (live.shots.length > 60) live.shots.length = 0;
  if (live.falls.length > 20) live.falls.length = 0;
  if (live.bursts.length > 60) live.bursts.length = 0;
  if (mode === "off") return entering;
  countDown();
  if (pace.push(dt, now)) graphics.setRuntime({ scaleMul: pace.scale });
  if (mode === "play") play(now, dt);
  else overShoulder(now, dt);
  sounds.listen(live.eye, live.yaw, others.ghosts, live.through, dt);
  return true;
}

const muzzleOf = (s: SeenShot): { x: number; y: number; z: number } => {
  const g = others.ghosts.get(s.id);
  return g ? { x: g.x, y: g.y + eyeOf(g.duck) - 0.1, z: g.z } : (s.ends[0] ?? live.eye);
};

/** Somebody isn't there any more: a body to lay down, if they died of it. */
function laidDown(ghost: Ghost): void {
  const who = fps.get().roster.find((f) => f.id === ghost.id);
  if (!who || who.alive) return;
  const by =
    lastKill?.victim === ghost.id && lastKill.killer !== null ? others.ghosts.get(lastKill.killer) : null;
  live.falls.push({ id: ghost.id, ghost: { ...ghost }, from: by ? { x: by.x, z: by.z } : null });
}

/** Keeps a line open while fighters pass by in your town, and none when there is nothing to see. */
function tendLine(now: number): void {
  if (fps.get().mode !== "off" || fps.get().entering) return;
  const isWanted = hud.get().fps > 0 && world.room === "town" && hud.get().status === "ready";
  if (isWanted) {
    idleSince = now;
    if (lineMode === "none") void look("town").catch(() => {});
  } else if (line && now - idleSince > LINGER_MS) closeLine();
}

function play(now: number, dt: number): void {
  const p = me;
  if (!p?.placed || !hasPicture(now)) return;
  const { paused, settings } = fps.get();
  if (!paused) turnAtEdge(dt / 1000);
  const n = clock.take(dt);
  let mustSend = false;
  for (let i = 0; i < n; i++) {
    const cmd: Command = {
      seq: ++seq,
      keys: paused ? 0 : takeKeys(),
      yaw: controls.yaw,
      pitch: controls.pitch,
      slot: controls.slot,
    };
    const { body } = p.fighter;
    const [wasUp, fallen, aim] = [!body.onGround, body.vy, aimOf(p.fighter, cmd)];
    const from = { x: body.x, y: body.y + eyeOf(body.duck), z: body.z };
    const done = p.press(cmd);
    outbox.push(cmd);
    if (!p.alive) continue;
    if (wasUp && p.fighter.body.onGround) {
      hands.landedAt = now;
      hands.landedHard = -fallen;
      head.land(-fallen);
      sounds.landed(-fallen);
    }
    if (done.swapped) {
      drawnAt = now;
      sounds.draw(gunNow(p), shapeNow(p));
    }
    if (done.startedReload) sounds.reload(gunNow(p));
    if (done.dry) sounds.dry();
    if (done.shot) {
      mustSend = true;
      hands.shots++;
      fired(from, aim, straysOf(done.shot, cmd.seq), done.shot.gun);
    }
  }
  // Every few ticks, seldom while nothing happens, or at once for a shot: that is judged by where the others stood on
  // this very picture.
  const [first, latest] = [outbox[0], outbox.at(-1)];
  const isIdle =
    latest?.keys === 0 && first?.keys === 0 && first.yaw === latest.yaw && first.pitch === latest.pitch;
  if (latest && (mustSend || outbox.length >= (isIdle ? SEND_IDLE : SEND_EVERY))) {
    const batch = writeBatch({ at: others.shownAt(now), commands: outbox });
    sentAt.set(latest.seq, now);
    outbox = [];
    void line?.input(batch).catch(() => {});
  }

  const { arms, body } = p.fighter;
  if (!p.alive || fell) {
    lookingOn = !p.alive && isRoyale() && (!fell || now - fell.at > FALL_FOR_MS);
    if (lookingOn) overShoulder(now, dt);
    else lying(now, dt);
    return;
  }
  lookingOn = false;
  const swing = p.swing(clock.share);
  const eye = p.eye(clock.share, dt);
  const gun = GUNS[gunNow(p)];
  const side = -(body.vx * Math.cos(controls.yaw) - body.vz * Math.sin(controls.yaw));
  head.step({ speed: p.speed, side, onGround: body.onGround, aim: swing.aim }, dt);
  live.eye.x = eye.x;
  live.eye.y = eye.y + head.lift;
  live.eye.z = eye.z;
  live.yaw = controls.yaw + swing.yaw + head.yaw;
  live.pitch = Math.min(PITCH_MAX, controls.pitch + swing.pitch + head.pitch);
  live.roll = head.roll;
  live.scoped = gun.scope && swing.aim > 0.8;
  widen(settings.fov, swing.aim, gun.aimZoom, body.sprinting && p.speed > 4.6, dt);
  live.through = world.selfId;

  const drawTicks = ticksOf(gun.drawMs);
  const skin = fps.get().skins[gun.id] ?? null;
  Object.assign(hands, {
    gun: gun.id,
    skin,
    drawn: Math.min(1, (now - drawnAt) / ((drawTicks * 1000) / 60)),
    reload: arms.reload > 0 ? 1 - (arms.reload - clock.share) / ticksOf(gun.reloadMs) : null,
    aim: swing.aim,
    speed: p.speed,
    onGround: body.onGround,
    sprinting: body.sprinting,
    duck: body.duck,
    empty: gun.mag > 0 && arms.rounds[arms.slot] === 0,
  } satisfies Partial<Hands>);
  live.hands = live.scoped ? null : hands;
  sounds.steps(p.speed, body.onGround, body.duck, body.sprinting, dt);

  fps.set({
    gun: gun.id,
    rounds: arms.rounds[arms.slot]!,
    reloading: arms.reload > 0,
    aiming: swing.aim > 0.5,
    scoped: live.scoped,
    spread: Math.round(coneNow(p) * 10) / 10,
    atHatch: isAtHatch(body, hatch),
  });
}

const gunNow = (p: Predictor): GunId => p.fighter.arms.guns[p.fighter.arms.slot] ?? "knife";
/** Which knife it is, for one that isn't the usual. */
const shapeNow = (p: Predictor) => skinAt(fps.get().skins[gunNow(p)])?.shape;

/** Half the cone a shot would stray in now, degrees: how wide the crosshair stands (`handleArms` has the real one). */
function coneNow(p: Predictor): number {
  const { arms, body } = p.fighter;
  const gun = GUNS[gunNow(p)];
  const calm = 1 - (1 - gun.aimSpread) * arms.aim;
  const moving = Math.min(1, Math.max(0, (p.speed - 0.9) / 3));
  return (
    (gun.spread * (1 - 0.3 * body.duck) + arms.bloom) * calm +
    gun.moveSpread * moving * (gun.scope ? 1 : 1 - 0.45 * arms.aim) +
    (body.onGround ? 0 : gun.airSpread)
  );
}

let wide = 1;
function widen(width: number, aim: number, zoom: number, isRunning: boolean, dt: number): void {
  wide += ((isRunning ? RUN_WIDER : 1) - wide) * (1 - Math.exp(-dt / 110));
  live.zoom = 1 + (zoom - 1) * aim;
  live.fov = heightOf(width, wide * live.zoom);
}

/** Your own shot, seen at once: where it goes for the eye. Whom it hits is for the server to say. */
function fired(
  from: { x: number; y: number; z: number },
  [yaw, pitch]: [number, number],
  strays: [number, number][],
  gunId: GunId,
): void {
  if (!solids) return;
  const { reach } = GUNS[gunId];
  const ends: SeenShot["ends"] = [];
  for (const [right, up] of strays) {
    const [dx, dy, dz] = rayOf(yaw - right, Math.min(PITCH_MAX, pitch + up));
    const ray = { ...from, dx, dy, dz };
    const wall = castTown(ray, solids, reach);
    let at = wall?.at ?? reach;
    let met: SeenShot["ends"][number]["met"] = wall?.stuff ?? "sky";
    for (const g of others.ghosts.values()) {
      if (g.id === world.selfId || isBreakout()) continue;
      if (!isRoyale() && live.teams.get(g.id) === live.myTeam) continue;
      const hit = castPerson(ray, g, at);
      if (hit) [at, met] = [hit.at, "person"];
    }
    for (const f of foes.foes.values()) {
      const hit = shootFoe(ray, f, at);
      if (hit) [at, met] = [hit.at, "person"];
    }
    ends.push({ x: from.x + dx * at, y: from.y + dy * at, z: from.z + dz * at, met });
  }
  live.shots.push({ id: world.selfId, gun: gunId, ends, from: { ...from }, mine: true });
  sounds.shot(gunId, null, true);
}

/** The foe that did it, as somewhere to look: the boss, or whichever robot is nearest. */
function foeOf(k: KillNews | null): { x: number; y: number; z: number } | undefined {
  if (!fell || (k?.gun !== "boss" && k?.gun !== "minion")) return undefined;
  let best: { x: number; y: number; z: number } | undefined;
  let near = Number.POSITIVE_INFINITY;
  for (const f of foes.foes.values()) {
    const far = Math.hypot(f.x - fell.x, f.z - fell.z);
    if (f.kind !== k.gun || far > near) continue;
    near = far;
    best = { x: f.x, y: f.kind === "boss" ? 1.8 : 0, z: f.z };
  }
  return best;
}

/** Dead: the picture sinks to the ground and turns to whoever did it. */
function lying(now: number, dt: number): void {
  if (!fell) return;
  live.hands = null;
  live.scoped = false;
  live.through = null;
  const t = Math.min(1, (now - fell.at) / 650);
  const sink = 1 - (1 - t) ** 3;
  const by = fps.get().killedBy;
  const killer = by?.killer == null ? foeOf(by) : others.ghosts.get(by.killer);
  if (killer) {
    const [dx, dz] = [killer.x - fell.x, killer.z - fell.z];
    fell.yaw = turnToward(fell.yaw, Math.atan2(dx, dz), dt, TURN_TO_MS);
    const up = Math.atan2(killer.y + 0.8 - live.eye.y, Math.hypot(dx, dz));
    fell.pitch = approach(fell.pitch, up, dt, TURN_TO_MS);
  }
  live.eye.x = fell.x;
  live.eye.y = fell.y + (0.42 - fell.y) * sink;
  live.eye.z = fell.z;
  live.yaw = fell.yaw;
  live.pitch = fell.pitch;
  live.roll = 0.22 * sink;
  live.zoom = 1;
  live.fov = heightOf(fps.get().settings.fov, 1);
  fps.set({ scoped: false, reloading: false });
}

/** Through somebody else's eyes, as far as their ticks tell. */
function overShoulder(now: number, dt: number): void {
  let id = fps.get().watching;
  let g = id === null ? undefined : others.ghosts.get(id);
  if (!g) {
    emptySince ||= now;
    // They are dead, or gone: wait a moment for them, then see through somebody else.
    if (id === null || now - emptySince > WAIT_FOR_MS || !fps.get().roster.some((f) => f.id === id))
      nextToWatch(1);
    id = fps.get().watching;
    g = id === null ? undefined : others.ghosts.get(id);
    live.hands = null;
    live.scoped = false;
    if (!g) return void fps.set({ alive: false, scoped: false });
  }
  emptySince = 0;
  const gun = GUNS[g.gun];
  if (live.through !== id || gunShown !== g.gun) {
    if (live.through !== id) hands = newHands();
    gunShown = g.gun;
    drawnAt = now;
  }
  const wants = g.aiming ? 1 : 0;
  hands.aim += Math.sign(wants - hands.aim) * Math.min(Math.abs(wants - hands.aim), dt / gun.aimMs);
  head.step(
    { speed: g.speed, side: -g.speed * Math.sin(g.heading), onGround: g.onGround, aim: hands.aim },
    dt,
  );
  live.through = id;
  live.eye.x = g.x;
  live.eye.y = g.y + eyeOf(g.duck) + head.lift;
  live.eye.z = g.z;
  live.yaw = g.yaw;
  live.pitch = g.pitch;
  live.roll = head.roll;
  live.scoped = gun.scope && hands.aim > 0.8;
  widen(fps.get().settings.fov, hands.aim, gun.aimZoom, g.sprinting && g.speed > 4.6, dt);
  const since = hands.reload === null ? 0 : hands.reload + dt / gun.reloadMs;
  Object.assign(hands, {
    gun: g.gun,
    skin: fps.get().roster.find((f) => f.id === id)?.skins[g.gun] ?? null,
    drawn: Math.min(1, (now - drawnAt) / gun.drawMs),
    reload: g.reloading ? Math.min(0.99, since) : null,
    speed: g.speed,
    onGround: g.onGround,
    sprinting: g.sprinting,
    duck: g.duck,
    empty: false,
  } satisfies Partial<Hands>);
  live.hands = live.scoped ? null : hands;
  fps.set({ gun: g.gun, alive: fps.get().mode === "watch", scoped: live.scoped, reloading: g.reloading });
}

// MARK: Keys

/** Once, as the page starts: `host` is what the picture is in. */
export function startFps(host: HTMLElement): void {
  stage = host;
  bindKeys(host, {
    up: () => fps.get().mode !== "off",
    // (A panel the town opens meanwhile waits until you are back in it: nothing shows it here.)
    active: () => (fps.get().mode === "watch" ? !fps.get().chatting : isFighting()),
    zoom: () => live.zoom,
    slots: () => fps.get().slots,
    lastSlot: () => me?.fighter.arms.last ?? 0,
    menu: () => {
      if (fps.get().mode === "watch") goneOut(null);
      else if (!fps.get().paused) pause();
      else if (fps.get().loose) void resume();
      else fps.set({ nudged: fps.get().nudged + 1 });
    },
    chat: openChat,
    looksOn: () => fps.get().mode === "watch" || lookingOn,
    next: nextToWatch,
    use: () => {
      if (fps.get().paused) void resume();
      else if (fps.get().atHatch) pause();
    },
    inspect: () => {
      if (!me?.alive || fps.get().reloading || fps.get().aiming) return;
      hands.lookedAt = performance.now();
      sounds.inspect(gunNow(me), shapeNow(me));
    },
  });
  document.addEventListener("pointerlockchange", () => {
    // In the town the mouse is the view's from behind, which also gives back a yes that comes too late (`game/mouse.ts`).
    if (fps.get().mode === "off") return;
    if (document.pointerLockElement === host) {
      // A yes can come late: to a loose mouse, or to somebody typing, who needs theirs.
      if (fps.get().mode !== "play" || fps.get().chatting) return document.exitPointerLock();
      hasCaught = true;
      dropMouse();
      fps.set({ loose: false });
    }
    // Escape lets go of the mouse without a word to the page: that is the pause menu.
    else if (isFighting() && !fps.get().loose) pause();
  });
  fps.subscribe(() => document.documentElement.classList.toggle("fps-fight", isFighting()));
  // One key too many next to W and the tab is gone: not without asking.
  window.addEventListener("beforeunload", (e) => {
    if (fps.get().mode === "play") e.preventDefault();
  });
  window.addEventListener("blur", () => {
    if (fps.get().mode === "play" && fps.get().loose) pause();
  });
}

/** The inside of it, for the radar and the QA scripts. */
export const fpsState = () => ({ me, others, foes, solids, clock, heard, hatch });
