import type { GraphicsSettings } from "../../settings/graphics.ts";
import type { Pipeline, PipelineOptions } from "../engine/pipeline.ts";
import { setGeometryDetail, setTextureCap } from "../kit/kit.ts";

/** Past this many device pixels per CSS pixel, a picture costs more fill and looks about the same. */
export const MAX_PIXEL_RATIO = 2;

/** Medium and Low draw the classic look on lean geometry. */
const isLeanTier = (s: GraphicsSettings): boolean => s.tier === "medium" || s.tier === "low";

/**
 * What each graphics tier means for the 3D pipeline. Medium is the genuinely light one: the classic look at a lower
 * resolution with silhouette lines, and soft discs for shadows. High adds the full look: shadow maps, contact shade,
 * haze and grade. Ultra adds tilt-shift and finer sampling, and draws its shadows every frame.
 */
export function pipelineOptions(s: GraphicsSettings): Partial<PipelineOptions> {
  if (isLeanTier(s)) {
    return {
      style: "classic",
      pixelSize: 3 / s.renderScale,
      outline: 1,
      shadowSize: 0,
      blob: true,
      crowd: 8,
      shadowEvery: 1,
      dprCap: 1,
      renderScale: 1,
    };
  }
  const ultra = s.tier === "ultra";
  const ratioCap = Math.min(s.dprCap, MAX_PIXEL_RATIO / Math.max(0.5, s.renderScale));
  return {
    style: "voxel",
    pixelSize: 1,
    renderScale: s.renderScale,
    dprCap: ratioCap,
    shadowSize: s.shadows === "off" ? 0 : s.shadowMap,
    blob: s.shadows === "off",
    shadowEvery: ultra ? 1 : 2,
    aoSamples: s.ao ? (ultra ? 24 : 12) : 0,
    aoScale: 0.5,
    crowd: ultra ? 32 : 16,
    // Two samples leave a lawn, a fence and a window's bars glittering as one walks; four cost little more.
    msaa: 4,
    tilt: s.post.tiltShift,
    haze: s.post.haze,
    grade: s.post.grade,
    growth: ultra ? 1 : 0.72,
  };
}

/** Sets up the pipeline, and the kit for rooms built from now on; returns the geometry detail those get. */
export function applyGraphics(pipe: Pipeline, s: GraphicsSettings): 0 | 1 {
  // Plain boxes and smaller surfaces on Medium.
  const lean = isLeanTier(s);
  const detail = lean ? 0 : 1;
  setGeometryDetail(detail);
  setTextureCap(lean ? 1024 : 2048);
  pipe.configure(pipelineOptions(s));
  return detail;
}
