#!/usr/bin/env bash
# Copy Apple back-translations saved by the dev screen (sheng://dev/backtranslate?lang=…) into content-checks/.
# Usage: pull-backtranslations.sh <mandarin|cantonese> [device id]   (no device: the booted Simulator)
set -euo pipefail
cd "$(dirname "$0")/.."
lang="$1"; file="backtranslate-$lang.json"
mkdir -p content-checks
if [ -n "${2:-}" ]; then
  xcrun devicectl device copy from --device "$2" --domain-type appDataContainer --domain-identifier com.personal.sheng \
    --source "Documents/$file" --destination "content-checks/$lang-apple.json" >/dev/null
else
  cp "$(xcrun simctl get_app_container booted com.personal.sheng data)/Documents/$file" "content-checks/$lang-apple.json"
fi
echo "Saved content-checks/$lang-apple.json. $(sed -n 's/^ "status": "\(.*\)",$/\1/p' "content-checks/$lang-apple.json")"
