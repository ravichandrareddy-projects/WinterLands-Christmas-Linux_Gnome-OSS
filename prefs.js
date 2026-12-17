import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class WinterlandPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.set_default_size(580, 660);

        const settings = this.getSettings();

        this._buildGeneralPage(window, settings);
        this._buildSantaHatsPage(window, settings);
    }

    _buildGeneralPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Snow & Overview',
            icon_name: 'weather-snow-symbolic',
        });

        const mainGroup = new Adw.PreferencesGroup({
            title: 'Winterland Behavior',
            description: 'Configure where snow appears and how it behaves on your desktop.',
        });

        const snowSwitch = new Adw.SwitchRow({
            title: 'Enable Winterland',
            subtitle: 'Master switch for all Winterland snow, hats, and Aurora Overview effects',
        });
        settings.bind('snow-enabled', snowSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(snowSwitch);

        const desktopSwitch = new Adw.SwitchRow({
            title: 'Snowfall on Desktop',
            subtitle: 'Show falling snow on normal work windows outside Overview',
        });
        settings.bind('desktop-snow', desktopSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(desktopSwitch);

        const desktopCrystalsSwitch = new Adw.SwitchRow({
            title: 'Crystal Snowflake Symbols on Desktop',
            subtitle: 'Off = small snow dots only; On = show 6-arm crystal snowflake shapes',
        });
        settings.bind('desktop-crystals', desktopCrystalsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(desktopCrystalsSwitch);

        const overviewCrystalsSwitch = new Adw.SwitchRow({
            title: 'Crystal Snowflake Symbols in Overview',
            subtitle: 'Off = clean snow dots only; On = show 6-arm crystal snowflake shapes',
        });
        settings.bind('overview-crystals', overviewCrystalsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(overviewCrystalsSwitch);

        const overviewSwitch = new Adw.SwitchRow({
            title: 'Aurora Winterland Overview',
            subtitle: 'Show the Aurora, snowman, and gifts backdrop when pressing Super',
        });
        settings.bind('winter-overview', overviewSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(overviewSwitch);

        const windowSnowSwitch = new Adw.SwitchRow({
            title: 'Snow Dusting on Windows & Dock',
            subtitle: 'Accumulate snow along Overview cards, dock, and (if enabled) desktop windows',
        });
        settings.bind('window-snow', windowSnowSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(windowSnowSwitch);

        const fullscreenSwitch = new Adw.SwitchRow({
            title: 'Pause in Fullscreen',
            subtitle: 'Automatically pause desktop snow while watching fullscreen video or games',
        });
        settings.bind('pause-fullscreen', fullscreenSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        mainGroup.add(fullscreenSwitch);

        const presetModel = new Gtk.StringList({
            strings: [
                'Light (Low-End Friendly, 30 FPS)',
                'Balanced Snowfall (30 FPS)',
                'Festive Heavy (30 FPS)',
            ],
        });
        const presetIds = ['low', 'balanced', 'festive'];
        const presetRow = new Adw.ComboRow({
            title: 'Snow Density Preset',
            model: presetModel,
        });
        const currentPreset = settings.get_string('performance-preset');
        presetRow.set_selected(Math.max(0, presetIds.indexOf(currentPreset)));
        presetRow.connect('notify::selected', () => {
            const idx = presetRow.get_selected();
            if (idx >= 0 && idx < presetIds.length)
                settings.set_string('performance-preset', presetIds[idx]);
        });
        mainGroup.add(presetRow);

        const shovelRow = new Adw.ActionRow({
            title: 'Interactive Snow Shovel Shortcut',
            subtitle: 'Press Super + Shift + S (or toggle from the ❄ top-bar menu) and swipe snow away',
        });
        mainGroup.add(shovelRow);

        page.add(mainGroup);
        window.add(page);
    }

    _buildSantaHatsPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Santa Hats',
            icon_name: 'applications-other-symbolic',
        });

        const modeGroup = new Adw.PreferencesGroup({
            title: 'Santa Hat Rules',
            description: 'Closed folders (Utilities, System) and Show Apps never wear hats.',
        });

        const capsSwitch = new Adw.SwitchRow({
            title: 'Enable Santa Hats on App Icons',
        });
        settings.bind('santa-caps', capsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        modeGroup.add(capsSwitch);

        const dockHatsSwitch = new Adw.SwitchRow({
            title: 'Bottom Dock Apps',
            subtitle: 'Show Santa hats on apps in the bottom dock bar',
        });
        settings.bind('santa-hats-dock', dockHatsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        modeGroup.add(dockHatsSwitch);

        const cardHatsSwitch = new Adw.SwitchRow({
            title: 'Window Card Badges',
            subtitle: 'Show Santa hats on opened window card icons in Super-key Overview',
        });
        settings.bind('santa-hats-window-cards', cardHatsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        modeGroup.add(cardHatsSwitch);

        const gridHatsSwitch = new Adw.SwitchRow({
            title: 'All Apps Grid & Open Folders',
            subtitle: 'Show Santa hats on apps in the Show Apps grid and inside open folders',
        });
        settings.bind('santa-hats-app-grid', gridHatsSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        modeGroup.add(gridHatsSwitch);

        const allAppsSwitch = new Adw.SwitchRow({
            title: 'All Apps Get Santa Hats',
            subtitle: 'Turn this off to choose specific applications below',
            active: settings.get_string('santa-hat-mode') === 'all',
        });
        modeGroup.add(allAppsSwitch);
        page.add(modeGroup);

        // App selection group
        const appsGroup = new Adw.PreferencesGroup({
            title: 'Choose Applications',
            description: 'Select which apps wear a Santa hat in the dock, Overview badges, and App Grid.',
        });

        // Header toolbar: search box + Select All / Clear buttons
        const headerBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 8,
            margin_bottom: 8,
        });
        const searchEntry = new Gtk.SearchEntry({
            placeholder_text: 'Search installed apps...',
            hexpand: true,
        });
        const selectAllBtn = new Gtk.Button({label: 'Select All'});
        const clearBtn = new Gtk.Button({label: 'Clear'});
        headerBox.append(searchEntry);
        headerBox.append(selectAllBtn);
        headerBox.append(clearBtn);
        appsGroup.add(headerBox);

        const visibleApps = Gio.AppInfo.get_all()
            .filter(app => app.should_show() && app.get_id())
            .sort((a, b) => a.get_display_name().localeCompare(b.get_display_name()));

        let selectedSet = new Set(settings.get_strv('santa-hat-apps'));
        const rows = [];
        let updating = false;

        const commitSelected = () => {
            settings.set_strv('santa-hat-apps', Array.from(selectedSet));
        };

        for (const app of visibleApps) {
            const appId = app.get_id();
            const row = new Adw.SwitchRow({
                title: app.get_display_name(),
                subtitle: appId,
                active: selectedSet.has(appId),
            });

            const gicon = app.get_icon();
            if (gicon) {
                const img = new Gtk.Image({
                    gicon,
                    pixel_size: 28,
                });
                row.add_prefix(img);
            }

            row.connect('notify::active', () => {
                if (updating)
                    return;
                if (row.active)
                    selectedSet.add(appId);
                else
                    selectedSet.delete(appId);
                commitSelected();
            });

            appsGroup.add(row);
            rows.push({row, appId, nameLower: app.get_display_name().toLowerCase(), idLower: appId.toLowerCase()});
        }

        const syncSensitivity = () => {
            const capsOn = settings.get_boolean('santa-caps');
            const customMode = settings.get_string('santa-hat-mode') === 'custom';
            dockHatsSwitch.set_sensitive(capsOn);
            cardHatsSwitch.set_sensitive(capsOn);
            gridHatsSwitch.set_sensitive(capsOn);
            allAppsSwitch.set_sensitive(capsOn);
            appsGroup.set_sensitive(capsOn && customMode);
        };

        allAppsSwitch.connect('notify::active', () => {
            settings.set_string('santa-hat-mode', allAppsSwitch.active ? 'all' : 'custom');
            syncSensitivity();
        });

        settings.connect('changed::santa-caps', syncSensitivity);
        settings.connect('changed::santa-hat-mode', () => {
            allAppsSwitch.set_active(settings.get_string('santa-hat-mode') === 'all');
            syncSensitivity();
        });

        searchEntry.connect('search-changed', () => {
            const q = searchEntry.get_text().trim().toLowerCase();
            for (const entry of rows) {
                const match = q === '' || entry.nameLower.includes(q) || entry.idLower.includes(q);
                entry.row.set_visible(match);
            }
        });

        selectAllBtn.connect('clicked', () => {
            updating = true;
            try {
                for (const entry of rows) {
                    selectedSet.add(entry.appId);
                    entry.row.set_active(true);
                }
            } finally {
                updating = false;
            }
            commitSelected();
        });

        clearBtn.connect('clicked', () => {
            updating = true;
            try {
                selectedSet.clear();
                for (const entry of rows)
                    entry.row.set_active(false);
            } finally {
                updating = false;
            }
            commitSelected();
        });

        syncSensitivity();
        page.add(appsGroup);
        window.add(page);
    }
}
