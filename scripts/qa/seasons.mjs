// bun scripts/qa/seasons.mjs [tier]: screenshots of the town in each season (`?season=`), by day, in clear weather, stood
// near a tree. OUT=dir saves them (default /tmp/seasons). Needs a local server and Playwright (see lib.mjs).
import { mkdirSync } from "node:fs";
import { launch, openGame, ready, reopen, signUp, toTown, walkTile } from "./lib.mjs";

const tier = process.argv[2] ?? "high";
const out = process.env.OUT ?? "/tmp/seasons";
mkdirSync(out, { recursive: true });
const browser = await launch();
const user = await signUp("s");
const page = await openGame(browser, user, tier, { viewport: { width: 1100, height: 700 } });
await ready(page);
for (const season of (process.env.SEASONS ?? "summer,spring,autumn,11-15,winter").split(",")) {
  await reopen(page, `?sky=2026-10-26T13:30&weather=clear&season=${season}`);
  await toTown(page);
  // Next to the tree nearest the square's middle.
  const spot = await page.evaluate(() => {
    const m = window.__tm.world.map;
    let best = null;
    for (let y = m.y0; y < m.y0 + m.height; y++) {
      for (let x = m.x0; x < m.x0 + m.width; x++) {
        const isTree = m.at(x, y) === "T";
        const standsBelow = m.at(x, y + 1) !== "T" && m.kind(x, y + 1).walk !== false;
        if (!isTree || !standsBelow) continue;

        // (14, 6) is the middle of the square.
        const d = Math.hypot(x - 14, y - 6);
        if (!best || d < best.d) best = { x, y: y + 1, d };
      }
    }
    return best;
  });
  if (spot) await walkTile(page, spot.x, spot.y);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${tier}-${season}.png` });
  console.log(`${out}/${tier}-${season}.png`, page.errors.slice(-3));
}
await browser.close();
