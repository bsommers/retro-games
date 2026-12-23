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

// Logical screen sizes and fingertip sizes (in game pixels) that real devices produce: see measure() in src/main.ts.
const DEVICES = [
  ['phone upright', 271, 601, 29], ['phone sideways', 601, 271, 29], ['small phone upright', 270, 480, 33], ['small phone sideways', 480, 270, 33],
  ['tall phone upright', 236, 512, 27], ['tablet upright', 256, 342, 15], ['tablet sideways', 342, 256, 15], ['large tablet sideways', 304, 228, 10],
] as const;
const targets = (g: Game): Array<[number, number, number, number]> => g.snapshot().targets as Array<[number, number, number, number]>;

test('everything you tap is big enough for a thumb, on phones and tablets', () => {
  for (const [name, sw, sh, finger] of DEVICES) {
    const mk = (): Game => new Game({ layout: fitLayout(sw, sh, true, undefined, finger), store: memoryStore(), seed: 5 });
    const L = fitLayout(sw, sh, true, undefined, finger);
    const check = (g: Game, scene: string, least: number): void => {
      g.draw();
      assert.equal(g.scene, scene, name);
      const t = targets(g);
      assert.ok(t.length > 0, `${name}: ${scene} has something to tap`);
      for (const [x, y, w, h] of t) {
        assert.ok(h >= least && w >= least, `${name}: a ${w}x${h} target on ${scene} is smaller than ${least}`);
        assert.ok(y >= L.py - 1 && y + h <= L.sh + 1 && x >= -1 && x + w <= L.sw + 1, `${name}: a target on ${scene} is off the screen (${x},${y} ${w}x${h})`);
      }
    };
    // menus give a row a whole fingertip when the screen is tall enough, and never less than three quarters of one
    const menu = sh > sw ? finger : Math.floor(finger * 0.75);
    let g = mk(); idle(g, 1); check(g, 'title', menu);
    for (let i = 0; i < 4; i++) press(g, 'down');
    press(g, 'ok'); check(g, 'options', menu);
    g = mk(); g.start({ seed: 5 }); idle(g, 8); check(g, 'play', finger);
    g.suspend(); idle(g, 0.3); check(g, 'pause', finger);
  }
});

test('on a tablet with no control deck the pause button is out of the way of the hands holding it', () => {
  for (const [sw, sh] of [[342, 256], [256, 342]] as const) {
    const g = new Game({ layout: fitLayout(sw, sh, true, undefined, 15), store: memoryStore(), seed: 5 });
    assert.equal(g.layout.deck, 'none');
    g.start({ seed: 5 }); idle(g, 8); g.draw();
    // tap the middle of each target and see which one it was
    const seen: Record<string, [number, number]> = {};
    for (const [x, y, w, h] of targets(g)) {
      const t = new Game({ layout: fitLayout(sw, sh, true, undefined, 15), store: memoryStore(), seed: 5 });
      t.start({ seed: 5 }); idle(t, 8); t.draw();
      const before = t.run.jingles, inp = noInput();
      inp.tap = true; inp.tapX = x + w / 2; inp.tapY = y + h / 2;
      t.update(inp); idle(t, 0.1);
      if (t.scene === 'pause') seen.pause = [x + w / 2, y + h / 2]; else if (t.run.jingles === before - 1) seen.bell = [x + w / 2, y + h / 2];
    }
    assert.ok(seen.pause && seen.bell, `${sw}x${sh}: both buttons are there`);
    assert.ok(seen.pause[1] < sh * 0.4, `${sw}x${sh}: pause is in the top part of the screen, away from resting thumbs`);
    assert.ok(seen.bell[1] > sh * 0.6 && seen.bell[0] > sw * 0.7, `${sw}x${sh}: the bell is under the right thumb`);
  }
});

test('STEER is a touch option: AUTO drags upright and uses a thumb stick sideways, and the choice is kept', () => {
  const store = memoryStore();
  const g = new Game({ layout: fitLayout(271, 601, true), store, seed: 5 });
  assert.equal(g.steer, 'drag', 'upright: drag');
  g.resize(fitLayout(601, 271, true));
  assert.equal(g.steer, 'stick', 'sideways: thumb stick');
  // title -> OPTIONS -> STEER, then one step right: DRAG everywhere
  idle(g, 1);
  for (let i = 0; i < 4; i++) press(g, 'down');
  press(g, 'ok');
  assert.equal(g.scene, 'options');
  for (let i = 0; i < 3; i++) press(g, 'down');
  press(g, 'right');
  assert.equal(g.steer, 'drag', 'the player chose DRAG, sideways too');
  const again = new Game({ layout: fitLayout(601, 271, true), store, seed: 5 });
  assert.equal(again.steer, 'drag', 'and it is remembered');
  // with a keyboard there is no such row: one row fewer to tap
  const count = (touch: boolean): number => {
    const k = new Game({ layout: fitLayout(601, 271, touch), store: memoryStore(), seed: 5 });
    idle(k, 1);
    for (let i = 0; i < 4; i++) press(k, 'down');
    press(k, 'ok'); k.draw();
    return targets(k).length;
  };
  assert.equal(count(true) - count(false), 2, 'the STEER row (two halves) is only on touch screens');
});

test('the floating thumb stick is drawing only: it never changes the game', () => {
  const run = (thumb: boolean): string => {
    const g = new Game({ layout: fitLayout(342, 256, true, undefined, 15), store: memoryStore(), seed: 5 });
    g.start({ seed: 5 });
    const inp = noInput();
    for (let i = 0; i < 600; i++) { inp.x = i > 300 ? 0.8 : 0; g.thumb = thumb && i > 300 ? { x: 100, y: 180 } : null; g.update(inp); if (i % 7 === 0) g.draw(); }
    const s = g.snapshot();
    return JSON.stringify([s.worldT, s.score, s.player, s.kills]);
  };
  assert.equal(run(true), run(false));
});

test('someone new to the game usually gets through the first stage on the default setting', () => {
  // the first-timer model: late reactions, lapses, a clumsy thumb (src/game/bot.ts, skill below 0.3).
  // Before the opening stage was eased it got through 1 run in 12 upright and none sideways.
  for (const [sw, sh, need] of [[240, 426, 9], [426, 240, 7]] as const) {
    let through = 0;
    for (let i = 0; i < 12; i++) {
      const seed = 1 + i * 7919, game = new Game({ layout: fitLayout(sw, sh, false), seed });
      game.start({ era: 'classic', clime: 'snow', diff: 1, seed, bot: 0.15 });
      const inp = noInput();
      while (game.t < 400 && game.outcome === 'playing' && game.stageIndex === 0) game.update(inp);
      if (game.stageIndex > 0) through++;
    }
    assert.ok(through >= need, `${sw}x${sh}: ${through} of 12 first-timers got through stage one, need ${need}`);
  }
});
