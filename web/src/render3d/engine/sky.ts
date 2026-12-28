/** The sky behind the town and the one reflected in the sea share the same weather, clock and moon. */
import * as THREE from "three";

/** The sky plane extends past the screen so it covers the edges even as the camera settles. */
export const SKY_SCALE = 1.05;

export const skyUniforms = () => ({
  top: { value: new THREE.Color("#5aa5e8") },
  hor: { value: new THREE.Color("#cfe8f8") },
  cloudCol: { value: new THREE.Color("#ffffff") },
  dark: { value: 0 },
  time: { value: 0 },
  cloud: { value: 0 },
  flash: { value: 0 },
  aspect: { value: 1.6 },
  wind: { value: 2 },
  moonAge: { value: 0.5 },
  murk: { value: 0 },
});
export type SkyUniforms = ReturnType<typeof skyUniforms>;

export const SKY_COMMON = /* glsl */ `
uniform vec3 top; uniform vec3 hor; uniform vec3 cloudCol;
uniform float dark; uniform float time; uniform float cloud; uniform float flash;
uniform float aspect; uniform float wind; uniform float moonAge; uniform float murk;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1.,0.)), f.x), mix(h(i+vec2(0.,1.)), h(i+vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a*n(p); p *= 2.03; a *= 0.5; }
  return v;
}
`;

/** Put the clouds and night sky over the colour of the sky in this direction. */
export const FLAT_SKY = /* glsl */ `
${SKY_COMMON}
vec3 skyAt(vec2 uv, vec3 c) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  float night = dark * dark * (1.0 - cloud * 0.9);
  // Stars: a few hundred cells, some bigger, all twinkling.
  vec2 g = p * 64.0; vec2 id = floor(g); float r = h(id);
  float rad = 0.16 + 0.22 * h(id + 3.0);
  float star = step(0.975, r) * step(length(fract(g) - 0.5), rad) * (0.6 + 0.4 * sin(time * 2.0 + r * 60.0));
  c += vec3(0.9, 0.93, 1.0) * star * night * (0.5 + 0.5 * uv.y);
  // The moon, at its phase: the lit side bright, the rest a faint disc.
  vec2 mc = vec2(aspect * 0.78, 0.8); float R = 0.05;
  vec2 d = (p - mc) / R; float len = length(d);
  float a = 6.2831853 * moonAge;
  if (len < 1.0) {
    float nz = sqrt(1.0 - len*len);
    float lit = smoothstep(-0.04, 0.04, dot(vec3(d, nz), vec3(sin(a), 0.0, -cos(a))));
    float crater = 0.06 * step(0.8, h(floor(d * 6.0)));
    vec3 mcol = mix(vec3(0.16, 0.2, 0.33), vec3(0.96, 0.94, 0.86) - crater, lit);
    c = mix(c, mcol, night);
  } else c += vec3(0.8, 0.85, 1.0) * 0.12 * exp(-(len - 1.0) * 3.5) * night;
  // Clouds drifting with the wind: more of them the heavier the cover.
  float f = fbm(p * 2.4 + vec2(time * wind * 0.012, 0.0));
  float m = smoothstep(0.66 - cloud * 0.36, 0.86 - cloud * 0.3, f)
    * (0.35 + 0.65 * smoothstep(0.0, 0.5, uv.y + cloud * 0.3));
  c = mix(c, cloudCol, m * (0.55 + 0.4 * cloud));
  c = mix(c, c * vec3(0.7, 0.74, 0.8), murk);
  c += vec3(0.75, 0.8, 1.0) * flash * (0.35 + 0.65 * m);
  return c;
}
`;
