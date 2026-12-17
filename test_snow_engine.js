import {SnowWorld, subtractRectsFromSpan} from './snowEngine.js';

function assert(cond, msg) {
    if (!cond)
        throw new Error(`Assertion failed: ${msg}`);
}

// 1. Test occlusion subtraction (including badge+hat blocker margins)
const spans = subtractRectsFromSpan(100, 500, 200, [
    {x: 200, y: 150, width: 100, height: 150},
]);
assert(spans.length === 2, 'Expected 2 visible spans around middle blocker');
assert(spans[0][0] === 100 && spans[0][1] === 200, 'Left span matches');
assert(spans[1][0] === 300 && spans[1][1] === 500, 'Right span matches');

// 2. Test initial surface snow via powder.js shapeBand & shake-to-fall physics
const world = new SnowWorld(1920, 1080, 'low');
world.syncSurfaces([
    {id: 'win:1', x: 200, y: 200, width: 320, maxHeight: 6, kind: 'window', initialSnow: 4.5},
]);

const surf = world.surfaces.get('win:1');
assert(surf !== undefined, 'Surface registered');
assert(surf.bins.length === 320, '1px resolution bins expected');
const beforeSum = surf.bins.reduce((a, b) => a + b, 0);
assert(beforeSum > 200, `Expected seeded powder > 200, got ${beforeSum}`);

// Move window fast horizontally & vertically -> should shed snow and spawn clumps
world.syncSurfaces([
    {id: 'win:1', x: 245, y: 220, width: 320, maxHeight: 6, kind: 'window'},
]);
const afterShakeSum = surf.bins.reduce((a, b) => a + b, 0);
assert(afterShakeSum < beforeSum, 'Shake should reduce snow on surface');
const activeClumpsAfterShake = world._clumpPool.filter(c => c.active).length;
assert(activeClumpsAfterShake > 0, 'Shake should spawn falling snow clumps');

// 3. Test shovel hidden when idle, visible on swipe, clears snow without refilling gaps
world.syncSurfaces([
    {id: 'card:1', x: 500, y: 400, width: 300, maxHeight: 6, kind: 'card', initialSnow: 5.0},
]);
const cardSurf = world.surfaces.get('card:1');
const cardBefore = cardSurf.bins.reduce((a, b) => a + b, 0);

assert(world.shovelVisibleTimer === 0, 'Shovel should be hidden when idle');
world.updatePointer(480, 398, true, true, 0.033);
world.updatePointer(660, 398, true, true, 0.033);
assert(world.shovelVisibleTimer > 0, 'Shovel should become visible during active swipe');

const cardAfterShovel = cardSurf.bins.reduce((a, b) => a + b, 0);
assert(cardAfterShovel < cardBefore * 0.5, `Shovel should clear snow in path (${cardAfterShovel} vs ${cardBefore})`);

// Re-syncing existing surface must NOT refill shoveled gap
world.syncSurfaces([
    {id: 'card:1', x: 500, y: 400, width: 300, maxHeight: 6, kind: 'card', initialSnow: 5.0},
]);
const cardAfterResync = cardSurf.bins.reduce((a, b) => a + b, 0);
assert(Math.abs(cardAfterResync - cardAfterShovel) < 0.001, 'Shoveled gap must not refill on frame sync');

// 4. Verify crystal snowflake symbol settings: default OFF = dots only, ON = crystals appear
for (let i = 0; i < world._activeFlakeTarget; i++) {
    const f = world._flakePool[i];
    assert(f.kind === 0 && f.r <= 2.8, 'Normal desktop with desktopCrystals=false must only spawn small snow dots');
}

world.setOverviewOpen(true);
for (let i = 0; i < world._activeFlakeTarget; i++) {
    assert(world._flakePool[i].kind === 0, 'Overview with overviewCrystals=false must only spawn snow dots');
}

world.setFlakeStyles(false, true);
let hasBigFlake = false;
for (let i = 0; i < world._activeFlakeTarget; i++) {
    if (world._flakePool[i].kind === 2)
        hasBigFlake = true;
}
assert(hasBigFlake, 'Enabling overviewCrystals should spawn crystal snowflake symbols in Overview');

for (let i = 0; i < 30; i++)
    world.step(0.033);

for (const f of world._flakePool)
    assert(Number.isFinite(f.x) && Number.isFinite(f.y), 'Flake coordinates finite');
for (const c of world._clumpPool)
    assert(Number.isFinite(c.x) && Number.isFinite(c.y), 'Clump coordinates finite');

log('All SnowEngine tests passed.');
