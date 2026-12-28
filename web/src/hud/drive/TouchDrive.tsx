/**
 * Driving with two thumbs: a wheel that slides under the left one, wherever it lands, and two pedals under the right;
 * on two wheels, handlebars. They write `touch` (`drive/session.ts`), which the car reads beside the keys. What is
 * seldom pressed is at the top.
 */
import { onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { getInOrOut, horn, nextCamera, takeWheel, touch } from "../../drive/session.ts";
import { useDrive } from "../../drive/store.ts";
import { hud } from "../../store.ts";
import { Riders, Speed } from "./DriveHud.tsx";

/** So far from where it landed is a full lock, CSS pixels; and the first few turn nothing. */
const LOCK_PX = 66;
const DEAD_PX = 4;

export function TouchDrive({ isDriver }: { isDriver: boolean }) {
  // A thumb on the screen as the car is left, or lent, holds nothing.
  useEffect(() => () => void Object.assign(touch, { gas: 0, steer: 0, handbrake: false }), []);
  const canTake = useDrive((s) => s.driverLeft && s.mayDrive);
  const build = useDrive((s) => s.build);
  const isBike = onTwoWheels({ build });
  const isPedalled = build === "bicycle";
  const locks = isPedalled ? "Skid" : isBike ? "Rear brake" : "Handbrake";
  return (
    <>
      <div className="touch-top">
        <Riders faces />
        <button type="button" aria-label="Camera" onClick={nextCamera}>
          🎥
        </button>
        {isDriver && (
          <button type="button" aria-label={isPedalled ? "Bell" : "Horn"} onPointerDown={horn}>
            {isPedalled ? "🔔" : "📣"}
          </button>
        )}
        {canTake && (
          <button type="button" className="take" onClick={takeWheel}>
            Take the {isBike ? "handlebars" : "wheel"}
          </button>
        )}
        <button type="button" aria-label={isBike ? "Get off" : "Get out"} onClick={getInOrOut}>
          {isBike ? "🚶" : "🚪"}
        </button>
        <button type="button" aria-label="Menu" onClick={() => hud.set({ panel: { kind: "menu" } })}>
          ☰
        </button>
      </div>
      <Speed />
      {isDriver && (
        <>
          <Steer isBike={isBike} />
          <Pedal className="touch-hand" label={locks} onHold={(on) => (touch.handbrake = on)}>
            {isBike ? <Skid /> : "(P)"}
            <small>{locks}</small>
          </Pedal>
          <Pedal
            className="pedal brake"
            label={isBike ? "Brake, then backwards" : "Brake, then reverse"}
            onHold={(on) => (touch.gas = on ? -1 : 0)}
          >
            <span>Brake</span>
          </Pedal>
          <Pedal
            className="pedal gas"
            label={isPedalled ? "Pedal" : "Gas"}
            onHold={(on) => (touch.gas = on ? 1 : 0)}
          >
            <span>{isPedalled ? "Pedal" : "Gas"}</span>
          </Pedal>
        </>
      )}
    </>
  );
}

/** Held down for as long as a finger is on it. */
function Pedal({
  className,
  label,
  onHold,
  children,
}: {
  className: string;
  label: string;
  onHold: (on: boolean) => void;
  children: React.ReactNode;
}) {
  const [isDown, setDown] = useState(false);
  const hold = (on: boolean) => {
    setDown(on);
    onHold(on);
  };
  return (
    <button
      type="button"
      className={isDown ? `${className} down` : className}
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        hold(true);
      }}
      onLostPointerCapture={() => hold(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** What a locked wheel leaves on the road. */
const Skid = () => (
  <svg viewBox="0 0 26 16" width="26" height="16" aria-hidden="true" className="skid">
    <path d="M2 11c5-9 9-8 13-4s6 3 9-3" fill="none" stroke="currentColor" strokeWidth="3.4" />
  </svg>
);

function Steer({ isBike }: { isBike: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const turn = (to: number) => {
    touch.steer = to;
    ref.current?.style.setProperty("--steer", String(to));
  };
  const slide = (e: PointerEvent) => {
    if (from.current === null) return;
    const by = e.clientX - from.current;
    const past = Math.max(0, Math.abs(by) - DEAD_PX) / (LOCK_PX - DEAD_PX);
    turn(Math.sign(by) * Math.min(1, past));
  };
  return (
    <div
      ref={ref}
      className="touch-steer"
      style={{ "--steer": 0 } as CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = e.clientX;
      }}
      onPointerMove={slide}
      onLostPointerCapture={() => {
        from.current = null;
        turn(0);
      }}
    >
      <div className="touch-wheel">
        <span className="track" />
        {isBike ? (
          <svg viewBox="0 0 64 64" overflow="visible" aria-hidden="true" className="bars">
            <path d="M32 28v16" className="spoke" />
            <path
              d="M-8 40h13l13-13h28l13 13h13"
              className="rim"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="27" r="7" className="hub" />
          </svg>
        ) : (
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="25" className="rim" />
            <path d="M8 30q24-7 48 0M32 34v22" className="spoke" />
            <circle cx="32" cy="32" r="7" className="hub" />
          </svg>
        )}
      </div>
    </div>
  );
}
