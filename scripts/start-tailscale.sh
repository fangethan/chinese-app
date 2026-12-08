#!/usr/bin/env bash
# Start the dev server so the installed dev build can reach this Mac over Tailscale,
# from any network (no shared Wi-Fi needed). Requires Tailscale running and signed in
# on both the Mac and the iPhone, with the same account.
set -euo pipefail

TS=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS="$c"; break; fi
done
if [ -z "$TS" ]; then
  echo "Tailscale isn't installed on this Mac. Install it from the Mac App Store, sign in, then rerun." >&2
  exit 1
fi

IP="$("$TS" ip -4 2>/dev/null | head -n1 || true)"
if [ -z "$IP" ]; then
  echo "Tailscale is installed but not connected. Open Tailscale, sign in and turn it on, then rerun." >&2
  exit 1
fi

echo "Serving on Tailscale at http://$IP:8081"
echo "On the iPhone: Tailscale on, open Sheng, then enter that URL (or scan the QR code below)."
REACT_NATIVE_PACKAGER_HOSTNAME="$IP" exec npx expo start --dev-client --port 8081 "$@"
