/**
 * The middle of the picture and what springs up round it: the crosshair, the mark of a hit, the damage it did, and
 * which way the last one that hit you came from. Moved by hand once a frame, not by React: a gun fires ten times a second.
 */
import { bossSays } from "@tokenmaxxing/core/fps/breakout.ts";
import { useEffect, useRef } from "react";
import { live } from "../../fps/live.ts";
import { fps } from "../../fps/store.ts";

const HIT_MS = 190;
const KILL_MS = 420;
const NUMBER_MS = 750;
const HURT_MS = 1100;
/** Hits on one body this close together are one number, counting up. */
const TOGETHER_MS = 380;

interface Floater {
  el: HTMLElement;
  victim: number;
  at: number;
  born: number;
  damage: number;
  x: number;
  y: number;
  z: number;
  lean: number;
}
interface Arc {
  el: HTMLElement;
  at: number;
  /** Which way it came from, as the town lies. */
  yaw: number;
}

export function Reticle() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const cross = host.querySelector<HTMLElement>(".reticle-cross")!;
    const mark = host.querySelector<HTMLElement>(".reticle-hit")!;
    const floaters: Floater[] = [];
    const arcs: Arc[] = [];
    let hitAt = Number.NEGATIVE_INFINITY;
    let hitFor = HIT_MS;
    let gap = 0;
    let raf = 0;

    const make = (cls: string): HTMLElement => {
      const el = document.createElement("div");
      el.className = cls;
      host.append(el);
      return el;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = fps.get();
      // As wide as the cone is on this picture.
      const half = Math.tan((live.fov * Math.PI) / 360);
      const want = (Math.tan((s.spread * Math.PI) / 180) / half) * (window.innerHeight / 2);
      gap += (want - gap) * 0.35;
      const isShown = s.alive && !s.scoped && !(s.aiming && s.gun !== "knife" && s.gun !== "shotgun");
      cross.style.opacity = isShown ? "1" : "0";
      cross.style.setProperty("--gap", `${(3 + Math.min(120, gap)).toFixed(1)}px`);

      for (const h of live.hits) {
        hitAt = now;
        hitFor = h.killed ? KILL_MS : HIT_MS;
        mark.className = `reticle-hit${h.killed ? " kill" : h.head ? " head" : ""}`;
        const old = floaters.find((f) => f.victim === h.victim && now - f.at < TOGETHER_MS);
        const f: Floater = old ?? {
          el: make("reticle-number"),
          victim: h.victim,
          at: now,
          born: now,
          damage: 0,
          x: 0,
          y: 0,
          z: 0,
          lean: Math.random() * 26 - 13,
        };
        if (!old) floaters.push(f);
        f.at = now;
        f.damage += h.damage;
        Object.assign(f, { x: h.x, y: h.y, z: h.z });
        f.el.textContent = h.foe === "boss" ? bossSays(f.damage) : String(f.damage);
        f.el.className = `reticle-number${h.killed ? " kill" : h.head ? " head" : ""}`;
      }
      live.hits.length = 0;
      for (const h of live.hurts) arcs.push({ el: make("reticle-hurt"), at: now, yaw: h.angle + live.yaw });
      live.hurts.length = 0;

      const t = (now - hitAt) / hitFor;
      mark.style.opacity = t < 1 ? String(1 - t * t) : "0";
      mark.style.scale = String(1 + 0.5 * Math.max(0, 1 - t * 3));

      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i]!;
        const k = (now - f.at) / NUMBER_MS;
        const at = k < 1 ? live.toScreen?.(f.x, f.y, f.z) : null;
        if (!at) {
          f.el.remove();
          floaters.splice(i, 1);
          continue;
        }
        const pop = 1 + 0.45 * Math.max(0, 1 - (now - f.at) / 110);
        const up = 26 + 34 * (1 - (1 - k) ** 2);
        f.el.style.opacity = String(Math.min(1, (1 - k) * 2.2));
        f.el.style.transform = `translate(${at[0] + 20 + f.lean}px, ${at[1] - up}px) translate(-50%, -50%) scale(${pop})`;
      }
      for (let i = arcs.length - 1; i >= 0; i--) {
        const a = arcs[i]!;
        const k = (now - a.at) / HURT_MS;
        if (k >= 1) {
          a.el.remove();
          arcs.splice(i, 1);
          continue;
        }
        a.el.style.opacity = String(1 - k);
        // It stays where it came from as you turn to look.
        a.el.style.transform = `rotate(${live.yaw - a.yaw}rad)`;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      for (const f of floaters) f.el.remove();
      for (const a of arcs) a.el.remove();
    };
  }, []);

  return (
    <div className="reticle" ref={root} aria-hidden="true">
      <div className="reticle-cross">
        <i />
        <i />
        <i />
        <i />
        <b />
      </div>
      <div className="reticle-hit">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
