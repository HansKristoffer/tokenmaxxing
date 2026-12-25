/**
 * Builds the production server into `server/dist/` (the Dockerfile copies it into the image):
 *
 *   server         the server compiled to machine code (`bun compile`), without the JIT
 *   rivet-engine   the engine from RivetKit's npm package, which `start.ts` runs
 *   web/           the game and the admin page, bundled
 *   site/          the marketing site (`bun run site:build` first)
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { bundleGame } from "../src/game.ts";

const SERVER = join(import.meta.dir, "..");
const DIST = join(SERVER, "dist");
const SITE = join(SERVER, "../site/dist");

if (!existsSync(SITE)) throw new Error("build the site first: bun run site:build");
rmSync(DIST, { recursive: true, force: true });
cpSync(SITE, join(DIST, "site"), { recursive: true });
await bundleGame({ development: false, outdir: join(DIST, "web") });

// `@rivetkit/engine-cli` is RivetKit's dependency, not ours, so it is resolved from there.
const rivetkit = Bun.resolveSync("rivetkit", SERVER);
const { getEnginePath } = await import(Bun.resolveSync("@rivetkit/engine-cli", dirname(rivetkit)));
cpSync(getEnginePath(), join(DIST, "rivet-engine"));

// It minifies; `--keep-names` keeps function names in the stack traces of the logs.
const flags = ["--production", "--keep-names", "--no-compile-function-source"];
const compile = Bun.spawnSync(
  [process.execPath, "compile", ...flags, "src/compiled.ts", "--outfile", "dist/server"],
  { cwd: SERVER, stdio: ["ignore", "inherit", "inherit"] },
);
process.exit(compile.exitCode);
