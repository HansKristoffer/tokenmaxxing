// bun scripts/qa/practice.mjs [course]: somebody picks a course and practises it, goes round, and once more from the
// start; somebody else sees it at the side and joins them, on Low. The panel, the tower, how a go went, the start again
// in the middle of one, and stopping. Screenshots into `.data/qa/practice`. Needs a local server and Playwright (see
// lib.mjs).
import { courseOf } from "../../core/src/races.ts";
import {
  autopilot,
  check,
  checkErrors,
  driving,
  end,
  launch,
  letGo,
  openGame,
  outDir,
  ready,
  signUp,
  toTown,
} from "./lib.mjs";

const course = courseOf(process.argv[2] ?? "drag");
const out = outDir("practice");
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const browser = await launch();
const view = { viewport: { width: 1180, height: 760 } };
const [ada, bo] = [await signUp("ada"), await signUp("bo")];
const [a, b] = await Promise.all([
  openGame(browser, ada, "medium", view),
  openGame(browser, bo, "low", view),
]);
for (const page of [a, b]) page.setDefaultTimeout(10_000);
await Promise.all([a, b].map(ready));
await Promise.all([a, b].map(toTown));

const mine = (page) =>
  page.evaluate(() => {
    const { practices } = window.__tm.hud.get();
    const me = window.__tm.world.selfId;
    const at = practices.find((p) => p.runners.some((r) => r.id === me));
    return at && { ...at.runners.find((r) => r.id === me), with: at.runners.length };
  });
const until = (page, run, isRound, ms) =>
  page.waitForFunction(
    ([run, isRound]) => {
      const me = window.__tm.world.selfId;
      const r = window.__tm.hud
        .get()
        .practices.flatMap((p) => p.runners)
        .find((r) => r.id === me);
      return r?.run === run && (r.ms !== null) === isRound;
    },
    [run, isRound],
    { timeout: ms },
  );

await a.evaluate(() => window.__tm.hud.set({ panel: { kind: "races" } }));
await a.waitForTimeout(700);
await a.getByRole("radio", { name: course.name }).click();
await a.waitForTimeout(500);
await shot(a, "1-room");
const clicked = Date.now();
await a.getByRole("button", { name: "Practise", exact: true }).click();
await a.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8_000 });
check("at the start at once", Date.now() - clicked < 2_000, `${Date.now() - clicked} ms`);
await a.waitForTimeout(1_200);
await shot(a, "2-start");
check("the clock waits for me", /0:00\.00/.test(await a.locator(".race-clock").innerText()));
await autopilot(a, course);
await a.waitForTimeout(2_000);
await shot(a, "3-under-way");

// Halfway is as good a place as any to begin again.
await a.keyboard.press("Backspace");
await until(a, 2, false, 4_000);
await a.waitForTimeout(300);
const { car } = await driving(a);
check(
  "Backspace is the start again",
  car.speed < 6,
  `${car.speed.toFixed(1)} tiles/s, ${JSON.stringify(car)}`,
);
await until(a, 2, true, 90_000);
await a.waitForTimeout(250);
await shot(a, "4-round");
const first = await mine(a);
check("round, in a time", first.ms > 1_000 && first.best === first.ms, `${first.ms} ms`);

// Somebody else, from the side.
// The card is folded until one points at it.
await b.locator(".race-box .plaque").click();
await b.waitForTimeout(400);
await shot(b, "5-seen");
await b.locator(".race-box").getByRole("button", { name: "Practise too" }).click();
await b.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8_000 });
await b.evaluate(() => window.__drive.setCamera("behind", 0));
await letGo(a);
await a.getByRole("button", { name: "Again" }).last().click();
await until(a, 3, false, 4_000);
await a.waitForTimeout(900);
await Promise.all([shot(a, "6-two"), shot(b, "6-two-low")]);
check("the two of them are at it", (await mine(b)).with === 2);
await Promise.all([autopilot(a, course), autopilot(b, course, 0.8)]);
await Promise.all([until(a, 3, true, 90_000), until(b, 1, true, 90_000)]);
await a.waitForTimeout(300);
await Promise.all([shot(a, "7-better"), shot(b, "7-low")]);
const again = await mine(a);
check("the best stands", again.best === Math.min(first.ms, again.ms), `${again.ms} ms, best ${again.best}`);
await Promise.all([a, b].map(letGo));

await a.keyboard.press("t");
await a.waitForTimeout(700);
await shot(a, "8-panel");
await a.getByRole("button", { name: "Stop practising" }).click();
await a.waitForTimeout(500);
check("enough: out of it, and still at the wheel", !(await mine(a)) && (await driving(a)).car !== null);
await b.keyboard.press("f");
await b.waitForFunction(() => window.__tm.hud.get().practices.length === 0, null, { timeout: 10_000 });
check("out of the car is out of it", true);

// A phone: the same two buttons under a thumb.
await b.context().close();
const phone = await openGame(browser, bo, "medium", { viewport: { width: 844, height: 390 }, touch: true });
await ready(phone);
await phone.evaluate(() => window.__tm.hud.set({ panel: { kind: "races" } }));
await phone.waitForTimeout(900);
await phone.getByRole("button", { name: "Practise", exact: true }).scrollIntoViewIfNeeded();
await shot(phone, "9-phone-room");
await phone.getByRole("button", { name: "Practise", exact: true }).tap();
await phone.waitForFunction(() => window.__drive.hud.get().mode === "driver", null, { timeout: 8_000 });
await phone.waitForTimeout(1_200);
await shot(phone, "10-phone");
for (const page of [a, phone]) checkErrors(page);
await browser.close();
end();
