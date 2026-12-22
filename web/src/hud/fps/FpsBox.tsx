/** At the side, over the games: how many are at it in the town right now, and the way in. */
import { useSyncExternalStore } from "react";
import { enter, watch } from "../../fps/session.ts";
import { useFps } from "../../fps/store.ts";
import { hasWebGL2 } from "../../settings/detect.ts";
import { graphics } from "../../settings/graphics.ts";
import { hud, useHud } from "../../store.ts";

export function FpsBox() {
  const n = useHud((s) => s.fps);
  const entering = useFps((s) => s.entering);
  const no3d = useSyncExternalStore(graphics.subscribe, () => graphics.get().runtime.failed3d !== null);
  const can = !no3d && hasWebGL2();
  // A finger is no way to aim: a phone looks on, for now.
  const canPlay = can && !matchMedia("(hover: none)").matches;
  return (
    <section className="panel games-box fps-box" aria-label="Shooter">
      <button
        type="button"
        className="plaque"
        title="The scoreboard"
        onClick={() => hud.set({ panel: { kind: "fpsBoard" } })}
      >
        🎯 FPS mode ›<small>{n === 0 ? "nobody yet" : `${n} playing`}</small>
      </button>
      <p className="muted small">Tabs against Spaces, all over town.</p>
      <div className="fps-box-buttons">
        {canPlay && (
          <button type="button" className="primary" disabled={entering} onClick={() => void enter()}>
            {entering ? "Going in…" : "Play"}
          </button>
        )}
        {can && n > 0 && (
          <button type="button" onClick={() => void watch()}>
            👁 Watch
          </button>
        )}
      </div>
      {!can && <p className="muted small">It needs 3D graphics, and this browser has none to give.</p>}
      {can && !canPlay && n === 0 && (
        <p className="muted small">Play it on a computer. Here you can watch.</p>
      )}
    </section>
  );
}
