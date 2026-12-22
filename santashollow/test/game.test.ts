// The whole game through its public face: menus, a bot playing stages, continues, resizing and drawing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.ts';
import { CLIMES, ERAS } from '../src/game/config.ts';
import { fitLayout, memoryStore, noInput, type Input } from '../src/game/types.ts';

const press = (g: Game, key: keyof Input, frames = 20): void => {
  const inp = noInput();
  (inp[key] as boolean) = true;
  g.update(inp);
  const idle = noInput();
  for (let i = 0; i < frames; i++) g.update(idle);
};
const idle = (g: Game, seconds: number): void => { const inp = noInput(); for (let i = 0; i < seconds * 60; i++) g.update(inp); };

test('boots to the title and draws at every screen shape without throwing', () => {
  for (const [sw, sh, touch] of [[240, 426, false], [234, 506, true], [610, 274, true], [480, 270, false], [341, 256, true], [128, 128, false]] as const) {
    const g = new Game({ layout: fitLayout(sw, sh, touch), store: memoryStore(), seed: 3 });
    assert.equal(g.scene, 'title');
    assert.equal(g.outcome, 'menu');
    idle(g, 2);
    const s = g.draw();
    assert.deepEqual([s.w, s.h], [sw, sh]);
    let lit = 0;
    for (let i = 0; i < s.px.length; i += 7) if ((s.px[i]! & 0xffffff) !== 0) lit++;
    assert.ok(lit > s.px.length / 7 / 4, `${sw}x${sh}: the title is not a black screen`);
  }
});

test('the title menu starts a game with the OK button', () => {
  const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 3 });
  idle(g, 1);
  press(g, 'ok', 5);
  assert.notEqual(g.scene, 'title', 'left the title');
  idle(g, 8);
  assert.equal(g.scene, 'play');
  assert.equal(g.outcome, 'playing');
  assert.ok(g.world && g.world.t > 1, 'the world is running');
});

test('every era and clime plays and draws for 20 s with the bot', () => {
  for (const era of ERAS) for (const clime of CLIMES) {
    const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 11 });
    g.start({ era, clime, bot: 0.9, seed: 11 });
    const inp = noInput();
    for (let i = 0; i < 60 * 20; i++) { g.update(inp); if (i % 120 === 0) g.draw(); }
    const s = g.snapshot();
    assert.equal(s.era, era); assert.equal(s.clime, clime);
    assert.ok((s.worldT as number) > 10, `${era}/${clime}: the world clock ran (${String(s.worldT)})`);
    assert.ok(g.run.kills > 0, `${era}/${clime}: the bot shot something`);
    assert.ok(Number.isFinite(g.run.score));
  }
});

test('same seed, same run', () => {
  const play = (): string => {
    const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 42 });
    g.start({ era: 'modern', clime: 'mountain', bot: 0.8, seed: 42 });
    idle(g, 60);
    return JSON.stringify(g.snapshot());
  };
  assert.equal(play(), play());
});

test('drawing does not disturb the simulation', () => {
  const play = (draw: boolean): string => {
    const g = new Game({ layout: fitLayout(426, 240, false), store: memoryStore(), seed: 8 });
    g.start({ era: 'victorian', clime: 'beach', bot: 0.8, seed: 8 });
    const inp = noInput();
    for (let i = 0; i < 60 * 40; i++) { g.update(inp); if (draw) g.draw(); }
    return JSON.stringify(g.snapshot());
  };
  assert.equal(play(true), play(false));
});

test('rotating the device mid-game keeps the game alive', () => {
  const g = new Game({ layout: fitLayout(234, 506, true), store: memoryStore(), seed: 5 });
  g.start({ bot: 0.9, seed: 5 });
  idle(g, 10);
  g.resize(fitLayout(506, 234, true));
  idle(g, 10); g.draw();
  g.resize(fitLayout(234, 506, true, { t: 20, r: 0, b: 12, l: 0 }));
  idle(g, 10);
  const s = g.draw();
  assert.deepEqual([s.w, s.h], [234, 506]);
  assert.equal(g.scene, 'play');
  const w = g.world!;
  assert.ok(w.player.x > 0 && w.player.x < w.W && Number.isFinite(w.player.y));
  for (const e of w.enemies) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y));
});

test('pause stops the world and resumes it', () => {
  const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 5 });
  g.start({ seed: 5 });
  idle(g, 8); // the stage card shows first
  assert.equal(g.scene, 'play');
  g.suspend();
  assert.equal(g.scene, 'pause');
  const t = g.world!.t;
  idle(g, 2);
  assert.equal(g.world!.t, t, 'the world clock is frozen');
  press(g, 'ok', 5);
  assert.equal(g.scene, 'play');
  idle(g, 1);
  assert.ok(g.world!.t > t);
});

test('an idle player loses, is offered a continue, and reaches game over', () => {
  const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 9 });
  g.start({ stage: 5, seed: 9 }); // the last stage kills an idle sleigh quickly
  const inp = noInput();
  let sawOver = false;
  for (let i = 0; i < 60 * 240 && g.outcome !== 'gameover'; i++) { g.update(inp); if (g.scene === 'over') sawOver = true; }
  assert.ok(sawOver, 'the continue screen was shown');
  assert.equal(g.outcome, 'gameover');
});

test('a continue refills the sleighs and carries on from the same stage', () => {
  const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed: 9 });
  g.start({ stage: 5, seed: 9 });
  const inp = noInput();
  for (let i = 0; i < 60 * 240 && g.scene !== 'over'; i++) g.update(inp);
  assert.equal(g.scene, 'over');
  idle(g, 1);
  press(g, 'ok', 5);
  assert.equal(g.scene, 'play');
  assert.equal(g.stageIndex, 5);
  assert.ok(g.run.lives > 0);
  assert.equal(g.run.score, 0, 'the price of a continue is the score');
});

test('the bot can beat the whole game on the easy setting, and the game says so', () => {
  let won = 0;
  for (const seed of [1, 2, 3]) {
    const g = new Game({ layout: fitLayout(240, 426, false), store: memoryStore(), seed });
    g.start({ era: 'classic', clime: 'mountain', diff: 0, bot: 0.9, seed });
    const inp = noInput();
    let sawEnding = false;
    for (let i = 0; i < 60 * 1500 && g.outcome !== 'gameover' && g.loopsCleared < 1; i++) { g.update(inp); if (g.scene === 'ending') sawEnding = true; }
    if (g.loopsCleared >= 1) { won++; assert.ok(sawEnding || g.scene === 'ending', 'the ending was shown'); }
  }
  assert.ok(won >= 2, `the easy setting is beatable by a good player (bot won ${won} of 3)`);
});

test('the touch buttons work: one rings the bell and one pauses, on every touch layout', () => {
  for (const [sw, sh] of [[234, 506], [610, 274], [341, 256]] as const) {
    const fresh = (): Game => {
      const g = new Game({ layout: fitLayout(sw, sh, true), store: memoryStore(), seed: 5 });
      g.start({ seed: 5 });
      idle(g, 8);
      g.draw(); // buttons are laid out when they are drawn
      return g;
    };
    // find the buttons the way a finger would: by where the game says a button is
    const probe = fresh(), pts: Array<[number, number]> = [];
    assert.equal(probe.scene, 'play');
    for (let y = 2; y < sh; y += 4) for (let x = 2; x < sw; x += 4) if (probe.hit(x, y)) pts.push([x, y]);
    assert.ok(pts.length > 8, `${sw}x${sh}: there are buttons to press`);
    const by = (f: (p: [number, number]) => number): [number, number] => pts.reduce((a, b) => (f(b) > f(a) ? b : a));
    const effects = new Set<string>();
    for (const [x, y] of [by((p) => p[0]), by((p) => -p[0]), by((p) => p[1]), by((p) => -p[1])]) {
      const g = fresh(), before = g.run.jingles, x0 = g.world!.player.x, inp = noInput();
      inp.tap = true; inp.tapX = x; inp.tapY = y;
      g.update(inp);
      idle(g, 0.1);
      if (g.scene === 'pause') effects.add('pause');
      else if (g.run.jingles === before - 1) effects.add('bell');
      assert.ok(Math.abs(g.world!.player.x - x0) < 1, `${sw}x${sh}: pressing a button does not steer`);
    }
    assert.ok(effects.has('bell'), `${sw}x${sh}: a button rings the bell`);
    assert.ok(effects.has('pause'), `${sw}x${sh}: a button pauses`);
  }
});

test('a dragging finger carries the sleigh one for one, in every clime', () => {
  for (const clime of CLIMES) {
    const g = new Game({ layout: fitLayout(234, 506, true), store: memoryStore(), seed: 5 });
    g.start({ clime, seed: 5 });
    idle(g, 6);
    const w = g.world!, x0 = w.player.x, inp = noInput();
    for (let i = 0; i < 20; i++) { inp.dx = i % 2 ? 0 : 6; g.update(inp); } // 60 px of finger, events on alternate frames
    const during = w.player.x - x0;
    idle(g, 1);
    const after = w.player.x - x0;
    assert.ok(during >= 59 && during <= 75, `${clime}: moved ${during.toFixed(1)} px for 60 px of finger`);
    assert.ok(after - during < 6, `${clime}: slid only ${(after - during).toFixed(1)} px after the finger stopped`);
  }
});
