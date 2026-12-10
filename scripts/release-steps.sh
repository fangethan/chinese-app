#!/usr/bin/env bash
# The release itself (run by release.sh inside a clean copy of master).
set -euo pipefail
echo "Checking (typecheck, lint, content, tests)…"
npm run -s verify
echo "Publishing $(git rev-parse --short HEAD)…"
bash scripts/publish-update.sh
