#!/usr/bin/env bash
# Build the standalone app and install it on the iPhone (cable or same Wi-Fi), with signed updates from this Mac
# over Tailscale built in. Device: first argument or SHENG_DEVICE (kept out of the repo).
set -euo pipefail
cd "$(dirname "$0")/.."
# Build from a clean copy of GitHub's master (merged code only), the same way updates are published.
if [ -z "${HONEYTALK_CLEAN_COPY:-}" ]; then
  export HONEYTALK_CLEAN_COPY=1
  exec bash scripts/in-clean-master.sh scripts/install-phone.sh "$@"
fi
DEVICE="${1:-${SHENG_DEVICE:-}}"
source scripts/sheng-env.sh
export LANG=en_US.UTF-8
echo "Updates will come from $SHENG_UPDATE_URL (signed)"
# Regenerate the native project so the address, certificate and any config change are built in.
npx expo prebuild --platform ios --no-install >/dev/null
RUNTIME=$(npx expo-updates runtimeversion:resolve --platform ios | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).runtimeVersion))')
if [ -n "$DEVICE" ]; then CI=1 npx expo run:ios --configuration Release --device "$DEVICE" --no-bundler
else CI=1 npx expo run:ios --configuration Release --no-bundler; fi
# Installed: remember which native parts the phone has, so publishing can warn when they differ.
mkdir -p updates && printf '%s' "$RUNTIME" > updates/.installed-runtime
