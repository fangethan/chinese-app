#!/usr/bin/env bash
# Build the standalone app and install it on the iPhone (cable or same Wi-Fi), pointed at this Mac's
# update server over Tailscale. The address is read here, never committed.
set -euo pipefail
cd "$(dirname "$0")/.."
# Device name: first argument or SHENG_DEVICE (kept out of the repo).
DEVICE="${1:-${SHENG_DEVICE:-}}"
IP=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then IP="$("$c" ip -4 2>/dev/null | head -n1 || true)"; break; fi
done
if [ -z "$IP" ]; then echo "Tailscale isn't connected on this Mac." >&2; exit 1; fi
export SHENG_UPDATE_URL="http://$IP:3100/api/manifest"
export LANG=en_US.UTF-8
echo "Updates will come from $SHENG_UPDATE_URL"
if [ -n "$DEVICE" ]; then CI=1 npx expo run:ios --configuration Release --device "$DEVICE" --no-bundler
else CI=1 npx expo run:ios --configuration Release --no-bundler; fi
