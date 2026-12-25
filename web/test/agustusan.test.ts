import { expect, test } from "bun:test";
import {
  GAPURA,
  KERUPUK,
  KERUPUK_BITES,
  PANJAT,
  PANJAT_TOP,
  SACK,
  SACK_PAR_MS,
  TUMPENG,
} from "@tokenmaxxing/core/agustusan.ts";
import { FESTIVE } from "@tokenmaxxing/core/festive.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { frameAt, layerAt } from "./support.ts";

installHeadlessGlobals();
// A real (map-backed) localStorage: the headless stub forgets, and the medals are kept in it.
const kept = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  },
});
// Some of the 3D modules reach the network client, which reads the page origin on import.
Object.assign(globalThis.location, {
  origin: "http://localhost",
  search: "?theme=agustusan&day=08-17T12:00",
});

const { agustusanInteract, agustusanNow, blocksAgustusan, climberHeight, kerupukBites, medalsWon } =
  await import("../src/game/agustusan.ts");
const { hud } = await import("../src/store.ts");
const { festiveNpcAt, festiveNpcNow } = await import("../src/game/festive-npc.ts");
const { updateSelf } = await import("../src/game/input.ts");
const { world } = await import("../src/game/world.ts");
const { FestiveNpc3d } = await import("../src/render3d/town/festive-npc3d.ts");

function standAt(x: number, y: number): void {
  const me = { info: { id: 1 }, x, y, facing: "down", state: "idle", from: null };
  Object.assign(world, { room: "town", map: MAPS.town, selfId: 1, avatars: new Map([[1, me]]) });
}

test("on the 17th everything stands: flags, the gate, the lomba, the tumpeng", () => {
  const a = agustusanNow()!;
  expect(a.days).toBe(0);
  expect(a.stand).toEqual({ flags: true, gapura: true, lomba: true, play: true, tumpeng: true });
  expect(a.up).toBe(a.flags.length);
});

test("the props and Pak Budi block their tiles, nothing else on the square", () => {
  for (const s of [GAPURA.left, GAPURA.right, PANJAT, KERUPUK, SACK.start, TUMPENG])
    expect(blocksAgustusan(s.x, s.y), `${s.x},${s.y}`).toBe(true);
  const n = FESTIVE.agustusan.npc!;
  expect(festiveNpcAt(n.x, n.y)).toBe(true);
  expect(festiveNpcAt(n.x, n.y)).toBe(true);
  expect(blocksAgustusan(9, 5)).toBe(false);
  expect(blocksAgustusan(GAPURA.left.x + 1, GAPURA.left.y)).toBe(false);
});

test("a slip takes you down a step, never below the ground", () => {
  const random = Math.random;
  Math.random = () => 0.99;
  try {
    agustusanInteract(PANJAT.x, PANJAT.y);
    expect(hud.get().dialog).toContain("Slip");
    expect(climberHeight(performance.now())).toBe(0);
  } finally {
    Math.random = random;
  }
});

test("E on the pole climbs; a run of good grips reaches the top, wins the medal once, and the pole is reset", () => {
  const random = Math.random;
  Math.random = () => 0.1;
  try {
    for (let i = 0; i < PANJAT_TOP - 1; i++) {
      expect(agustusanInteract(PANJAT.x, PANJAT.y)).toBe(true);
      expect(hud.get().dialog).toContain("Up you go");
    }
    expect(medalsWon()).not.toContain("panjat");
    agustusanInteract(PANJAT.x, PANJAT.y);
    expect(hud.get().dialog).toContain("Medali Panjat pinang");
    expect(medalsWon()).toContain("panjat");
    expect(climberHeight(performance.now() + 5000)).toBe(0);
  } finally {
    Math.random = random;
  }
});

test("bites at the kerupuk count up and win the medal at the sixth", () => {
  for (let i = 1; i < KERUPUK_BITES; i++) {
    agustusanInteract(KERUPUK.x, KERUPUK.y);
    expect(hud.get().dialog).toContain(`Bite ${i} of ${KERUPUK_BITES}`);
  }
  expect(kerupukBites(performance.now())).toBe(KERUPUK_BITES - 1);
  agustusanInteract(KERUPUK.x, KERUPUK.y);
  expect(medalsWon()).toContain("kerupuk");
});

test("E on the start flag says the race is on; elsewhere on the square is not a prop", () => {
  expect(agustusanInteract(SACK.start.x, SACK.start.y)).toBe(true);
  expect(hud.get().dialog).toContain("Siap");
  expect(agustusanInteract(9, 5)).toBe(false);
});

test("the sack race ends at the finish without the 2D town being drawn, and wins its medal", () => {
  standAt(SACK.laneX0, SACK.y);
  agustusanInteract(SACK.start.x, SACK.start.y);
  updateSelf(performance.now());
  expect(medalsWon()).not.toContain("karung");
  standAt(SACK.laneX1, SACK.y);
  updateSelf(performance.now() + SACK_PAR_MS / 2);
  expect(hud.get().dialog).toContain("Medali Balap karung");
  expect(medalsWon()).toContain("karung");
});

test("the theme's NPC calls out in 3D to anyone near, and only to them", () => {
  const npc = festiveNpcNow()!;
  const layer = new FestiveNpc3d(layerAt((x, y) => [x, y]));
  standAt(npc.x + 1, npc.y);
  layer.update(frameAt(0));
  const calls = () => layer.signs().map((s) => s.text);
  expect(npc.lines).toContain(calls()[0]!);
  standAt(npc.x + 9, npc.y);
  expect(calls()).toEqual([]);
});
