#!/usr/bin/env bash
# Ship the current code to the phone: run every check, then publish a signed update.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain)" ]; then
  echo "Uncommitted changes: commit them first, so what's on the phone matches a commit." >&2
  git status --short >&2
  exit 1
fi
# Only merged code ships: master, in step with GitHub.
if [ "$(git rev-parse --abbrev-ref HEAD)" != "master" ]; then
  echo "Release from master (merged PRs only): git switch master && git pull" >&2
  exit 1
fi
git fetch -q origin master
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/master)" ]; then
  echo "Local master differs from GitHub's: git pull first, so the phone gets exactly what was merged." >&2
  exit 1
fi
echo "Checking (typecheck, lint, content, tests)…"
npm run -s verify
echo "Publishing $(git rev-parse --short HEAD)…"
bash scripts/publish-update.sh
