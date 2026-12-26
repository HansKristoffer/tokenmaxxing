import { useState, useSyncExternalStore } from "react";
import { fps } from "../fps/store.ts";
import { townView } from "../game/follow.ts";
import { type MouseMode, mouseMode } from "../game/mouse.ts";
import { perf } from "../game/stage.ts";
import { gpuName } from "../settings/detect.ts";
import {
  type FpsCap,
  type GraphicsState,
  graphics,
  type Labels,
  type Shadows,
  TIER_BLURBS,
  TIER_NAMES,
  TIERS,
  type TierChoice,
} from "../settings/graphics.ts";
import { useHud } from "../store.ts";
import { hudCalm } from "./calm.ts";
import { Modal, Pills, useFresh, useTicker } from "./ui.tsx";

function useGraphics<T>(select: (s: GraphicsState) => T): T {
  return useSyncExternalStore(graphics.subscribe, () => select(graphics.get()));
}

const CHOICES: readonly TierChoice[] = ["auto", ...TIERS];
const FPS: readonly (readonly [string, string])[] = [
  ["30", "30"],
  ["60", "60"],
  ["0", "Uncapped"],
];
const LABELS: readonly (readonly [Labels, string])[] = [
  ["near", "Nearby"],
  ["all", "All"],
];
const SHADOWS: readonly (readonly [Shadows, string])[] = [
  ["off", "Off"],
  ["low", "Low"],
  ["high", "High"],
];

const VIEWS: readonly (readonly [string, string])[] = [
  ["above", "From above"],
  ["behind", "From behind yourself"],
];
const SHOWN: readonly (readonly [string, string])[] = [
  ["calm", "Calm"],
  ["all", "Everything"],
];
const MOUSE: readonly (readonly [MouseMode, string])[] = [
  ["always", "Always looks around"],
  ["right", "Only while the right button is held"],
];

/** How much is on the screen, which way the town is seen, and what the mouse does in the view from behind. */
function HowYouPlay({ flat }: { flat: boolean }) {
  const behind = useHud((s) => s.followView);
  const { sensitivity, invertY } = useSyncExternalStore(fps.subscribe, () => fps.get().settings);
  const [mouse, setMouse] = useState(mouseMode.get);
  const isCalm = hudCalm.use();
  return (
    <fieldset className="graphics-adv">
      <legend>How you play</legend>
      <span>
        On the screen{" "}
        <Pills value={isCalm ? "calm" : "all"} options={SHOWN} onChange={(v) => hudCalm.set(v === "calm")} />
      </span>
      {flat ? (
        <p className="muted small">On Low the town is seen from above.</p>
      ) : (
        <>
          <span>
            View{" "}
            <Pills
              value={behind ? "behind" : "above"}
              options={VIEWS}
              onChange={(v) => townView.set(v === "behind")}
            />
          </span>
          {behind && (
            <>
              <span>
                Mouse{" "}
                <Pills
                  value={mouse}
                  options={MOUSE}
                  onChange={(v) => {
                    mouseMode.set(v);
                    setMouse(v);
                  }}
                />
              </span>
              <label>
                Mouse speed {sensitivity.toFixed(2)}
                <input
                  type="range"
                  min={0.1}
                  max={3}
                  step={0.05}
                  value={sensitivity}
                  onChange={(e) => fps.settings({ sensitivity: Number(e.target.value) })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={invertY}
                  onChange={(e) => fps.settings({ invertY: e.target.checked })}
                />{" "}
                Invert up and down
              </label>
              <p className="muted small">Speed and up and down are the shooter's too.</p>
            </>
          )}
        </>
      )}
    </fieldset>
  );
}

/** Esc menu, Graphics: the quality tier, the detected hardware, and the individual settings. */
export function GraphicsPanel() {
  const { choice, detected, meter, runtime } = useGraphics((s) => s);
  const { failed3d } = runtime;
  const effective = graphics.effective();
  // The renderer has no shadows or effects to set on this tier (`pipelineOptions` in render3d/perf/tiers.ts).
  const medium = effective.tier === "medium";
  const gpu = detected?.gpu ?? gpuName();
  const recommended = TIER_NAMES[detected?.tier ?? graphics.get().runtime.quick ?? "medium"];
  const set = graphics.override;
  return (
    <Modal title="🖼 Graphics">
      {failed3d && (
        <p className="muted small" role="status">
          3D stopped ({failed3d}), so the game is on Low. Pick a tier to try again.
        </p>
      )}
      <nav className="menu graphics-tiers" aria-label="Quality">
        {CHOICES.map((c) => (
          <button key={c} type="button" aria-pressed={c === choice} onClick={() => graphics.setChoice(c)}>
            {c === "auto" ? "Auto" : TIER_NAMES[c]}
            <span className="muted small"> {TIER_BLURBS[c]}</span>
          </button>
        ))}
      </nav>
      <label>
        <input type="checkbox" checked={meter} onChange={(e) => graphics.setMeter(e.target.checked)} /> Show
        FPS meter
      </label>
      <span>
        Labels <Pills value={effective.labels} options={LABELS} onChange={(v) => set("labels", v)} />
      </span>
      <HowYouPlay flat={effective.renderer === "2d"} />
      <details>
        <summary>Advanced</summary>
        <p className="muted small">
          Detected {gpu ?? "an unknown GPU"}. Auto recommends {recommended} for it.
        </p>
        {effective.renderer === "2d" && (
          <p className="muted small">These apply to the 3D tiers; Low only uses the pixel density cap.</p>
        )}
        {medium && (
          <p className="muted small">
            Medium draws without shadows, ambient occlusion and the haze, tilt-shift and colour effects, at a
            fixed pixel density. High and Ultra have settings for them.
          </p>
        )}
        <div className="graphics-adv">
          <label>
            {medium ? "Pixel detail" : "Resolution"} {Math.round(effective.renderScale * 100)}%
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={effective.renderScale}
              onChange={(e) => set("renderScale", Number(e.target.value))}
            />
          </label>
          <span>
            Frame rate{" "}
            <Pills
              value={String(effective.fpsCap)}
              options={FPS}
              onChange={(v) => set("fpsCap", Number(v) as FpsCap)}
            />
          </span>
          {!medium && (
            <>
              <span>
                Shadows{" "}
                <Pills value={effective.shadows} options={SHADOWS} onChange={(v) => set("shadows", v)} />
              </span>
              <label>
                <input type="checkbox" checked={effective.ao} onChange={(e) => set("ao", e.target.checked)} />{" "}
                Ambient occlusion
              </label>
              {(["haze", "tiltShift", "grade"] as const).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={effective.post[k]}
                    onChange={(e) => set("post", { ...graphics.get().overrides.post, [k]: e.target.checked })}
                  />{" "}
                  {{ haze: "Haze", tiltShift: "Tilt-shift", grade: "Colour grade" }[k]}
                </label>
              ))}
            </>
          )}
          <label>
            Weather particles {Math.round(effective.weather * 100)}%
            <input
              type="range"
              min={0}
              max={1}
              step={0.25}
              value={effective.weather}
              onChange={(e) => set("weather", Number(e.target.value))}
            />
          </label>
          {!medium && (
            <label>
              Pixel density cap {effective.dprCap}x
              <input
                type="range"
                min={1}
                max={3}
                step={0.5}
                value={Math.min(3, effective.dprCap)}
                onChange={(e) => set("dprCap", Number(e.target.value))}
              />
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={effective.reduceMotion}
              onChange={(e) => set("reduceMotion", e.target.checked)}
            />{" "}
            Reduce motion
          </label>
          <label>
            <input
              type="checkbox"
              checked={effective.seasonal}
              onChange={(e) => set("seasonal", e.target.checked)}
            />{" "}
            Seasonal effects (Halloween, Christmas)
          </label>
          <button type="button" onClick={() => graphics.setOverrides({})}>
            Reset to tier defaults
          </button>
        </div>
      </details>
    </Modal>
  );
}

/** A small FPS and frame-time readout, when the meter is on. */
export function FpsMeter() {
  const on = useGraphics((s) => s.meter);
  useTicker(500, on);
  if (!on) return null;
  return (
    <div className="panel fps-meter" aria-hidden="true">
      {perf.fps} fps · {perf.ms.toFixed(1)} ms · p95 {perf.p95.toFixed(1)} · {perf.renderer.toUpperCase()}{" "}
      {Math.round(perf.scale * 100)}%
    </div>
  );
}

const TOAST_MS = 10_000;

/** Why the graphics changed, with an Undo when the governor lowered them. */
export function GraphicsToast() {
  const toast = useGraphics((s) => s.runtime.toast);
  const fresh = useFresh(toast?.at, TOAST_MS);
  if (!fresh || !toast) return null;
  const dismiss = () => graphics.setRuntime({ toast: null });
  return (
    <div className="toast mention-toast" role="status">
      {toast.text}
      {toast.undo && (
        <>
          {" "}
          <button
            type="button"
            onClick={() => {
              dismiss();
              toast.undo?.();
            }}
          >
            Undo
          </button>
        </>
      )}
      <button type="button" className="icon" aria-label="Dismiss" onClick={dismiss}>
        ✕
      </button>
    </div>
  );
}
