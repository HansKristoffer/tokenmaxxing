// bun scripts/qa/bikes.mjs [bycykel|motor]: two players on two wheels. One takes a bycykel from the rack on the square,
// the other hops on behind, and they ride down the lanes and out through Østerport, where no car goes; then the garage's
// motorcycles, each bought, brought and opened up: the wheelie, the lean, the rider's own eyes, from above and on Low.
// Screenshots into `.data/qa/bikes`. Needs a local server and Playwright (see lib.mjs).
import {
  atTheWheel,
  check,
  checkErrors,
  client,
  driving,
  end,
  launch,
  openGame,
  outDir,
  ready,
  signUp,
  toTown,
  walkTile,
} from "./lib.mjs";
import { qaAdminToken } from "./server.mjs";

const half = process.argv[2];
const out = outDir("bikes");
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
/** The garage's door, where one buys. */
const GARAGE = [-5, 31];

const browser = await launch();
const view = { viewport: { width: 1180, height: 760 } };
const [ada, bo] = [await signUp("ada"), await signUp("bo")];
const [a, b] = await Promise.all([ada, bo].map((u) => openGame(browser, u, "medium", view)));
await Promise.all([a, b].map(ready));
await Promise.all([a, b].map(toTown));

const prompts = (page) => page.evaluate(() => window.__tm.hud.get().prompts.map((p) => `${p.key} ${p.text}`));
const until = (page, mode, ms = 8_000) =>
  page.waitForFunction((mode) => window.__drive.hud.get().mode === mode, mode, { timeout: ms });
const camera = (view, distance) =>
  a.evaluate(([view, distance]) => window.__drive.setCamera(view, distance), [view, distance]);
const says = async (page, what) => {
  await page
    .waitForFunction((what) => window.__tm.hud.get().prompts.some((p) => p.text.startsWith(what)), what, {
      timeout: 5_000,
    })
    .catch(() => {});
  const all = await prompts(page);
  check(
    `offered: ${what}`,
    all.some((p) => p.includes(what)),
    JSON.stringify(all),
  );
};

/** From the square through the lanes and the gate, two on one bycykel. */
async function bycykel() {
  const rack = await a.evaluate(() =>
    [...window.__drive.live.cars.values()]
      .filter((c) => c.car.kind === "town" && c.x > 0 && c.x < 8 && c.y > 10 && c.y < 16)
      .map((c) => ({ id: c.car.id, model: c.model.id, x: c.x, y: c.y })),
  );
  check(
    "a rack of bycykler stands on the square",
    rack.length > 1 && rack.every((c) => c.model === "bycykel"),
  );
  const bybiler = await a.evaluate(
    () => [...window.__drive.live.cars.values()].filter((c) => c.car.kind === "town" && !c.model.dial).length,
  );
  check("and one Bybil is left in town", bybiler === 1, bybiler);
  const last = rack.at(-1);
  const [x, y] = [Math.floor(last.x), Math.floor(last.y)];
  await walkTile(a, x + 1, y - 2);
  await a.waitForTimeout(2_500);
  await shot(a, "1-rack");
  // Bikes stand in nobody's way.
  check("one walks past a parked one", await walkTile(a, x, y, 6_000));
  await walkTile(a, x + 1, y, 6_000);
  await says(a, "Get on the");
  await a.keyboard.press("f");
  await until(a, "driver");
  await walkTile(b, x + 1, y);
  await says(b, "Hop on behind");
  await b.keyboard.press("f");
  await until(b, "passenger");
  await a.waitForTimeout(1_500);
  await shot(a, "2-two-on-it");

  const { goTo, stop, hold } = atTheWheel(a);
  // Along the bottom of the square and up its side, clear of what the season has put out.
  check(
    "over the square",
    await goTo(
      [
        [6, 13.8],
        [15, 14.4],
        [18.3, 12],
        [19, 9],
      ],
      5,
      30_000,
      1.2,
    ),
  );
  await shot(a, "3-square");
  check("down the lane", await goTo([[28, 8.9]], 9, 20_000, 1.5));
  await shot(a, "4-lane");
  const { hud, car } = await driving(a);
  check(
    "at a bycykel's pace",
    hud.kmh > 10 && hud.kmh < 30,
    `${hud.kmh} km/h, ${car.speed.toFixed(1)} tiles/s`,
  );
  await camera("behind", 1);
  await a.waitForTimeout(700);
  await shot(a, "5-far");
  await camera("behind", 2);
  await a.waitForTimeout(700);
  await shot(a, "6-eyes");
  await camera("behind", 0);
  check(
    "between the posts of Østerport",
    await goTo(
      [
        [36, 8.5],
        [41, 8.5],
      ],
      5,
      20_000,
      1.2,
    ),
  );
  await shot(a, "7-through-the-gate");
  await stop();
  await camera("above", 0);
  await a.waitForTimeout(1_200);
  await shot(a, "8-from-above");
  await a.evaluate(() => window.__tm.graphics.setChoice("low"));
  await a.waitForTimeout(2_000);
  await hold("w", "d");
  await a.waitForTimeout(700);
  await shot(a, "9-low");
  await stop();
  await a.evaluate(() => window.__tm.graphics.setChoice("medium"));
  await camera("behind", 0);
  await a.waitForTimeout(1_500);
  for (const page of [b, a]) {
    await page.keyboard.press("f");
    await until(page, "none");
  }
  await a.waitForTimeout(800);
  await shot(a, "10-off");
}

/** The three one buys, each opened up on Coast Road. */
async function motor() {
  const admin = client.town.getOrCreate(["main"], { params: { admin: qaAdminToken() } });
  await admin.adminSetCoins(ada.userId, 20_000);
  check("to the garage", await walkTile(a, ...GARAGE, 60_000));
  await a.evaluate(() => window.__tm.hud.set({ panel: { kind: "garage", tab: "showroom" } }));
  await a.waitForTimeout(1_500);
  const garage = a.locator(".modal.garage");
  check("no bycykel is for sale", !/Republic/.test(await garage.innerText()));
  for (const name of ["Maxxi", "Commando", "R1"]) {
    await garage.locator(".range button", { hasText: name }).click();
    await a.waitForTimeout(1_800);
    await shot(a, `11-garage-${name.toLowerCase()}`);
  }
  await a.evaluate(() => window.__tm.hud.set({ panel: null }));
  const mine = client.town.getOrCreate(["main"], { params: { token: ada.token } });
  const { goTo, stop, hold } = atTheWheel(a);
  await walkTile(b, 2, 34, 60_000);
  for (const id of ["maxxi", "commando", "r1"]) {
    await mine.buy(`car.${id}`);
    await a.evaluate((id) => window.__drive.takeCar(id, id === "maxxi" ? 6 : id === "r1" ? 1 : 4), id);
    await until(a, "driver");
    await a.waitForTimeout(1_200);
    await shot(a, `12-${id}`);
    await shot(b, `12-${id}-seen`);
    check(`the ${id} comes off the forecourt`, await goTo([[-4.5, 36.4]], 5, 15_000, 1.6));
    await goTo([[1, 36.8]], 3, 10_000, 1.5);
    await stop();
    await hold("w");
    await a.waitForTimeout(450);
    const { car } = await driving(a);
    await shot(a, `13-${id}-off`);
    await shot(b, `13-${id}-off-seen`);
    await a.waitForTimeout(900);
    await hold("w", "a");
    await a.waitForTimeout(260);
    const leant = (await driving(a)).car;
    await shot(a, `14-${id}-leans`);
    check(
      `the ${id} leans into it`,
      leant.lean < -0.1,
      `${leant.lean.toFixed(2)} rad at ${leant.speed.toFixed(1)} tiles/s, off at ${car.speed.toFixed(1)}`,
    );
    await camera("behind", 2);
    await hold("w");
    await a.waitForTimeout(500);
    await shot(a, `15-${id}-eyes`);
    await camera("behind", 0);
    await stop();
    await a.waitForTimeout(500);
    await a.keyboard.press("f");
    await until(a, "none");
    await a.waitForTimeout(700);
    await shot(a, `16-${id}-parked`);
    await walkTile(a, ...GARAGE, 30_000);
  }
}

try {
  if (half !== "motor") await bycykel();
  if (half !== "bycykel") await motor();
  for (const page of [a, b]) checkErrors(page);
} finally {
  await browser.close();
}
end();
