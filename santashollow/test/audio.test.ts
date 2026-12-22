// The songbook must compile and every sound the game asks for must exist: a typo here is otherwise silent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SONGS, compile, midi, mirrorMinor } from '../src/audio/songs.ts';
import { SFX } from '../src/audio/synth.ts';
import { BOSS, CHAPTER } from '../src/game/config.ts';

const SRC = path.resolve(import.meta.dirname, '../src');
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : []));
const source = walk(SRC).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

test('every song compiles to a full grid of bars', () => {
  for (const [id, def] of Object.entries(SONGS)) {
    const seq = compile(def);
    assert.ok(seq.steps > 0 && seq.steps % (seq.beats * 4) === 0, `${id}: whole bars`);
    assert.equal(seq.lead.length, seq.steps, `${id}: one slot per step`);
    assert.equal(seq.chords.length, (seq.steps / (seq.beats * 4)) * 2, `${id}: two chords per bar`);
    const notes = seq.lead.flat();
    assert.ok(notes.length > 8, `${id}: has a tune`);
    for (const [m, d] of notes) assert.ok(m >= 36 && m <= 96 && d > 0, `${id}: note ${m} length ${d} is playable`);
  }
});

test('a lead that does not fill its bars is refused', () => {
  assert.throws(() => compile({ from: 'test', bpm: 120, beats: 4, lead: 'c4 d4 e4', chords: 'C' }));
});

test('note names', () => {
  assert.equal(midi('a4'), 69);
  assert.equal(midi('c4'), 60);
  assert.equal(midi('eb5'), 75);
  assert.equal(midi('f#3'), 54);
});

test('the mirrored song is the same rhythm upside down', () => {
  const src = 'e5 e5 e5:2 | e5 g5 c5:1.5 d5:.5';
  const out = mirrorMinor(src, 'e5');
  assert.equal(out.split(/\s+/).length, src.split(/\s+/).length);
  assert.notEqual(out, src);
  assert.deepEqual(out.split(/\s+/).map((t) => t.split(':')[1]), src.split(/\s+/).map((t) => t.split(':')[1]), 'durations are untouched');
});

test('every sound effect the game plays is defined', () => {
  const used = new Set([...source.matchAll(/sfx\('([a-z0-9]+)'/g)].map((m) => m[1]!));
  assert.ok(used.size > 20, 'found the calls');
  for (const name of used) assert.ok(SFX[name], `sfx "${name}" is played somewhere but missing from the synth table`);
  for (const [name, voices] of Object.entries(SFX)) for (const [, f0, f1, dur, vol] of voices) {
    assert.ok(f0 > 0 && f1 > 0 && dur > 0 && dur < 3 && vol > 0 && vol <= 1, `sfx "${name}" has a sane voice`);
  }
});

test('every song the game asks for is in the songbook', () => {
  const wanted = new Set<string>(['title', 'victory', 'gameover']);
  for (const c of Object.values(CHAPTER)) wanted.add(c.song);
  for (const b of Object.values(BOSS)) wanted.add(b.song);
  for (const m of source.matchAll(/music\('([a-z]+)'/g)) wanted.add(m[1]!);
  for (const id of wanted) assert.ok(SONGS[id], `song "${id}" is requested but not written`);
});
