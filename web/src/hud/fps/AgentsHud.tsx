/** Your agents, in the corner of your eye: how many are still at it, and a card when one is done and waits for you. */
import { DONE_MS } from "../../fps/agents.ts";
import { useFps } from "../../fps/store.ts";
import { useHud } from "../../store.ts";
import { sourceName } from "../heat.ts";
import { useTicker } from "../ui.tsx";

/** "40 s", "4 min", "1 h 20 min". */
export function spanOf(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (ms < 90_000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (min < 60) return `${min} min`;
  return min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export function AgentsHud() {
  const running = useHud((s) => s.agentsRunning);
  const done = useFps((s) => s.done);
  const loose = useFps((s) => s.mode === "play" && !s.paused);
  useTicker(500, done.length > 0);
  const now = Date.now();
  const up = done.filter((d) => now - d.up < DONE_MS);
  return (
    <div className="fps-agents">
      {running > 0 && (
        <p className="fps-agents-run">
          <i aria-hidden="true" />
          {running === 1 ? "1 agent working" : `${running} agents working`}
        </p>
      )}
      {up.map((d) => (
        <div
          key={d.key}
          className="fps-agents-done"
          role="status"
          style={{ animationDuration: `${DONE_MS}ms` }}
        >
          <span aria-hidden="true">✓</span>
          <strong>{sourceName(d.source)} is done</strong>
          <small>
            It took {spanOf(d.ranMs)}. {running === 0 ? "They are all waiting for you." : "Your turn."}
            {loose && (
              <>
                {" "}
                <kbd>Esc</kbd>
              </>
            )}
          </small>
        </div>
      ))}
    </div>
  );
}
