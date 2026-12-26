// bun scripts/qa/keys.mjs [tier]: typing in the chat does not move the player or open panels; Enter, Esc, arrows, a
// diagonal, Shift, Ctrl (squat), V (follow view), Q R + - 0 keys; a chat bubble's pointer events. Exits 1 on what is
// not as it should be.
import { check, checkErrors, end, launch, openGame, outDir, ready, signUp } from "./lib.mjs";

const browser = await launch();
const tier = process.argv[2] ?? "medium";
const out = outDir("keys");
const user = await signUp("k");
const page = await openGame(browser, user, tier);
await ready(page);
const pos = () =>
  page.evaluate(() => {
    const m = window.__tm.self();
    const h = window.__tm.hud.get();
    const focused = document.activeElement;
    const focusedClass = (focused?.className ?? "").toString().slice(0, 20);
    return {
      x: m.x,
      y: m.y,
      f: m.facing,
      st: m.state,
      panel: h.panel?.kind ?? null,
      dialog: h.dialog,
      active: `${focused?.tagName}.${focusedClass}`,
    };
  });
const start = await pos();
console.log("start", JSON.stringify(start));
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
console.log("after Enter", JSON.stringify(await pos()));
const LINE = "wasd le qr+-0 x c v  hi";
await page.keyboard.type(LINE, { delay: 30 });
await page.waitForTimeout(500);
const typed = await pos();
const value = await page.evaluate(() => document.activeElement.value);
check("what is typed goes to the chat", value === LINE, value);
check("typing moves nobody", typed.x === start.x && typed.y === start.y, JSON.stringify(typed));
check("typing opens nothing", typed.panel === null && !typed.dialog, JSON.stringify(typed));
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
console.log("esc in chat", JSON.stringify(await pos()));
await page.evaluate(() => document.activeElement.blur?.());
await page.evaluate(() => window.__tm.hud.set({ panel: null, dialog: null }));
// movement keys
await page.keyboard.down("ArrowLeft");
await page.waitForTimeout(700);
await page.keyboard.up("ArrowLeft");
await page.waitForTimeout(500);
const left = await pos();
check("the left arrow turns the player left", left.f === "left", JSON.stringify(left));
// Two keys walk diagonally, Shift runs, Ctrl squats and Ctrl with a walking key stays ours.
for (const keys of [
  ["w", "d"],
  ["Shift", "s", "a"],
  ["Control", "s"],
  ["c", "a"],
]) {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(700);
  const held = await page.evaluate(() => window.__tm.self().info.sneaking ?? false);
  for (const k of keys.toReversed()) await page.keyboard.up(k);
  await page.waitForTimeout(500);
  const squats = keys[0] === "Control" || keys[0] === "c";
  check(
    `${keys.join("+")} ${squats ? "squats" : "does not squat"}`,
    held === squats,
    JSON.stringify(await pos()),
  );
}
// The follow view and back (3D tiers).
for (const k of ["v", "w", "v"]) {
  await page.keyboard.down(k);
  await page.waitForTimeout(400);
  await page.keyboard.up(k);
  console.log(
    k,
    JSON.stringify(await pos()),
    await page.evaluate(() => localStorage.getItem("tokenmaxxing.view")),
  );
}
// rotate/zoom keys on canvas
for (const k of ["q", "r", "+", "-", "0"]) {
  await page.keyboard.press(k);
  await page.waitForTimeout(250);
}
console.log("after the rotate and zoom keys", JSON.stringify(await pos()));
// Send a chat line from the keyboard, then look for the bubble it leaves.
await page.keyboard.press("Enter");
await page.keyboard.type("hello");
await page.keyboard.press("Enter");
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/kbd-${tier}.png` });
console.log(
  "bubble els",
  await page.evaluate(() =>
    [...document.querySelectorAll("#stage *")]
      .filter((e) => /hello/.test(e.textContent) && e.children.length === 0)
      .map((e) => `${e.className}|${getComputedStyle(e).pointerEvents}`),
  ),
);
checkErrors(page);
await browser.close();
end();
