import { type GameMap, setTown } from "@tokenmaxxing/core/maps.ts";
import { type Door, setHq, setOffice } from "@tokenmaxxing/core/office.ts";
import { SHOPS, shopOfRoom } from "@tokenmaxxing/core/shoprooms.ts";
import { stepPace } from "@tokenmaxxing/core/street.ts";
import {
  type ChatLine,
  type CompanyInfo,
  commonOfRoom,
  companyOfRoom,
  type Drop,
  defaultLook,
  dropCovers,
  type Facing,
  type Houses,
  JUMP_MS,
  type Moves,
  mapOf,
  ownerOfOffice,
  type PlayerInfo,
  type PlayerPos,
  type PlayerState,
  type PlayerView,
  type RoomId,
  RUN_STEP_MS,
  SNEAK_STEP_MS,
  type Snapshot,
  setDrops,
  WALK_STEP_MS,
  type WorldGame,
} from "@tokenmaxxing/core/world.ts";
import { clamp, lerp } from "hanzio";
import { setMerchCompanies } from "../art/merch.ts";
import { storage } from "../storage.ts";
import { hud } from "../store.ts";
import { emojiOnly } from "./emoji.ts";
import { type Left, leave, ownStep } from "./trail.ts";

/** Someone in the room, as drawn: a logical tile plus an in-flight step. */
export interface Avatar {
  info: PlayerInfo;
  x: number;
  y: number;
  facing: Facing;
  state: PlayerState;
  from: { x: number; y: number; at: number; ms: number } | null;
  /** Steps received but not yet walked (remote players). */
  queue: PlayerPos[];
  bubble: { text: string; until: number } | null;
  /** An emoji-only line, bursting around them. */
  burst: { emojis: string[]; at: number } | null;
  warp: { at: number; out: boolean } | null;
  /** When their current hop started. */
  jump: number | null;
  /** Mine only, walking freely in the follow view (`stroll.ts`): where the figure is between the tiles. */
  free?: { x: number; y: number; a: number; speed: number; onPath: boolean };
}

const BUBBLE_MS = 6000;
export const WARP_MS = 300;

export const world = {
  room: "town" as RoomId,
  selfId: 0,
  map: mapOf("town") as GameMap,
  avatars: new Map<number, Avatar>(),
  /** Avatars playing their warp-out before disappearing. */
  leaving: [] as Avatar[],
  /** Offline players asleep in the room who aren't in `avatars`: the Inn sends them as a number. */
  asleep: 0,
  companies: new Map<number, CompanyInfo>(),
  /** Town only: who is inside each company house, drawn through its walls. */
  houses: {} as Houses,
  officeLights: new Set<number>(),
  /** Waiting for the server to move us through a door. */
  portalPending: false,
  /** Games on show in town: their tables or arenas, players and status. */
  games: new Map<number, WorldGame>(),
  /** A line said at a game's table itself ("🤝 Draw"), shown over the table briefly. */
  tableBubbles: new Map<number, { text: string; until: number }>(),
  /** In an office: whose it is, and whether it's open. */
  owner: null as Snapshot["owner"],
  /** In a building: its office doors, with the names drawn over them. */
  doors: [] as Door[],
  /** What's on the floor: furniture (drawn from the map) and parcels. */
  drops: [] as Drop[],
  /** The tiles we just walked off, in this room (`trail.ts`). */
  trail: [] as Left[],
};

/** Someone's look: as seen in the world, or their default while they're not in it. */
export const lookOf = (userId: number) => world.avatars.get(userId)?.info.look ?? defaultLook(userId);

const avatarOf = (v: PlayerView, now: number, warp: boolean): Avatar => ({
  info: v,
  x: v.x,
  y: v.y,
  facing: v.facing,
  state: v.state,
  from: null,
  queue: [],
  bubble: null,
  burst: null,
  jump: null,
  warp: warp ? { at: now, out: false } : null,
});

export const self = (): Avatar | undefined => world.avatars.get(world.selfId);

/** How near you hear somebody in town call out, in tiles, and how long before they say the next thing. */
const EARSHOT = 4;
const CALL_MS = 6000;
/** What somebody standing at `at` calls out to me now, or null while I am not near. */
export function callOf(at: { x: number; y: number }, lines: readonly string[], now: number): string | null {
  const me = self();
  if (!me || Math.abs(me.x - at.x) + Math.abs(me.y - at.y) > EARSHOT) return null;
  return lines[Math.floor(now / CALL_MS) % lines.length] ?? null;
}

const OFFICE_HINT_KEY = "tokenmaxxing.officeHint";

/** `asked`: when I asked for it (my clock), for one that answers a call. */
export function loadSnapshot(s: Snapshot, asked = Number.NEGATIVE_INFINITY): void {
  const now = performance.now();
  const changedRoom = s.room !== world.room || world.selfId === 0;
  world.room = s.room;
  world.selfId = s.selfId;
  if (changedRoom) world.trail.length = 0;
  world.owner = s.owner;
  setCompanies(s.companies);
  const company = companyOfRoom(s.room);
  if (company !== null) setHq(company, s.doors);
  if (s.owner) setOffice(s.owner.id, s.owner.tier, s.owner);
  world.doors = s.doors;
  setDrops(s.room, s.drops);
  world.drops = s.drops;
  world.map = mapOf(s.room);
  const bubbles = new Map([...world.avatars].map(([id, a]) => [id, a.bubble]));
  world.avatars = new Map(
    s.players.map((p) => {
      const a = avatarOf(p, now, false);
      if (!changedRoom) a.bubble = bubbles.get(p.id) ?? null;
      return [p.id, a];
    }),
  );
  world.leaving = [];
  world.asleep = s.asleep;
  world.portalPending = false;
  world.houses = s.houses;
  world.officeLights = new Set(s.officeLights);
  world.games = new Map(s.games.map((g) => [g.id, g]));
  gamesChanged();
  // The first time in your own office, how to furnish it.
  const hint = changedRoom && s.room === `office:${s.selfId}` && !storage.getItem(OFFICE_HINT_KEY);
  if (hint) storage.setItem(OFFICE_HINT_KEY, "1");
  hud.set({
    room: s.room,
    occupancy: s.occupancy,
    fps: s.fps,
    royale: s.royale,
    breakout: s.breakout,
    races: s.races,
    practices: s.practices,
    agentsRunning: s.agents.running,
    // It was written between my asking and now: a clock that fits is left alone, so a slow line doesn't set it wrong.
    clockSkew: clamp(hud.get().clockSkew, asked - s.now, Date.now() - s.now),
    weather: s.weather,
    seasonDay: s.seasonDay ?? null,
    festivePin: s.festivePin ?? null,
    chat: s.chat,
    ...(changedRoom
      ? {
          banner: { text: roomName(s.room), at: Date.now() },
          dialog: hint ? "Drop furniture from your Bag to furnish your office." : null,
        }
      : {}),
  });
}

let townPlots = "";

/** The companies, and the town grown (or shrunk) to fit their plots. */
export function setCompanies(list: CompanyInfo[]): void {
  world.companies = new Map(list.map((c) => [c.id, c]));
  setMerchCompanies(list);
  const plots = list.map((c) => c.plot).sort((a, b) => a - b);
  if (plots.join() !== townPlots) {
    townPlots = plots.join();
    setTown(plots);
    if (world.room === "town") world.map = mapOf("town");
  }
  hud.set({ companies: list });
}

/** Only a company's tokens today moved: its sign in town reads them, and nothing is worked out again. */
export function setCompanyToday({ id, todayTokens }: Pick<CompanyInfo, "id" | "todayTokens">): void {
  const company = world.companies.get(id);
  if (company) company.todayTokens = todayTokens;
}

export function roomName(room: RoomId): string {
  if (room === "town") return "Town square";
  if (room === "inn") return "The Tavern";
  if (room === "upstairs") return "Upstairs";
  if (room === "basement") return "The Basement";
  if (room === "dungeon") return "Raid Dungeon";
  if (room === "julemarked") return "Julemarked";
  const shop = shopOfRoom(room);
  if (shop) return SHOPS[shop].name;
  const common = commonOfRoom(room);
  if (common !== null) {
    const name = world.companies.get(common)?.name;
    return name ? `${name}'s common room` : "Common room";
  }
  if (ownerOfOffice(room) !== null)
    return room === world.room && world.owner ? `${world.owner.name}'s office` : "An office";
  const company = world.companies.get(Number(room.slice(3)));
  return company ? `${company.name}'s house` : "Company house";
}

/** One tick of changes from the server. */
export function applyMoves(m: Moves): void {
  if (m.room !== world.room) return;
  if (m.asleep !== undefined) world.asleep = m.asleep;
  const now = performance.now();
  for (const id of m.leave) {
    const a = world.avatars.get(id);
    if (!a || id === world.selfId) continue;
    world.avatars.delete(id);
    world.leaving.push({ ...a, warp: { at: now, out: true } });
  }
  for (const v of m.join) {
    if (v.id === world.selfId) continue;
    world.avatars.set(v.id, avatarOf(v, now, true));
  }
  for (const pos of m.m) {
    const a = world.avatars.get(pos[0]);
    if (!a) continue;
    if (pos[0] === world.selfId) reconcileSelf(a, pos);
    // In a car they are where it is, at once: nobody walks after it step by step.
    else if (pos[4] === "drive" || a.state === "drive") {
      const [, x, y, facing, state] = pos;
      a.queue.length = 0;
      Object.assign(a, { x, y, facing, state, from: null });
    } else {
      a.queue.push(pos);
      // Past six queued steps the oldest go, so a remote player catches up instead of falling further behind.
      if (a.queue.length > 6) a.queue.splice(0, a.queue.length - 6);
    }
  }
}

/** The server moved us (to bed, off a seat): take its word unless it's a step we already made. */
function reconcileSelf(a: Avatar, [, x, y, facing, state]: PlayerPos): void {
  if (state === a.state && ownStep(world.trail, a, x, y, performance.now())) return;
  world.trail.length = 0;
  Object.assign(a, { x, y, facing, state, from: null });
}

export function applyInfo(info: PlayerInfo): void {
  if (world.owner?.id === info.id) world.owner.desk = info.desk;
  const a = world.avatars.get(info.id);
  if (a) a.info = info;
  if (info.id === world.selfId && hud.get().dancing !== info.dance) hud.set({ dancing: info.dance });
}

/** Starts (or with 0 stops) my own dance on screen at once; the server's `info` confirms it, or puts it back. */
export function showMyDance(index: number): void {
  const me = world.avatars.get(world.selfId);
  if (me && me.info.dance !== index) me.info = { ...me.info, dance: index, danceSince: Date.now() };
  if (hud.get().dancing !== index) hud.set({ dancing: index });
}

export function applyChat(line: ChatLine): void {
  if (line.room !== world.room) return;
  // The chat keeps its last 100 lines.
  hud.set((s) => ({ chat: [...s.chat.slice(-99), line] }));
  applyBubble(line);
}

/** Something said over someone's head: a bubble, or a burst if it's only emoji. Bots only talk this way. */
export function applyBubble(e: { userId: number; text: string }): void {
  const a = world.avatars.get(e.userId);
  if (!a) return;
  const emojis = emojiOnly(e.text);
  if (emojis) a.burst = { emojis, at: performance.now() };
  else a.bubble = { text: e.text, until: performance.now() + BUBBLE_MS };
}

/** Starts a one-tile step animation. */
export function beginStep(a: Avatar, x: number, y: number, ms: number): void {
  const now = performance.now();
  if (a.info.id === world.selfId) leave(world.trail, a.x, a.y, now);
  a.from = { x: a.x, y: a.y, at: now, ms };
  a.x = x;
  a.y = y;
}

export const stepping = (a: Avatar, now: number): boolean => a.from !== null && now < a.from.at + a.from.ms;

/** Where to draw an avatar right now, in tiles. */
export function drawPos(a: Avatar, now: number): { x: number; y: number } {
  if (a.free) return a.free;
  if (!a.from || now >= a.from.at + a.from.ms) return { x: a.x, y: a.y };
  const t = (now - a.from.at) / a.from.ms;
  return { x: lerp(a.from.x, a.x, t), y: lerp(a.from.y, a.y, t) };
}

/** Someone else hopped (our own hops start locally). */
export function applyJump(id: number): void {
  const a = world.avatars.get(id);
  if (a && id !== world.selfId) a.jump = performance.now();
}

/** Remote players walk their queued steps; long queues catch up at running pace. */
export function advanceRemotes(now: number): void {
  for (const a of world.avatars.values()) {
    if (a.info.id === world.selfId || stepping(a, now)) continue;
    const next = a.queue.shift();
    if (!next) {
      a.from = null;
      continue;
    }
    const [, x, y, facing, state] = next;
    a.facing = facing;
    a.state = state;
    // A tile away, straight or diagonally: one step, walked.
    if (Math.max(Math.abs(x - a.x), Math.abs(y - a.y)) === 1) {
      let ms = a.queue.length > 1 ? RUN_STEP_MS : WALK_STEP_MS;
      if (a.info.sneaking) ms = SNEAK_STEP_MS;
      const length = x !== a.x && y !== a.y ? Math.SQRT2 : 1;
      beginStep(a, x, y, ms * length * stepPace(a.info.polseUntil, serverNow()));
    } else {
      Object.assign(a, { x, y, from: null });
    }
  }
  if (world.leaving.length) world.leaving = world.leaving.filter((a) => now - a.warp!.at < WARP_MS);
}

export const avatarAt = (x: number, y: number): Avatar | undefined =>
  [...world.avatars.values()].find((a) => a.x === x && a.y === y && a.info.id !== world.selfId);

export const dropAt = (x: number, y: number): Drop | undefined =>
  world.drops.find((d) => dropCovers(d, x, y));

/** Dropped here, or taken: dropped furniture is in the map, so it's shown again. */
export function applyDrop(d: Drop): void {
  if (d.room === world.room) showDrops([...world.drops.filter((o) => o.id !== d.id), d]);
}

export function applyPickup(id: number): void {
  if (world.drops.some((d) => d.id === id)) showDrops(world.drops.filter((d) => d.id !== id));
}

function showDrops(drops: Drop[]): void {
  world.drops = drops;
  setDrops(world.room, drops);
  world.map = mapOf(world.room);
}

export function applyGame(g: WorldGame): void {
  world.games.set(g.id, g);
  gamesChanged();
}

/** A game ended: its table goes, and coins burst around the winners (who hop, after a race). */
export function applyGameOver(id: number, winners: number[]): void {
  const race = world.games.get(id)?.game === "sprint";
  world.games.delete(id);
  gamesChanged();
  world.tableBubbles.delete(id);
  for (const w of winners) {
    const a = world.avatars.get(w);
    if (!a) continue;
    a.burst = { emojis: ["🪙"], at: performance.now() };
    if (race) {
      a.jump = performance.now();
      // A second hop once the first one has landed, so the winner hops twice.
      setTimeout(() => {
        a.jump = performance.now();
      }, JUMP_MS + 60);
    }
  }
}

/** Something said in a game: over the player who said it, or over the table. */
export function applyCallout(e: { id: number; userId: number | null; text: string }): void {
  const until = performance.now() + BUBBLE_MS;
  const a = e.userId === null ? undefined : world.avatars.get(e.userId);
  if (a) a.bubble = { text: e.text, until };
  else world.tableBubbles.set(e.id, { text: e.text, until });
}

/** Each player's games, in the world's order: worked out again only once the games change. */
let byPlayer: Map<number, WorldGame[]> | null = null;
const NO_GAMES: readonly WorldGame[] = [];

function gamesChanged(): void {
  byPlayer = null;
}

/** The games `userId` is in, in the order `world.games` has them. */
export function gamesOf(userId: number): readonly WorldGame[] {
  if (!byPlayer) {
    byPlayer = new Map();
    for (const g of world.games.values()) {
      for (const p of g.players) {
        const list = byPlayer.get(p);
        if (!list) byPlayer.set(p, [g]);
        else if (list.at(-1) !== g) list.push(g);
      }
    }
  }
  return byPlayer.get(userId) ?? NO_GAMES;
}

/** "🎮 ★★ ✓" over someone at a game table, "🏁 2nd · 412M" for someone in a battle. */
export function gameTag(userId: number): string | null {
  const g = gamesOf(userId)[0];
  if (!g) return null;
  const status = g.status[userId];
  return `${g.spot.kind === "arena" ? "🏁" : "🎮"}${status ? ` ${status}` : ""}`;
}

/** Now on the server's clock. */
export const serverNow = (): number => Date.now() - hud.get().clockSkew;
