/**
 * What a Battle Royale adds to the town: the wall that closes in, seen from inside and out, a line on the ground where
 * the next one will be, and the kits, each under a light one can find it by.
 */
import { circleAt, type Royale } from "@tokenmaxxing/core/fps/royale.ts";
import * as THREE from "three";
import { disposeObject } from "../engine/dispose.ts";
import { Model } from "../kit/kit.ts";

/** How high the wall stands, tiles. */
const HIGH = 16;
const SIDES = 96;
/** Nearer than this a kit's light is off: one has found it. */
const BEAM_NEAR = 1.6;

const WALL_VERT = /* glsl */ `
varying vec2 vAt;
varying vec3 vWorld;
void main() {
  vAt = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** A curtain of code: columns that fall, brighter at the foot, so its distance can be judged. */
const WALL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uRound;
varying vec2 vAt;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // Squares of the same size however small the ring has become.
  float along = vAt.x * uRound;
  vec2 cell = vec2(floor(along * 2.4), floor(vWorld.y * 2.4));
  float fall = fract(hash(vec2(cell.x, 3.0)) + uTime * (0.12 + 0.18 * hash(vec2(cell.x, 9.0))) + cell.y * 0.045);
  float bit = step(0.42, hash(cell + floor(uTime * 1.5)));
  float lit = bit * smoothstep(0.55, 1.0, fall);
  float foot = exp(-vWorld.y * 1.4);
  float fade = 1.0 - smoothstep(3.0, ${HIGH.toFixed(1)}, vWorld.y);
  vec3 color = mix(vec3(0.42, 0.24, 1.0), vec3(0.35, 0.9, 1.0), lit) * (1.0 + lit * 1.6 + foot * 1.4);
  gl_FragColor = vec4(color, (0.16 + 0.42 * lit + 0.45 * foot) * fade);
  #include <colorspace_fragment>
}`;

function kitModel(): Model {
  const m = new Model();
  m.box([0.36, 0.24, 0.24], "#f4f1ea", [0, 0, 0], 0.02);
  m.box([0.38, 0.05, 0.26], "#d9d4c8", [0, 0.1, 0], 0.01);
  m.box([0.12, 0.03, 0.05], "#8b8f98", [0, 0.25, 0], 0.008);
  for (const z of [-0.124, 0.124]) {
    m.box([0.14, 0.05, 0.012], "#e0483c", [0, 0.105, z], 0.002);
    m.box([0.05, 0.14, 0.012], "#e0483c", [0, 0.06, z], 0.002);
  }
  m.box([0.14, 0.012, 0.05], "#e0483c", [0, 0.24, 0.07], 0.002);
  return m;
}

export class Circle3D {
  readonly group = new THREE.Group();
  private readonly wall: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly next: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly kits = new Map<number, THREE.Group>();
  private readonly beam = new THREE.CylinderGeometry(0.05, 0.16, 3.2, 8, 1, true).translate(0, 1.6, 0);
  private readonly light = new THREE.MeshBasicMaterial({
    color: "#7dffb0",
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  constructor() {
    this.group.name = "circle";
    this.group.userData.live = this.group.userData.nopick = true;
    this.wall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, HIGH, SIDES, 1, true).translate(0, HIGH / 2, 0),
      new THREE.ShaderMaterial({
        vertexShader: WALL_VERT,
        fragmentShader: WALL_FRAG,
        uniforms: { uTime: { value: 0 }, uRound: { value: 1 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.next = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.012, 4, SIDES).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }),
    );
    for (const m of [this.wall, this.next]) {
      m.frustumCulled = false;
      m.userData.live = m.userData.noBlock = true;
      m.renderOrder = 5;
    }
    this.beam.userData = this.light.userData = { shared: true };
    this.group.add(this.wall, this.next);
    this.group.visible = false;
  }

  /** `serverNow`: the arena's clock, ms. `offset` takes its tiles to the town's units; `eye` is in those. */
  update(
    royale: Royale | null,
    serverNow: number,
    now: number,
    offset: readonly [number, number],
    eye: THREE.Vector3,
  ): void {
    const ring = royale && royale.phase !== "soon" ? royale.ring : null;
    this.group.visible = ring !== null;
    if (!ring || !royale) {
      for (const id of [...this.kits.keys()]) this.drop(id);
      return;
    }
    const c = circleAt(ring, serverNow);
    const r = Math.max(0.05, c.r);
    this.wall.position.set(c.x + offset[0], 0, c.z + offset[1]);
    this.wall.scale.set(r, 1, r);
    this.wall.material.uniforms.uTime!.value = (now / 1000) % 600;
    this.wall.material.uniforms.uRound!.value = r * Math.PI * 2;
    const to = Math.max(0.05, ring.to.r);
    this.next.position.set(ring.to.x + offset[0], 0.05, ring.to.z + offset[1]);
    this.next.scale.set(to, 1, to);
    this.next.visible = serverNow < ring.closedAt;

    const lying = new Set(royale.kits.map((k) => k.id));
    for (const id of [...this.kits.keys()]) if (!lying.has(id)) this.drop(id);
    for (const k of royale.kits) {
      let g = this.kits.get(k.id);
      if (!g) {
        g = new THREE.Group();
        const box = kitModel();
        box.name = "box";
        const beam = new THREE.Mesh(this.beam, this.light);
        beam.renderOrder = 4;
        g.add(box, beam);
        g.traverse((o) => {
          o.userData.live = o.userData.noBlock = true;
        });
        this.kits.set(k.id, g);
        this.group.add(g);
      }
      g.position.set(k.x + offset[0], 0, k.z + offset[1]);
      const box = g.children[0]!;
      box.position.y = 0.1 + Math.sin(now / 420 + k.id) * 0.05;
      box.rotation.y = now / 900 + k.id;
      // Standing in its light, all one would see is green.
      g.children[1]!.visible = Math.hypot(g.position.x - eye.x, g.position.z - eye.z) > BEAM_NEAR;
    }
  }

  private drop(id: number): void {
    const g = this.kits.get(id);
    this.kits.delete(id);
    if (!g) return;
    g.removeFromParent();
    disposeObject(g);
  }

  dispose(): void {
    for (const id of [...this.kits.keys()]) this.drop(id);
    this.group.removeFromParent();
    for (const m of [this.wall, this.next]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.beam.dispose();
    this.light.dispose();
  }
}
