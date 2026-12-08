#!/usr/bin/env bash
# Publish the current code as an update for phones on the same runtime version (app version).
# The phone picks it up the next time Sheng opens with Tailscale on (applies on the launch after).
set -euo pipefail
cd "$(dirname "$0")/.."
RUNTIME="$(node -p "require('./app.json').expo.version")"
OUT="$(mktemp -d)"
npx expo export --platform ios --output-dir "$OUT" >/dev/null
npx expo config --json --type public > "$OUT/expoConfig.json"
DEST="updates/$RUNTIME/$(date +%s)"
mkdir -p "$(dirname "$DEST")"
mv "$OUT" "$DEST"
echo "Published update for runtime $RUNTIME at $DEST"
