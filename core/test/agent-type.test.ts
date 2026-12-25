import { describe, expect, test } from "bun:test";
import { type AgentFacts, agentTypeOf, workHours } from "../src/agentType.ts";

const base: AgentFacts = {
  activeDays: 20,
  activeHours: 40,
  parallelism: 1.5,
  peakAgents: 3,
  subShare: 0.1,
  turnsPerPrompt: 15,
};
const id = (f: Partial<AgentFacts>) => agentTypeOf({ ...base, ...f }).id;

describe("agent types", () => {
  test("the fallback is the sprinter", () => expect(id({})).toBe("sprinter"));

  test("apprentice: under 5 active days or 5 active hours", () => {
    expect(id({ activeDays: 4 })).toBe("apprentice");
    expect(id({ activeDays: 5, activeHours: 20 })).toBe("sprinter");
    expect(id({ activeHours: 4.9 })).toBe("apprentice");
    expect(id({ activeHours: 5 })).not.toBe("apprentice");
    // It beats every later rule.
    expect(id({ activeDays: 1, parallelism: 9 })).toBe("apprentice");
  });

  test("swarm commander: 2.5 agents at once or 35% subagents", () => {
    expect(id({ parallelism: 2.49 })).toBe("sprinter");
    expect(id({ parallelism: 2.5 })).toBe("swarm");
    expect(id({ subShare: 0.34 })).toBe("sprinter");
    expect(id({ subShare: 0.35 })).toBe("swarm");
    expect(id({ parallelism: 3, activeHours: 200 })).toBe("swarm");
  });

  test("marathoner: 5 active hours a day", () => {
    expect(id({ activeDays: 10, activeHours: 49 })).toBe("sprinter");
    expect(id({ activeDays: 10, activeHours: 50 })).toBe("marathoner");
  });

  test("delegator at 30 turns a prompt, pair programmer at 8", () => {
    expect(id({ turnsPerPrompt: 29.9 })).toBe("sprinter");
    expect(id({ turnsPerPrompt: 30 })).toBe("delegator");
    expect(id({ turnsPerPrompt: 8.1 })).toBe("sprinter");
    expect(id({ turnsPerPrompt: 8 })).toBe("pair");
    // No prompts: neither.
    expect(id({ turnsPerPrompt: null })).toBe("sprinter");
  });
});

describe("work hours", () => {
  const at = (...pairs: [number, number][]) => {
    const h = Array<number>(24).fill(0);
    for (const [hour, n] of pairs) h[hour] = n;
    return h;
  };

  test("nothing counted is nothing", () => expect(workHours(Array(24).fill(0))).toBeNull());

  test("owl: half or more from 22:00 to 05:00", () => {
    expect(workHours(at([22, 5], [12, 5]))?.id).toBe("owl");
    expect(workHours(at([4, 5], [12, 6]))?.id).toBe("day");
    expect(workHours(at([5, 5], [4, 5]))?.id).toBe("owl");
    expect(workHours(at([21, 10]))?.id).toBe("day");
  });

  test("lark: half or more from 05:00 to 09:00", () => {
    expect(workHours(at([5, 5], [12, 5]))?.id).toBe("lark");
    expect(workHours(at([8, 5], [9, 6]))?.id).toBe("day");
    expect(workHours(at([9, 10]))?.id).toBe("day");
  });
});
