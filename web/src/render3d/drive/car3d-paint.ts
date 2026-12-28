/**
 * What a car is painted with: one material for everything solid (the colour is on the corners, the drawing on its sheet),
 * one for glass, and the lamps while they burn.
 *
 * On High and Ultra a car shines, and nothing else in town changes for it: a named patch on these materials only
 * (`kit/patches.ts`), left out where the full look is off. Each corner says how much it mirrors (`shine`): paint a little of
 * the sky, most of it where one looks along the surface, metal (over 2) nearly all of it.
 */
import * as THREE from "three";
import { lookOn } from "../engine/shade.ts";
import { canvasTexture, glass, glow, painted } from "../kit/kit.ts";
import { addPatch } from "../kit/patches.ts";

/** How far the sun is out, 0 to 1 (`Fx` sets it): behind cloud it lights the town, but nothing mirrors it. */
export const SUN_OUT = { value: 1 };

/** What is mirrored: the road below, a bright line over the horizon and the sky above, and the sun's own glint. */
const MIRROR = /* glsl */ `
  {
    vec3 mirrorView = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
    vec3 mirrored = reflect(-mirrorView, normal);
    float up = (vec4(mirrored, 0.0) * viewMatrix).y;
    vec3 sky = mix(vec3(0.80, 0.90, 1.0), vec3(0.42, 0.62, 0.92), smoothstep(0.1, 0.95, up));
    vec3 around = mix(vec3(0.24, 0.22, 0.22), sky, smoothstep(-0.10, 0.10, up));
    around += exp(-pow((up - 0.16) * 4.2, 2.0)) * vec3(0.55, 0.50, 0.42);
#if NUM_HEMI_LIGHTS > 0
    // As bright as the hour is.
    around *= clamp(dot(hemisphereLights[0].skyColor, vec3(0.4)), 0.05, 1.0);
#endif
    float along = 0.014 + 0.62 * pow(1.0 - clamp(dot(normal, mirrorView), 0.0, 1.0), 3.2);
#if NUM_DIR_LIGHTS > 0
    float glint = pow(max(0.0, dot(mirrored, directionalLights[0].direction)), SHARP) * min(1.0, directionalLights[0].color.g) * uSunOut;
#else
    float glint = 0.0;
#endif
    ADD
  }
  #include <opaque_fragment>`;

const PAINT = /* glsl */ `
    if (vShine > 2.0) {
      vec3 metal = around * mix(diffuseColor.rgb, vec3(1.0), 0.35) * 1.15;
      outgoingLight = mix(outgoingLight * 0.55, metal, vShine - 2.0) + glint;
    } else {
      vec3 coat = mix(diffuseColor.rgb * 1.5, vec3(1.0), 0.38);
      outgoingLight += (around * along * coat + glint * 0.55) * vShine;
    }`;
/** Two slanting bands of light, as on every window in town: on glass `shine` says where they lie. */
const PANE = /* glsl */ `
    float slant = fract(vShine);
    float band = smoothstep(0.30, 0.33, slant) * smoothstep(0.50, 0.47, slant);
    band += 0.7 * smoothstep(0.58, 0.61, slant) * smoothstep(0.67, 0.64, slant);
    outgoingLight += around * (along + 0.05) + band * 0.22 * around + glint * 0.8;
    diffuseColor.a = clamp(diffuseColor.a + along * 0.6 + band * 0.1 + glint, 0.0, 1.0);`;

/** How small the sun's glint is: wide on the round of the paint, and a spot on a pane, or all of a flat one goes white. */
const GLINT = { paint: "70.0", pane: "420.0" };

function mirroring(mat: THREE.Material, name: string, add: string, sharp: string): void {
  addPatch(mat, name, (sh) => {
    if (!lookOn()) return;
    sh.uniforms.uSunOut = SUN_OUT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float shine;\nvarying float vShine;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vShine = shine;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShine;\nuniform float uSunOut;")
      .replace("#include <opaque_fragment>", MIRROR.replace("SHARP", sharp).replace("ADD", add));
  });
}

/** Everything solid on one model of car. */
export function bodyMaterial(sheet: THREE.Texture): THREE.MeshToonMaterial {
  const m = painted(sheet);
  m.vertexColors = true;
  mirroring(m, "car-paint", PAINT, GLINT.paint);
  return m;
}

const shared = <T extends { userData: Record<string, unknown> }>(thing: T): T => {
  thing.userData.shared = true;
  return thing;
};

/** Clear enough to see who is in there, from behind as from above. */
const CLEAR = 0.36;
let pane: THREE.MeshToonMaterial | null = null;
export function glassMaterial(): THREE.MeshToonMaterial {
  if (!pane) {
    pane = shared(glass("#2c3e4d", CLEAR));
    mirroring(pane, "car-glass", PANE, GLINT.pane);
  }
  return pane;
}

/** What burns: the headlamps, the tail with the lights on, the brakes, and white for reverse. */
export type Lamp = "head" | "tail" | "brake" | "reverse";
const LIT: Record<Lamp, [color: string, heat: number]> = {
  head: ["#fff1c4", 1],
  tail: ["#e0261c", 0.45],
  brake: ["#ff4a2c", 1],
  reverse: ["#fbfaf2", 0.7],
};
const lamps = new Map<Lamp, THREE.MeshBasicMaterial>();
export function lampMaterial(lamp: Lamp): THREE.MeshBasicMaterial {
  let m = lamps.get(lamp);
  if (!m) {
    const [color, heat] = LIT[lamp];
    m = shared(glow(color));
    m.userData.hot = heat;
    lamps.set(lamp, m);
  }
  return m;
}

const flat = (draw: (g: CanvasRenderingContext2D) => void) => shared(canvasTexture(64, 64, draw, true));

const beams = new Map<1 | 2, THREE.MeshBasicMaterial>();
/**
 * The light the headlamps throw on the road: a soft cone each, laid flat, their foot at the left edge of the picture. A
 * car's begin under its bumper; the one of a motorcycle, which hides nothing, comes up out of the dark.
 */
export function beamMaterial(cones: 1 | 2 = 2): THREE.MeshBasicMaterial {
  let beam = beams.get(cones);
  if (beam) return beam;
  beam = shared(
    new THREE.MeshBasicMaterial({
      map: flat((g) => {
        g.clearRect(0, 0, 64, 64);
        g.filter = "blur(2.5px)";
        for (const y of cones === 2 ? [24, 40] : [32]) {
          const from = cones === 2 ? 10 : 24;
          const light = g.createRadialGradient(from, y, 1, from + 6, y, 34);
          light.addColorStop(0, `rgba(255,255,255,${cones === 2 ? 0.5 : 0.8})`);
          light.addColorStop(0.45, `rgba(255,255,255,${cones === 2 ? 0.2 : 0.4})`);
          light.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = light;
          g.beginPath();
          if (cones === 1) g.ellipse(34, y, 26, 17, 0, 0, 7);
          else {
            g.moveTo(0, y - 5);
            g.lineTo(60, y - 18);
            g.lineTo(60, y + 18);
            g.lineTo(0, y + 5);
          }
          g.fill();
        }
        g.filter = "none";
      }),
      color: "#ffe9b8",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beams.set(cones, beam);
  return beam;
}

let shade: THREE.MeshBasicMaterial | null = null;
/** The dark under a car, for Medium: it draws no shadows. */
export function shadeMaterial(): THREE.MeshBasicMaterial {
  shade ??= shared(
    new THREE.MeshBasicMaterial({
      map: flat((g) => {
        g.clearRect(0, 0, 64, 64);
        g.filter = "blur(5px)";
        g.fillStyle = "#ffffff";
        g.fillRect(9, 11, 46, 42);
        g.filter = "none";
      }),
      color: "#141020",
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  return shade;
}

let ground: THREE.PlaneGeometry | null = null;
/** A flat square on the road, for the shade under a car and the light before it. */
export function onRoad(material: THREE.Material, w: number, d: number, x: number, y: number): THREE.Mesh {
  if (!ground) {
    ground = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    ground.userData.shared = true;
  }
  const m = new THREE.Mesh(ground, material);
  m.scale.set(w, 1, d);
  m.position.set(x, y, 0);
  m.raycast = () => {};
  m.visible = false;
  return m;
}
