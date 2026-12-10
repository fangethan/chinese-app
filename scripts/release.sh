#!/usr/bin/env bash
# Ship merged code to the phone: in a clean copy of GitHub's master, run every check, then publish a signed update.
set -euo pipefail
cd "$(dirname "$0")/.."
exec bash scripts/in-clean-master.sh scripts/release-steps.sh
