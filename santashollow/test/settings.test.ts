// Saved data comes back from localStorage, where anything can have happened to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABLE_SIZE, defaultSettings, insertScore, loadSaved, rankOf, storeSaved, type ScoreRow } from '../src/game/settings.ts';
import { memoryStore } from '../src/game/types.ts';

const row = (score: number, name = 'AAA'): ScoreRow => ({ name, score, era: 'classic', clime: 'snow', stage: 1, loop: 0 });

test('a fresh install gets defaults and a full house table', () => {
  const s = loadSaved(memoryStore(), false);
  assert.deepEqual(s.settings, defaultSettings(false));
  assert.equal(s.scores.length, TABLE_SIZE);
  for (let i = 1; i < s.scores.length; i++) assert.ok(s.scores[i - 1]!.score >= s.scores[i]!.score, 'sorted high to low');
  assert.equal(defaultSettings(true).autofire, true, 'touch players get autofire');
});

test('settings and scores survive a round trip', () => {
  const store = memoryStore(), s = loadSaved(store, false);
  s.settings.era = 'ancient'; s.settings.clime = 'beach'; s.settings.music = 0; s.settings.diff = 2;
  const at = insertScore(s.scores, row(9_999_999, 'ZED'));
  assert.equal(at, 0);
  storeSaved(store, s);
  const back = loadSaved(store, false);
  assert.equal(back.settings.era, 'ancient');
  assert.equal(back.settings.clime, 'beach');
  assert.equal(back.settings.music, 0);
  assert.equal(back.settings.diff, 2);
  assert.equal(back.scores[0]!.name, 'ZED');
  assert.equal(back.scores.length, TABLE_SIZE);
});

test('garbage in storage falls back to defaults instead of crashing', () => {
  for (const junk of ['', 'not json', '[]', '{"settings":7}', '{"settings":{"era":"disco","diff":99,"sfx":-4,"music":"loud"},"scores":[{"name":5},null,{"score":"x"}]}', '{"scores":"all of them"}']) {
    const store = memoryStore();
    for (const key of ['santashollow.v1']) store.set(key, junk);
    const s = loadSaved(store, true);
    const d = defaultSettings(true);
    assert.ok(['classic', 'victorian', 'modern', 'ancient'].includes(s.settings.era), `era is valid after ${JSON.stringify(junk)}`);
    assert.ok(s.settings.diff >= 0 && s.settings.diff <= 2 && Number.isInteger(s.settings.diff));
    assert.ok(s.settings.sfx >= 0 && s.settings.sfx <= 3 && s.settings.music >= 0 && s.settings.music <= 3);
    assert.equal(typeof s.settings.autofire, 'boolean');
    assert.equal(s.scores.length, TABLE_SIZE);
    for (const r of s.scores) assert.ok(typeof r.name === 'string' && Number.isFinite(r.score));
    assert.equal(Object.keys(s.settings).length, Object.keys(d).length);
  }
});

test('the table keeps its size and its order', () => {
  const scores = loadSaved(memoryStore(), false).scores;
  const low = scores[scores.length - 1]!.score;
  assert.equal(rankOf(scores, low - 1), -1, 'below the table does not rank');
  assert.equal(insertScore(scores, row(low - 1)), -1);
  const mid = scores[3]!.score + 1;
  assert.equal(rankOf(scores, mid), 3);
  assert.equal(insertScore(scores, row(mid, 'MID')), 3);
  assert.equal(scores.length, TABLE_SIZE);
  assert.equal(scores[3]!.name, 'MID');
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i - 1]!.score >= scores[i]!.score);
});

test('the steering choice is kept, and nonsense falls back to AUTO', () => {
  const store = memoryStore(), s = loadSaved(store, true);
  assert.equal(s.settings.steer, 'auto');
  s.settings.steer = 'stick';
  storeSaved(store, s);
  assert.equal(loadSaved(store, true).settings.steer, 'stick');
  const bad = memoryStore();
  bad.set('santashollow.v1', JSON.stringify({ settings: { steer: 'telepathy' } }));
  assert.equal(loadSaved(bad, true).settings.steer, 'auto');
});
