/**
 * What is on the screen in a car, or on a bycykel: where you are on the left, the car and who is in it on the right,
 * the keys for a while, and no more; the road has the rest. On a screen one touches, two thumbs' worth of controls
 * instead (`TouchDrive.tsx`).
 */
import { type CarBuild, type CarKind, onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hintsOf } from "../../drive/keys.ts";
import { myCar, type ShownCar } from "../../drive/live.ts";
import { shortName } from "../../drive/prompts.ts";
import { useDrive } from "../../drive/store.ts";
import { world } from "../../game/world.ts";
import { conn } from "../../net.ts";
import { useHud } from "../../store.ts";
import { useJustSaid } from "../said.ts";
import { useTicker } from "../ui.tsx";
import { DriveMap } from "./DriveMap.tsx";
import { Face } from "./Face.tsx";
import { standsAt } from "./places.ts";
import { RaceHud, RacePlace } from "./RaceHud.tsx";
import { keysAlways } from "./settings.ts";
import { TouchDrive } from "./TouchDrive.tsx";
import { clearWay } from "./way.ts";

const COARSE = "(pointer: coarse)";
const isCoarse = () => typeof matchMedia === "function" && matchMedia(COARSE).matches;
const onCoarse = (l: () => void) => {
  if (typeof matchMedia !== "function") return () => {};
  const q = matchMedia(COARSE);
  q.addEventListener("change", l);
  return () => q.removeEventListener("change", l);
};

export function DriveHud() {
  const mode = useDrive((s) => s.mode);
  const isTouched = useSyncExternalStore(onCoarse, isCoarse);
  const isPaused = useHud((s) => s.panel !== null);
  if (mode === "none") return <Parked />;
  if (mode === "driver") drove = endOf(myCar()) ?? drove;
  return (
    <div className={isTouched ? "drive-hud touch" : "drive-hud"}>
      {isTouched ? <DriveMap size={98} reach={17} /> : <DriveMap size={196} reach={21} />}
      {isTouched ? (
        <TouchDrive isDriver={mode === "driver"} />
      ) : (
        <div className="drive-car">
          <RacePlace />
          <Riders />
          <Speed />
        </div>
      )}
      <RaceHud />
      <GotIn />
      <Say />
      <WheelFree />
      {!isTouched && !isPaused && <Keys />}
    </div>
  );
}

export function Speed() {
  const kmh = useDrive((s) => s.kmh);
  const isBack = useDrive((s) => s.gear === "R");
  return (
    <div
      className="drive-speed"
      role="img"
      aria-label={`${kmh} kilometres an hour${isBack ? ", backwards" : ""}`}
    >
      {isBack && <em>R</em>}
      <strong>{kmh}</strong>
      <span>km/h</span>
    </div>
  );
}

/** Whoever else is in the car, by their seat: ids, told anew whenever the seats change. */
function useOthers(): { id: number; seat: number }[] {
  useDrive((s) => s.seats);
  return (myCar()?.car.seats ?? []).flatMap((id, seat) =>
    id === null || id === world.selfId ? [] : [{ id, seat }],
  );
}
const nameOf = (id: number): string => world.avatars.get(id)?.info.name ?? "Somebody";

const Wheel = () => (
  <svg viewBox="0 0 16 16" className="wheel-icon" role="img" aria-label="driving">
    <circle cx="8" cy="8" r="6" />
    <path d="M2.5 7.4h11M8 9v5" />
    <circle cx="8" cy="8" r="1.6" className="hub" />
  </svg>
);
const Handlebars = () => (
  <svg viewBox="0 0 16 16" className="wheel-icon" role="img" aria-label="riding">
    <path d="M2 9.4h1.8L6 6.2h4l2.2 3.2H14M8 6.2v7" />
  </svg>
);

const useBike = (): boolean => onTwoWheels({ build: useDrive((s) => s.build) });

/** `faces`: no names, where there is no room for them. */
export function Riders({ faces }: { faces?: boolean }) {
  const others = useOthers();
  const isBike = useBike();
  if (others.length === 0) return null;
  return (
    <ul
      className={faces ? "drive-riders faces" : "drive-riders"}
      aria-label={isBike ? "Riding with you" : "In the car with you"}
    >
      {others.map(({ id, seat }) => (
        <li key={id} title={nameOf(id)}>
          {!faces && <span>{nameOf(id)}</span>}
          <span className="seat">
            <Face userId={id} size={faces ? 26 : 28} />
            {seat === 0 && (isBike ? <Handlebars /> : <Wheel />)}
          </span>
        </li>
      ))}
    </ul>
  );
}

const LINE_MS = 5000;
/** What is said of somebody getting in; whose turn it is goes by who they are, so it doesn't change as it is read. */
const LINES = [
  'gets in. "Just round the corner."',
  "gets in and has a view on the route.",
  "gets in. The radio changes hands.",
  "gets in and moves the seat all the way back.",
];
/** On a motorcycle, and on a bycykel's luggage rack. */
const PILLION_LINES = [
  "gets on behind. Your jacket is the handrail now.",
  "gets on behind and leans the other way, to be safe.",
  'gets on behind. "Not too fast." They all say that.',
];
const RACK_LINES = [
  "gets on the luggage rack. It was made for groceries.",
  'gets on behind. "Is it far?"',
  "gets on behind, and the back tyre lets you know.",
  "gets on the luggage rack and calls it first class.",
];

function gotIn(build: CarBuild, isFull: boolean, { id, seat }: { id: number; seat: number }): string {
  if (!onTwoWheels({ build }))
    return isFull ? "gets in. That is everybody the seats allow." : LINES[id % LINES.length]!;
  if (seat === 0) return "takes the handlebars. Hold on.";
  const lines = build === "bicycle" ? RACK_LINES : PILLION_LINES;
  return lines[id % lines.length]!;
}

/** One line when somebody gets in with you, or out. */
function GotIn() {
  const others = useOthers();
  const build = useDrive((s) => s.build);
  const before = useRef<Set<number> | null>(null);
  const [line, setLine] = useState<{ id: number; text: string; at: number } | null>(null);
  const key = others.map((o) => o.id).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is who is in it
  useEffect(() => {
    const now = new Set(others.map((o) => o.id));
    const was = before.current;
    before.current = now;
    if (!was) return;
    const at = myCar();
    const isFull = !at?.car.seats.includes(null);
    const came = others.find((o) => !was.has(o.id));
    const went = [...was].find((id) => !now.has(id));
    const getsOut = onTwoWheels({ build }) ? "gets off" : "gets out";
    if (came) setLine({ id: came.id, text: gotIn(build, isFull, came), at: Date.now() });
    else if (went !== undefined)
      setLine({ id: went, text: at ? `${getsOut} ${standsAt(at.x, at.y)}.` : `${getsOut}.`, at: Date.now() });
  }, [key]);
  useTicker(500, line !== null);
  if (!line || Date.now() - line.at > LINE_MS) return null;
  return (
    <p key={line.at} className="drive-line" role="status">
      <b>{nameOf(line.id)}</b> {line.text}
    </p>
  );
}

/** Riding, and nobody at the wheel: whose it may be now. */
function WheelFree() {
  const isLeft = useDrive((s) => s.driverLeft);
  const mine = useDrive((s) => s.mayDrive);
  const isBike = useBike();
  if (!isLeft) return null;
  const at = myCar();
  const car = at?.car;
  const owner = car?.kind === "own" ? nameOf(car.owner) : world.companies.get(car?.owner ?? -1)?.name;
  const wheel = isBike ? "handlebars" : "wheel";
  return (
    <div className="panel piece-hint key-prompt" role="status">
      {mine ? (
        <span>
          <kbd>E</kbd> Take the {wheel}
        </span>
      ) : (
        <span>
          🔒 Nobody at the {wheel}, and it's {owner ?? "somebody"}'s{" "}
          {isBike && at ? shortName(at.model) : "car"}.
        </span>
      )}
      <span>
        <kbd>F</kbd> {isBike ? "Get off" : "Get out"}
      </span>
    </div>
  );
}

/** Who is driving, and what that leaves you. */
function rideLine(driver: string, car: string, build: CarBuild): string {
  if (build === "bicycle") return `${driver} is pedalling. You have the luggage rack.`;
  if (onTwoWheels({ build })) return `${driver} is riding the ${car}. You are holding on.`;
  return `${driver} is driving the ${car}. You have the radio.`;
}

/** The keys, up as you sit down and gone in a moment; H has them back. */
function Keys() {
  const mode = useDrive((s) => s.mode);
  const isUp = useDrive((s) => s.hint);
  const car = useDrive((s) => s.car);
  const build = useDrive((s) => s.build);
  const isAlways = keysAlways.use();
  const others = useOthers();
  if (!isUp && !isAlways) return null;
  const driver = others.find((o) => o.seat === 0);
  return (
    <div className="drive-keys">
      {mode === "passenger" && driver && <p>{rideLine(nameOf(driver.id), car, build)}</p>}
      <dl>
        {hintsOf(mode === "driver", { build })
          .filter(([, , isShort]) => isShort)
          .map(([keys, does]) => (
            <div key={does}>
              <dt>
                {keys.split(" ").map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
              <dd>{does}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

const HOME: Record<CarKind, string> = {
  town: "Leave it anywhere. With nobody in it for a while, it finds its own way back to its bay.",
  own: "Leave it anywhere. With nobody in it for a while, it goes back to the garage.",
  company: "Leave it anywhere. With nobody in it for a while, it goes home to the company.",
};
const RACKED = "Leave it anywhere. With nobody on it for a while, it finds its own way back to the rack.";
const PARKED = "Leave it anywhere. With nobody on it for a while, it goes back to the garage.";
/** What becomes of one that is left. */
function endOf(car: ShownCar | null): string | null {
  if (!car) return null;
  const { kind } = car.car;
  if (!onTwoWheels(car.model)) return HOME[kind];
  return kind === "town" ? RACKED : PARKED;
}
/** What has been said, this visit: once is enough. */
const told = new Set<string>();
/** What becomes of the one I was driving a moment ago. */
let drove: string | null = null;

/** Out of the car, or off it, the first time of its kind: what becomes of it. */
function Parked() {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    clearWay();
    if (!drove || told.has(drove)) return;
    told.add(drove);
    setLine(drove);
    drove = null;
    const timer = setTimeout(() => setLine(null), LINE_MS);
    return () => clearTimeout(timer);
  }, []);
  return line ? (
    <div className="drive-hud">
      <p className="drive-line parked" role="status">
        {line}
      </p>
    </div>
  ) : null;
}

const SAID_MS = 9000;
const SAID_LINES = 5;
/** The town's chat, out of the way: the last lines for a while, and somewhere to type while you do. */
function Say() {
  const chat = useHud((s) => s.chat);
  const focus = useHud((s) => s.chatFocus);
  const [isOpen, setOpen] = useState(false);
  const seen = useRef({ focus });
  // What was said before one got in was read on foot.
  const said = useJustSaid(chat, SAID_LINES, SAID_MS);
  useEffect(() => {
    if (focus === seen.current.focus) return;
    seen.current.focus = focus;
    setOpen(true);
  }, [focus]);
  const lines = isOpen ? chat.slice(-SAID_LINES) : said;
  if (lines.length === 0 && !isOpen) return null;
  return (
    <div className="drive-say">
      <ol>
        {lines.map((l) => (
          <li key={l.id}>
            <b>{l.name}</b> {l.text}
          </li>
        ))}
      </ol>
      {isOpen && <Typing onDone={() => setOpen(false)} />}
    </div>
  );
}

function Typing({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const said = text.trim();
        if (said) void conn.say(said).catch(() => {});
        onDone();
      }}
    >
      <input
        ref={input}
        aria-label="Chat"
        value={text}
        maxLength={200}
        placeholder="Eyes on the road"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone();
        }}
        onBlur={onDone}
      />
    </form>
  );
}
