import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTENT } from '../src/content/index.ts';
import type { Action, Content, EndingKind, EraId, OrderId, RouteId, View } from '../src/core/types.ts';
import { createEngine } from '../src/sim/engine.ts';
import type { SimEngine } from '../src/sim/engine.ts';
import { META_KEY, SAVE_KEY } from '../src/sim/state.ts';
import { clean, fmt } from '../src/sim/text.ts';
import { TUNE } from '../src/sim/tuning.ts';
import { Bot, memoryStore, playRun, unlockedStore } from '../tools/autoplay.ts';
import type { BotName, RunOptions } from '../tools/autoplay.ts';

const ERAS: EraId[] = ['classic', 'victorian', 'modern', 'ancient'];
const ROUTES: RouteId[] = ['beach', 'snow', 'mountain', 'south'];
const ORDERS: OrderId[] = ['unicorn', 'enterprise', 'collective'];
const opts = (seed: number, over: Partial<RunOptions> = {}): RunOptions =>
  ({ era: 'classic', route: 'beach', order: 'enterprise', bot: 'sensible', seed, ...over });

/** Every string the player could read in a View. Ids and style names are left out. */
function texts(v: View): string[] {
  const hidden = new Set(['id', 'theme', 'screen', 'scene']);
  const out: string[] = [v.scene.caption ?? '', ...(v.scene.map ?? []).map((p) => p.name)];
  const walk = (x: unknown): void => {
    if (typeof x === 'string') out.push(x);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (typeof x === 'object' && x !== null) for (const [k, y] of Object.entries(x)) if (!hidden.has(k)) walk(y);
  };
  walk(v);
  return out;
}

function checkView(v: View): void {
  for (const t of texts(v)) assert.doesNotMatch(t, /[{}[\]]|undefined|NaN|\[object/, `${v.screen}: ${t}`);
  const open = v.choices.some((c) => !c.disabled);
  assert.ok(open || v.input || v.minigame || v.travel, `${v.screen} has no way forward`);
  const ids = v.choices.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, `${v.screen} repeats a choice id`);
}

function checkState(e: SimEngine): void {
  const g = e.state();
  for (const [k, n] of Object.entries(g.res)) assert.ok(Number.isInteger(n) && n >= 0, `${k} is ${n}`);
  assert.ok(g.res.credits <= TUNE.creditCap);
  for (const n of [g.morale, g.fatigue, ...g.party.map((p) => p.coherence)]) assert.ok(n >= 0 && n <= 100 && Number.isFinite(n));
  assert.ok(g.party.filter((p) => p.alive).length <= TUNE.partySize);
  assert.ok(g.party.every((p) => !p.alive || p.coherence > 0));
  assert.ok(Number.isInteger(g.day) && g.day >= 1 && Number.isInteger(g.mile) && g.mile >= 0);
}

const choose = (e: SimEngine, ...ids: string[]): View => ids.reduce((_, id) => e.act({ t: 'choose', id }), e.view());

/** Through the opening screens to the first store. */
function start(e: SimEngine, name = 'Ada', route: RouteId = 'beach'): View {
  choose(e, 'new', 'era.classic', `route.${route}`, 'order.enterprise');
  e.act({ t: 'input', value: name });
  return choose(e, 'continue', 'continue');
}

test('the same seed and choices give identical Views', () => {
  const run = (): View[] => {
    const seen: View[] = [];
    playRun(createEngine(CONTENT, unlockedStore(), 77), opts(77, { era: 'ancient', route: 'south', onView: (v) => seen.push(v) }));
    return seen;
  };
  const a = run();
  assert.ok(a.length > 30);
  assert.deepEqual(a, run());
});

test('a save resumes at the same View and continues identically', () => {
  for (const [seed, route] of [[5, 'beach'], [6, 'mountain'], [7, 'south']] as [number, RouteId][]) {
    const store = unlockedStore();
    const engine = createEngine(CONTENT, store, seed);
    const o = opts(seed, { route });
    const bot = new Bot(o);
    const actions: Action[] = [];
    const views: View[] = [];
    const saves: { at: number; data: Record<string, string> }[] = [];
    for (let v = engine.view(); v.screen !== 'ending.score';) {
      const a = bot.act(v);
      actions.push(a);
      v = engine.act(a);
      views.push(v);
      if (store.get(SAVE_KEY) !== null) saves.push({ at: actions.length, data: Object.fromEntries(store.data) });
    }
    assert.ok(saves.length > 50);
    saves.forEach((s, i) => {
      const again = createEngine(CONTENT, memoryStore(s.data), 999);
      assert.ok(again.view().choices.some((c) => c.id === 'continue'), 'the title offers to continue');
      assert.deepEqual(choose(again, 'continue'), views[s.at - 1]);
      if (i % 25) return;
      for (let k = s.at; k < actions.length; k++) assert.deepEqual(again.act(actions[k]!), views[k]);
    });
  }
});

test('a corrupt or old save is discarded without throwing', () => {
  const good = memoryStore();
  start(createEngine(CONTENT, good, 1));
  const save = JSON.parse(good.get(SAVE_KEY)!);
  const bad = [
    '', '{', 'null', '[]', '{"v":1}', JSON.stringify({ ...save, v: 0 }), JSON.stringify({ ...save, phase: { p: 'nonsense' } }),
    JSON.stringify({ ...save, state: { ...save.state, era: 'jurassic' } }), JSON.stringify({ ...save, state: { ...save.state, res: {} } }),
    JSON.stringify({ ...save, state: { ...save.state, party: [] } }), JSON.stringify({ ...save, phase: { p: 'terms', offer: 3 } }),
    JSON.stringify({ ...save, state: { ...save.state, mile: null } }),
  ];
  for (const text of bad) {
    const store = memoryStore({ [SAVE_KEY]: text, [META_KEY]: text });
    const e = createEngine(CONTENT, store, 1);
    assert.equal(e.view().screen, 'title');
    assert.ok(!e.view().choices.some((c) => c.id === 'continue'), text.slice(0, 40));
    assert.equal(store.get(SAVE_KEY), null);
    assert.equal(start(e).screen, 'shop');
  }
});

test('bots finish 40 runs on every era and route, with sound Views and state', () => {
  const bots: BotName[] = ['sensible', 'novice', 'expert', 'careless'];
  for (const era of ERAS) {
    for (const route of ROUTES) {
      for (let i = 0; i < 40; i++) {
        const seed = 1000 + i;
        const engine = createEngine(CONTENT, unlockedStore(), seed);
        playRun(engine, opts(seed, {
          era, route, order: ORDERS[i % 3]!, bot: bots[i % 4]!, onView: (v) => { checkView(v); checkState(engine); },
        }));
      }
    }
  }
});

test('random button-mashing never breaks the engine', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const engine = createEngine(CONTENT, unlockedStore(), seed);
    const o = opts(seed);
    const bot = new Bot(o);
    let v = engine.view();
    for (let i = 0; i < 700; i++) {
      checkView(v);
      if (v.hud) checkState(engine);
      const ids = [...v.choices, ...(v.cards ?? [])].filter((c) => c.id && !c.disabled).map((c) => c.id!);
      if (v.minigame) v = engine.act({ t: 'minigame', result: { score: bot.rng.next(), success: bot.rng.chance(0.5) } });
      else if (v.input) v = engine.act({ t: 'input', value: ' <b>{name}[hotel]$5 ' });
      else if (v.travel && bot.rng.chance(0.8)) v = engine.act({ t: 'tick' });
      else v = engine.act({ t: 'choose', id: bot.rng.pick(ids) });
    }
  }
});

test('unknown, disabled and mistimed actions return the same View', () => {
  const store = memoryStore();
  const e = createEngine(CONTENT, store, 3);
  const nothing = (...actions: Action[]): void => {
    const before = e.view();
    const saved = store.get(SAVE_KEY);
    for (const a of actions) assert.equal(e.act(a), before);
    assert.equal(store.get(SAVE_KEY), saved);
  };
  const wrong: Action[] = [{ t: 'tick' }, { t: 'input', value: 'x' }, { t: 'minigame', result: { score: 1, success: true } }, { t: 'choose', id: 'nope' }];
  nothing(...wrong, { t: 'choose', id: 'continue' });
  start(e);
  nothing(...wrong, { t: 'choose', id: 'camp' });
});

test('a merciful road takes less from a party with an empty wallet, and says why', () => {
  const { mercy, ...bare } = CONTENT.routes.find((r) => r.id === 'beach')!;
  assert.ok(mercy, 'the beach road is the merciful one');
  const harsh: Content = { ...CONTENT, routes: CONTENT.routes.map((r) => (r.id === 'beach' ? bare : r)) };
  // Five days on the beach road with nothing in the wallet: the coherence lost, and whether the note was shown.
  const walk = (content: Content): { lost: number; told: boolean } => {
    let lost = 0;
    let told = false;
    for (let seed = 1; seed <= 60; seed++) {
      const e = createEngine(content, memoryStore(), seed);
      start(e);
      choose(e, 'leave');
      for (let i = 0; i < 400 && e.state().day < 6; i++) {
        e.state().res.credits = 0;
        const v = e.view();
        told ||= texts(v).includes(mercy.note);
        if (v.travel) e.act({ t: 'tick' });
        else if (v.input) e.act({ t: 'input', value: '' });
        else if (v.minigame) e.act({ t: 'minigame', result: { score: 0, success: false } });
        else choose(e, v.screen === 'town' ? 'leave' : v.choices.find((c) => !c.disabled)!.id);
      }
      lost += e.state().party.reduce((sum, p) => sum + 100 - p.coherence, 0);
    }
    return { lost, told };
  };
  const kind = walk(CONTENT);
  const cruel = walk(harsh);
  assert.ok(kind.told, 'the merciful road explains itself when the wallet empties');
  assert.ok(!cruel.told);
  assert.ok(cruel.lost > 1.3 * kind.lost, `without mercy ${cruel.lost}, with ${kind.lost}`);
});

test('a store with short shelves sells only what its waypoint allows', () => {
  // The first town on the beach road, given one bundle of credits and no points; patches keep the usual two.
  const content = {
    ...CONTENT,
    routes: CONTENT.routes.map((r) => (r.id !== 'beach' ? r : {
      ...r, waypoints: r.waypoints.map((w, i) => (i === 1 ? { ...w, shop: true, stock: { credits: 1, points: 0 } } : w)),
    })),
  };
  const e = createEngine(content, memoryStore(), 11);
  start(e);
  choose(e, 'leave');
  for (let i = 0; i < 400 && e.view().screen !== 'town'; i++) {
    const v = e.view();
    if (v.travel) e.act({ t: 'tick' });
    else if (v.input) e.act({ t: 'input', value: '' });
    else if (v.minigame) e.act({ t: 'minigame', result: { score: 0, success: false } });
    else choose(e, v.choices.find((c) => !c.disabled)!.id);
  }
  assert.equal(e.view().screen, 'town');
  e.state().res.budget = 900;
  e.state().res.credits = 100;
  const badge = (v: View, res: string): string | undefined => v.cards?.find((c) => c.id === `buy.${res}`)?.badge;
  let v = choose(e, 'store');
  assert.equal(badge(v, 'points'), 'SOLD OUT');
  assert.equal(badge(v, 'credits'), undefined);
  v = choose(e, 'buy.credits');
  assert.equal(e.state().res.credits, 150);
  assert.equal(badge(v, 'credits'), 'SOLD OUT');
  assert.equal(e.act({ t: 'choose', id: 'buy.credits' }), v);
  assert.equal(e.act({ t: 'choose', id: 'buy.points' }), v);
  assert.equal(badge(choose(e, 'buy.patches'), 'patches'), undefined);
  assert.equal(badge(choose(e, 'buy.patches'), 'patches'), 'SOLD OUT');
});

test('an empty wallet breeds digital dysentery', () => {
  const cases = (credits: number): number => {
    let ill = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const e = createEngine(CONTENT, memoryStore(), seed);
      start(e, 'Ada', 'snow');
      choose(e, 'leave');
      const caught = new Set<number>();
      for (let i = 0; i < 400 && e.state().day < 6; i++) {
        e.state().res.credits = credits;
        const v = e.view();
        const id = v.choices.find((c) => !c.disabled)?.id;
        if (v.travel) e.act({ t: 'tick' });
        else if (v.input) e.act({ t: 'input', value: '' });
        else if (v.minigame) e.act({ t: 'minigame', result: { score: 0, success: false } });
        else if (v.screen === 'town') choose(e, 'leave');
        else choose(e, id!);
        for (const p of e.state().party) if (p.ailments.some((a) => a.id === 'digital-dysentery')) caught.add(p.id);
      }
      ill += caught.size;
    }
    return ill;
  };
  const full = cases(250);
  const empty = cases(0);
  assert.ok(empty > 8 * Math.max(1, full), `empty ${empty}, full ${full}`);
});

test('the South route is sealed until a pilgrimage has been completed', () => {
  const store = memoryStore();
  let done = false;
  for (let seed = 1; seed <= 50 && !done; seed++) {
    const e = createEngine(CONTENT, store, seed);
    const v = choose(e, 'new', 'era.classic');
    assert.equal(v.cards?.find((c) => c.id === 'route.south')?.disabled, true);
    assert.equal(e.act({ t: 'choose', id: 'route.south' }), v);
    const r = playRun(createEngine(CONTENT, store, seed), opts(seed, { bot: 'expert' }));
    done = r.kind !== 'wipe' && r.kind !== 'missed';
  }
  assert.ok(done);
  const e = createEngine(CONTENT, store, 1);
  assert.equal(choose(e, 'new', 'era.classic', 'route.south').screen, 'order');
  assert.equal(e.meta().scores.length > 0, true);
});

test('every ending can be reached', () => {
  const found = new Set<EndingKind>();
  for (let seed = 1; seed <= 300 && found.size < 6; seed++) {
    for (const bot of ['sensible', 'expert', 'careless'] as BotName[]) {
      for (const route of ['beach', 'mountain', 'south'] as RouteId[]) {
        found.add(playRun(createEngine(CONTENT, unlockedStore(), seed), opts(seed, { bot, route })).kind);
      }
    }
  }
  assert.deepEqual([...found].sort(), ['arrived', 'late', 'missed', 'triumph', 'twist', 'wipe']);
});

test('the dead are remembered: epitaphs reach the wall and the trail', () => {
  const store = memoryStore();
  for (let i = 0; i < 12; i++) playRun(createEngine(CONTENT, store, i + 1), opts(i + 1, { bot: i % 2 ? 'careless' : 'expert' }));
  const e = createEngine(CONTENT, store, 40);
  assert.ok(e.meta().memorials.length > 0 && e.meta().memorials.length <= TUNE.maxMemorials);
  assert.equal(choose(e, 'wall').cards?.length, e.meta().memorials.length);
  choose(e, 'back');
  start(e);
  const names = new Set(e.meta().memorials.map((m) => m.name));
  assert.ok(e.state().graves.length > 0 && e.state().graves.every((x) => names.has(x.memorial.name)));
});

test('text: player input is cleaned, articles agree, money is local', () => {
  assert.equal(clean('  <b>Ada{name}[hotel]\n\u0000 x ', 18), 'bAdanamehotel x');
  assert.equal(clean('x'.repeat(99), 18).length, 18);
  assert.equal(clean(undefined, 18), '');
  const vars = { name: '[hotel] $5', other: 'B', leader: 'C', n: 1, place: 'D' };
  const classic = CONTENT.eras.find((e) => e.id === 'classic')!;
  const ancient = CONTENT.eras.find((e) => e.id === 'ancient')!;
  assert.equal(fmt(classic, 'A [message] for {name}, {n} pilgrims.', vars), 'An email for [hotel] $5, 1 pilgrim.');
  assert.equal(fmt(ancient, '[Cart], $40, a [cart]', vars), 'Ox sledge, 40 sh, an ox sledge');
  const e = createEngine(CONTENT, memoryStore(), 1);
  start(e, '<<{leader}>> [hotel] of great length');
  assert.equal(e.state().party[0]?.name, 'leader hotel of gr');
});

test('without a seed each new run differs', () => {
  const store = memoryStore();
  const parties = [1, 2, 3].map(() => {
    const e = createEngine(CONTENT, store);
    start(e);
    return e.state().party.map((p) => p.name).join();
  });
  assert.equal(new Set(parties).size, 3);
});
