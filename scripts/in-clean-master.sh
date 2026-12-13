#!/usr/bin/env bash
# Run a script inside a temporary clean copy of GitHub's master (merged code only), then bring its updates/ back.
# Phone builds and published updates are both made this way, so their native fingerprints always agree and no
# unmerged or uncommitted work can reach the phone. Usage: bash scripts/in-clean-master.sh <script> [args…]
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
git fetch -q origin master
WT="$(mktemp -d -t honeytalk-master)"
cleanup() { rm -rf "$WT"; git -C "$ROOT" worktree prune; }
trap cleanup EXIT
git worktree add --detach "$WT" origin/master >/dev/null 2>&1
# A clone (APFS copy-on-write: fast, no extra space), not a symlink. Through a symlink, Expo Router works out the
# screens folder from node_modules' real location and finds none, so builds shipped a blank app with no screens.
cp -cR "$ROOT/node_modules" "$WT/node_modules"
# So publishing can warn when the phone was installed with different native parts.
if [ -f "$ROOT/updates/.installed-runtime" ]; then mkdir -p "$WT/updates" && cp "$ROOT/updates/.installed-runtime" "$WT/updates/"; fi
echo "Using GitHub's master: $(git -C "$WT" log --oneline -1 | cut -c1-72)"
(cd "$WT" && bash "$@")
# Bring back what the run produced (new updates, the installed-runtime record); never delete anything here.
if [ -d "$WT/updates" ]; then
  mkdir -p "$ROOT/updates"
  rsync -a "$WT/updates/" "$ROOT/updates/"
fi
