/** What the HUD says while the raid is loose in the town: that it is coming, how it is doing, and how it ended. */

import { compact } from "@tokenmaxxing/core/format.ts";
import { BREAKOUT_COINS, type Breakout, bossSays, damageTotal } from "@tokenmaxxing/core/fps/breakout.ts";
import { GUNS } from "@tokenmaxxing/core/fps/guns.ts";
import { BOSSES } from "@tokenmaxxing/core/raid.ts";
import type { CSSProperties } from "react";
import { live } from "../../fps/live.ts";
import { useFps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { useTicker } from "../ui.tsx";

const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const percent = (share: number): string => `${Math.round(share * 100)}%`;
/** One of its lines, another every so often: the same for everybody. */
const TAUNT_MS = 7000;
const LAST_HIT_MS = 2200;
const tauntOf = (boss: string, now: number): string => {
  const { taunts } = BOSSES.find((b) => b.id === boss) ?? BOSSES[0]!;
  return taunts[Math.floor(now / TAUNT_MS) % taunts.length]!;
};
/** The most who are named when it is over. */
const NAMED = 5;

/** The gate rattles. */
export function BreakoutSoon() {
  const breakout = useFps((s) => s.breakout);
  const skew = useFps((s) => s.skew);
  useTicker(250, breakout?.phase === "soon");
  if (breakout?.phase !== "soon") return null;
  const { emoji, name, startsAt, softened } = breakout;
  return (
    <div className="fps-soon fps-loose" role="status">
      <strong>
        {emoji} {name} comes out in {clock(startsAt - Date.now() - skew)}
      </strong>
      <span>
        {softened >= 0.01
          ? `The town's tokens have already taken ${percent(softened)} off it. Everybody on one side.`
          : "Nobody has scratched it in the raid yet. Everybody on one side."}
      </span>
    </div>
  );
}

/** In place of the two sides' scores: its health, what the raid had taken before, and the time left. */
export function BreakoutBar() {
  const breakout = useFps((s) => s.breakout);
  const playing = useFps((s) => s.mode === "play");
  const damage = useFps((s) => s.bossDamage);
  const hit = useFps((s) => s.bossHit);
  const skew = useFps((s) => s.skew);
  useTicker(100);
  if (breakout?.phase !== "on") return null;
  const now = Date.now() + skew;
  const boss = [...live.foes.values()].find((f) => f.kind === "boss");
  const { softened, name, emoji, endsAt } = breakout;
  const hp = boss?.hp ?? 1 - softened;
  const left = endsAt - now;
  const recent = playing && hit && performance.now() - hit.at < LAST_HIT_MS;
  return (
    <div className="fps-boss" style={{ "--hp": percent(hp), "--soft": percent(softened) } as CSSProperties}>
      <p>
        <strong>
          {emoji} {name}
        </strong>
        <time className={left < 45_000 ? "late" : ""}>{clock(left)}</time>
      </p>
      <div className="fps-boss-bar" role="img" aria-label={`${percent(hp)} of its health left`}>
        <s />
        <i />
        {softened >= 0.04 && <em title="What the town's tokens took off it before it came out">tokens</em>}
      </div>
      {playing && (
        <div className="fps-boss-damage">
          <span>
            Your damage <b>{bossSays(damageTotal(damage))}</b>
          </span>
          {recent && (
            <span>
              {GUNS[hit.gun].name} {hit.head && "· Headshot "}
              <b>+{bossSays(hit.damage)}</b>
            </span>
          )}
        </div>
      )}
      {!recent && <small>“{tauntOf(breakout.boss, now)}”</small>}
    </div>
  );
}

/** It is on its way home, beaten or bored: what that did to it, and whose doing it was. */
export function BreakoutOver() {
  const breakout = useFps((s) => s.breakout);
  if (breakout?.phase !== "over") return null;
  const { won, emoji, name, raid } = breakout;
  return (
    <div className={`fps-round fps-sent-off${won ? " fps-crowned" : ""}`}>
      <strong>
        {emoji} {won ? `${name} is driven back` : `${name} went home`}
      </strong>
      {raid && (
        <span>
          <b>{bossSays(raid.off)}</b> off its health in the raid
          {raid.left > 0 ? ` · ${compact(raid.left)} left` : ", and that was the last of it there!"}
        </span>
      )}
      <small>
        {won
          ? `🪙 ${BREAKOUT_COINS} for everyone who hurt it, once a day.`
          : "It got bored of you. The gate is shut again."}
      </small>
      <Tally breakout={breakout} />
    </div>
  );
}

function Tally({ breakout: { tally } }: { breakout: Breakout }) {
  const roster = useFps((s) => s.roster);
  const all = tally.reduce((sum, t) => sum + t.damage, 0);
  if (all === 0) return null;
  const mine = tally.findIndex((t) => t.id === world.selfId);
  const shown = tally.slice(0, NAMED);
  // Further down, you are named all the same.
  if (mine >= NAMED) shown.push(tally[mine]!);
  return (
    <ol className="fps-tally">
      {shown.map((t) => (
        <li
          key={t.id}
          className={t.id === world.selfId ? "me" : ""}
          style={{ "--share": percent(t.damage / tally[0]!.damage) } as CSSProperties}
        >
          <span>{roster.find((f) => f.id === t.id)?.name ?? "Somebody"}</span>
          <b>
            {bossSays(t.damage)} dmg · {percent(t.damage / all)}
          </b>
        </li>
      ))}
    </ol>
  );
}

/** What it says to whoever it got. */
export const lastWords = (boss: string): string => tauntOf(boss, Date.now());
