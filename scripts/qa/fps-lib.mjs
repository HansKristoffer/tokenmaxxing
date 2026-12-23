// What the shooter's scripts share: a browser that is in it, pictures of it, and a tally of what was as it should be.
import { mkdir } from "node:fs/promises";
import { launch, openGame, ready, signUp } from "./lib.mjs";

export const OUT = ".data/qa/fps";
export const SMALL = { width: 960, height: 520 };
const started = Date.now();
let wrong = 0;
export const check = (what, is, extra = "") => {
  if (!is) wrong++;
  const at = ((Date.now() - started) / 1000).toFixed(1).padStart(5);
  console.log(`${at}s ${is ? "ok  " : "FAIL"} ${what} ${extra}`);
};
export const run = (page, fn, arg) => page.evaluate(fn, arg);
/** Whether `fn` comes true in the page before `timeout` is up. */
export const until = (page, fn, arg = null, timeout = 12_000) =>
  page.waitForFunction(fn, arg, { timeout, polling: 50 }).then(
    () => true,
    () => false,
  );

/**
 * Catching the mouse, pretended: the small headless Chromium can't on a Mac, and all of Chromium may take the mouse of
 * whoever runs this along with it.
 */
export const pretendLock = (ctx) =>
  ctx.addInitScript(() => {
    let held = null;
    const hold = (el) => {
      held = el;
      setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
    };
    Object.defineProperty(document, "pointerLockElement", { get: () => held });
    document.exitPointerLock = () => hold(null);
    Element.prototype.requestPointerLock = async function () {
      hold(this);
    };
  });

export async function open(tier, name, viewport) {
  const browser = await launch(["--autoplay-policy=no-user-gesture-required"]);
  const user = await signUp(name);
  const page = await openGame(browser, user, tier, { viewport, extra: pretendLock });
  await ready(page);
  return Object.assign(page, { browser, userId: user.userId });
}

/**
 * Drawing on the CPU takes a quarter of a second a frame, and nobody can fight like that: the picture is only drawn
 * when it is looked at. Everything else of the game runs as it does.
 */
export const blind = (page, on) =>
  run(
    page,
    (isOn) => {
      const { pipe } = window.__r3d;
      if (isOn) pipe.render = () => {};
      else delete pipe.render;
    },
    on,
  );
export async function shoot(page, name) {
  await blind(page, false);
  const n = await run(page, () => window.__r3d.stats.frames);
  await until(page, (frames) => window.__r3d.stats.frames >= frames, n + 2);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await blind(page, true);
}

export async function goIn(page) {
  await page.click(".fps-box button.primary", { timeout: 8000 });
  return until(
    page,
    () => {
      const { live, state, store } = window.__tm.fps;
      return live.drawnAt > 0 && state().me?.placed && !store.get().entering;
    },
    null,
    40_000,
  );
}

await mkdir(OUT, { recursive: true });

/** How it went, and out. */
export function end() {
  console.log(wrong ? `${wrong} wrong` : "all well");
  process.exit(wrong ? 1 : 0);
}
