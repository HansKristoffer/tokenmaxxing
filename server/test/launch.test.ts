import { afterEach, expect, mock, test } from "bun:test";
import { type Launch, OPENROUTER_MODELS } from "@tokenmaxxing/core/launch.ts";
import { checkModels } from "../src/launch.ts";
import { stubFetch } from "./stub-fetch.ts";

const now = Date.UTC(2026, 9, 27, 6, 0);
const list = {
  data: [
    {
      id: "openai/gpt-6.1-terra",
      name: "OpenAI: GPT-6.1 Terra",
      created: (now - 3_600_000) / 1000,
      description: "Terra. Mid-tier.",
      pricing: { prompt: "0.000001", completion: "0.000005", input_cache_read: "0.00000005" },
    },
  ],
};
/** Answers OpenRouter's list with `reply` (an Error fails). */
const answer = (reply: unknown) =>
  stubFetch((url) => (url === OPENROUTER_MODELS ? reply : new Error(`unexpected ${url}`)));
afterEach(() => mock.restore());
const prev: Launch[] = [
  {
    provider: "kimi",
    model: "K3",
    id: "",
    price: { input: null, output: null, cache: null },
    tagline: "Hi.",
    at: 1,
  },
];

test("reads OpenRouter's list into launches, and every pool model for the graveyard", async () => {
  answer(list);
  const read = await checkModels([], now);
  expect(read.pool?.map((m) => m.id)).toEqual(["openai/gpt-6.1-terra"]);
  expect(read.launches).toEqual([
    {
      provider: "codex",
      model: "GPT-6.1 Terra",
      id: "openai/gpt-6.1-terra",
      price: { input: 1, output: 5, cache: 0.05 },
      tagline: "Terra.",
      at: now - 3_600_000,
    },
  ]);
});

test("a failed read keeps what we had, and tells the graveyard nothing", async () => {
  answer({ error: "rate limited" });
  const read = await checkModels(prev, now);
  expect(read.launches).toBe(prev);
  expect(read.pool).toBeNull();
});
