// Headless smoke of the simulation: it must run, stay finite and be deterministic for a seed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, newRun } from '../src/game/world.ts';
import { CALM, CLIME, DIFFICULTY, ERAS, CLIMES, stagesFor } from '../src/game/config.ts';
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

test('the opening stage holds back, the hold fades, and a second loop gets none', () => {
  const pal = makePalette('classic'), bank = bakeSprites(pal);
  const at = (stageIndex: number, loop: number, d: number): World => new World({ W: 240, H: 426, era: 'classic', clime: 'snow',
    stage: stagesFor('classic', 'snow')[stageIndex]!, stageIndex, loop, diff: DIFFICULTY[d]!, run: newRun(DIFFICULTY[d]!), seed: 7, audio: NULL_AUDIO, bank, pal });
  const first = at(0, 0, 1), last = at(5, 0, 1), again = at(0, 1, 1), hard = at(0, 0, 2);
  assert.equal(first.calm, 1);
  assert.ok(first.diff.speed < 0.85 && first.diff.fire < 0.6, 'stage one is slower and shoots less than the setting says');
  assert.ok(first.clime.wind < CLIME.snow.wind / 2 && first.clime.accel > CLIME.snow.accel * 2, 'and its weather is milder');
  assert.ok(first.bs() < last.bs() * 0.7, 'bullets are slower at the start than at the end');
  for (let i = 1; i < CALM.length; i++) assert.ok(CALM[i]! <= CALM[i - 1]!, 'the hold only ever fades');
  assert.equal(last.calm, 0);
  assert.equal(last.diff, DIFFICULTY[1], 'the last stage plays the setting as written');
  assert.equal(again.calm, 0, 'a second loop is not held back');
  assert.ok(hard.calm > 0 && hard.calm < 0.5, 'KRAMPUS keeps only a little of it');
});

test('a run starts inside a bubble that takes the first hit, except on KRAMPUS', () => {
  assert.equal(newRun(DIFFICULTY[0]!).shield, true);
  assert.equal(newRun(DIFFICULTY[1]!).shield, true);
  assert.equal(newRun(DIFFICULTY[2]!).shield, false);
  const w = make();
  for (let i = 0; i < 200; i++) w.update(noInput());
  w.hurtPlayer();
  assert.equal(w.run.shield, false);
  assert.equal(w.run.lives, DIFFICULTY[1]!.lives, 'the bubble went, the sleigh did not');
});
