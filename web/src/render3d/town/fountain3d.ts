/**
 * The square's fountain on High and Ultra: turned stone, three pools and the water falling between them, with the
 * town's gold bolt on top. Medium's is in `props.ts`.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FLAT_FRAGMENT, FLAT_VERTEX, flatMaterial } from "../engine/flatlit.ts";
import { clad } from "../kit/cladding.ts";
import { glow, Model, ticks, toon } from "../kit/kit.ts";

/** The pools: how high the water stands, how wide it is, where its jets land (a ring and how many). */
const POOLS = [
  { y: 0.46, r: 1.46, ring: 1.12, jets: 10 },
  { y: 1.5, r: 0.8, ring: 0.6, jets: 6 },
  { y: 2.13, r: 0.36, ring: 0, jets: 0 },
] as const;

const WATER_VERTEX = /* glsl */ `
varying vec2 vPool;
varying vec3 vLight;
varying float vCutZ;
${FLAT_VERTEX}
void main() {
  vPool = position.xz;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  vCutZ = 1e6;
  vLight = litAt(world.xyz + vec3(0.0, 0.1, 0.0), vec3(0.0, 1.0, 0.0), 0.0, 0.0);
}`;
const WATER_FRAGMENT = /* glsl */ `
varying vec2 vPool;
varying vec3 vLight;
uniform sampler2D uNoise;
uniform float uTime;
uniform vec4 uPool;
${FLAT_FRAGMENT}
void main() {
  float r = length(vPool);
  float a = atan(vPool.y, vPool.x);
  // Rings run out from where each jet falls.
  float ripple = 0.0;
  float foam = 0.0;
  if (uPool.y > 0.0) {
    float cell = 6.2831853 / uPool.z;
    for (int i = -1; i <= 1; i++) {
      float at = (floor(a / cell) + 0.5 + float(i)) * cell;
      vec2 land = vec2(cos(at), sin(at)) * uPool.y;
      float d = length(vPool - land);
      float n = texture2D(uNoise, vPool * 0.35 + float(i) * 0.3 - uTime * 0.06).g;
      ripple += sin(d * 34.0 - uTime * 9.0 + at * 3.0) * exp(-d * 5.5);
      foam = max(foam, smoothstep(0.13, 0.03, d + (n - 0.5) * 0.12));
      foam = max(foam, smoothstep(0.025, 0.0, abs(d - 0.17 - 0.07 * sin(uTime * 3.0 + at * 5.0))) * smoothstep(0.45, 0.7, n) * 0.6);
    }
  } else ripple = sin(r * 60.0 - uTime * 10.0) * 0.5;
  float slow = texture2D(uNoise, vPool * 0.22 + vec2(uTime * 0.02, -uTime * 0.014)).a - 0.5;
  float net = texture2D(uNoise, vPool * 0.55 + slow * 0.12 + uTime * 0.02).b;
  vec3 c = mix(vec3(0.02, 0.20, 0.25), vec3(0.09, 0.46, 0.50), smoothstep(uPool.x, uPool.x * 0.25, r) * 0.35 + 0.35 + slow * 0.6 + ripple * 0.16);
  c += vec3(0.10, 0.22, 0.22) * pow(1.0 - net, 5.0);
  c = mix(c, vec3(0.92, 0.97, 0.98), foam * 0.85);
  // Against the stone it is shallow and pale.
  c = mix(c, vec3(0.42, 0.66, 0.64), smoothstep(uPool.x - 0.10, uPool.x, r) * 0.55);
  float glint = step(0.93, texture2D(uNoise, vPool * 1.3 + vec2(uTime * 0.05, uTime * 0.03)).a) * step(0.2, ripple + 0.5);
  gl_FragColor = vec4(c * vLight + glint * vLight * 0.8, 1.0);
}`;

const FALL_VERTEX = /* glsl */ `
varying vec2 vRun;
varying vec3 vLight;
varying float vCutZ;
${FLAT_VERTEX}
void main() {
  vRun = uv;
  vec3 at = position;
  vec4 world = modelMatrix * vec4(at, 1.0);
  // The threads shiver.
  world.xz += vec2(sin(uTime * 11.0 + uv.x * 9.0 + position.x * 7.0), cos(uTime * 9.0 + uv.x * 11.0)) * 0.006 * uv.x;
  gl_Position = projectionMatrix * viewMatrix * world;
  vCutZ = 1e6;
  vLight = litAt(world.xyz, vec3(0.0, 1.0, 0.0), 0.6, 0.0);
}`;
const FALL_FRAGMENT = /* glsl */ `
varying vec2 vRun;
varying vec3 vLight;
uniform sampler2D uNoise;
uniform float uTime;
${FLAT_FRAGMENT}
void main() {
  // Water breaks into beads as it falls.
  float n = texture2D(uNoise, vec2(vRun.x * 0.75 - uTime * 0.62, vRun.y * 0.25)).g;
  float body = smoothstep(0.20 + vRun.x * 0.34, 0.52 + vRun.x * 0.30, n + 0.18);
  if (body < 0.35) discard;
  vec3 c = mix(vec3(0.42, 0.72, 0.78), vec3(0.94, 0.985, 1.0), smoothstep(0.4, 0.95, n) * 0.8 + 0.2 * vRun.x);
  gl_FragColor = vec4(c * vLight * 1.08, 1.0);
}`;

export function turnedFountain(): Model {
  const m = new Model();
  const stone = clad("#e9e0cd", "stone");
  const lathe = (points: [number, number][], paint: THREE.Material, seg = 56) => {
    const g = new THREE.LatheGeometry(
      points.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );
    const mesh = new THREE.Mesh(g, paint);
    mesh.castShadow = mesh.receiveShadow = true;
    m.add(mesh);
    return mesh;
  };
  // Two steps, the basin's belly, a rolled rim, and down inside to its floor.
  lathe(
    [
      [2.02, 0],
      [2.02, 0.07],
      [1.99, 0.1],
      [1.84, 0.1],
      [1.84, 0.17],
      [1.8, 0.2],
      [1.7, 0.2],
      [1.62, 0.23],
      [1.6, 0.28],
      [1.64, 0.36],
      [1.7, 0.43],
      [1.75, 0.47],
      [1.775, 0.52],
      [1.765, 0.57],
      [1.72, 0.6],
      [1.6, 0.605],
      [1.52, 0.585],
      [1.48, 0.54],
      [1.47, 0.44],
      [1.45, 0.26],
    ],
    stone,
  );
  // The baluster and the two bowls on it.
  lathe(
    [
      [0.5, 0.26],
      [0.5, 0.5],
      [0.46, 0.55],
      [0.34, 0.58],
      [0.26, 0.66],
      [0.235, 0.78],
      [0.27, 0.9],
      [0.3, 1.0],
      [0.26, 1.09],
      [0.24, 1.14],
      [0.34, 1.18],
      [0.56, 1.24],
      [0.76, 1.34],
      [0.875, 1.46],
      [0.9, 1.52],
      [0.885, 1.57],
      [0.84, 1.575],
      [0.81, 1.54],
      [0.8, 1.44],
      [0.6, 1.38],
      [0.2, 1.36],
    ],
    stone,
    44,
  );
  lathe(
    [
      [0.2, 1.4],
      [0.15, 1.56],
      [0.115, 1.66],
      [0.14, 1.77],
      [0.13, 1.84],
      [0.2, 1.9],
      [0.34, 1.98],
      [0.42, 2.08],
      [0.435, 2.15],
      [0.42, 2.185],
      [0.385, 2.18],
      [0.37, 2.13],
      [0.3, 2.06],
      [0.08, 2.04],
    ],
    stone,
    36,
  );
  const brass = toon("#c08a34");
  for (const [r, y, t] of [
    [1.845, 0.165, 0.018],
    [0.305, 0.995, 0.02],
    [0.9, 1.5, 0.016],
  ] as const) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 56), brass);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    band.castShadow = band.receiveShadow = true;
    m.add(band);
  }
  const own: THREE.Material[] = [];
  for (const p of POOLS) {
    const mat = flatMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      uniforms: { uPool: { value: new THREE.Vector4(p.r, p.ring, p.jets, 0) } },
      side: THREE.FrontSide,
    });
    own.push(mat);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2), mat);
    pool.position.y = p.y;
    pool.userData.live = true;
    m.add(pool);
  }
  // The jets: from the lip of one bowl out into the next, each thread a few round.
  const fall = flatMaterial({ vertexShader: FALL_VERTEX, fragmentShader: FALL_FRAGMENT });
  own.push(fall);
  const threads: THREE.BufferGeometry[] = [];
  const paths: THREE.QuadraticBezierCurve3[] = [];
  for (const [r0, y0, r1, y1, n, lift] of [
    [0.36, 2.17, 0.6, 1.5, 6, 0.2],
    [0.82, 1.55, 1.12, 0.46, 10, 0.24],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const point = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const jet = new THREE.QuadraticBezierCurve3(point(r0, y0), point(r1 - 0.06, y0 + lift), point(r1, y1));
      paths.push(jet);
      threads.push(new THREE.TubeGeometry(jet, 12, 0.026, 5));
    }
  }
  const falls = new THREE.Mesh(mergeGeometries(threads)!, fall);
  for (const g of threads) g.dispose();
  falls.userData.live = true;
  m.add(falls);
  // Drops thrown up where they land.
  const drops = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.022),
    glow("#e9fbff"),
    paths.length * 3,
  );
  drops.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 1.9);
  drops.userData.noLamp = true;
  m.add(drops);
  const at = new THREE.Matrix4();
  const end = new THREE.Vector3();
  ticks.push((t) => {
    for (let i = 0; i < drops.count; i++) {
      const path = paths[Math.floor(i / 3)]!;
      path.getPoint(1, end);
      const f = (t * 1.7 + i * 0.37) % 1;
      const a = i * 2.4 + Math.floor(t * 1.7 + i * 0.37) * 1.7;
      const s = 1 - f * 0.7;
      at.makeScale(s, s, s).setPosition(
        end.x + Math.cos(a) * 0.13 * f,
        end.y + 0.32 * f * (1 - f) * 2.2,
        end.z + Math.sin(a) * 0.13 * f,
      );
      drops.setMatrixAt(i, at);
    }
    drops.instanceMatrix.needsUpdate = true;
  });
  m.userData.onDispose = () => {
    for (const x of own) x.dispose();
  };
  return m;
}
