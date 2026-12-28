// bun scripts/qa/drive.mjs [dir]: two players. One gets into a town car by the East Gate, the other watches it pull
// away, walks up and rides along; they drive the ring road, turn, handbrake, honk, look from above and get out.
// Then their own cars, a company's, and the night. `road` or `owned` after `dir` runs only that half.
// Screenshots into `dir` (`.data/qa/drive`). Medium tier. Needs a local server and Playwright (see lib.mjs).
import { mkdirSync } from "node:fs";
import { launch, ORIGIN, openGame, ready, reopen, signUp, toTown, walkTile } from "./lib.mjs";
import { qaAdminToken } from "./server.mjs";

const { createClient } = await import(
  Bun.resolveSync("rivetkit/client", new URL("../../server/", import.meta.url).pathname)
);

const out = process.argv[2] ?? ".data/qa/drive";
const half = process.argv[3];
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? ` ${detail}` : ""}`);
};

/** The garage's door (`GARAGE_AT`), and the tile before it where one buys. */
const GARAGE = [-5, 31];

const browser = await launch();
/** The driver's tab, opened again after it was closed. */
let again = null;
const view = { viewport: { width: 1100, height: 700 } };
const [a, b] = [await signUp("dr"), await signUp("rd")];
const driver = await openGame(browser, a, "medium", view);
const rider = await openGame(browser, b, "medium", view);
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const prompts = (page) => page.evaluate(() => window.__tm.hud.get().prompts.map((p) => `${p.key} ${p.text}`));
const drive = (page) =>
  page.evaluate(() => {
    const d = window.__drive;
    const c = d.live.mine === null ? null : d.live.cars.get(d.live.mine);
    return { hud: d.hud.get(), car: c && { x: c.x, y: c.y, a: c.a, speed: c.speed } };
  });
const carById = (page, id) =>
  page.evaluate((id) => {
    const c = window.__drive.live.cars.get(id);
    return c && { x: c.x, y: c.y, speed: c.speed };
  }, id);

const mode = (page) => page.evaluate(() => window.__drive.hud.get().mode);
const until = (page, want, ms = 8000) =>
  page.waitForFunction((want) => window.__drive.hud.get().mode === want, want, { timeout: ms });
/** Every car this page knows of, as it shows it. */
const carsOf = (page) =>
  page.evaluate(() =>
    [...window.__drive.live.cars.values()].map((c) => ({
      id: c.car.id,
      kind: c.car.kind,
      owner: c.car.owner,
      model: c.model.id,
      seats: c.car.seats,
      x: c.x,
      y: c.y,
      a: c.a,
      speed: c.speed,
    })),
  );
/** Walks round car `id` until the prompt says `want`. */
const beside = async (page, id, want) => {
  const car = (await carsOf(page)).find((c) => c.id === id);
  let seen = [];
  for (const [dx, dy] of [
    [-2, 0],
    [2, 0],
    [0, 2],
    [0, -2],
    [-1, 1],
    [1, 1],
  ]) {
    const [x, y] = [Math.floor(car.x) + dx, Math.floor(car.y) + dy];
    // A click on the house it stands by opens the company's page, which then has the keys.
    if (!(await page.evaluate(([x, y]) => window.__tm.world.map.walkable(x, y), [x, y]))) continue;
    await walkTile(page, x, y, 15_000);
    await page.waitForTimeout(500);
    seen = await prompts(page);
    if (seen.some((p) => p.includes(want))) return seen;
  }
  return seen;
};
const pressFor = async (page, key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

/** Cars that are somebody's: one's own, and a company's. */
async function owned() {
  const client = createClient({ endpoint: `${ORIGIN}/api/rivet` }).town;
  const as = (user) => client.getOrCreate(["main"], { params: { token: user.token } });
  const admin = client.getOrCreate(["main"], { params: { admin: qaAdminToken() } });
  const company = await as(a).createCompany(`Drive ${a.userId}`);
  await as(b).apply(company.id);
  await as(a).approve(b.userId);
  await admin.adminSetCoins(a.userId, 60_000);
  await admin.adminSetCompanyCoins(company.id, 60_000);
  await walkTile(driver, ...GARAGE, 60_000);
  for (const item of ["car.corollama", "car.mustang"]) await as(a).buy(item);
  for (const model of ["priors", "transit"]) await as(a).buyCompanyCar(model);

  const mine = async () => (await carsOf(driver)).filter((c) => c.kind === "own" && c.owner === a.userId);
  await driver.evaluate(() => window.__drive.takeCar("corollama", 3));
  await until(driver, "driver");
  let have = await mine();
  check(have.length === 1 && have[0].seats[0] === a.userId, "my own car arrives with me at the wheel");
  await driver.keyboard.press("f");
  await until(driver, "none");
  await driver.evaluate(() => window.__drive.takeCar("mustang", 0));
  await until(driver, "driver");
  await driver.waitForTimeout(500);
  have = await mine();
  check(
    have.length === 1 && have[0].model === "mustang",
    "taking another sends the first home",
    JSON.stringify(have.map((c) => c.model)),
  );
  await driver.evaluate(() => window.__drive.setCamera("behind", 2));
  await driver.waitForTimeout(600);
  await shot(driver, "20-bonnet-coupe");
  await driver.evaluate(() => window.__drive.setCamera("behind", 0));

  // Somebody in the way of it hops aside, drawn only.
  const [car] = await mine();
  const ahead = [Math.floor(car.x + Math.cos(car.a) * 4), Math.floor(car.y + Math.sin(car.a) * 4)];
  await walkTile(rider, ...ahead, 60_000);
  await rider.waitForTimeout(500);
  await rider.evaluate(() => {
    const me = window.__tm.world.selfId;
    const from = window.__r3d.entities.positionOf(me);
    window.__aside = 0;
    const look = () => {
      const at = window.__r3d.entities.positionOf(me);
      if (at) window.__aside = Math.max(window.__aside, Math.hypot(at[0] - from[0], at[1] - from[1]));
      requestAnimationFrame(look);
    };
    look();
  });
  const stood = await rider.evaluate(() => [window.__tm.self().x, window.__tm.self().y]);
  await pressFor(driver, "w", 900);
  await rider.waitForTimeout(150);
  await shot(rider, "21-aside");
  await driver.waitForTimeout(1500);
  const aside = await rider.evaluate(() => window.__aside);
  const still = await rider.evaluate(() => [window.__tm.self().x, window.__tm.self().y]);
  check(aside > 0.3 && `${stood}` === `${still}`, "somebody in the way steps aside", aside.toFixed(2));
  await pressFor(driver, "s", 300);
  await driver.waitForTimeout(2000);
  await driver.keyboard.press("f");
  await until(driver, "none");

  const parked = (await mine())[0];
  const locked = await beside(rider, parked.id, "🔒");
  check(
    locked.some((p) => p.includes("🔒") && p.includes("Fork")),
    "another's car is locked",
    JSON.stringify(locked),
  );
  await shot(rider, "22-locked");

  const priors = (await carsOf(rider)).find((c) => c.model === "priors" && c.owner === company.id);
  const offer = await beside(rider, priors.id, "Get in the Tokenota Priors");
  const near = await rider.evaluate(() => {
    const { x, y } = window.__tm.self();
    return { x, y, says: window.__tm.hud.get().dialog };
  });
  check(
    offer.some((p) => p.includes("Get in the Tokenota Priors")),
    "a colleague is offered the company car",
    JSON.stringify({ offer, near, car: priors }),
  );
  await rider.keyboard.press("f");
  await until(rider, "driver");
  check(true, "and drives it");
  await beside(driver, priors.id, "Ride with");
  await driver.keyboard.press("f");
  await until(driver, "passenger");

  // Typing drives nobody.
  const were = (await carsOf(rider)).find((c) => c.id === priors.id);
  await rider.keyboard.press("Enter");
  await rider.waitForFunction(() => document.activeElement?.tagName === "INPUT", null, { timeout: 3000 });
  await rider.keyboard.type("wasd f e hello", { delay: 40 });
  await rider.keyboard.press("Enter");
  await rider.waitForTimeout(800);
  const are = (await carsOf(rider)).find((c) => c.id === priors.id);
  const said = await driver.evaluate(() => window.__tm.hud.get().chat.at(-1)?.text);
  check(
    (await mode(rider)) === "driver" && Math.hypot(are.x - were.x, are.y - were.y) < 0.1,
    "typing drives nobody",
  );
  check(said === "wasd f e hello", "and is heard", said);
  await shot(driver, "23-chat");

  await rider.keyboard.press("f");
  await until(rider, "none");
  await driver.waitForFunction(() => window.__drive.hud.get().driverLeft, null, { timeout: 5000 });
  await driver
    .waitForFunction(() => window.__tm.hud.get().prompts.some((p) => p.key === "E"), null, { timeout: 3000 })
    .catch(() => {});
  const wheel = await prompts(driver);
  check(
    wheel.some((p) => p === "E Take the wheel"),
    "the wheel is offered",
    JSON.stringify(wheel),
  );
  await shot(driver, "24-take-the-wheel");
  await driver.keyboard.press("e");
  await until(driver, "driver");
  check(true, "the passenger takes the wheel");

  // The driver's tab shuts with somebody beside them.
  const lift = await beside(rider, priors.id, "Ride with");
  check(
    lift.some((p) => p.includes("Ride with")),
    "and offers the other a ride",
    JSON.stringify(lift),
  );
  await rider.keyboard.press("f");
  await until(rider, "passenger");
  await driver.keyboard.down("w");
  await driver.waitForTimeout(500);
  await driver.close();
  await rider.waitForFunction(() => window.__drive.hud.get().driverLeft, null, { timeout: 15_000 });
  const left = (await carsOf(rider)).find((c) => c.id === priors.id);
  await rider.waitForTimeout(1000);
  const later = (await carsOf(rider)).find((c) => c.id === priors.id);
  check(
    (await mode(rider)) === "passenger" && Math.hypot(later.x - left.x, later.y - left.y) < 0.3,
    "with the driver's tab gone the car stands and the passenger stays",
  );
  await rider.keyboard.press("f");
  await until(rider, "none");

  // Night, and a van's view from where its bonnet would be.
  again = await openGame(browser, a, "medium", view);
  await ready(again);
  await reopen(again, "?sky=2026-12-23T23:30&weather=clear");
  await again.evaluate(() => window.__drive.takeCar("mustang", 0));
  await until(again, "driver", 15_000);
  await pressFor(again, "w", 700);
  await again.waitForTimeout(1500);
  await shot(again, "25-night");
  await again.keyboard.press("f");
  await until(again, "none");
  const van = (await carsOf(again)).find((c) => c.model === "transit" && c.owner === company.id);
  await beside(again, van.id, "Get in the Fork Transit");
  await again.keyboard.press("f");
  await until(again, "driver");
  await again.evaluate(() => window.__drive.setCamera("behind", 2));
  await again.waitForTimeout(800);
  await shot(again, "26-night-van-bonnet");
}

/** One of the town's cars, round the ring road, with somebody beside the driver. */
async function road() {
  // Both walk over: the driver to the car's door, the rider to watch from behind.
  await walkTile(driver, 40, 11, 60_000);
  await walkTile(rider, 40, 13, 60_000);
  await driver.waitForTimeout(1500);
  const offer = await prompts(driver);
  check(
    offer.some((p) => p.startsWith("F Get in the")),
    "the prompt offers the car",
    JSON.stringify(offer),
  );
  await shot(driver, "1-walk-up");
  await driver.keyboard.press("f");
  await driver.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 5000 });
  const id = await driver.evaluate(() => window.__drive.live.mine);
  await driver.waitForTimeout(1500);
  await shot(driver, "2-in");

  /** Holds exactly these keys. */
  const down = new Set();
  const hold = async (...keys) => {
    for (const k of [...down])
      if (!keys.includes(k)) {
        await driver.keyboard.up(k);
        down.delete(k);
      }
    for (const k of keys)
      if (!down.has(k)) {
        await driver.keyboard.down(k);
        down.add(k);
      }
  };
  /** Steers at each point in turn, at no more than `most` tiles a second. */
  const goTo = async (points, most, ms = 30_000, near = 2.5) => {
    const end = Date.now() + ms;
    let still = 0;
    for (const [x, y] of points) {
      for (;;) {
        const { car } = await drive(driver);
        if (!car || Date.now() > end) return false;
        if (Math.hypot(x - car.x, y - car.y) < near) break;
        const off = Math.atan2(y - car.y, x - car.x) - car.a;
        const turn = Math.atan2(Math.sin(off), Math.cos(off));
        const keys = [];
        if (car.speed < most && (Math.abs(turn) < 0.9 || car.speed < 5)) keys.push("w");
        else if (car.speed > most + 2) keys.push("s");
        if (turn > 0.1) keys.push("d");
        else if (turn < -0.1) keys.push("a");
        await hold(...keys);
        still = Math.abs(car.speed) < 0.2 ? still + 1 : 0;
        if (still > 25) {
          await hold();
          await driver.keyboard.press("r");
          still = 0;
        }
        await driver.waitForTimeout(40);
      }
    }
    return true;
  };
  const stop = async () => {
    for (let i = 0; i < 80; i++) {
      const { car } = await drive(driver);
      if (!car || Math.abs(car.speed) < 0.6) break;
      await hold(car.speed > 0 ? "s" : "w");
      await driver.waitForTimeout(30);
    }
    await hold();
  };

  // Pull out, and the other sees it go.
  const before = await carById(rider, id);
  check(await goTo([[44, 6]], 5), "it pulls out into East Road");
  await stop();
  await driver.waitForTimeout(600);
  const after = await carById(rider, id);
  const mine = (await drive(driver)).car;
  check(Math.hypot(after.x - before.x, after.y - before.y) > 1.5, "the other sees it move");
  check(
    Math.hypot(after.x - mine.x, after.y - mine.y) < 0.6,
    "and where it is",
    `${Math.hypot(after.x - mine.x, after.y - mine.y).toFixed(2)} tiles apart`,
  );
  await shot(rider, "3-seen-by-the-other");

  // From the road side: the other car of the lay-by is within reach on the near one.
  await walkTile(rider, Math.floor(mine.x) + 2, Math.floor(mine.y), 20_000);
  await rider.waitForTimeout(800);
  const ride = await prompts(rider);
  check(
    ride.some((p) => p.startsWith("F Ride with")),
    "the prompt offers a ride",
    JSON.stringify(ride),
  );
  await shot(rider, "4-ride-offered");
  await rider.keyboard.press("f");
  await rider.waitForFunction(() => window.__drive.hud.get().mode === "passenger", null, { timeout: 5000 });
  check(true, "the other rides along");

  check(
    await goTo(
      [
        [44.5, 3],
        [44.5, -6],
      ],
      14,
    ),
    "north up East Road",
  );
  const far = await carById(rider, id);
  const near = (await drive(driver)).car;
  console.log(
    `     at ${near.speed.toFixed(1)} tiles/s the rider sees it ${Math.hypot(far.x - near.x, far.y - near.y).toFixed(2)} tiles behind`,
  );
  await shot(driver, "5-at-speed");
  await shot(rider, "6-passenger");
  check(await goTo([[44.5, -17]], 12), "to the corner");
  // Into North Road on the handbrake.
  await hold("w", "a");
  await driver.waitForTimeout(200);
  await hold("a", "Space");
  await driver.waitForTimeout(350);
  await shot(driver, "7-handbrake");
  await driver.waitForTimeout(150);
  await hold();
  check(
    await goTo(
      [
        [34, -21.5],
        [22, -21.5],
      ],
      14,
    ),
    "west along North Road",
  );
  // Let go for the pictures: it rolls on.
  await hold();
  await driver.keyboard.press("e");
  await shot(driver, "8-north-road");
  await driver.keyboard.press("c");
  await driver.waitForTimeout(900);
  await shot(driver, "9-far-camera");
  await driver.keyboard.press("c");
  await driver.waitForTimeout(900);
  await shot(driver, "10-bonnet");
  await driver.keyboard.press("c");
  await stop();
  await driver.keyboard.press("v");
  await driver.waitForTimeout(1200);
  await shot(driver, "11-from-above");
  await goTo([[10, -21.5]], 8);
  await shot(driver, "12-from-above-driving");
  await driver.keyboard.press("v");
  await stop();
  await driver.waitForTimeout(800);

  await rider.keyboard.press("f");
  await rider.waitForFunction(() => window.__drive.hud.get().mode === "none", null, { timeout: 5000 });
  await driver.keyboard.press("f");
  await driver.waitForFunction(() => window.__drive.hud.get().mode === "none", null, { timeout: 5000 });
  check(true, "both get out");
  await driver.waitForTimeout(1500);
  check(
    (await driver.evaluate(() => window.__tm.hud.get().followView)) === false,
    "who never chose a view walks on as before the car",
  );
  await shot(driver, "13-out");
  await shot(rider, "14-out-rider");

  // Walking into the parked car goes nowhere.
  const parked = await carById(driver, id);
  const from = await driver.evaluate(() => [window.__tm.self().x, window.__tm.self().y]);
  await walkTile(driver, Math.floor(parked.x), Math.floor(parked.y), 3000);
  const me = await driver.evaluate(() => window.__tm.self());
  check(
    me.x !== Math.floor(parked.x) || me.y !== Math.floor(parked.y),
    "a parked car blocks its tiles",
    JSON.stringify({ parked, from, to: [me.x, me.y] }),
  );

  // The same on Low: from above, in 2D.
  await driver.evaluate(() => window.__tm.graphics.setChoice("low"));
  await walkTile(driver, from[0], from[1], 5000);
  await driver.waitForTimeout(2500);
  await driver.keyboard.press("f");
  await driver.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 5000 });
  await driver.keyboard.down("w");
  await driver.waitForTimeout(600);
  await driver.keyboard.up("w");
  await driver.waitForTimeout(400);
  await shot(driver, "15-low");
  await driver.evaluate(() => window.__tm.graphics.setChoice("medium"));
  await driver.keyboard.press("f");
  await driver.waitForFunction(() => window.__drive.hud.get().mode === "none", null, { timeout: 10_000 });
}

try {
  for (const page of [driver, rider]) {
    await ready(page);
    await toTown(page);
  }
  if (half !== "owned") await road();
  if (half !== "road") await owned();
} catch (e) {
  failed++;
  console.log("FAIL", e.stack);
  await shot(driver, "failed").catch(() => {});
  await shot(rider, "failed-rider").catch(() => {});
  for (const [who, page] of [
    ["driver", driver],
    ["rider", rider],
  ].filter(([, page]) => !page.isClosed())) {
    const { x, y } = await page.evaluate(() => window.__tm.self());
    const { says, panel } = await page.evaluate(() => {
      const { dialog, panel } = window.__tm.hud.get();
      return { says: dialog, panel: panel?.kind };
    });
    const now = { x, y, mode: await mode(page), says, panel, offers: await prompts(page) };
    console.log(`     the ${who}:`, JSON.stringify(now));
  }
}
for (const [who, page] of [
  ["driver", driver],
  ["rider", rider],
  ["driver's second", again],
].filter(([, page]) => page))
  check(page.errors.length === 0, `no errors on the ${who}'s page`, page.errors.slice(0, 5).join("\n"));
await browser.close();
process.exit(failed ? 1 : 0);
