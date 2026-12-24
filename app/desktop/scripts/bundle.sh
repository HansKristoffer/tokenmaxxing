#!/usr/bin/env bash
# tauri-action always runs `<tauriScript> build …`. In a release the app is already compiled (universal.sh), so
# this runs `tauri bundle …` instead: packs, signs and notarizes it, and never calls cargo build.
set -euo pipefail
[ "${1:-}" = build ] || { echo "expected 'build' first, got: $*" >&2; exit 1; }
shift
exec bunx tauri bundle "$@"
