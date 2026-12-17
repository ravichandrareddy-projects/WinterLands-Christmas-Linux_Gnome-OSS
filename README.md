# WinterLands Christmas • GNOME 49 (`winterland@christmas-rhel`)

A lightweight Christmas / Winterland GNOME Shell 49 extension for **Red Hat Enterprise Linux 10**, **Fedora**, **Ubuntu**, **Arch**, **openSUSE**, and any Linux distribution running **GNOME 49** (Wayland & X11). Tuned for low-end laptops (`30 FPS` cap, pre-allocated particle pools, single Cairo overlay per monitor, `0%` idle CPU when desktop snow is off).

![Winterland Overview Preview](docs/overview-preview.png)
![Winterland Desktop Preview](docs/desktop-preview.png)

---

## Features
- **Aurora Winterland Overview (`Super` key):** Displays an Aurora Borealis, pine trees, snowman, and gifts backdrop behind the GNOME Activities Overview and App Grid (leaves your normal desktop wallpaper untouched, with zero haze or fog).
- **Photorealistic Santa Hats on App Icons:** Fits a cached `256×256` transparent Santa hat onto open window badges, bottom dock icons, App Grid app icons, and apps inside opened folders (skips closed folder tiles and the Show Apps button).
- **Choose Which Apps Wear Hats:** Open **Settings & Santa Hat Apps…** from the `❄` top-bar menu (or run `gnome-extensions prefs winterland@christmas-rhel`) to apply hats to all apps or pick specific apps from a searchable list.
- **Clean Snow Dots & Optional Crystal Snowflakes:** Normal desktop defaults to subtle small snow dots so work windows stay readable. Toggle **Crystal Snowflake Symbols** ON/OFF independently for Desktop and Overview in Settings or the `❄` menu.
- **Overnight Snow Dusting & Shake-to-Fall:** Irregular light snow ridges along the search bar, workspace thumbnails, window tops, and upper dock rim — breaking cleanly around overlapping window badges, hats, and notification banners. Dragging or moving windows shakes snow off their top edges.
- **Interactive Snow Shovel (`Super + Shift + S`):** Hidden when idle; swiping across snow caps flings falling snow crumbs away without ever refilling shoveled gaps.
- **100% User-Level & Reversible:** Installs cleanly into `~/.local/share/gnome-shell/extensions/` without modifying any RHEL/system files.

---

## Quick Setup (Terminal)

### Prerequisites
Make sure GNOME Shell 49 and basic extension tools are installed (`gnome-shell --version` should report `49.x`):
- **RHEL 10 / Fedora:** `gnome-shell`, `glib2` (`glib-compile-schemas`), `gnome-extensions` (included with GNOME desktop)
- **Ubuntu / Debian:** `sudo apt install gnome-shell-extension-prefs libglib2.0-bin` (if `glib-compile-schemas` is missing)

### Option A — Install Directly from the Prebuilt Zip (Fastest)
1. Download [`dist/winterland@christmas-rhel.shell-extension.zip`](dist/winterland@christmas-rhel.shell-extension.zip) (or grab it with `curl`):
   ```bash
   curl -L -o winterland@christmas-rhel.shell-extension.zip \
     https://raw.githubusercontent.com/ravichandrareddy-projects/WinterLands-Christmas-Linux_Gnome-OSS/main/dist/winterland@christmas-rhel.shell-extension.zip
   ```
2. Install it:
   ```bash
   gnome-extensions install --force winterland@christmas-rhel.shell-extension.zip
   ```
3. **Important on Wayland:** GNOME Shell 49 on Wayland scans newly installed extension folders on session start. **Log out and log back in once** (or reboot).
4. Enable it (if not already active):
   ```bash
   gnome-extensions enable winterland@christmas-rhel
   gnome-extensions info winterland@christmas-rhel
   ```

### Option B — Clone & Install from Source
```bash
git clone https://github.com/ravichandrareddy-projects/WinterLands-Christmas-Linux_Gnome-OSS.git
cd WinterLands-Christmas-Linux_Gnome-OSS
./install.sh
```
> **Wayland note:** After `./install.sh`, **log out and log back in once** so GNOME Shell loads the extension and starts it automatically on every login/boot.

---

## How to Use & Configure

### Keyboard & Mouse Shortcuts
- **`Super` (Windows key):** Opens the Aurora Winterland Overview with snow caps and Santa hats.
- **`Super + Shift + S`:** Toggles **Snow Shovel Mode** on/off — move your cursor across snow caps on windows, Overview cards, or the dock to swipe snow away.
- **Drag any window:** Shakes loose the snow resting on top of that window.

### Top-Bar `❄` Menu Controls
Click **`❄`** in the top-right panel:
- **Enable Winterland** — Master on/off switch
- **Snowfall on Desktop** — Toggle subtle desktop snow dots on/off
- **Crystal Snowflakes (Desktop)** — Switch between clean dots (`OFF`) and 6-arm crystal shapes (`ON`) on Desktop
- **Crystal Snowflakes (Overview)** — Switch between clean dots (`OFF`) and 6-arm crystal shapes (`ON`) in Overview
- **Snow Shovel Mode (`Super+Shift+S`)** — Toggle the interactive shovel
- **Aurora Winterland Overview** — Toggle the Aurora + Snowman + Gifts backdrop
- **Snow Dusting on Windows** — Toggle snow caps on windows & cards
- **Santa Hats** submenu:
  - **Enable Santa Hats** — Master toggle for all Santa hats
  - **Bottom Dock Apps** — Show/hide hats on the bottom dock bar
  - **Window Card Badges** — Show/hide hats on opened window card icons in Overview
  - **All Apps Grid & Folders** — Show/hide hats on the Show Apps grid & open folder apps
  - **Choose Specific Apps…** — Opens native GTK4/Libadwaita Preferences to pick individual apps
- **Pause in Fullscreen** — Auto-pauses desktop snow when watching fullscreen video/games
- **Snow Density Preset** — `Light Overnight Dusting (Default)`, `Balanced Snowfall`, or `Festive Heavy`
- **Clear All Accumulated Snow** — Immediately clears all snow caps

### Open Settings from Terminal
```bash
gnome-extensions prefs winterland@christmas-rhel
```

---

## Verification, Rebuilding & Troubleshooting

### Run Automated Tests
```bash
# Schema + SnowEngine unit tests + release zip manifest check
./verify.sh

# Full test including isolated headless GNOME Shell 49 load test
./verify.sh --headless
```

### Rebuild the Downloadable `.zip` Release
```bash
./build-release.sh
# Outputs: dist/winterland@christmas-rhel.shell-extension.zip (+ .sha256)
```

### Check Status or Logs if Something Doesn't Appear
```bash
gnome-extensions info winterland@christmas-rhel
journalctl --user -b -o cat /usr/bin/gnome-shell | grep -i winterland
```
- If `gnome-extensions info` says `Extension doesn't exist` right after installing on Wayland, **log out and log back in once** (locking the screen does not reload GNOME Shell).
- Check `gsettings get org.gnome.shell disable-user-extensions` — it must be `false`.

---

## Uninstall

```bash
./uninstall.sh
```
Or manually:
```bash
gnome-extensions disable winterland@christmas-rhel
gnome-extensions uninstall winterland@christmas-rhel
```

---

## License
MIT License — see [LICENSE](LICENSE).
