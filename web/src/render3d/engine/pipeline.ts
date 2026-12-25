/**
 * Draws a scene the way the game would: at a low resolution, scaled up without smoothing, with a dark
 * line round every silhouette (from depth) and a light one along creases (from normals). At pixel size 1
 * it's a clean cel-shaded look instead.
 */
import * as THREE from "three";
import { blockify, unblockify } from "../kit/blocky.ts";
import { setSmoothBands } from "../kit/kit.ts";
import {
  type BakeMode,
  bakePending,
  STATIC_LAYER,
  sceneEpoch,
  staticShadowEpoch,
  stillEpoch,
  syncBaked,
  trackAdditions,
} from "../perf/bake.ts";
import { sortWithoutBoxing } from "../perf/boxing.ts";
import { updateDetails } from "../perf/details.ts";
import { sweep, thawAll, view, watchAll } from "../perf/freeze.ts";
import { stabilizeShadow } from "../perf/shadow-grid.ts";
import { classifyCasters } from "../perf/shadowcast.ts";
import { bindSun, dropBlank, FLAT } from "./flatlit.ts";
import { type FirstPersonShot, HANDS_LAYER, isEye, type Lens } from "./lens.ts";
import { type FieldBox, LightField, unbindField } from "./lightfield.ts";
import { moodOf, type SkyState } from "./lightscript.ts";
import { Post, type WaterView } from "./post.ts";
import { reliefFor, SHADE, setLook } from "./shade.ts";
import { Steady } from "./steady.ts";
import { bindSurfaces, dropSurfaces } from "./surfaces.ts";

type RenderStyle = "classic" | "voxel";

/**
 * Two shadow maps for one sun: a big one for what never moves, drawn once (and again when a room is re-batched or
 * the sun has moved), and a small one for what does (people, pets, walls that lower), drawn every frame or two. The
 * second is a second, intensity-0 directional light; the lit shaders multiply the two lookups for the first light.
 */
{
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const key =
    "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]";
  const at = chunk.indexOf(key);
  const end = at < 0 ? -1 : chunk.indexOf("\n", at);
  if (end > 0 && !chunk.includes("shadowDyn")) {
    const original = chunk.slice(at, end);
    const lookup = (n: number) =>
      `getShadow( directionalShadowMap[ ${n} ], directionalLightShadows[ ${n} ].shadowMapSize, directionalLightShadows[ ${n} ].shadowIntensity, directionalLightShadows[ ${n} ].shadowBias, directionalLightShadows[ ${n} ].shadowRadius, vDirectionalShadowCoord[ ${n} ] )`;
    // The live map has larger texels, so its tent needs fewer pairs for a similar penumbra.
    const live = `dynShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, vDirectionalShadowCoord[ 1 ] )`;
    const patched = `#if NUM_DIR_LIGHT_SHADOWS > 1
		#if UNROLLED_LOOP_INDEX == 0
		#ifdef LOOK
		// Thirteen looks into the shadow maps, most of what a pixel reads: not where the sun can't reach anyway.
		if ( dot( geometryNormal, directLight.direction ) > -0.053 ) {
			float seen = 1.0;
			if ( directLight.visible && receiveShadow ) {
				seen = ${lookup(0)};
				if ( seen > 0.0 ) seen *= ${live};
			}
			directLight.color *= sunEdge( seen ) * cloudShade( vAt );
		} else directLight.color = vec3( 0.0 );
		#else
		directLight.color *= ( directLight.visible && receiveShadow ) ? ${lookup(0)} * ${live} : 1.0; // shadowDyn
		#endif
		#endif
		#else
		${original}
		#endif`;
    THREE.ShaderChunk.lights_fragment_begin = chunk.slice(0, at) + patched + chunk.slice(end);
    THREE.ShaderChunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( SHADOWMAP_TYPE_PCF )
float dynShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, vec4 shadowCoord ) {
	shadowCoord.xyz /= shadowCoord.w;
	shadowCoord.z += shadowBias;
	bool inside = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0 && shadowCoord.z <= 1.0;
	return inside ? mix( 1.0, pcfTent( shadowMap, shadowMapSize, shadowCoord.xyz, 2 ), shadowIntensity ) : 1.0;
}
#endif
`;
  }
}

/**
 * Deterministic tent PCF avoids screen-space noise. Pair adjacent comparisons into bilinear taps.
 * Keep the filter narrow so contact shadows still meet feet and thin posts at town scale.
 */
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const head = chunk.indexOf("float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize");
  const from = chunk.indexOf("float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;", head);
  const to = from < 0 ? -1 : chunk.indexOf("* 0.2;", from);
  if (head >= 0 && to > 0) {
    const tents = /* glsl */ `
		vec2 tentPair( float offset, float phase, float width ) {
			float a = max( 0.0, width - abs( offset - phase ) );
			float b = max( 0.0, width - abs( offset + 1.0 - phase ) );
			return vec2( offset + b / ( a + b ), a + b );
		}
		float pcfTent( sampler2DShadow map, vec2 size, vec3 c, int pairs ) {
			vec2 uv = c.xy * size - 0.5;
			vec2 base = floor( uv );
			vec2 s = uv - base;
			float width = float( pairs );
			vec2 b = ( base + 0.5 ) / size;
			float sum = 0.0;
			for ( int y = 0; y < pairs; y++ ) {
				vec2 ty = tentPair( 2.0 * float( y ) - width + 1.0, s.y, width );
				for ( int x = 0; x < pairs; x++ ) {
					vec2 tx = tentPair( 2.0 * float( x ) - width + 1.0, s.x, width );
					sum += tx.y * ty.y * textureLod( map, vec3( b + vec2( tx.x, ty.x ) / size, c.z ), 0.0 );
				}
			}
			return sum / ( width * width * width * width );
		}
		`;
    THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, head)}${tents}${chunk.slice(head, from)}shadow = pcfTent( shadowMap, shadowMapSize, shadowCoord.xyz, 3 );${chunk.slice(to + "* 0.2;".length)}`;
  }
}

/**
 * Three draws a see-through double-sided material in two passes, flipping `side` and `needsUpdate` each time: a program
 * lookup per object per frame (several MB of garbage a second in the town's clouds and light cones). One pass looks the
 * same for the soft, mostly flat things the game makes see-through.
 */
Object.defineProperty(THREE.Material.prototype, "forceSinglePass", {
  get: () => true,
  set: () => {},
  configurable: true,
});

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
#ifdef CREASE
uniform sampler2D tNormal;
#endif
uniform vec2 texel;
uniform float span;
uniform float outline;
uniform float crease;
uniform vec2 slip;
uniform sampler2D tSolo;
uniform sampler2D tSoloDepth;
uniform float solo;
varying vec2 vUv;

#ifdef PERSPECTIVE
uniform vec2 nearFar;
float depthAt(vec2 uv) { return nearFar.x * nearFar.y / (nearFar.y - texture2D(tDepth, uv).x * (nearFar.y - nearFar.x)); }
#else
float depthAt(vec2 uv) { return texture2D(tDepth, uv).x * span; }
#endif
// The one the camera follows, drawn apart: their own depth, or nothing there.
float soloAt(vec2 uv) { return solo > 0.5 ? texture2D(tSoloDepth, uv).x * span : span; }
// The nearer of the two, one pixel over.
float nearAt(vec2 at, vec2 over) { return min(depthAt(at + over), soloAt(vUv + over)); }
#ifdef CREASE
vec3 normalAt(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
#endif

void main() {
  // The picture was drawn a fraction of a pixel off (steady.ts): here it goes back. The sky hangs still behind it, and
  // whoever walks with the camera was never moved.
  vec2 at = vUv + slip;
  if (depthAt(at) > span * 0.999 && depthAt(vUv) > span * 0.999) at = vUv;
  vec3 color = texture2D(tColor, at).rgb;
  float d = depthAt(at);
  float own = soloAt(vUv);
  if (own < d) {
    d = own;
    color = texture2D(tSolo, vUv).rgb;
  }
#ifdef CREASE
  vec3 n = normalAt(at);
#endif
  vec2 dirs[4];
  dirs[0] = vec2(texel.x, 0.0);
  dirs[1] = vec2(-texel.x, 0.0);
  dirs[2] = vec2(0.0, texel.y);
  dirs[3] = vec2(0.0, -texel.y);
  float silhouette = 0.0;
  float edge = 0.0;
  for (int i = 0; i < 4; i++) {
    float nd = nearAt(at, dirs[i]);
    // Only the nearer side of a gap draws the line, so it's one pixel thick. A gap is more than the surface was already
    // falling away by: in a small window flat ground drops that far from pixel to pixel, and was ruled like paper.
    vec2 back = at - dirs[i];
    float falls = back.x < 0.0 || back.y < 0.0 || back.x > 1.0 || back.y > 1.0 ? 1e6 : max(0.0, d - nearAt(at, -dirs[i]));
#ifdef PERSPECTIVE
    // The further off, the bigger a gap has to be: a pixel covers more, and a wood of black lines is no wood.
    silhouette = max(silhouette, step(0.10 + d * 0.035, nd - d - falls) * smoothstep(46.0, 24.0, d));
#else
    silhouette = max(silhouette, step(0.12, nd - d - falls));
#endif
#ifdef CREASE
    // Creases: a turn in the surface, drawn on the side that faces up or left.
    vec3 nn = normalAt(at + dirs[i]);
    float bias = step(0.0, dot(n - nn, vec3(-1.0, 1.0, 0.0)));
    edge = max(edge, step(0.35, 1.0 - dot(n, nn)) * bias * step(abs(nd - d), 0.12));
#endif
  }
  if (d > span * 0.999) silhouette = 0.0;
#ifdef CREASE
  color = mix(color, color * 1.28 + 0.03, edge * crease * (1.0 - silhouette));
#endif
  color = mix(color, color * 0.32, silhouette * outline);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

/** What the pipeline draws with. `Pipeline.configure` takes any part of it; `tiers.ts` derives it from the graphics settings. */
export interface PipelineOptions {
  style: RenderStyle;
  /** Classic styles: one rendered pixel is this many screen pixels. */
  pixelSize: number;
  /** Classic: dark silhouette lines (from depth) and light crease lines (from normals, costs a second scene pass). */
  outline: number;
  crease: number;
  /** Voxel: render resolution is `min(devicePixelRatio, dprCap) * renderScale`. */
  renderScale: number;
  dprCap: number;
  /** Shadow map edge in pixels, 0 for none. */
  shadowSize: number;
  /** How many people and pets nearest the middle of the picture are animated in full; the rest are drawn frozen (`freeze.ts`). */
  crowd: number;
  /** Soft dark discs under people and pets (one draw call): the shadow of the tiers that have no shadow map. */
  blob: boolean;
  /** The shadow map is redrawn every this many frames (static rooms barely notice 2). */
  shadowEvery: number;
  /** Ambient occlusion taps, 0 to 24. */
  aoSamples: number;
  /** The AO pass draws at this fraction of the frame's size (1, 0.5, 0.25); the composite blends it back up depth-aware. */
  aoScale: number;
  /** MSAA samples for the voxel target (0 off). */
  msaa: number;
  tilt: boolean;
  haze: boolean;
  grade: boolean;
  /** How thick grass and leaves grow, 0 to 1. */
  growth: number;
}

/** Indoors the "sky" is a lit ceiling and the "sun" a soft light from the side: nearly neutral, a little warm. */
const ROOM_SHADE = new THREE.Color("#c4cdf0");
const ROOM_WARM = new THREE.Color("#ffd9ae");
const ROOM_GROUND = new THREE.Color("#b08a78");
/** Point lights sit on a layer no camera draws in the full look: the light field shines them (`lightfield.ts`). */
const LAMP_LAYER = 9;

interface LightRef {
  l: THREE.Light;
  hemi: boolean;
  color: THREE.Color;
  ground: THREE.Color;
  intensity: number;
}
const DEFAULT_WIND = new THREE.Vector2(1, 0.4);
/** How much of what stands on it a room's floor mirrors. */
const FLOOR_GLOSS = 0.2;
const BLOBS = 96;
const blobMatrix = new THREE.Matrix4();
interface BlobSet {
  mesh: THREE.InstancedMesh;
  actors: THREE.Object3D[];
  epoch: number;
  at: number;
}

/** A flat disc with a soft edge, lying on the floor. */
function blobMesh(): THREE.InstancedMesh {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  if (!g) throw new Error("the browser gave no 2D context for the blob shadow");
  const grad = g.createRadialGradient(16, 16, 2, 16, 16, 16);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.28)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const map = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, BLOBS);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.userData.noBake = true;
  mesh.userData.live = true;
  mesh.renderOrder = 1;
  mesh.count = 0;
  return mesh;
}

/** The live half of a split shadow. Three never draws its map: `shadowsFor` asks for it, once a frame or two. */
function newSplitLight(): THREE.DirectionalLight {
  const dyn = new THREE.DirectionalLight(0xffffff, 0);
  dyn.userData.shadowDyn = true;
  dyn.castShadow = true;
  dyn.shadow.autoUpdate = false;
  return dyn;
}

/** What a stage tells the pipeline about its room, on its scene's `userData.room`; a scene without one is a preview. */
export interface RoomLight {
  bounds: FieldBox;
  outdoors: boolean;
  /** 0 to 1: how brightly the lamps and windows shine. */
  glow: number;
  /** How bright the street lamps among them burn (power is dear at times), 0 to 1. */
  dim: number;
  /** What the sky is doing, which the light follows (`lightscript.ts`). */
  sky: SkyState;
  /** How hard and which way the wind blows, along the floor. */
  wind: THREE.Vector2;
  /** Whatever else changes the colour of the ground (snow): the bounce is drawn again when it moves. */
  tint: number;
  water: WaterView | null;
  /** Mist lying on the ground: its colour, how thick it is (0 to 1), and how much of it is fog that fills the distance too. */
  mist: { color: THREE.Color; k: number; far: number };
  /** The picture's sky, for what the water mirrors. */
  skyHigh: THREE.Color;
  skyLow: THREE.Color;
  /** Seconds on the scene's clock. */
  time: number;
  /**
   * Fits what the room draws to the zoom: `px` pixels to a world unit; `coarse` for the light field's many looks; `eye`
   * when it is seen from eye level, where distance counts and not the zoom.
   */
  detail?: (px: number, growth: number, coarse: boolean, eye?: { x: number; z: number }) => void;
}

/** The actors of one scene, kept between frames. */
interface ActorCache {
  epoch: number;
  at: number;
  actors: THREE.Object3D[];
}

/** Walking the scene is not free, so the actors are collected again only after something was added, and at most every 20 frames. */
function refreshActors(cache: ActorCache, scene: THREE.Scene, drawn: number): void {
  if (cache.epoch === sceneEpoch() || drawn - cache.at <= 20) return;
  cache.epoch = sceneEpoch();
  cache.at = drawn;
  cache.actors.length = 0;
  scene.traverseVisible((o) => {
    if (o.userData.actor) cache.actors.push(o);
  });
}

/** Every material in the scene compiles again: something its programs bake in has changed. */
function recompile(scene: THREE.Scene): void {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true;
  });
}

interface SplitShadow {
  dyn: THREE.DirectionalLight;
  /** What the baked map was drawn for: the batches' epoch, the sun's place, its size. */
  epoch: number;
  key: Float64Array;
  hasKey: boolean;
  size: number;
  nextLive: number;
  at: number;
}
interface SceneLights {
  epoch: number;
  refs: LightRef[];
  sun?: THREE.DirectionalLight;
}

/** A full-screen pass: a plane drawn with a shader material. */
type Quad = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** A person or pet in the crowd, with its squared distance from the middle of the picture (in NDC). */
type Ranked = { o: THREE.Object3D; d: number };

/** A shadow step the next render takes: which map to draw, and whether it is the baked or the live one. */
type ShadowPlan = {
  sun: THREE.DirectionalLight;
  dyn: THREE.DirectionalLight;
  fixed: boolean;
  live: boolean;
};

export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  pixelSize = 3;
  outline = 1;
  crease = 1;
  private color?: THREE.WebGLRenderTarget;
  private solo?: THREE.WebGLRenderTarget;
  private normal?: THREE.WebGLRenderTarget;
  private readonly normals = new THREE.MeshNormalMaterial();
  private readonly quad: Quad;
  private readonly quadCreased: Quad;
  private readonly quadEye: Quad;
  private readonly quadCamera = new THREE.Camera();
  private size = "";

  style: RenderStyle = "classic";
  /** What an unconfigured pipeline's voxel frames fall back on: 0 = cheap, 1 = balanced, 2 = full (AO, tilt-shift, MSAA, 4k shadows). */
  quality = 2;
  /** Colours for the composite: haze toward the sky, and a gradient sky for scenes that have none. */
  hazeColor = new THREE.Color("#cfe8f8");
  skyTop = new THREE.Color("#7fc4e8");
  skyHor = new THREE.Color("#d6efee");
  gradient = false;
  night = 0;
  /** Set by `configure`; until then everything follows `quality`, as before. */
  private opts: Partial<PipelineOptions> = {};
  private vox?: THREE.WebGLRenderTarget;
  private voxKey = "";
  private post?: Post;
  /** The composite for the shooter's eyes. */
  private postEye?: Post;
  /** Set for each frame in first person; null looks down on the town. */
  shot: FirstPersonShot | null = null;
  /** Each room's soft light (`lightfield.ts`), kept while its scene is. */
  private readonly fields = new WeakMap<THREE.Scene, LightField>();
  private readonly lights = new WeakMap<THREE.Scene, SceneLights>();
  private mode: BakeMode | null = null;
  private lastScene: THREE.Scene | null = null;
  /** Frames since this scene came on. */
  private frameNo = 0;
  /** Frames drawn in all, whatever the scene: what is kept for a scene between visits is stamped with this. */
  private drawn = 0;
  private sized = "";
  private shadowsWere: boolean | null = null;
  private readonly steady = new Steady();
  private readonly lowSize = new THREE.Vector2();
  /** Who the camera follows (the player and their pet): the classic style draws them apart (`drawApart`). */
  followed: readonly THREE.Object3D[] = NOBODY;
  /** Per-frame facts for the console and the perf harness. */
  readonly last = { passes: 0, shadowUpdated: false, staticBakes: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
    });
    sortWithoutBoxing(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // The shadow map is redrawn on the pipeline's schedule (`shadowEvery`), not on every render() call.
    this.renderer.shadowMap.autoUpdate = false;
    this.staticCam.layers.set(STATIC_LAYER);
    // Sees nothing: a render with it is only its shadow step.
    this.blind.layers.disableAll();
    this.liveCam.layers.set(0);
    // The shadow step runs inside `render`; split shadows draw the baked and the live map with their own layers.
    const shadowMap = this.renderer.shadowMap;
    const stock = shadowMap.render.bind(shadowMap);
    shadowMap.render = (lights, scene, camera) => {
      const bake = this.skyBake;
      if (bake) {
        // The light field draws the still casters from all over the sky: only inside a render can three do that.
        this.skyBake = null;
        // Also with shadows switched off: a room's soft shade is not one of them.
        const on = shadowMap.enabled;
        shadowMap.enabled = true;
        bake((light) => {
          light.shadow.needsUpdate = true;
          shadowMap.needsUpdate = true;
          stock([light], scene, this.staticCam);
        });
        shadowMap.enabled = on;
        shadowMap.needsUpdate = false;
        return;
      }
      const plan = this.plan;
      if (!plan) return stock(lights, scene, camera);
      if (plan.fixed) {
        plan.sun.shadow.needsUpdate = true;
        stock([plan.sun], scene, this.staticCam);
      }
      if (plan.live) {
        plan.dyn.shadow.needsUpdate = true;
        shadowMap.needsUpdate = true;
        stock([plan.dyn], scene, this.liveCam);
      }
      this.plan = null;
    };
    trackAdditions();
    const plane = new THREE.PlaneGeometry(2, 2);
    const classic = (creased: boolean, eye = false) =>
      new THREE.Mesh(
        plane,
        new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          defines: creased ? { CREASE: "" } : eye ? { PERSPECTIVE: "" } : {},
          uniforms: {
            nearFar: { value: new THREE.Vector2() },
            tColor: { value: null },
            tDepth: { value: null },
            tNormal: { value: null },
            texel: { value: new THREE.Vector2() },
            span: { value: 1 },
            outline: { value: 1 },
            crease: { value: 1 },
            slip: { value: new THREE.Vector2() },
            tSolo: { value: null },
            tSoloDepth: { value: null },
            solo: { value: 0 },
          },
          transparent: true,
        }),
      );
    this.quad = classic(false);
    this.quadCreased = classic(true);
    this.quadEye = classic(false, true);
  }

  /** Applies explicit settings (see `PipelineOptions`); unset fields keep following `quality`. */
  configure(o: Partial<PipelineOptions>): void {
    Object.assign(this.opts, o);
    if (o.style) this.style = o.style;
    if (o.pixelSize !== undefined) this.pixelSize = o.pixelSize;
    if (o.outline !== undefined) this.outline = o.outline;
    if (o.crease !== undefined) this.crease = o.crease;
  }

  private readonly voxOpts: PipelineOptions = {
    style: "voxel",
    pixelSize: 1,
    outline: 0,
    crease: 0,
    renderScale: 1,
    dprCap: 1.5,
    shadowSize: 4096,
    blob: false,
    crowd: 16,
    shadowEvery: 1,
    aoSamples: 16,
    aoScale: 0.5,
    msaa: 4,
    tilt: true,
    haze: true,
    grade: true,
    growth: 1,
  };

  /** What a voxel frame is drawn with right now: the explicit options, or what `quality` implies. */
  private voxelOptions(): PipelineOptions {
    const q = this.quality;
    const o = this.opts;
    const out = this.voxOpts;
    out.renderScale = o.renderScale ?? (q === 0 ? 0.75 : 1);
    out.dprCap = o.dprCap ?? (q >= 2 ? 1.5 : 1);
    out.shadowSize = o.shadowSize ?? (q >= 2 ? 4096 : 2048);
    out.blob = o.blob ?? false;
    out.crowd = o.crowd ?? 16;
    out.shadowEvery = o.shadowEvery ?? 1;
    out.aoSamples = o.aoSamples ?? (q >= 2 ? 16 : q === 1 ? 10 : 0);
    out.aoScale = o.aoScale ?? (q >= 2 ? 0.5 : 0.25);
    out.msaa = o.msaa ?? (q >= 2 ? 4 : 0);
    out.tilt = o.tilt ?? q >= 2;
    out.haze = o.haze ?? true;
    out.grade = o.grade ?? true;
    out.growth = o.growth ?? 1;
    return out;
  }

  /** Low-resolution targets for a canvas of `w`×`h` CSS pixels: one rendered pixel is `pixelSize` screen pixels. */
  private targets(w: number, h: number, creased: boolean): void {
    // Through the shooter's eyes somebody far off is a few pixels, and has to be somebody: smaller ones.
    const size = this.shot ? Math.max(1, this.pixelSize * EYE_PIXEL) : this.pixelSize;
    const lw = Math.max(1, Math.floor(w / size));
    const lh = Math.max(1, Math.floor(h / size));
    const key = `${lw}x${lh}${creased ? "n" : ""}`;
    if (key === this.size) return;
    this.size = key;
    this.color?.dispose();
    this.solo?.dispose();
    this.normal?.dispose();
    this.normal = undefined;
    const picture = () =>
      new THREE.WebGLRenderTarget(lw, lh, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthTexture: new THREE.DepthTexture(lw, lh, THREE.FloatType),
      });
    this.color = picture();
    this.solo = picture();
    if (creased)
      this.normal = new THREE.WebGLRenderTarget(lw, lh, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
      });
    for (const q of [this.quad, this.quadCreased, this.quadEye]) {
      const u = q.material.uniforms;
      u.tColor!.value = this.color.texture;
      u.tDepth!.value = this.color.depthTexture;
      u.tNormal!.value = this.normal?.texture ?? null;
      u.tSolo!.value = this.solo.texture;
      u.tSoloDepth!.value = this.solo.depthTexture;
      u.texel!.value.set(1 / lw, 1 / lh);
    }
  }

  private setSize(w: number, h: number, dpr: number): void {
    const key = `${w}x${h}@${dpr}`;
    if (key === this.sized) return;
    this.sized = key;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
  }

  /** The lights of a scene, found once and again only after something was added. */
  private lightsOf(scene: THREE.Scene): SceneLights {
    const known = this.lights.get(scene);
    if (known && known.epoch === sceneEpoch()) return known;

    const found: SceneLights = { epoch: sceneEpoch(), refs: [] };
    scene.traverse((o) => {
      const l = o as THREE.Light;
      if (!l.isLight || this.ours(o)) return;
      found.refs.push({
        l,
        hemi: !!(l as THREE.HemisphereLight).isHemisphereLight,
        color: new THREE.Color(),
        ground: new THREE.Color(),
        intensity: 0,
      });
      if (isSun(l)) found.sun = l;
    });
    this.lights.set(scene, found);
    return found;
  }

  /** Where the eye is, in first person. */
  private readonly eyeAt = new THREE.Vector3();
  private readonly splits = new WeakMap<THREE.Scene, SplitShadow>();
  private readonly blobSets = new WeakMap<THREE.Scene, BlobSet>();

  /** Under every person and pet in view, a soft disc: the whole job is one instanced draw. */
  private blobs(scene: THREE.Scene, on: boolean): void {
    let b = this.blobSets.get(scene);
    if (!on) {
      if (b) b.mesh.visible = false;
      return;
    }
    if (!b) {
      b = { mesh: blobMesh(), actors: [], epoch: -1, at: 0 };
      scene.add(b.mesh);
      this.blobSets.set(scene, b);
    }
    b.mesh.visible = true;
    refreshActors(b, scene, this.drawn);

    let n = 0;
    const m = b.mesh;
    for (const a of b.actors) {
      if (n >= BLOBS) break;
      if (!a.visible) continue;
      const e = a.matrixWorld.elements;
      const r = (a.userData.shadowRadius as number | undefined) ?? 0.34;
      this.ball.center.set(e[12]!, e[13]!, e[14]!);
      this.ball.radius = r * 2;
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      const s = r * 2 * (a.scale.x || 1);
      blobMatrix.makeScale(s, s, s).setPosition(e[12]!, e[13]! + 0.03, e[14]!);
      m.setMatrixAt(n++, blobMatrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  }

  /** Set for one render: the light field's work with the shadow machinery. */
  private skyBake: ((cast: (light: THREE.DirectionalLight) => void) => void) | null = null;
  private readonly blind = new THREE.Camera();
  private dummy?: THREE.WebGLRenderTarget;
  /** What the next render's shadow step does (see `shadowsFor`); null leaves it to three. */
  private plan: ShadowPlan | null = null;
  private readonly planScratch: ShadowPlan = { sun: null!, dyn: null!, fixed: false, live: false };
  private readonly staticCam = new THREE.Camera();
  private readonly liveCam = new THREE.Camera();

  /** A light is part of the scene's own lighting, not something the pipeline added. */
  private ours(o: THREE.Object3D): boolean {
    return !!o.userData.shadowDyn;
  }

  private shadowsFor(scene: THREE.Scene, size: number, every: number): void {
    const r = this.renderer;
    const { sun } = this.lightsOf(scene);
    const on = size > 0 && !!sun;
    if (this.shadowsWere !== on) {
      // Programs bake in whether shadows are on: they recompile once when it flips.
      this.shadowsWere = on;
      r.shadowMap.enabled = size > 0;
      recompile(scene);
    }
    if (sun) {
      sun.castShadow = size > 0;
      const sh = sun.shadow;
      if (size > 0 && sh.mapSize.x !== size) {
        sh.mapSize.set(size, size);
        sh.map?.dispose();
        sh.map = null;
        const st = this.splits.get(scene);
        if (st) st.size = 0;
      }
      if (on) stabilizeShadow(sun);
    }
    this.last.shadowUpdated = false;
    // Once a room is batched its shadow splits in two (and stays split, so the shaders don't change back and forth).
    let st = this.splits.get(scene);
    // The split's light goes in as soon as the room is batched (`prepare`), dark and never drawn into until the
    // split starts: shaders count lights, so the ones compiled ahead of the room's first frame stay the ones it uses.
    if (!st && on && sun && scene.userData.splitReady && !scene.userData.splitLight) {
      const dyn = newSplitLight();
      scene.add(dyn, dyn.target);
      scene.userData.splitLight = dyn;
    }
    // Its map has to exist before anything samples it (an empty shadow sampler fails every draw): drawn once, empty.
    const split = scene.userData.splitLight as THREE.DirectionalLight | undefined;
    const unmapped = !st && !!split?.castShadow && !split.shadow.map;
    if (unmapped) split.shadow.needsUpdate = true;
    const splitDue = this.frameNo > 30 || scene.userData.splitReady;
    if (!st && on && sun && !bakePending(scene) && splitDue) {
      const dyn = split ?? newSplitLight();
      if (dyn.parent !== scene) scene.add(dyn, dyn.target);
      st = { dyn, epoch: -1, key: new Float64Array(15), hasKey: false, size: 0, nextLive: 0, at: 0 };
      this.splits.set(scene, st);
    }
    if (!st || !sun) {
      r.shadowMap.needsUpdate =
        on && (unmapped || this.frameNo % Math.max(1, every) === 0 || !sun?.shadow.map);
      this.last.shadowUpdated = r.shadowMap.needsUpdate;
      return;
    }
    const dyn = st.dyn;
    dyn.visible = dyn.castShadow = on;
    this.plan = null;
    if (!on) {
      r.shadowMap.needsUpdate = false;
      return;
    }
    // The key rounds the sun's position and target to a 0.2 grid, then compares the 15 fields numerically:
    // a sun that drifts less than that does not redraw the small map.
    const sc = sun.shadow.camera;
    const k0 = Math.round(sun.position.x / 0.2);
    const k1 = Math.round(sun.position.y / 0.2);
    const k2 = Math.round(sun.position.z / 0.2);
    const k3 = Math.round(sun.target.position.x / 0.2);
    const k4 = Math.round(sun.target.position.y / 0.2);
    const k5 = Math.round(sun.target.position.z / 0.2);
    const sk = st.key;
    const keyChanged =
      !st.hasKey ||
      sk[0] !== k0 ||
      sk[1] !== k1 ||
      sk[2] !== k2 ||
      sk[3] !== k3 ||
      sk[4] !== k4 ||
      sk[5] !== k5 ||
      sk[6] !== sc.left ||
      sk[7] !== sc.right ||
      sk[8] !== sc.top ||
      sk[9] !== sc.bottom ||
      sk[10] !== sc.near ||
      sk[11] !== sc.far ||
      sk[12] !== sc.zoom ||
      sk[13] !== sun.shadow.bias ||
      sk[14] !== sun.shadow.normalBias;
    dyn.position.copy(sun.position);
    dyn.target.position.copy(sun.target.position);
    dyn.shadow.bias = sun.shadow.bias;
    dyn.shadow.normalBias = sun.shadow.normalBias;
    dyn.shadow.radius = sun.shadow.radius;
    const liveSize = Math.max(512, Math.min(2048, size / 2));
    if (dyn.shadow.mapSize.x !== liveSize) {
      dyn.shadow.mapSize.set(liveSize, liveSize);
      dyn.shadow.map?.dispose();
      dyn.shadow.map = null;
    }
    const dc = dyn.shadow.camera;
    const near = this.shot;
    if (near) {
      // The still map covers the whole town and is drawn once; what moves only throws a shadow near the eye.
      const reach = near.shadowReach;
      const { x, z } = this.eyeAt;
      const by = this.ndc.copy(sun.position).sub(sun.target.position);
      dyn.target.position.set(x, 0, z);
      dyn.position.copy(dyn.target.position).add(by);
      if (dc.right !== reach || dc.near !== sc.near || dc.far !== sc.far) {
        dc.left = dc.bottom = -reach;
        dc.right = dc.top = reach;
        dc.near = sc.near;
        dc.far = sc.far;
        dc.zoom = 1;
        dc.updateProjectionMatrix();
      }
    } else if (
      dc.left !== sc.left ||
      dc.right !== sc.right ||
      dc.top !== sc.top ||
      dc.bottom !== sc.bottom ||
      dc.near !== sc.near ||
      dc.far !== sc.far ||
      dc.zoom !== sc.zoom
    ) {
      dc.left = sc.left;
      dc.right = sc.right;
      dc.top = sc.top;
      dc.bottom = sc.bottom;
      dc.near = sc.near;
      dc.far = sc.far;
      dc.zoom = sc.zoom;
      dc.updateProjectionMatrix();
    }
    stabilizeShadow(dyn);
    sun.shadow.autoUpdate = false;
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    dyn.updateMatrixWorld();
    dyn.target.updateMatrixWorld();
    classifyCasters(scene);
    const now = performance.now();
    const invalid = st.epoch !== staticShadowEpoch() || st.size !== size || !sun.shadow.map;
    const plan = this.planScratch;
    plan.sun = sun;
    plan.dyn = dyn;
    plan.fixed = false;
    plan.live = false;
    // A moving sun redraws the baked map at most every 120 ms, so a slow pan does not redraw it every frame.
    if (invalid || (keyChanged && now - st.at > 120)) {
      st.epoch = staticShadowEpoch();
      sk[0] = k0;
      sk[1] = k1;
      sk[2] = k2;
      sk[3] = k3;
      sk[4] = k4;
      sk[5] = k5;
      sk[6] = sc.left;
      sk[7] = sc.right;
      sk[8] = sc.top;
      sk[9] = sc.bottom;
      sk[10] = sc.near;
      sk[11] = sc.far;
      sk[12] = sc.zoom;
      sk[13] = sun.shadow.bias;
      sk[14] = sun.shadow.normalBias;
      st.hasKey = true;
      st.size = size;
      st.at = now;
      plan.fixed = true;
      this.last.staticBakes++;
    }
    if (plan.fixed || this.drawn >= st.nextLive || !dyn.shadow.map) {
      st.nextLive = this.drawn + Math.max(1, every);
      plan.live = true;
    }
    this.plan = plan.fixed || plan.live ? plan : null;
    r.shadowMap.needsUpdate = !!this.plan;
    this.last.shadowUpdated = !!this.plan;
  }

  /** The room's soft light, made on its first frame; null for a scene with no room round it. */
  private fieldOf(scene: THREE.Scene, room: RoomLight | undefined): LightField | null {
    if (!room) return null;
    let f = this.fields.get(scene);
    if (!f) {
      f = new LightField(room.bounds, STATIC_LAYER);
      f.outdoors = room.outdoors;
      this.fields.set(scene, f);
      const made = f;
      const off = scene.userData.onDispose as (() => void) | undefined;
      scene.userData.onDispose = () => {
        off?.();
        made.dispose();
        this.fields.delete(scene);
        if (this.lastScene === scene) this.lastScene = null;
      };
    }
    return f;
  }

  /** Every real light but the sun and the sky goes to the light field: no material loops over lamps. */
  private hideLamps(scene: THREE.Scene, hide: boolean): void {
    for (const e of this.lightsOf(scene).refs) {
      if ((e.l as THREE.PointLight).isPointLight) e.l.layers.set(hide ? LAMP_LAYER : 0);
    }
  }

  private readonly frameSun = new THREE.Vector3();
  private readonly frameSunLit = new THREE.Color();
  private readonly frameSkyLit = new THREE.Color();
  private readonly frameHaze = new THREE.Color();

  /** The full look: a warm sun, a blue shade by how much sky a point sees, lamps, bounce, then `post.ts`. */
  private renderVoxel(scene: THREE.Scene, camera: Lens, w: number, h: number): void {
    const r = this.renderer;
    const o = this.voxelOptions();
    const room = scene.userData.room as RoomLight | undefined;
    const dpr = Math.min(window.devicePixelRatio || 1, o.dprCap) * o.renderScale;
    this.setSize(w, h, dpr);
    const lw = Math.max(1, Math.floor(w * dpr));
    const lh = Math.max(1, Math.floor(h * dpr));
    const key = `${lw}x${lh}x${o.msaa}`;
    if (key !== this.voxKey) {
      this.voxKey = key;
      this.vox?.dispose();
      this.vox = new THREE.WebGLRenderTarget(lw, lh, {
        type: THREE.HalfFloatType,
        samples: o.msaa,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthTexture: new THREE.DepthTexture(lw, lh, THREE.FloatType),
      });
    }
    bindSurfaces(r);
    const { refs, sun } = this.lightsOf(scene);
    this.hideLamps(scene, true);
    const night = this.night;
    const outdoors = room?.outdoors ?? false;
    const lit = room && outdoors ? moodOf(room.sky) : null;
    for (const e of refs) {
      const l = e.l;
      e.color.copy(l.color);
      e.intensity = l.intensity;
      if (e.hemi) {
        const hemi = l as THREE.HemisphereLight;
        e.ground.copy(hemi.groundColor);
        if (lit) {
          hemi.color.copy(lit.fill);
          hemi.groundColor.copy(lit.ground);
          hemi.intensity = lit.fillK;
        } else {
          hemi.color.lerp(ROOM_SHADE, 0.45);
          hemi.groundColor.lerp(ROOM_GROUND, 0.5);
          hemi.intensity = e.intensity * 0.86;
        }
      } else if (l === sun) {
        if (lit) {
          l.color.copy(lit.key);
          l.intensity = lit.keyK;
        } else {
          l.color.lerp(ROOM_WARM, 0.35 * (1 - night));
          l.intensity = e.intensity * 1.08;
        }
      }
    }
    this.blobs(scene, o.blob);
    if (sun) {
      const sh = sun.shadow;
      sun.userData.classic ??= { size: sh.mapSize.x, radius: sh.radius, bias: sh.bias };
      sh.radius = o.shadowSize >= 2048 ? 4 : 2;
      sh.bias = -0.00032;
    }

    const now = performance.now();
    // How big things are at the zoom being settled on, so detail does not flicker while it eases.
    const pxPerUnit = view.pxPerUnit * (lw / w);
    const from = isEye(camera) ? this.eyeAt : undefined;
    room?.detail?.(pxPerUnit, o.growth, false, from);
    reliefFor(pxPerUnit);
    const time = room?.time ?? now / 1000;
    const field = this.fieldOf(scene, room);
    const light = sun && { sun, glow: room?.glow ?? 0, dim: room?.dim ?? 1, tint: room?.tint ?? 0 };
    if (field && light) {
      const cast = (bake: (c: (l: THREE.DirectionalLight) => void) => void) => {
        this.skyBake = bake;
        room?.detail?.(pxPerUnit, o.growth, true);
        this.dummy ??= new THREE.WebGLRenderTarget(1, 1);
        r.setRenderTarget(this.dummy);
        r.render(scene, this.blind);
        this.skyBake = null;
        room?.detail?.(pxPerUnit, o.growth, false, from);
      };
      field.before(r, scene, stillEpoch(scene), cast, light, now);
    }
    this.shadowsFor(scene, o.shadowSize, o.shadowEvery);

    this.frameSun.set(0.3, 1, 0.4);
    this.frameSunLit.setRGB(0.9, 0.85, 0.75);
    if (sun) {
      this.frameSun.copy(sun.position).sub(sun.target.position).normalize();
      this.frameSunLit.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    }
    const hemi = refs.find((e) => e.hemi)?.l;
    this.frameSkyLit.setRGB(0.3, 0.3, 0.32);
    if (hemi) this.frameSkyLit.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
    SHADE.uSunW.value.copy(this.frameSun);
    SHADE.uTime.value = time;
    SHADE.uHot.value = outdoors ? 1 + 1.6 * night : 1.9;
    const dusk = outdoors ? 1.15 * night : 0;
    SHADE.uAlive.value.set(1.46 + dusk, 1.2 + dusk, 1 + dusk);
    if (room) {
      SHADE.uWind.value.set(room.wind.x, room.wind.y, Math.min(1.5, 0.25 + room.wind.length() * 0.35));
      const k = SHADE.uCloudAt.value;
      k.set((time * 0.0035) % 1, (time * 0.0022) % 1, 0.021, 0.36 + room.sky.cloud * 0.2);
      SHADE.uShadeK.value.z = outdoors ? 0.5 * (1 - night) : 0;
    } else SHADE.uShadeK.value.z = 0;
    SHADE.uShadeK.value.w = 0.1;

    SHADE.uAir.value.set(
      this.frameSkyLit.r + this.frameSunLit.r * 0.55 + 0.04,
      this.frameSkyLit.g + this.frameSunLit.g * 0.55 + 0.04,
      this.frameSkyLit.b + this.frameSunLit.b * 0.55 + 0.05,
    );
    FLAT.uSunE.value.copy(this.frameSunLit).multiplyScalar(Math.PI);
    FLAT.uSkyE.value.copy(this.frameSkyLit).multiplyScalar(Math.PI);
    if (hemi)
      FLAT.uGroundE.value.copy((hemi as THREE.HemisphereLight).groundColor).multiplyScalar(hemi.intensity);
    FLAT.uSnowE.value = room?.tint ?? 0;
    FLAT.uPicture.value.set(lw, lh);
    // The maps are drawn inside the render below: the flat-lit things read them from the vertex shader after that.
    bindSun(r, sun, this.splits.get(scene)?.dyn);
    field?.bind();
    if (!isEye(camera)) this.steady.hold(camera, lw, lh, now);
    r.setRenderTarget(this.vox!);
    r.render(scene, camera);
    this.drawHands(scene);
    if (field && light) field.after(r, scene, light, now);
    // Other renderers (the bag's icons, a shop's preview) draw with the same materials: leave them a plain sky.
    unbindField();
    SHADE.uShadeK.value.z = 0;
    SHADE.uHot.value = 1;
    SHADE.uAir.value.set(1, 1, 1);

    for (const e of refs) {
      e.l.color.copy(e.color);
      e.l.intensity = e.intensity;
      if (e.hemi) (e.l as THREE.HemisphereLight).groundColor.copy(e.ground);
    }

    let post: Post;
    if (isEye(camera)) post = this.postEye ??= new Post(true);
    else post = this.post ??= new Post();
    const mist = outdoors ? room?.mist : undefined;
    const fog = mist?.far ?? 0;
    // Haze by depth: from the middle of the picture on, so what is near you is always clear.
    const eye = camera.position;
    const mid = Math.hypot(
      eye.x - (sun?.target.position.x ?? 0),
      eye.y,
      eye.z - (sun?.target.position.z ?? 0),
    );
    post.render(r, {
      color: this.vox!.texture,
      depth: this.vox!.depthTexture!,
      width: lw,
      height: lh,
      camera,
      aoSamples: o.aoSamples,
      aoScale: o.aoScale,
      bloom: o.grade,
      tilt: o.tilt && !isEye(camera),
      haze: o.haze && outdoors ? (isEye(camera) ? 0.62 + 0.36 * fog : 0.34 + 0.5 * fog) : 0,
      hazeColor: lit ? this.frameHaze.copy(lit.low).lerp(lit.high, 0.2) : this.hazeColor,
      hazeFrom: isEye(camera) ? 16 - 13 * fog : mid + 12 - 16 * fog,
      hazeTo: isEye(camera) ? 170 - 130 * fog : mid + 62 - 34 * fog,
      mist: mist && mist.k > 0.01 ? mist : null,
      field: field ?? null,
      gradient: this.gradient,
      skyTop: this.skyTop,
      skyHor: this.skyHor,
      exposure: lit ? lit.exposure : 0.98 + 0.32 * night,
      grade: o.grade,
      night: Math.max(night, outdoors ? 0 : 0.75),
      time,
      wind: room?.wind ?? DEFAULT_WIND,
      water: room?.water ?? null,
      gloss: room && !outdoors ? FLOOR_GLOSS : 0,
      sunDir: this.frameSun,
      sunLit: this.frameSunLit,
      skyLit: this.frameSkyLit,
      skyHigh: lit?.high ?? this.skyTop,
      skyLow: lit?.low ?? this.skyHor,
      domeHigh: room?.skyHigh ?? this.skyTop,
      domeLow: room?.skyLow ?? this.skyHor,
      slip: isEye(camera) ? NO_SLIP : this.steady.back,
    });
    if (!isEye(camera)) this.steady.release(camera);
    this.last.passes = 1 + post.passes;
  }

  /** Frees the render targets, the composite passes and the renderer itself. */
  dispose(): void {
    this.lastScene = null;
    unbindField();
    this.color?.dispose();
    this.solo?.dispose();
    this.normal?.dispose();
    this.vox?.dispose();
    this.dummy?.dispose();
    this.color = this.solo = this.normal = this.vox = this.dummy = undefined;
    this.post?.dispose();
    this.postEye?.dispose();
    this.post = this.postEye = undefined;
    for (const quad of [this.quad, this.quadCreased, this.quadEye]) {
      quad.geometry.dispose();
      quad.material.dispose();
    }
    this.normals.dispose();
    dropSurfaces(this.renderer);
    dropBlank(this.renderer);
    this.renderer.dispose();
  }

  /** Back to the classic styles: the lamps light the scene themselves again, and the sun's shadow is its own. */
  private leaveVoxel(scene: THREE.Scene): void {
    this.hideLamps(scene, false);
    this.voxKey = "";
    this.vox?.dispose();
    this.vox = undefined;
    scene.traverse((o) => {
      const l = o as THREE.DirectionalLight;
      const c = l.userData.classic as { size: number; radius: number; bias: number } | undefined;
      if (!l.isDirectionalLight || !c) return;
      l.shadow.mapSize.set(c.size, c.size);
      l.shadow.map?.dispose();
      l.shadow.map = null;
      l.shadow.radius = c.radius;
      l.shadow.bias = c.bias;
    });
  }

  /** What is in the hands, over the picture so far: its own camera, its own sliver of the depth buffer. */
  private drawHands(scene: THREE.Scene): void {
    const hands = this.shot?.hands;
    if (!hands) return;
    const r = this.renderer;
    const { background } = scene;
    // A background clears what has been drawn.
    scene.background = null;
    r.autoClear = false;
    r.shadowMap.needsUpdate = false;
    this.plan = null;
    for (const { l } of this.lightsOf(scene).refs) l.layers.enable(HANDS_LAYER);
    this.splits.get(scene)?.dyn.layers.enable(HANDS_LAYER);
    r.render(scene, hands);
    r.autoClear = true;
    scene.background = background;
  }

  render(scene: THREE.Scene, camera: Lens, w: number, h: number, detailView?: number): void {
    // A preview draws between the world's frames: what the world's camera sees stays what the world animates by.
    const isPreview = !scene.userData.room;
    const { sees, pxPerUnit } = view;
    // World matrices once per frame: the shadow passes run before the renderer's own update would, and need them fresh.
    camera.layers.enable(STATIC_LAYER);
    this.look(scene, camera, w, h);
    scene.updateMatrixWorld();
    const auto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    try {
      this.draw(scene, camera, w, h, detailView ? h / detailView : view.pxPerUnit);
    } finally {
      scene.matrixWorldAutoUpdate = auto;
      if (isPreview) Object.assign(view, { sees, pxPerUnit });
    }
  }

  private readonly crowds = new WeakMap<THREE.Scene, ActorCache>();
  private readonly rankPool: Ranked[] = [];
  private readonly rank: Ranked[] = [];
  private readonly ndc = new THREE.Vector3();

  /**
   * Only the people nearest the middle of the picture are animated in full: past `crowd` of them the rest are drawn
   * frozen, gliding without a stride. Marked on each one as `userData.lod` for the animation code to read.
   */
  private rankActors(scene: THREE.Scene): void {
    let c = this.crowds.get(scene);
    if (!c) {
      c = { epoch: -1, at: -99, actors: [] };
      this.crowds.set(scene, c);
    }
    refreshActors(c, scene, this.drawn);

    const budget = this.voxelOptions().crowd;
    if (c.actors.length <= budget) {
      for (const a of c.actors) a.userData.lod = 0;
      return;
    }
    const n = c.actors.length;
    this.rank.length = n;
    for (let i = 0; i < n; i++) {
      const a = c.actors[i]!;
      const e = a.matrixWorld.elements;
      this.ndc.set(e[12]!, e[13]!, e[14]!);
      // Looking down, the ones in the middle of the picture count most; from eye level, the ones nearest.
      if (this.shot) this.ndc.set(this.ndc.distanceTo(this.eyeAt), 0, 0);
      else this.ndc.project(this.cam!);
      let slot = this.rankPool[i];
      if (!slot) {
        slot = { o: a, d: 0 };
        this.rankPool[i] = slot;
      }
      slot.o = a;
      slot.d = this.ndc.x * this.ndc.x + this.ndc.y * this.ndc.y;
      this.rank[i] = slot;
    }
    this.rank.sort((a, b) => a.d - b.d);
    for (let i = 0; i < n; i++) {
      this.rank[i]!.o.userData.lod = i < budget ? 0 : 1;
    }
    this.rank.length = 0;
  }

  private cam?: THREE.Camera;
  private readonly frustum = new THREE.Frustum();
  private readonly viewMatrix = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere();
  private readonly seesFn = (p: THREE.Vector3, r: number): boolean => {
    this.ball.center.set(p.x, p.y + r * 0.5, p.z);
    this.ball.radius = r;
    return this.frustum.intersectsSphere(this.ball);
  };

  /** Tells animation code what the camera sees (`freeze.ts`): how big things are, and what is out of the picture. */
  private look(scene: THREE.Scene, camera: Lens, w: number, h: number): void {
    camera.updateMatrixWorld();
    this.cam = camera;
    this.frustum.setFromProjectionMatrix(
      this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (isEye(camera)) {
      this.eyeAt.setFromMatrixPosition(camera.matrixWorld);
      // As big as things are a few steps off: near enough to show their trim.
      view.pxPerUnit = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * EYE_DETAIL);
    } else view.pxPerUnit = w / ((camera.right - camera.left) / camera.zoom);
    view.sees = this.seesFn;
    this.rankActors(scene);
    if (!scene.userData.room) return;
    // Frozen copies of people who left every scene are freed now and then.
    watchAll();
    if (++view.frame % 300 === 0) sweep();
  }

  /**
   * The CPU work a scene's first frame would do (batching its still parts, swapping in the blocky geometry), done
   * early on a room that is built but not yet shown, so the frame it is first shown on is only the draw.
   */
  prepare(scene: THREE.Scene): void {
    const voxel = this.style === "voxel";
    // Before the first frame of all (a room built behind the loading veil) the mode is the style's.
    this.mode ??= voxel ? "block" : "smooth";
    if (this.mode !== (voxel ? "block" : "smooth")) return;
    setLook(voxel);
    syncBaked(scene, this.mode);
    if (voxel) {
      blockify(scene);
      scene.userData.blockEpoch = sceneEpoch();
      this.hideLamps(scene, true);
    }
    // Batched now, so its shadow may split at once (`shadowsFor`): the frames that compile its shaders ahead see
    // the lights it will keep, rather than every material compiling again thirty frames after it is shown.
    scene.userData.splitReady = true;
  }

  private draw(scene: THREE.Scene, camera: Lens, w: number, h: number, detailPx: number): void {
    const r = this.renderer;
    this.drawn++;
    this.frameNo++;
    if (scene !== this.lastScene) this.frameNo = 0;
    this.lastScene = scene;
    setSmoothBands(this.style === "voxel");
    if (setLook(this.style === "voxel")) recompile(scene);
    const mode: BakeMode = this.style === "voxel" ? "block" : "smooth";
    if (mode !== this.mode) {
      this.mode = mode;
      thawAll(mode);
    }
    syncBaked(scene, mode);
    updateDetails(scene, detailPx);
    if (this.style === "voxel") {
      // Only when something was added since: swapping geometries is not free, and the scene is mostly still.
      if (!scene.userData.blocky || scene.userData.blockEpoch !== sceneEpoch()) {
        blockify(scene);
        scene.userData.blockEpoch = sceneEpoch();
      }
      scene.userData.blocky = true;
      this.renderVoxel(scene, camera, w, h);
      return;
    }
    if (scene.userData.blocky) {
      unblockify(scene);
      scene.userData.blocky = false;
      scene.userData.blockyDone = false;
    }
    if (this.voxKey) this.leaveVoxel(scene);
    this.setSize(w, h, 1);
    const creased = this.crease > 0;
    this.targets(w, h, creased);
    this.shadowsFor(scene, this.opts.shadowSize ?? 2048, this.opts.shadowEvery ?? 1);
    this.blobs(scene, !!this.opts.blob);
    if (isEye(camera)) {
      this.drawPlain(scene, camera);
      return;
    }
    const q = creased ? this.quadCreased : this.quad;
    const u = q.material.uniforms;
    u.span!.value = camera.far - camera.near;
    u.outline!.value = this.outline;
    u.crease!.value = this.crease;
    const { width: lw, height: lh } = this.color!;
    this.steady.hold(camera, lw, lh, performance.now());
    u.slip!.value.copy(this.steady.slid).divide(this.lowSize.set(lw, lh));
    const apart = creased ? NOBODY : this.followed.filter((o) => o.visible && isUnder(o, scene));
    u.solo!.value = apart.length ? 1 : 0;

    // What is see-through about them (an aura, a visor) is drawn with the world too, which may stand in its way.
    const bodies: THREE.Object3D[] = [];
    for (const o of apart)
      o.traverseVisible((x) => {
        const mat = (x as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (mat && x.layers.mask === 1 && (Array.isArray(mat) || !mat.transparent)) bodies.push(x);
      });
    for (const x of bodies) x.layers.mask = 0;
    r.setRenderTarget(this.color!);
    r.render(scene, camera);
    for (const x of bodies) x.layers.mask = 1;
    this.last.passes = 2;
    if (apart.length) {
      this.steady.release(camera);
      this.drawApart(scene, camera, apart);
      this.last.passes = 3;
    }

    if (creased) {
      // Normals of everything solid: see-through things (glass, faces, light cones) would draw lines.
      const hidden: THREE.Object3D[] = [];
      scene.traverseVisible((o) => {
        const isSeeThrough = o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.transparent;
        if (isSeeThrough) hidden.push(o);
      });
      for (const o of hidden) o.visible = false;
      const background = scene.background;
      scene.background = null;
      scene.overrideMaterial = this.normals;
      r.setRenderTarget(this.normal!);
      r.setClearColor(0x8080ff, 1);
      r.clear();
      // The shadow map from the colour pass is still good: this one only reads normals.
      r.shadowMap.needsUpdate = false;
      r.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = background;
      for (const o of hidden) o.visible = true;
      r.setClearColor(0x000000, 0);
      this.last.passes = 3;
    }

    this.steady.release(camera);
    r.setRenderTarget(null);
    r.clear();
    r.render(q, this.quadCamera);
  }

  /** Medium's picture through the shooter's eyes: no sliding to hold it still, and nobody to draw apart. */
  private drawPlain(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    const u = this.quadEye.material.uniforms;
    u.span!.value = camera.far;
    u.nearFar!.value.set(camera.near, camera.far);
    u.outline!.value = this.outline;
    u.solo!.value = 0;
    u.slip!.value.set(0, 0);
    r.setRenderTarget(this.color!);
    r.render(scene, camera);
    this.drawHands(scene);
    r.setRenderTarget(null);
    r.clear();
    r.render(this.quadEye, this.quadCamera);
    this.last.passes = 2;
  }

  /**
   * Draws `apart` alone, unslid, into a picture of their own. The scene is lent out with nothing but them and its lights
   * in it, rather than moved to another: a material that meets two scenes looks its program up again at every change.
   */
  private drawApart(scene: THREE.Scene, camera: THREE.OrthographicCamera, apart: THREE.Object3D[]): void {
    const { children, background } = scene;
    const lit = this.lightsOf(scene).refs.filter(({ l }) => {
      for (let p: THREE.Object3D | null = l; p; p = p.parent)
        if (!p.visible || apart.includes(p)) return false;
      return true;
    });
    scene.children = [...apart, ...lit.map(({ l }) => l)];
    scene.background = null;
    this.renderer.setRenderTarget(this.solo!);
    this.renderer.render(scene, camera);
    scene.children = children;
    scene.background = background;
  }
}

/**
 * Whether `l` is a scene's sun. A stage marks its own: with shadows switched off it casts none, and lights the room all
 * the same. In a scene without a stage (a preview) it is the light that casts a shadow.
 */
export function isSun(l: THREE.Light): l is THREE.DirectionalLight {
  return (
    (l as THREE.DirectionalLight).isDirectionalLight === true && (l.userData.sun === true || l.castShadow)
  );
}

const NOBODY: THREE.Object3D[] = [];
const NO_SLIP = new THREE.Vector2();
/** How big Medium's pixels are in first person, times the usual. */
const EYE_PIXEL = 2 / 3;
/** In first person, small trim is drawn as if everything stood this many units away. */
const EYE_DETAIL = 7;
/** Whether `o` is somewhere in `scene`. */
function isUnder(o: THREE.Object3D, scene: THREE.Scene): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === scene) return true;
  return false;
}
