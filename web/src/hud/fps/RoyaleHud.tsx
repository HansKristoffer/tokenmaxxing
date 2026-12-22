/** What the HUD says in a Battle Royale: that one is coming, how many are left, what the circle is up to, who won. */
import { circleAt, isOutside } from "@tokenmaxxing/core/fps/royale.ts";
import { live } from "../../fps/live.ts";
import { useFps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { useTicker } from "../ui.tsx";
import { nameOf } from "./teams.ts";

const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const ordinal = (n: number): string => {
  const tail = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10;
  return `${n}${["th", "st", "nd", "rd"][tail] ?? "th"}`;
};

/** Called, and not begun: over the usual scores. */
export function RoyaleSoon() {
  const royale = useFps((s) => s.royale);
  const skew = useFps((s) => s.skew);
  const n = useFps((s) => s.roster.length);
  useTicker(250, royale?.phase === "soon");
  if (royale?.phase !== "soon") return null;
  return (
    <div className="fps-soon" role="status">
      <strong>👑 Battle Royale in {clock(royale.startsAt - Date.now() - skew)}</strong>
      <span>
        {n < 2 ? "It takes two. Get somebody in here." : `${n} in so far. No teams, one life, your own guns.`}
      </span>
    </div>
  );
}

/** In place of the two sides' scores, while it is on. */
export function RoyaleBar() {
  const royale = useFps((s) => s.royale);
  const skew = useFps((s) => s.skew);
  const alive = useFps((s) => s.alive);
  useTicker(250);
  if (!royale?.ring) return null;
  const now = Date.now() + skew;
  const { ring } = royale;
  const isClosing = now >= ring.closesAt;
  const isOut = alive && royale.phase === "on" && isOutside(live.eye, circleAt(ring, now));
  const left = isClosing ? ring.closedAt - now : ring.closesAt - now;
  return (
    <>
      <div className={isClosing ? "fps-royale closing" : "fps-royale"}>
        <strong>👑 {royale.alive} left</strong>
        <span>
          {ring.to.r === 0 && isClosing && left <= 0
            ? "Nowhere left to go"
            : isClosing
              ? `The circle is closing: ${clock(left)}`
              : `The circle closes in ${clock(left)}`}
        </span>
      </div>
      {isOut && (
        <p className="fps-outside" role="alert">
          You are outside the circle. It takes {ring.bite} a second.
        </p>
      )}
    </>
  );
}

/** Out of it: how far one got, and whose eyes these are now. */
export function RoyaleOut() {
  const royale = useFps((s) => s.royale);
  const roster = useFps((s) => s.roster);
  const alive = useFps((s) => s.alive);
  const watching = useFps((s) => s.watching);
  const place = useFps((s) => s.place);
  if (royale?.phase !== "on" || alive) return null;
  const who = roster.find((f) => f.id === watching);
  return (
    <div className="fps-watching">
      <p>
        {place ? (
          <>
            <b>{ordinal(place)}</b> of {royale.total}
          </>
        ) : (
          "Too late for this one. You are in from the next round."
        )}
      </p>
      {who && <p className="small muted">Looking over {nameOf(who)}'s shoulder. Click for the next one.</p>}
    </div>
  );
}

/** Somebody has won it. */
export function RoyaleOver() {
  const royale = useFps((s) => s.royale);
  const roster = useFps((s) => s.roster);
  if (royale?.phase !== "over") return null;
  const isMe = royale.winner === world.selfId;
  const winner = roster.find((f) => f.id === royale.winner);
  const name = winner ? nameOf(winner) : "Somebody";
  return (
    <div className="fps-round fps-crowned">
      <strong>👑 {isMe ? "You are the last one standing" : `${name} is the last one standing`}</strong>
      <span>
        {isMe ? `Out of ${royale.total}. Put it on your CV.` : "Tabs and Spaces are back in a moment."}
      </span>
    </div>
  );
}
