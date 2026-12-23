/**
 * Where a driver plugs into the controls on foot: the car the camera follows instead of you, what takes the
 * walking keys while you sit in one, and the key that gets you in. And which of the two views the town is seen in.
 */
import type { ChaseTarget } from "../render3d/engine/chase.ts";
import { storage } from "../storage.ts";
import { hud } from "../store.ts";

export const follow: {
  /** The car to follow instead of me, asked every frame; null (or a null answer) leaves the view on me. */
  target: (() => ChaseTarget | null) | null;
  lookBack: boolean;
} = { target: null, lookBack: false };

/** A line of the prompt at the bottom: a key and what it does right now. */
export interface Prompt {
  key: string;
  text: string;
}

export const driver: {
  /** While true, the walking keys, E, Space and the pad's buttons are the driver's. */
  driving: (() => boolean) | null;
  /** The pad's "get in" (Y). */
  getIn: (() => void) | null;
  /** "F  Get in the Fork Mustang", when there is a car to get into. */
  prompt: (() => Prompt | null) | null;
} = { driving: null, getIn: null, prompt: null };

export const isDriving = (): boolean => driver.driving?.() ?? false;

const VIEW_KEY = "tokenmaxxing.view";

/** The follow view (behind and above you) instead of the town view, as last chosen. Only the 3D tiers have it. */
export const townView = {
  follow: storage.getItem(VIEW_KEY) === "follow",
  /** Behind me since a car, though no view was ever chosen: the hint then says how to get back above. */
  stayed: false,
  swap(): void {
    this.set(!this.follow);
  },
  /** Out of a car: whoever never chose a view stays behind themselves; a choice is kept. */
  leftCar(): void {
    if (storage.getItem(VIEW_KEY)) return;
    this.follow = this.stayed = true;
    hud.set({ followView: true });
  },
  set(follow: boolean): void {
    this.follow = follow;
    storage.setItem(VIEW_KEY, follow ? "follow" : "town");
    hud.set({ followView: follow });
  },
};
hud.set({ followView: townView.follow });
