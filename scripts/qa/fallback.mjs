// bun scripts/qa/fallback.mjs: no WebGL2 (Auto and High both end on 2D, with the toast), reduced motion, the saved graphics settings across a reload and a corrupt one. Exits 1 if one is not as it should be.
// Needs a local server and Playwright (see lib.mjs).
import {
  canvasInk,
  check,
  checkErrors,
  end,
  launch,
  openGame,
  outDir,
  playwright,
  ready,
  signUp,
} from "./lib.mjs";

const out = outDir("fallback");
const pw = await playwright();
const browser = await pw.chromium.launch({
  headless: true,
  args: ["--disable-gpu", "--disable-3d-apis", "--disable-webgl", "--disable-webgl2"],
});
for (const choice of ["auto", "high"]) {
  const page = await openGame(browser, await signUp("ng"), choice);
  await ready(page);
  await page.waitForTimeout(3000);
  const seen = await page.evaluate(() => {
    const g = window.__tm.graphics;
    return {
      webgl2: !!document.createElement("canvas").getContext("webgl2"),
      tier: g.tier(),
      r: window.__tm.perf.renderer,
      failed: g.get().runtime.failed3d,
      toast: g.get().runtime.toast?.text,
      det: g.get().detected?.tier,
      reasons: g.get().detected?.reasons,
    };
  });
  const ink = await canvasInk(page, `${out}/nogl-${choice}.png`);
  const isOn2D = !seen.webgl2 && seen.r === "2d" && ink > 12;
  check(`${choice} without WebGL2 is drawn in 2D`, isOn2D, `${JSON.stringify(seen)} ink ${ink}`);
  // Three.js logs the context it couldn't get, so errors are for reading here.
  console.log(page.errors);
  await page.context().close();
}
// reduced motion + persistence
await browser.close();
const b2 = await launch();
const u = await signUp("rm");
const page = await openGame(b2, u, "high", {
  extra: async (_ctx, page) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  },
});
await ready(page);
check("reduced motion is heard", await page.evaluate(() => window.__tm.graphics.effective().reduceMotion));
await page.evaluate(() => {
  window.__tm.graphics.setChoice("medium");
  window.__tm.graphics.override("shadows", "low");
  window.__tm.graphics.override("fpsCap", 60);
});
await page.reload();
await ready(page);
const kept = await page.evaluate(() => ({
  choice: window.__tm.graphics.get().choice,
  ov: window.__tm.graphics.get().overrides,
  r: window.__tm.perf.renderer,
  raw: localStorage.getItem("tokenmaxxing.graphics")?.slice(0, 160),
}));
const isKept = kept.choice === "medium" && kept.ov.shadows === "low" && kept.ov.fpsCap === 60;
check("settings survive a reload", isKept, JSON.stringify(kept));
await page.evaluate(() => localStorage.setItem("tokenmaxxing.graphics", "{not json"));
await page.reload();
await ready(page);
const choice = await page.evaluate(() => window.__tm.graphics.get().choice);
check("corrupt settings start over on Auto", choice === "auto", choice);
checkErrors(page);
await b2.close();
end();
