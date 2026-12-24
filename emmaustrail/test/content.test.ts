// Consistency rules for the content tables. Imports the tables directly, not the assembled Content.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AILMENTS } from '../src/content/ailments.ts';
import { BOSSES } from '../src/content/bosses.ts';
import { ENDINGS } from '../src/content/endings.ts';
import { ERAS } from '../src/content/eras.ts';
import { EVENTS } from '../src/content/events.ts';
import { HOTELS } from '../src/content/hotels.ts';
import { ROUTES } from '../src/content/routes.ts';
import { FLAVOR, NAMES, ORDERS, SHOP, TRAITS } from '../src/content/world.ts';
import type { BossId, EndingKind, EventDef, LexKey, Weather } from '../src/core/types.ts';

// Records, so the typechecker fails when the contract gains or loses a member.
const keysOf = <K extends string>(r: Record<K, 1>): K[] => Object.keys(r) as K[];
const BOSS_IDS = keysOf<BossId>({
  frontdesk: 1, ratelimiter: 1, krampus: 1, yeti: 1, cableshark: 1, sphinx: 1,
  recruiter: 1, printer: 1, goose: 1, rte: 1, oldweights: 1,
});
const LEX_KEYS = keysOf<LexKey>({
  hotel: 1, credits: 1, token: 1, money: 1, points: 1, cart: 1, datacenter: 1, network: 1, message: 1, patch: 1,
  spare: 1, captcha: 1, store: 1, mile: 1, manager: 1, planning: 1, backlog: 1, standby: 1,
});
const ENDING_KINDS = keysOf<EndingKind>({ triumph: 1, arrived: 1, late: 1, wipe: 1, missed: 1, twist: 1 });
const WEATHERS = keysOf<Weather>({ clear: 1, rain: 1, fog: 1, heat: 1, snow: 1, storm: 1, aurora: 1 });
const PLACEHOLDERS = ['name', 'other', 'leader', 'n', 'place'];

const TABLES: Record<string, unknown> = {
  ERAS, ROUTES, ORDERS, TRAITS, SHOP, NAMES, FLAVOR, EVENTS, AILMENTS, HOTELS, BOSSES, ENDINGS,
};

/** Every value in every table, with a readable path to it. */
function walk(value: unknown, path: string, visit: (value: unknown, path: string) => void): void {
  visit(value, path);
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${(v as { id?: string })?.id ?? i}]`, visit));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, visit);
  }
}

function strings(): { text: string; path: string }[] {
  const out: { text: string; path: string }[] = [];
  for (const [name, table] of Object.entries(TABLES)) {
    walk(table, name, (v, path) => { if (typeof v === 'string') out.push({ text: v, path }); });
  }
  return out;
}

const waypoints = ROUTES.flatMap((r) => r.waypoints);
const allEvents: EventDef[] = [...EVENTS, ...waypoints.flatMap((w) => (w.encounter ? [w.encounter] : []))];

function unique(ids: string[], what: string): void {
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(dupes, [], `duplicate ${what} ids`);
}

test('ids are unique within each table', () => {
  for (const [name, table] of Object.entries({ ERAS, ROUTES, ORDERS, TRAITS, AILMENTS, HOTELS, BOSSES })) {
    unique(table.map((x) => x.id), name);
  }
  unique(allEvents.map((e) => e.id), 'event and encounter');
  unique(SHOP.map((s) => s.res), 'SHOP');
  unique(ENDINGS.map((e) => `${e.kind}/${e.route ?? '*'}`), 'ENDINGS');
  for (const r of ROUTES) unique(r.waypoints.map((w) => w.id), `waypoint (${r.id})`);
  for (const e of allEvents) unique(e.choices.map((c) => c.id), `choice (${e.id})`);
  for (const b of BOSSES) unique(b.moves.map((m) => m.id), `move (${b.id})`);
});

test('every ail or cure effect names an existing ailment', () => {
  const known = new Set(AILMENTS.map((a) => a.id));
  assert.ok(known.has('digital-dysentery'));
  let seen = 0;
  for (const [name, table] of Object.entries(TABLES)) {
    walk(table, name, (v, path) => {
      const e = v as { k?: unknown; ailment?: string } | null;
      if (e?.k !== 'ail' && e?.k !== 'cure') return;
      seen++;
      if (e.k === 'cure' && e.ailment === undefined) return;
      assert.ok(known.has(e.ailment ?? ''), `${path}: unknown ailment ${e.ailment}`);
    });
  }
  assert.ok(seen > 0);
});

test('boss ids exist and every BossId is defined', () => {
  const known = new Set<string>(BOSSES.map((b) => b.id));
  assert.deepEqual([...known].sort(), [...BOSS_IDS].sort());
  // Any `boss` property that is a string: waypoints, hotels and boss effects.
  for (const [name, table] of Object.entries(TABLES)) {
    walk(table, name, (v, path) => {
      const boss = (v as { boss?: unknown } | null)?.boss;
      if (typeof boss === 'string') assert.ok(known.has(boss), `${path}: unknown boss ${boss}`);
      if ((v as { k?: unknown } | null)?.k === 'boss') assert.equal(typeof boss, 'string', `${path}: no boss`);
    });
  }
});

test('lexicon keys are real and every era has all of them', () => {
  for (const era of ERAS) {
    assert.deepEqual(Object.keys(era.lexicon).sort(), [...LEX_KEYS].sort(), era.id);
  }
  assert.equal(LEX_KEYS.length, 18);
  for (const { text, path } of strings()) {
    // Sprite-like brackets do not occur in content: every [word] is a lexicon reference.
    for (const [, key] of text.matchAll(/\[([^\]]*)\]/g)) {
      const k = key ?? '';
      const lower = k.charAt(0).toLowerCase() + k.slice(1);
      assert.ok((LEX_KEYS as string[]).includes(lower), `${path}: unknown lexicon key [${k}]`);
    }
  }
});

test('only the known placeholders are used', () => {
  for (const { text, path } of strings()) {
    for (const [, key] of text.matchAll(/\{([^}]*)\}/g)) {
      assert.ok(PLACEHOLDERS.includes(key ?? ''), `${path}: unknown placeholder {${key}}`);
    }
    assert.ok(!/[{}]/.test(text.replace(/\{[^{}]*\}/g, '')), `${path}: stray brace`);
  }
});

test('routes start at 0, step 30 to 70 miles and end at a destination with a boss', () => {
  assert.deepEqual(ROUTES.map((r) => r.id).sort(), ['beach', 'mountain', 'snow', 'south']);
  for (const r of ROUTES) {
    assert.equal(r.waypoints[0]?.mile, 0, r.id);
    for (let i = 1; i < r.waypoints.length; i++) {
      const gap = r.waypoints[i]!.mile - r.waypoints[i - 1]!.mile;
      assert.ok(gap >= 30 && gap <= 70, `${r.id}/${r.waypoints[i]!.id}: ${gap} miles from the last waypoint`);
    }
    const last = r.waypoints[r.waypoints.length - 1];
    assert.equal(last?.kind, 'destination', r.id);
    assert.ok(last?.boss, `${r.id}: destination has no boss`);
  }
});

test('a merciful road softens an empty wallet, says why, and is not the hard kind', () => {
  for (const r of ROUTES) {
    if (!r.mercy) continue;
    assert.ok(r.mercy.harm >= 0 && r.mercy.harm < 1, `${r.id}: mercy.harm is ${r.mercy.harm}`);
    assert.ok(r.mercy.note.length > 20, `${r.id}: mercy needs a note the player can read`);
    assert.ok(r.difficulty <= 2, `${r.id}: hardship ${r.difficulty} and mercy do not go together`);
  }
});

test('short shelves belong to stores, name real goods and still sell something', () => {
  for (const r of ROUTES) {
    for (const w of r.waypoints) {
      if (!w.stock) continue;
      const at = `${r.id}/${w.id}`;
      assert.ok(w.shop, `${at}: stock without a store`);
      for (const [res, n] of Object.entries(w.stock)) {
        assert.ok(SHOP.some((s) => s.res === res), `${at}: stock of ${res}, which no store sells`);
        assert.ok(Number.isInteger(n) && n >= 0, `${at}: stock of ${res} is ${n}`);
      }
      assert.ok(SHOP.some((s) => (w.stock?.[s.res] ?? 1) > 0), `${at}: a store that sells nothing`);
    }
  }
});

test('every town has a cheap and a good eligible hotel in every era', () => {
  for (const era of ERAS) {
    for (const r of ROUTES) {
      for (const w of r.waypoints.filter((x) => x.kind === 'town')) {
        const ok = HOTELS.filter((h) => (!h.eras || h.eras.includes(era.id)) && (!h.terrains || h.terrains.includes(w.terrain)));
        const where = `${era.id} ${r.id}/${w.id} (${w.terrain})`;
        assert.ok(ok.length >= 2, `${where}: fewer than two hotels`);
        assert.ok(ok.some((h) => h.stars <= 2), `${where}: nothing at two stars or less`);
        assert.ok(ok.some((h) => h.stars >= 3), `${where}: nothing at three stars or more`);
      }
    }
  }
});

test('events have a free choice, positive weights and short labels', () => {
  for (const e of allEvents) {
    assert.ok(e.choices.some((c) => !c.requires && !c.cost), `${e.id}: every choice is gated`);
    for (const c of e.choices) {
      assert.ok(c.label.length <= 40, `${e.id}/${c.id}: label is ${c.label.length} characters`);
      assert.ok((c.hint?.length ?? 0) <= 60, `${e.id}/${c.id}: hint is ${c.hint?.length} characters`);
      assert.ok(c.outcomes.length >= 1, `${e.id}/${c.id}: no outcomes`);
    }
  }
  // Outcomes are wherever an object has `outcomes` or `outcome`; event weights of 0 (encounters) are not outcomes.
  for (const [name, table] of Object.entries(TABLES)) {
    walk(table, name, (v, path) => {
      const o = v as { text?: unknown; weight?: number } | null;
      if (/\.outcomes\[[^\]]*\]$|\.hazard\.outcome$/.test(path) && o?.weight !== undefined) {
        assert.ok(o.weight > 0, `${path}: weight ${o.weight}`);
      }
    });
  }
});

test('every ending kind is covered and the south has its twist', () => {
  for (const kind of ENDING_KINDS.filter((k) => k !== 'twist')) {
    assert.ok(ENDINGS.some((e) => e.kind === kind && !e.route), `no general ending for ${kind}`);
  }
  assert.ok(ENDINGS.some((e) => e.kind === 'twist' && e.route === 'south'));
});

test('flavor and name pools meet their minimum counts', () => {
  const atLeast = (list: unknown[], n: number, what: string): void => {
    assert.ok(list.length >= n, `${what}: ${list.length} of ${n}`);
  };
  const minimums = {
    travel: 60, standby: 10, epitaphs: 20, chatter: 20, soldOut: 15, tips: 15, help: 6, briefing: 3, gigs: 10,
    desertions: 10,
  } as const;
  for (const [key, n] of Object.entries(minimums)) atLeast(FLAVOR[key as keyof typeof minimums], n, key);
  assert.ok(FLAVOR.help.length <= 10, 'help: more than 10');
  assert.ok(FLAVOR.briefing.length <= 5, 'briefing: more than 5');
  for (const w of WEATHERS) atLeast(FLAVOR.weather[w], 5, `weather.${w}`);
  atLeast(NAMES.titles, 8, 'titles');
  atLeast(NAMES.names, 40, 'names');
  atLeast(NAMES.strays, 10, 'strays');
  atLeast(NAMES.misfits, 10, 'misfits');
});

test('strings are plain ASCII apart from currency marks', () => {
  for (const { text, path } of strings()) {
    if (/^ERAS\[[^\]]*\]\.currency\.mark$/.test(path)) continue;
    assert.ok(/^[\x20-\x7e\n]*$/.test(text), `${path}: non-ASCII or control character in ${JSON.stringify(text)}`);
  }
});
