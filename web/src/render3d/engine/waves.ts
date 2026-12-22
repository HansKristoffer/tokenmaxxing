/**
 * A square of open sea, worked out once a frame and laid over all the water there is (`post.ts`). A couple of dozen waves
 * run through it, each dragging the ones after it along: that is what gives water its sharp crests and round troughs,
 * where noise only gives it a grain. Every wave fits the square a whole number of times, so it repeats without a seam.
 */
import * as THREE from "three";
import { seeded } from "../kit/kit.ts";

/** The square's side in world units, and in texels. */
export const WAVE_TILE = 11;
export const WAVE_SIZE = 512;
const WAVES = 26;
/** How many times the longest and the shortest wave fit into the square. */
const LONGEST = 3.4;
const SHORTEST = 46;
/** From a trough to a crest, in world units, and how hard a wave pulls at the shorter ones riding on it. */
const TALL = 0.4;
const DRAG = 0.3;
const SPEED = 1.25;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
// Each wave: how often it fits along x and z, its share of the height, and where it has got to.
uniform vec4 uWave[${WAVES}];
uniform float uDrag[${WAVES}];
void main() {
  vec2 q = vUv * ${(Math.PI * 2).toFixed(7)};
  float high = 0.0;
  vec2 slope = vec2(0.0);
  for (int i = 0; i < ${WAVES}; i++) {
    vec4 k = uWave[i];
    float x = dot(k.xy, q) + k.w;
    float crest = exp(sin(x) - 1.0) * k.z;
    float steep = crest * cos(x);
    q += k.xy * (steep * uDrag[i]);
    high += crest;
    slope += k.xy * steep;
  }
  gl_FragColor = vec4(slope * ${((TALL * Math.PI * 2) / WAVE_TILE).toFixed(5)}, high, 1.0);
}`;

export class Waves {
  private readonly waves: { x: number; z: number; often: number; share: number; start: number }[] = [];
  private readonly uWave = Array.from({ length: WAVES }, () => new THREE.Vector4());
  private readonly uDrag = new Array<number>(WAVES).fill(0);
  private readonly camera = new THREE.Camera();
  private readonly quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uWave: { value: this.uWave }, uDrag: { value: this.uDrag } },
      depthTest: false,
      depthWrite: false,
    }),
  );
  private readonly target = new THREE.WebGLRenderTarget(WAVE_SIZE, WAVE_SIZE, {
    type: THREE.HalfFloatType,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    // Seen from afar the waves even out, as they do.
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  });

  constructor() {
    const rnd = seeded(2203);
    for (let i = 0; i < WAVES; i++) {
      const often = LONGEST * (SHORTEST / LONGEST) ** (i / (WAVES - 1));
      const a = rnd() * Math.PI * 2;
      const x = Math.round(Math.cos(a) * often) || 1;
      const z = Math.round(Math.sin(a) * often);
      this.waves.push({ x, z, often: Math.hypot(x, z), share: often ** -0.86, start: rnd() * 6.28 });
    }
  }

  /** The waves at `time` (s) with this wind: slope along x and z, and height, 0 to 1. */
  draw(r: THREE.WebGLRenderer, time: number, wind: THREE.Vector2): THREE.Texture {
    const blow = Math.hypot(wind.x, wind.y) || 1;
    // They run with the wind. Only a hint of them goes any other way: crossed, they look woven.
    const share = this.waves.map((w) => {
      const along = (w.x * wind.x + w.z * wind.y) / (w.often * blow);
      return w.share * (0.18 + 0.82 * THREE.MathUtils.smoothstep(along, -0.25, 0.85));
    });
    const all = share.reduce((a, b) => a + b, 0);
    this.waves.forEach((w, i) => {
      const at = w.start - time * SPEED * Math.sqrt(w.often);
      this.uWave[i]!.set(w.x, w.z, share[i]! / all, at % (Math.PI * 2));
      this.uDrag[i] = (DRAG * all) / w.often;
    });
    r.setRenderTarget(this.target);
    r.render(this.quad, this.camera);
    return this.target.texture;
  }

  dispose(): void {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
