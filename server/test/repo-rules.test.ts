/**
 * Rules about the repository that would otherwise be a note asking someone to remember them.
 */
import { expect, test } from "bun:test";
import { join } from "node:path";
import rootPkg from "../../package.json" with { type: "json" };
import serverPkg from "../package.json" with { type: "json" };

const ROOT = join(import.meta.dir, "../..");
const read = (path: string) => Bun.file(join(ROOT, path)).text();

test("docs/ holds text only: screenshots and videos go in the PR, not the tree", () => {
  const listed = Bun.spawnSync(["git", "ls-files", "docs"], { cwd: ROOT }).stdout.toString();
  const binaries = listed.split("\n").filter((path) => /\.(png|jpe?g|gif|webp|mp4|mov|webm)$/i.test(path));
  expect(binaries).toEqual([]);
});

test("the Docker image runs the Bun the repo pins", async () => {
  const dockerBun = (await read("Dockerfile")).match(/^ARG BUN_VERSION=(\S+)$/m)?.[1];
  expect(`bun@${dockerBun}`).toBe(rootPkg.packageManager);
});

test("the types are those of the Bun the repo pins", () => {
  expect(`bun@${rootPkg.devDependencies["@types/bun"]}`).toBe(rootPkg.packageManager);
});

test("start.ts mirrors the RivetKit the server runs: re-check its engine env and config on an upgrade", async () => {
  const mirrored = (await read("server/src/start.ts")).match(/RivetKit (\d+\.\d+\.\d+) passes/)?.[1];
  expect(mirrored).toBe(serverPkg.dependencies.rivetkit);
});

/** Every variable `server/src` reads: `process.env.X`, `env.X`, `envInt(env, "X")`, `feedOff("X")`. */
async function serverEnvReads(): Promise<Set<string>> {
  const reads = new Set<string>();
  const patterns = [
    /(?:process\.env|\benv)\.([A-Z][A-Z0-9_]+)/g,
    /envInt\(\s*\w+,\s*"([A-Z][A-Z0-9_]+)"/g,
    /feedOff\("([A-Z][A-Z0-9_]+)"\)/g,
  ];
  for (const path of new Bun.Glob("server/src/**/*.ts").scanSync(ROOT)) {
    const source = await read(path);
    for (const pattern of patterns) for (const m of source.matchAll(pattern)) reads.add(m[1]!);
  }
  return reads;
}

test(".env.example lists every variable the server reads, and nothing it doesn't", async () => {
  const reads = await serverEnvReads();
  const listed = new Set(
    [...(await read(".env.example")).matchAll(/^# ?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]!),
  );
  expect([...reads].filter((name) => !listed.has(name))).toEqual([]);
  // RivetKit's native side reads the RIVET ones, not our code.
  expect([...listed].filter((name) => !reads.has(name) && !name.startsWith("RIVET"))).toEqual([]);
});
