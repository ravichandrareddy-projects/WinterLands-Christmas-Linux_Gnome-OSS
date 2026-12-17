// Pure ES module. Supply the visible icon artwork rectangle in monitor-local
// logical coordinates. Reuse one output record per target, not one per frame.
// pixelRatio is the actual drawing surface's pixels per logical unit.
export function fitHat(out, x, y, width, height, pixelRatio = 1, cuffRatio = 0.80, overlap = 0.09) {
    const size = Math.min(width, height);
    if (!(size > 0 && pixelRatio > 0 && cuffRatio > 0))
        return false;
    const sidePx = Math.max(1, Math.round(size * cuffRatio * (256 / 200) * pixelRatio));
    const scale = sidePx / 256;
    out.sidePx = sidePx;
    out.side = sidePx / pixelRatio;
    out.x = Math.round((x + width * 0.5) * pixelRatio - 117 * scale) / pixelRatio;
    out.y = Math.round((y + size * overlap) * pixelRatio - 178 * scale) / pixelRatio;
    return true;
}
