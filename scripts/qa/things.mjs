// bun scripts/qa/things.mjs [old-town|lille-by|nusantara-mini] [dir] [names]: everything in town one can use (`Thing.use`). One
// player clicks each, walks up and uses it, in every way it has; the other stands on the square and must hear of it. Then
// what stays as it was left (`stays`) is there for somebody who opens the game afterwards. A picture of each kind into
// `dir` (`.data/qa/things`). Medium tier. Needs a local server and Playwright (see lib.mjs).
import { mkdirSync } from "node:fs";
import { DISTRICTS, OLD_TOWN_THINGS } from "../../core/src/district.ts";
import { launch, openGame, ready, signUp, toTown, walkTile } from "./lib.mjs";

const where = process.argv[2] ?? "all";
const out = process.argv[3] ?? ".data/qa/things";
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failed++;
  if (!ok || detail) console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? ` ${detail}` : ""}`);
};
const only = process.argv[4];
const usable = [...OLD_TOWN_THINGS, ...DISTRICTS.flatMap((d) => d.things)].filter(
  (t) =>
    t.use &&
    (where === "all" || t.id.startsWith(`${where}.`)) &&
    (!only || only.split(",").some((n) => t.id.endsWith(n))),
);

const view = { viewport: { width: 1000, height: 700 } };
const [a, b, late] = await Promise.all(
  ["tha", "thb", "thc"].map((n) => signUp(n + Date.now().toString(36).slice(-5))),
);
const browser = await launch();
const [user, other] = await Promise.all([a, b].map((u) => openGame(browser, u, "medium", view)));
for (const page of [user, other]) {
  await ready(page);
  await toTown(page);
  await page.evaluate(() => {
    window.__used = [];
    window.__tm.conn().on("thingUsed", (u) => window.__used.push(u));
  });
}
const heard = (page, id) =>
  page.evaluate((id) => window.__used.filter((u) => u.thing === id).map((u) => u.way), id);
const say = (page) =>
  page.evaluate(() => window.__tm.hud.get().dialog ?? window.__tm.hud.get().thingLine?.text);

for (const thing of usable) {
  const middle = [thing.x + Math.floor(thing.w / 2), thing.y + thing.h - 1];
  await user.evaluate(() => window.__tm.hud.set({ dialog: null }));
  if (thing.is === "floor") {
    // One walks onto it, and uses what is underfoot.
    await walkTile(user, ...middle, 40_000);
    await user.waitForTimeout(300);
    await user.keyboard.press("e");
  } else await user.evaluate(([x, y]) => window.__tm.walkTo(x, y), middle);
  // Walked up to and used on arrival, as a click does.
  const got = await user
    .waitForFunction((id) => window.__used.some((u) => u.thing === id), thing.id, { timeout: 40_000 })
    .then(
      () => true,
      () => false,
    );
  if (!got) {
    const at = await user.evaluate(() => [
      window.__tm.self().x,
      window.__tm.self().y,
      window.__tm.self().state,
    ]);
    check(
      false,
      thing.id,
      JSON.stringify({ at, thing: [thing.x, thing.y, thing.w, thing.h], says: await say(user) }),
    );
    await user.screenshot({ path: `${out}/failed-${thing.id}.png` });
    continue;
  }
  const said = await say(user);
  // The rest of its ways, on E.
  for (let i = 1; i < thing.use.ways; i++) {
    await user.waitForTimeout(280);
    await user.evaluate(() => window.__tm.hud.set({ dialog: null }));
    await user.keyboard.press("e");
  }
  await user.waitForTimeout(350);
  await user.screenshot({ path: `${out}/${thing.id}.png` });
  const [mine, theirs] = [await heard(user, thing.id), await heard(other, thing.id)];
  check(
    mine.length >= thing.use.ways,
    `${thing.id}: every press goes out`,
    mine.length < thing.use.ways ? `${mine}` : "",
  );
  check(
    `${mine}` === `${theirs}`,
    `${thing.id}: the other hears the same`,
    `${mine}` === `${theirs}` ? "" : `${mine} | ${theirs}`,
  );
  check(!!said, `${thing.id}: says something`);
}

const stays = usable.filter((t) => t.use.stays);
if (stays.length) {
  const left = await user.evaluate(
    (ids) => ids.map((id) => window.__used.filter((u) => u.thing === id).at(-1)?.way),
    stays.map((t) => t.id),
  );
  const page = await openGame(browser, late, "medium", view);
  await ready(page);
  await toTown(page);
  await page.waitForTimeout(1500);
  const now = await page.evaluate(
    (ids) => ids.map((id) => window.__tm.wayNow(id)),
    stays.map((t) => t.id),
  );
  for (const [i, t] of stays.entries())
    check(now[i] === left[i], `${t.id}: as it was left`, now[i] === left[i] ? "" : `${now[i]} | ${left[i]}`);
  check(
    page.errors.length === 0,
    "no errors for somebody who comes later",
    page.errors.slice(0, 3).join("\n"),
  );
}
for (const [who, page] of [
  ["user", user],
  ["other", other],
])
  check(page.errors.length === 0, `no errors on the ${who}'s page`, page.errors.slice(0, 5).join("\n"));
console.log(`${usable.length} things, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
