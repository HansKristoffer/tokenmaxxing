/** At the side, over the games: how many are at it in the town right now, and the way in. */
import { useSyncExternalStore } from "react";
import { callBreakout, callRoyale, enter, watch } from "../../fps/session.ts";
import { useFps } from "../../fps/store.ts";
import { hasWebGL2 } from "../../settings/detect.ts";
import { graphics } from "../../settings/graphics.ts";
import { hud, useHud } from "../../store.ts";
import { useTicker } from "../ui.tsx";

export function FpsBox() {
  const n = useHud((s) => s.fps);
  const entering = useFps((s) => s.entering);
  const no3d = useSyncExternalStore(graphics.subscribe, () => graphics.get().runtime.failed3d !== null);
  const can = !no3d && hasWebGL2();
  // A finger is no way to aim: a phone looks on, for now.
  const canPlay = can && !matchMedia("(hover: none)").matches;
  const royale = useHud((s) => s.royale);
  const breakout = useHud((s) => s.breakout);
  const isCalling = royale?.phase === "soon" || breakout?.phase === "soon";
  useTicker(500, isCalling);
  return (
    <section
      className={`panel games-box fps-box${isCalling ? " calling" : ""}${breakout?.phase === "on" ? " loose" : ""}`}
      aria-label="Shooter"
    >
      <button
        type="button"
        className="plaque"
        title="The scoreboard"
        onClick={() => hud.set({ panel: { kind: "fpsBoard" } })}
      >
        🎯 FPS mode ›<small>{n === 0 ? "nobody yet" : `${n} playing`}</small>
      </button>
      <p className="muted small">Tabs against Spaces. Too few of you? Bots fill in.</p>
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
      {/* One at a time: while either is coming or on, there is nothing to say of the other. */}
      {can && !royale && <BreakoutRow canPlay={canPlay} />}
      {can && !breakout && <RoyaleRow canPlay={canPlay} />}
      {!can && <p className="muted small">It needs 3D graphics, and this browser has none to give.</p>}
      {can && !canPlay && n === 0 && (
        <p className="muted small">Play it on a computer. Here you can watch.</p>
      )}
    </section>
  );
}

/** The Battle Royale: call one, join the one that is coming, or hear how the one that is on is going. */
function RoyaleRow({ canPlay }: { canPlay: boolean }) {
  const royale = useHud((s) => s.royale);
  const skew = useHud((s) => s.clockSkew);
  const entering = useFps((s) => s.entering);
  if (!royale)
    return canPlay ? (
      <button type="button" className="row" disabled={entering} onClick={() => void callRoyale()}>
        👑 Start a Battle Royale
      </button>
    ) : null;
  if (royale.phase === "over") return <p className="small">👑 {royale.by} won the Battle Royale</p>;
  if (royale.phase === "on")
    return <p className="small">👑 Battle Royale: {royale.alive} left. In from the next round.</p>;
  const s = Math.max(0, Math.ceil((royale.startsAt - (Date.now() - skew)) / 1000));
  return (
    <>
      <p className="small">
        👑 {royale.by} calls a Battle Royale: <strong>{s} s</strong>
      </p>
      {canPlay && (
        <button type="button" className="primary wide" disabled={entering} onClick={() => void enter()}>
          Join it
        </button>
      )}
    </>
  );
}

/** The raid's boss: let it out, join in while it is loose, or hear how that went. */
function BreakoutRow({ canPlay }: { canPlay: boolean }) {
  const breakout = useHud((s) => s.breakout);
  const boss = useHud((s) => s.raid?.boss);
  const skew = useHud((s) => s.clockSkew);
  const entering = useFps((s) => s.entering);
  if (!breakout)
    return canPlay && boss ? (
      <button
        type="button"
        className="row"
        disabled={entering}
        title="Everyone in FPS mode against this week's raid boss, out in the town. What the town's tokens have done to it, it comes out without."
        onClick={() => void callBreakout()}
      >
        {boss.emoji} Let {boss.name} out
      </button>
    ) : null;
  const { phase, emoji, name, by, startsAt, won } = breakout;
  if (phase === "over")
    return (
      <p className="small">
        {emoji} {won ? `The town brought down ${name}` : `${name} went back down`}
      </p>
    );
  const s = Math.max(0, Math.ceil((startsAt - (Date.now() - skew)) / 1000));
  return (
    <>
      <p className="small">
        {emoji}{" "}
        {phase === "soon" ? (
          <>
            {by} opened the gate. {name} is out in <strong>{s} s</strong>
          </>
        ) : (
          <strong>{name} is loose in the town!</strong>
        )}
      </p>
      {canPlay && (
        <button type="button" className="primary wide" disabled={entering} onClick={() => void enter()}>
          Help out
        </button>
      )}
    </>
  );
}
