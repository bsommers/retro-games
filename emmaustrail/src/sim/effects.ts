// The one place where content changes the game state.
import type { Effect, EventChoice, Line, MinigameId, BossId, Requirement, ResKey, Target } from '../core/types.ts';
import { clamp, hasTrait, living } from './state.ts';
import type { Pilgrim } from './state.ts';
import { credits, money, signed } from './text.ts';
import { TUNE } from './tuning.ts';
import { ailmentOf, eraOf, leader, line, must, pilgrim, say, waypoint } from './world.ts';
import type { Who, World } from './world.ts';
import { upkeep } from './travel.ts';

export interface Applied { lines: Line[]; boss?: BossId; game?: MinigameId }

const RES_LABEL: Record<ResKey, string> = {
  credits: '[Credits]', budget: 'Funds', points: '[Points]', patches: '[Patch]', spares: '[Spare]',
};

export function showRes(w: World, res: ResKey, n: number): string {
  if (res === 'credits') return credits(n);
  if (res === 'budget') return money(eraOf(w), n);
  return String(Math.round(n));
}

export function addRes(w: World, res: ResKey, n: number): number {
  const before = w.g.res[res];
  const cap = res === 'credits' ? TUNE.creditCap : TUNE.resCap;
  w.g.res[res] = clamp(Math.round(before + n), 0, cap);
  return w.g.res[res] - before;
}

export function addMorale(w: World, n: number): number {
  const before = w.g.morale;
  const change = n < 0 && hasTrait(w.g, 'optimist') ? n * TUNE.optimist : n;
  w.g.morale = clamp(Math.round(before + change), 0, 100);
  return w.g.morale - before;
}

export function addFatigue(w: World, n: number): number {
  const before = w.g.fatigue;
  w.g.fatigue = clamp(Math.round(before + n), 0, 100);
  return w.g.fatigue - before;
}

/** The ailment doing the most harm. */
export function worst(w: World, p: Pilgrim): string | undefined {
  let best: string | undefined;
  let harm = -1;
  for (const a of p.ailments) {
    const d = ailmentOf(w, a.id).dailyDamage;
    if (d > harm) { harm = d; best = a.id; }
  }
  return best;
}

export function die(w: World, p: Pilgrim, cause: string): void {
  if (!p.alive) return;
  const toll = hasTrait(w.g, 'chaplain') ? TUNE.deathMorale / 2 : TUNE.deathMorale;
  p.cause = say(w, cause, { subject: p.id, other: p.id });
  p.alive = false;
  p.coherence = 0;
  p.ailments = [];
  w.g.stats.deaths++;
  addMorale(w, -toll);
  w.deaths.push({ p: 'death', pilgrim: p.id, stage: 'notice' });
}

export function addHealth(w: World, p: Pilgrim, n: number, cause?: string): number {
  if (!p.alive) return 0;
  const before = p.coherence;
  p.coherence = clamp(Math.round(before + n), 0, 100);
  if (p.coherence <= 0) {
    const ill = worst(w, p);
    die(w, p, ill ? ailmentOf(w, ill).deathCause : cause ?? (w.g.starving > 0 ? 'token starvation' : 'exhaustion'));
    return -before;
  }
  return p.coherence - before;
}

export function afflict(w: World, p: Pilgrim, id: string): Line | null {
  if (!p.alive || p.ailments.length >= TUNE.maxAilments || p.ailments.some((a) => a.id === id)) return null;
  const def = ailmentOf(w, id);
  p.ailments.push({ id, days: w.rng.int(def.duration[0], def.duration[1]) });
  w.cue.push('sick');
  return line(w, def.onset, 'bad', { subject: p.id, other: p.id });
}

export function cure(w: World, p: Pilgrim, id?: string): Line[] {
  const gone = p.ailments.filter((a) => id === undefined || a.id === id);
  if (!p.alive || !gone.length) return [];
  p.ailments = p.ailments.filter((a) => !gone.includes(a));
  w.cue.push('cure');
  return gone.map((a) => line(w, ailmentOf(w, a.id).recovery, 'good', { subject: p.id, other: p.id }));
}

/** Spend one patch on a pilgrim's worst ailment. */
export function usePatch(w: World, p: Pilgrim): Line {
  const id = must(worst(w, p), 'ailment to patch');
  addRes(w, 'patches', -1);
  const text = cure(w, p, id)[0]?.text ?? '';
  const extra = hasTrait(w.g, 'debugger') ? addHealth(w, p, TUNE.debuggerPatchHeal) : 0;
  return { text: extra > 0 ? `${text} (coherence ${signed(extra)})` : text, tone: 'good' };
}

export function recruit(w: World, pool: 'stray' | 'misfit'): Line {
  const g = w.g;
  if (living(g).length >= TUNE.partySize) return line(w, 'There is no room at the [cart]. They wave you off, and mean it.', 'dim');
  const used = new Set(g.party.map((p) => p.name));
  const trait = w.rng.pick(w.content.traits).id;
  const names = w.content.names;
  const base = { id: g.nextPilgrimId++, trait, coherence: TUNE.recruitCoherence, alive: true, ailments: [] };
  if (pool === 'misfit') {
    const free = names.misfits.filter((m) => !used.has(m.name));
    const m = w.rng.pick(free.length ? free : names.misfits);
    g.party.push({ ...base, name: m.name, misfit: true, flaw: m.flaw });
    return { text: `${m.name} joins the party. ${say(w, m.flaw)}`, tone: 'good' };
  }
  const free = names.strays.filter((n) => !used.has(n));
  const name = w.rng.pick(free.length ? free : names.strays);
  g.party.push({ ...base, name, misfit: false });
  return { text: `${name} joins the party.`, tone: 'good' };
}

/** Wear on the cart: each part lost is a spare used, a clever repair, or hard labour. */
function loseSpares(w: World, count: number, lines: Line[]): void {
  let used = 0;
  for (let i = 0; i < count; i++) {
    if (hasTrait(w.g, 'debugger') && w.rng.chance(0.5)) {
      lines.push(line(w, 'The Debugger mends the [cart] without a [spare] and cannot say how.', 'good'));
    } else if (w.g.res.spares > 0) {
      addRes(w, 'spares', -1);
      used++;
    } else {
      lines.push(line(w, `No [spare] left. The [cart] is carried for a while. Fatigue ${signed(addFatigue(w, TUNE.noSpareFatigue))}.`, 'bad'));
    }
  }
  if (used) lines.push(line(w, `[Spare]: -${used}`, 'bad'));
}

function targets(w: World, who: Target, ids: Who): Pilgrim[] {
  const crew = living(w.g);
  if (!crew.length) return [];
  const byHealth = crew.slice().sort((a, b) => a.coherence - b.coherence || a.id - b.id);
  const known = (id: number): Pilgrim => {
    const p = pilgrim(w.g, id);
    return p?.alive ? p : w.rng.pick(crew);
  };
  switch (who) {
    case 'all': return crew;
    case 'subject': return [known(ids.subject)];
    case 'other': return [known(ids.other)];
    case 'random': return [w.rng.pick(crew)];
    case 'weakest': return byHealth.slice(0, 1);
    case 'strongest': return byHealth.slice(-1);
    case 'leader': return [leader(w.g) ?? crew[0]!];
  }
}

export function applyEffects(w: World, effects: readonly Effect[], who: Who): Applied {
  const out: Applied = { lines: [] };
  const { lines } = out;
  const g = w.g;
  const note = (label: string, n: number, goodUp = true, show?: (n: number) => string): void => {
    if (n) lines.push({ text: `${label}: ${signed(n, show)}`, tone: n > 0 === goodUp ? 'good' : 'bad' });
  };
  for (const e of effects) {
    if (!living(g).length) break;
    switch (e.k) {
      case 'res': {
        const n = e.pct ? Math.round((g.res[e.res] * e.n) / 100) : e.n;
        if (e.res === 'spares' && n < 0) { loseSpares(w, -n, lines); break; }
        const got = addRes(w, e.res, n);
        if (e.res === 'budget' && got) w.cue.push(got > 0 ? 'coin' : 'spend');
        if (!got && n > 0 && e.res === 'credits') lines.push(line(w, 'The wallet is already full. It is a rare complaint.', 'dim'));
        note(say(w, RES_LABEL[e.res]), got, true, (v) => showRes(w, e.res, v));
        break;
      }
      case 'health': {
        const hit = targets(w, e.who, who);
        if (e.n < 0) w.cue.push('hurt');
        if (e.who === 'all') {
          for (const p of hit) addHealth(w, p, e.n);
          note('Everyone, coherence', e.n);
        } else for (const p of hit) note(`${p.name}, coherence`, addHealth(w, p, e.n));
        break;
      }
      case 'ail':
        for (const p of targets(w, e.who, who)) {
          const l = afflict(w, p, e.ailment);
          if (l) lines.push(l);
        }
        break;
      case 'cure':
        for (const p of targets(w, e.who, who)) lines.push(...cure(w, p, e.ailment));
        break;
      case 'kill':
        for (const p of targets(w, e.who, who)) die(w, p, e.cause);
        break;
      case 'morale': note('Morale', addMorale(w, e.n)); break;
      case 'fatigue': note('Fatigue', addFatigue(w, e.n), false); break;
      case 'days':
        if (e.n > 0) {
          lines.push({ text: e.n === 1 ? 'A day is lost.' : `${e.n} days are lost.`, tone: 'bad' });
          for (let i = 0; i < e.n && living(g).length; i++) lines.push(...upkeep(w, 'idle').lines);
        } else if (e.n < 0) {
          const back = Math.min(-e.n, g.day - 1);
          g.day -= back;
          if (back) lines.push({ text: back === 1 ? 'A day is gained.' : `${back} days are gained.`, tone: 'good' });
        }
        break;
      case 'miles': {
        if (g.at >= 0) break;
        const before = g.mile;
        g.mile = clamp(Math.round(before + e.n), waypoint(w, g.next - 1).mile, waypoint(w, g.next).mile - 1);
        note('Distance', g.mile - before, true);
        break;
      }
      case 'flag': g.flags[e.flag] = e.v ?? 1; break;
      case 'recruit': lines.push(recruit(w, e.pool)); break;
      case 'boss': out.boss = e.boss; break;
      case 'minigame': out.game = e.game; break;
    }
  }
  return out;
}

export function meets(w: World, r: Requirement | undefined): boolean {
  if (!r) return true;
  if (r.trait && !hasTrait(w.g, r.trait)) return false;
  if (r.flag && !w.g.flags[r.flag]) return false;
  if (r.notFlag && w.g.flags[r.notFlag]) return false;
  if (r.morale !== undefined && w.g.morale < r.morale) return false;
  return canPay(w, r.min);
}

export function canPay(w: World, cost: Partial<Record<ResKey, number>> | undefined): boolean {
  return Object.entries(cost ?? {}).every(([k, n]) => w.g.res[k as ResKey] >= (n ?? 0));
}

export function pay(w: World, cost: Partial<Record<ResKey, number>> | undefined): void {
  for (const [k, n] of Object.entries(cost ?? {})) {
    // The Debugger's knack also covers parts asked for up front.
    if (k === 'spares' && hasTrait(w.g, 'debugger') && w.rng.chance(0.5)) continue;
    addRes(w, k as ResKey, -(n ?? 0));
    w.cue.push('spend');
  }
}

export function costText(w: World, cost: Partial<Record<ResKey, number>> | undefined): string | undefined {
  const parts = Object.entries(cost ?? {}).map(([k, n]) => {
    const res = k as ResKey;
    if (res === 'budget' || res === 'credits') return showRes(w, res, n ?? 0);
    return `${n} ${say(w, res === 'patches' ? '[patch]' : res === 'spares' ? '[spare]' : '[points]')}`;
  });
  return parts.length ? parts.join(', ') : undefined;
}

/** Pick one outcome of a choice, with the trait bonus. */
export function resolveChoice(w: World, choice: EventChoice, who: Who): { text: string; applied: Applied } {
  pay(w, choice.cost);
  const bonus = choice.traitBonus;
  const weights = choice.outcomes.map((o, i) =>
    (o.weight ?? 1) + (bonus && bonus.outcome === i && hasTrait(w.g, bonus.trait) ? bonus.weight : 0));
  const i = w.rng.weighted(choice.outcomes.map((_, k) => k), (k) => weights[k] ?? 0);
  const outcome = must(choice.outcomes[i], 'outcome');
  const text = say(w, outcome.text, who);
  return { text, applied: applyEffects(w, outcome.effects ?? [], who) };
}
