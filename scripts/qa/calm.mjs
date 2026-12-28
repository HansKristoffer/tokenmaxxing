// bun scripts/qa/calm.mjs [tier]: the calm HUD. The boxes are a line each and open when pointed at, a click on a box's name
// or on the strip's pin keeps it open (with the mouse and the keyboard, through a room and a reload), Enter opens the chat
// and Esc leaves the town alone again, the V on the screen swaps the view, and "Everything" brings the whole HUD back.
// Exits 1 on what is not as it should be.
import { pretendLock } from "./fps-lib.mjs";
import { check, checkErrors, end, enter, launch, openGame, outDir, ready, signUp, toTown } from "./lib.mjs";

const tier = process.argv[2] ?? "medium";
const out = outDir("calm");
const browser = await launch();
const page = await openGame(browser, await signUp("cm"), tier, {
  viewport: { width: 1280, height: 800 },
  extra: pretendLock,
});
await ready(page);
await toTown(page);
await page.waitForTimeout(1200);
const high = (css) =>
  page.evaluate((c) => document.querySelector(c)?.getBoundingClientRect().height ?? 0, css);
const shows = (css) => page.locator(css).first().isVisible();
/** Whether the middle of it is there to be clicked: not cut off, folded away or under something. */
const reachable = (css) =>
  page.evaluate((c) => {
    const el = document.querySelector(c);
    const r = el?.getBoundingClientRect();
    return !!r?.width && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }, css);
const pressed = (css) => page.locator(css).getAttribute("aria-pressed");
const panel = () => page.evaluate(() => window.__tm.hud.get().panel?.kind ?? null);
const typingIn = () => page.evaluate(() => document.activeElement?.tagName === "INPUT");
/** The pointer over the town, off every box. */
const away = async () => {
  await page.mouse.move(600, 420);
  await page.waitForTimeout(150);
};
/** Clicks each, from off the boxes: the one just clicked may be open over the next. */
const clickEach = async (names) => {
  for (const name of names) {
    await away();
    await page.click(name);
  }
};
const behind = () => page.evaluate(() => window.__tm.hud.get().followView);

check(
  "it is calm to begin with",
  (await page.evaluate(() => document.documentElement.dataset.hud)) === "calm",
);
check("the board is a line", (await high(".miniboard")) < 30, `${await high(".miniboard")} px`);
await page.screenshot({ path: `${out}/${tier}-calm.png` });
const games = await page.locator(".corner > .games-box:not(.fps-box, .rooms-box)").boundingBox();
await page.hover(".miniboard .plaque");
await page.waitForTimeout(200);
check("pointed at, it opens", await reachable(".miniboard ol"));
const after = await page.locator(".corner > .games-box:not(.fps-box, .rooms-box)").boundingBox();
check("and moves nothing under it", games.y === after.y);
await page.screenshot({ path: `${out}/${tier}-open.png` });
check("the bag is put away", !(await shows('.stats-chip [title="Bag"]')));
await page.hover(".stats-chip .hero");
check("and out when the strip is pointed at", await shows('.stats-chip [title="Bag"]'));
await away();

const TODAY = ".miniboard .plaque";
const STRIP = '.stats-chip [aria-label="Pin stats"]';
const BAG = '.stats-chip [title="Bag"]';
check("the pointer gone, the box folds", !(await reachable(".miniboard ol")));
await page.click(TODAY);
await away();
check("a click on its name keeps it open", (await reachable(".miniboard ol")) && (await panel()) === null);
check("and says so", (await pressed(TODAY)) === "true" && (await shows(".miniboard .hud-pin")));
const names = await page.locator(".corner > section").evaluateAll((boxes) =>
  boxes.map((box) => {
    const r = box.querySelector(".plaque").getBoundingClientRect();
    return box.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }),
);
check("the names under it can be reached", names.length > 1 && names.every(Boolean), names.join());
await page.hover(".fps-box .plaque");
await page.waitForTimeout(150);
check("another one still opens when pointed at", await reachable(".fps-box .corner-body"));
await page.screenshot({ path: `${out}/${tier}-pinned.png` });

await away();
await page.keyboard.press("Space");
await page.waitForTimeout(150);
check("after the click Space jumps", await page.evaluate(() => window.__tm.self().jump !== null));
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
check("and Enter is the chat's", (await typingIn()) && (await pressed(TODAY)) === "true");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

await page.click(".miniboard .corner-page");
check("its page is a row in it", (await panel()) === "leaderboard");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

await page.hover(".stats-chip .hero");
await page.click(STRIP);
await away();
check("the strip's pin keeps the bag out", (await reachable(BAG)) && (await pressed(STRIP)) === "true");
await page.click(BAG);
check("which still opens", (await panel()) === "bag");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

if ((await enter(page, "I")) === "inn")
  check("another room leaves them as they are", (await reachable(".miniboard ol")) && (await reachable(BAG)));
else check("the way into the Tavern", false);
await page.reload();
await ready(page);
await away();
check("and so does a reload", (await reachable(".miniboard ol")) && (await reachable(BAG)));
await toTown(page);

await page.evaluate(() =>
  window.__tm.hud.set({ royale: { phase: "soon", by: "qa", startsAt: Date.now() + 60_000, alive: 0 } }),
);
await page.waitForTimeout(200);
check(
  "a call to a Battle Royale is up whole, over no name",
  (await reachable(".fps-box.calling .corner-body")) &&
    (await reachable(".corner > .calling + section .plaque")),
);
await page.screenshot({ path: `${out}/${tier}-calling.png` });
await page.evaluate(() => window.__tm.hud.set({ royale: null }));

// All of them, in the shortest window that still has the corner.
const PINS = [".fps-box", ".corner > .games-box:not(.fps-box, .rooms-box)", ".rooms-box", ".raid-box"].map(
  (box) => `${box} .plaque`,
);
const there = [];
for (const name of PINS) if (await page.locator(name).count()) there.push(name);
await clickEach(there);
await page.setViewportSize({ width: 1280, height: 520 });
await away();
const crowded = () => page.locator(".corner.crowded").count();
const whole = () =>
  page
    .locator(".corner-body")
    .evaluateAll((all) =>
      all.every((body) => body.clientHeight > 0 && body.scrollHeight <= body.clientHeight),
    );
check(
  "all of them open in a short window scroll as one, none cut short",
  (await crowded()) && (await whole()),
);
await page.screenshot({ path: `${out}/${tier}-short.png` });
const last = there.at(-1);
await page.locator(last).scrollIntoViewIfNeeded();
check("down to the last name", await reachable(last));
await clickEach([last]);
await away();
await page.hover(last);
await page.waitForTimeout(150);
const body = last.replace(".plaque", ".corner-body");
check("and one that is not pinned opens in sight there", (await reachable(body)) && (await crowded()));
const { bottom, edge } = await page.evaluate((c) => {
  const box = document.querySelector(c);
  return {
    bottom: box.getBoundingClientRect().bottom,
    edge: box.closest(".corner").getBoundingClientRect().bottom,
  };
}, body);
check("all of it", bottom <= edge + 1, `${bottom} of ${edge}`);
await page.click(last);

await page.setViewportSize({ width: 600, height: 800 });
await page.click('.tray [aria-label="Scores and games"]');
await page.waitForTimeout(300);
check("a small screen has the tray, and no pins", (await page.locator(".hud-pin").count()) === 0);
await page.click(TODAY);
check("where a name opens its page", (await panel()) === "leaderboard");
await page.keyboard.press("Escape");
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);
await clickEach(there);

// With the keyboard: from the box's name, and in the strip from the coins on to the pin.
await page.click(TODAY);
await away();
check("a second click lets it fold", !(await reachable(".miniboard ol")));
await page.keyboard.press("Tab");
await page.focus(TODAY);
await page.waitForTimeout(150);
check("the keyboard on it opens it", (await reachable(".miniboard ol")) && !(await crowded()));
const hop = await page.evaluate(() => window.__tm.self().jump);
await page.keyboard.press("Space");
check("Space pins it", (await pressed(TODAY)) === "true");
await page.keyboard.press("Enter");
check("Enter lets it go", (await pressed(TODAY)) === "false" && !(await typingIn()));
check("and nobody jumped", (await page.evaluate(() => window.__tm.self().jump)) === hop);
await page.focus(".miniboard .corner-page");
await page.keyboard.press("Enter");
check("Enter on a page link opens the page", (await panel()) === "leaderboard" && !(await typingIn()));
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.focus('.stats-chip [title="Wallet"]');
for (let i = 0; i < 12 && !(await page.evaluate((c) => document.activeElement?.matches(c), STRIP)); i++)
  await page.keyboard.press("Tab");
await page.keyboard.press("Enter");
check("Tab comes to the strip's pin, and Enter turns it", (await pressed(STRIP)) === "false");
await page.evaluate(() => document.activeElement.blur());
await away();
check("the strip folds again", !(await shows(BAG)));

check("the chat has no box", !(await shows(".chat")) && (await shows(".chat-dock.quiet")));
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
check("Enter opens it to type in", await typingIn());
await page.keyboard.type("calm wasd", { delay: 15 });
await page.keyboard.press("Enter");
await page.waitForTimeout(900);
check(
  "what is typed is said",
  (await page.evaluate(() => window.__tm.hud.get().chat.at(-1)?.text)) === "calm wasd",
);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
check("Esc puts it away", !(await shows(".chat")));
check("and leaves the line on the town", (await page.locator(".said").textContent()).includes("calm wasd"));

if (tier !== "low") {
  await page.click(".view-key:has-text('GTA mode')");
  await page.waitForTimeout(900);
  check("the V on the screen goes behind", await behind());
  check(
    "the round map takes over",
    (await shows(".drive-hud.walking .drive-round")) && !(await shows(".minimap")),
  );
  await page.screenshot({ path: `${out}/${tier}-behind.png` });
  await page.keyboard.press("v");
  await page.waitForTimeout(600);
  check("V goes back", !(await behind()) && (await shows(".minimap")));
}

await page.evaluate(() => window.__tm.hud.set({ panel: { kind: "graphics" } }));
await page.getByRole("button", { name: "Everything", exact: true }).click();
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.evaluate(() => window.__tm.hud.set({ panel: null }));
check("Everything brings it all back", (await high(".miniboard")) > 40 && (await shows(".chat")));
await page.screenshot({ path: `${out}/${tier}-all.png` });
checkErrors(page);
await browser.close();
end();
