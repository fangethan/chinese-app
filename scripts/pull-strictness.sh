#!/usr/bin/env bash
# Copy strictness recordings saved in the app (dev build, booted simulator) into strictness-fixtures/.
# The folder is gitignored: these are recordings of your voice and must not be committed.
set -euo pipefail
cd "$(dirname "$0")/.."
data=$(xcrun simctl get_app_container booted com.personal.sheng data)
src="$data/Documents/strictness"
if [ ! -d "$src" ]; then
  echo "No recordings yet: use 'Save as correct' / 'Save as mistake' in the app first." >&2
  exit 1
fi
mkdir -p strictness-fixtures
cp "$src"/*.wav "$src"/manifest.json strictness-fixtures/
echo "Copied $(ls "$src"/*.wav | wc -l | tr -d ' ') recordings to strictness-fixtures/"
