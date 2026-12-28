// bun scripts/qa/race.mjs [course]: a street race between two players, one on Medium and one on Low, with a third who
// bets on it: called and entered in the panel, the grid and its lights, driven to the flag by the driver that tries surprises out, the
// winnings and the book. `limits` is the course that grows with the town: companies move in first, once per server.
// `draw` draws one with the mouse, then races on a surprise. `--bycykel`: the host turns up on one, and races it.
// Screenshots into `.data/qa/race`. Needs a local server and Playwright (see lib.mjs).
import { courseOf, gatesIn, lengthOf } from "../../core/src/races.ts";
import {
  check,
  checkErrors,
  client,
  clientAt,
  end,
  launch,
  openGame,
  outDir,
  ready,
  toTown,
  walkTile,
} from "./lib.mjs";
import { qaAdminToken } from "./server.mjs";

const isOnBike = process.argv.includes("--bycykel");
const wanted = process.argv.slice(2).find((w) => !w.startsWith("--")) ?? "drag";
const out = outDir("race");
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });

/** `RaceDriver`, as a page can run it. */
const built = await Bun.build({
  entrypoints: [new URL("../../core/src/race-driver.ts", import.meta.url).pathname],
  target: "browser",
});
const DRIVER = (await built.outputs[0].text()).replace(
  /export\s*\{[^}]*\};?\s*$/,
  "window.RaceDriver = RaceDriver;",
);

const admin = client.town.getOrCreate(["main"], { params: { admin: qaAdminToken() } });
/** Players without a token used: nothing but the race pays them. */
const stamp = Date.now().toString(36).slice(-4);
const [host, rival, backer] = await Promise.all(
  ["ada", "bo", "cy"].map((name, i) =>
    clientAt(`10.8.${Date.now() % 250}.${i}`)
      .town.getOrCreate(["main"])
      .signUp(`${name}${stamp}`),
  ),
);
await Promise.all([host, rival, backer].map((u) => admin.adminSetCoins(u.userId, 1_000)));
/** What somebody has, less what the day's quests paid them (finishing a game is one, some days). */
const coinsOf = async (u) => {
  const { balance, quests } = await client.town
    .getOrCreate(["main"], { params: { token: u.token } })
    .wallet();
  return balance - quests.reduce((n, q) => n + (q.done ? q.coins : 0), 0);
};

const onlooker = client.world.getOrCreate(["main"], { params: { token: backer.token } }).connect();
await onlooker.join();
/** Companies until the town has outgrown its roads, and a few more. */
async function grow() {
  for (let had = 0, more = 0; more < 3; had += 8) {
    await Promise.all(
      Array.from({ length: 8 }, async (_, i) => {
        const at = clientAt(`10.9.${had}.${(Date.now() % 200) + i}`);
        const u = await at.town.getOrCreate(["main"]).signUp(`co${stamp}${had + i}`);
        await at.town
          .getOrCreate(["main"], { params: { token: u.token } })
          .createCompany(`Co ${stamp} ${had + i}`);
      }),
    );
    if (await onlooker.raceRoute()) more++;
  }
}
if (wanted === "limits" && !(await onlooker.raceRoute())) await grow();
let course = courseOf(wanted, wanted === "limits" ? await onlooker.raceRoute() : null) ?? { id: "drawn" };
if (wanted !== "draw")
  console.log(`${course.name}: ${Math.round(lengthOf(course))} tiles, ${gatesIn(course)} gates`);

const browser = await launch();
const view = { viewport: { width: 1180, height: 760 } };
const a = await openGame(browser, host, "medium", view);
const b = await openGame(browser, rival, "low", view);
await Promise.all([a, b].map(ready));
await Promise.all([a, b].map(toTown));

const race = (page) =>
  page.evaluate((id) => window.__tm.hud.get().races.findLast((r) => r.course === id), course.id);
const until = (page, phase, ms) =>
  page.waitForFunction(
    ([id, phase]) => window.__tm.hud.get().races.findLast((r) => r.course === id)?.phase === phase,
    [course.id, phase],
    { timeout: ms },
  );
const press = (page, name) => page.getByRole("button", { name }).first().click();

if (isOnBike) {
  const free = await a.evaluate(() => {
    const me = window.__tm.self();
    const far = (c) => Math.hypot(c.x - me.x, c.y - me.y);
    const all = [...window.__drive.live.cars.values()].filter(
      (c) => c.model.id === "bycykel" && c.car.seats.every((s) => s === null),
    );
    const { x, y } = all.sort((p, q) => far(p) - far(q))[0];
    return [Math.floor(x), Math.floor(y)];
  });
  await walkTile(a, ...free);
  await a.keyboard.press("f");
  await a.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8_000 });
}

// Called in the panel.
await a.evaluate(() => window.__tm.hud.set({ panel: { kind: "races" } }));
await a.waitForTimeout(700);
await a.getByRole("radio", { name: wanted === "draw" ? "Draw your own" : course.name }).click();
await a.waitForTimeout(400);
if (wanted === "draw") {
  await shot(a, "0-board");
  /** Where tile (x, y) is on the board, in the window. */
  const at = async (x, y) => {
    const box = await a.locator(".course-map svg").boundingBox();
    const [x0, y0, w, h] = (await a.locator(".course-map svg").getAttribute("viewBox"))
      .split(" ")
      .map(Number);
    return [box.x + ((x - x0) / w) * box.width, box.y + ((y - y0) / h) * box.height];
  };
  // Dragged round the eastern roads, then a click in the walled old town that is no point.
  await a.mouse.move(...(await at(60, 5)));
  await a.mouse.down();
  for (const [x, y] of [
    [76, 5],
    [76, -21],
    [45, -21],
    [45, 5],
  ])
    await a.mouse.move(...(await at(x, y)), { steps: 12 });
  await shot(a, "0-dragging");
  await a.mouse.up();
  await a.waitForTimeout(900);
  await shot(a, "0-drawn");
  const drawn = await a.locator(".draw-foot p").innerText();
  check(
    "a drag along the roads is a course of them",
    /turns/.test(drawn) && /test driver takes/.test(drawn),
    drawn.replaceAll("\n", " "),
  );
  await a.mouse.click(...(await at(9, 11)));
  check(
    "where no car goes is no point",
    /No car gets there/.test(await a.locator(".draw-foot p").innerText()),
  );
  await press(a, "Surprise me");
  await a.waitForTimeout(1_200);
  await shot(a, "0-surprise");
}
await shot(a, "1-room");
await a.getByRole("button", { name: "100", exact: true }).click();
await shot(a, "2-slip");
await press(a, "Call the race");
await until(b, "open", 5_000);
check("a called race takes its caller's stake", (await coinsOf(host)) === 900);
await b.waitForTimeout(400);
await shot(b, "3-called");
await b.locator(".race-box").getByRole("button", { name: /Join/ }).click();
await a.waitForFunction(
  (id) => window.__tm.hud.get().races.some((r) => r.racers.some((x) => x.id === id)),
  rival.userId,
);

// Somebody who only looks on, without a window.
await onlooker.raceBet((await race(a)).id, host.userId, 50);
await a.waitForTimeout(400);
await shot(a, "4-entered");
await press(a, "To the grid");
await until(a, "grid", 5_000);
await Promise.all([a, b].map((p) => p.waitForFunction(() => window.__drive.hud.get().mode === "driver")));
const drives = (page) =>
  page.evaluate(() => window.__drive.live.cars.get(window.__drive.live.mine)?.model.id);
const [own, lent] = [await drives(a), await drives(b)];
check(
  "one races what one came on, and in a loaner without",
  own === (isOnBike ? "bycykel" : "corollama") && lent === "corollama",
  `${own}, ${lent}`,
);
await a.waitForTimeout(2_500);
await Promise.all([shot(a, "5-grid"), shot(b, "5-grid-low")]);
await a.waitForFunction(() => window.__drive.race().lamps === 2, null, { polling: 30, timeout: 15_000 });
await shot(a, "6-lamps");

if (wanted === "draw") {
  course = courseOf("drawn", (await race(a)).route);
  console.log(`${course.name}: ${Math.round(lengthOf(course))} tiles, ${gatesIn(course)} gates`);
}
// Driven: the host well, the rival only up the road.
await Promise.all(
  [a, b].map((page, i) =>
    page.evaluate(
      ([code, course, slow]) => {
        new Function(code)();
        const driver = new window.RaceDriver(course);
        window.__racing = setInterval(() => {
          const body = window.__drive.body();
          if (!body) return;
          const { gas, steer } = driver.steer(body);
          Object.assign(window.__drive.touch, { gas: gas * slow, steer: steer || 1e-6 });
        }, 15);
      },
      [DRIVER, course, i === 0 ? 1 : ["limits", "draw"].includes(wanted) ? 0.9 : 0.55],
    ),
  ),
);
await until(a, "racing", 15_000);
await a.waitForTimeout(700);
await shot(a, "7-off");
await a.waitForTimeout(1_800);
await Promise.all([shot(a, "8-driving"), shot(b, "8-driving-low")]);
const most = course.laps === null ? 60_000 : 120_000;
if (course.gatesAt)
  for (const [i, n] of [5, 9, 13].entries()) {
    const past = ([id, n]) =>
      window.__tm.hud.get().races.some((r) => r.racers.some((x) => x.id === id && x.passed >= n));
    await a.waitForFunction(past, [host.userId, n], { timeout: most });
    await shot(a, `8-streets-${i + 1}`);
  }
if (course.laps > 1) {
  await a.waitForFunction(() => window.__drive.race().lap === 2, null, { timeout: most });
  await shot(a, "8-second-lap");
}
await a.waitForFunction(
  ([course, id]) =>
    window.__tm.hud
      .get()
      .races.some((r) => r.course === course && r.racers.some((x) => x.id === id && x.ms !== null)),
  [course.id, host.userId],
  { timeout: most },
);
await a.waitForTimeout(300);
await shot(a, "9-home");
await until(a, "over", 45_000);
await a.waitForFunction(
  (id) => window.__tm.hud.get().races.some((r) => r.course === id && r.isPaid),
  course.id,
);
await a.waitForTimeout(600);
await Promise.all([shot(a, "10-won"), shot(b, "10-second")]);

const over = await race(a);
const mine = over.racers.find((r) => r.id === host.userId);
check(
  "the host came home first, through every gate",
  over.result.places[0][0] === host.userId && mine.passed === gatesIn(course),
  `${mine.ms} ms`,
);
const [won, back] = [await coinsOf(host), await coinsOf(backer)];
check("the pot is the winner's", won === 1_100, won);
check("the bet nobody was against comes back whole", back === 1_000, back);
for (const page of [a, b]) await page.evaluate(() => clearInterval(window.__racing));
await a.keyboard.press("t");
await a.waitForTimeout(700);
await shot(a, "11-over");
check(
  "T opens the races from the car",
  (await a.evaluate(() => window.__tm.hud.get().panel?.kind)) === "races",
);
for (const page of [a, b]) checkErrors(page);
await onlooker.dispose();
await browser.close();
end();
