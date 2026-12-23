/**
 * What `bun compile` compiles (`server/scripts/build.ts`): one executable for both production processes.
 * Run bare it is `start.ts`, which runs it again as `server main` for `main.ts`.
 */
if (process.argv[2] === "main") await import("./main.ts");
else await import("./start.ts");

export {};
