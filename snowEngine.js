import {shapeBand} from './powder.js';

export const PRESETS = {
    low: {
        fps: 30,
        desktopBaseFlakes: 48,
        overviewBaseFlakes: 70,
        maxFlakeCap: 175,
        maxClumps: 120,
        accumulationScale: 0.70,
    },
    balanced: {
        fps: 30,
        desktopBaseFlakes: 70,
        overviewBaseFlakes: 98,
        maxFlakeCap: 230,
        maxClumps: 150,
        accumulationScale: 0.80,
    },
    festive: {
        fps: 30,
        desktopBaseFlakes: 95,
        overviewBaseFlakes: 130,
        maxFlakeCap: 290,
        maxClumps: 190,
        accumulationScale: 0.90,
    },
};

const SHOVEL_BLADE_RADIUS = 24;
const GRAVITY = 520; // px / s^2

function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
}

function hashId(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/**
 * Computes non-occluded horizontal spans along a surface edge, given blocking rectangles.
 */
export function subtractRectsFromSpan(xStart, xEnd, yEdge, blockers) {
    let spans = [[xStart, xEnd]];
    for (let i = 0; i < blockers.length; i++) {
        const b = blockers[i];
        if (yEdge < b.y || yEdge > b.y + b.height)
            continue;
        if (b.x >= xEnd || b.x + b.width <= xStart)
            continue;

        const next = [];
        for (let j = 0; j < spans.length; j++) {
            const [s0, s1] = spans[j];
            if (b.x + b.width <= s0 || b.x >= s1) {
                next.push([s0, s1]);
                continue;
            }
            if (b.x > s0)
                next.push([s0, Math.min(s1, b.x)]);
            if (b.x + b.width < s1)
                next.push([Math.max(s0, b.x + b.width), s1]);
        }
        spans = next;
        if (spans.length === 0)
            break;
    }
    return spans;
}

export class SnowWorld {
    constructor(width, height, presetName = 'low') {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this.preset = PRESETS[presetName] ?? PRESETS.low;

        this.time = 0;
        this.overviewOpen = false;
        this.desktopCrystals = false;
        this.overviewCrystals = false;
        this.surfaces = new Map();
        this.surfaceList = [];
        this.santaIcons = [];

        // Pointer & shovel state in local monitor coordinates
        this.pointerX = -1000;
        this.pointerY = -1000;
        this.prevPointerX = -1000;
        this.prevPointerY = -1000;
        this.pointerVx = 0;
        this.pointerVy = 0;
        this.shovelTilt = 0;
        this.shovelLoad = 0;
        this.shovelVisibleTimer = 0;
        this.pointerInside = false;

        this._flakePool = Array.from({length: PRESETS.festive.maxFlakeCap}, () => ({
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            r: 1.5,
            phase: 0,
            amp: 5,
            alpha: 0.85,
            rot: 0,
            rotSpeed: 0,
            kind: 0, // 0: crisp 1-2px grain, 1: 2-3px fleck, 2: 4-6px 6-arm crystal
            active: false,
        }));

        this._clumpPool = Array.from({length: PRESETS.festive.maxClumps}, () => ({
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            r: 1.8,
            alpha: 0.92,
            active: false,
        }));
        this._clumpCursor = 0;

        this._activeFlakeTarget = this._computeFlakeTarget(false);
        this._syncFlakePoolCount();
    }

    _computeFlakeTarget(overviewOpen) {
        const areaRatio = (this.width * this.height) / (1024 * 576);
        const base = overviewOpen ? this.preset.overviewBaseFlakes : this.preset.desktopBaseFlakes;
        return clamp(Math.round(base * Math.sqrt(Math.max(0.5, areaRatio))), 16, this.preset.maxFlakeCap);
    }

    _syncFlakePoolCount() {
        const target = this._activeFlakeTarget;
        for (let i = 0; i < this._flakePool.length; i++) {
            if (i < target && !this._flakePool[i].active)
                this._respawnFlake(this._flakePool[i], true);
            else if (i >= target)
                this._flakePool[i].active = false;
        }
    }

    setPreset(presetName) {
        this.preset = PRESETS[presetName] ?? PRESETS.low;
        this._activeFlakeTarget = this._computeFlakeTarget(this.overviewOpen);
        this._syncFlakePoolCount();
    }

    setOverviewOpen(open) {
        if (this.overviewOpen === open)
            return;
        this.overviewOpen = open;
        this._activeFlakeTarget = this._computeFlakeTarget(open);
        this._reseedActiveFlakes();
    }

    setFlakeStyles(desktopCrystals, overviewCrystals) {
        if (this.desktopCrystals === desktopCrystals && this.overviewCrystals === overviewCrystals)
            return;
        this.desktopCrystals = desktopCrystals;
        this.overviewCrystals = overviewCrystals;
        this._reseedActiveFlakes();
    }

    _reseedActiveFlakes() {
        for (let i = 0; i < this._flakePool.length; i++) {
            if (i < this._activeFlakeTarget)
                this._respawnFlake(this._flakePool[i], true);
            else
                this._flakePool[i].active = false;
        }
    }

    resize(width, height) {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this._activeFlakeTarget = this._computeFlakeTarget(this.overviewOpen);
        this._syncFlakePoolCount();
    }

    setSantaIcons(icons) {
        this.santaIcons = icons;
    }

    clearAllSnow() {
        for (const surf of this.surfaces.values()) {
            surf.bins.fill(0);
            surf.dirty = true;
        }
        for (let i = 0; i < this._clumpPool.length; i++)
            this._clumpPool[i].active = false;
        this.shovelLoad = 0;
    }

    _respawnFlake(f, randomY = false) {
        const allowCrystals = this.overviewOpen ? this.overviewCrystals : this.desktopCrystals;
        if (!allowCrystals) {
            // Clean snow dots only (no 6-arm crystal snowflake symbols)
            f.kind = 0;
            if (this.overviewOpen) {
                f.r = 2.0 + Math.random() * 2.2;
                f.vy = 22 + Math.random() * 22;
                f.alpha = 0.55 + Math.random() * 0.32;
                f.amp = 6 + Math.random() * 10;
            } else {
                f.r = 1.6 + Math.random() * 1.1;
                f.vy = 18 + Math.random() * 18;
                f.alpha = 0.45 + Math.random() * 0.30;
                f.amp = 4 + Math.random() * 6;
            }
            f.x = Math.random() * this.width;
            f.y = randomY ? Math.random() * this.height : -6 - Math.random() * 20;
            f.vx = (Math.random() - 0.5) * 4;
            f.phase = Math.random() * Math.PI * 2;
            f.rot = 0;
            f.rotSpeed = 0;
            f.active = true;
            return;
        }

        const roll = Math.random();
        if (roll < 0.25) {
            // 25% medium soft-edged background flakes (3.2-4.8 px)
            f.kind = 0;
            f.r = 3.2 + Math.random() * 1.6;
            f.vy = 22 + Math.random() * 20;
            f.alpha = 0.55 + Math.random() * 0.30;
        } else if (roll < 0.70) {
            // 45% fluffy organic snow flecks (5.0-8.2 px)
            f.kind = 1;
            f.r = 5.0 + Math.random() * 3.2;
            f.vy = 26 + Math.random() * 22;
            f.alpha = 0.68 + Math.random() * 0.24;
        } else {
            // 30% big detailed six-arm crystal snowflakes (9.0-15.0 px)
            f.kind = 2;
            f.r = 9.0 + Math.random() * 6.0;
            f.vy = 30 + Math.random() * 24;
            f.alpha = 0.78 + Math.random() * 0.20;
        }

        f.x = Math.random() * this.width;
        f.y = randomY ? Math.random() * this.height : -14 - Math.random() * 30;
        f.vx = (Math.random() - 0.5) * 8;
        f.phase = Math.random() * Math.PI * 2;
        f.amp = 8 + Math.random() * 12; // lazy natural snowfall sway
        f.rot = Math.random() * Math.PI * 2;
        f.rotSpeed = (Math.random() - 0.5) * 0.95;
        f.active = true;
    }

    _spawnClump(x, y, vx, vy, r = 1.8, alpha = 0.92) {
        const maxClumps = this.preset.maxClumps;
        const c = this._clumpPool[this._clumpCursor % maxClumps];
        this._clumpCursor = (this._clumpCursor + 1) % maxClumps;
        c.x = x;
        c.y = y;
        c.vx = vx;
        c.vy = vy;
        c.r = r;
        c.alpha = alpha;
        c.active = true;
    }

    /**
     * Synchronizes tracked surfaces (1 px logical bin resolution via shapeBand).
     * Never refills already-shoveled surfaces on later frames.
     */
    syncSurfaces(descriptors) {
        const seen = new Set();
        const nextList = [];

        for (let i = 0; i < descriptors.length; i++) {
            const d = descriptors[i];
            const binCount = Math.max(0, Math.floor(d.width));
            if (binCount < 16)
                continue;

            seen.add(d.id);
            let surf = this.surfaces.get(d.id);

            if (!surf) {
                const seed = d.seed ?? hashId(d.id);
                const bins = d.initialSnow > 0
                    ? shapeBand(binCount, d.initialSnow, seed)
                    : new Float32Array(binCount);
                surf = {
                    id: d.id,
                    seed,
                    x: d.x,
                    y: d.y,
                    width: d.width,
                    maxHeight: d.maxHeight,
                    kind: d.kind,
                    bins,
                    visibleSpans: d.visibleSpans ?? [[d.x, d.x + d.width]],
                    dirty: true,
                    cache: null,
                };
                this.surfaces.set(d.id, surf);
            } else {
                const dx = d.x - surf.x;
                const dy = d.y - surf.y;
                const dw = d.width - surf.width;
                const speed = Math.hypot(dx, dy);

                if (surf.bins.length !== binCount) {
                    const resized = new Float32Array(binCount);
                    const copyLen = Math.min(surf.bins.length, binCount);
                    for (let k = 0; k < copyLen; k++)
                        resized[k] = surf.bins[k];
                    for (let k = binCount; k < surf.bins.length; k += 8) {
                        if (surf.bins[k] > 0.8) {
                            this._spawnClump(
                                surf.x + k,
                                surf.y,
                                (Math.random() - 0.5) * 35,
                                15 + Math.random() * 25,
                                1.6 + Math.random() * 1.4
                            );
                        }
                    }
                    surf.bins = resized;
                    surf.dirty = true;
                }

                // Shake-to-fall physics when a window or card moves
                if (speed > 2.4 || Math.abs(dw) > 6) {
                    const shakeRatio = clamp((speed - 1.5) / 28, 0.08, 0.65);
                    this._dislodgeSurface(surf, dx, dy, shakeRatio);
                }

                surf.x = d.x;
                surf.y = d.y;
                surf.width = d.width;
                surf.maxHeight = d.maxHeight;
                surf.kind = d.kind;
                surf.visibleSpans = d.visibleSpans ?? [[d.x, d.x + d.width]];
            }

            nextList.push(surf);
        }

        // Release snow when a window/card disappears
        for (const [id, surf] of this.surfaces.entries()) {
            if (!seen.has(id)) {
                this._releaseAllFromSurface(surf);
                this.surfaces.delete(id);
            }
        }

        this.surfaceList = nextList;
    }

    _dislodgeSurface(surf, dx, dy, ratio) {
        const bins = surf.bins;
        let changed = false;
        for (let i = 0; i < bins.length; i++) {
            const h = bins[i];
            if (h <= 0.15)
                continue;
            const lost = h * ratio;
            bins[i] = h - lost < 0.12 ? 0 : h - lost;
            changed = true;

            if (lost > 0.25 && i % 10 === 0 && Math.random() < 0.45) {
                const px = surf.x + i;
                const py = surf.y - bins[i] * 0.5;
                const vx = clamp(-dx * 2.5, -110, 110) + (Math.random() - 0.5) * 35;
                const vy = clamp(dy * 1.5, -20, 70) + 15 + Math.random() * 40;
                this._spawnClump(px, py, vx, vy, clamp(1.4 + lost * 0.35, 1.4, 3.0));
            }
        }
        if (changed)
            surf.dirty = true;
    }

    _releaseAllFromSurface(surf) {
        const bins = surf.bins;
        for (let i = 0; i < bins.length; i += 14) {
            const h = bins[i];
            if (h > 0.5) {
                this._spawnClump(
                    surf.x + i,
                    surf.y - h * 0.4,
                    (Math.random() - 0.5) * 45,
                    10 + Math.random() * 35,
                    clamp(1.4 + h * 0.25, 1.4, 2.8)
                );
            }
        }
    }

    /**
     * Updates cursor coordinates and performs active-swipe shoveling.
     * Shovel stays hidden when idle and reveals during active swipes.
     */
    updatePointer(localX, localY, inside, shovelActive, dt) {
        this.pointerInside = inside;
        if (!inside || !shovelActive) {
            this.pointerVx = 0;
            this.pointerVy = 0;
            this.shovelTilt *= 0.85;
            this.shovelLoad = Math.max(0, this.shovelLoad - dt * 2.0);
            this.shovelVisibleTimer = Math.max(0, this.shovelVisibleTimer - dt);
            return;
        }

        if (this.prevPointerX < -500) {
            this.prevPointerX = localX;
            this.prevPointerY = localY;
        } else {
            this.prevPointerX = this.pointerX;
            this.prevPointerY = this.pointerY;
        }

        this.pointerX = localX;
        this.pointerY = localY;

        const dx = this.pointerX - this.prevPointerX;
        const dy = this.pointerY - this.prevPointerY;
        const dist = Math.hypot(dx, dy);
        const safeDt = Math.max(0.008, dt);
        this.pointerVx = dx / safeDt;
        this.pointerVy = dy / safeDt;

        const targetTilt = clamp(dx * 0.032, -0.55, 0.55);
        this.shovelTilt += (targetTilt - this.shovelTilt) * 0.35;
        this.shovelLoad = Math.max(0, this.shovelLoad - dt * 1.8);

        if (dist > 2.0) {
            this.shovelVisibleTimer = 0.45;
            this._swipeShovel(this.prevPointerX, this.prevPointerY, this.pointerX, this.pointerY, dx, dy, safeDt);
        } else {
            this.shovelVisibleTimer = Math.max(0, this.shovelVisibleTimer - dt);
        }
    }

    _swipeShovel(x0, y0, x1, y1, dx, dy, dt) {
        const dist = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.min(8, Math.ceil(dist / 10)));
        const sprayVxBase = clamp((dx / dt) * 0.38, -220, 220);
        const sprayVyBase = clamp((dy / dt) * 0.20, -140, 80);

        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = x0 + dx * t;
            const py = y0 + dy * t;

            for (let i = 0; i < this.surfaceList.length; i++) {
                const surf = this.surfaceList[i];
                if (px + SHOVEL_BLADE_RADIUS < surf.x || px - SHOVEL_BLADE_RADIUS > surf.x + surf.width)
                    continue;
                if (py - SHOVEL_BLADE_RADIUS > surf.y + 8 || py + SHOVEL_BLADE_RADIUS < surf.y - surf.maxHeight - 8)
                    continue;

                const startBin = Math.max(0, Math.floor(px - SHOVEL_BLADE_RADIUS - surf.x));
                const endBin = Math.min(
                    surf.bins.length - 1,
                    Math.ceil(px + SHOVEL_BLADE_RADIUS - surf.x)
                );

                let touched = false;
                for (let b = startBin; b <= endBin; b++) {
                    const bx = surf.x + b;
                    const dBin = Math.abs(bx - px);
                    if (dBin > SHOVEL_BLADE_RADIUS)
                        continue;

                    const h = surf.bins[b];
                    if (h <= 0.1)
                        continue;

                    const power = 1.0 - (dBin / SHOVEL_BLADE_RADIUS) * 0.4;
                    const nextH = h * (1.0 - 0.92 * power);
                    const scooped = h - (nextH < 0.15 ? 0 : nextH);
                    surf.bins[b] = nextH < 0.15 ? 0 : nextH;
                    touched = true;

                    if (b % 7 === 0 && scooped > 0.3) {
                        this.shovelLoad = Math.min(1.0, this.shovelLoad + scooped * 0.08);
                        this._spawnClump(
                            bx,
                            surf.y - surf.bins[b] - 1,
                            sprayVxBase + (Math.random() - 0.5) * 75,
                            Math.min(-25, sprayVyBase) - 35 - Math.random() * 75,
                            clamp(1.5 + scooped * 0.25, 1.5, 3.0)
                        );
                    }
                }
                if (touched)
                    surf.dirty = true;
            }
        }
    }

    _depositOnSurface(surf, x, amount) {
        const idx = Math.floor(x - surf.x);
        if (idx < 0 || idx >= surf.bins.length)
            return false;

        let exposed = false;
        for (let i = 0; i < surf.visibleSpans.length; i++) {
            const [s0, s1] = surf.visibleSpans[i];
            if (x >= s0 && x <= s1) {
                exposed = true;
                break;
            }
        }
        if (!exposed)
            return false;

        const add = amount * this.preset.accumulationScale;
        const r = 3;
        for (let k = -r; k <= r; k++) {
            const bi = idx + k;
            if (bi < 0 || bi >= surf.bins.length)
                continue;
            const weight = 1.0 - Math.abs(k) / (r + 1);
            surf.bins[bi] = Math.min(surf.maxHeight, surf.bins[bi] + add * weight);
        }
        surf.dirty = true;
        return true;
    }

    step(dt) {
        const safeDt = clamp(dt, 0.005, 0.06);
        this.time += safeDt;

        const target = this._activeFlakeTarget;
        for (let i = 0; i < target; i++) {
            const f = this._flakePool[i];
            if (!f.active)
                continue;

            const prevY = f.y;
            const sway = Math.sin(this.time * 1.15 + f.phase) * f.amp;
            f.x += (f.vx + sway) * safeDt;
            f.y += f.vy * safeDt;
            f.rot += f.rotSpeed * safeDt;

            if (f.x < -8)
                f.x = this.width + 6;
            else if (f.x > this.width + 8)
                f.x = -6;

            let landed = false;
            for (let s = 0; s < this.surfaceList.length; s++) {
                const surf = this.surfaceList[s];
                if (f.x < surf.x || f.x > surf.x + surf.width)
                    continue;
                const surfaceTop = surf.y - 1;
                if (prevY <= surfaceTop && f.y >= surfaceTop) {
                    if (this._depositOnSurface(surf, f.x, 0.55 + f.r * 0.15)) {
                        this._respawnFlake(f, false);
                        landed = true;
                        break;
                    }
                }
            }

            // Exit cleanly below screen (no bottom floor snowbank)
            if (!landed && f.y > this.height + 8)
                this._respawnFlake(f, false);
        }

        const maxClumps = this.preset.maxClumps;
        for (let i = 0; i < maxClumps; i++) {
            const c = this._clumpPool[i];
            if (!c.active)
                continue;

            c.vy += GRAVITY * safeDt;
            c.vx *= 0.985;
            c.x += c.vx * safeDt;
            c.y += c.vy * safeDt;

            if (c.y > this.height + 16 || c.x < -30 || c.x > this.width + 30)
                c.active = false;
        }
    }
}
