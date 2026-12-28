/**
 * The driving and the calm HUD have stylesheets of their own, and the page has them all at once: a rule there for a
 * class that something else wears too lands on that as well. A plain `.label` for the big map once made every label in
 * town glow, and pushed it off whoever it was over.
 */
import { expect, test } from "bun:test";
import { Glob } from "bun";

const SRC = new URL("../src/", import.meta.url).pathname;
/** What wears a class: `className`, and what the labels over the 3D world are made with. */
const WORN = /(?:className\s*=\s*\{?|\.make\()["'`]([a-z][a-z0-9 _-]*)/g;
const files = [...new Glob("**/*.{ts,tsx}").scanSync(SRC)];

const wornIn = async (own: (file: string) => boolean): Promise<Set<string>> => {
  const out = new Set<string>();
  for (const file of files.filter((f) => !own(f)))
    for (const [, names] of (await Bun.file(SRC + file).text()).matchAll(WORN))
      for (const name of names!.split(" ")) if (name) out.add(name);
  return out;
};

test.each(["drive.css", "races.css"])(
  "%s has no rule that lands on what is not the drive's",
  async (sheet) => {
    const worn = await wornIn((f) => f.startsWith("hud/drive/"));
    const css = (await Bun.file(`${SRC}hud/drive/${sheet}`).text()).replace(/\/\*[\s\S]*?\*\//g, "");
    const leaks: string[] = [];
    for (const [, selectors] of css.matchAll(/([^{}]+)\{/g))
      for (const one of selectors!.split(",").map((s) => s.trim())) {
        if (one.startsWith("@") || one.startsWith(":root")) continue;
        const names = [...one.matchAll(/\.([a-z][a-z0-9_-]*)/g)].map(([, name]) => name!);
        // One class of its own anywhere in it keeps a rule at home.
        const isOwn = names.some((n) => !worn.has(n) || n.startsWith("drive-") || n === "view-key");
        if (names.length && !isOwn) leaks.push(one);
      }
    expect(leaks).toEqual([]);
  },
);
