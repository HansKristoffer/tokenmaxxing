// The raid, let out: one signed-in browser opens the case of gun paint, puts some on, opens the raid's gate and fights
// what comes out, while its agents finish a turn. Keys and clicks are real; only the aim is worked out. Pictures go to
// .data/qa/breakout/.
//   bun scripts/qa/breakout.mjs [tier]
import { mkdir } from "node:fs/promises";
import { bossSays } from "../../core/src/fps/breakout.ts";
import { GUN_IDS } from "../../core/src/fps/guns.ts";
import { launch, ORIGIN, openGame, ready, signUp } from "./lib.mjs";

const { createClient } = await import(
  Bun.resolveSync("rivetkit/client", new URL("../../server/", import.meta.url).pathname)
);
const OUT = ".data/qa/breakout";
const tier = process.argv[2] ?? "medium";
const started = Date.now();
let wrong = 0;
const check = (what, is, extra = "") => {
  if (!is) wrong++;
  const at = ((Date.now() - started) / 1000).toFixed(1).padStart(5);
  console.log(`${at}s ${is ? "ok  " : "FAIL"} ${what} ${extra}`);
};
await mkdir(OUT, { recursive: true });
const browser = await launch(["--autoplay-policy=no-user-gesture-required"]);
const user = await signUp("raid", 8_000_000);
const page = await openGame(browser, user, tier, { viewport: { width: 1280, height: 720 } });
const run = (fn, arg) => page.evaluate(fn, arg);
/** Whether `fn` comes true in the page before `timeout` is up. */
const until = (fn, arg = null, timeout = 15_000) =>
  page.waitForFunction(fn, arg, { timeout, polling: 50 }).then(
    () => true,
    () => false,
  );
const shoot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

try {
  await ready(page);
  await run(() => window.__tm.conn().goTo("town"));
  await until(() => window.__tm.world.room === "town");

  const opened = await run(async () => {
    const got = [];
    // As many as the coins go to.
    for (let i = 0; i < 8; i++) {
      const r = await window.__tmTown.openCases("ship-it", 1).catch(() => null);
      if (!r) break;
      window.__tm.hud.set({ wallet: r.wallet });
      got.push(r.items[0]);
    }
    return got.map((i) => ({ id: i.id, index: i.index, name: i.name, rarity: i.rarity }));
  });
  check("the case gives paint", opened.length > 0, opened.map((o) => o.name).join(", "));

  await page.click(".fps-box button.primary", { timeout: 8000 });
  const isIn = () => {
    const { live, state, store } = window.__tm.fps;
    return live.drawnAt > 0 && state().me?.placed && !store.get().entering;
  };
  check("in", await until(isIn, null, 40_000));
  const owned = await run(() => window.__tm.fps.store.get().ownedSkins);
  check(
    "what the case gave is there to put on",
    opened.every((o) => owned.includes(o.index)),
    owned.join(),
  );

  // From the pause menu, as one would.
  await page.keyboard.press("Escape");
  await until(() => window.__tm.fps.store.get().paused);
  const button = page.locator(".fps-skins button").first();
  if (await button.count()) {
    await button.click();
    check("it goes on", await until(() => Object.keys(window.__tm.fps.store.get().skins).length > 0));
  }
  await page.waitForTimeout(400);
  await shoot("menu");
  await page.locator(".fps-damage-table summary").click();
  check(
    "boss damage for every weapon",
    (await page.locator(".fps-damage-table tbody tr").count()) === GUN_IDS.length,
  );
  await shoot("weapon-damage");

  await page.locator(".fps-menu-main button", { hasText: "Let " }).click();
  check("the gate rattles", await until(() => window.__tm.fps.store.get().breakout?.phase === "soon"));
  await until(() => !window.__tm.fps.store.get().paused, null, 5000);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(900);
  await shoot("inspect");

  // An agent of theirs finishes, on some computer of theirs.
  const client = createClient({ endpoint: `${ORIGIN}/api/rivet` });
  const me = client.player.get([String(user.userId)], { params: { token: user.token } });
  await me.agentsNow({ running: 2, done: [] });
  check(
    "their agents show",
    await until(() => /2 agents/.test(document.querySelector(".fps-agents")?.textContent ?? "")),
  );
  await me.agentsNow({ running: 1, done: [{ source: "claude_code", ranMs: 252_000, at: Date.now() }] });
  check(
    "and that one is done",
    await until(() => /is done/.test(document.querySelector(".fps-agents")?.textContent ?? "")),
  );
  await page.waitForTimeout(500);
  await shoot("agent-done");

  // To where there is something to see: in front of the gate, looking at it.
  await run(() => {
    const { fps, world, route } = window.__tm;
    const door = world.map.find("G")[0];
    const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    let way = null;
    let isThere = false;
    window.__aim = setInterval(() => {
      const { me } = fps.state();
      if (!me?.alive) {
        way = null;
        isThere = false;
        return;
      }
      const { body, arms } = me.fighter;
      const boss = [...fps.live.foes.values()].find((f) => f.kind === "boss" && f.act !== "fall");
      const goal = [door[0] + 1, door[1] + 11];
      if (!isThere) {
        if (!way) {
          let [x, y] = [Math.floor(body.x), Math.floor(body.z)];
          way = (route(world.map, [x, y], goal) ?? []).map((d) => {
            x += STEP[d][0];
            y += STEP[d][1];
            return [x + 0.5, y + 0.5];
          });
        }
        while (way.length > 0 && Math.hypot(way[0][0] - body.x, way[0][1] - body.z) < 0.6) way.shift();
        isThere = way.length === 0;
      }
      const at = isThere ? (boss ?? { x: door[0] + 0.5, z: door[1] + 2 }) : { x: way[0][0], z: way[0][1] };
      window.__there = isThere;
      const far = Math.hypot(at.x - body.x, at.z - body.z);
      fps.controls.yaw = Math.atan2(at.x - body.x, at.z - body.z) - (isThere ? arms.kickYaw : 0);
      fps.controls.pitch = isThere ? Math.atan2(2.6 - (body.y + 1), far) - arms.kickPitch : 0;
    }, 16);
  });
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
  await until(() => window.__there, null, 14_000);
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyW");
  await shoot("gate");

  const bossIs = (act) =>
    [...window.__tm.fps.live.foes.values()].some((f) => f.kind === "boss" && (!act || f.act === act));
  check("it comes up", await until(bossIs, "rise", 20_000));
  await page.waitForTimeout(1500);
  await shoot("rise");
  check("and walks", await until(bossIs, "walk"));
  const hp = () => [...window.__tm.fps.live.foes.values()].find((f) => f.kind === "boss")?.hp ?? 0;
  const before = await run(hp);
  let seen = { slam: false, volley: false, orbs: false, robots: false, hurt: false, down: false };
  for (let i = 0; i < 130; i++) {
    await page.mouse.down();
    await page.waitForTimeout(50);
    await page.mouse.up();
    await page.waitForTimeout(120);
    const now = await run(() => {
      const { live, store } = window.__tm.fps;
      const foes = [...live.foes.values()];
      const boss = foes.find((f) => f.kind === "boss");
      return {
        slam: boss?.act === "slam" && boss.since > 500 && boss.since < 900,
        volley: boss?.act === "volley",
        orbs: live.orbs.some((o) => o.kind === "boss"),
        robots: foes.some((f) => f.kind === "minion"),
        hurt: store.get().hp < 100,
        down: !store.get().alive,
      };
    });
    for (const k of Object.keys(seen)) {
      if (!now[k] || seen[k]) continue;
      seen = { ...seen, [k]: true };
      await shoot(k);
    }
    if (i === 5) await shoot("boss-hit");
    if (i === 40) await shoot("fight");
  }
  const after = await run(hp);
  check("shots tell on it", after < before, `${before.toFixed(3)} to ${after.toFixed(3)}`);
  const dealt = await run(() => window.__tm.fps.store.get().bossDamage.pistol);
  check(
    "your pistol damage is on the HUD",
    dealt > 0 && (await page.locator(".fps-boss-damage b").first().textContent()) === bossSays(dealt),
  );
  for (const [k, is] of Object.entries(seen)) if (k !== "down" && k !== "slam") check(`seen: ${k}`, is);
  const { corrections, perf } = await run(() => ({
    corrections: window.__tm.fps.state().me.corrections,
    perf: window.__tm.perf.fps,
  }));
  check(
    "never put right by the server",
    corrections === 0,
    `${corrections}, at ${Math.round(perf ?? 0)} fps`,
  );

  // How it ends takes minutes to earn: here it is only looked at.
  await run((id) => {
    const { store } = window.__tm.fps;
    const b = store.get().breakout;
    const tally = [
      { id, damage: 52e6 },
      { id: -1, damage: 31e6 },
    ];
    store.set({ breakout: { ...b, phase: "over", won: true, tally, raid: { off: 83e6, left: 9.7e9 } } });
  }, user.userId);
  await page.waitForTimeout(700);
  await shoot("won");
  check(
    "and who did what to it",
    (await page.locator(".fps-round").textContent()).includes(`${bossSays(52e6)} dmg`),
  );
  // Out again: the last one gone ends it, and what was done to the boss comes off it in the raid.
  const shotOff = () => window.__tmTown.raid().then((r) => ({ shots: r.shots, damage: r.damage, hp: r.hp }));
  const raidBefore = await run(shotOff);
  await page.keyboard.press("Escape");
  await page.locator(".fps-menu-main button", { hasText: "Leave the fight" }).click();
  let raidAfter = raidBefore;
  for (let i = 0; i < 40 && raidAfter.shots === raidBefore.shots; i++) {
    await page.waitForTimeout(250);
    raidAfter = await run(shotOff);
  }
  check(
    "what you shot off it is off it in the raid",
    raidAfter.shots - raidBefore.shots === dealt && raidAfter.damage - raidBefore.damage === dealt,
    `${bossSays(dealt)} of ${bossSays(raidAfter.hp)}`,
  );
  check(
    "nothing in the console",
    page.errors.length === 0,
    [...new Set(page.errors)].slice(0, 4).join(" | ").slice(0, 900),
  );
} catch (e) {
  wrong++;
  console.log("FAIL", String(e).slice(0, 900));
  await shoot("failed").catch(() => {});
} finally {
  await browser.close().catch(() => {});
}
console.log(wrong ? `${wrong} wrong` : "all well");
process.exit(wrong ? 1 : 0);
