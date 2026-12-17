#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UUID="winterland@christmas-rhel"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

"$SCRIPT_DIR/build-release.sh" "$TMP_DIR"

BUNDLE="$TMP_DIR/${UUID}.shell-extension.zip"
echo "Installing $UUID..."
gnome-extensions install --force "$BUNDLE"

echo "Enabling $UUID..."
if gnome-extensions enable "$UUID" 2>/dev/null; then
    echo "Done! $UUID is installed and active."
else
    python3 - <<'PY'
import ast, subprocess
uuid = "winterland@christmas-rhel"
raw = subprocess.check_output(["gsettings", "get", "org.gnome.shell", "enabled-extensions"], text=True).strip()
current = [] if raw.startswith("@as") else ast.literal_eval(raw)
if uuid not in current:
    current.append(uuid)
    subprocess.check_call(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str(current)])
PY
    echo "Installed and queued $UUID in enabled-extensions."
    echo "On Wayland, GNOME Shell scans new extensions on session start — log out and log back in once to activate it."
fi
