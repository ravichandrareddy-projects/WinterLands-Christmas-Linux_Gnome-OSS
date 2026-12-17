import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as AppDisplay from 'resource:///org/gnome/shell/ui/appDisplay.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as WorkspaceThumbnail from 'resource:///org/gnome/shell/ui/workspaceThumbnail.js';

import {PRESETS, SnowWorld, subtractRectsFromSpan} from './snowEngine.js';
import {drawSnowWorld, releaseRendererCaches} from './renderer.js';
import {WinterBackdrop} from './winterBackdrop.js';

export default class WinterlandExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._monitors = [];
        this._shovelActive = false;
        this._shuttingDown = false;
        this._overviewSettled = Boolean(Main.overview._shown && !Main.overview.animationInProgress);
        this._timerId = 0;
        this._lastTickUs = 0;
        this._signalIds = [];
        this._settingsIds = [];

        this._winterSky = new WinterBackdrop(this.dir);
        this._syncHatSelection();

        this._buildIndicator();
        this._rebuildOverlays();
        this._syncBackdropState();
        this._registerKeybinding();
        this._connectSignals();
        this._syncTimerState();
    }

    disable() {
        this._shuttingDown = true;
        this._stopTimer();

        Main.wm.removeKeybinding('toggle-shovel');

        for (const id of this._signalIds) {
            if (id.obj && id.signalId)
                id.obj.disconnect(id.signalId);
        }
        this._signalIds = [];

        for (const id of this._settingsIds)
            this._settings.disconnect(id);
        this._settingsIds = [];

        this._winterSky?.disable();
        this._winterSky = null;

        this._destroyOverlays();
        releaseRendererCaches();

        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }

        this._settings = null;
    }

    _connectObj(obj, signal, handler) {
        const signalId = obj.connect(signal, handler);
        this._signalIds.push({obj, signalId});
    }

    _connectSignals() {
        this._connectObj(global, 'shutdown', () => {
            this._shuttingDown = true;
            this._stopTimer();
        });

        this._connectObj(Main.layoutManager, 'monitors-changed', () => {
            this._rebuildOverlays();
        });

        this._connectObj(Main.overview, 'showing', () => {
            this._overviewSettled = false;
            this._syncTimerState();
        });

        this._connectObj(Main.overview, 'shown', () => {
            this._overviewSettled = true;
            this._syncTimerState();
        });

        this._connectObj(Main.overview, 'hiding', () => {
            this._overviewSettled = false;
            for (const entry of this._monitors) {
                entry.world.setSantaIcons([]);
                entry.world.syncSurfaces([]);
                if (!entry.destroyed)
                    entry.area.queue_repaint();
            }
            this._syncTimerState();
        });

        this._connectObj(Main.overview, 'hidden', () => {
            this._overviewSettled = false;
            this._syncTimerState();
        });

        const watchKeys = [
            'snow-enabled',
            'desktop-snow',
            'desktop-crystals',
            'overview-crystals',
            'winter-overview',
            'window-snow',
            'santa-caps',
            'santa-hats-dock',
            'santa-hats-window-cards',
            'santa-hats-app-grid',
            'santa-hat-mode',
            'santa-hat-apps',
            'bottom-drift',
            'pause-fullscreen',
            'performance-preset',
        ];

        for (const key of watchKeys) {
            const sid = this._settings.connect(`changed::${key}`, () => {
                this._onSettingChanged(key);
            });
            this._settingsIds.push(sid);
        }
    }

    _onSettingChanged(key) {
        if (key === 'performance-preset') {
            const preset = this._settings.get_string('performance-preset');
            for (const entry of this._monitors)
                entry.world.setPreset(preset);
            this._restartTimer();
        }

        if (key === 'snow-enabled' || key === 'winter-overview')
            this._syncBackdropState();

        if (key === 'santa-hat-mode' || key === 'santa-hat-apps')
            this._syncHatSelection();

        if (key === 'desktop-crystals' || key === 'overview-crystals')
            this._syncFlakeStyles();

        if (key === 'snow-enabled' || key === 'desktop-snow' || key === 'pause-fullscreen')
            this._syncTimerState();

        this._syncMenuSwitches();
    }

    _syncFlakeStyles() {
        if (!this._settings)
            return;
        const desktopCrystals = this._settings.get_boolean('desktop-crystals');
        const overviewCrystals = this._settings.get_boolean('overview-crystals');
        for (const entry of this._monitors)
            entry.world.setFlakeStyles(desktopCrystals, overviewCrystals);
    }

    _syncHatSelection() {
        if (!this._settings)
            return;
        this._hatMode = this._settings.get_string('santa-hat-mode');
        this._hatAppsSet = new Set(this._settings.get_strv('santa-hat-apps'));
    }

    _isAppHatAllowed(appId) {
        if (this._hatMode !== 'custom')
            return true;
        return Boolean(appId && this._hatAppsSet.has(appId));
    }

    _syncBackdropState() {
        if (!this._winterSky || !this._settings || this._shuttingDown)
            return;

        const wantSky =
            this._settings.get_boolean('snow-enabled') &&
            this._settings.get_boolean('winter-overview');

        if (wantSky) {
            this._winterSky.enable();
            if (this._winterSky._layer)
                Shell.util_set_hidden_from_pick(this._winterSky._layer, true);
        } else {
            this._winterSky.disable();
        }
    }

    _registerKeybinding() {
        Main.wm.addKeybinding(
            'toggle-shovel',
            this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => {
                this._setShovelActive(!this._shovelActive);
            }
        );
    }

    _setShovelActive(active) {
        this._shovelActive = active;
        if (this._indicator) {
            if (active) {
                this._indicator.add_style_class_name('winterland-shovel-active');
                this._panelLabel.set_text('❄ Shovel');
            } else {
                this._indicator.remove_style_class_name('winterland-shovel-active');
                this._panelLabel.set_text('❄');
            }
        }
        if (this._shovelSwitch)
            this._shovelSwitch.setToggleState(active);
        this._syncTimerState();
    }

    _buildIndicator() {
        this._indicator = new PanelMenu.Button(0.0, 'Winterland Snow & Shovel', false);
        this._indicator.add_style_class_name('winterland-panel-btn');

        this._panelLabel = new St.Label({
            text: '❄',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'winterland-panel-label',
        });
        this._indicator.add_child(this._panelLabel);

        const menu = this._indicator.menu;

        this._snowSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Enable Winterland',
            this._settings.get_boolean('snow-enabled')
        );
        this._snowSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('snow-enabled', state);
        });
        menu.addMenuItem(this._snowSwitch);

        this._desktopSnowSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Snowfall on Desktop',
            this._settings.get_boolean('desktop-snow')
        );
        this._desktopSnowSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('desktop-snow', state);
        });
        menu.addMenuItem(this._desktopSnowSwitch);

        this._desktopCrystalsSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Crystal Snowflakes (Desktop)',
            this._settings.get_boolean('desktop-crystals')
        );
        this._desktopCrystalsSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('desktop-crystals', state);
        });
        menu.addMenuItem(this._desktopCrystalsSwitch);

        this._overviewCrystalsSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Crystal Snowflakes (Overview)',
            this._settings.get_boolean('overview-crystals')
        );
        this._overviewCrystalsSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('overview-crystals', state);
        });
        menu.addMenuItem(this._overviewCrystalsSwitch);

        this._shovelSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Snow Shovel Mode (Super+Shift+S)',
            this._shovelActive
        );
        this._shovelSwitch.connect('toggled', (_item, state) => {
            this._setShovelActive(state);
        });
        menu.addMenuItem(this._shovelSwitch);

        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._overviewSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Aurora Winterland Overview',
            this._settings.get_boolean('winter-overview')
        );
        this._overviewSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('winter-overview', state);
        });
        menu.addMenuItem(this._overviewSwitch);

        this._windowSnowSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Snow Dusting on Windows',
            this._settings.get_boolean('window-snow')
        );
        this._windowSnowSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('window-snow', state);
        });
        menu.addMenuItem(this._windowSnowSwitch);

        this._santaMenu = new PopupMenu.PopupSubMenuMenuItem('Santa Hats');

        this._santaCapsSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Enable Santa Hats',
            this._settings.get_boolean('santa-caps')
        );
        this._santaCapsSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('santa-caps', state);
        });
        this._santaMenu.menu.addMenuItem(this._santaCapsSwitch);

        this._santaDockSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Bottom Dock Apps',
            this._settings.get_boolean('santa-hats-dock')
        );
        this._santaDockSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('santa-hats-dock', state);
        });
        this._santaMenu.menu.addMenuItem(this._santaDockSwitch);

        this._santaCardsSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Window Card Badges',
            this._settings.get_boolean('santa-hats-window-cards')
        );
        this._santaCardsSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('santa-hats-window-cards', state);
        });
        this._santaMenu.menu.addMenuItem(this._santaCardsSwitch);

        this._santaGridSwitch = new PopupMenu.PopupSwitchMenuItem(
            'All Apps Grid & Folders',
            this._settings.get_boolean('santa-hats-app-grid')
        );
        this._santaGridSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('santa-hats-app-grid', state);
        });
        this._santaMenu.menu.addMenuItem(this._santaGridSwitch);

        const chooseAppsItem = new PopupMenu.PopupMenuItem('Choose Specific Apps…');
        chooseAppsItem.connect('activate', () => {
            this._indicator?.menu?.close();
            this.openPreferences();
        });
        this._santaMenu.menu.addMenuItem(chooseAppsItem);

        menu.addMenuItem(this._santaMenu);

        this._fullscreenSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Pause in Fullscreen',
            this._settings.get_boolean('pause-fullscreen')
        );
        this._fullscreenSwitch.connect('toggled', (_item, state) => {
            this._settings.set_boolean('pause-fullscreen', state);
        });
        menu.addMenuItem(this._fullscreenSwitch);

        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._presetMenu = new PopupMenu.PopupSubMenuMenuItem('Snow Density Preset');
        const presets = [
            ['low', 'Light Overnight Dusting (Default)'],
            ['balanced', 'Balanced Snowfall'],
            ['festive', 'Festive Heavy'],
        ];
        this._presetItems = new Map();
        for (const [id, label] of presets) {
            const item = new PopupMenu.PopupMenuItem(label);
            item.connect('activate', () => {
                this._settings.set_string('performance-preset', id);
            });
            this._presetMenu.menu.addMenuItem(item);
            this._presetItems.set(id, item);
        }
        menu.addMenuItem(this._presetMenu);

        const clearItem = new PopupMenu.PopupMenuItem('Clear All Accumulated Snow');
        clearItem.connect('activate', () => {
            for (const entry of this._monitors) {
                entry.world.clearAllSnow();
                entry.area.queue_repaint();
            }
        });
        menu.addMenuItem(clearItem);

        this._syncMenuSwitches();
        Main.panel.addToStatusArea('winterland-indicator', this._indicator, 1, 'right');
    }

    _syncMenuSwitches() {
        if (!this._settings)
            return;

        this._snowSwitch?.setToggleState(this._settings.get_boolean('snow-enabled'));
        this._desktopSnowSwitch?.setToggleState(this._settings.get_boolean('desktop-snow'));
        this._desktopCrystalsSwitch?.setToggleState(this._settings.get_boolean('desktop-crystals'));
        this._overviewCrystalsSwitch?.setToggleState(this._settings.get_boolean('overview-crystals'));
        this._overviewSwitch?.setToggleState(this._settings.get_boolean('winter-overview'));
        this._windowSnowSwitch?.setToggleState(this._settings.get_boolean('window-snow'));
        this._santaCapsSwitch?.setToggleState(this._settings.get_boolean('santa-caps'));
        this._santaDockSwitch?.setToggleState(this._settings.get_boolean('santa-hats-dock'));
        this._santaCardsSwitch?.setToggleState(this._settings.get_boolean('santa-hats-window-cards'));
        this._santaGridSwitch?.setToggleState(this._settings.get_boolean('santa-hats-app-grid'));
        this._fullscreenSwitch?.setToggleState(this._settings.get_boolean('pause-fullscreen'));

        const activePreset = this._settings.get_string('performance-preset');
        if (this._presetItems) {
            for (const [id, item] of this._presetItems.entries())
                item.setOrnament(id === activePreset ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    }

    _destroyOverlays() {
        for (const entry of this._monitors) {
            if (!entry.destroyed) {
                Main.layoutManager.removeChrome(entry.area);
                entry.area.destroy();
            }
        }
        this._monitors = [];
    }

    _rebuildOverlays() {
        this._destroyOverlays();

        const preset = this._settings.get_string('performance-preset');
        const monitors = Main.layoutManager.monitors;

        for (let i = 0; i < monitors.length; i++) {
            const mon = monitors[i];

            const area = new St.DrawingArea({
                x: mon.x,
                y: mon.y,
                width: mon.width,
                height: mon.height,
                reactive: false,
            });
            const world = new SnowWorld(mon.width, mon.height, preset);
            world.setFlakeStyles(
                this._settings.get_boolean('desktop-crystals'),
                this._settings.get_boolean('overview-crystals')
            );
            const entry = {index: i, mon, area, world, destroyed: false};

            area.connect('destroy', () => {
                entry.destroyed = true;
            });
            area.connect('repaint', drawingArea => {
                const cr = drawingArea.get_context();
                try {
                    const showSanta = this._settings?.get_boolean('santa-caps') ?? true;
                    drawSnowWorld(cr, world, this._shovelActive, showSanta, true);
                } finally {
                    cr.$dispose();
                }
            });

            Main.layoutManager.addChrome(area, {
                affectsInputRegion: false,
                trackFullscreen: false,
            });
            // Keep snow above windows & Overview, but strictly below panelBox, notifications, and modals
            Main.uiGroup.set_child_above_sibling(area, Main.layoutManager.overviewGroup);
            // Hide from Clutter.PickMode.ALL so GNOME DND (moving windows/apps across workspaces & dock) works natively
            Shell.util_set_hidden_from_pick(area, true);

            this._monitors.push(entry);
        }
    }

    _hasFullscreenWindowOnMonitor(monIndex) {
        const activeWs = global.workspace_manager.get_active_workspace();
        const windows = activeWs.list_windows();
        for (let i = 0; i < windows.length; i++) {
            const w = windows[i];
            if (!w.minimized && w.is_fullscreen() && w.get_monitor() === monIndex)
                return true;
        }
        return false;
    }

    _collectDesktopSurfaces(mon) {
        const descriptors = [];

        if (!this._settings.get_boolean('window-snow'))
            return descriptors;

        const activeWs = global.workspace_manager.get_active_workspace();
        const actors = global.get_window_actors();
        const higherRects = [];

        // Keep desktop window snow broken around any visible notification banner
        const bannerBin = Main.messageTray?._bannerBin;
        if (Main.messageTray?.visible && bannerBin?.visible && bannerBin.mapped) {
            const [bx, by] = bannerBin.get_transformed_position();
            const [bw, bh] = bannerBin.get_transformed_size();
            if (bw > 0 && bh > 0) {
                higherRects.push({
                    x: bx - mon.x - 4,
                    y: by - mon.y - 4,
                    width: bw + 8,
                    height: bh + 8,
                });
            }
        }

        // Iterate top-to-bottom so upper windows occlude lower window edges cleanly
        for (let i = actors.length - 1; i >= 0; i--) {
            const win = actors[i].meta_window;
            if (!win || win.minimized)
                continue;
            if (win.get_workspace() !== activeWs && !win.is_on_all_workspaces())
                continue;

            const type = win.get_window_type();
            if (type !== Meta.WindowType.NORMAL &&
                type !== Meta.WindowType.DIALOG &&
                type !== Meta.WindowType.MODAL_DIALOG)
                continue;

            const r = win.get_frame_rect();
            if (r.width < 48 || r.height < 48)
                continue;

            const x0 = Math.max(mon.x, r.x);
            const x1 = Math.min(mon.x + mon.width, r.x + r.width);
            const y0 = r.y;

            const localRect = {
                x: r.x - mon.x,
                y: r.y - mon.y,
                width: r.width,
                height: r.height,
            };

            if (x1 - x0 >= 24 && y0 >= mon.y && y0 <= mon.y + mon.height) {
                const lx0 = x0 - mon.x;
                const lx1 = x1 - mon.x;
                const ly = y0 - mon.y;
                const visibleSpans = subtractRectsFromSpan(lx0, lx1, ly, higherRects);

                if (visibleSpans.length > 0) {
                    descriptors.push({
                        id: `win:${win.get_id()}`,
                        x: lx0,
                        y: ly,
                        width: lx1 - lx0,
                        maxHeight: 11.0,
                        kind: 'window',
                        initialSnow: 8.5,
                        visibleSpans,
                    });
                }
            }

            higherRects.push(localRect);
        }

        return descriptors;
    }

    _rectsOverlap(ax, ay, aw, ah, b) {
        return ax < b.x + b.width && ax + aw > b.x && ay < b.y + b.height && ay + ah > b.y;
    }

    _pushSantaIcon(santaIcons, seenActors, actor, mon, cuffRatio = 0.80, occluders = null, clipBox = null) {
        if (!actor || seenActors.has(actor))
            return null;
        if (!actor.visible || !actor.mapped || actor.opacity < 20)
            return null;
        if (actor instanceof St.Icon && !actor.gicon && !actor.icon_name)
            return null;

        const [ix, iy] = actor.get_transformed_position();
        const [iw, ih] = actor.get_transformed_size();
        const size = Math.min(iw, ih);
        if (size < 18)
            return null;
        if (ix + iw < mon.x || ix > mon.x + mon.width || iy + ih < mon.y || iy > mon.y + mon.height)
            return null;

        const lx = ix - mon.x;
        const ly = iy - mon.y;

        if (clipBox) {
            const cx = lx + iw * 0.5;
            const cy = ly + ih * 0.5;
            if (cx < clipBox.x || cx > clipBox.x + clipBox.width ||
                cy < clipBox.y + 32 || cy > clipBox.y + clipBox.height - 6)
                return null;
        }

        if (occluders && occluders.length > 0) {
            const hatTop = ly - size * 0.50;
            const hatH = size * 1.40;
            for (let i = 0; i < occluders.length; i++) {
                if (this._rectsOverlap(lx - 4, hatTop, iw + 8, hatH, occluders[i]))
                    return null;
            }
        }

        seenActors.add(actor);
        const rec = {
            x: lx,
            y: ly,
            size,
            cuffRatio,
            overlap: 0.13,
        };
        santaIcons.push(rec);
        return rec;
    }

    _collectOverviewSurfaces(mon) {
        const descriptors = [];
        const santaIcons = [];
        const seenActors = new Set();

        // Hide Overview snow caps & Santa hats during open/close animations to prevent sliding lag
        if (!this._overviewSettled)
            return {descriptors, santaIcons};

        const controls = Main.overview._overview?.controls;
        if (!controls)
            return {descriptors, santaIcons};

        const stateVal = controls._stateAdjustment?.value ?? 1;
        const viewTransitioning = Math.abs(stateVal - Math.round(stateVal)) > 0.04;

        const wantSanta = this._settings.get_boolean('santa-caps');
        const wantDockHats = wantSanta && this._settings.get_boolean('santa-hats-dock');
        const wantCardHats = wantSanta && this._settings.get_boolean('santa-hats-window-cards');
        const wantGridHats = wantSanta && this._settings.get_boolean('santa-hats-app-grid');

        // Pre-collect any open folder dialog boxes so underlying grid icons/snow never bleed onto them
        const openFolderBoxes = [];
        const appDisplay = controls._appDisplay;
        if (!viewTransitioning && appDisplay && appDisplay.visible && appDisplay.opacity > 20) {
            const items = appDisplay._orderedItems ?? [];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (!(item instanceof AppDisplay.FolderIcon))
                    continue;
                const dlg = item._dialog;
                if (!dlg || !dlg.visible || dlg.opacity < 20)
                    continue;
                const box = dlg._viewBox ?? dlg;
                const [bx, by] = box.get_transformed_position();
                const [bw, bh] = box.get_transformed_size();
                if (bw >= 40 && bh >= 40) {
                    const clipBox = {
                        x: bx - mon.x - 8,
                        y: by - mon.y - 8,
                        width: bw + 16,
                        height: bh + 16,
                    };
                    openFolderBoxes.push(clipBox);

                    if (wantGridHats && item.view?._orderedItems) {
                        const rawBox = {x: bx - mon.x, y: by - mon.y, width: bw, height: bh};
                        const folderApps = item.view._orderedItems;
                        for (let j = 0; j < folderApps.length; j++) {
                            const fItem = folderApps[j];
                            if (!(fItem instanceof AppDisplay.AppIcon))
                                continue;
                            if (!fItem.mapped || !fItem.visible || fItem.opacity < 20)
                                continue;
                            const appId = fItem.app?.get_id?.() ?? fItem._id ?? '';
                            if (!this._isAppHatAllowed(appId))
                                continue;
                            const iconActor = fItem.icon?.icon ?? fItem.icon?._iconBin ?? fItem.icon;
                            this._pushSantaIcon(santaIcons, seenActors, iconActor, mon, 0.80, null, rawBox);
                        }
                    }
                }
            }
        }

        // 1. Search entry pill (short light patches along upper flat section)
        const searchTarget = controls._searchEntry;
        if (searchTarget && searchTarget.mapped && searchTarget.visible && searchTarget.opacity > 20) {
            const [sx, sy] = searchTarget.get_transformed_position();
            const [sw, sh] = searchTarget.get_transformed_size();
            if (sw >= 64 && sh >= 16) {
                const x0 = Math.max(mon.x, sx + 14);
                const x1 = Math.min(mon.x + mon.width, sx + sw - 14);
                if (x1 - x0 >= 32 && sy >= mon.y && sy <= mon.y + mon.height) {
                    descriptors.push({
                        id: 'ov:search',
                        x: x0 - mon.x,
                        y: sy - mon.y,
                        width: x1 - x0,
                        maxHeight: 7.0,
                        kind: 'search',
                        initialSnow: 5.0,
                    });
                }
            }
        }

        // 2. Workspace thumbnails at top of Overview
        const thumbsBox = controls._thumbnailsBox;
        if (thumbsBox && thumbsBox.visible && thumbsBox.opacity > 20) {
            const children = thumbsBox.get_children();
            let thumbIdx = 0;
            for (let i = 0; i < children.length; i++) {
                const thumb = children[i];
                if (!(thumb instanceof WorkspaceThumbnail.WorkspaceThumbnail))
                    continue;
                if (!thumb.mapped || !thumb.visible || thumb.opacity < 20)
                    continue;
                const [tx, ty] = thumb.get_transformed_position();
                const [tw, th] = thumb.get_transformed_size();
                if (tw >= 36 && th >= 20) {
                    const x0 = Math.max(mon.x, tx + 3);
                    const x1 = Math.min(mon.x + mon.width, tx + tw - 3);
                    if (x1 - x0 >= 24 && ty >= mon.y && ty <= mon.y + mon.height) {
                        descriptors.push({
                            id: `thumb:${thumbIdx}`,
                            x: x0 - mon.x,
                            y: ty - mon.y,
                            width: x1 - x0,
                            maxHeight: 6.0,
                            kind: 'card',
                            initialSnow: 4.0,
                        });
                    }
                }
                thumbIdx++;
            }
        }

        // 3. Visible WindowPreview cards (bounded traversal ONLY inside _workspacesDisplay)
        const cardEntries = [];
        const badgeBlockers = [];
        const wsDisplay = controls._workspacesDisplay;
        if (!viewTransitioning && wsDisplay && wsDisplay.visible && wsDisplay.opacity > 20) {
            const stack = [wsDisplay];
            let visited = 0;
            let cardIdx = 0;

            while (stack.length > 0 && visited < 260) {
                const actor = stack.pop();
                visited++;
                if (!actor || !actor.visible)
                    continue;

                if (actor instanceof Shell.WindowPreview) {
                    if (!actor.mapped || actor.opacity < 20 || actor.inDrag)
                        continue;
                    const target = actor.window_container ?? actor;
                    const [gx, gy] = target.get_transformed_position();
                    const [gw, gh] = target.get_transformed_size();

                    if (gw >= 48 && gh >= 48) {
                        const x0 = Math.max(mon.x, gx + 4);
                        const x1 = Math.min(mon.x + mon.width, gx + gw - 4);
                        if (x1 - x0 >= 32 && gy >= mon.y && gy <= mon.y + mon.height) {
                            const winId = actor.metaWindow?.get_id?.() ?? cardIdx;
                            cardEntries.push({
                                id: `card:${winId}`,
                                x: x0 - mon.x,
                                y: gy - mon.y,
                                width: x1 - x0,
                            });
                        }

                        if (wantCardHats && actor._icon) {
                            const appId = Shell.WindowTracker.get_default()
                                .get_window_app(actor.metaWindow)?.get_id?.() ?? '';
                            if (this._isAppHatAllowed(appId)) {
                                const rec = this._pushSantaIcon(santaIcons, seenActors, actor._icon, mon, 0.80, openFolderBoxes);
                                if (rec) {
                                    // Reserve a 2px margin around badge + Santa hat so lower window caps break cleanly
                                    badgeBlockers.push({
                                        x: rec.x - 4,
                                        y: rec.y - rec.size * 0.55 - 2,
                                        width: rec.size + 8,
                                        height: rec.size * 1.55 + 4,
                                    });
                                }
                            }
                        }
                    }
                    cardIdx++;
                    continue;
                }

                const children = actor.get_children();
                for (let i = 0; i < children.length; i++)
                    stack.push(children[i]);
            }
        }

        const snowBlockers = openFolderBoxes.length > 0
            ? badgeBlockers.concat(openFolderBoxes)
            : badgeBlockers;

        for (let i = 0; i < cardEntries.length; i++) {
            const c = cardEntries[i];
            const visibleSpans = snowBlockers.length > 0
                ? subtractRectsFromSpan(c.x, c.x + c.width, c.y, snowBlockers)
                : [[c.x, c.x + c.width]];

            if (visibleSpans.length > 0) {
                descriptors.push({
                    id: c.id,
                    x: c.x,
                    y: c.y,
                    width: c.width,
                    maxHeight: 11.0,
                    kind: 'card',
                    initialSnow: 8.5,
                    visibleSpans,
                });
            }
        }

        // 4. Dash pill upper snow rim & Santa hats on real dock AppIcons (no hat on Show Apps)
        const dash = controls.dash;
        const dashTarget = dash?._background;
        if (dashTarget && dashTarget.mapped && dashTarget.visible && dashTarget.opacity > 20) {
            const [dx, dy] = dashTarget.get_transformed_position();
            const [dw, dh] = dashTarget.get_transformed_size();
            if (dw >= 48 && dh >= 20) {
                const x0 = Math.max(mon.x, dx + 14);
                const x1 = Math.min(mon.x + mon.width, dx + dw - 14);
                if (x1 - x0 >= 32 && dy >= mon.y && dy <= mon.y + mon.height) {
                    descriptors.push({
                        id: 'ov:dash',
                        x: x0 - mon.x,
                        y: dy - mon.y,
                        width: x1 - x0,
                        maxHeight: 9.0,
                        kind: 'dock',
                        initialSnow: 6.5,
                    });
                }
            }
        }

        if (wantDockHats && dash) {
            const dashItems = dash._box?.get_children?.() ?? [];
            for (let i = 0; i < dashItems.length; i++) {
                const item = dashItems[i];
                if (!item || item.animatingOut || !item.visible || !item.mapped || item.opacity < 20)
                    continue;
                if (!(item.child instanceof AppDisplay.AppIcon))
                    continue;
                const appId = item.child.app?.get_id?.() ?? item.child._id ?? '';
                if (!this._isAppHatAllowed(appId))
                    continue;
                const iconActor = item.child.icon?.icon ?? item.child.icon?._iconBin ?? item.child.icon;
                this._pushSantaIcon(santaIcons, seenActors, iconActor, mon, 0.76, openFolderBoxes);
            }
        }

        // 5. App Grid icons (closed folder tiles skipped; icons occluded by an open folder dialog skipped)
        if (wantGridHats && !viewTransitioning && appDisplay && appDisplay.visible && appDisplay.opacity > 20) {
            const items = appDisplay._orderedItems ?? [];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (!(item instanceof AppDisplay.AppIcon))
                    continue;
                if (!item.mapped || !item.visible || item.opacity < 20)
                    continue;
                const appId = item.app?.get_id?.() ?? item._id ?? '';
                if (!this._isAppHatAllowed(appId))
                    continue;
                const iconActor = item.icon?.icon ?? item.icon?._iconBin ?? item.icon;
                this._pushSantaIcon(santaIcons, seenActors, iconActor, mon, 0.80, openFolderBoxes);
            }
        }

        return {descriptors, santaIcons};
    }

    _syncTimerState() {
        if (this._shuttingDown || !this._settings)
            return;

        const enabled = this._settings.get_boolean('snow-enabled');
        const desktopSnow = this._settings.get_boolean('desktop-snow');
        const overviewOpen = Main.overview.visible;
        const active = enabled && (overviewOpen || desktopSnow);

        for (const entry of this._monitors) {
            if (!entry.destroyed)
                entry.area.visible = active;
        }

        if (!active) {
            this._stopTimer();
            return;
        }

        if (!this._timerId)
            this._startTimer();
    }

    _startTimer() {
        if (this._timerId)
            return;

        const presetName = this._settings.get_string('performance-preset');
        const fps = (PRESETS[presetName] ?? PRESETS.low).fps;
        const intervalMs = Math.max(16, Math.round(1000 / fps));
        this._lastTickUs = GLib.get_monotonic_time();

        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, intervalMs, () => {
            this._onTick();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopTimer() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
    }

    _restartTimer() {
        this._stopTimer();
        this._syncTimerState();
    }

    _onTick() {
        if (this._shuttingDown || !this._settings || !this._settings.get_boolean('snow-enabled'))
            return;

        const nowUs = GLib.get_monotonic_time();
        const dt = Math.min(0.06, Math.max(0.005, (nowUs - this._lastTickUs) / 1_000_000));
        this._lastTickUs = nowUs;

        const overviewOpen = Main.overview.visible;
        const desktopSnow = this._settings.get_boolean('desktop-snow');
        if (!overviewOpen && !desktopSnow) {
            this._syncTimerState();
            return;
        }

        const pauseFullscreen = this._settings.get_boolean('pause-fullscreen');
        const [gx, gy] = global.get_pointer();

        for (const entry of this._monitors) {
            if (entry.destroyed)
                continue;
            const {index, mon, area, world} = entry;

            if (!overviewOpen && pauseFullscreen && this._hasFullscreenWindowOnMonitor(index)) {
                if (area.visible)
                    area.visible = false;
                continue;
            }
            if (!area.visible)
                area.visible = true;

            world.setOverviewOpen(overviewOpen);

            let descriptors;
            let santaIcons = [];
            if (overviewOpen) {
                const ov = this._collectOverviewSurfaces(mon);
                descriptors = ov.descriptors;
                santaIcons = ov.santaIcons;
            } else {
                descriptors = this._collectDesktopSurfaces(mon);
            }

            world.syncSurfaces(descriptors);
            world.setSantaIcons(santaIcons);

            const inside =
                gx >= mon.x && gx < mon.x + mon.width &&
                gy >= mon.y && gy < mon.y + mon.height;
            world.updatePointer(gx - mon.x, gy - mon.y, inside, this._shovelActive, dt);

            world.step(dt);
            area.queue_repaint();
        }
    }
}
