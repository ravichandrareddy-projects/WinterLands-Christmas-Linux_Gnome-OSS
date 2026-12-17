# Winterland Snow & Shovel (`winterland@christmas-rhel`)

A lightweight Christmas / Winterland GNOME Shell 49 extension for **Red Hat Enterprise Linux 10**, **Fedora**, **Ubuntu**, **Arch**, **openSUSE**, and any Linux distribution running **GNOME 49** (Wayland & X11). Tuned for low-end laptops (`30 FPS` cap, pre-allocated particle pools, single Cairo overlay per monitor).

![Winterland Overview Preview](docs/overview-preview.png)
![Winterland Desktop Preview](docs/desktop-preview.png)

## Features
- **Aurora Winterland Overview:** Displays an Aurora Borealis, pine trees, snowman, and gifts backdrop behind the GNOME Activities Overview and App Grid (leaves your regular desktop wallpaper untouched, with zero fog or haze).
- **Photorealistic Santa Hats on App Icons:** Fits a cached `256×256` transparent Santa hat onto open window badges, bottom dock icons, App Grid app icons, and apps inside opened folders (never on closed folder tiles or Show Apps).
- **Choose Which Apps Wear Hats:** Open **Settings & Santa Hat Apps…** from the `❄` menu (or `gnome-extensions prefs winterland@christmas-rhel`) to toggle all apps or pick specific apps via a searchable list.
- **Clean Snow Dots & Optional Crystal Snowflakes:** Normal desktop defaults to subtle small snow dots so work windows stay sharp; toggle **Crystal Snowflake Symbols** ON/OFF independently for Desktop and Overview in Settings or the `❄` menu.
- **Overnight Snow Dusting & Shake-to-Fall:** Irregular light snow ridges along the search bar, workspace thumbnails, window tops, and upper dock rim — breaking cleanly around overlapping window badges and hats, and shedding snow when you drag or move windows.
- **Interactive Snow Shovel (`Super+Shift+S`):** Hidden when idle; swiping across snow caps flings falling snow crumbs away without ever refilling shoveled gaps.
- **100% Reversible & Safe:** Installs cleanly at the user level (`~/.local/share/gnome-shell/extensions/winterland@christmas-rhel`) without modifying any system files.

---

## Option 1: Install from Prebuilt Zip (Fastest)

Download [`dist/winterland@christmas-rhel.shell-extension.zip`](dist/winterland@christmas-rhel.shell-extension.zip) and run:

```bash
gnome-extensions install --force winterland@christmas-rhel.shell-extension.zip
```

> **Wayland note:** GNOME Shell 49 on Wayland only scans newly added extension directories when a session starts. **Log out and log back in once** (or reboot), and it will enable automatically on startup. If needed, run:
> ```bash
> gnome-extensions enable winterland@christmas-rhel
> ```

## Option 2: Install from Source

```bash
git clone <your-repo-url> christmas_RHEL
cd christmas_RHEL
./install.sh
```

Log out and log back in once on Wayland so GNOME Shell activates it automatically on every startup/login.

---

## Controls
Click the **`❄`** icon in the top-right panel to toggle:
- **Enable Winterland** (master switch)
- **Snowfall on Desktop** *(small subtle snow dots on normal desktop; toggle OFF anytime)*
- **Crystal Snowflakes (Desktop)** *(default OFF; turn ON for 6-arm crystal symbols on desktop)*
- **Crystal Snowflakes (Overview)** *(default OFF; turn ON for 6-arm crystal symbols in Overview)*
- **Snow Shovel Mode** (`Super+Shift+S`)
- **Aurora Winterland Overview**
- **Snow Dusting on Windows**
- **Santa Hats on App Icons**
- **Settings & Santa Hat Apps…** *(opens native GTK4/Libadwaita Preferences)*
- **Pause in Fullscreen**
- **Snow Density Preset** (`Light Overnight Dusting`, `Balanced`, `Festive Heavy`)
- **Clear All Accumulated Snow**

---

## Testing & Building Release Zip

Run unit & bundle checks:
```bash
./verify.sh
```

Run full verification including an isolated headless GNOME Shell 49 load test:
```bash
./verify.sh --headless
```

Rebuild the distributable zip + SHA256 checksum into `dist/`:
```bash
./build-release.sh
```

## Uninstall

```bash
./uninstall.sh
```
Or:
```bash
gnome-extensions disable winterland@christmas-rhel
gnome-extensions uninstall winterland@christmas-rhel
```

## License
GPL-3.0-or-later — see [LICENSE](LICENSE).
