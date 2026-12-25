import { expect, test } from "bun:test";
import { parseChatText, parseCompanyName } from "../src/validate.ts";

test("a company name can't be blank to the eye, hide characters or flip the text after it", () => {
  expect(parseCompanyName("\u200b")).toBeNull();
  expect(parseCompanyName(" \u2060\ufeff ")).toBeNull();
  expect(parseCompanyName("a\u202eb")).toBe("ab");
  expect(parseCompanyName("  Acme   Inc ")).toBe("Acme Inc");
});

test("a chat line needs something to see, and can't flip text; joined emoji stay whole", () => {
  expect(parseChatText("\u200b")).toBeNull();
  expect(parseChatText("\u200d \u200e")).toBeNull();
  expect(parseChatText("a\u202eb")).toBe("ab");
  expect(parseChatText("👩\u200d💻 hi")).toBe("👩\u200d💻 hi");
});
