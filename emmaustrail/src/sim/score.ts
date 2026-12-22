// How a pilgrimage is judged, and what is remembered of it.
import type { EndingDef, EndingKind } from '../core/types.ts';
import { living } from './state.ts';
import type { Meta, ScoreEntry } from './state.ts';
import { TUNE } from './tuning.ts';
import { deadline, eraOf, leader, must, orderOf, routeOf } from './world.ts';
import type { World } from './world.ts';

/** Which ending an arrival earns. `beaten` = the party talked its way past whoever guards the door. */
export function arrivalKind(w: World, beaten: boolean): EndingKind {
  if (w.g.route === 'south') return 'twist';
  if (!beaten || w.g.day > deadline(w)) return 'late';
  return living(w.g).length >= 4 ? 'triumph' : 'arrived';
}

export function endingFor(w: World, kind: EndingKind): EndingDef {
  const all = w.content.endings.filter((e) => e.kind === kind);
  return must(all.find((e) => e.route === w.g.route) ?? all.find((e) => !e.route) ?? all[0], `ending ${kind}`);
}

const round1 = (n: number): string => String(Math.round(n * 100) / 100);

export function tally(w: World, kind: EndingKind): { score: number; breakdown: [string, string][] } {
  const g = w.g;
  const s = TUNE.score;
  const crew = living(g);
  const reached = kind !== 'wipe' && kind !== 'missed';
  const mean = crew.reduce((sum, p) => sum + p.coherence, 0) / Math.max(1, crew.length);
  const early = reached ? Math.max(0, deadline(w) - g.day) : 0;
  const parts: [string, number][] = [
    ['Distance walked', g.mile * s.mile],
    ['Pilgrims present', crew.length * s.survivor],
    ['Average coherence', mean * s.coherence],
    // A dead party's wallet is not an achievement.
    ['Supplies returned', crew.length
      ? g.res.budget * s.budget + g.res.credits * s.credits + g.res.points * s.points + (g.res.patches + g.res.spares) * s.item
      : 0],
    ['Confrontations won', g.stats.bossesBeaten * s.boss],
    ['Days in hand', early * s.dayEarly],
  ];
  const base = parts.reduce((sum, [, n]) => sum + Math.round(n), 0);
  const route = 1 + s.routeStep * (routeOf(w).difficulty - 1);
  const mults: [string, number][] = [
    [orderOf(w).name, orderOf(w).scoreMult],
    [`${eraOf(w).name} era`, eraOf(w).mods.score],
    [routeOf(w).name, route],
    ['Manner of arrival', s.ending[kind]],
  ];
  return {
    score: Math.max(0, Math.round(mults.reduce((n, [, m]) => n * m, base))),
    breakdown: [
      ...parts.map(([label, n]): [string, string] => [label, String(Math.round(n))]),
      ...mults.map(([label, n]): [string, string] => [label, `x${round1(n)}`]),
    ],
  };
}

export function recordRun(w: World, kind: EndingKind, score: number): void {
  const g = w.g;
  const meta: Meta = w.meta;
  const entry: ScoreEntry = {
    score, leader: (g.party[0] ?? leader(g))?.name ?? 'Nobody', era: g.era, route: g.route, order: g.order, kind,
    day: g.day, alive: living(g).length,
  };
  meta.runs++;
  meta.scores = [...meta.scores, entry].sort((a, b) => b.score - a.score).slice(0, TUNE.maxScores);
  if (kind !== 'wipe' && kind !== 'missed') meta.unlockedSouth = true;
}
