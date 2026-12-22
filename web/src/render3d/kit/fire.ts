/**
 * Fire on High and Ultra: a card that turns to the camera, with flames climbing up it. Hot enough to bloom, and the
 * same material for a candle and a bonfire (each burns to its own beat, by where it stands). Medium's fires are cones.
 */
import * as THREE from "three";
import { SHADE } from "../engine/shade.ts";

const VERTEX = /* glsl */ `
varying vec2 vAt1;
varying float vSeed;
void main() {
  vec3 foot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec2 size = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  vAt1 = vec2(position.x * 2.0, position.y);
  vSeed = fract(dot(foot, vec3(3.17, 5.31, 7.73)));
  gl_Position = projectionMatrix * viewMatrix * vec4(foot + right * position.x * size.x + vec3(0.0, position.y * size.y, 0.0), 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt1;
varying float vSeed;
uniform sampler2D uNoise;
uniform float uTime;
void main() {
  float x = vAt1.x;
  float y = vAt1.y;
  float t = uTime * 0.85 + vSeed * 31.0;
  // The whole flame leans and curls more the higher it gets.
  float curl = texture2D(uNoise, vec2(vSeed + y * 0.10, t * 0.16)).r - 0.5;
  x += curl * 1.5 * y * y + (texture2D(uNoise, vec2(vSeed * 3.0 + x * 0.05, y * 0.22 - t * 0.55)).g - 0.5) * 0.7 * y;
  float tongues = texture2D(uNoise, vec2(x * 0.16 + vSeed, y * 0.13 - t * 0.42)).a;
  float fine = texture2D(uNoise, vec2(x * 0.30 - vSeed, y * 0.26 - t * 0.8)).g;
  float wide = mix(0.86, 0.10, pow(y, 0.75)) * smoothstep(0.0, 0.12, y + 0.05);
  float body = 1.0 - abs(x) / max(wide, 0.02);
  float burn = body * 1.25 - (tongues * 0.75 + fine * 0.45) * (0.15 + 1.25 * y) + 0.16 * (1.0 - y);
  float heat = clamp(burn * 1.7, 0.0, 1.0) * smoothstep(0.0, 0.05, y);
  vec3 c = mix(vec3(0.95, 0.16, 0.02), vec3(1.0, 0.50, 0.07), smoothstep(0.08, 0.45, heat));
  c = mix(c, vec3(1.0, 0.86, 0.46), smoothstep(0.55, 1.0, heat));
  gl_FragColor = vec4(c * heat * mix(0.8, 1.9, heat * heat), 0.0);
}`;

let flames: THREE.ShaderMaterial | null = null;
let card: THREE.PlaneGeometry | null = null;

/**
 * A fire `w` wide and `h` tall, its foot at the mesh's own place. The light field shines it on what is near
 * (`engine/lightfield.ts`), unless its builder gives it a real light and says so with `shines`.
 */
export function fireCard(w: number, h: number, shines = true): THREE.Mesh {
  if (!flames) {
    flames = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    flames.uniforms = { uNoise: SHADE.uNoise, uTime: SHADE.uTime };
    flames.userData.shared = true;
  }
  if (!card) {
    card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    card.userData.shared = true;
  }
  const m = new THREE.Mesh(card, flames);
  m.scale.set(w, h, 1);
  m.renderOrder = 4;
  m.castShadow = m.receiveShadow = false;
  m.userData.live = true;
  m.userData.nopick = true;
  m.userData.fire = shines;
  return m;
}
