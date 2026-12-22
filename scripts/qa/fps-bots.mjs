// The shooter with one person in it, on Medium, against the bots: they turn up, come for whoever stands there, say on
// the screen that they are bots, and go home after. Pictures go to .data/qa/fps/.
//   FPS_BOTS=on bun run qa:serve && bun scripts/qa/fps-bots.mjs
import { blind, check, end, goIn, open, run, shoot, until } from "./fps-lib.mjs";

const page = await open("medium", "solo", { width: 1280, height: 720 });
const roster = () => window.__tm.fps.store.get().roster;
try {
  check("in", await goIn(page));
  await blind(page, true);
  const sides = () => {
    const teams = window.__tm.fps.store.get().roster.map((f) => f.team);
    return teams.length > 4 && teams.filter((t) => t === "tabs").length * 2 === teams.length;
  };
  check("two even sides, out of one person", await until(page, sides, null, 15_000));
  console.log(`      ${(await run(page, roster)).map((f) => f.name).join(", ")}`);

  // What happens, whenever it does: a bot may get them before the Battle Royale, in it or after it.
  await run(page, () => {
    const { fps, world } = window.__tm;
    window.__saw = { royale: 0, by: "" };
    window.__look = setInterval(() => {
      const { royale } = fps.store.get();
      if (royale?.phase === "on") window.__saw.royale = royale.total;
      window.__saw.by ||= document.querySelector(".fps-down")?.textContent.match(/🤖 .+ got you/)?.[0] ?? "";
      // Their eyes on the nearest one.
      const { me } = fps.state();
      if (!me?.alive) return;
      const { x, y, z } = me.fighter.body;
      const far = (g) => Math.hypot(g.x - x, g.z - z);
      const all = [...fps.live.ghosts.values()].filter((g) => g.id !== world.selfId);
      const near = all.sort((a, b) => far(a) - far(b))[0];
      if (!near) return;
      window.__far = far(near);
      fps.controls.yaw = Math.atan2(near.x - x, near.z - z);
      fps.controls.pitch = Math.atan2(near.y + 0.7 - (y + 1), window.__far);
    }, 16);
  });
  const menu = async (button) => {
    await run(page, () => document.exitPointerLock());
    await until(page, () => window.__tm.fps.store.get().paused);
    await page.click(`text=${button}`);
  };
  // Called now, it begins while the rest is looked at.
  await menu("Call a Battle Royale");
  await until(page, () => !window.__tm.fps.store.get().paused);
  await page.keyboard.down("KeyW");
  const isNear = () => window.__far < 6 && window.__tm.fps.store.get().alive;
  check("one comes by", await until(page, isNear, null, 45_000));
  await shoot(page, "bots-near");
  check("one gets whoever only walks at them", await until(page, () => window.__saw.by, null, 60_000));
  console.log(`      ${await run(page, () => window.__saw.by)}`);
  await page.keyboard.up("KeyW");
  await page.keyboard.down("Tab");
  check(
    "the board has the sides with their bots",
    await until(page, () => /🤖/.test(document.querySelector(".fps-board-round")?.textContent ?? "")),
  );
  check(
    "and none in the table",
    await until(page, () => {
      const table = document.querySelector(".fps-board table");
      return table && !/🤖/.test(table.textContent) && table.querySelectorAll("tbody tr").length >= 1;
    }),
  );
  await shoot(page, "bots-board");
  await page.keyboard.up("Tab");

  check(
    "alone, a Battle Royale begins all the same, with a crowd",
    await until(page, () => window.__saw.royale >= 10, null, 25_000),
  );
  await shoot(page, "bots-royale");
  await run(page, () => clearInterval(window.__look));
  await menu("Leave the fight");
  check("out", await until(page, () => window.__tm.fps.live.mode === "off"));
  check(
    "and nobody is left in town with a gun",
    await until(page, () => window.__tm.fps.live.ghosts.size === 0),
  );
  check("nothing in the console", page.errors.length === 0, page.errors.slice(0, 4).join(" | "));
} catch (e) {
  check(String(e).slice(0, 900), false);
} finally {
  await page.browser.close().catch(() => {});
}
end();
