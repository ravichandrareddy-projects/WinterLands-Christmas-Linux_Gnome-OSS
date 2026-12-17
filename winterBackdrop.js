import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// Reusable inside Winterland. No per-frame code and no changes to existing
// Shell styles. The background belongs to the Overview, never to a workspace.
export class WinterBackdrop {
    constructor(extensionDir) {
        this._file = extensionDir.get_child('assets').get_child('winter.png');
        this._layer = null;
        this._monitorId = 0;
    }

    enable() {
        if (this._layer)
            return;
        const layout = Main.layoutManager;
        const group = layout.overviewGroup;
        if (!group?.insert_child_at_index)
            throw new Error('Winterland Sky could not locate the Overview group');
        if (!this._file.query_exists(null))
            throw new Error('Winterland Sky requires assets/winter.png');

        try {
            const layer = new St.Widget({
                name: 'winterland-sky-layer',
                reactive: false,
                can_focus: false,
                x_expand: true,
                y_expand: true,
                layout_manager: new Clutter.FixedLayout(),
            });
            this._layer = layer;
            layer.connect('destroy', () => {
                this._unwatch();
                this._layer = null;
            });
            group.insert_child_at_index(layer, 0);
            this._sync();
            this._monitorId = layout.connect('monitors-changed', () => {
                try {
                    this._sync();
                } catch (error) {
                    console.error('Winterland Sky could not update monitors', error);
                    this.disable();
                }
            });
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    _sync() {
        const layer = this._layer;
        if (!layer)
            return;
        layer.destroy_all_children();
        layer.set_size(global.stage.width, global.stage.height);
        // St paints a local file on a non-reactive actor, behind the workspace
        // views. Keep the complete composition visible on non-16:9 displays.
        const uri = this._file.get_uri();
        for (const monitor of Main.layoutManager.monitors) {
            const {x, y, width, height} = monitor;
            if (width <= 0 || height <= 0)
                continue;
            const sky = new St.Widget({
                reactive: false,
                can_focus: false,
                clip_to_allocation: true,
                style: `background-color: #020d21; background-image: url("${uri}"); background-size: contain; background-repeat: no-repeat;`,
            });
            sky.set_position(x, y);
            sky.set_size(width, height);
            layer.add_child(sky);
        }
    }

    _unwatch() {
        if (this._monitorId) {
            Main.layoutManager.disconnect(this._monitorId);
            this._monitorId = 0;
        }
    }

    disable() {
        this._unwatch();
        this._layer?.destroy();
        this._layer = null;
    }
}
