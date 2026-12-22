import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTENT } from '../src/content/index.ts';
import type { View } from '../src/core/types.ts';
import { createEngine } from '../src/sim/engine.ts';
import type { SimEngine } from '../src/sim/engine.ts';
import { SAVE_KEY } from '../src/sim/state.ts';
import type { Phase, Save } from '../src/sim/state.ts';
import { memoryStore } from '../tools/autoplay.ts';

const choose = (e: SimEngine, ...ids: string[]): View => ids.reduce((_, id) => e.act({ t: 'choose', id }), e.view());

/** A run on the beach road, edited as a save and picked up again. */
function resume(edit: (save: Save) => void): SimEngine {
  const store = memoryStore();
  const first = createEngine(CONTENT, store, 5);
  choose(first, 'new', 'era.classic', 'route.beach', 'order.enterprise');
  first.act({ t: 'input', value: 'Ada' });
  choose(first, 'continue', 'continue');
  const save = JSON.parse(store.get(SAVE_KEY)!) as Save;
  edit(save);
  store.set(SAVE_KEY, JSON.stringify(save));
  const e = createEngine(CONTENT, store, 5);
  choose(e, 'continue');
  return e;
}

const fight = (over: Partial<Extract<Phase, { p: 'boss' }>>): Phase => ({
  p: 'boss', id: 'frontdesk', resolve: 10, hits: 0, round: 1, move: 0, subject: 2, other: 3, stage: 'pick', last: [],
  after: 'waypoint', ...over,
});

test('a booking the dispute left the party unable to pay for lapses, unpaid and unslept', () => {
  const e = resume((s) => {
    s.state.at = 1; s.state.next = 1; s.state.mile = 45;
    s.state.town.offers = [{ hotel: CONTENT.hotels[0]!.id, rate: 100, soldOut: false, reason: '', last: false, fails: 0 }];
    s.state.res.budget = 40; s.state.res.points = 0;
    s.phase = fight({ stage: 'end', outcome: 'won', after: 'hotel', booking: { offer: 0, nights: 1, pay: 'budget' } });
  });
  const day = e.state().day;
  assert.equal(choose(e, 'continue').screen, 'lodging.offers');
  assert.deepEqual([e.state().day, e.state().res.budget, e.state().res.points], [day, 40, 0]);
});

test('a pilgrim who dies mid-argument is not named in the next round', () => {
  const boss = CONTENT.bosses.find((b) => b.moves.some((m) => m.effects.some((f) => f.k === 'health' && ['subject', 'all', 'weakest'].includes(f.who))))!;
  const move = boss.moves.findIndex((m) => m.effects.some((f) => f.k === 'health' && ['subject', 'all', 'weakest'].includes(f.who)));
  const counter = boss.moves[move]!.counter;
  const wrong = (['logic', 'charm', 'bluff', 'policy'] as const).find((m) => m !== counter)!;
  const e = resume((s) => {
    s.state.party[1]!.coherence = 1;
    s.phase = fight({ id: boss.id, resolve: boss.resolve, move });
  });
  choose(e, `move.${wrong}`);
  assert.equal(e.state().party[1]!.alive, false);
  for (let i = 0; i < 6 && e.phase().p !== 'boss'; i++) {
    if (e.view().input) e.act({ t: 'input', value: 'Noted.' });
    else choose(e, e.view().choices[0]!.id);
  }
  const ph = e.phase();
  assert.ok(ph.p === 'boss' && ph.subject !== 2 && ph.other !== 2);
});

test('nobody can be taken along from the Isle while the party is full', () => {
  const isle: Phase = { p: 'event', id: 'beach-misfit-isle', subject: 1, other: 2, waypoint: true };
  const full = resume((s) => { s.phase = isle; });
  const before = full.view();
  assert.equal(before.choices.find((c) => c.id === 'take')?.disabled, true);
  assert.equal(full.act({ t: 'choose', id: 'take' }), before);
  const short = resume((s) => { s.phase = isle; s.state.party[4]!.alive = false; });
  choose(short, 'take');
  assert.ok(short.state().party.some((p) => p.misfit && p.alive));
});

test('a save missing part of its state is discarded', () => {
  for (const key of ['town', 'stats', 'flags', 'recent', 'graves', 'log'] as const) {
    const store = memoryStore();
    const first = createEngine(CONTENT, store, 5);
    choose(first, 'new', 'era.classic', 'route.beach', 'order.enterprise');
    first.act({ t: 'input', value: 'Ada' });
    choose(first, 'continue');
    const save = JSON.parse(store.get(SAVE_KEY)!) as Save;
    delete (save.state as unknown as Record<string, unknown>)[key];
    store.set(SAVE_KEY, JSON.stringify(save));
    const e = createEngine(CONTENT, store, 5);
    assert.ok(!e.view().choices.some((c) => c.id === 'continue'), key);
  }
});

test('what was signed and read on the South road comes back at the end of it', () => {
  const ending = (flags: Record<string, number>): number => resume((s) => {
    s.state.route = 'south';
    s.state.flags = flags;
    s.phase = { p: 'ending', kind: 'twist', stage: 'story', score: 1, breakdown: [] };
  }).view().lines.length;
  assert.equal(ending({ 'rt.south-signed': 1, 'ev.saw-agenda': 1 }), ending({}) + 2);
});
