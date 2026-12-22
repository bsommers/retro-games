// Headless smoke of the simulation: it must run, stay finite and be deterministic for a seed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, newRun } from '../src/game/world.ts';
import { DIFFICULTY, ERAS, CLIMES, stagesFor } from '../src/game/config.ts';
import { makePalette } from '../src/game/palette.ts';
import { bakeSprites } from '../src/game/sprites.ts';
import { NULL_AUDIO, noInput } from '../src/game/types.ts';

function make(era = ERAS[0]!, clime = CLIMES[0]!, stageIndex = 0, W = 240, H = 426, seed = 7): World {
  const pal = makePalette(era);
  return new World({ W, H, era, clime, stage: stagesFor(era, clime)[stageIndex]!, stageIndex, loop: 0, diff: DIFFICULTY[1]!,
    run: newRun(DIFFICULTY[1]!), seed, audio: NULL_AUDIO, bank: bakeSprites(pal), pal });
}

/** A crude player: sweep side to side holding fire. */
function drive(w: World, steps: number): void {
  const inp = noInput();
  for (let i = 0; i < steps; i++) {
    inp.x = Math.sin(i / 50) > 0 ? 1 : -1;
    inp.fire = true;
    w.update(inp);
  }
}

test('every era and clime runs 30 s of stage one without blowing up', () => {
  for (const era of ERAS) for (const clime of CLIMES) {
    const w = make(era, clime);
    drive(w, 1800);
    assert.ok(Number.isFinite(w.player.x) && Number.isFinite(w.player.y), `${era}/${clime} player position`);
    assert.ok(w.t > 29, `${era}/${clime} clock advanced`);
    assert.ok(w.run.fired > 0, `${era}/${clime} fired`);
    for (const e of w.enemies) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${era}/${clime} ${e.kind} position`);
  }
});

test('same seed, same inputs, same outcome', () => {
  const a = make('classic', 'snow', 0, 240, 426, 99), b = make('classic', 'snow', 0, 240, 426, 99);
  drive(a, 1500); drive(b, 1500);
  assert.equal(a.run.score, b.run.score);
  assert.equal(a.enemies.length, b.enemies.length);
  assert.equal(a.player.x, b.player.x);
});

test('all six stages start in portrait and landscape, and a resize keeps things on screen', () => {
  for (let i = 0; i < 6; i++) for (const [W, H] of [[240, 426], [426, 240]] as const) {
    const w = make('modern', 'mountain', i, W, H);
    drive(w, 600);
    w.resize(H, W);
    drive(w, 120);
    assert.ok(w.player.x >= 10 && w.player.x <= w.W - 10, `stage ${i} player inside after resize`);
  }
});
