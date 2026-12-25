import { expect, test } from "bun:test";
import { lightAt, presetWeather, type Weather } from "@tokenmaxxing/core/sky.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const { Fx } = await import("../src/render3d/town/fx3d.ts");

const NOON = Date.UTC(2026, 9, 21, 10);

/** The town's sky with `weather` on, stepped by hand. */
function sky(first: Weather) {
  let weather = first;
  let t = 1000;
  const scene = new THREE.Scene();
  const stage = {
    name: "Town",
    scene,
    sun: new THREE.DirectionalLight(),
    hemi: new THREE.HemisphereLight(),
    target: new THREE.Vector3(),
  };
  const fx = new Fx(
    { stages: [stage], town: stage, current: () => "Town", applyNight() {} },
    { clock: () => NOON, weather: () => weather, light: lightAt },
  );
  const camera = new THREE.OrthographicCamera();
  fx.settle(t, camera);
  return {
    scene,
    run(seconds: number, fps: number, each?: () => void) {
      for (let i = 0; i < seconds * fps; i++) {
        t += 1 / fps;
        fx.update(1 / fps, t, camera);
        each?.();
      }
    },
    become: (w: Weather) => {
      weather = w;
    },
    // What is drawn is private to `Fx`, and drizzle, rain and storm differ in nothing else a test can see.
    shown: () => (fx as unknown as { shown: Weather }).shown,
  };
}

test("any weather gives way to any other within a few seconds, at any frame rate", () => {
  const kinds = ["clear", "cloudy", "fog", "drizzle", "rain", "storm", "snow"];
  for (const fps of [10, 60])
    for (const from of kinds)
      for (const to of kinds) {
        const s = sky(presetWeather(from)!);
        const next = presetWeather(to)!;
        s.become(next);
        s.run(5, fps);
        expect(s.shown().kind, `${from} to ${to} at ${fps} fps`).toBe(next.kind);
        expect(s.shown().intensity, `${from} to ${to} at ${fps} fps`).toBeCloseTo(next.intensity, 1);
      }
});

test("lightning strikes again and again on one geometry and one material", () => {
  const s = sky(presetWeather("storm")!);
  const bolts = new Set<unknown>();
  const held = new Set<unknown>();
  s.run(60, 10, () => {
    s.scene.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if (!m.isMesh || m.material.color?.getHexString() !== "f4f7ff") return;
      bolts.add(m);
      held.add(m.geometry).add(m.material);
    });
  });
  expect(bolts.size).toBeGreaterThan(20);
  expect(held.size).toBe(2);
});
