#!/usr/bin/env bash
# Build the standalone app and install it on the iPhone (cable or same Wi-Fi), pointed at this Mac's
# update server over Tailscale. The address is read here, never committed.
set -euo pipefail
cd "$(dirname "$0")/.."
# Device name: first argument or SHENG_DEVICE (kept out of the repo).
DEVICE="${1:-${SHENG_DEVICE:-}}"
HOST=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then
    # This Mac's Tailscale name (e.g. my-mac.tail1234.ts.net): iOS allows plain http to it, not to a bare IP.
    HOST="$("$c" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write((JSON.parse(s).Self.DNSName||"").replace(/\.$/,""))}catch{}})')"
    break
  fi
done
if [ -z "${HOST:-}" ]; then echo "Tailscale isn't connected on this Mac (or MagicDNS is off)." >&2; exit 1; fi
export SHENG_UPDATE_URL="http://$HOST:3100/api/manifest"
export LANG=en_US.UTF-8
echo "Updates will come from $SHENG_UPDATE_URL"
# Regenerate the native project so this address (and any config change) is built in.
npx expo prebuild --platform ios --no-install >/dev/null
if [ -n "$DEVICE" ]; then CI=1 npx expo run:ios --configuration Release --device "$DEVICE" --no-bundler
else CI=1 npx expo run:ios --configuration Release --no-bundler; fi
