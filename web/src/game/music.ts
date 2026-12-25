import { THEME_STEPS, type Theme, themeOf } from "@tokenmaxxing/core/themes.ts";
import type { RoomId } from "@tokenmaxxing/core/world.ts";
import { festiveNow } from "./festive.ts";
import { audio, musicOut, playSteps, wakeOnInput } from "./jukebox.ts";
import { tavernNow } from "./tavern-clock.ts";

/**
 * The background music: each kind of room has a looping 8-bit theme (`core/src/themes.ts`), played with
 * the jukebox's WebAudio voices. The Tavern's jukebox takes over while it's on (`duck`).
 */

let watcher: ReturnType<typeof setInterval> | null = null;
let voice: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let room: RoomId | null = null;
let ducked = false;
let current: Theme["id"] | null = null;

function halt(): void {
  if (timer) clearInterval(timer);
  timer = null;
  current = null;
  voice?.disconnect();
  voice = null;
}

function sync(): void {
  const theme = room && !ducked ? themeOf(room, festiveNow()?.id, tavernNow()) : null;
  // Moving between two rooms with the same theme (a house to another house) keeps it playing.
  if ((theme?.id ?? null) === current) return;
  halt();
  const c = theme ? audio() : null;
  const parent = musicOut();
  if (!theme || !c || !parent) return;
  const out = c.createGain();
  out.connect(parent);
  voice = out;
  current = theme.id;
  wakeOnInput(c);
  timer = playSteps(c, theme, { loop: THEME_STEPS, elapsed: 0, leadGain: 0.4, bassGain: 0.7, out });
}

/** Plays the theme for the room I'm in (it starts over only when the theme changes). */
export function playRoomMusic(next: RoomId): void {
  room = next;
  if (!watcher) watcher = setInterval(sync, 1000);
  sync();
}

/** Quiets the background while the jukebox plays, and brings it back after. */
export function duckMusic(on: boolean): void {
  ducked = on;
  sync();
}

/** Stops the music (the connection dropped). */
export function stopRoomMusic(): void {
  room = null;
  if (watcher) clearInterval(watcher);
  watcher = null;
  halt();
}
