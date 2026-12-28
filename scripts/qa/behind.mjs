// bun scripts/qa/behind.mjs [medium|high] [dir]: the town from behind yourself (V). Free walking in a curve and along a
// wall, the mouse turning the camera, out of a car, in and out of the Tavern, and a picture of every kind of room. The mouse
// is only pretended to be caught (`pretendLock`): a real one would be the owner's. Needs a local server and Playwright.
import { mkdirSync } from "node:fs";
import { pretendLock } from "./fps-lib.mjs";
import { launch, openGame, ready, room, signUp, through, walkTile } from "./lib.mjs";

const tier = process.argv[2] ?? "medium";
const out = process.argv[3] ?? ".data/qa/behind";
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? ` ${detail}` : ""}`);
};
// Enough tokens for an office of one's own.
const user = await signUp("bh", 8_000_000, true);
const browser = await launch();
const page = await openGame(browser, user, tier, {
  viewport: { width: 1280, height: 800 },
  extra: pretendLock,
});
await ready(page);
const shot = (name) => page.screenshot({ path: `${out}/${tier}-${name}.png` });
const me = () =>
  page.evaluate(() => {
    const s = window.__tm.self();
    return { x: s.free?.x ?? s.x, y: s.free?.y ?? s.y, tile: [s.x, s.y], free: !!s.free, state: s.state };
  });
const go = async (where) => {
  await page.evaluate((r) => {
    const conn = window.__tm.conn();
    return r.startsWith("office:") ? conn.visit(Number(r.slice(7))) : conn.goTo(r);
  }, where);
  await page.waitForFunction((r) => window.__tm.world.room === r, where, { timeout: 15_000 });
  await page.waitForTimeout(2200);
};
const hold = async (keys, ms, during) => {
  for (const k of keys) await page.keyboard.down(k);
  await during?.();
  await page.waitForTimeout(ms);
  for (const k of keys) await page.keyboard.up(k);
  await page.waitForTimeout(250);
};
const mouse = (dx, dy = 0) =>
  page.evaluate(
    ([dx, dy]) => window.dispatchEvent(new MouseEvent("mousemove", { movementX: dx, movementY: dy })),
    [dx, dy],
  );

try {
  await go("town");
  await page.keyboard.press("v");
  await page.waitForTimeout(1200);
  check((await page.evaluate(() => window.__tm.hud.get().followView)) === true, "V goes behind");
  await walkTile(page, 9, 13);
  await page.waitForTimeout(700);
  await shot("1-square");

  const yaw = () => page.evaluate(() => window.__tm.viewHooks.freeYaw());
  const across = await yaw();
  await hold(["d"], 500);
  check(Math.abs((await yaw()) - across) < 0.01, "stepping sideways keeps the view steady");

  // A curve: walking on while the mouse turns.
  const a = await me();
  const faced = await yaw();
  await hold(["w"], 200, async () => {
    for (let i = 0; i < 12; i++) {
      await mouse(26);
      await page.waitForTimeout(70);
    }
  });
  const b = await me();
  const off = [b.x - Math.round(b.x), b.y - Math.round(b.y)].map(Math.abs);
  check(b.free && Math.hypot(b.x - a.x, b.y - a.y) > 1.5, "walks", JSON.stringify([a, b]));
  check(Math.max(...off) > 0.03, "between the tiles");
  check(Math.abs((await yaw()) - faced) > 0.3, "and the mouse turned the view", `${faced} to ${await yaw()}`);
  await page.waitForTimeout(400);
  await shot("1b-turned");
  const known = await page.evaluate(() => [window.__tm.self().x, window.__tm.self().y]);
  check(Math.hypot(known[0] - b.x, known[1] - b.y) < 1.2, "the server is where the figure is", `${known}`);

  // Into the Tavern on foot, a look round, and out.
  const inn = await page.evaluate(() => window.__tm.world.map.find("I")[0]);
  await walkTile(page, inn[0], inn[1] + 2);
  check((await through(page, inn[0], inn[1])) === "inn", "in at the Tavern's door");
  await page.waitForTimeout(1500);
  await shot("2-tavern");
  await hold(["w"], 900);
  await mouse(300, 60);
  await page.waitForTimeout(500);
  await shot("3-tavern-inside");
  const door = await page.evaluate(() => window.__tm.world.map.find("x")[0]);
  check((await through(page, door[0], door[1])) === "town", "and out again");
  await page.waitForTimeout(800);
  await shot("4-out");

  const company = await page.evaluate(() => window.__tm.hud.get().me?.company?.id);
  for (const r of [
    "shop-clothes",
    "shop-guns",
    "basement",
    "dungeon",
    "julemarked",
    `hq:${company}`,
    `common:${company}`,
    `office:${user.userId}`,
  ]) {
    await go(r).then(
      async () => {
        await hold(["w"], 500);
        await shot(`room-${r.replace(":", "-").replace(/-\d+$/, "")}`);
      },
      (e) => check(false, `room ${r}`, `${e.message.split("\n")[0]} (in ${page.isClosed() ? "?" : ""})`),
    );
  }

  // Out of a car one stays behind oneself, also somebody who had never chosen.
  await go("town");
  const car = await page.evaluate(() => {
    const c = [...window.__drive.live.cars.values()].find((c) => c.car.kind === "town");
    return [Math.floor(c.x), Math.floor(c.y)];
  });
  for (const [dx, dy] of [
    [0, 2],
    [2, 0],
    [-2, 0],
    [0, -2],
  ]) {
    await walkTile(page, car[0] + dx, car[1] + dy, 45_000);
    if (await page.evaluate(() => window.__tm.hud.get().prompts.some((p) => p.key === "F"))) break;
  }
  await shot("5-by-a-car");
  await page.keyboard.press("f");
  await page.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot("6-in-the-car");
  await page.keyboard.press("f");
  await page.waitForFunction(() => window.__drive.hud.get().mode === "none", null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot("7-out-of-the-car");
  await hold(["w", "d"], 700);
  check((await me()).free, "on foot again, freely");
  await page.keyboard.press("v");
  await page.waitForTimeout(900);
  check(!(await me()).free, "V goes back above");
  await shot("8-above");
} catch (e) {
  failed++;
  console.log("FAIL", e.stack.split("\n").slice(0, 4).join("\n"), await room(page).catch(() => ""));
  await shot("failed").catch(() => {});
}
check(page.errors.length === 0, "no errors on the page", page.errors.slice(0, 5).join("\n"));
await browser.close();
process.exit(failed ? 1 : 0);
