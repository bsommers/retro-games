// The passing of days: upkeep, ailments, weather, walking, and what turns up on the road.
import type { AilmentDef, EventDef, Line, Weather } from '../core/types.ts';
import { addFatigue, addHealth, addMorale, addRes, afflict, cure } from './effects.ts';
import { hasTrait, living } from './state.ts';
import type { Phase, Pilgrim } from './state.ts';
import { TUNE } from './tuning.ts';
import { ailmentOf, dailyBurn, eraOf, here, line, pickWho, routeOf, say, waypoint } from './world.ts';
import type { World } from './world.ts';

export type Mode = 'travel' | 'rest' | 'rough' | 'hotel' | 'idle';

export interface Day { lines: Line[]; /** The wallet ran dry today, after at least one fed day. */ ranDry: boolean }

function riskOf(w: World, def: AilmentDef, mode: Mode, stars: number): number {
  const g = w.g;
  const r = def.risk ?? {};
  const terrain = here(w).terrain;
  let k = def.weight;
  if (g.starving > 0) k *= r.noCredits ?? 1;
  if (g.fatigue > TUNE.exhaustedAt) k *= r.exhausted ?? 1;
  if (g.weather === 'snow' || terrain === 'snow' || terrain === 'ice') k *= r.cold ?? 1;
  if (g.weather === 'heat' || (terrain === 'desert' && g.weather === 'clear')) k *= r.heat ?? 1;
  if (g.weather === 'rain' || g.weather === 'storm' || terrain === 'swamp') k *= r.wet ?? 1;
  if (mode === 'rough' || (mode === 'hotel' && stars <= 2)) k *= r.badLodging ?? 1;
  if (mode === 'travel' && g.pace === 'crunch') k *= r.crunch ?? 1;
  return k;
}

/** How hard an empty wallet bites on this road, from 0 to the usual 1. */
const starveHarm = (w: World): number => routeOf(w).mercy?.harm ?? 1;

function ailmentChance(w: World, mode: Mode, stars: number): number {
  const g = w.g;
  let k = TUNE.ailmentChance * eraOf(w).mods.risk * TUNE.effort[g.effort].risk;
  if (g.starving > 0) k *= 1 + (TUNE.starveRisk - 1) * starveHarm(w);
  if (g.fatigue > TUNE.exhaustedAt) k *= TUNE.exhaustedRisk;
  if (g.morale < TUNE.lowMorale) k *= TUNE.lowMoraleRisk;
  if (g.weather !== 'clear' && g.weather !== 'aurora') k *= TUNE.badWeatherRisk;
  if (mode === 'travel') k *= TUNE.paceRisk[g.pace];
  else if (mode === 'rough' || (mode === 'hotel' && stars <= 2)) k *= TUNE.badLodgingRisk;
  else k *= TUNE.restRisk;
  return Math.min(TUNE.maxAilmentChance, k);
}

/** The one place where a day passes. */
export function upkeep(w: World, mode: Mode, stars = 0): Day {
  const g = w.g;
  const lines: Line[] = [];
  g.day++;

  // The wallet.
  const burn = Math.round(dailyBurn(w) * (mode === 'travel' ? 1 : TUNE.idleBurn));
  const had = Math.min(g.res.credits, burn);
  addRes(w, 'credits', -had);
  g.stats.tokensBurned += had;
  const short = burn > 0 ? 1 - had / burn : 0;
  if (short > 0) {
    g.starving++;
    g.stats.starvedDays++;
  } else g.starving = 0;

  // Coherence and the ailments already caught.
  const effort = TUNE.effort[g.effort];
  const chaplain = hasTrait(w.g, 'chaplain') ? 1 : 0;
  for (const p of living(g)) {
    let change = effort.health - Math.ceil(short * TUNE.starveDamage * starveHarm(w));
    if (mode === 'travel') change += TUNE.pace[g.pace].health;
    if (mode === 'rest') change += TUNE.campHeal;
    if (mode === 'hotel') change += TUNE.hotelHealBase + TUNE.hotelHealPerStar * stars;
    if (g.fatigue >= TUNE.spentAt) change -= TUNE.spentDamage;
    if (!p.ailments.length && short === 0 && g.fatigue <= TUNE.exhaustedAt) change += TUNE.wellHeal;
    for (const a of p.ailments) change -= Math.max(1, Math.round(ailmentOf(w, a.id).dailyDamage * TUNE.ailmentHarm) - chaplain);
    addHealth(w, p, change);
    for (const a of p.ailments) a.days--;
    for (const a of p.ailments.filter((x) => x.days <= 0)) lines.push(...cure(w, p, a.id));
    if (mode === 'hotel' && p.ailments.length && w.rng.chance(TUNE.hotelCure[stars] ?? 0)) {
      lines.push(...cure(w, p, p.ailments[0]?.id));
    }
  }

  // Contagion, then new complaints.
  for (const p of living(g)) {
    for (const a of p.ailments.slice()) {
      if (!w.rng.chance(ailmentOf(w, a.id).contagion)) continue;
      const well = living(g).filter((q) => q !== p && !q.ailments.some((x) => x.id === a.id));
      if (well.length) push(lines, afflict(w, w.rng.pick(well), a.id));
    }
  }
  const chance = ailmentChance(w, mode, stars);
  for (const p of living(g)) if (w.rng.chance(chance)) push(lines, catchSomething(w, p, mode, stars));

  // Legs and spirits.
  if (mode === 'travel') addFatigue(w, TUNE.pace[g.pace].fatigue + TUNE.weatherFatigue[g.weather]);
  if (mode === 'rest') addFatigue(w, -TUNE.campRest);
  if (mode === 'rough') addFatigue(w, -TUNE.roughRest);
  if (mode === 'idle') addFatigue(w, -TUNE.idleRest);
  if (mode === 'hotel') addFatigue(w, -(TUNE.hotelRestBase + TUNE.hotelRestPerStar * stars));
  if (short > 0) addMorale(w, TUNE.starveMorale);
  else if (g.fatigue > TUNE.exhaustedAt) addMorale(w, TUNE.tiredMorale);
  if (mode === 'travel') addMorale(w, TUNE.travelMorale);
  if (mode === 'rough') addMorale(w, TUNE.roughMorale);
  if (mode === 'hotel') addMorale(w, TUNE.hotelMoralePerStar * stars);
  if (mode === 'rest') addMorale(w, TUNE.restMorale);

  if (short > 0 && living(g).length) {
    w.cue.push('alert');
    lines.push(line(w, 'The wallet is empty. The party sips from an unsecured public endpoint and calls it lunch.', 'bad'));
  }
  return { lines, ranDry: g.starving === 1 };
}

function push(lines: Line[], l: Line | null): void {
  if (l) lines.push(l);
}

function catchSomething(w: World, p: Pilgrim, mode: Mode, stars: number): Line | null {
  return afflict(w, p, w.rng.weighted(w.content.ailments, (a) => riskOf(w, a, mode, stars)).id);
}

export function rollWeather(w: World): Weather {
  const odds = Object.entries(routeOf(w).weather) as [Weather, number][];
  return odds.length ? w.rng.weighted(odds, ([, n]) => n)[0] : 'clear';
}

export function milesToday(w: World): number {
  const g = w.g;
  const crew = living(g);
  const mean = crew.reduce((s, p) => s + p.coherence, 0) / Math.max(1, crew.length) / 100;
  const miles = TUNE.pace[g.pace].miles * TUNE.terrainSpeed[here(w).terrain] * TUNE.weatherSpeed[g.weather]
    * eraOf(w).mods.speed * (hasTrait(g, 'navigator') ? TUNE.navigator : 1) * (0.7 + 0.3 * mean);
  return Math.max(1, Math.round(miles));
}

export function pushLog(w: World, lines: Line[]): void {
  w.g.log = [...w.g.log, ...lines].slice(-TUNE.logLines);
}

/** Stop standing in waypoint `i` and face the next one. */
export function depart(w: World, i: number): void {
  w.g.at = -1;
  w.g.next = i + 1;
}

/** Walk for a day. Returns whatever interrupts the walk, in order; the flow puts any deaths first. */
export function travelDay(w: World): Phase[] {
  const g = w.g;
  if (w.rng.chance(TUNE.weatherChange)) g.weather = rollWeather(w);
  const target = waypoint(w, g.next).mile;
  const from = g.mile;
  g.mile = Math.min(target, g.mile + milesToday(w));

  const flavor = w.content.flavor;
  const pool = w.rng.chance(0.3) ? flavor.weather[g.weather] : flavor.travel;
  const text = say(w, w.rng.pick(pool), pickWho(w));
  const day = upkeep(w, 'travel');
  w.cue.unshift('step');
  pushLog(w, [{ text: `Day ${g.day}. ${text}` }, ...day.lines]);

  const queue: Phase[] = [];
  if (day.ranDry) {
    queue.push({
      p: 'note', screen: 'wallet.empty', title: 'The Wallet Is Empty', sfx: ['alert'],
      lines: [
        line(w, 'The last [token] is spent. {leader} turns the wallet upside down, in case it was a display issue.', 'bad'),
        line(w, 'Until it is refilled the pilgrims will drink from unsecured public endpoints. Digital dysentery is spread this way, and it is not a metaphor.'),
        ...(routeOf(w).mercy ? [line(w, routeOf(w).mercy!.note, 'good')] : []),
        line(w, 'Camp and forage, or reach a [store].', 'dim'),
      ],
      scene: { kind: 'prop', prop: 'tokens', mood: 'grim' },
    });
  }
  const grave = g.graves.findIndex((x) => !x.found && x.memorial.mile > from && x.memorial.mile <= g.mile);
  if (grave >= 0) {
    g.graves[grave]!.found = true;
    queue.push({ p: 'memorial', index: grave });
  }
  if (g.mile >= target) {
    g.at = g.next;
    g.town = { lodged: false, gig: false, chats: 0, offers: null, bought: {} };
    queue.push({ p: 'arrive', wp: g.next });
  } else if (w.rng.chance(TUNE.eventChance)) {
    const event = pickEvent(w);
    if (event) {
      g.recent = [...g.recent, event.id].slice(-TUNE.eventMemory);
      if (event.when?.once) g.flags[`once.${event.id}`] = 1;
      g.stats.events++;
      queue.push({ p: 'event', id: event.id, ...pickWho(w), waypoint: false });
    }
  }
  return queue;
}

export function eligible(w: World, e: EventDef): boolean {
  const g = w.g;
  const c = e.when;
  if (g.recent.includes(e.id)) return false;
  if (!c) return true;
  const n = living(g).length;
  return !(
    (c.routes && !c.routes.includes(g.route)) || (c.eras && !c.eras.includes(g.era))
    || (c.terrains && !c.terrains.includes(here(w).terrain)) || (c.weather && !c.weather.includes(g.weather))
    || (c.minDay !== undefined && g.day < c.minDay) || (c.maxDay !== undefined && g.day > c.maxDay)
    || (c.creditsBelow !== undefined && g.res.credits > c.creditsBelow)
    || (c.moraleBelow !== undefined && g.morale > c.moraleBelow)
    || (c.minParty !== undefined && n < c.minParty) || (c.maxParty !== undefined && n > c.maxParty)
    || (c.flag && !g.flags[c.flag]) || (c.notFlag && g.flags[c.notFlag])
    || (c.once && g.flags[`once.${e.id}`])
  );
}

function pickEvent(w: World): EventDef | undefined {
  const pool = w.content.events.filter((e) => eligible(w, e));
  return pool.length ? w.rng.weighted(pool, (e) => e.weight) : undefined;
}
