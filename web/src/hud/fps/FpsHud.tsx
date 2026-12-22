/** Everything on the screen while you play the shooter, or look over somebody's shoulder. The town's own HUD is away. */
import { FULL_HP, ROUND_KILLS } from "@tokenmaxxing/core/fps/arena.ts";
import { GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { TEAM_NAMES, TEAMS } from "@tokenmaxxing/core/fps/wire.ts";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { enter, FEED_MS, leave } from "../../fps/session.ts";
import { type FeedLine, useFps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { conn } from "../../net.ts";
import { useHud } from "../../store.ts";
import { FpsMeter } from "../Graphics.tsx";
import { useTicker } from "../ui.tsx";
import { FpsBoard } from "./FpsBoard.tsx";
import { FpsMenu } from "./FpsMenu.tsx";
import { useGunPictures } from "./pictures.ts";
import { Radar } from "./Radar.tsx";
import { Reticle } from "./Reticle.tsx";
import { RoyaleBar, RoyaleOut, RoyaleOver, RoyaleSoon } from "./RoyaleHud.tsx";
import { nameOf, TEAM_COLOR } from "./teams.ts";

export function FpsHud() {
  const mode = useFps((s) => s.mode);
  const entering = useFps((s) => s.entering);
  const paused = useFps((s) => s.paused);
  const board = useFps((s) => s.board);
  const isOver = useFps((s) => s.score?.phase === "over");
  const scoped = useFps((s) => s.scoped);
  const crosshair = useFps((s) => s.settings.crosshair);
  const isRoyale = useFps((s) => s.royale !== null && s.royale.phase !== "soon");
  return (
    <div className="fps-hud" style={{ "--crosshair": crosshair } as CSSProperties}>
      {scoped && <Scope />}
      <Edges />
      <Reticle />
      <Radar />
      {isRoyale ? <RoyaleBar /> : <Scores />}
      <RoyaleSoon />
      <Feed />
      <Say />
      {mode === "play" ? <Mine /> : <Watching />}
      <Down />
      <Hatch />
      {isRoyale ? <RoyaleOver /> : <Round />}
      {mode === "play" && <RoyaleOut />}
      <FpsMeter />
      {(board || (isOver && !isRoyale)) && !paused && <FpsBoard />}
      {paused && mode === "play" && <FpsMenu />}
      {entering && <div className="fps-entering">Lacing up your boots…</div>}
    </div>
  );
}

/** Through a telescope: black, but for what it shows. */
function Scope() {
  return (
    <div className="fps-scope" aria-hidden="true">
      <i />
      <i />
    </div>
  );
}

/** The rim of the picture reddens as your health goes. */
function Edges() {
  const hp = useFps((s) => s.hp);
  const alive = useFps((s) => s.alive && s.mode === "play");
  const last = useRef(hp);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Hit: a flash of it, on top of what is there to stay.
    if (hp < last.current && alive)
      ref.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: "ease-out" });
    last.current = hp;
  }, [hp, alive]);
  const low = alive ? Math.max(0, 1 - hp / 45) : 0;
  return (
    <>
      <div className="fps-edges" style={{ opacity: low * 0.8 }} aria-hidden="true" />
      <div className="fps-edges" ref={ref} style={{ opacity: 0 }} aria-hidden="true" />
    </>
  );
}

const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Both sides' kills and what is left of the round, top and centre. */
function Scores() {
  const score = useFps((s) => s.score);
  const skew = useFps((s) => s.skew);
  const mine = useFps((s) => s.roster.find((f) => f.id === world.selfId)?.team ?? null);
  useTicker(500, score !== null);
  if (!score) return null;
  const left = score.endsAt - (Date.now() + skew);
  return (
    <div className="fps-scores">
      {TEAMS.map((team, i) => (
        <div
          key={team}
          className={`fps-side${i ? " right" : ""}`}
          style={
            {
              "--team": TEAM_COLOR[team],
              "--share": `${(score[team] / ROUND_KILLS) * 100}%`,
            } as CSSProperties
          }
        >
          <span>
            {TEAM_NAMES[team]}
            {mine === team && <small>you</small>}
          </span>
          <strong>{score[team]}</strong>
        </div>
      ))}
      <time className={left < 30_000 && score.phase === "play" ? "late" : ""}>{clock(left)}</time>
      <small className="fps-first">first to {ROUND_KILLS}</small>
    </div>
  );
}

function Name({ id }: { id: number | null }) {
  const who = useFps((s) => s.roster.find((f) => f.id === id));
  return (
    <b
      className={id === world.selfId ? "me" : ""}
      style={{ "--team": who ? TEAM_COLOR[who.team] : "#a7adbb" } as CSSProperties}
    >
      {who ? nameOf(who) : "Somebody"}
    </b>
  );
}

function GunShape({ id, className = "" }: { id: GunId; className?: string }) {
  const pictures = useGunPictures();
  return pictures ? (
    <img className={`gun-shape ${className}`} src={pictures[id].shape} alt={GUNS[id].name} />
  ) : (
    <span>{GUNS[id].name}</span>
  );
}

/** Who got whom, and with what. */
function Feed() {
  const feed = useFps((s) => s.feed);
  useTicker(1000, feed.length > 0);
  const now = Date.now();
  return (
    <ul className="fps-feed" aria-label="Kills">
      {feed
        .filter((f) => now - f.at < FEED_MS)
        .map((f) => (
          <FeedRow key={f.key} line={f} />
        ))}
    </ul>
  );
}
function FeedRow({ line: f }: { line: FeedLine }) {
  const isMine = f.killer === world.selfId || f.victim === world.selfId;
  return (
    <li className={isMine ? "mine" : ""}>
      {f.killer !== null && <Name id={f.killer} />}
      {f.gun === "circle" ? <span title="The circle">🌀</span> : <GunShape id={f.gun} />}
      {f.head && (
        <span className="head" title="Headshot">
          ⌖
        </span>
      )}
      <Name id={f.victim} />
    </li>
  );
}

/** Your health, your gun and what is in it. */
function Mine() {
  const hp = useFps((s) => s.hp);
  const gun = useFps((s) => s.gun);
  const rounds = useFps((s) => s.rounds);
  const slots = useFps((s) => s.slots);
  const reloading = useFps((s) => s.reloading);
  const alive = useFps((s) => s.alive);
  if (!alive) return null;
  const { mag, name, nick } = GUNS[gun];
  return (
    <>
      <div className={`fps-health${hp <= 30 ? " low" : ""}`} role="status" aria-label={`Health ${hp}`}>
        <span aria-hidden="true">✚</span>
        <strong>{hp}</strong>
        <div className="bar-line">
          <i style={{ width: `${(hp / FULL_HP) * 100}%` }} />
        </div>
      </div>
      <div className="fps-gun">
        <ol>
          {slots.map((id, i) =>
            id ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place
              <li key={i} className={id === gun ? "on" : ""}>
                <kbd>{i + 1}</kbd>
                <GunShape id={id} />
              </li>
            ) : null,
          )}
        </ol>
        <p>
          {name} <small>{nick}</small>
        </p>
        {mag > 0 ? (
          <div className={`fps-ammo${rounds <= mag * 0.2 ? " low" : ""}`}>
            <strong>{rounds}</strong>
            <span>/ ∞</span>
            {reloading && <em>reloading</em>}
          </div>
        ) : (
          <div className="fps-ammo">
            <span>no reload needed</span>
          </div>
        )}
      </div>
    </>
  );
}

/** Down: who did it, with what, and how long until you are back. */
function Down() {
  const alive = useFps((s) => s.alive);
  const mode = useFps((s) => s.mode);
  const by = useFps((s) => s.killedBy);
  const backAt = useFps((s) => s.backAt);
  const isOver = useFps((s) => s.score?.phase === "over");
  const royale = useFps((s) => s.royale?.phase ?? "soon");
  useTicker(100, !alive && mode === "play");
  if (alive || mode !== "play" || !by || (isOver && royale === "soon")) return null;
  // In a Battle Royale the picture goes on to somebody else, and so does this.
  if (royale !== "soon" && performance.now() - backAt > 0) return null;
  const left = Math.max(0, backAt - performance.now());
  return (
    <div className="fps-down">
      <p>
        {by.gun === "circle" ? "The circle" : <Name id={by.id} />} got you
        {by.head ? ", right in the head" : ""}
      </p>
      {by.gun !== "circle" && (
        <p className="muted">
          <GunShape id={by.gun} /> {GUNS[by.gun].name} · {GUNS[by.gun].nick}
        </p>
      )}
      {royale === "soon" && (
        <p className="small">{left > 0 ? `Back in ${(left / 1000).toFixed(1)}` : "Getting up…"}</p>
      )}
    </div>
  );
}

/** At the gun shop's hatch; and before you own anything longer than a pistol, where that is. */
function Hatch() {
  const isAt = useFps((s) => s.atHatch && s.alive && !s.paused);
  // (Not in the middle of a Battle Royale: there is no time for shopping.)
  const isPoor = useFps((s) => s.mode === "play" && s.alive && s.slots[0] === null && !s.royale);
  if (isAt)
    return (
      <p className="fps-hint">
        <kbd>E</kbd> Arsenalet: guns and camouflage
      </p>
    );
  return isPoor ? (
    <p className="fps-hint quiet">Bigger guns at Arsenalet: the yellow square on the radar</p>
  ) : null;
}

/** Between two rounds: who took it. */
function Round() {
  const score = useFps((s) => s.score);
  const skew = useFps((s) => s.skew);
  useTicker(250, score?.phase === "over");
  if (score?.phase !== "over") return null;
  const left = Math.max(0, Math.ceil((score.endsAt - (Date.now() + skew)) / 1000));
  const { winner } = score;
  return (
    <div
      className="fps-round"
      style={{ "--team": winner && winner !== "draw" ? TEAM_COLOR[winner] : "#f4f1ea" } as CSSProperties}
    >
      <strong>{winner && winner !== "draw" ? `${TEAM_NAMES[winner]} win` : "A draw"}</strong>
      <span>
        {winner === "tabs"
          ? "As it should be. "
          : winner === "spaces"
            ? "Two or four, who cares. "
            : "Mixed indentation. "}
        Next round in {left}
      </span>
    </div>
  );
}

/** Looking on: whose eyes these are, and the way in. */
function Watching() {
  const id = useFps((s) => s.watching);
  const alive = useFps((s) => s.alive);
  const roster = useFps((s) => s.roster);
  const gun = useFps((s) => s.gun);
  return (
    <div className="fps-watching">
      {roster.length === 0 ? (
        <p>Nobody is playing right now.</p>
      ) : (
        <p>
          Watching <Name id={id} />{" "}
          {alive ? <GunShape id={gun} /> : <small className="muted">down, back in a moment</small>}
        </p>
      )}
      <p className="small muted">Click or → for the next one</p>
      <div>
        <button type="button" className="primary" onClick={() => void enter()}>
          ▶ Join in
        </button>
        <button type="button" onClick={leave}>
          Back to town
        </button>
      </div>
    </div>
  );
}

const SAID_MS = 9000;
/** The room's chat, out of the way: the last few lines for a while, and a place to type while you do. */
function Say() {
  const chat = useHud((s) => s.chat);
  const focus = useHud((s) => s.chatFocus);
  const [isOpen, setOpen] = useState(false);
  const [text, setText] = useState("");
  const seen = useRef({ focus, last: chat.at(-1)?.id });
  const heard = useRef(new Map<number | string, number>());
  const input = useRef<HTMLInputElement>(null);
  useTicker(1000);
  useEffect(() => {
    if (focus !== seen.current.focus) setOpen(true);
    seen.current.focus = focus;
  }, [focus]);
  useEffect(() => {
    if (isOpen) input.current?.focus();
  }, [isOpen]);
  const now = Date.now();
  // Only what is said from now on: what was said before you came in is old news.
  for (const l of chat.slice(-5))
    if (!heard.current.has(l.id)) heard.current.set(l.id, l.id === seen.current.last ? 0 : now);
  const lines = chat.slice(-5).filter((l) => isOpen || now - (heard.current.get(l.id) ?? 0) < SAID_MS);
  const shut = () => {
    setOpen(false);
    setText("");
  };
  return (
    <div className="fps-say">
      <ol>
        {lines.map((l) => (
          <li key={l.id}>
            <b>{l.name}</b> {l.text}
          </li>
        ))}
      </ol>
      {isOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (t) void conn.say(t).catch(() => {});
            shut();
          }}
        >
          <input
            ref={input}
            aria-label="Chat"
            value={text}
            maxLength={200}
            placeholder="Say something nice"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") shut();
            }}
            onBlur={shut}
          />
        </form>
      )}
    </div>
  );
}
