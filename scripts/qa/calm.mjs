// bun scripts/qa/calm.mjs [tier]: the calm HUD. The boxes are a line each and open when pointed at, Enter opens the chat
// and Esc leaves the town alone again, the V on the screen swaps the view, and "Everything" brings the whole HUD back.
// Exits 1 on what is not as it should be.
import { pretendLock } from "./fps-lib.mjs";
import { check, checkErrors, end, launch, openGame, outDir, ready, signUp, toTown } from "./lib.mjs";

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
check("pointed at, it opens", (await high(".miniboard")) > 40 && (await shows(".miniboard ol")));
const after = await page.locator(".corner > .games-box:not(.fps-box, .rooms-box)").boundingBox();
check("and moves nothing under it", games.y === after.y);
await page.screenshot({ path: `${out}/${tier}-open.png` });
check("the bag is put away", !(await shows('.stats-chip [title="Bag"]')));
await page.hover(".stats-chip .hero");
check("and out when the strip is pointed at", await shows('.stats-chip [title="Bag"]'));
await page.mouse.move(600, 420);

check("the chat has no box", !(await shows(".chat")) && (await shows(".chat-dock.quiet")));
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
check("Enter opens it to type in", await page.evaluate(() => document.activeElement?.tagName === "INPUT"));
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
