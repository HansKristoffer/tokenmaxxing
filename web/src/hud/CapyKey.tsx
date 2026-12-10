import type { CapyStatus } from "@tokenmaxxing/core/protocol.ts";
import { useEffect, useState } from "react";
import { tauri } from "./AppUpdate.tsx";
import { useRun } from "./ui.tsx";

/**
 * On my own card, in the app: connects Capy, whose usage only its API has (core/src/sources/capy.ts). The
 * key goes to the app, which checks it with Capy and keeps it on this computer: the server never sees it.
 * A plain browser, or an app too old to know `capy`, shows nothing.
 */
export function CapyKey() {
  const [status, setStatus] = useState<CapyStatus | null>(null);
  const [key, setKey] = useState("");
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);
  const { error, busy, run } = useRun();

  useEffect(() => {
    void tauri?.core.invoke<CapyStatus>("capy", { key: null }).then(setStatus, () => {});
  }, []);
  if (!tauri || !status) return null;

  const connect = run(async () => {
    setStatus({ ...status, problem: null });
    const next = await tauri!.core.invoke<CapyStatus>("capy", { key });
    setStatus(next);
    if (next.problem) return;
    setKey("");
    setAdding(false);
    setSaved(true);
  });

  return (
    <section className="capy-key">
      <h3>Capy</h3>
      {status.connected && !adding ? (
        <>
          <p className="muted small">
            {saved
              ? "Connected. Your Capy usage shows up within a few minutes."
              : "Connected: your Capy usage counts for you."}
          </p>
          <button type="button" className="link" onClick={() => setAdding(true)}>
            Add another key
          </button>
        </>
      ) : (
        <form onSubmit={connect}>
          <p className="muted small">
            Capy runs its agents in its own cloud, so its usage comes from Capy's API. Make a key in Capy
            (Settings → API) and paste it here. It stays on this computer.
          </p>
          <div className="command">
            <input
              type="password"
              aria-label="Capy API key"
              placeholder="capy_…"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <button type="submit" className="primary" disabled={busy || !key.trim()}>
              {busy ? "Checking…" : "Connect"}
            </button>
          </div>
          {status.problem && <p className="error">Not saved: {status.problem}.</p>}
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
