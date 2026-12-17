import Cairo from 'gi://cairo';
import Gio from 'gi://Gio';
import {fitHat} from './hatFit.js';

const CRYSTAL_STAMP_SIZE = 20;
const CRYSTAL_HALF = CRYSTAL_STAMP_SIZE / 2;
const FLECK_STAMP_SIZE = 12;
const FLECK_HALF = FLECK_STAMP_SIZE / 2;

let _hatBaseSurface = null;
let _hatSizeCache = new Map();
let _grainStamp = null;
let _fleckStamp = null;
let _crystalStamp = null;
let _shovelStamp = null;
const _hatFitTmp = {x: 0, y: 0, side: 0, sidePx: 0};

function getHatBaseSurface() {
    if (_hatBaseSurface)
        return _hatBaseSurface;

    const hatFile = Gio.File.new_for_uri(import.meta.url)
        .get_parent()
        .get_child('assets')
        .get_child('santa-hat.png');
    _hatBaseSurface = Cairo.ImageSurface.createFromPNG(hatFile.get_path());
    return _hatBaseSurface;
}

function getScaledHatSurface(sidePx) {
    let cached = _hatSizeCache.get(sidePx);
    if (cached)
        return cached;

    const base = getHatBaseSurface();
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, sidePx, sidePx);
    const cr = new Cairo.Context(surface);
    try {
        const scale = sidePx / base.getWidth();
        cr.scale(scale, scale);
        cr.setSourceSurface(base, 0, 0);
        const pat = cr.getSource();
        pat.setFilter(Cairo.Filter.BEST);
        cr.paint();
    } finally {
        cr.$dispose();
    }

    // Keep cache bounded
    if (_hatSizeCache.size > 32)
        _hatSizeCache.clear();
    _hatSizeCache.set(sidePx, surface);
    return surface;
}

function getGrainStamp() {
    if (_grainStamp)
        return _grainStamp;

    const size = 10;
    const half = size / 2;
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, size, size);
    const cr = new Cairo.Context(surface);
    try {
        const g = new Cairo.RadialGradient(half, half, 0.4, half, half, half - 0.6);
        g.addColorStopRGBA(0.0, 0.99, 0.995, 1.0, 1.0);
        g.addColorStopRGBA(0.55, 0.95, 0.98, 1.0, 0.85);
        g.addColorStopRGBA(1.0, 0.88, 0.94, 1.0, 0.0);
        cr.setSource(g);
        cr.arc(half, half, half - 0.6, 0, Math.PI * 2);
        cr.fill();
    } finally {
        cr.$dispose();
    }
    _grainStamp = surface;
    return _grainStamp;
}

function getFleckStamp() {
    if (_fleckStamp)
        return _fleckStamp;

    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, FLECK_STAMP_SIZE, FLECK_STAMP_SIZE);
    const cr = new Cairo.Context(surface);
    try {
        const lobes = [
            [0, 0, 2.8, 0.96],
            [-1.8, 0.8, 2.0, 0.84],
            [1.9, -0.7, 2.1, 0.88],
            [-0.7, -1.9, 1.8, 0.82],
        ];
        for (const [lx, ly, lr, la] of lobes) {
            const g = new Cairo.RadialGradient(
                FLECK_HALF + lx, FLECK_HALF + ly, 0.3,
                FLECK_HALF + lx, FLECK_HALF + ly, lr
            );
            g.addColorStopRGBA(0.0, 0.99, 0.995, 1.0, la);
            g.addColorStopRGBA(0.68, 0.92, 0.96, 1.0, la * 0.65);
            g.addColorStopRGBA(1.0, 0.84, 0.92, 1.0, 0.0);
            cr.setSource(g);
            cr.arc(FLECK_HALF + lx, FLECK_HALF + ly, lr, 0, Math.PI * 2);
            cr.fill();
        }
    } finally {
        cr.$dispose();
    }
    _fleckStamp = surface;
    return _fleckStamp;
}

function getCrystalStamp() {
    if (_crystalStamp)
        return _crystalStamp;

    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, CRYSTAL_STAMP_SIZE, CRYSTAL_STAMP_SIZE);
    const cr = new Cairo.Context(surface);
    try {
        cr.translate(CRYSTAL_HALF, CRYSTAL_HALF);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setSourceRGBA(0.98, 0.995, 1.0, 0.96);
        const arm = 8.2;

        for (let i = 0; i < 6; i++) {
            cr.save();
            cr.rotate((Math.PI / 3) * i);
            cr.setLineWidth(1.1);
            cr.moveTo(0, 0);
            cr.lineTo(0, -arm);
            cr.stroke();

            cr.setLineWidth(0.85);
            cr.moveTo(0, -arm * 0.48);
            cr.lineTo(-2.4, -arm * 0.70);
            cr.moveTo(0, -arm * 0.48);
            cr.lineTo(2.4, -arm * 0.70);

            cr.moveTo(0, -arm * 0.76);
            cr.lineTo(-1.5, -arm * 0.90);
            cr.moveTo(0, -arm * 0.76);
            cr.lineTo(1.5, -arm * 0.90);
            cr.stroke();
            cr.restore();
        }
    } finally {
        cr.$dispose();
    }

    _crystalStamp = surface;
    return _crystalStamp;
}

function getShovelStamp() {
    if (_shovelStamp)
        return _shovelStamp;

    // Crisp 36x42 cached red scoop + wooden handle stamp (cutting edge near (14, 28))
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 40, 44);
    const cr = new Cairo.Context(surface);
    try {
        cr.translate(16, 30);

        // Wooden handle up-right
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineWidth(3.6);
        cr.setSourceRGBA(0.54, 0.33, 0.16, 0.98);
        cr.moveTo(2, -5);
        cr.lineTo(16, -24);
        cr.stroke();

        // Red D-grip handle
        cr.setLineWidth(2.8);
        cr.setSourceRGBA(0.85, 0.15, 0.18, 0.98);
        cr.moveTo(12, -27);
        cr.lineTo(20, -21);
        cr.stroke();

        // Crisp 24 px red scoop blade
        cr.newPath();
        cr.moveTo(-12, -6);
        cr.lineTo(12, -6);
        cr.curveTo(13, 5, 10, 11, 0, 11.5);
        cr.curveTo(-10, 11, -13, 5, -12, -6);
        cr.closePath();

        cr.setSourceRGBA(0.84, 0.16, 0.20, 0.96);
        cr.fillPreserve();
        cr.setLineWidth(1.2);
        cr.setSourceRGBA(0.97, 0.99, 1.0, 0.92);
        cr.stroke();
    } finally {
        cr.$dispose();
    }

    _shovelStamp = surface;
    return _shovelStamp;
}

export function releaseRendererCaches() {
    _hatBaseSurface = null;
    _hatSizeCache.clear();
    _grainStamp = null;
    _fleckStamp = null;
    _crystalStamp = null;
    _shovelStamp = null;
}

function drawSurfaceCap(cr, surf) {
    const band = surf.bins;
    const len = band.length;
    if (len < 4)
        return;

    const spans = surf.visibleSpans;
    const baseline = surf.y;

    for (let s = 0; s < spans.length; s++) {
        const [spanStart, spanEnd] = spans[s];
        const iStart = Math.max(0, Math.floor(spanStart - surf.x));
        const iEnd = Math.min(len, Math.ceil(spanEnd - surf.x));
        if (iEnd - iStart < 2)
            continue;

        // Two-pass crisp fill from powder.js (#C5D8E8 underside + #F7FBFF top crest)
        for (let pass = 0; pass < 2; pass++) {
            if (pass === 0)
                cr.setSourceRGBA(0.77, 0.85, 0.92, 0.95);
            else
                cr.setSourceRGBA(0.97, 0.99, 1.0, 1.0);

            cr.newPath();
            let i = iStart;
            let hasSegments = false;
            while (i < iEnd) {
                while (i < iEnd && band[i] <= 0.08)
                    i++;
                const segStart = i;
                if (segStart >= iEnd)
                    break;

                hasSegments = true;
                cr.moveTo(surf.x + segStart, baseline - pass * Math.min(0.85, band[segStart] * 0.24));
                while (i < iEnd && band[i] > 0.08) {
                    cr.lineTo(surf.x + i + 0.5, baseline - band[i]);
                    i++;
                }
                cr.lineTo(surf.x + i, baseline - pass * Math.min(0.85, band[i - 1] * 0.24));
                cr.closePath();
            }
            if (hasSegments)
                cr.fill();
        }

        // Occasional tiny 2-4 px icicles on wide window/card/dock edges (<= 1 per 240 px)
        if (surf.kind === 'window' || surf.kind === 'card' || surf.kind === 'dock') {
            const spanW = iEnd - iStart;
            if (spanW >= 120) {
                const step = 240;
                const offset = 60 + (surf.seed % 110);
                cr.setSourceRGBA(0.82, 0.90, 0.97, 0.72);
                for (let b = iStart + offset; b < iEnd - 20; b += step) {
                    const h = band[b];
                    if (h < 2.8)
                        continue;
                    const ix = surf.x + b;
                    const drop = 2.0 + Math.min(2.0, (h - 2.6) * 0.8);
                    cr.newPath();
                    cr.moveTo(ix - 1.1, baseline);
                    cr.lineTo(ix, baseline + drop);
                    cr.lineTo(ix + 1.1, baseline);
                    cr.closePath();
                    cr.fill();
                }
            }
        }
    }
}

function drawTwinklingStars(cr, world) {
    const w = world.width;
    const h = world.height;
    const t = world.time;

    // 18 tiny crisp stars placed strictly in the upper/outer Aurora margin
    for (let i = 0; i < 18; i++) {
        const isSide = i >= 12;
        const sx = isSide
            ? (i % 2 === 0 ? ((i * 53) % 90) / 1000 * w : (1 - ((i * 47) % 90) / 1000) * w)
            : (0.04 + (((i * 197 + 43) % 920) / 1000)) * w;
        const sy = isSide
            ? (0.14 + (((i * 131) % 450) / 1000)) * h
            : (0.035 + (((i * 89 + 19) % 105) / 1000)) * h;

        const pulse = 0.5 + 0.5 * Math.sin(t * (1.4 + (i % 4) * 0.45) + i * 1.7);
        const alpha = 0.18 + 0.62 * pulse;
        cr.setSourceRGBA(0.96, 0.98, 1.0, alpha);

        if (i % 4 === 0 && pulse > 0.65) {
            // Subtle crisp 4-point star glint
            const arm = 2.2 + pulse * 1.6;
            cr.setLineWidth(0.9);
            cr.moveTo(sx - arm, sy);
            cr.lineTo(sx + arm, sy);
            cr.moveTo(sx, sy - arm);
            cr.lineTo(sx, sy + arm);
            cr.stroke();
        } else {
            const r = i % 3 === 0 ? 1.4 : 1.0;
            cr.rectangle(sx, sy, r, r);
            cr.fill();
        }
    }
}

function drawSantaHats(cr, icons) {
    if (!icons || icons.length === 0)
        return;

    for (let i = 0; i < icons.length; i++) {
        const icon = icons[i];
        const cuffRatio = icon.cuffRatio ?? 0.80;
        const overlap = icon.overlap ?? 0.09;
        if (!fitHat(_hatFitTmp, icon.x, icon.y, icon.size, icon.size, 1, cuffRatio, overlap))
            continue;

        const hatSurface = getScaledHatSurface(_hatFitTmp.sidePx);
        cr.setSourceSurface(hatSurface, Math.round(_hatFitTmp.x), Math.round(_hatFitTmp.y));
        cr.paint();
    }
}

function drawShovel(cr, world) {
    const stamp = getShovelStamp();
    cr.save();
    cr.translate(world.pointerX, world.pointerY);
    cr.rotate(world.shovelTilt);
    cr.setSourceSurface(stamp, -16, -30);
    cr.paint();
    cr.restore();
}

export function drawSnowWorld(cr, world, shovelActive, showSantaCaps = true, clearSurface = true) {
    if (clearSurface) {
        cr.save();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.restore();
        cr.setOperator(Cairo.Operator.OVER);
    }

    // 1. Subtle twinkling stars in upper/outer Aurora margin during Overview
    if (world.overviewOpen)
        drawTwinklingStars(cr, world);

    // 2. Overnight-dusting snow caps along tracked surfaces
    for (let i = 0; i < world.surfaceList.length; i++)
        drawSurfaceCap(cr, world.surfaceList[i]);

    // 3. Realistic falling snow (soft-edge grains, organic flecks, and 6-arm crystals)
    const grainStamp = getGrainStamp();
    const fleckStamp = getFleckStamp();
    const crystalStamp = getCrystalStamp();
    const target = world._activeFlakeTarget;
    for (let i = 0; i < target; i++) {
        const f = world._flakePool[i];
        if (!f.active)
            continue;

        if (f.kind === 0) {
            const scale = (f.r * 1.3) / 7.5;
            cr.save();
            cr.translate(f.x, f.y);
            cr.scale(scale, scale);
            cr.setSourceSurface(grainStamp, -5, -5);
            cr.paintWithAlpha(f.alpha);
            cr.restore();
        } else if (f.kind === 1) {
            const scale = (f.r * 1.55) / 8.5;
            cr.save();
            cr.translate(f.x, f.y);
            cr.rotate(f.rot);
            cr.scale(scale, scale);
            cr.setSourceSurface(fleckStamp, -FLECK_HALF, -FLECK_HALF);
            cr.paintWithAlpha(f.alpha);
            cr.restore();
        } else {
            const scale = (f.r * 1.5) / 16.4;
            cr.save();
            cr.translate(f.x, f.y);
            cr.rotate(f.rot);
            cr.scale(scale, scale);
            cr.setSourceSurface(crystalStamp, -CRYSTAL_HALF, -CRYSTAL_HALF);
            cr.paintWithAlpha(f.alpha);
            cr.restore();
        }
    }

    // 4. Fluffy snow clumps dislodged by window shaking or shovel swipes
    const maxClumps = world.preset.maxClumps;
    for (let i = 0; i < maxClumps; i++) {
        const c = world._clumpPool[i];
        if (!c.active)
            continue;
        const scale = (c.r * 1.6) / 7.5;
        cr.save();
        cr.translate(c.x, c.y);
        cr.scale(scale, scale);
        cr.setSourceSurface(fleckStamp, -FLECK_HALF, -FLECK_HALF);
        cr.paintWithAlpha(c.alpha);
        cr.restore();
    }

    // 5. Photorealistic Santa hats on real app icons (drawn after flakes)
    if (showSantaCaps)
        drawSantaHats(cr, world.santaIcons);

    // 6. Active shovel sprite (hidden when idle; visible during active swipe)
    if (shovelActive && world.pointerInside && world.shovelVisibleTimer > 0)
        drawShovel(cr, world);
}
