# syntax=docker/dockerfile:1
# Server image for Railway (railway.json builds this). The first stage compiles the server to machine
# code with `bun compile`, bundles the game (web/) and builds the marketing site (site/, Astro); the
# second holds only what that left in server/dist (server/scripts/build.ts).
ARG BUN_VERSION=1.5.0
FROM oven/bun:${BUN_VERSION}-slim AS build
WORKDIR /app

COPY package.json bun.lock ./
COPY core/package.json core/
COPY server/package.json server/
COPY web/package.json web/
COPY site/package.json site/
COPY app/helper/package.json app/helper/
# --ignore-scripts: the engine and runtime ship prebuilt per platform; the one script is a native
# better-sqlite3 build pulled in by an optional RivetKit feature we don't use.
RUN bun install --frozen-lockfile --production --ignore-scripts

# `bun compile` type checks the server with its tsconfig, which extends the root one.
COPY tsconfig.base.json ./
COPY core core
COPY server server
COPY web web
COPY site site
# The game shows the changelog after an update (web/src/changelog.ts).
COPY CHANGELOG.md ./
RUN bun run site:build && bun run server:build

FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app
COPY --from=build /app/server/dist ./

# Mount the Railway volume at /data: the engine keeps every actor's state and SQLite there,
# and company logos go next to it in /data/logos.
# The RIVET* vars are read by RivetKit's native side and the engine it starts, so they must be
# real environment.
# Log level warn: an engine hiccup shows up first as a warning ("slow sqlite transaction",
# "sqlite response lost after websocket disconnect", "Actor tunnel aborted the request").
# TCP_NODELAY on the engine's sockets: actors and the engine talk over loopback, and without it
# the engine's replies wait on delayed ACKs, ~40 ms on every actor call. (The runner's side of
# that connection has no such switch.)
# RIVET_ENGINE_BINARY_PATH: a compiled server has no node_modules to find the engine in.
# NODE_ENV is compiled in where code reads it as `process.env.NODE_ENV`; config.ts reads it here.
# Runs as root because Railway mounts volumes root-owned.
ENV NODE_ENV=production \
    PORT=8787 \
    RIVETKIT_STORAGE_PATH=/data/rivet \
    RIVET_LOG_LEVEL=warn \
    RIVET__GUARD__TCP_NODELAY=true \
    RIVET_ENGINE_BINARY_PATH=/app/rivet-engine
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# server/src/start.ts: runs the engine itself and restarts main.ts on it when a start fails (see there).
CMD ["./server"]
