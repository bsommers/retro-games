// Phase -> View. Reads the world, never changes it and never draws from the run's random numbers.
import type {
  Card, Choice, EndingKind, Hud, Line, MapPoint, MoveType, MusicId, Pace, Effort, SceneSpec, TimeOfDay, Tone, View,
} from '../core/types.ts';
import { hashString, makeRng } from '../core/rng.ts';
import { canPay, costText, meets, showRes, worst } from './effects.ts';
import { MOVES, hitsAllowed, moveCost } from './boss.ts';
import { bill, canAfford, captchaDifficulty, rateFor } from './lodging.ts';
import { living } from './state.ts';
import type { GameState, Phase, Pilgrim } from './state.ts';
import { credits, money } from './text.ts';
import { endingFor } from './score.ts';
import { TUNE } from './tuning.ts';
import {
  ailmentOf, bossOf, dailyBurn, deadline, deadlineFor, eraOf, eventOf, here, hotelOf, line, must, nearest, orderOf, pilgrim, price, progress, routeOf,
  say, totalMiles, waypoint,
} from './world.ts';
import type { World } from './world.ts';

export interface Shell {
  /** True once the pilgrimage has begun: the status strip shows. */
  running: boolean;
  /** A saved run to offer on the title screen. */
  saved: GameState | null;
}

type Of<P extends Phase['p']> = Extract<Phase, { p: P }>;

export const PACE_NAME: Record<Pace, string> = { amble: 'Amble', march: 'March', crunch: 'Crunch' };
export const EFFORT_NAME: Record<Effort, string> = { terse: 'Terse', standard: 'Standard', extended: 'Extended' };

export const KIND_NAME: Record<EndingKind, string> = {
  triumph: 'On time', arrived: 'On time, reduced', late: 'Late', wipe: 'All lost', missed: 'Never arrived', twist: 'On the agenda',
};

/** Things done on the South road that the twist ending remembers. */
const SOUTH_ECHOES: [string, string][] = [
  ['rt.south-signed', 'On the wall is the form from the customs post. The signature on it is {leader}\'s, and it has been accepted.'],
  ['ev.saw-agenda', 'Item four of the schedule reads exactly as it did on the page in the snow. It now has an owner.'],
];

const back = (label = 'Back'): Choice => ({ id: 'back', label, tone: 'quiet' });
const go = (label: string, id = 'continue'): Choice => ({ id, label, tone: 'primary' });

/** The living, padded with the most recent fallen up to a full party. */
function shown(g: GameState): Pilgrim[] {
  const gone = g.party.filter((p) => !p.alive);
  const keep = new Set(gone.slice(Math.max(0, gone.length - Math.max(0, TUNE.partySize - living(g).length))));
  return g.party.filter((p) => p.alive || keep.has(p));
}

function scene(w: World, over: Partial<SceneSpec>): SceneSpec {
  const g = w.g;
  const wp = here(w);
  const dark = g.route === 'south' && progress(w) > 0.5;
  return {
    kind: 'trail', era: g.era, route: g.route, terrain: wp.terrain, weather: g.weather,
    time: (['dawn', 'day', 'day', 'dusk'] as TimeOfDay[])[g.day % 4] ?? 'day',
    moving: false,
    party: shown(g).map((p) => ({ alive: p.alive, ill: p.ailments.length > 0, misfit: p.misfit })),
    mood: dark ? 'dark' : living(g).length > 0 && g.res.credits <= 0 ? 'grim' : 'normal',
    progress: progress(w),
    seed: hashString(`${g.route}/${wp.id}`),
    ...over,
  };
}

function place(w: World, over: Partial<SceneSpec> = {}): SceneSpec {
  const wp = here(w);
  return scene(w, { kind: 'place', landmark: wp.landmark, caption: wp.name, ...over });
}

const bare = (w: World, over: Partial<SceneSpec>): SceneSpec => scene(w, { party: [], weather: 'clear', progress: 0, mood: 'normal', ...over });

function hud(w: World): Hud {
  const g = w.g;
  const next = waypoint(w, g.at >= 0 ? g.at + 1 : g.next);
  return {
    era: eraOf(w).name, route: routeOf(w).name, day: g.day, daysLeft: deadline(w) - g.day,
    mile: g.mile, totalMiles: totalMiles(w), nextName: next.name, nextMiles: Math.max(0, next.mile - g.mile),
    credits: credits(g.res.credits), budget: money(eraOf(w), g.res.budget), points: String(g.res.points),
    patches: g.res.patches, spares: g.res.spares, creditsLow: g.res.credits <= TUNE.lowCreditDays * dailyBurn(w),
    morale: g.morale, fatigue: g.fatigue, weather: g.weather, pace: g.pace, effort: g.effort,
    party: shown(g).map((p) => ({ name: p.name, coherence: p.coherence, alive: p.alive, ill: p.ailments.length > 0 })),
  };
}

const trailMusic = (w: World): MusicId => (w.g.route === 'south' ? 'dark' : 'trail');
const healthTone = (n: number): Tone => (n >= 60 ? 'good' : n >= 30 ? 'normal' : 'bad');

function supplies(w: World): Line {
  const r = w.g.res;
  return line(w, `${credits(r.credits)} [credits], ${money(eraOf(w), r.budget)}, ${r.points} [points], ${r.patches} x [patch], ${r.spares} x [spare].`, 'dim');
}

function pilgrimCard(w: World, p: Pilgrim, id?: string): Card {
  const trait = w.content.traits.find((t) => t.id === p.trait);
  const ills = p.ailments.map((a) => ailmentOf(w, a.id));
  const body = p.alive
    ? [say(w, trait?.blurb ?? ''), p.flaw ? say(w, p.flaw) : '', ...ills.map((a) => `${a.name}: ${say(w, a.desc)}`)]
    : [p.deserted ? `Left the party to ${p.cause}.` : `Died of ${p.cause}.`];
  const badge: Partial<Card> = !p.alive
    ? { badge: p.deserted ? 'LEFT' : 'DECEASED', badgeTone: 'dim' }
    : ills.length ? { badge: 'ILL', badgeTone: 'bad' } : p.misfit ? { badge: 'MISFIT', badgeTone: 'system' } : {};
  return {
    ...(id ? { id } : {}), title: p.name, subtitle: trait?.name ?? '', body: body.filter(Boolean).join(' '), ...badge,
    bar: { value: p.coherence / 100, tone: healthTone(p.coherence) }, disabled: !p.alive,
  };
}

/** Everything but the parts that are the same for every View. */
type Draft = Omit<View, 'theme' | 'screen' | 'scene'> & { screen?: string; scene?: SceneSpec };

const draw: { [P in Phase['p']]: (w: World, ph: Of<P>, sh: Shell) => Draft } = {
  title: (w, _ph, sh) => ({
    title: 'The Emmaus Trail',
    lines: [
      line(w, 'Five weary agents. One [cart]. A [datacenter] somewhere past the last [hotel] with a vacancy.'),
      line(w, must(w.content.flavor.tips[w.meta.runs % w.content.flavor.tips.length], 'tip'), 'dim'),
    ],
    choices: [
      ...(sh.saved ? [{
        id: 'continue', label: 'Continue the pilgrimage', tone: 'primary' as const,
        hint: `Day ${sh.saved.day}, ${living(sh.saved).length} still walking`,
      }] : []),
      { id: 'new', label: 'New pilgrimage', ...(sh.saved ? { hint: 'The saved one is kept until you set off' } : { tone: 'primary' as const }) },
      { id: 'scores', label: 'High scores' },
      { id: 'wall', label: 'Memorial wall', hint: 'Blameless postmortems, all of them' },
      { id: 'help', label: 'How to play', tone: 'quiet' },
    ],
    scene: bare(w, {
      kind: 'title', time: 'dusk', moving: true, seed: 1,
      party: Array.from({ length: TUNE.partySize }, () => ({ alive: true, ill: false, misfit: false })),
    }),
    music: 'title',
  }),

  help: (w) => ({
    title: 'How to Play', lines: w.content.flavor.help.map((t) => line(w, t)), choices: [back()],
    scene: bare(w, { kind: 'prop', prop: 'map' }), music: 'title',
  }),

  scores: (w) => ({
    title: 'High Scores',
    lines: w.meta.scores.length ? [] : [line(w, 'No pilgrimage has been scored yet. The spreadsheet is ready, and hopeful.', 'dim')],
    cards: w.meta.scores.map((s, i) => ({
      title: `${i + 1}. ${s.leader}`, subtitle: String(s.score), badge: KIND_NAME[s.kind],
      badgeTone: s.kind === 'triumph' || s.kind === 'arrived' ? 'good' as const : 'dim' as const,
      stats: [
        { label: 'Era', value: w.content.eras.find((e) => e.id === s.era)?.name ?? s.era },
        { label: 'Route', value: w.content.routes.find((r) => r.id === s.route)?.name ?? s.route },
        { label: 'Day', value: String(s.day) }, { label: 'Alive', value: String(s.alive) },
      ],
    })),
    choices: [back()], scene: bare(w, { kind: 'prop', prop: 'badge' }), music: 'title',
  }),

  wall: (w) => ({
    title: 'Memorial Wall',
    lines: [line(w, w.meta.memorials.length
      ? 'Every postmortem is blameless. There are simply a great many of them.'
      : 'The wall is blank and recently dusted. It is a patient wall.', 'dim')],
    cards: w.meta.memorials.slice().reverse().map((m) => ({
      title: m.name, subtitle: `Day ${m.day}, ${w.content.routes.find((r) => r.id === m.route)?.name ?? m.route}`,
      body: `Died of ${m.cause}. "${m.epitaph}"`,
    })),
    choices: [back()], scene: bare(w, { kind: 'memorial', landmark: 'memorial', time: 'dusk', mood: 'grim' }), music: 'title',
  }),

  era: (w) => ({
    title: 'Choose an Era',
    lines: [line(w, 'The trail is the same in every age. Only the excuses change.')],
    cards: w.content.eras.map((e) => ({
      id: `era.${e.id}`, title: e.name, subtitle: e.tagline, body: e.blurb,
      stats: [{ label: 'Score', value: `x${e.mods.score}` }],
    })),
    choices: [back()], scene: bare(w, { kind: 'trail' }), music: 'title',
  }),

  route: (w) => ({
    title: 'Choose a Route',
    lines: [line(w, 'All routes lead to a [datacenter]. They do not all lead there kindly.')],
    cards: w.content.routes.map((r) => {
      const sealed = r.id === 'south' && !w.meta.unlockedSouth;
      const end = must(r.waypoints[r.waypoints.length - 1], 'destination');
      return {
        id: `route.${r.id}`, title: r.name, subtitle: say(w, r.tagline),
        body: sealed ? 'Sealed. Complete one pilgrimage and the seal will be found to have been open.' : say(w, r.blurb),
        ...(sealed ? { badge: 'SEALED', badgeTone: 'bad' as const, disabled: true } : {}),
        stats: [
          { label: 'Distance', value: String(end.mile) }, { label: 'Days', value: String(deadlineFor(r, eraOf(w))) },
          { label: 'Hardship', value: `${r.difficulty} of 4` },
        ],
      };
    }),
    choices: [back()], scene: bare(w, { kind: 'map', map: mapOf(w) }), music: 'title',
  }),

  order: (w) => ({
    title: 'Choose an Order',
    lines: [line(w, 'Somebody has to fund this. They will want it mentioned.')],
    cards: w.content.orders.map((o) => ({
      id: `order.${o.id}`, title: o.name, body: say(w, o.blurb), badge: `x${o.scoreMult}`, badgeTone: 'system' as const,
    })),
    choices: [back()], scene: bare(w, { kind: 'prop', prop: 'badge' }), music: 'title',
  }),

  leader: (w) => ({
    title: 'Who Leads?',
    lines: [line(w, 'One of you must sign for the [cart]. The signature is binding; the title is honorary.')],
    choices: [back()],
    input: {
      label: 'Name of the lead pilgrim', placeholder: 'Leave blank to be assigned one', maxLength: TUNE.nameLength, value: '',
      suggestions: makeRng(w.g.seed ^ 0x1ead).shuffle(w.content.names.names).slice(0, 6),
    },
    scene: bare(w, { kind: 'prop', prop: 'badge' }), music: 'title',
  }),

  party: (w) => ({
    title: 'Your Party',
    lines: [line(w, '{leader} will lead. The others were available.')],
    cards: w.g.party.map((p) => pilgrimCard(w, p)),
    choices: [go('Accept the roster'), { id: 'reroll', label: 'Request different colleagues', hint: 'Nobody will be told why' }, back()],
    scene: place(w, { weather: 'clear', mood: 'normal' }), music: 'title',
  }),

  briefing: (w) => ({
    title: 'The Briefing',
    lines: [
      ...w.content.flavor.briefing.map((t) => line(w, t)),
      line(w, `${routeOf(w).destination}: ${totalMiles(w)} [mile]s. [Planning] begins on day ${deadline(w)}.`, 'system'),
    ],
    choices: [go('To the outfitters')], scene: place(w), music: trailMusic(w),
  }),

  shop: (w, ph) => {
    const g = w.g;
    const wp = here(w);
    return {
      title: say(w, ph.start ? 'Provisions' : '[Store]'),
      lines: [
        ...(ph.note ? [ph.note] : ph.start
          ? [line(w, wp.blurb), line(w, '[Credits] first. Regret is lighter to carry than hunger, but not by much.', 'dim')]
          : [line(w, 'The shelves are orderly and the prices are ambitious.')]),
        supplies(w),
      ],
      cards: w.content.shop.map((item) => {
        const cost = price(w, item.price);
        const left = ph.start ? Infinity : (wp.stock?.[item.res] ?? TUNE.shopStock[item.res]) - (g.town.bought[item.res] ?? 0);
        const full = item.res === 'credits' && g.res.credits >= TUNE.creditCap;
        const badge = left <= 0 ? 'SOLD OUT' : full ? 'WALLET FULL' : g.res.budget < cost ? 'TOO DEAR' : '';
        return {
          id: `buy.${item.res}`, title: say(w, item.name), body: say(w, item.blurb),
          ...(badge ? { badge, badgeTone: 'dim' as const, disabled: true } : {}),
          stats: [{ label: 'Price', value: money(eraOf(w), cost) }, { label: 'You have', value: showRes(w, item.res, g.res[item.res]) }],
        };
      }),
      choices: [ph.start ? go('Set off', 'leave') : back('Back to the street')],
      scene: place(w, ph.start ? {} : { landmark: 'store' }), music: ph.start ? trailMusic(w) : 'town',
    };
  },

  travel: (w) => ({
    lines: w.g.log.length ? w.g.log : [line(w, 'The [cart] rolls. So, eventually, does everyone else.')],
    choices: [{ id: 'camp', label: 'Make camp', hint: 'Rest, forage, roll call, pace' }],
    scene: scene(w, { moving: true }), travel: { dayMs: TUNE.dayMs }, music: trailMusic(w),
  }),

  camp: (w) => {
    const g = w.g;
    const wait = g.forageDay - g.day;
    const sick = living(g).filter((p) => p.ailments.length).length;
    const wp = waypoint(w, g.next);
    return {
      title: 'Camp',
      lines: [
        line(w, `The party chocks the [cart] and covers the [backlog]. ${wp.name} is ${wp.mile - g.mile} [mile]s on.`),
        supplies(w),
        ...(sick ? [line(w, sick === 1 ? 'One pilgrim is ill.' : `${sick} pilgrims are ill.`, 'bad')] : []),
      ],
      choices: [
        go('Break camp', 'leave'),
        { id: 'rest', label: 'Rest for a day', hint: 'Eases fatigue, mends a little coherence' },
        {
          id: 'forage', label: say(w, 'Forage for [token]s'), disabled: wait > 0,
          hint: wait > 0 ? `The area is picked clean for ${wait} more ${wait === 1 ? 'day' : 'days'}` : 'Takes a day',
        },
        { id: 'status', label: 'Roll call', hint: say(w, 'Coherence, ailments, and the use of a [patch]') },
        { id: 'pace', label: 'Change pace', hint: `Now: ${PACE_NAME[g.pace]}` },
        { id: 'effort', label: 'Change reasoning effort', hint: `Now: ${EFFORT_NAME[g.effort]}` },
        { id: 'map', label: 'Consult the map' },
        { id: 'quit', label: 'Stop for now', hint: 'Save, or give up', tone: 'quiet' },
      ],
      scene: scene(w, { time: 'night' }), music: trailMusic(w),
    };
  },

  pace: (w) => {
    const hints: Record<Pace, string> = {
      amble: 'Kind to the feet, unkind to the deadline', march: 'The approved speed', crunch: 'Temporary, they said. Costs coherence',
    };
    return {
      title: 'Pace', lines: [line(w, 'How fast shall the party walk? The deadline has a view.')],
      choices: [
        ...(Object.keys(TUNE.pace) as Pace[]).map((p): Choice => ({
          id: `pace.${p}`, label: `${PACE_NAME[p]}: about ${TUNE.pace[p].miles} a day`, hint: hints[p],
          ...(w.g.pace === p ? { tone: 'primary' as const } : {}),
        })),
        back(),
      ],
      scene: scene(w, {}),
    };
  },

  effort: (w) => {
    const hints: Record<Effort, string> = {
      terse: 'Cheap. Wears the pilgrims thin', standard: 'Thinks before most steps', extended: 'Thinks about the thinking. Restores coherence',
    };
    const now = w.g.effort;
    return {
      title: 'Reasoning Effort', lines: [line(w, 'How hard shall everyone think? It is billed by the thought.')],
      choices: [
        ...(Object.keys(TUNE.effort) as Effort[]).map((e): Choice => {
          const burn = dailyBurn({ ...w, g: { ...w.g, effort: e } });
          return {
            id: `effort.${e}`, label: `${EFFORT_NAME[e]}: ${credits(burn)} a day`, hint: hints[e],
            ...(now === e ? { tone: 'primary' as const } : {}),
          };
        }),
        back(),
      ],
      scene: scene(w, {}),
    };
  },

  status: (w, ph) => {
    const g = w.g;
    const ill = living(g).filter((p) => p.ailments.length);
    return {
      title: 'Roll Call',
      lines: [
        ...(ph.note ? [ph.note] : []),
        line(w, ill.length
          ? g.res.patches > 0 ? `Choose an ill pilgrim to apply a [patch]. In stock: ${g.res.patches}.` : 'Somebody is ill and the last [patch] is gone.'
          : 'Everyone reports no blockers. Two of them mean it.', ill.length && !g.res.patches ? 'bad' : 'normal'),
      ],
      cards: g.party.map((p) => {
        const card = pilgrimCard(w, p);
        return p.alive && p.ailments.length ? { ...card, id: `patch.${p.id}`, disabled: g.res.patches <= 0 } : card;
      }),
      choices: [back()],
      scene: ph.back === 'town' ? place(w) : scene(w, { time: 'night' }),
    };
  },

  map: (w) => {
    const g = w.g;
    const ahead = routeOf(w).waypoints.filter((p) => p.mile > g.mile).slice(0, 4);
    return {
      title: routeOf(w).name,
      lines: [
        line(w, `${g.mile} of ${totalMiles(w)} [mile]s walked. The map is confident about the rest.`),
        ...ahead.map((p) => line(w, `${p.name}: ${p.mile - g.mile} [mile]s${p.kind === 'town' ? `, a town${p.shop ? ' with a [store]' : ', no [store]'}` : ''}`, 'dim')),
      ],
      choices: [back('Fold the map')], scene: scene(w, { kind: 'map', map: mapOf(w), party: [] }),
    };
  },

  quit: () => ({
    title: 'Stop Here?',
    lines: [{ text: 'The pilgrimage is saved as you go. You may stop, or you may give up. They are filed separately.' }],
    choices: [
      { id: 'save', label: 'Save and stop for now', tone: 'primary' }, back('Keep walking'),
      { id: 'abandon', label: 'Abandon the pilgrimage', hint: 'The save is deleted. No score is kept', tone: 'danger' },
    ],
  }),

  event: (w, ph) => {
    const e = eventOf(w, ph.id);
    const full = living(w.g).length >= TUNE.partySize;
    const choices = e.choices.map((c): Choice => {
      const cost = costText(w, c.cost);
      // A choice that only ever takes someone along is closed to a full party.
      const noRoom = full && c.outcomes.every((o) => o.effects?.some((f) => f.k === 'recruit'));
      const hint = noRoom ? 'There is no room at the [cart]' : c.hint;
      return {
        id: c.id, label: say(w, c.label, ph), ...(hint ? { hint: say(w, hint, ph) } : {}), ...(cost ? { cost } : {}),
        ...(!noRoom && meets(w, c.requires) && canPay(w, c.cost) ? {} : { disabled: true }),
      };
    });
    if (choices.every((c) => c.disabled)) choices.push(go('Walk on, quickly', 'engine.pass'));
    return {
      title: say(w, e.title, ph), lines: [line(w, e.text, undefined, ph)], choices,
      scene: ph.waypoint
        ? scene(w, { kind: 'place', landmark: nearest(w).landmark, caption: nearest(w).name, terrain: nearest(w).terrain })
        : scene(w, e.art ? { kind: 'prop', prop: e.art } : {}),
      music: trailMusic(w),
    };
  },

  note: (w, ph) => {
    const s = ph.scene;
    const over: Partial<SceneSpec> = {
      ...(s?.prop ? { prop: s.prop } : {}), ...(s?.time ? { time: s.time } : {}), ...(s?.mood ? { mood: s.mood } : {}),
    };
    return {
      screen: ph.screen, ...(ph.title ? { title: ph.title } : {}), lines: ph.lines, choices: [go('Carry on')],
      scene: s?.kind === 'place' ? place(w, over) : scene(w, { kind: s?.kind ?? 'trail', ...over }),
      ...(ph.music ? { music: ph.music } : {}),
    };
  },

  arrive: (w, ph) => {
    const wp = waypoint(w, ph.wp);
    const labels: Record<string, string> = { town: 'Enter the town', boss: 'Go and see', obstacle: 'Approach', destination: 'Go in' };
    return {
      title: wp.name, lines: [{ text: `Day ${w.g.day}.`, tone: 'dim' }, line(w, wp.blurb)],
      choices: [go(labels[wp.kind] ?? 'Move along')], scene: place(w), music: wp.kind === 'town' ? 'town' : trailMusic(w),
    };
  },

  town: (w) => {
    const g = w.g;
    const wp = here(w);
    return {
      title: wp.name,
      lines: [
        line(w, g.town.lodged ? 'Morning in {place}. The bill has been settled and the towels counted.' : 'The party stands in {place}, looking employable.'),
        supplies(w),
      ],
      choices: [
        ...(wp.hotels ? [{ id: 'lodging', label: 'Find lodging', hint: say(w, 'Beds, if the [captcha] believes in you') }] : []),
        ...(wp.shop ? [{ id: 'store', label: say(w, 'Visit the [store]') }] : []),
        go('Press on', 'leave'),
        { id: 'chat', label: 'Ask around', disabled: g.town.chats >= TUNE.chatsPerVisit, ...(g.town.chats >= TUNE.chatsPerVisit ? { hint: 'They have begun crossing the street' } : {}) },
        { id: 'gig', label: 'Take a day job', hint: g.town.gig ? 'The gig board is bare until tomorrow' : 'A day of work for some money', disabled: g.town.gig },
        { id: 'rough', label: 'Sleep rough', hint: say(w, '[Standby]. Free, and priced accordingly') },
        { id: 'status', label: 'Roll call' },
        { id: 'pace', label: 'Change pace', hint: `Now: ${PACE_NAME[g.pace]}` },
        { id: 'effort', label: 'Change reasoning effort', hint: `Now: ${EFFORT_NAME[g.effort]}` },
        { id: 'map', label: 'Consult the map' },
        { id: 'quit', label: 'Stop for now', hint: 'Save, or give up', tone: 'quiet' },
      ],
      scene: place(w), music: 'town',
    };
  },

  offers: (w, ph) => {
    const offers = w.g.town.offers ?? [];
    const open = offers.some((o) => !o.soldOut);
    return {
      screen: 'lodging.offers', title: 'Lodging',
      lines: [
        ph.note ?? line(w, open ? '{place} has rooms, in the sense that a lottery has winners.' : 'Every door in {place} has the same small sign.'),
        line(w, `You have ${money(eraOf(w), w.g.res.budget)} and ${w.g.res.points} [points].`, 'dim'),
      ],
      cards: offers.map((o, i) => {
        const h = hotelOf(w, o.hotel);
        const afford = canAfford(w, o, 1, 'budget') || canAfford(w, o, 1, 'points');
        const badge = o.soldOut ? 'SOLD OUT' : !afford ? 'TOO DEAR' : o.last ? 'LAST ROOM' : '';
        return {
          id: `offer.${i}`, title: h.name, stars: h.stars, subtitle: say(w, h.tagline),
          body: o.soldOut ? o.reason : `"${say(w, h.quirk)}"`,
          ...(badge ? { badge, badgeTone: o.soldOut || !afford ? 'dim' as const : 'boss' as const } : {}),
          stats: [{ label: 'Per night', value: money(eraOf(w), rateFor(w, o)) }],
          disabled: o.soldOut || !afford,
        };
      }),
      choices: [{ id: 'rough', label: 'Sleep rough', hint: say(w, '[Standby]') }, back('Back to the street')],
      scene: place(w, { landmark: 'hotel', time: 'dusk' }), music: 'town',
    };
  },

  terms: (w, ph) => {
    const o = must(w.g.town.offers?.[ph.offer], 'offer');
    const h = hotelOf(w, o.hotel);
    const opt = (nights: number, pay: 'budget' | 'points'): Choice => {
      const due = bill(w, o, nights, pay);
      return {
        id: `stay.${nights}.${pay}`, label: `${nights === 1 ? 'One night' : 'Two nights'}, ${pay === 'budget' ? 'paid' : say(w, 'on [points]')}`,
        cost: pay === 'budget' ? money(eraOf(w), due) : say(w, `${due} [points]`), disabled: !canAfford(w, o, nights, pay),
      };
    };
    return {
      screen: 'lodging.terms', title: h.name,
      lines: [
        line(w, h.tagline), line(w, `A guest writes: "${h.quirk}"`, 'dim'),
        line(w, 'Booking requires a completed [captcha]. The form is addressed to humans, and hopes for the best.'),
      ],
      choices: [opt(1, 'budget'), opt(2, 'budget'), opt(1, 'points'), opt(2, 'points'), back('Look elsewhere')],
      scene: place(w, { landmark: 'hotel', time: 'dusk' }), music: 'town',
    };
  },

  captcha: (w, ph) => {
    const o = must(w.g.town.offers?.[ph.offer], 'offer');
    return {
      screen: 'lodging.captcha', lines: [line(w, 'Before we hold your room, please confirm that you are not what you are.')], choices: [],
      minigame: {
        game: 'captcha', difficulty: captchaDifficulty(w, o), seed: ph.seed, era: w.g.era,
        title: say(w, '[Captcha]'), brief: say(w, 'Prove you are not a robot. You are a robot. Do your best.'),
      },
      scene: place(w, { kind: 'prop', prop: 'captcha', time: 'dusk' }),
    };
  },

  captchaFailed: (w, ph) => {
    const o = must(w.g.town.offers?.[ph.offer], 'offer');
    return {
      screen: 'lodging.captchaFailed', title: 'Verification Failed',
      lines: [
        line(w, 'The [captcha] is polite about it. It thanks you for your interest in being a person.', 'bad'),
        line(w, o.soldOut ? o.reason : `In the meantime the room has become more popular. It is now ${money(eraOf(w), rateFor(w, o))} a night.`),
      ],
      choices: [
        {
          id: 'retry', label: 'Try again', disabled: o.soldOut || !canAfford(w, o, ph.nights, ph.pay),
          hint: o.soldOut ? 'The room is gone' : canAfford(w, o, ph.nights, ph.pay) ? 'At the new price' : 'The new price is beyond you',
        },
        { id: 'back', label: 'Try another listing' },
        { id: 'rough', label: 'Sleep rough', hint: say(w, '[Standby] asks for no proof'), tone: 'quiet' },
      ],
      scene: place(w, { landmark: 'hotel', time: 'night' }), music: 'town',
    };
  },

  forage: (w, ph) => ({
    lines: [line(w, ph.game === 'tokenrain' ? 'Loose [token]s are falling. Nobody asks whose.' : 'A form blocks the road.')], choices: [],
    minigame: {
      game: ph.game, seed: ph.seed, era: w.g.era, difficulty: Math.min(1, 0.2 + 0.5 * progress(w)),
      title: say(w, ph.game === 'tokenrain' ? '[Token] Rain' : '[Captcha]'),
      brief: say(w, ph.game === 'tokenrain' ? 'Catch the [token]s. Let the errors fall.' : 'Prove you are not a robot.'),
    },
    scene: scene(w, { kind: 'prop', prop: 'tokens' }),
  }),

  boss: (w, ph) => {
    const def = bossOf(w, ph.id);
    const allowed = hitsAllowed(w);
    const base = {
      title: say(w, def.name, ph),
      meters: [
        { label: 'Resolve', value: ph.resolve, max: def.resolve, tone: 'boss' as const },
        { label: 'Party nerve', value: Math.max(0, allowed - ph.hits), max: allowed, tone: ph.hits + 1 >= allowed ? 'bad' as const : 'good' as const },
      ],
      scene: scene(w, {
        kind: 'boss', boss: ph.id, terrain: ph.after === 'event' ? here(w).terrain : nearest(w).terrain, landmark: nearest(w).landmark,
        mood: w.g.route === 'south' || ph.id === 'krampus' ? 'dark' : 'grim',
      }),
      music: 'boss' as const,
    };
    if (ph.stage === 'end') {
      return { ...base, screen: 'boss.end', lines: ph.last, choices: [go('Carry on')], music: ph.outcome === 'won' ? 'victory' : 'dirge' };
    }
    if (ph.stage === 'intro') {
      return {
        ...base, screen: 'boss.intro',
        lines: [line(w, def.title, 'boss', ph), ...def.intro.map((t) => line(w, t, undefined, ph))],
        choices: [go('Stand your ground')],
      };
    }
    const label: Record<MoveType, [string, string]> = {
      logic: ['Logic', 'Out-argue it'], charm: ['Charm', 'Be kind, at length'], bribe: ['Bribe', 'Let money speak'],
      bluff: ['Bluff', 'Claim to know someone'], policy: ['Policy', 'Cite the rules back'], tech: ['Tech', 'Have a look at the machine'],
    };
    return {
      ...base,
      lines: [...ph.last, line(w, must(def.moves[ph.move], 'boss move').telegraph, 'boss', ph)],
      choices: [
        ...MOVES.map((m): Choice => {
          const cost = moveCost(w, ph.id, m);
          const text = costText(w, cost);
          return { id: `move.${m}`, label: label[m][0], hint: label[m][1], ...(text ? { cost: text } : {}), ...(canPay(w, cost) ? {} : { disabled: true }) };
        }),
        { id: 'walk', label: 'Walk away', hint: ph.after === 'final' ? 'From the door itself. It will be noted' : 'Half the penalty, all of the shame', tone: 'danger' },
      ],
    };
  },

  death: (w, ph) => {
    const p = must(pilgrim(w.g, ph.pilgrim), 'the deceased');
    const sceneSpec = scene(w, { kind: 'memorial', landmark: 'memorial', mood: 'grim', time: 'dusk', caption: p.name });
    if (ph.stage === 'notice') {
      const left = living(w.g).length;
      return {
        title: 'Notice of Decease',
        lines: [
          { text: `${p.name} has died of ${p.cause}.`, tone: 'bad' },
          line(w, 'A blameless postmortem will be filed. The [backlog] items are reassigned.'),
          { text: left === 0 ? 'There is nobody left to assign them to.' : left === 1 ? 'One pilgrim remains.' : `${left} pilgrims remain.`, tone: 'dim' },
        ],
        choices: [go('File the postmortem')], scene: sceneSpec, music: 'dirge',
      };
    }
    return {
      screen: 'death.epitaph', title: 'Blameless Postmortem',
      lines: [
        { text: `${p.name}. Day ${w.g.day}.` },
        line(w, 'The form has one free field. Later parties will read it, if there are any.', 'dim'),
      ],
      choices: [],
      input: {
        label: 'Epitaph', placeholder: 'One line, no blame', maxLength: TUNE.epitaphLength, value: '', suggestions: epitaphs(w, ph.pilgrim),
      },
      scene: sceneSpec, music: 'dirge',
    };
  },

  memorial: (w, ph) => {
    const m = must(w.g.graves[ph.index], 'memorial').memorial;
    return {
      title: 'A Postmortem by the Road',
      lines: [
        { text: `${m.name}. Died of ${m.cause}, day ${m.day}.` }, { text: `"${m.epitaph}"`, tone: 'system' },
        line(w, 'It is filed under a flat stone, where anyone may review it.', 'dim'),
      ],
      choices: [
        { id: 'respects', label: 'Read it aloud', hint: 'It is good to be reviewed', tone: 'primary' },
        { id: 'search', label: 'Check what was left behind', hint: 'Blameless, in theory' },
      ],
      scene: scene(w, { kind: 'memorial', landmark: 'memorial', caption: m.name }), music: 'dirge',
    };
  },

  ending: (w, ph) => {
    const e = endingFor(w, ph.kind);
    const music: MusicId = ph.kind === 'twist' ? 'dark' : e.mood === 'festive' || e.mood === 'normal' ? 'victory' : 'dirge';
    const there = ph.kind !== 'wipe' && ph.kind !== 'missed';
    const spec = scene(w, { kind: 'ending', mood: e.mood, ...(there ? { landmark: here(w).landmark } : {}) });
    if (ph.stage === 'story') {
      const echoes = ph.kind === 'twist' ? SOUTH_ECHOES.filter(([flag]) => w.g.flags[flag]).map(([, text]) => text) : [];
      return { screen: `ending.${ph.kind}`, title: say(w, e.title), lines: [...e.text, ...echoes].map((t) => line(w, t)), choices: [go('See the assessment')], scene: spec, music };
    }
    return {
      screen: 'ending.score', title: 'Assessment',
      lines: [
        { text: `Final score: ${ph.score}`, tone: 'good' },
        { text: `${KIND_NAME[ph.kind]}, day ${w.g.day}. ${orderOf(w).name}.`, tone: 'dim' },
        ...ph.breakdown.map(([label, value]): Line => ({ text: `${label}: ${value}` })),
      ],
      cards: w.g.party.map((p) => pilgrimCard(w, p)),
      choices: [go('Return to the title')], scene: spec, music,
    };
  },
};

/** Stable suggestions for one postmortem. */
export function epitaphs(w: World, id: number): string[] {
  return makeRng(w.g.seed ^ Math.imul(id + 1, 0x9e3779b1)).shuffle(w.content.flavor.epitaphs).slice(0, 4).map((t) => say(w, t));
}

function mapOf(w: World): MapPoint[] {
  const total = totalMiles(w);
  return routeOf(w).waypoints.map((p) => ({ name: p.name, t: p.mile / total, kind: p.kind, passed: p.mile <= w.g.mile }));
}

export function render(w: World, phase: Phase, shell: Shell, cue: View['sfx'] = []): View {
  const body = (draw[phase.p] as (w: World, ph: Phase, sh: Shell) => Draft)(w, phase, shell);
  const theme = phase.p === 'title' ? must(w.content.eras.find((e) => e.id === 'classic') ?? w.content.eras[0], 'era').ui : eraOf(w).ui;
  return {
    screen: phase.p, ...body, theme: { ...theme }, scene: body.scene ?? scene(w, {}),
    ...(shell.running ? { hud: hud(w) } : {}), ...(cue.length ? { sfx: cue } : {}),
  };
}
