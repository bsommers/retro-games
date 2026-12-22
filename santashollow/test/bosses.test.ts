// Every boss must show up, be hittable, stay finite at any screen shape, and die when its health is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, newRun } from '../src/game/world.ts';
import { Bot } from '../src/game/bot.ts';
import { BOSS, DIFFICULTY, stagesFor, type BossId, type ClimeId, type EraId, type StageDef } from '../src/game/config.ts';
import { makePalette } from '../src/game/palette.ts';
import { bakeSprites } from '../src/game/sprites.ts';
import { Surface } from '../src/core/surface.ts';
import { NULL_AUDIO, noInput } from '../src/game/types.ts';

const IDS = Object.keys(BOSS) as BossId[];
const banks = new Map<EraId, ReturnType<typeof bakeSprites>>();

function arena(boss: BossId, W: number, H: number, era: EraId = 'classic', clime: ClimeId = 'snow', seed = 5): World {
  const pal = makePalette(era);
  if (!banks.has(era)) banks.set(era, bakeSprites(pal));
  const base = stagesFor(era, clime)[2]!;
  const stage: StageDef = { chapter: base.chapter, boss, bossOnly: true, title: BOSS[boss].name };
  const run = newRun(DIFFICULTY[0]!);
  run.lives = 99; // these tests are about the boss, not about surviving it
  return new World({ W, H, era, clime, stage, stageIndex: 2, loop: 0, diff: DIFFICULTY[0]!, run, seed, audio: NULL_AUDIO, bank: banks.get(era)!, pal });
}

function finite(w: World, tag: string): void {
  const b = w.boss!;
  assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.hp), `${tag}: boss state is finite`);
  assert.ok(Number.isFinite(w.player.x) && Number.isFinite(w.player.y), `${tag}: player is finite`);
  for (const c of b.circles()) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && c.r > 0 && Number.isFinite(c.k), `${tag}: hit circle is sane`);
  for (const k of w.bullets) assert.ok(Number.isFinite(k.x) && Number.isFinite(k.y), `${tag}: bullet is finite`);
}

test('there are eleven bosses and each has a name, a tag line and health', () => {
  assert.equal(IDS.length, 11);
  for (const id of IDS) { const m = BOSS[id]; assert.ok(m.name.length > 2 && m.tag.length > 4 && m.hp > 20 && m.score > 0, id); }
});

for (const id of IDS) {
  test(`${id}: arrives, fights and can be hurt, in portrait and landscape`, () => {
    for (const [W, H] of [[240, 426], [426, 240]] as const) {
      const w = arena(id, W, H), bot = new Bot(0.9, 3), inp = noInput(), dst = new Surface(W, H);
      let sawBoss = false, least = 1, peak = 0;
      for (let i = 0; i < 60 * 45 && w.phase !== 'clear'; i++) {
        bot.drive(w, inp);
        w.update(inp);
        if (w.boss) { sawBoss = true; least = Math.min(least, w.boss.frac); if (i % 20 === 0) finite(w, `${id} ${W}x${H} t=${w.t.toFixed(1)}`); }
        peak = Math.max(peak, w.bullets.length);
        if (i % 240 === 0) w.draw(dst);
      }
      assert.ok(sawBoss, `${id} ${W}x${H}: the boss appeared`);
      assert.ok(least < 0.9, `${id} ${W}x${H}: 45 s of shooting took at least a tenth of its health (left ${least.toFixed(2)})`);
      assert.ok(peak > 0, `${id} ${W}x${H}: it shot back`);
      assert.ok(peak <= 140, `${id} ${W}x${H}: bullet count stays readable (peak ${peak})`);
    }
  });

  test(`${id}: dies when its health runs out, and the stage clears`, () => {
    const w = arena(id, 240, 426), inp = noInput();
    for (let i = 0; i < 60 * 12 && !(w.boss && !w.boss.entering); i++) w.update(inp);
    const b = w.boss!;
    assert.ok(b && !b.entering, `${id}: finished its entrance within 12 s`);
    // grind it down through its own damage path, phase changes and all
    for (let i = 0; i < 60 * 90 && !b.dead; i++) {
      for (const c of b.circles()) if (c.k > 0) { b.damage(w, 3, c); break; }
      w.player.inv = 1;
      w.update(inp);
      if (i % 30 === 0) finite(w, `${id} dying t=${w.t.toFixed(1)}`);
    }
    assert.ok(b.dead, `${id}: died (health left ${b.hp.toFixed(1)} of ${b.maxHp})`);
    for (let i = 0; i < 60 * 15 && w.phase !== 'clear'; i++) { w.player.inv = 1; w.update(inp); }
    assert.equal(w.phase, 'clear', `${id}: the stage clears after the death scene`);
    assert.ok(w.run.score >= BOSS[id].score, `${id}: the kill paid out`);
  });
}

test('a boss survives the window changing shape mid-fight', () => {
  for (const id of IDS) {
    const w = arena(id, 240, 426), bot = new Bot(0.9, 1), inp = noInput();
    for (let i = 0; i < 60 * 10; i++) { bot.drive(w, inp); w.update(inp); }
    w.resize(426, 240);
    for (let i = 0; i < 60 * 5; i++) { bot.drive(w, inp); w.update(inp); }
    w.resize(200, 300);
    for (let i = 0; i < 60 * 5; i++) { bot.drive(w, inp); w.update(inp); }
    if (w.boss) { finite(w, `${id} after resizes`); assert.ok(w.boss.x > -40 && w.boss.x < 240, `${id}: still on the field`); }
  }
});
