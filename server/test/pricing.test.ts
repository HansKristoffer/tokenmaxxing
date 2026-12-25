import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { computeRowCostUsd, type ModelPrice, PricingCache, roundUsd } from "../src/pricing.ts";
import { stubFetch } from "./stub-fetch.ts";

const KNOWN_MODEL = "claude-haiku-4-5-20251001";

afterEach(() => mock.restore());

describe("the vendored snapshot", () => {
  test("filters out the sample_spec entry", () => {
    expect(new PricingCache().lookup("sample_spec")).toBeNull();
  });
});

describe("computeRowCostUsd", () => {
  test("adds up the four kinds of tokens at their own rates, without rounding", () => {
    const price: ModelPrice = { input: 5e-6, output: 3e-5, cacheCreation: 6e-6, cacheRead: 5e-7 };
    // The Codex parser has taken cached input out of `input` already, so nothing is paid for twice.
    const row = { input: 2_000, output: 500, cacheCreation: 200, cacheRead: 8_001 };
    // 0.01 + 0.015 + 0.0012 + 0.0040005
    expect(computeRowCostUsd(row, price)).toBeCloseTo(0.0302005, 10);
  });

  test("aggregate-zero row yields zero cost", () => {
    const cache = new PricingCache();
    const price = cache.lookup("claude-opus-4-7")!;
    const row = {
      input: 0,
      output: 0,
      cacheCreation: 0,
      cacheRead: 0,
    };
    expect(computeRowCostUsd(row, price)).toBe(0);
  });
});

describe("roundUsd", () => {
  test("rounds to 4 decimal places", () => {
    expect(roundUsd(0.12345)).toBe(0.1235);
    expect(roundUsd(0.12344)).toBe(0.1234);
    expect(roundUsd(10.935)).toBe(10.935);
    expect(roundUsd(0)).toBe(0);
  });
});

describe("PricingCache.lookup", () => {
  let cache: PricingCache;

  beforeEach(() => {
    cache = new PricingCache();
  });

  test("case-insensitive match", () => {
    const lower = cache.lookup("claude-opus-4-7");
    const upper = cache.lookup("Claude-Opus-4-7");
    const mixed = cache.lookup("CLAUDE-OPUS-4-7");
    expect(lower).not.toBeNull();
    expect(upper).toEqual(lower!);
    expect(mixed).toEqual(lower!);
  });

  test("strips anthropic/ prefix", () => {
    const direct = cache.lookup("claude-opus-4-7");
    const prefixed = cache.lookup("anthropic/claude-opus-4-7");
    expect(prefixed).not.toBeNull();
    expect(prefixed).toEqual(direct!);
  });

  test("strips openai/ prefix", () => {
    const direct = cache.lookup("gpt-5.5");
    expect(direct).not.toBeNull();
    expect(cache.lookup("openai/gpt-5.5")).toEqual(direct!);
  });

  test("effort variants use their priced base model, including thinking and provider prefixes", () => {
    for (const [variant, base] of [
      ["gpt-5.5-high", "gpt-5.5"],
      ["gpt-5.4-medium", "gpt-5.4"],
      ["gpt-5.6-sol-xhigh", "gpt-5.6-sol"],
      ["gpt-5.6-luna-high", "gpt-5.6-luna"],
      ["gpt-5.6-terra-medium", "gpt-5.6-terra"],
      ["claude-opus-5-thinking-high", "claude-opus-5"],
      ["anthropic/claude-opus-4-8-thinking-xhigh", "claude-opus-4-8"],
      ["vercel_ai_gateway/openai/gpt-5.5-high", "gpt-5.5"],
      ["some_router/eu/openai/gpt-5.5-high", "gpt-5.5"],
    ]) {
      expect(cache.lookup(base!)).not.toBeNull();
      expect(cache.lookup(variant!)).toEqual(cache.lookup(base!));
    }
  });

  test("normalization preserves separately priced variants and fast or max tiers", async () => {
    stubFetch(() => ({
      "grok-example": { input_cost_per_token: 1, output_cost_per_token: 2 },
      "grok-example-fast": { input_cost_per_token: 3, output_cost_per_token: 4 },
      "grok-example-high": { input_cost_per_token: 5, output_cost_per_token: 6 },
    }));
    await cache.refreshFromUpstream();
    expect(cache.lookup("grok-example-high")!.input).toBe(5);
    expect(cache.lookup("grok-example-medium-fast")!.input).toBe(3);
    expect(cache.lookup("grok-example-max")).toBeNull();
    expect(cache.lookup("grok-example-thinking-max")).toBeNull();
    expect(cache.lookup("missing-medium-fast")).toBeNull();
  });

  test("unknown model returns null", () => {
    expect(cache.lookup("totally-fake-model-xyz")).toBeNull();
  });
});

describe("PricingCache.refreshFromUpstream", () => {
  test("falls back gracefully when fetch fails", async () => {
    const fetched = stubFetch(() => new Error("simulated network failure"));

    const cache = new PricingCache();
    const baselinePrice = cache.lookup(KNOWN_MODEL);
    expect(baselinePrice).not.toBeNull();

    const result = await cache.refreshFromUpstream();
    expect(fetched).toHaveBeenCalled();
    expect(result.failed).toBe(true);
    // Existing data stays usable.
    expect(cache.lookup(KNOWN_MODEL)).toEqual(baselinePrice!);
  });

  test("falls back gracefully when fetch returns non-OK", async () => {
    stubFetch(() => ({}), false);

    const cache = new PricingCache();
    const result = await cache.refreshFromUpstream();
    expect(result.failed).toBe(true);
  });

  test("swaps map when fetch succeeds with valid JSON", async () => {
    const fetched = stubFetch(() => ({
      "fake-test-model-9000": {
        input_cost_per_token: 1,
        output_cost_per_token: 2,
        cache_creation_input_token_cost: 0.5,
        cache_read_input_token_cost: 0.1,
      },
    }));

    const cache = new PricingCache();
    const result = await cache.refreshFromUpstream();
    expect(result.failed).toBe(false);
    expect(result.updated).toBe(1);
    expect(fetched.mock.lastCall![0]).toContain("BerriAI/litellm");
    const p = cache.lookup("fake-test-model-9000");
    expect(p).toEqual({
      input: 1,
      output: 2,
      cacheCreation: 0.5,
      cacheRead: 0.1,
    });
    // Old entry is gone.
    expect(cache.lookup(KNOWN_MODEL)).toBeNull();
  });

  test("keeps old map if upstream returns empty", async () => {
    stubFetch(() => ({}));

    const cache = new PricingCache();
    const result = await cache.refreshFromUpstream();
    expect(result.failed).toBe(true);
    expect(cache.lookup(KNOWN_MODEL)).not.toBeNull();
  });
});

describe("price aliases for models LiteLLM does not publish", () => {
  test("codex-auto-review prices as gpt-5-codex instead of silently $0", () => {
    const cache = new PricingCache();
    const target = cache.lookup("gpt-5-codex");
    expect(target).not.toBeNull();
    expect(cache.lookup("codex-auto-review")).toEqual(target);
  });

  test("an alias never shadows a real upstream price", async () => {
    stubFetch(() => ({
      "gpt-5-codex": { input_cost_per_token: 1, output_cost_per_token: 2 },
      "codex-auto-review": { input_cost_per_token: 3, output_cost_per_token: 4 },
    }));
    const cache = new PricingCache();
    await cache.refreshFromUpstream();
    expect(cache.lookup("codex-auto-review")!.input).toBe(3);
  });
});
