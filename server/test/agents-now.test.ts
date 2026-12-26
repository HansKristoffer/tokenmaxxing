import { describe, expect, test } from "bun:test";
import { type AgentsNow, DONE_MOST, REPORT_STALE_MS, RUNNING_MOST } from "@tokenmaxxing/core/agents-now.ts";
import { AgentCounts } from "../src/agents-counts.ts";
import { eventually } from "./eventually.ts";
import { admit, as, client, rich, signUp, veteran } from "./rivet.ts";
import { connect } from "./world-client.ts";

const report = (running: number, done: AgentsNow["done"] = []) => ({ running, done });
const finished = () => ({ source: "codex" as const, ranMs: 1_000, at: Date.now() });

/** A tab on the world, and what it has heard of agents. */
async function tab(token: string) {
  const c = await connect(token);
  const heard: AgentsNow[] = [];
  c.conn.on("agents", (a: AgentsNow) => heard.push(a));
  return { ...c, heard };
}

/** A computer linked to `u`, as its own `player` handle. */
async function linked(u: Awaited<ReturnType<typeof signUp>>) {
  const code = await as(u.token).player(u.userId).mintLinkCode();
  const r = await client.player.get([String(u.userId)]).redeemLinkCode(code, "box", "linux");
  return as(r.token).player(u.userId);
}

describe("agentsNow", () => {
  test("reaches every tab of mine, and nobody else's", async () => {
    const me = await signUp("agentme");
    const other = await signUp("agentother");
    const [a, b, them] = [await tab(me.token), await tab(me.token), await tab(other.token)];

    const done = finished();
    await as(me.token)
      .player(me.userId)
      .agentsNow(report(2, [done]));
    await eventually(() => {
      expect(a.heard).toEqual([{ running: 2, done: [done] }]);
      expect(b.heard).toEqual(a.heard);
    });
    // Their own news comes after anything of mine would have.
    await as(other.token).player(other.userId).agentsNow(report(1));
    await eventually(() => expect(them.heard).toEqual([{ running: 1, done: [] }]));
    expect(a.heard).toHaveLength(1);
  });

  test("two computers are summed, and a tab that joins later is told the count", async () => {
    const me = await signUp("agenttwo");
    const app = as(me.token).player(me.userId);
    const box = await linked(me);
    const first = await tab(me.token);
    expect(first.snap.agents).toEqual({ running: 0, done: [] });

    await app.agentsNow(report(2));
    await box.agentsNow(report(3, [finished()]));
    await eventually(() =>
      expect(first.heard.at(-1)).toMatchObject({ running: 5, done: [{ source: "codex" }] }),
    );
    expect((await tab(me.token)).snap.agents).toEqual({ running: 5, done: [] });

    await box.agentsNow(report(0));
    await eventually(() => expect(first.heard.at(-1)).toEqual({ running: 2, done: [] }));
  });

  test("a room sent whole again carries each one's own count, not someone else's", async () => {
    const owner = await rich("agentboss", 2000);
    const company = await owner.town.createCompany("Agents");
    const mate = await rich("agentmate");
    await admit(owner, mate, company.id);
    const [o, m] = [await tab(owner.token), await tab(mate.token)];
    await owner.player(owner.userId).agentsNow(report(4));
    await eventually(() => expect(o.heard).toHaveLength(1));

    // A new member with an office adds a door: everyone in the building gets it again, from one snapshot.
    const newcomer = await rich("agentnew");
    await veteran(newcomer);
    const before = [o.events.snapshots.length, m.events.snapshots.length];
    await admit(owner, newcomer, company.id);
    await eventually(() => {
      expect(o.events.snapshots.length).toBeGreaterThan(before[0]!);
      expect(m.events.snapshots.length).toBeGreaterThan(before[1]!);
    });
    expect(o.events.snapshots.at(-1)!.agents).toEqual({ running: 4, done: [] });
    expect(m.events.snapshots.at(-1)!.agents).toEqual({ running: 0, done: [] });
    expect(m.heard).toEqual([]);
  });

  test("garbage is refused", async () => {
    const me = await signUp("agentjunk");
    const app = as(me.token).player(me.userId);
    const junk: unknown[] = [
      null,
      "2",
      {},
      report(-1),
      report(RUNNING_MOST + 1),
      report(1.5),
      { running: 1, done: [{ source: "cursor_local", ranMs: 1, at: Date.now() }] },
      report(1, Array.from({ length: DONE_MOST + 1 }, finished)),
    ];
    for (const raw of junk) await expect(app.agentsNow(raw)).rejects.toMatchObject({ code: "invalid_body" });
  });

  test("only my computers may say it", async () => {
    const me = await signUp("agentwho");
    const other = await signUp("agentnot");
    const code = await as(me.token).player(me.userId).mintLoginCode();
    const session = await client.player.get([String(me.userId)]).redeemLoginCode(code);
    await expect(client.player.get([String(me.userId)]).agentsNow(report(1))).rejects.toMatchObject({
      code: "unauthorized",
    });
    await expect(as(other.token).player(me.userId).agentsNow(report(1))).rejects.toMatchObject({
      code: "unauthorized",
    });
    await expect(as(session).player(me.userId).agentsNow(report(1))).rejects.toMatchObject({
      code: "unauthorized",
    });
    // Nor past the player, straight to the world.
    await expect(as(me.token).world.agentsNow(me.userId, 1, report(1))).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(client.world.getOrCreate(["main"]).agentsNow(me.userId, 1, report(1))).rejects.toMatchObject(
      { code: "forbidden" },
    );
  });

  test("a computer that keeps on saying it is slowed down", async () => {
    const me = await signUp("agentchatty");
    const app = as(me.token).player(me.userId);
    const results = await Promise.allSettled(Array.from({ length: 40 }, () => app.agentsNow(report(1))));
    const refused = results.filter((r) => r.status === "rejected");
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.length).toBeLessThan(results.length);
    for (const r of refused) expect(r.reason).toMatchObject({ code: "rate_limited" });
    // Its own count only: another computer of mine is still heard.
    await (await linked(me)).agentsNow(report(1));
  });
});

describe("AgentCounts", () => {
  test("a computer gone silent drops out, and whose count changed is said once", () => {
    const counts = new AgentCounts();
    counts.say(1, 1, 2, 0);
    counts.say(1, 2, 3, 60_000);
    counts.say(2, 1, 1, 60_000);
    expect(counts.running(1, 60_000)).toBe(5);
    expect(counts.lapse(REPORT_STALE_MS - 1)).toEqual([]);
    expect(counts.running(1, REPORT_STALE_MS)).toBe(3);
    expect(counts.lapse(REPORT_STALE_MS)).toEqual([1]);
    expect(counts.lapse(REPORT_STALE_MS)).toEqual([]);
    expect(counts.lapse(60_000 + REPORT_STALE_MS)).toEqual([1, 2]);
    expect(counts.running(1, 60_000 + REPORT_STALE_MS)).toBe(0);
  });

  test("never more than a report may say, and nothing kept for none", () => {
    const counts = new AgentCounts();
    counts.say(1, 1, RUNNING_MOST, 0);
    counts.say(1, 2, RUNNING_MOST, 0);
    expect(counts.running(1, 0)).toBe(RUNNING_MOST);
    counts.say(1, 1, 0, 0);
    counts.say(1, 2, 0, 0);
    expect(counts.running(1, 0)).toBe(0);
    expect(counts.lapse(REPORT_STALE_MS)).toEqual([]);
  });
});
