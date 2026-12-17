#!/usr/bin/env bash
set -euo pipefail

UUID="winterland@christmas-rhel"
EXT_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

gnome-extensions disable "$UUID" 2>/dev/null || true
gnome-extensions uninstall "$UUID" 2>/dev/null || rm -rf "$EXT_DIR"

echo "Uninstalled $UUID cleanly. Stock RHEL desktop restored."
