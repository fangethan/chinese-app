#!/usr/bin/env bash
# Ship the current code to the phone: run every check, then publish a signed update.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain)" ]; then
  echo "Uncommitted changes: commit them first, so what's on the phone matches a commit." >&2
  git status --short >&2
  exit 1
fi
echo "Checking (typecheck, lint, content, tests)…"
npm run -s verify
echo "Publishing $(git rev-parse --short HEAD)…"
bash scripts/publish-update.sh
