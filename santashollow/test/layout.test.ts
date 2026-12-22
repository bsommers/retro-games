// The layout has to give a sane playfield on anything from a watch-shaped phone to an ultrawide monitor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitLayout } from '../src/game/types.ts';

const SIZES: Array<[number, number]> = [[240, 426], [234, 506], [224, 224], [320, 240], [426, 240], [480, 270], [610, 274], [341, 256], [274, 610], [270, 480], [800, 224], [224, 800], [96, 96]];

test('the playfield always fits on the screen, inside the safe area', () => {
  for (const [sw, sh] of SIZES) for (const touch of [false, true]) {
    const safe = { t: 6, r: 4, b: 8, l: 4 };
    const L = fitLayout(sw, sh, touch, safe);
    const tag = `${sw}x${sh}${touch ? ' touch' : ''}`;
    assert.ok(L.pw > 0 && L.ph > 0, `${tag}: playfield has area`);
    assert.ok(L.px >= safe.l && L.py >= safe.t, `${tag}: playfield starts inside the safe area`);
    assert.ok(L.px + L.pw <= sw - safe.r && L.py + L.ph <= sh - safe.b, `${tag}: playfield ends inside the safe area (${JSON.stringify(L)})`);
    for (const v of [L.px, L.py, L.pw, L.ph]) assert.ok(Number.isInteger(v), `${tag}: whole pixels`);
    assert.deepEqual([L.sw, L.sh, L.touch], [sw, sh, touch]);
  }
});

test('the playfield is never squeezed into a ribbon or a pillar', () => {
  for (const [sw, sh] of SIZES) for (const touch of [false, true]) {
    const L = fitLayout(sw, sh, touch), ar = L.pw / L.ph;
    assert.ok(ar > 0.5 && ar < 1.9, `${sw}x${sh}: aspect ${ar.toFixed(2)}`);
  }
});

test('touch layouts put the controls where the screen has room for them', () => {
  assert.equal(fitLayout(234, 506, true).deck, 'bottom', 'a tall phone gets a deck under the playfield');
  assert.equal(fitLayout(610, 274, true).deck, 'sides', 'a phone on its side gets gutters');
  assert.equal(fitLayout(480, 270, false).deck, 'none', 'a desktop gets no deck');
  assert.equal(fitLayout(234, 506, false).deck, 'bottom', 'a tall window keeps the cabinet marquee under the playfield');
});

test('a touch layout says how big a fingertip is, and a keyboard layout says none is needed', () => {
  assert.equal(fitLayout(274, 610, true).finger, 28, 'a phone-sized default for the tools');
  assert.equal(fitLayout(256, 342, true, undefined, 14.6).finger, 15, 'a tablet has more pixels per finger, so fewer game pixels');
  assert.equal(fitLayout(480, 270, false, undefined, 30).finger, 0, 'no touch, no finger');
});
