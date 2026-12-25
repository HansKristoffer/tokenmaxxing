import { beforeAll, expect, test } from "bun:test";
import * as THREE from "three";
import { trackAdditions } from "../src/render3d/perf/bake.ts";
import { view } from "../src/render3d/perf/freeze.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { resolveSettings } from "../src/settings/graphics.ts";

installHeadlessGlobals();
trackAdditions();

let Pipeline: typeof import("../src/render3d/engine/pipeline.ts").Pipeline;
let Renderer3D: typeof import("../src/render3d/index.ts").Renderer3D;
beforeAll(async () => {
  ({ Pipeline } = await import("../src/render3d/engine/pipeline.ts"));
  ({ Renderer3D } = await import("../src/render3d/index.ts"));
});

/** A classic-style pipeline without WebGL: it draws nothing, and keeps its books as the real one does. */
function headless(shadowSize: number) {
  const gl = {
    shadowMap: { enabled: true, needsUpdate: false },
    setRenderTarget() {},
    clear() {},
    render() {},
  };
  const uniforms = new Proxy({}, { get: () => ({ value: new THREE.Vector2() }) });
  const pipe = Object.create(Pipeline.prototype);
  return Object.assign(pipe, {
    renderer: gl,
    style: "classic",
    opts: { shadowSize, shadowEvery: 2, blob: true },
    voxOpts: {},
    crease: 0,
    quad: { material: { uniforms } },
    color: { width: 100, height: 100 },
    setSize() {},
    targets() {},
    steady: { hold() {}, release() {}, slid: new THREE.Vector2() },
    lowSize: new THREE.Vector2(),
    followed: [],
    shot: null,
    lights: new WeakMap(),
    splits: new WeakMap(),
    blobSets: new WeakMap(),
    crowds: new WeakMap(),
    rankPool: [],
    rank: [],
    ndc: new THREE.Vector3(),
    ball: new THREE.Sphere(),
    frustum: new THREE.Frustum(),
    viewMatrix: new THREE.Matrix4(),
    seesFn: () => false,
    plan: null,
    planScratch: {},
    shadowsWere: null,
    mode: null,
    lastScene: null,
    frameNo: 0,
    drawn: 0,
    last: {},
  });
}

const camera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 100);
camera.position.y = 50;
camera.lookAt(0, 0, 0);

function roomScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.userData.room = {};
  return scene;
}

test("coming back to a room, the shadow is under who stands there now", () => {
  const pipe = headless(0);
  const [town, inn] = [roomScene(), roomScene()];
  const person = (x: number) => {
    const actor = new THREE.Group();
    actor.userData.actor = true;
    actor.position.x = x;
    return actor;
  };
  const shadowsAt = () => {
    const { mesh } = pipe.blobSets.get(town);
    return Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]);
  };
  const draw = (scene: THREE.Scene, frames: number) => {
    for (let i = 0; i < frames; i++) pipe.render(scene, camera, 100, 100);
  };
  const me = person(1);
  town.add(me);
  draw(town, 200);
  expect(shadowsAt()).toEqual([1]);
  me.removeFromParent();
  draw(inn, 30);
  town.add(person(7));
  draw(town, 1);
  expect(shadowsAt()).toEqual([7]);
});

test("drawing another room ahead does not hold up the shadows of who moves in this one", () => {
  const pipe = headless(2048);
  const lit = () => {
    const scene = roomScene();
    const sun = new THREE.DirectionalLight();
    sun.userData.sun = true;
    sun.position.set(1, 9, 1);
    scene.add(sun, sun.target);
    scene.userData.splitReady = true;
    return { scene, sun };
  };
  const [inn, town] = [lit(), lit()];
  /** Draws a frame, and gives the maps it asks for as three would; says whether the live one was asked for. */
  const draw = ({ scene, sun }: ReturnType<typeof lit>): boolean => {
    pipe.render(scene, camera, 100, 100);
    const map = { dispose() {} } as unknown as THREE.WebGLRenderTarget;
    sun.shadow.map ??= map;
    const split = pipe.splits.get(scene);
    if (split) split.dyn.shadow.map ??= map;
    return pipe.plan?.live === true;
  };
  for (let i = 0; i < 200; i++) draw(inn);
  draw(town);
  expect([draw(inn), draw(inn)]).toContain(true);
});

test("a preview's camera does not decide what the world's people animate for", () => {
  const pipe = headless(0);
  const kept = { ...view };
  const sees = () => true;
  try {
    Object.assign(view, { sees, pxPerUnit: 33 });
    pipe.render(new THREE.Scene(), camera, 600, 420);
    expect(view).toEqual({ sees, pxPerUnit: 33, frame: kept.frame });
    pipe.render(roomScene(), camera, 600, 420);
    expect(view.sees).toBe(pipe.seesFn);
    expect(view.pxPerUnit).toBe(15);
  } finally {
    Object.assign(view, kept);
  }
});

test("a room built ahead does not outlive the graphics tier it was built for", () => {
  const stage = () => ({
    disposed: 0,
    applySettings() {},
    dispose() {
      this.disposed++;
    },
  });
  const [ahead, town] = [stage(), stage()];
  const renderer = Object.assign(Object.create(Renderer3D.prototype), {
    entities: {},
    pipe: { configure() {} },
    detail: null,
    stage: null,
  });
  renderer.setQuality(resolveSettings("high", {}));
  Object.assign(renderer, {
    ahead: { stage: ahead },
    town: { stage: town },
    warming: { stage: ahead },
    warmed: "town",
  });
  renderer.setQuality(resolveSettings("ultra", {}));
  expect([ahead.disposed, town.disposed]).toEqual([0, 0]);
  renderer.setQuality(resolveSettings("medium", {}));
  expect([ahead.disposed, town.disposed]).toEqual([1, 1]);
  expect(renderer).toMatchObject({ ahead: null, town: null, warming: null, warmed: "" });
});
