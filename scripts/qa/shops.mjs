// bun scripts/qa/shops.mjs [tier]: in each shop, clicks every shelf that is on the canvas (not under the HUD) and expects the buy card. Exits 1 if one does not open it.
import { check, checkErrors, end, enter, launch, openGame, outDir, ready, signUp } from "./lib.mjs";

const browser = await launch();
const tier = process.argv[2] ?? "high";
const out = outDir("shops");
const user = await signUp("sh", 400_000);
const page = await openGame(browser, user, tier);
await ready(page);
const state = () =>
  page.evaluate(() => ({
    card: !document.getElementById("shopcard")?.hidden,
    panel: window.__tm.hud.get().panel?.kind ?? null,
    name: document.querySelector("#shopcard .shop-name .n")?.textContent,
  }));
await enter(page, "x");
// The market hall and the gun shop have no shelves.
for (const door of ["ƒ", "Ç", "Ð", "ð", "Ñ"]) {
  const r = await enter(page, door);
  check(`door ${door} leads to a shop`, r?.startsWith("shop-"), r ?? "");
  const disp = await page.evaluate(() => {
    const R = window.__r3d;
    const s = R?.stage?.view.shop;
    return s
      ? s.displays.map((d) => ({ id: d.item.id, tile: d.tile, screen: R.shelfScreen(d.item.id)?.at }))
      : null;
  });
  console.log("displays", disp?.length);
  let bad = 0;
  let covered = 0;
  let tried = 0;
  for (const d of disp ?? []) {
    await page.evaluate(() => {
      window.__tm.hud.set({ panel: null, dialog: null });
      document.querySelector("#shopcard .x")?.click();
    });
    // openGame's default viewport, 1280 x 800.
    const onScreen =
      d.screen && d.screen[0] >= 0 && d.screen[0] <= 1280 && d.screen[1] >= 0 && d.screen[1] <= 800;
    if (!onScreen) continue;
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, d.screen);
    if (top !== "CANVAS") {
      covered++;
      continue;
    }
    tried++;
    await page.mouse.click(d.screen[0], d.screen[1]);
    await page.waitForTimeout(350);
    const s = await state();
    if (!s.card) {
      bad++;
      console.log("  click no card", d.id, JSON.stringify(s), d.screen.map(Math.round));
    }
  }
  check(
    "every shelf clicked opens its card",
    bad === 0,
    `tried ${tried}, covered by hud ${covered}, failed ${bad}`,
  );
  await page.evaluate(() => {
    document.querySelector("#shopcard .x")?.click();
  });
  await page.screenshot({ path: `${out}/shop-${tier}-${r}.png` });
  await enter(page, "x");
}
checkErrors(page);
await browser.close();
end();
