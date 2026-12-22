// The shooter, played for real: two signed-in browsers fight on Medium while a third walks the flat town on Low and
// then looks on. Keys and clicks are real; only the aim is worked out. Pictures go to .data/qa/fps/.
//   bun scripts/qa/fps.mjs
import { blind, check, end, goIn, OUT, open, run, SMALL, shoot, until } from "./fps-lib.mjs";

/** Turns `page` towards `foe` for as long as it runs: along the way there, then at them, the gun's climb held down. */
const seek = (page, foe) =>
  run(
    page,
    (id) => {
      const { fps, route, world } = window.__tm;
      const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      let way = [];
      let to = "";
      const isClear = (a, b, solids) => {
        for (let k = 1; k < 20; k++) {
          const x = a.x + ((b.x - a.x) * k) / 20;
          const z = a.z + ((b.z - a.z) * k) / 20;
          const inTheWay = (s) =>
            s.y1 > 0.6 && s.y0 < 1 && x > s.x0 - 0.1 && x < s.x1 + 0.1 && z > s.z0 - 0.1 && z < s.z1 + 0.1;
          if (solids.at(Math.floor(x), Math.floor(z)).some(inTheWay)) return false;
        }
        return true;
      };
      window.__seek = setInterval(() => {
        const { me, solids } = fps.state();
        const ghost = fps.live.ghosts.get(id);
        if (!ghost || !me?.alive) return;
        const { body, arms } = me.fighter;
        const far = Math.hypot(ghost.x - body.x, ghost.z - body.z);
        window.__sees = far < 9 && isClear(body, ghost, solids);
        let [x, z] = [ghost.x, ghost.z];
        if (!window.__sees) {
          const from = [Math.floor(body.x), Math.floor(body.z)];
          const goal = [Math.floor(x), Math.floor(z)];
          if (goal.join() !== to || way.length === 0) {
            to = goal.join();
            let [tx, ty] = from;
            way = (route(world.map, from, goal) ?? []).map((dir) => {
              tx += STEP[dir][0];
              ty += STEP[dir][1];
              return [tx + 0.5, ty + 0.5];
            });
          }
          while (way.length > 1 && Math.hypot(way[0][0] - body.x, way[0][1] - body.z) < 0.7) way.shift();
          if (way[0]) [x, z] = way[0];
        }
        fps.controls.yaw = Math.atan2(x - body.x, z - body.z) - (window.__sees ? arms.kickYaw : 0);
        const up = Math.atan2(ghost.y + 0.7 - (body.y + 1), far);
        fps.controls.pitch = window.__sees ? up - arms.kickPitch : 0;
      }, 16);
    },
    foe,
  );

/** How far `page` turns by itself in a moment, in radians. */
const drifts = (page) =>
  run(page, async () => {
    const { controls } = window.__tm.fps;
    let was = controls.yaw;
    let sum = 0;
    const from = performance.now();
    while (performance.now() - from < 400) {
      await new Promise(requestAnimationFrame);
      const by = controls.yaw - was;
      sum += Math.abs(Math.atan2(Math.sin(by), Math.cos(by)));
      was = controls.yaw;
    }
    return sum;
  });

const cursor = () => getComputedStyle(document.querySelector("#stage canvas")).cursor;

/** In a window that keeps its mouse to itself, as an older Mac app's does. `page` can't have had it caught before. */
async function playLoose(page) {
  await run(page, () => {
    const ask = Element.prototype.requestPointerLock;
    window.__refuses = true;
    Element.prototype.requestPointerLock = function (options) {
      return window.__refuses
        ? Promise.reject(new DOMException("No.", "NotAllowedError"))
        : ask.call(this, options);
    };
  });
  check("in without the mouse caught", await goIn(page));
  check("and without a cursor", (await run(page, cursor)) === "none");
  await blind(page, true);
  const { width, height } = page.viewportSize();
  const [mid, y] = [width / 2, height / 2];
  await page.mouse.move(mid, y);
  check("a loose mouse in the middle turns nobody", (await drifts(page)) === 0);
  await page.mouse.move(width - 10, y);
  check("at the edge it goes on turning", (await drifts(page)) > 0.3);
  await page.mouse.move(width + 400, y);
  check("out of the window it doesn't", (await drifts(page)) === 0);
  await page.mouse.move(mid, y);
  await page.mouse.down();
  await page.mouse.move(width + 1500, y);
  check("nor with a button held", (await drifts(page)) === 0);
  await page.mouse.up();
  await page.mouse.move(width - 10, y);
  await run(page, () => {
    window.__refuses = false;
  });
  await page.mouse.down();
  await page.mouse.up();
  const isCaught = () => !!document.pointerLockElement && !window.__tm.fps.store.get().loose;
  check("a click catches it once it can be", await until(page, isCaught));
  check("and it turns nobody from where it was", (await drifts(page)) === 0);
  await blind(page, false);
  await run(page, () => document.exitPointerLock());
  await page.click("text=Leave the fight");
}

const [a, b, c] = await Promise.all([
  open("medium", "ann", SMALL),
  open("medium", "bob", SMALL),
  open("low", "cat", { width: 1000, height: 640 }),
]);
try {
  await run(c, () => window.__tm.conn().goTo("town"));
  await until(c, () => window.__tm.world.room === "town");

  check("the first one is in", await goIn(a));
  check(
    "the mouse is caught, and nothing is paused",
    await run(a, () => !!document.pointerLockElement && !window.__tm.fps.store.get().paused),
  );
  const side = () => /1 playing/.test(document.querySelector(".fps-box")?.textContent ?? "");
  check("the box at the side counts one", await until(c, side));
  check("the second one is in", await goIn(b));
  const bothSides = () => new Set(window.__tm.fps.store.get().roster.map((f) => f.team)).size === 2;
  check("on two sides", await until(a, bothSides));
  const seesTwo = () => window.__tm.fps.live.ghosts.size === 2;
  for (const [name, page] of [
    ["the first", a],
    ["the second", b],
    ["whoever walks the town", c],
  ])
    check(`${name} sees both`, await until(page, seesTwo));
  await Promise.all([blind(a, true), blind(b, true)]);

  const seen = (id) => ({ ...window.__tm.fps.live.ghosts.get(id) });
  const before = await run(b, seen, a.userId);
  await a.keyboard.down("KeyW");
  await a.waitForTimeout(1500);
  await a.keyboard.up("KeyW");
  const after = await run(b, seen, a.userId);
  const walked = Math.hypot(after.x - before.x, after.z - before.z);
  check("a step here is a step there", walked > 1, `${walked.toFixed(1)} tiles`);

  // Headless, a caught mouse reports no movement: the event says it itself.
  const turned = await run(a, () => {
    const { controls } = window.__tm.fps;
    const was = controls.yaw;
    window.dispatchEvent(new PointerEvent("pointermove", { movementX: 120, movementY: 0 }));
    return was - controls.yaw;
  });
  check("the mouse to the right looks right", turned > 0.1);
  await a.keyboard.down("Tab");
  check("Tab shows the board", await until(a, () => document.querySelector(".fps-board")));
  await a.keyboard.up("Tab");

  // There is a cursor to type with, and none to play with.
  const playing = () => !!document.pointerLockElement && !window.__tm.fps.store.get().paused;
  const typing = () => !document.pointerLockElement && document.activeElement?.ariaLabel === "Chat";
  check("no cursor while you play", (await run(a, cursor)) === "none");
  await a.keyboard.press("Enter");
  check("Enter lets go of the mouse to type", await until(a, typing));
  check(
    "with a cursor, and no pause menu",
    (await run(a, cursor)) === "default" && !(await run(a, () => window.__tm.fps.store.get().paused)),
  );
  await a.keyboard.type("wasd");
  await a.keyboard.press("Enter");
  check("said, it is caught again", (await until(a, playing)) && (await run(a, cursor)) === "none");
  await a.keyboard.press("Enter");
  await until(a, typing);
  await a.keyboard.press("Escape");
  check("thought better of, too", await until(a, playing));

  await seek(a, b.userId);
  await a.keyboard.down("KeyW");
  await a.keyboard.down("ShiftLeft");
  check("one finds the other", await until(a, () => window.__sees, null, 30_000));
  await a.keyboard.up("ShiftLeft");
  await a.keyboard.up("KeyW");
  await a.waitForTimeout(250);
  await shoot(a, "found");
  // What is said to who went down is there for as long as they are.
  const told = until(
    b,
    () => /got you/.test(document.querySelector(".fps-down")?.textContent ?? ""),
    null,
    25_000,
  );
  // The pistol everybody starts with fires once a click.
  const isDown = () => !window.__tm.fps.store.get().alive;
  let hits = false;
  let down = false;
  for (let i = 0; i < 60 && !down; i++) {
    await a.mouse.down();
    await a.waitForTimeout(60);
    await a.mouse.up();
    await a.waitForTimeout(130);
    hits ||= await run(b, () => window.__tm.fps.store.get().hp < 100);
    down = await run(b, isDown);
  }
  check("and hits them", hits || down);
  check("until they are down", down);
  check("they are told who it was", await told);
  const inFeed = () => document.querySelector(".fps-feed li");
  check("the feed says so to both", (await until(a, inFeed)) && (await until(b, inFeed)));
  const scored = () => window.__tm.fps.store.get().score[window.__tm.fps.live.myTeam] === 1;
  check("a point for the side", await until(a, scored));
  const whole = () => window.__tm.fps.store.get().alive && window.__tm.fps.store.get().hp === 100;
  check("back on their feet, whole", await until(b, whole));
  await a.keyboard.press("KeyR");
  check("R reloads", await until(a, () => window.__tm.fps.store.get().rounds === 12));
  await a.keyboard.press("Digit2");
  check(
    "2 takes the sidearm",
    await until(a, () => window.__tm.fps.store.get().slots[1] === window.__tm.fps.store.get().gun),
  );
  const corrected = await Promise.all(
    [a, b].map((p) => run(p, () => window.__tm.fps.state().me.corrections)),
  );
  check("nobody was put right by the server", Math.max(...corrected) === 0, corrected.join(" and "));

  await c.click("text=👁 Watch");
  const watching = () => window.__tm.fps.live.drawnAt > 0 && window.__tm.fps.live.through !== null;
  check("whoever walked the town looks on, in 3D", await until(c, watching, null, 30_000));
  await c.screenshot({ path: `${OUT}/watching.png` });
  await c.click("text=Back to town");
  check("and is back in the flat one after", await until(c, () => window.__tm.perf.renderer === "2d"));
  await playLoose(c);

  await run(a, () => {
    clearInterval(window.__seek);
    document.exitPointerLock();
  });
  check("the mouse let go, it pauses", await until(a, () => window.__tm.fps.store.get().paused));
  check("with a cursor for the menu", (await run(a, cursor)) === "default");
  await a.click("text=Leave the fight");
  const onFoot = () => window.__tm.fps.live.mode === "off" && window.__tm.self().state === "idle";
  check("out, and on their feet in the town", await until(a, onFoot));
  await b.browser.close();
  check("a window shut is somebody gone", await until(c, () => window.__tm.hud.get().fps === 0));
  const errors = [a, b, c].flatMap((p) => p.errors);
  check(
    "nothing in the console",
    errors.length === 0,
    [...new Set(errors)].slice(0, 4).join(" | ").slice(0, 900),
  );
} catch (e) {
  check(String(e).slice(0, 900), false);
} finally {
  await Promise.all([a, b, c].map((p) => p.browser.close().catch(() => {})));
}
end();
