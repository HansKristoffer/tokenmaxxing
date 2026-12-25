// bun scripts/qa/clicks.mjs [tier]: clicking a company's sign opens its card; clicking another player opens theirs. Exits 1 if not.
// Needs a local server and Playwright (see lib.mjs).
import { check, checkErrors, end, launch, openGame, ready, room, signUp, toTown } from "./lib.mjs";

const browser = await launch();
const tier = process.argv[2] ?? "high";
const founder = await signUp("ca", 8_000_000, true);
const a = await openGame(browser, founder, tier, {
  viewport: { width: 1500, height: 900 },
});
const visitor = await signUp("cb");
const b = await openGame(browser, visitor, tier);
await ready(a);
await ready(b);
await toTown(a);
await toTown(b);
await a.waitForTimeout(2000);
const me = await a.evaluate(() => {
  const m = window.__tm.self();
  return [m.x, m.y];
});
console.log(
  "a at",
  me,
  await room(a),
  "b at",
  await b.evaluate(() => {
    const m = window.__tm.self();
    return [m.x, m.y];
  }),
);
const links = await a.evaluate(() =>
  [...document.querySelectorAll("#labels3d .r3-sign.link")].map((e) => {
    const r = e.getBoundingClientRect();
    return {
      t: e.textContent,
      x: r.x + r.width / 2,
      y: r.y + r.height / 2,
      top: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e,
    };
  }),
);
console.log("link signs", links.length, JSON.stringify(links.slice(0, 3)));
const vis = links.find((l) => l.top && l.x > 0 && l.y > 0);
if (vis) {
  await a.mouse.click(vis.x, vis.y);
  await a.waitForTimeout(500);
  const kind = await a.evaluate(() => window.__tm.hud.get().panel?.kind);
  check("clicking a sign opens the company's card", kind === "companyCard", kind);
  await a.evaluate(() => window.__tm.hud.set({ panel: null }));
}
await b.evaluate(([x, y]) => window.__tm.walkTo(x, y), [me[0] + 2, me[1]]);
await b
  .waitForFunction(
    ([x, y]) => {
      const m = window.__tm.self();
      return m.x === x && m.y === y;
    },
    [me[0] + 2, me[1]],
    { timeout: 60000 },
  )
  .catch(() => console.log("b did not arrive"));
await a.waitForTimeout(1500);
// click on b's avatar
const bid = await b.evaluate(() => window.__tm.world.selfId);
const s = await a.evaluate((id) => {
  const av = window.__tm.world.avatars.get(id);
  if (!av) return null;
  return window.__r3d.screenOf(av.x, av.y, 0.7);
}, bid);
check("the other player is on screen", !!s, s);
if (s) {
  await a.mouse.click(s[0], s[1]);
  await a.waitForTimeout(500);
  const panel = await a.evaluate(() => window.__tm.hud.get().panel);
  const isTheirs = panel?.kind === "card" && panel.userId === bid;
  check("clicking the other player opens their card", isTheirs, JSON.stringify(panel));
}
checkErrors(a);
checkErrors(b);
await browser.close();
end();
