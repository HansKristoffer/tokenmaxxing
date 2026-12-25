/**
 * A gun in the hands: drawing, firing, climbing, reloading. One call a tick, after `moveBody`, the same on the server
 * and in the shooter's own client, so a shot's kick, its spread and the round it leaves are known at once and agree.
 * Whether it hit anybody is the server's alone to say.
 */
import { KEY, TICK_RATE, ticksOf } from "./body.ts";
import { GUNS, type Gun, type GunId, type Loadout, type Slot } from "./guns.ts";

export interface Arms {
  /** What is in each slot, and the rounds left in each. */
  guns: Loadout;
  rounds: [number, number, number];
  slot: Slot;
  /** The one before, for the quick swap. */
  last: Slot;
  /** Ticks until the gun in hand can fire: being drawn, or between two shots. */
  wait: number;
  /** Ticks left of a reload, 0 when not at it. */
  reload: number;
  /** Shots in this burst, for the climb; it starts again after a pause. */
  burst: number;
  /** Ticks since the last shot. */
  rest: number;
  /** Extra spread from firing fast, in degrees. */
  bloom: number;
  /** How far the gun has climbed, in radians: the view goes with it, and so does the bullet. */
  kickYaw: number;
  kickPitch: number;
  /** Aiming down it, 0 to 1. */
  aim: number;
  /** The trigger was already down: a gun that isn't automatic wants it let go. */
  triggerHeld: boolean;
}

export const newArms = (guns: Loadout): Arms => {
  const slot: Slot = guns[0] ? 0 : 1;
  return {
    guns,
    rounds: guns.map((id) => (id ? GUNS[id].mag : 0)) as [number, number, number],
    slot,
    last: slot === 0 ? 1 : 2,
    wait: ticksOf(GUNS[guns[slot]!].drawMs),
    reload: 0,
    burst: 0,
    rest: 999,
    bloom: 0,
    kickYaw: 0,
    kickPitch: 0,
    aim: 0,
    triggerHeld: true,
  };
};

export const gunIn = (a: Arms): Gun => GUNS[a.guns[a.slot] ?? "knife"];

/** The burst is over after this long without a shot, and the climb starts from the bottom. */
const BURST_ENDS = ticksOf(280);
/** How fast the gun comes back down once the trigger is let go: this share of it a tick, after a short hang. */
const SETTLE = 0.13;
const SETTLE_AFTER = ticksOf(90);
const RAD = Math.PI / 180;

/** What a tick of handling did, for the sounds, the picture and the server's sums. */
export interface Shot {
  gun: GunId;
  /** Which round of the burst. */
  burst: number;
  /** Half the cone it may stray in, in radians. */
  spread: number;
}
export interface Handled {
  shot: Shot | null;
  /** The trigger was pulled on nothing. */
  dry: boolean;
  reloaded: boolean;
  startedReload: boolean;
  swapped: boolean;
}

const NOTHING: Handled = { shot: null, dry: false, reloaded: false, startedReload: false, swapped: false };

/** Is the gun up to something that keeps you from sprinting? */
export const isBusy = (a: Arms): boolean => a.reload > 0 || a.rest < ticksOf(160);

/**
 * One tick with the gun. `slot` is the one asked for; `speed` how fast its owner is going and `inAir` whether they are
 * off the ground, for how true it shoots. Changes `a`.
 */
export function handleArms(
  a: Arms,
  keys: number,
  slot: Slot,
  body: { speed: number; inAir: boolean; duck: number; sprinting: boolean },
): Handled {
  const out = { ...NOTHING };
  const trigger = (keys & KEY.fire) !== 0;

  if (slot !== a.slot && a.guns[slot]) {
    a.last = a.slot;
    a.slot = slot;
    a.reload = 0;
    a.wait = ticksOf(gunIn(a).drawMs);
    a.burst = 0;
    a.bloom = 0;
    a.aim = 0;
    out.swapped = true;
  }
  const gun = gunIn(a);
  a.rest++;
  if (a.wait > 0) a.wait--;

  // Up to the eye and down again; nobody aims while they reload or run flat out.
  const aims = (keys & KEY.aim) !== 0 && gun.aimZoom < 1 && a.reload === 0 && !body.sprinting && !out.swapped;
  const step = 1 / Math.max(1, ticksOf(gun.aimMs));
  a.aim = Math.min(1, Math.max(0, a.aim + (aims ? step : -step * 1.4)));

  if (a.reload > 0) {
    a.reload--;
    if (a.reload === 0) {
      a.rounds[a.slot] = gun.mag;
      out.reloaded = true;
    }
  }
  const wantsReload = (keys & KEY.reload) !== 0 || (a.rounds[a.slot] === 0 && a.wait === 0);
  if (wantsReload && gun.mag > 0 && a.reload === 0 && a.rounds[a.slot]! < gun.mag && a.wait === 0) {
    a.reload = ticksOf(gun.reloadMs);
    out.startedReload = true;
  }

  a.bloom = Math.max(0, a.bloom - gun.bloomHeal / TICK_RATE);
  if (a.rest > BURST_ENDS) a.burst = 0;

  const pulled = trigger && (gun.auto || !a.triggerHeld);
  if (trigger && !a.triggerHeld && gun.mag > 0 && a.rounds[a.slot] === 0 && a.wait === 0) out.dry = true;
  if (pulled && a.wait === 0 && a.reload === 0 && (gun.mag === 0 || a.rounds[a.slot]! > 0)) {
    const calm = 1 - (1 - gun.aimSpread) * a.aim;
    // Moving costs nothing at a slow walk, all of it at a run.
    const moving = Math.min(1, Math.max(0, (body.speed - 0.9) / 3));
    const cone =
      (gun.spread * (1 - 0.3 * body.duck) + a.bloom) * calm +
      gun.moveSpread * moving * (gun.scope ? 1 : 1 - 0.45 * a.aim) +
      (body.inAir ? gun.airSpread : 0);
    out.shot = { gun: gun.id, burst: a.burst, spread: cone * RAD };
    const [right, up] = kickOf(gun, a.burst);
    const held = 1 - 0.25 * a.aim - 0.15 * body.duck;
    a.kickYaw -= right * held * RAD;
    a.kickPitch += up * held * RAD;
    a.burst++;
    a.rest = 0;
    a.bloom = Math.min(gun.bloomMax, a.bloom + gun.bloom);
    a.wait = ticksOf(gun.gapMs);
    if (gun.mag > 0) a.rounds[a.slot]!--;
  }
  a.triggerHeld = trigger;

  // The climb lets go slowly while firing, then falls back to where you were aiming.
  if (a.rest > SETTLE_AFTER) {
    a.kickYaw -= a.kickYaw * SETTLE;
    a.kickPitch -= a.kickPitch * SETTLE;
    if (Math.abs(a.kickPitch) < 1e-5) a.kickPitch = 0;
    if (Math.abs(a.kickYaw) < 1e-5) a.kickYaw = 0;
  }
  return out;
}

/** The climb of shot `i` of a burst: the table, then its last eight over and over. */
function kickOf(gun: Gun, i: number): readonly [number, number] {
  const { kick } = gun;
  if (i < kick.length) return kick[i]!;
  const tail = Math.min(8, kick.length);
  return kick[kick.length - tail + ((i - kick.length) % tail)]!;
}

/** A number in 0..1 from a command's own number: both sides scatter a shot the same way. */
function scatter(seq: number, k: number): number {
  let h = (Math.imul(seq, 2654435761) + Math.imul(k, 1597334677)) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Where a shot's bullets go, as yaw and pitch off the way its owner looks: one, or a shotgun's handful. More of them
 * near the middle of the cone than at its rim.
 */
export function straysOf(shot: Shot, seq: number): [number, number][] {
  const gun = GUNS[shot.gun];
  return Array.from({ length: gun.pellets }, (_, i): [number, number] => {
    const far = scatter(seq, i * 2 + 1);
    const turn = scatter(seq, i * 2 + 2) * Math.PI * 2;
    // A shotgun's handful spreads evenly, or its middle would do all the work.
    const r = shot.spread * (gun.pellets > 1 ? Math.sqrt(far) : far);
    return [Math.cos(turn) * r, Math.sin(turn) * r];
  });
}
