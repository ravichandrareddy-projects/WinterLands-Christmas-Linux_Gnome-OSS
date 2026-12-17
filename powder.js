// Pure ES module for the existing Winterland engine. All lengths are logical
// pixels. Reuse a band for each tracked actor. Call shapeBand on resize,
// then write the returned heights into your normal snow accumulation model.
export function shapeBand(width, peak, seed = 17) {
    const n = Math.max(0, Math.floor(width));
    const band = new Float32Array(n);
    let state = seed >>> 0;
    function random() {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    }
    const scale = Math.min(1, Math.max(0.22, n / 160));
    let left = Math.floor(3 * scale);
    while (left < n - 2) {
        const w = Math.min(n - 1 - left, Math.max(3, Math.round((18 + random() * 54) * scale)));
        const h = peak * (0.53 + random() * 0.47);
        let texture = 0.5;
        for (let i = 0; i < w; i++) {
            texture = texture * 0.66 + random() * 0.34;
            const taper = Math.sin(Math.PI * i / w) ** 0.58;
            band[left + i] = h * taper * (0.64 + 0.36 * texture);
        }
        left += w + Math.max(2, Math.round(scale * (6 + 12 * random())));
    }
    return band;
}

// Cairo.Context adapter. Use only to rebuild the dirty strip cache.
// Heights may be zero after shoveling. Zero height never draws a baseline.
export function drawBand(cr, band, x, baseline) {
    cr.save();
    try {
        for (let pass = 0; pass < 2; pass++) {
            if (pass === 0)
                cr.setSourceRGBA(0.77, 0.85, 0.92, 0.95);
            else
                cr.setSourceRGBA(0.97, 0.99, 1, 1);
            cr.newPath();
            let i = 0;
            while (i < band.length) {
                while (i < band.length && band[i] <= 0) i++;
                const start = i;
                if (start === band.length) break;
                cr.moveTo(x + start, baseline - pass * Math.min(0.85, band[i] * 0.24));
                while (i < band.length && band[i] > 0) {
                    cr.lineTo(x + i + 0.5, baseline - band[i]);
                    i++;
                }
                cr.lineTo(x + i, baseline - pass * Math.min(0.85, band[i - 1] * 0.24));
                cr.closePath();
            }
            cr.fill();
        }
    } finally {
        cr.restore();
    }
}
