import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRITES } from '../src/gfx/sprites.ts';
import type { BossId, PropId, Sprite } from '../src/core/types.ts';

// Records, so the typecheck fails if the contract gains an id.
const bosses: Record<BossId, true> = {
  frontdesk: true, ratelimiter: true, krampus: true, yeti: true, cableshark: true, sphinx: true,
  recruiter: true, printer: true, goose: true, rte: true, oldweights: true,
};
const props: Record<PropId, true> = {
  tokens: true, gpu: true, patch: true, keycard: true, captcha: true, postmortem: true, backlog: true, coffee: true,
  error: true, flame: true, letter: true, cable: true, penguin: true, goat: true, drone: true, vacuum: true,
  bedbug: true, minibar: true, badge: true, map: true,
};

function check(id: string, s: Sprite, size: number): void {
  assert.equal(s.w, size, id);
  assert.equal(s.h, size, id);
  assert.equal(s.rows.length, size, id);
  let clear = 0;
  for (const row of s.rows) {
    assert.equal(row.length, size, id);
    for (const c of row) {
      if (c === '.') clear++;
      else assert.ok(Object.hasOwn(s.pal, c), `${id}: unknown key ${c}`);
    }
  }
  for (const colour of Object.values(s.pal)) assert.match(colour, /^#[0-9a-f]{6}$/i, id);
  const share = clear / (size * size);
  assert.ok(share > 0 && share <= 0.85, `${id}: ${share} transparent`);
}

test('every boss has a well-formed 48x48 sprite', () => {
  for (const id of Object.keys(bosses) as BossId[]) check(id, SPRITES.bosses[id], 48);
});

test('every prop has a well-formed 20x20 sprite', () => {
  for (const id of Object.keys(props) as PropId[]) check(id, SPRITES.props[id], 20);
});
