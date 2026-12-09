#!/usr/bin/env bash
# Shared by install-phone.sh and publish-update.sh (source it). Sets, from this Mac only — never committed:
#   SHENG_UPDATE_URL  http://<this Mac's Tailscale name>:3100/api/manifest
#   SHENG_UPDATE_CERT / SHENG_UPDATE_KEY  the update-signing certificate and private key in ~/.sheng-updates
# Creates the signing key the first time. Keep ~/.sheng-updates private: whoever has the key can update the app.

SHENG_DIR="${SHENG_DIR:-$HOME/.sheng-updates}"
HOST=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then
    # This Mac's Tailscale name (e.g. my-mac.tail1234.ts.net): iOS allows plain http to it, not to a bare IP.
    HOST="$("$c" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write((JSON.parse(s).Self.DNSName||"").replace(/\.$/,""))}catch{}})' || true)"
    break
  fi
done
if [ -z "$HOST" ]; then
  echo "Couldn't get this Mac's Tailscale name. Open Tailscale, sign in, turn it on (with MagicDNS), then retry." >&2
  exit 1
fi
export SHENG_UPDATE_URL="http://$HOST:3100/api/manifest"
export SHENG_UPDATE_KEY="$SHENG_DIR/keys/private-key.pem"
export SHENG_UPDATE_CERT="$SHENG_DIR/certs/certificate.pem"
if [ ! -f "$SHENG_UPDATE_KEY" ] || [ ! -f "$SHENG_UPDATE_CERT" ]; then
  echo "Creating the update-signing key in $SHENG_DIR (once)…"
  npx expo-updates codesigning:generate --key-output-directory "$SHENG_DIR/keys" --certificate-output-directory "$SHENG_DIR/certs" \
    --certificate-validity-duration-years 10 --certificate-common-name "Sheng updates" >/dev/null
  chmod 700 "$SHENG_DIR" "$SHENG_DIR/keys"; chmod 600 "$SHENG_UPDATE_KEY"
fi
