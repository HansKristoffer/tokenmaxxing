import { afterEach, expect, setDefaultTimeout, setSystemTime, test } from "bun:test";
import { FESTIVE, type FestiveId } from "@tokenmaxxing/core/festive.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { specialOn } from "@tokenmaxxing/core/tavern.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { frameAt, layerAt } from "./support.ts";

installHeadlessGlobals();
// Midday by the pin, evening by the clock (`EVENING`).
Object.assign(globalThis.location, { search: "?clock=12:30" });
const EVENING = new Date("2026-10-21T18:00:00Z");
setSystemTime(EVENING);

/** Every text written on a canvas. */
const written: string[] = [];
const make = document.createElement.bind(document);
const pen = new Proxy(make("canvas").getContext("2d") as object, {
  get: (g, k) => {
    if (k === "fillText") return (text: string) => void written.push(text);
    if (k === "measureText") return (text: string) => ({ width: text.length * 10 });
    return Reflect.get(g, k);
  },
});
Object.assign(document, {
  createElement: (tag: string) =>
    Object.assign(make(tag), {
      getContext: () => pen,
      remove() {},
      append() {},
      classList: { add() {}, remove() {}, toggle() {} },
    }),
});
setDefaultTimeout(60_000);

const { buildTownView } = await import("../src/render3d/town/room-town.ts");
const { FestiveNpc3d } = await import("../src/render3d/town/festive-npc3d.ts");
const { hud } = await import("../src/store.ts");
const { polseSign } = await import("../src/game/world-logic.ts");

afterEach(() => {
  setSystemTime(EVENING);
  hud.set({ festivePin: null, dialog: null });
});

test("the built town shows the statue's sign, the day's special, and a street on the pinned clock", () => {
  const view = buildTownView("town", { map: MAPS.town, companies: [], minutes: () => 0 });
  const labels: { textContent: string }[] = [];
  const overlay = {
    layer: { append() {} },
    make: () => {
      const el = document.createElement("div");
      labels.push(el);
      return el;
    },
    place: () => true,
    project: () => [0, 0],
  };
  view.frame!({ ...frameAt(1), camera: new THREE.OrthographicCamera(), overlay } as never);

  const statue = view.liveSigns!().find((s) => s.key === "statue")!;
  expect(statue.text).toBeTruthy();
  statue.onClick!();
  expect(hud.get().dialog).toBeTruthy();

  expect(written.join(" ")).toContain(specialOn(EVENING));
  expect(labels.map((l) => l.textContent)).toContain(polseSign(true));
  view.dispose();
});

test("every theme's NPC has its name over its tile in 3D, a button that talks", () => {
  const days: Record<FestiveId, string> = {
    halloween: "10-31",
    christmas: "12-22",
    nytar: "12-31",
    paaske: "04-04",
    befrielsen: "05-04",
    sanktHans: "06-23",
    agustusan: "08-17",
  };
  const layer = new FestiveNpc3d(layerAt((x, y) => [x, y]));
  layer.update(frameAt(0));
  expect(layer.signs()).toEqual([]);
  for (const [id, day] of Object.entries(days) as [FestiveId, string][]) {
    hud.set({ festivePin: `${id}@${day}`, dialog: null });
    layer.update(frameAt(0));
    const npc = FESTIVE[id].npc!;
    const sign = layer.signs()[0]!;
    expect(sign.text, id).toBe(npc.name);
    expect([sign.at[0], sign.at[2]], id).toEqual([npc.x, npc.y]);
    sign.onClick!();
    expect(hud.get().dialog, id).toStartWith(npc.name);
  }
  layer.dispose();
});
