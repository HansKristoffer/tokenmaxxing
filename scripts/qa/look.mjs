// bun scripts/qa/look.mjs: looking about with the mouse in the view from behind, without a click. On a page just opened
// the free pointer turns the view; the first step catches it; Escape frees it, and walking on takes it back; in a car as
// on foot; and in a window that never gives it away the pointer does it all. The mouse is only pretended to be caught
// (`pretendLock`): a real one would be the owner's. Exits 1 on what is not as it should be.
import { pretendLock } from "./fps-lib.mjs";
import { check, checkErrors, end, launch, openGame, ready, signUp, toTown, walkTile } from "./lib.mjs";

const never = (ctx) =>
  ctx.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("never"));
  });
const behind = (extra) => async (ctx) => {
  await extra(ctx);
  await ctx.addInitScript(() => localStorage.setItem("tokenmaxxing.view", "follow"));
};
const browser = await launch();
const opened = async (name, extra) => {
  const page = await openGame(browser, await signUp(name), "medium", {
    viewport: { width: 1200, height: 750 },
    extra: behind(extra),
  });
  await ready(page);
  await toTown(page);
  await page.waitForTimeout(1500);
  return page;
};
const yaw = (page) => page.evaluate(() => window.__tm.viewHooks.freeYaw());
const look = (page) => page.evaluate(() => window.__tm.hud.get().mouseLook);
/** How far the view turns, radians, while `move` goes on. */
const turned = async (page, move) => {
  const before = await yaw(page);
  await move();
  await page.waitForTimeout(250);
  const d = (await yaw(page)) - before;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
};
/** The free pointer, moved over the picture; and the caught one, which only says how far it was pushed. */
const slide = (page) => async () => {
  await page.mouse.move(500, 300);
  await page.mouse.move(700, 310, { steps: 8 });
};
const push = (page) => () =>
  page.evaluate(() => {
    for (let i = 0; i < 8; i++) window.dispatchEvent(new MouseEvent("mousemove", { movementX: 25 }));
  });
const step = async (page, key = "w") => {
  await page.keyboard.down(key);
  await page.waitForTimeout(350);
  await page.keyboard.up(key);
  await page.waitForTimeout(250);
};

const page = await opened("lm", pretendLock);
check(
  "nothing asks for a click",
  (await look(page)) === null && !(await page.locator(".look-line").isVisible()),
);
check("the free pointer turns the view", (await turned(page, slide(page))) > 0.1);
await step(page);
check("the first step catches the mouse", (await look(page)) === "caught");
check("and it turns the view", (await turned(page, push(page))) > 0.1);
const tile = () => page.evaluate(() => [window.__tm.self().x, window.__tm.self().y].join());
const stood = await tile();
await page.mouse.click(300, 600);
await page.waitForTimeout(900);
check(
  "a click then neither frees it nor walks off",
  (await look(page)) === "caught" && (await tile()) === stood,
);
await page.keyboard.press("m");
await page.waitForTimeout(300);
check("the map has a pointer", (await look(page)) !== "caught");
await page.keyboard.press("m");
await page.waitForTimeout(400);
check("and the view has it back after", (await look(page)) === "caught");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
check("Escape frees it", (await look(page)) === "freed" && (await page.locator(".look-line").isVisible()));
check("for a pointer that turns nothing", (await turned(page, slide(page))) < 0.02);
await step(page, "a");
check("walking on takes it back, with no click", (await look(page)) === "caught");

await walkTile(page, 40, 11, 40_000);
await page.waitForTimeout(700);
await page.keyboard.press("Escape");
await page.keyboard.press("f");
await page.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8000 });
await step(page);
check("driving off does too", (await look(page)) === "caught");
checkErrors(page);

const other = await opened("ln", never);
await step(other);
check("a window that never gives it says nothing of it", (await look(other)) === null);
check("the pointer still turns the view", (await turned(other, slide(other))) > 0.1);
await other.mouse.move(1195, 400, { steps: 4 });
check(
  "and goes on at the side of the picture",
  (await turned(other, () => other.waitForTimeout(500))) > 0.15,
);
checkErrors(other);
await browser.close();
end();
