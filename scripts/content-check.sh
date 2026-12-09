#!/usr/bin/env bash
# Fails if the lesson JSON doesn't match what content-src/ builds (someone edited one without the other).
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
status=0
for f in content-src/*.txt; do
  name="$(basename "$f" .txt)"
  node scripts/build-stage.mjs "$f" "$TMP/$name.json" >/dev/null
  if ! cmp -s "$TMP/$name.json" "src/content/course/$name.json"; then
    echo "Out of date: src/content/course/$name.json doesn't match $f. Run: npm run content:build" >&2
    status=1
  fi
done
[ "$status" -eq 0 ] && echo "Lesson content is in sync with content-src/."
exit "$status"
