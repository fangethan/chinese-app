#!/usr/bin/env bash
# Publish the current code as a signed update. Phones whose installed build has the same native parts
# (runtime version = fingerprint) pick it up next time Sheng opens with Tailscale on; others aren't offered it.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/sheng-env.sh
RUNTIME="$(npx expo-updates runtimeversion:resolve --platform ios | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).runtimeVersion))')"
mkdir -p "updates/$RUNTIME"
# Build inside updates/ in a dot folder (never served), then rename into place in one step.
OUT="$(mktemp -d "updates/$RUNTIME/.tmp-XXXXXX")"
trap 'rm -rf "$OUT"' EXIT
npx expo export --platform ios --output-dir "$OUT" >/dev/null
npx expo config --json --type public > "$OUT/expoConfig.json"
STAMP="$(date +%s)"
while [ -e "updates/$RUNTIME/$STAMP" ]; do STAMP=$((STAMP + 1)); done
mv "$OUT" "updates/$RUNTIME/$STAMP"
trap - EXIT
echo "Published a signed update for runtime $RUNTIME (updates/$RUNTIME/$STAMP)"
if [ -f updates/.installed-runtime ] && [ "$(cat updates/.installed-runtime)" != "$RUNTIME" ]; then
  echo "Note: the phone was installed with different native parts ($(cat updates/.installed-runtime)); it won't receive this update until you run npm run install:phone again." >&2
fi
