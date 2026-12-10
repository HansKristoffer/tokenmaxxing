import type { CapyStatus } from "@tokenmaxxing/core/protocol.ts";
import { useEffect, useRef, useState } from "react";
import { hud, useHud } from "../store.ts";
import { tauri } from "./AppUpdate.tsx";
import { useRun } from "./ui.tsx";

/**
 * On my own card, in the app: connects Capy, whose usage only its API has (core/src/sources/capy.ts). The
 * key goes to the app, which checks it with Capy and keeps it on this computer: the server never sees it.
 * A plain browser, or an app too old to know `capy`, shows nothing. `focus`: scrolled to, the field ready to paste in.
 */
export function CapyKey({ focus = false }: { focus?: boolean }) {
  const [status, setStatus] = useState<CapyStatus | null>(null);
  const [key, setKey] = useState("");
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);
  const { error, busy, run } = useRun();
  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void tauri?.core.invoke<CapyStatus>("capy", { key: null }).then(setStatus, () => {});
  }, []);
  const shown = status !== null;
  useEffect(() => {
    if (!focus || !shown) return;
    section.current?.scrollIntoView({ block: "center" });
    field.current?.focus();
  }, [focus, shown]);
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
    <section className="capy-key" ref={section}>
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
              ref={field}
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

/**
 * In the app: the menu's Connect Capy… opens my card at its Capy field. The app tells an open window with
 * `open-capy` and opens a new one at `?capy` (app/desktop/src-tauri/src/world.rs).
 */
export function CapyOpener() {
  const me = useHud((s) => s.me?.userId);
  useEffect(() => {
    if (!tauri || me === undefined) return;
    const open = () => hud.set({ panel: { kind: "card", userId: me, focus: "capy" } });
    if (new URLSearchParams(location.search).has("capy")) {
      history.replaceState(null, "", location.pathname);
      open();
    }
    const off = tauri.event.listen("open-capy", open);
    return () =>
      void off.then(
        (stop) => stop(),
        () => {},
      );
  }, [me]);
  return null;
}
