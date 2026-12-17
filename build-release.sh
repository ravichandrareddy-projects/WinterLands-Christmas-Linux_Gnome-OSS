#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UUID="winterland@christmas-rhel"
OUT_DIR="${1:-$SCRIPT_DIR/dist}"

for cmd in glib-compile-schemas gnome-extensions sha256sum; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "Error: required command '$cmd' not found." >&2
        exit 1
    fi
done

mkdir -p "$OUT_DIR"
glib-compile-schemas --strict "$SCRIPT_DIR/schemas"

gnome-extensions pack \
    --force \
    --extra-source=snowEngine.js \
    --extra-source=renderer.js \
    --extra-source=winterBackdrop.js \
    --extra-source=hatFit.js \
    --extra-source=powder.js \
    --extra-source=assets \
    --schema="$SCRIPT_DIR/schemas/org.gnome.shell.extensions.winterland.gschema.xml" \
    --out-dir="$OUT_DIR" \
    "$SCRIPT_DIR"

BUNDLE="$OUT_DIR/${UUID}.shell-extension.zip"
(cd "$OUT_DIR" && sha256sum "$(basename "$BUNDLE")" > "$(basename "$BUNDLE").sha256")

echo "Built release bundle: $BUNDLE"
echo "SHA256: $(cat "${BUNDLE}.sha256")"
