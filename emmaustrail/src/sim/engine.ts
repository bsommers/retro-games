// The flow of the game: which phase follows which, saving, and the public Engine interface.
import type {
  Action, Content, EndingKind, Engine, EraId, EventChoice, KV, Line, MoveType, OrderId, Pace, Effort, RouteId, View,
} from '../core/types.ts';
import { hashString, makeRng } from '../core/rng.ts';
import { startBoss, playRound, walkAway } from './boss.ts';
import type { BossPhase } from './boss.ts';
import { addMorale, addRes, applyEffects, resolveChoice, usePatch } from './effects.ts';
import type { Applied } from './effects.ts';
import { canAfford, failCaptcha, makeOffers, sleepRough, soldOutReason, stay } from './lodging.ts';
import { arrivalKind, recordRun, tally } from './score.ts';
import { COUNTER_KEY, META_KEY, SAVE_KEY, SAVE_VERSION, emptyMeta, emptyStats, hasTrait, living } from './state.ts';
import type { GameState, Memorial, Meta, Phase, Save } from './state.ts';
import { clean } from './text.ts';
import { depart, pushLog, rollWeather, travelDay, upkeep } from './travel.ts';
import { TUNE } from './tuning.ts';
import { epitaphs, render } from './views.ts';
import type { Shell } from './views.ts';
import {
  deadline, eraOf, eventOf, here, indexEvents, line, must, orderOf, pickWho, pilgrim, price, routeOf, say, totalMiles, waypoint,
} from './world.ts';
import type { World } from './world.ts';

/** The engine plus a window for tests and tools. */
export interface SimEngine extends Engine {
  state(): GameState;
  phase(): Phase;
  meta(): Meta;
}

function newState(content: Content, seed: number): GameState {
  return {
    seed, rng: seed, era: 'classic', route: content.routes.find((r) => r.id === 'beach')?.id ?? must(content.routes[0], 'route').id,
    order: must(content.orders[0], 'order').id, day: 1, mile: 0, next: 0, at: 0, weather: 'clear', pace: 'march', effort: 'standard',
    res: { credits: 0, budget: 0, points: 0, patches: 0, spares: 0 },
    morale: TUNE.startMorale, fatigue: 0, party: [], flags: {}, recent: [], log: [], stats: emptyStats(),
    town: { lodged: false, gig: false, chats: 0, offers: null, bought: {} }, graves: [], forageDay: 0, starving: 0, nextPilgrimId: 1,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function readMeta(storage: KV, content: Content): Meta {
  try {
    const raw: unknown = JSON.parse(storage.get(META_KEY) ?? 'null');
    if (!isObject(raw)) return emptyMeta();
    const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
    const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
    const routes = new Set<unknown>(content.routes.map((r) => r.id));
    const kinds = new Set<unknown>(content.endings.map((e) => e.kind));
    return {
      unlockedSouth: raw.unlockedSouth === true,
      runs: num(raw.runs) ? Math.max(0, Math.floor(raw.runs as number)) : 0,
      scores: list(raw.scores).filter((s) =>
        num(s.score) && num(s.day) && num(s.alive) && typeof s.leader === 'string' && routes.has(s.route) && kinds.has(s.kind)
        && typeof s.era === 'string').slice(0, TUNE.maxScores) as unknown as Meta['scores'],
      memorials: list(raw.memorials).filter((m) =>
        typeof m.name === 'string' && typeof m.cause === 'string' && typeof m.epitaph === 'string' && num(m.mile) && num(m.day)
        && routes.has(m.route)).slice(-TUNE.maxMemorials) as unknown as Memorial[],
    };
  } catch {
    return emptyMeta();
  }
}

export function createEngine(content: Content, storage: KV, seed?: number): SimEngine {
  const events = indexEvents(content);
  let runs = 0;
  let phase: Phase = { p: 'title' };
  let pending: Phase[] = [];
  let running = false;
  let g = newState(content, 1);
  const w: World = { content, events, meta: readMeta(storage, content), g, rng: makeRng(1), deaths: [], cue: [] };
  let current: View;

  // ---- storage ----------------------------------------------------------------------------------------------
  const put = (key: string, value: unknown): void => {
    // A full or forbidden store must not end the pilgrimage.
    try { storage.set(key, JSON.stringify(value)); } catch { /* the run goes on unsaved */ }
  };
  const drop = (key: string): void => {
    try { storage.remove(key); } catch { /* nothing to be done */ }
  };
  const saveMeta = (): void => put(META_KEY, w.meta);

  function use(state: GameState): void {
    g = state;
    w.g = state;
    w.rng = makeRng(state.rng);
  }

  function shell(): Shell {
    return { running, saved: phase.p === 'title' ? readSave()?.state ?? null : null };
  }

  /** The stored run, or null. A save that cannot be shown is thrown away. */
  function readSave(): Save | null {
    let text: string | null = null;
    try { text = storage.get(SAVE_KEY); } catch { return null; }
    if (text === null) return null;
    try {
      const raw = JSON.parse(text) as Save;
      if (!isObject(raw) || raw.v !== SAVE_VERSION || !Array.isArray(raw.pending) || !Array.isArray(raw.cue)) throw new Error('old save');
      const s = raw.state;
      const numbers = [s.seed, s.rng, s.day, s.mile, s.next, s.at, s.morale, s.fatigue, s.forageDay, s.starving, ...Object.values(s.res)];
      if (!numbers.every((n) => Number.isFinite(n)) || Object.keys(s.res).length !== 5) throw new Error('bad numbers');
      if (![s.town, s.stats, s.flags].every(isObject) || ![s.recent, s.graves, s.log].every(Array.isArray)) throw new Error('bad shape');
      if (!s.party.length || !s.party.every((p) => typeof p.name === 'string' && Number.isFinite(p.coherence))) throw new Error('bad party');
      // The real test: can every phase in it be drawn?
      const trial: World = { ...w, g: s, rng: makeRng(1), deaths: [], cue: [] };
      for (const ph of [raw.phase, ...raw.pending]) render(trial, ph, { running: true, saved: null });
      return raw;
    } catch {
      drop(SAVE_KEY);
      return null;
    }
  }

  // ---- flow -------------------------------------------------------------------------------------------------
  /** Show a phase, with the sound it arrives on. */
  function enter(next: Phase): void {
    phase = next;
    if (next.p === 'death' && next.stage === 'notice') w.cue.push('death');
    if (next.p === 'arrive') w.cue.push('arrive');
    if (next.p === 'event') w.cue.push('alert');
    if (next.p === 'boss' && next.stage === 'intro') w.cue.push('boss');
    if (next.p === 'note') w.cue.push(...(next.sfx ?? []));
  }

  /**
   * Queue `first`, then any deaths, then `later`, ahead of what was already waiting; show the next in line.
   * With nothing waiting the party returns to the town or the road.
   */
  function advance(first: Phase[] = [], later: Phase[] = []): void {
    pending = [...first, ...w.deaths, ...later, ...pending];
    w.deaths = [];
    for (;;) {
      const next = pending.shift();
      const alive = living(g).length;
      // Camp is a resting place, not an interruption: the checks below apply before returning to it.
      if (next && next.p !== 'camp') {
        // The dead have no further appointments, except their own postmortems.
        if (!alive && next.p !== 'death' && next.p !== 'note' && next.p !== 'ending') continue;
        return enter(next);
      }
      if (!alive) return finish('wipe');
      if (g.day > deadline(w) + TUNE.missedAfter) return finish('missed');
      if (g.morale <= 0 && alive > 1) {
        const lost = w.rng.pick(living(g).slice(1));
        lost.alive = false;
        lost.deserted = true;
        lost.ailments = [];
        lost.cause = say(w, w.rng.pick(content.flavor.desertions));
        g.morale = TUNE.desertionMorale;
        pending.push({
          p: 'note', screen: 'desertion', title: 'A Resignation', sfx: ['lose'],
          lines: [
            { text: `${lost.name} has left the party to ${lost.cause}.`, tone: 'bad' },
            { text: 'There is a short handover document. It says "see above". The others feel a little better for having something to discuss.' },
          ],
          scene: { kind: 'trail', time: 'dusk', mood: 'grim' },
        }, ...(next ? [next] : []));
        continue;
      }
      return enter(next ?? (g.at >= 0 ? { p: 'town' } : { p: 'travel' }));
    }
  }

  function finish(kind: EndingKind): void {
    const { score, breakdown } = tally(w, kind);
    recordRun(w, kind, score);
    saveMeta();
    drop(SAVE_KEY);
    pending = [];
    running = false;
    enter({ p: 'ending', kind, stage: 'story', score, breakdown });
    w.cue.push(kind === 'triumph' || kind === 'arrived' ? 'win' : 'lose');
  }

  function toTitle(): void {
    running = false;
    pending = [];
    use(newState(content, 1));
    phase = { p: 'title' };
  }

  const note = (screen: string, title: string, lines: Line[], extra: Partial<Extract<Phase, { p: 'note' }>> = {}): Phase =>
    ({ p: 'note', screen, title, lines, ...extra });

  /** What an outcome's effects lead to once its text has been read. */
  function followUp(a: Applied): Phase[] {
    const out: Phase[] = [];
    if (a.game) out.push({ p: 'forage', fromEvent: true, seed: newSeed(), game: a.game });
    if (a.boss) out.push(startBoss(w, a.boss, 'event'));
    return out;
  }

  const newSeed = (): number => w.rng.int(1, 0x7fffffff);

  // ---- starting a run ---------------------------------------------------------------------------------------
  function begin(): void {
    let base: number;
    if (seed !== undefined) base = seed + Math.imul(runs, 0x9e3779b1);
    else {
      let count = 0;
      try { count = Math.max(0, Math.floor(Number(storage.get(COUNTER_KEY)))) || 0; } catch { /* first run, then */ }
      count += 1;
      put(COUNTER_KEY, count);
      base = hashString(`emmaus/${count}/${runs}`);
    }
    runs++;
    use(newState(content, base >>> 0));
    phase = { p: 'era' };
  }

  function hire(leaderName: string): void {
    const n = content.names;
    const traits = w.rng.shuffle(content.traits);
    const names = w.rng.shuffle(n.names.filter((x) => x !== leaderName));
    const titles = w.rng.shuffle(n.titles);
    g.nextPilgrimId = 1;
    g.party = Array.from({ length: TUNE.partySize }, (_, i) => ({
      id: g.nextPilgrimId++, trait: must(traits[i % traits.length], 'trait').id, coherence: TUNE.startCoherence, alive: true,
      ailments: [], misfit: false,
      name: i === 0 ? leaderName : `${titles[i % titles.length]} ${names[i % names.length]}`,
    }));
  }

  function setOut(): void {
    g.res = { ...orderOf(w).start };
    g.weather = rollWeather(w);
    const total = totalMiles(w);
    // An invented stranger's postmortem never bears the name of somebody in this party.
    const strangers = content.names.names.filter((name) => !g.party.some((p) => p.name.endsWith(name)));
    const past = w.meta.memorials.filter((m) => m.route === g.route && m.mile > 0 && m.mile < total);
    const found: Memorial[] = past.length ? w.rng.shuffle(past).slice(0, TUNE.gravesPerRun) : w.rng.shuffle([0.3, 0.7]).map((t) => ({
      name: `${w.rng.pick(content.names.titles)} ${w.rng.pick(strangers)}`,
      cause: say(w, w.rng.pick(content.ailments).deathCause), epitaph: say(w, w.rng.pick(content.flavor.epitaphs)),
      route: g.route, mile: Math.round(total * t) + w.rng.int(-12, 12), day: w.rng.int(8, 40),
    }));
    g.graves = found.map((memorial) => ({ memorial, found: false }));
    running = true;
    phase = { p: 'briefing' };
  }

  // ---- actions ----------------------------------------------------------------------------------------------
  function goBack(to: 'camp' | 'town'): void { phase = { p: to }; }

  function sleep(lines: Line[], title: string, screen: string): void {
    advance([note(screen, title, lines, { scene: { kind: 'place', time: 'night' }, music: 'town' })]);
  }

  function checkIn(ph: { offer: number; nights: number; pay: 'budget' | 'points' }): void {
    sleep(stay(w, must(g.town.offers?.[ph.offer], 'offer'), ph.nights, ph.pay), 'A Night Indoors', 'lodging.stay');
  }

  function bossDone(b: BossPhase): void {
    if (b.after === 'final') return finish(arrivalKind(w, b.outcome === 'won'));
    if (b.after === 'hotel' && b.booking && living(g).length) {
      const offer = g.town.offers?.[b.booking.offer];
      if (b.outcome === 'won') {
        // Bribes and penalties may have spent the price of the room.
        if (offer && canAfford(w, offer, b.booking.nights, b.booking.pay)) return checkIn(b.booking);
        return advance([], [{ p: 'offers', note: line(w, 'The dispute is won, but the price of the room did not survive it. The booking lapses.', 'bad') }]);
      }
      if (offer) { offer.soldOut = true; offer.reason = soldOutReason(w); }
      return advance([], [{ p: 'offers', note: line(w, 'The booking has been released to someone who did not argue.', 'bad') }]);
    }
    advance();
  }

  function choose(id: string): void {
    const ph = phase;
    const [verb = '', arg = '', arg2 = ''] = id.split('.');
    switch (ph.p) {
      case 'title':
        if (id === 'new') return begin();
        if (id === 'continue') {
          const s = readSave();
          if (!s) return;
          use(s.state);
          phase = s.phase;
          pending = s.pending;
          running = true;
          w.cue = s.cue;
          return;
        }
        phase = { p: id as 'help' | 'scores' | 'wall' };
        return;
      case 'help': case 'scores': case 'wall': return toTitle();
      case 'era':
        if (id === 'back') return toTitle();
        g.era = arg as EraId;
        phase = { p: 'route' };
        return;
      case 'route':
        if (id === 'back') phase = { p: 'era' };
        else { g.route = arg as RouteId; phase = { p: 'order' }; }
        return;
      case 'order':
        if (id === 'back') phase = { p: 'route' };
        else { g.order = arg as OrderId; phase = { p: 'leader' }; }
        return;
      case 'leader': phase = { p: 'order' }; return;
      case 'party':
        if (id === 'back') phase = { p: 'leader' };
        else if (id === 'reroll') hire(must(g.party[0], 'leader').name);
        else setOut();
        return;
      case 'briefing': phase = { p: 'shop', start: true }; return;
      case 'shop': {
        if (verb === 'buy') {
          const item = must(content.shop.find((s) => s.res === arg), 'item');
          addRes(w, 'budget', -price(w, item.price));
          addRes(w, item.res, item.unit);
          if (!ph.start) g.town.bought[item.res] = (g.town.bought[item.res] ?? 0) + 1;
          w.cue.push('spend');
          phase = { ...ph, note: line(w, `Sold: ${item.name}. The receipt is longer than the visit.`, 'good') };
          return;
        }
        if (!ph.start) return goBack('town');
        depart(w, 0);
        return advance();
      }
      case 'travel': phase = { p: 'camp' }; return;
      case 'camp': case 'town': return menu(ph.p, id);
      case 'pace':
        if (verb === 'pace') g.pace = arg as Pace;
        return goBack(ph.back);
      case 'effort':
        if (verb === 'effort') g.effort = arg as Effort;
        return goBack(ph.back);
      case 'status':
        if (verb !== 'patch') return goBack(ph.back);
        phase = { ...ph, note: usePatch(w, must(pilgrim(g, Number(arg)), 'patient')) };
        return;
      case 'map': return goBack(ph.back);
      case 'quit':
        if (id === 'back') return goBack(g.at >= 0 ? 'town' : 'camp');
        if (id === 'abandon') drop(SAVE_KEY);
        else save({ p: g.at >= 0 ? 'town' : 'camp' });
        return toTitle();
      case 'event': {
        if (id === 'engine.pass') return advance();
        const e = eventOf(w, ph.id);
        const choice: EventChoice = must(e.choices.find((c) => c.id === id), 'choice');
        const { text, applied } = resolveChoice(w, choice, ph);
        return advance(
          [note('event.outcome', say(w, e.title, ph), [{ text }, ...applied.lines],
            { scene: e.art ? { kind: 'prop', prop: e.art } : { kind: 'trail' } })],
          followUp(applied),
        );
      }
      case 'note': return advance();
      case 'arrive': return arrived(ph.wp);
      case 'offers':
        if (id === 'back') return goBack('town');
        if (id === 'rough') return sleep(sleepRough(w), 'Standby', 'lodging.rough');
        phase = { p: 'terms', offer: Number(arg) };
        return;
      case 'terms':
        if (id === 'back') { phase = { p: 'offers' }; return; }
        phase = { p: 'captcha', offer: ph.offer, nights: Number(arg), pay: arg2 as 'budget' | 'points', seed: newSeed() };
        return;
      case 'captchaFailed':
        if (id === 'back') phase = { p: 'offers' };
        else if (id === 'rough') sleep(sleepRough(w), 'Standby', 'lodging.rough');
        else phase = { p: 'captcha', offer: ph.offer, nights: ph.nights, pay: ph.pay, seed: newSeed() };
        return;
      case 'boss': {
        if (ph.stage === 'end') return bossDone(ph);
        if (ph.stage === 'intro') { phase = { ...ph, stage: 'pick' }; return; }
        const next = id === 'walk' ? walkAway(w, ph) : playRound(w, ph, arg as MoveType);
        if (!w.deaths.length) { phase = next; return; }
        // Somebody fell mid-argument: read what happened, file the postmortem, then return to the matter.
        return advance([note('boss.casualty', say(w, 'The Argument Turns'), next.last, { music: 'boss' })], [{
          ...next, last: next.stage === 'end' ? [line(w, 'The matter is closed. The minutes are brief.', 'dim')] : [],
        }]);
      }
      case 'death': phase = { ...ph, stage: 'epitaph' }; return;
      case 'memorial': return grave(id);
      case 'ending':
        if (ph.stage === 'story') phase = { ...ph, stage: 'score' };
        else toTitle();
        return;
      case 'captcha': case 'forage': return;
    }
  }

  function menu(at: 'camp' | 'town', id: string): void {
    switch (id) {
      case 'leave':
        if (at === 'town') {
          pushLog(w, [line(w, 'The party leaves {place} behind. {place} does not look up.', 'dim')]);
          depart(w, g.at);
        }
        return advance();
      case 'status': case 'pace': case 'effort': case 'map': phase = { p: id, back: at }; return;
      case 'quit': phase = { p: 'quit' }; return;
      case 'rest': {
        const day = upkeep(w, 'rest');
        return advance([note('camp.rest', 'A Day of Rest', [
          line(w, 'The party rests. {name} dreams of a [hotel], and in the dream it is also full.', undefined, pickWho(w)), ...day.lines,
        ], { scene: { kind: 'trail', time: 'night' } })], [{ p: 'camp' }]);
      }
      case 'forage': phase = { p: 'forage', fromEvent: false, seed: newSeed(), game: 'tokenrain' }; return;
      case 'lodging':
        g.town.offers ??= makeOffers(w);
        phase = { p: 'offers' };
        return;
      case 'store': phase = { p: 'shop', start: false }; return;
      case 'rough': return sleep(sleepRough(w), 'Standby', 'lodging.rough');
      case 'chat': {
        const local = here(w).chatter ?? [];
        const text = local[g.town.chats] ?? w.rng.pick(content.flavor.chatter);
        g.town.chats++;
        return advance([note('town.chat', 'Word on the Street', [{ text: `"${say(w, text)}"` }], { scene: { kind: 'place' } })]);
      }
      case 'gig': {
        const job = say(w, w.rng.pick(content.flavor.gigs));
        const pay = Math.round(w.rng.int(TUNE.gigPay[0], TUNE.gigPay[1]) * eraOf(w).mods.price);
        const lines = [line(w, `The party spends the day ${job}. It pays $${pay}.`), ...upkeep(w, 'idle').lines];
        addRes(w, 'budget', pay);
        addMorale(w, TUNE.gigMorale);
        g.town.gig = true;
        g.town.offers = null;
        w.cue.push('coin');
        return advance([note('town.gig', 'Gainful Employment', lines, { scene: { kind: 'place' } })]);
      }
    }
  }

  function arrived(i: number): void {
    const wp = waypoint(w, i);
    if (wp.kind === 'town') { phase = { p: 'town' }; return; }
    if (wp.kind === 'destination') {
      if (!wp.boss) return finish(arrivalKind(w, true));
      return enter(startBoss(w, wp.boss, 'final'));
    }
    depart(w, i);
    if (wp.kind === 'landmark') addMorale(w, TUNE.landmarkMorale);
    if (wp.boss) return advance([startBoss(w, wp.boss, 'waypoint')]);
    if (wp.encounter) return advance([{ p: 'event', id: wp.encounter.id, ...pickWho(w), waypoint: true }]);
    advance();
  }

  function grave(id: string): void {
    if (id === 'respects') {
      addMorale(w, TUNE.graveMorale);
      return advance([note('memorial.after', 'Noted', [line(w, '{leader} reads it aloud. There is a silence, and then a short round of learnings. Morale improves.', 'good')], { scene: { kind: 'memorial' } })]);
    }
    const roll = w.rng.next();
    const found = roll < 0.3 ? applyEffects(w, [{ k: 'res', res: 'patches', n: 1 }], pickWho(w))
      : roll < 0.65 ? applyEffects(w, [{ k: 'res', res: 'credits', n: w.rng.int(8, 20) }], pickWho(w)) : null;
    const lines = found
      ? [line(w, 'Something useful was left with the stone. It is transferred, with thanks.'), ...found.lines]
      : [line(w, 'There is only a lanyard. The party puts it back and does not discuss it.', 'dim'),
        ...applyEffects(w, [{ k: 'morale', n: -3 }], pickWho(w)).lines];
    advance([note('memorial.after', 'Left Behind', lines, { scene: { kind: 'memorial' } })]);
  }

  function input(value: string): void {
    if (phase.p === 'leader') {
      const name = clean(value, TUNE.nameLength) || w.rng.pick(content.names.names);
      // The same seed under a different name is a different pilgrimage.
      w.rng = makeRng(w.rng.state() ^ hashString(name));
      hire(name);
      phase = { p: 'party' };
    } else if (phase.p === 'death') {
      const p = must(pilgrim(g, phase.pilgrim), 'the deceased');
      const epitaph = clean(value, TUNE.epitaphLength) || epitaphs(w, p.id)[0] || 'No comment.';
      w.meta.memorials = [...w.meta.memorials, {
        name: p.name, cause: p.cause ?? 'causes under review', epitaph, route: g.route, mile: g.mile, day: g.day,
      }].slice(-TUNE.maxMemorials);
      saveMeta();
      advance();
    }
  }

  function played(rawScore: number, success: boolean): void {
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(1, rawScore)) : 0;
    const ph = phase;
    if (ph.p === 'captcha') {
      const offer = must(g.town.offers?.[ph.offer], 'offer');
      if (!success) {
        failCaptcha(w, offer);
        w.cue.push('deny');
        phase = { p: 'captchaFailed', offer: ph.offer, nights: ph.nights, pay: ph.pay };
        return;
      }
      g.stats.captchaWins++;
      const booking = { offer: ph.offer, nights: ph.nights, pay: ph.pay };
      const boss = content.hotels.find((h) => h.id === offer.hotel)?.boss;
      if (boss && !g.flags[`boss.${boss}`] && w.rng.chance(TUNE.bossAtHotelChance)) {
        g.flags[`boss.${boss}`] = 1;
        return enter(startBoss(w, boss, 'hotel', booking));
      }
      return checkIn(booking);
    }
    if (ph.p !== 'forage') return;
    const lines: Line[] = [];
    if (ph.game === 'tokenrain') {
      const base = ph.fromEvent ? TUNE.forageEventBase : TUNE.forageBase;
      const got = Math.round(score * base * (hasTrait(g, 'hallucinator') ? TUNE.hallucinator : 1));
      lines.push(line(w, got > 0 ? 'The buckets are counted, and then counted by someone else.' : 'The buckets are empty. The errors were caught in good number.'));
      lines.push(...applyEffects(w, [{ k: 'res', res: 'credits', n: got }], pickWho(w)).lines);
    } else {
      lines.push(line(w, success ? 'The form accepts you. It has low standards and a kind heart.' : 'The form regrets that you are not a person.'));
      lines.push(...applyEffects(w, [{ k: 'morale', n: success ? 5 : -5 }], pickWho(w)).lines);
    }
    if (!ph.fromEvent) {
      lines.push(...upkeep(w, 'idle').lines);
      g.forageDay = g.day + TUNE.forageCooldownDays;
    }
    advance([note('forage.result', 'What Fell', lines, { scene: { kind: 'prop', prop: 'tokens' } })], ph.fromEvent ? [] : [{ p: 'camp' }]);
  }

  // ---- the public interface ---------------------------------------------------------------------------------
  function save(at: Phase = phase): void {
    const data: Save = { v: SAVE_VERSION, state: g, phase: at, pending, cue: w.cue };
    put(SAVE_KEY, data);
  }

  function allowed(action: Action): boolean {
    switch (action.t) {
      case 'choose':
        return current.choices.some((c) => c.id === action.id && !c.disabled)
          || (current.cards ?? []).some((c) => c.id === action.id && !c.disabled);
      case 'tick': return current.travel !== undefined;
      case 'input': return current.input !== undefined && typeof action.value === 'string';
      case 'minigame': return current.minigame !== undefined && isObject(action.result);
      default: return false;
    }
  }

  function refresh(): View {
    current = render(w, phase, shell(), w.cue.slice());
    return current;
  }

  refresh();
  return {
    view: () => current,
    act(action) {
      if (!allowed(action)) return current;
      w.cue = [];
      if (action.t === 'choose') choose(action.id);
      else if (action.t === 'input') input(action.value);
      else if (action.t === 'minigame') played(action.result.score, action.result.success === true);
      else advance([], travelDay(w));
      g.rng = w.rng.state();
      w.cue = [...new Set(w.cue)];
      if (running) save();
      return refresh();
    },
    state: () => g,
    phase: () => phase,
    meta: () => w.meta,
  };
}
