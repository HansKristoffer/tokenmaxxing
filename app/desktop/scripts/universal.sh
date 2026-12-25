#!/usr/bin/env bash
# Joins the two halves of the macOS app, compiled apart by release.yml's app-binary job and downloaded into $1,
# into the universal binary `tauri bundle` packs, and builds the universal sync helper beside it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
halves="$(cd "$1" && pwd)"
out="$ROOT/app/desktop/src-tauri/target/universal-apple-darwin/release"
mkdir -p "$out"
lipo -create -output "$out/tokenmaxxing" \
  "$halves/app-aarch64-apple-darwin/tokenmaxxing" "$halves/app-x86_64-apple-darwin/tokenmaxxing"
chmod +x "$out/tokenmaxxing"
lipo "$out/tokenmaxxing" -verify_arch arm64 x86_64
TAURI_ENV_TARGET_TRIPLE=universal-apple-darwin bun "$ROOT/app/desktop/scripts/helper.ts"
