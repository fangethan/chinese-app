#!/usr/bin/env bash
# Run the update server in the background: starts at login, restarts if it stops (macOS launchd).
#   npm run updates:service -- install | uninstall | status
set -euo pipefail
cd "$(dirname "$0")/../.."
LABEL="com.sheng.updates"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGDIR="$HOME/Library/Logs/Sheng"
case "${1:-status}" in
  install)
    NODE="$(command -v node)"
    # Recorded now, from a normal terminal: under launchd the Tailscale command can't report them.
    source scripts/sheng-env.sh
    TS_IP=""
    for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
      if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS_IP="$("$c" ip -4 2>/dev/null | head -n1 || true)"; break; fi
    done
    if ! [[ "$TS_IP" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then echo "Couldn't get this Mac's Tailscale IP: is Tailscale on?" >&2; exit 1; fi
    mkdir -p "$LOGDIR" "$(dirname "$PLIST")"
    cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$PWD/scripts/update-server/server.js</string></array>
  <key>WorkingDirectory</key><string>$PWD</string>
  <key>EnvironmentVariables</key><dict>
    <key>SHENG_UPDATES_HOST</key><string>$TS_IP</string>
    <key>SHENG_UPDATES_PUBLIC_HOST</key><string>$HOST</string>
    <key>SHENG_UPDATE_KEY</key><string>$SHENG_UPDATE_KEY</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>$LOGDIR/update-server.log</string>
  <key>StandardErrorPath</key><string>$LOGDIR/update-server.log</string>
</dict></plist>
PL
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "Update server installed as a background service (starts at login, restarts if it stops)."
    echo "Log: $LOGDIR/update-server.log"
    ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Update server service removed."
    ;;
  status)
    if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
      launchctl print "gui/$(id -u)/$LABEL" | grep -E "^\s*(state|pid|last exit code) =" | sed 's/^\s*/  /'
    else
      echo "Not installed. Run: npm run updates:service -- install"
    fi
    ;;
  *) echo "usage: service.sh install|uninstall|status" >&2; exit 2 ;;
esac
