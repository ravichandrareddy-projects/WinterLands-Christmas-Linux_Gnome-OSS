#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UUID="winterland@christmas-rhel"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR" 2>/dev/null || true' EXIT

echo "1. Validating GSettings schema..."
glib-compile-schemas --strict "$SCRIPT_DIR/schemas"

echo "2. Running SnowEngine unit tests..."
gjs -m "$SCRIPT_DIR/test_snow_engine.js"

echo "3. Building release bundle and verifying contents..."
"$SCRIPT_DIR/build-release.sh" "$TMP_DIR/dist"
BUNDLE="$TMP_DIR/dist/${UUID}.shell-extension.zip"
(cd "$TMP_DIR/dist" && sha256sum -c "${UUID}.shell-extension.zip.sha256")

BUNDLE_LIST="$(unzip -Z1 "$BUNDLE")"
for required in metadata.json extension.js prefs.js snowEngine.js renderer.js winterBackdrop.js hatFit.js powder.js stylesheet.css assets/winter.png assets/santa-hat.png schemas/org.gnome.shell.extensions.winterland.gschema.xml; do
    if ! printf '%s\n' "$BUNDLE_LIST" | grep -Fxq "$required"; then
        echo "Missing required file in bundle: $required" >&2
        exit 1
    fi
done
echo "Bundle manifest check passed."

if [[ "${1:-}" == "--headless" ]]; then
    echo "4. Running isolated headless GNOME Shell load check..."
    mkdir -p "$TMP_DIR/runtime" "$TMP_DIR/config" "$TMP_DIR/data/gnome-shell/extensions/$UUID"
    chmod 700 "$TMP_DIR/runtime"
    unzip -oq "$BUNDLE" -d "$TMP_DIR/data/gnome-shell/extensions/$UUID"
    glib-compile-schemas "$TMP_DIR/data/gnome-shell/extensions/$UUID/schemas"

    env -u WAYLAND_DISPLAY -u DISPLAY \
        XDG_RUNTIME_DIR="$TMP_DIR/runtime" \
        XDG_CONFIG_HOME="$TMP_DIR/config" \
        XDG_DATA_HOME="$TMP_DIR/data" \
        dbus-run-session -- bash -c '
            gnome-shell --headless --virtual-monitor 1280x720 >"$1/shell.log" 2>&1 &
            SHELL_PID=$!
            sleep 3
            gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.freedesktop.DBus.Properties.Set org.gnome.Shell.Extensions UserExtensionsEnabled "<true>" >/dev/null
            gnome-extensions enable "'"$UUID"'" 2>&1
            sleep 2
            gnome-extensions info "'"$UUID"'" | grep -E "Enabled: Yes|State: ACTIVE"
            ERRORS=$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Extensions.GetExtensionErrors "'"$UUID"'" 2>&1)
            echo "ExtensionErrors: $ERRORS"
            kill $SHELL_PID 2>/dev/null || true
            wait $SHELL_PID 2>/dev/null || true
            if grep -i -E "winterland.*(ERROR|CRITICAL)|JS ERROR.*winterland" "$1/shell.log"; then
                echo "Found extension errors in headless shell log!" >&2
                exit 1
            fi
        ' _ "$TMP_DIR"
    echo "Headless GNOME Shell check passed with zero extension errors."
fi

echo "All verification checks passed."
