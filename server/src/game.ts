import { basename, dirname, join } from "node:path";

const WEB = join(import.meta.dir, "../../web");

/** Bundles the game and the admin page from `web/`; with `outdir` the files are written there too. */
export async function bundleGame(options: {
  development: boolean;
  outdir?: string;
}): Promise<Bun.BuildArtifact[]> {
  const built = await Bun.build({
    entrypoints: [join(WEB, "index.html"), join(WEB, "admin.html")],
    outdir: options.outdir,
    target: "browser",
    // The 3D renderer (Three.js) is a dynamic import: its own chunk, fetched only on the 3D tiers.
    splitting: true,
    minify: !options.development,
    sourcemap: options.development ? "inline" : "none",
  });
  if (!built.success) throw new AggregateError(built.logs, "building the game failed");
  return built.outputs;
}

/** Every file under `dir`, by its path from there (`/index.html`). */
export function filesIn(dir: string): Map<string, Blob> {
  const files = new Map<string, Blob>();
  for (const path of new Bun.Glob("**/*").scanSync(dir)) files.set(`/${path}`, Bun.file(join(dir, path)));
  return files;
}

/**
 * The game's files by URL path. The compiled server has them on disk next to it (`server/scripts/build.ts`);
 * from source they are bundled now.
 */
export async function gameFiles(development: boolean): Promise<Map<string, Blob>> {
  if (Bun.isStandaloneExecutable) return filesIn(join(dirname(process.execPath), "web"));
  return new Map((await bundleGame({ development })).map((o) => [`/${basename(o.path)}`, o]));
}
