// bun scripts/qa/touch.mjs [tier]: two-finger pinch and twist on a phone-sized touch viewport, and a tap to walk. Exits 1 if one does nothing.
// Needs a local server and Playwright (see lib.mjs).
import { check, checkErrors, end, launch, openGame, outDir, ready, signUp } from "./lib.mjs";

const VIEW = { width: 844, height: 390 };

const browser = await launch();
const tier = process.argv[2] ?? "high";
const out = outDir("touch");
const user = await signUp("tc");
const page = await openGame(browser, user, tier, {
  viewport: VIEW,
  touch: true,
});
await ready(page);
const cdp = await page.context().newCDPSession(page);

const state = () =>
  page.evaluate(() => {
    const me = window.__tm.self();
    return {
      level: window.__r3d?.rig.level,
      quarter: window.__r3d?.rig.quarter,
      me: [me.x, me.y],
      ta: getComputedStyle(document.querySelector("#stage canvas")).touchAction,
    };
  });
const start = await state();
console.log("start", JSON.stringify(start));

const touch = (type, pts) =>
  cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })),
  });

// pinch out (zoom in)
await touch("touchStart", [
  [300, 200],
  [400, 200],
]);
for (let i = 1; i <= 8; i++) {
  await touch("touchMove", [
    [300 - i * 12, 200],
    [400 + i * 12, 200],
  ]);
}
await touch("touchEnd", []);
await page.waitForTimeout(500);
const pinched = await state();
check("pinching out zooms in", pinched.level > start.level, JSON.stringify(pinched));

// twist
await touch("touchStart", [
  [300, 200],
  [400, 200],
]);
for (let i = 1; i <= 10; i++) {
  // Twist 12 degrees a step.
  const angle = (i * 12 * Math.PI) / 180;
  await touch("touchMove", [
    [350 - Math.cos(angle) * 50, 200 - Math.sin(angle) * 50],
    [350 + Math.cos(angle) * 50, 200 + Math.sin(angle) * 50],
  ]);
}
await touch("touchEnd", []);
await page.waitForTimeout(500);
const twisted = await state();
check("twisting turns the view", twisted.quarter !== pinched.quarter, JSON.stringify(twisted));

// tap to walk still works
const tapTarget = await page.evaluate((view) => {
  const m = window.__tm.self();
  const map = window.__tm.world.map;
  for (const [dx, dy] of [
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
  ]) {
    const x = m.x + dx;
    const y = m.y + dy;
    if (!map.walkable(x, y) || map.kind(x, y).portal) continue;

    const s = window.__r3d.screenOf(x, y, 0);
    const onScreen = s && s[0] > 0 && s[0] < view.width && s[1] > 0 && s[1] < view.height;
    if (onScreen && document.elementFromPoint(s[0], s[1])?.tagName === "CANVAS") return { x, y, s };
  }
}, VIEW);
console.log("tap target", JSON.stringify(tapTarget));
if (tapTarget) {
  await page.touchscreen.tap(tapTarget.s[0], tapTarget.s[1]);
  await page.waitForTimeout(3000);
  const { me } = await state();
  check("a tap walks", me[0] !== twisted.me[0] || me[1] !== twisted.me[1], `${twisted.me} -> ${me}`);
}

await page.screenshot({ path: `${out}/touch-${tier}.png` });
checkErrors(page);
await browser.close();
end();
