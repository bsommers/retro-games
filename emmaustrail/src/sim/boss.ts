// Confrontations: the boss telegraphs, the party answers, somebody gives way.
import type { BossId, Effect, Line, MoveType } from '../core/types.ts';
import { addRes, applyEffects, canPay } from './effects.ts';
import { hasTrait } from './state.ts';
import type { BossAfter, Phase } from './state.ts';
import { TUNE } from './tuning.ts';
import { bossOf, eraOf, line, must, pickWho, pilgrim } from './world.ts';
import type { World } from './world.ts';

export type BossPhase = Extract<Phase, { p: 'boss' }>;

export const MOVES: readonly MoveType[] = ['logic', 'charm', 'bribe', 'bluff', 'policy', 'tech'];

export function hitsAllowed(w: World): number {
  return TUNE.bossHits + (hasTrait(w.g, 'skeptic') ? 1 : 0);
}

export function moveCost(w: World, id: BossId, move: MoveType): { budget?: number; credits?: number } {
  if (move === 'tech') return { credits: TUNE.bossTechCredits };
  if (move !== 'bribe') return {};
  const half = hasTrait(w.g, 'negotiator') ? TUNE.negotiatorBribe : 1;
  return { budget: Math.max(1, Math.round(bossOf(w, id).resolve * TUNE.bossBribePerResolve * eraOf(w).mods.price * half)) };
}

function nextMove(w: World, id: BossId, last: number): number {
  const all = bossOf(w, id).moves.map((_, i) => i);
  const fresh = all.filter((i) => i !== last);
  return w.rng.pick(fresh.length ? fresh : all);
}

export function startBoss(w: World, id: BossId, after: BossAfter, booking?: BossPhase['booking']): BossPhase {
  return {
    p: 'boss', id, resolve: bossOf(w, id).resolve, hits: 0, round: 1, move: nextMove(w, id, -1), ...pickWho(w),
    stage: 'intro', last: [], after, ...(booking ? { booking } : {}),
  };
}

/** Half of a penalty, for a party that walks away. */
function halved(effects: readonly Effect[]): Effect[] {
  return effects.flatMap((e): Effect[] => {
    if (!('n' in e)) return e.k === 'ail' || e.k === 'kill' ? [] : [e];
    const n = Math.trunc(e.n / 2);
    return n ? [{ ...e, n }] : [];
  });
}

function finish(w: World, b: BossPhase, last: Line[], outcome: 'won' | 'lost' | 'fled'): BossPhase {
  const def = bossOf(w, b.id);
  const text = outcome === 'won' ? def.win : outcome === 'lost' ? def.lose : def.flee;
  const effects = outcome === 'won' ? def.reward : outcome === 'lost' ? def.penalty : halved(def.penalty);
  if (outcome === 'won') w.g.stats.bossesBeaten++;
  else w.g.stats.bossesLost++;
  w.cue.push(outcome === 'won' ? 'win' : 'lose');
  return {
    ...b, stage: 'end', outcome,
    last: [...last, line(w, text, outcome === 'won' ? 'good' : 'bad', b), ...applyEffects(w, effects, b).lines],
  };
}

export function playRound(w: World, b: BossPhase, move: MoveType): BossPhase {
  const def = bossOf(w, b.id);
  const boss = must(def.moves[b.move], 'boss move');
  if (!pilgrim(w.g, b.subject)?.alive) b = { ...b, ...pickWho(w) };
  const cost = moveCost(w, b.id, move);
  if (!canPay(w, cost)) return b;
  if (cost.budget) { addRes(w, 'budget', -cost.budget); w.cue.push('spend'); }
  if (cost.credits) addRes(w, 'credits', -cost.credits);

  const said = def.playerLines[move];
  const last: Line[] = said.length ? [line(w, w.rng.pick(said), undefined, b)] : [];
  if (move === boss.counter) {
    w.cue.push('hit');
    last.push(line(w, boss.countered, 'good', b));
    const resolve = Math.max(0, b.resolve - TUNE.bossCounterDamage);
    if (resolve === 0) return finish(w, { ...b, resolve }, last, 'won');
    return { ...b, resolve, round: b.round + 1, move: nextMove(w, b.id, b.move), last };
  }
  w.cue.push('miss');
  last.push(line(w, boss.attack, 'bad', b), ...applyEffects(w, boss.effects, b).lines);
  const force = TUNE.bossBaseDamage + (def.weak.includes(move) ? 1 : 0) - (def.resist.includes(move) ? 1 : 0);
  const resolve = Math.max(0, b.resolve - force);
  const next: BossPhase = { ...b, resolve, hits: b.hits + 1, round: b.round + 1, last };
  // The third landed move decides it, even if the boss was wavering.
  if (next.hits >= hitsAllowed(w)) return finish(w, next, last, 'lost');
  if (resolve === 0) return finish(w, next, last, 'won');
  // Whoever fell in this round is not addressed in the next.
  const fallen = !pilgrim(w.g, next.subject)?.alive || !pilgrim(w.g, next.other)?.alive;
  return { ...next, ...(fallen ? pickWho(w) : {}), move: nextMove(w, b.id, b.move) };
}

export function walkAway(w: World, b: BossPhase): BossPhase {
  return finish(w, b, [], 'fled');
}
