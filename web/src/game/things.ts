/**
 * What is done with the things that stand about in town (`core/src/district.ts`), and by whom. E on one goes to the
 * server, which tells everybody in town; whoever draws a thing hears of it here (`onThing`) and shows it, with
 * `thing-sounds.ts` for what is heard. Your own use shows at once and is not shown again when the server's word of it
 * comes round, so an instrument answers the hand.
 */
import {
  type Thing,
  type ThingLeft,
  type ThingUsed,
  thingAt,
  thingById,
} from "@tokenmaxxing/core/district.ts";
import { conn } from "../net.ts";
import { hud } from "../store.ts";
import { act } from "./prompt.ts";
import { self, serverNow, world } from "./world.ts";

/** Which way each thing was last used and when, as far as anybody in town knows. */
const things = new Map<string, ThingLeft>();
export const wayNow = (id: string): number | undefined => things.get(id)?.way;

/**
 * Shows a use. `way` is which of the thing's `ways`, `who` the player's id. `isReplay`: it happened before you came (or
 * before this was drawn), and nobody is named: put the thing the way it stands, without the show and without a sound.
 * Only what `stays` as it is left is replayed. `at` is when it was, in the server's time (`serverNow`).
 */
export type OnThing = (way: number, who: number | null, isReplay: boolean, at: number) => void;

const listeners = new Map<string, Set<OnThing>>();
/** Hears of every use of thing `id` from now on, and at once of how it stands if that stays. Returns the way to stop. */
export function onThing(id: string, show: OnThing): () => void {
  const thing = thingById(id);
  if (!thing?.use) throw new Error(`nothing in town that can be used is called ${id}`);
  const all = listeners.get(id) ?? new Set();
  listeners.set(id, all.add(show));
  const left = things.get(id);
  if (left && thing.use.stays) show(left.way, null, true, left.at);
  return () => void all.delete(show);
}
function tell(id: string, { way, at }: ThingLeft, who: number | null, isReplay: boolean): void {
  for (const show of listeners.get(id) ?? []) show(way, who, isReplay, at);
}

const pickers = new Map<string, () => number>();
/** Says which way plain E uses thing `id`, when the next one round is not right: the note a tune has now. */
export function pickWay(id: string, pick: () => number): () => void {
  pickers.set(id, pick);
  return () => void pickers.delete(id);
}

interface Voice {
  /** What the key says, when not what the data has. */
  verb?: string;
  /** What the one who does it is told. */
  says(way: number): string;
}
const voices = new Map<string, () => Voice | null>();
/** Says what thing `id` says for itself at this hour, in place of its data (a flag after sunset); null for the data's own. */
export function speakFor(id: string, now: () => Voice | null): () => void {
  voices.set(id, now);
  return () => void voices.delete(id);
}
const verbNow = ({ id, use }: Thing): string => voices.get(id)?.()?.verb ?? use!.verb;

/** The snapshot's: how everything stands as you come into town. */
export function loadThings(state: Record<string, ThingLeft>): void {
  const before = [...things.keys()];
  things.clear();
  // What the server no longer knows of (it has begun afresh) stands as it does to begin with.
  for (const id of before)
    if (!state[id] && thingById(id)?.use?.stays) tell(id, { way: 0, at: 0 }, null, true);
  for (const [id, left] of Object.entries(state)) {
    things.set(id, left);
    tell(id, left, null, true);
  }
}

/** Uses of mine that were shown before the server's word of them came back. */
let sent: { thing: string; way: number; at: number }[] = [];
const ECHO_MS = 4_000;

/** The server's word that somebody used something. */
export function applyThing({ thing, way, userId }: ThingUsed): void {
  const left = { way, at: serverNow() };
  things.set(thing, left);
  if (userId === world.selfId) {
    const now = performance.now();
    sent = sent.filter((s) => now - s.at < ECHO_MS);
    const mine = sent.findIndex((s) => s.thing === thing && s.way === way);
    if (mine >= 0) return void sent.splice(mine, 1);
  }
  tell(thing, left, userId, false);
}

/** When I last used each: somebody at an instrument is not told about it again at every note. */
const usedAt = new Map<string, number>();
const PLAYING_MS = 4_000;

function doUse(thing: Thing, way: number): void {
  const now = performance.now();
  const isPlaying = now - (usedAt.get(thing.id) ?? Number.NEGATIVE_INFINITY) < PLAYING_MS;
  usedAt.set(thing.id, now);
  const mine = { thing: thing.id, way, at: now };
  sent.push(mine);
  tell(thing.id, { way, at: serverNow() }, world.selfId, false);
  const { says, keys } = thing.use!;
  const text = voices.get(thing.id)?.()?.says(way) ?? says[way] ?? says[0]!;
  // At an instrument the line stands over its keys: a dialog would take the next E to close it. The keys come with it,
  // or they would clear it as they come up (`updatePrompt`) for whoever clicked it from afar.
  if (!isPlaying)
    hud.set(keys ? { thingKeys: thing.id, thingLine: { text, at: Date.now() } } : { dialog: text });
  // biome-ignore lint/correctness/useHookAtTopLevel: an action of the server's, not a React hook
  conn
    .useThing(thing.id, way)
    .then((notice) => {
      if (notice) hud.set({ dialog: notice });
    })
    .catch(() => {});
}

/** The thing in front of me that can be used, the one I stand on, or the one my seat is drawn up to (a long table). */
function usable(): Thing | undefined {
  const me = self();
  if (!me || world.room !== "town" || (me.state !== "idle" && me.state !== "sit")) return undefined;
  const [dx, dy] = STEP[me.facing];
  const front = thingAt(me.x + dx, me.y + dy);
  if (front?.use) return front;
  if (me.state === "sit")
    return Object.values(STEP)
      .map(([sx, sy]) => thingAt(me.x + sx, me.y + sy))
      .find((t) => t?.use);
  const under = thingAt(me.x, me.y);
  return under?.is === "floor" && under.use ? under : undefined;
}
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;

/** The next way round. What stays as it is left stands at its first way until somebody uses it. */
function nextWay({ id, use }: Thing): number {
  const before = use!.stays ? 0 : -1;
  return ((wayNow(id) ?? before) + 1) % use!.ways;
}

/** E on a thing: what it does, or a look at it. */
export function thingInteract(x: number, y: number): boolean {
  if (world.room !== "town") return false;
  const thing = usable();
  if (thing) {
    return act(verbNow(thing), () => doUse(thing, pickers.get(thing.id)?.() ?? nextWay(thing)));
  }
  const seen = thingAt(x, y);
  // A seat, or a counter that pours, is `LEGEND`'s to answer for.
  if (!seen || seen.is) return false;
  return act(`Look at ${seen.name}`, () => hud.set({ dialog: seen.text }));
}

/** The thing in front of me whose ways are mine to choose between (`keys`): `ThingKeys.tsx` shows them as buttons. */
export function thingWithKeys(): string | null {
  const thing = usable();
  return thing?.use?.keys ? thing.id : null;
}

/** Way `way` of the thing in front of me. False when it has no such way, or none to choose between. */
export function playWay(way: number): boolean {
  const thing = usable();
  if (!thing?.use?.keys || way >= thing.use.ways) return false;
  return act(verbNow(thing), () => doUse(thing, way));
}

/** A digit, 1 for the first and 10 for the 0: that key of the thing in front of me. */
export const thingDigit = (digit: number): boolean => playWay(digit - 1);
