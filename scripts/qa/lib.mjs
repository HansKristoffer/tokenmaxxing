// Shared bits for the QA scripts: sign a throwaway player up on this checkout's QA server and open the real game
// as them in headless Chromium. Start the server with `bun run qa:serve` (again after every change to `web/` or
// `server/`); Playwright is a devDependency (`bunx playwright install chromium` once per machine).
import { mkdirSync } from "node:fs";
import { qaOrigin } from "./server.mjs";

const { createClient } = await import(
  Bun.resolveSync("rivetkit/client", new URL("../../server/", import.meta.url).pathname)
);

/** This checkout's QA server (`bun run qa:serve`), or `QA_ORIGIN`. */
export const ORIGIN = qaOrigin();
let n = 0;
/** The server's actors. Sign-ups are limited per IP (x-real-ip, as the edge sets it): each one poses as a new `ip`. */
export const clientAt = (ip) =>
  createClient({ endpoint: `${ORIGIN}/api/rivet`, headers: { "x-real-ip": ip } });
export const client = clientAt("10.9.9.9");

/** One turn of an agent, as the helper sends it. `turn` says whose, when and with which model. */
export const turnEvent = (perTurn, turn) => ({
  agentId: null,
  requestId: null,
  messageType: "assistant",
  inputTokens: perTurn,
  outputTokens: perTurn / 4,
  cacheCreationTokens: 0,
  cacheReadTokens: perTurn * 20,
  reasoningTokens: null,
  ...turn,
});

/**
 * A new player with an hour of usage, a turn a minute, so there is something to spend.
 *
 * `company`: also starts a company (a house, a common room) and, with `perTurn` around 8M, enough usage for the
 * level the Office needs. `agoMin`: the usage stopped that many minutes ago (past 10 it does not count as working).
 */
export async function signUp(prefix = "qa", perTurn = 40_000, company = false, agoMin = 0) {
  const name = `${prefix}${Date.now().toString(36).slice(-4)}${n++}`;
  const ip = `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const u = await clientAt(ip).town.getOrCreate(["main"]).signUp(name);

  const now = Date.now();
  const usageEnds = now - agoMin * 60_000;
  const usageStarts = usageEnds - 60 * 60_000;
  const events = [];
  for (let t = usageStarts; t < usageEnds; t += 60_000) {
    events.push(
      turnEvent(perTurn, {
        source: "claude_code",
        sessionId: `${name}-s`,
        messageId: `${name}-${t}`,
        timestamp: t,
        model: "claude-sonnet-4-5",
      }),
    );
  }
  await client.player.get([String(u.userId)], { params: { token: u.token } }).ingest(events);
  if (company)
    await client.town.getOrCreate(["main"], { params: { token: u.token } }).createCompany(`Co ${name}`);
  return u;
}

/** Playwright, from this repo's devDependencies. */
export const playwright = () => import("playwright");

/**
 * WebGL on whatever this machine has. Without a GPU, asking Linux for ANGLE on Vulkan gets the software renderer with
 * a fast shader compiler: a room opens in seconds, where the default takes the better part of a minute.
 */
export const GL_ARGS =
  process.platform === "darwin"
    ? ["--use-angle=metal"]
    : ["--use-gl=angle", "--use-angle=vulkan", "--enable-unsafe-swiftshader"];

/** Headless Chromium with WebGL let through (`--ignore-gpu-blocklist`), plus any `extra` switches. */
export async function launch(extra = []) {
  const pw = await playwright();
  return pw.chromium.launch({
    headless: true,
    args: [...GL_ARGS, "--ignore-gpu-blocklist", ...extra],
  });
}

export const TIERS = ["low", "medium", "high", "ultra"];

/** `--name value` from the command line, or `fallback`. */
export function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

/** The folder a script's pictures go in, made: `--out`, or `OUT`, or `.data/qa/<name>` in this checkout. */
export function outDir(name) {
  const dir = arg("out", process.env.OUT ?? `.data/qa/${name}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

const started = Date.now();
let wrong = 0;
/** Prints whether something is as it should be, and counts it for `end` when it isn't. */
export const check = (what, is, extra = "") => {
  if (!is) wrong++;
  const at = ((Date.now() - started) / 1000).toFixed(1).padStart(5);
  console.log(`${at}s ${is ? "ok  " : "FAIL"} ${what} ${extra}`);
};
export const checkErrors = (page) =>
  check("no errors on the page", page.errors.length === 0, page.errors.slice(0, 10).join(" | "));

/** How it went, and out: exits 1 when a check failed. */
export function end() {
  console.log(wrong ? `${wrong} wrong` : "all well");
  process.exit(wrong ? 1 : 0);
}

export const graphicsKey = (choice, overrides = {}) =>
  JSON.stringify({ v: 1, choice, overrides, meter: true, detected: null });

/**
 * Opens the game as `user` on `choice` ("low" | "medium" | "high" | "auto"). Console errors and page errors
 * are collected on `page.errors`.
 */
export async function openGame(
  browser,
  user,
  choice,
  { viewport = { width: 1280, height: 800 }, dpr = 1, touch = false, extra } = {},
) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: dpr,
    hasTouch: touch,
    isMobile: touch,
  });
  await ctx.addInitScript(
    ([token, g]) => {
      localStorage.setItem("tokenmaxxing.session", token);
      localStorage.setItem("tokenmaxxing.qa", "1");
      if (!localStorage.getItem("tokenmaxxing.graphics")) localStorage.setItem("tokenmaxxing.graphics", g);
    },
    [user.token, graphicsKey(choice)],
  );
  const page = await ctx.newPage();
  page.errors = [];
  page.on("console", (m) => m.type() === "error" && page.errors.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => page.errors.push(`pageerror: ${e.message}`));
  if (extra) await extra(ctx, page);
  await page.goto(`${ORIGIN}/play`);
  return page;
}

/** Waits for the world to be there (signed in, a snapshot in), and shuts the first-run company picker. */
export async function ready(page) {
  await page.waitForFunction(() => window.__tm?.world.selfId && window.__tm.self(), null, {
    timeout: 30_000,
  });
  // The company picker opens by itself once the player's own page is in: let it, then shut it.
  // A picker that never opens is fine: the reset below does nothing then.
  await page
    .waitForFunction(() => window.__tm.hud.get().panel !== null, null, { timeout: 4000 })
    .catch(() => {});
  await page.evaluate(() => window.__tm.hud.set({ panel: null, dialog: null }));
  await page.waitForTimeout(800);
}

/**
 * Stops the world being stepped and drawn (`on = false` starts it again); the HUD and its own 3D (the Bag's
 * preview) carry on. Headless Chromium draws WebGL on the CPU: Low runs at 60 fps and Medium at about 15, but
 * High and Ultra at 1 to 2, and each frame blocks the page, so a click takes 5 to 10 s. Held still the page
 * runs at 60 fps on every tier, with the last frame behind the HUD. For HUD and modal work; a check that
 * needs the world moving uses Medium. Waits `settleMs` first, for the room to be built and drawn.
 */
export async function holdStill(page, on = true, settleMs = 4000) {
  if (on) {
    await page.waitForFunction(() => window.__tm.perf.renderer !== "", null, { timeout: 60_000 });
    await page.waitForTimeout(settleMs);
  }
  await page.evaluate((on) => window.__tm.still(on), on);
}

export const room = (page) => page.evaluate(() => window.__tm.world.room);

/**
 * Walks to tile (x, y) and waits until the player stands there. Clicking the canvas depends on the renderer,
 * so this asks the game to walk, as a click would. Returns whether the player got there, and says so when not.
 */
export async function walkTile(page, x, y, ms = 20_000) {
  await page.evaluate(([x, y]) => window.__tm.walkTo(x, y), [x, y]);
  const arrived = await page
    .waitForFunction(
      ([x, y]) => {
        const me = window.__tm.self();
        // The last step is over once its time is up; `from` stays as it was until the next one.
        const isWalking = me?.from && performance.now() < me.from.at + me.from.ms;
        return me && me.x === x && me.y === y && !isWalking;
      },
      [x, y],
      { timeout: ms },
    )
    .then(
      () => true,
      () => false,
    );
  if (!arrived) console.log(`never arrived at ${x},${y} in ${await room(page)}`);
  return arrived;
}

/** What `page` drives or rides, as it shows it, and its dashboard: `{ hud, car }`. */
export const driving = (page) =>
  page.evaluate(() => {
    const d = window.__drive;
    const c = d.live.mine === null ? null : d.live.cars.get(d.live.mine);
    return { hud: d.hud.get(), car: c && { x: c.x, y: c.y, a: c.a, speed: c.speed, lean: c.lean } };
  });

let pilot = null;
/**
 * Has `RaceDriver` (`core/src/race-driver.ts`) drive what `page` is in round `course`, at `share` of the gas, until
 * `letGo`: it reads the page's own car, so one put back at the start is driven round again.
 */
export async function autopilot(page, course, share = 1) {
  pilot ??= Bun.build({
    entrypoints: [new URL("../../core/src/race-driver.ts", import.meta.url).pathname],
    target: "browser",
  }).then(async ({ outputs }) =>
    (await outputs[0].text()).replace(/export\s*\{[^}]*\};?\s*$/, "window.RaceDriver = RaceDriver;"),
  );
  await page.evaluate(
    ([code, course, share]) => {
      new Function(code)();
      const driver = new window.RaceDriver(course);
      window.__racing = setInterval(() => {
        const body = window.__drive.body();
        if (!body) return;
        const { gas, steer } = driver.steer(body);
        Object.assign(window.__drive.touch, { gas: gas * share, steer: steer || 1e-6 });
      }, 15);
    },
    [await pilot, course, share],
  );
}
export const letGo = (page) =>
  page.evaluate(() => {
    clearInterval(window.__racing);
    Object.assign(window.__drive.touch, { gas: 0, steer: 0, handbrake: false });
  });

/** Somebody at the wheel of whatever `page` is driving, by its keys. */
export function atTheWheel(page) {
  const down = new Set();
  /** Holds exactly these keys. */
  const hold = async (...keys) => {
    for (const k of [...down])
      if (!keys.includes(k)) {
        await page.keyboard.up(k);
        down.delete(k);
      }
    for (const k of keys)
      if (!down.has(k)) {
        await page.keyboard.down(k);
        down.add(k);
      }
  };
  /** Steers at each point in turn, at no more than `most` tiles a second; false when it didn't get there. */
  const goTo = async (points, most, ms = 30_000, near = 2.5) => {
    const until = Date.now() + ms;
    let still = 0;
    for (const [x, y] of points) {
      for (;;) {
        const { car } = await driving(page);
        if (!car || Date.now() > until) {
          await hold();
          return false;
        }
        if (Math.hypot(x - car.x, y - car.y) < near) break;
        const off = Math.atan2(y - car.y, x - car.x) - car.a;
        const turn = Math.atan2(Math.sin(off), Math.cos(off));
        const keys = [];
        if (car.speed < most && (Math.abs(turn) < 0.9 || car.speed < 5)) keys.push("w");
        else if (car.speed > most + 2) keys.push("s");
        if (turn > 0.1) keys.push("d");
        else if (turn < -0.1) keys.push("a");
        await hold(...keys);
        still = Math.abs(car.speed) < 0.2 ? still + 1 : 0;
        if (still > 25) {
          await hold();
          await page.keyboard.press("r");
          still = 0;
        }
        await page.waitForTimeout(40);
      }
    }
    return true;
  };
  const stop = async () => {
    for (let i = 0; i < 80; i++) {
      const { car } = await driving(page);
      if (!car || Math.abs(car.speed) < 0.6) break;
      await hold(car.speed > 0 ? "s" : "w");
      await page.waitForTimeout(30);
    }
    await hold();
  };
  return { hold, goTo, stop };
}

/** Every portal tile of the current room: [{ ch, x, y }]. */
export const portals = (page) =>
  page.evaluate(() => {
    const m = window.__tm.world.map;
    const out = [];
    for (let y = m.y0; y < m.y0 + m.height; y++) {
      for (let x = m.x0; x < m.x0 + m.width; x++) {
        if (m.kind(x, y).portal) out.push({ ch: m.at(x, y), x, y });
      }
    }
    return out;
  });

/** Walks into the portal at (x, y) and waits for the room to change. Returns the new room, or null. */
export async function through(page, x, y, ms = 20_000) {
  const before = await room(page);
  await page.evaluate(([x, y]) => window.__tm.walkTo(x, y), [x, y]);
  try {
    await page.waitForFunction((b) => window.__tm.world.room !== b, before, { timeout: ms });
  } catch {
    return null;
  }
  await page.waitForTimeout(1500);
  return room(page);
}

/** Takes the room's first portal `ch`, if it has one. Returns the new room, or null. */
export async function enter(page, ch) {
  const p = (await portals(page)).find((q) => q.ch === ch);
  return p ? through(page, p.x, p.y) : null;
}

/** From the Tavern, where a new player gets up, out into the town. Throws if it doesn't get there. */
export async function toTown(page) {
  if ((await room(page)) === "inn") await enter(page, "x");
  if ((await room(page)) !== "town") throw new Error(`in ${await room(page)}, wanted the town`);
}

/** Opens the game again with `query` ("?sky=…&weather=clear") and waits for the world. */
export async function reopen(page, query) {
  await page.goto(`${page.url().split("#")[0].split("?")[0]}${query}`);
  await ready(page);
}

/** Screenshots the page with the HUD hidden and measures how many distinct colours the canvas shows. */
export async function canvasInk(page, path) {
  await page.addStyleTag({ content: "#hud{visibility:hidden !important}" });
  await page.waitForTimeout(150);
  const buf = await page.screenshot(path ? { path } : {});
  await page.addStyleTag({ content: "#hud{visibility:visible !important}" });
  const b64 = buf.toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const t = document.createElement("canvas");
    t.width = 96;
    t.height = 64;
    const g = t.getContext("2d");
    g.drawImage(img, 0, 0, 96, 64);
    const d = g.getImageData(0, 0, 96, 64).data;
    // Five bits per channel: 32 levels each, so two colours that look alike share a bucket.
    const set = new Set();
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i] >> 3, d[i + 1] >> 3, d[i + 2] >> 3];
      set.add(r * 1024 + g * 32 + b);
    }
    return set.size;
  }, b64);
}
