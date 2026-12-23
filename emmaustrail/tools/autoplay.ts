// A bot that plays whole pilgrimages through the public Engine interface, and prints how they came out.
//   node tools/autoplay.ts --runs 200 --era classic --route beach --bot sensible
// Flags: --runs N (per era and route), --era, --route, --order, --bot sensible|novice|careless|expert, --seed N.
// The novice plays by the sensible bot's rules with a first-timer's hands: it misreads more telegraphs, fails more
// puzzles and keeps a thinner reserve of credits. Tune a route against it as well as against the sensible bot.
// Without --order the three orders take turns. Exits 1, with the seed and the last screens, when a run breaks.
import { pathToFileURL } from 'node:url';
import { CONTENT } from '../src/content/index.ts';
import type { Action, Card, Choice, Engine, EndingKind, EraId, Hud, KV, MoveType, OrderId, RouteId, View } from '../src/core/types.ts';
import { makeRng } from '../src/core/rng.ts';
import type { Rng } from '../src/core/rng.ts';
import { META_KEY, emptyMeta } from '../src/sim/state.ts';
import { createEngine } from '../src/sim/engine.ts';
import { deadlineFor } from '../src/sim/world.ts';

export type BotName = 'sensible' | 'novice' | 'careless' | 'expert';

export interface BotSkill {
  counter: number;
  captcha: number;
  forage: number;
  buys: boolean;
  /** Buy credits when the wallet holds less than this many days of travel. */
  buyDays: number;
  lodges: boolean;
}

export const BOTS: Record<BotName, BotSkill> = {
  sensible: { counter: 0.6, captcha: 0.75, forage: 0.6, buys: true, buyDays: 6, lodges: true },
  novice: { counter: 0.45, captcha: 0.6, forage: 0.45, buys: true, buyDays: 4, lodges: true },
  careless: { counter: 0.3, captcha: 0.5, forage: 0.4, buys: false, buyDays: 0, lodges: false },
  expert: { counter: 0.9, captcha: 0.95, forage: 0.9, buys: true, buyDays: 11, lodges: true },
};

export interface RunOptions {
  era: EraId; route: RouteId; order: OrderId; bot: BotName; seed: number;
  maxActions?: number;
  /** Called with every View, before the bot answers it. */
  onView?: (view: View) => void;
}

export interface RunResult {
  kind: EndingKind; score: number; day: number; survivors: number; causes: string[]; dry: boolean; actions: number; deserted: number;
}

export class StuckError extends Error {
  views: View[];
  constructor(message: string, views: View[]) {
    super(message);
    this.views = views;
  }
}

export function memoryStore(init: Record<string, string> = {}): KV & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) };
}

/** A store in which one pilgrimage has already been completed. */
export function unlockedStore(): ReturnType<typeof memoryStore> {
  return memoryStore({ [META_KEY]: JSON.stringify({ ...emptyMeta(), unlockedSouth: true }) });
}

const number = (text: string | undefined): number => Number(/-?\d+/.exec(text ?? '')?.[0] ?? 0);
/** Days in hand before the deadline at an ordinary march. */
const daysToSpare = (h: Hud): number => h.daysLeft - (h.totalMiles - h.mile) / 18;
const enabled = (v: View, id: string): boolean =>
  v.choices.some((c) => c.id === id && !c.disabled) || (v.cards ?? []).some((c) => c.id === id && !c.disabled);

/** One bot, playing one run. It knows the content (an experienced player would) but never looks at the engine's state. */
export class Bot {
  skill: BotSkill;
  name: BotName;
  rng: Rng;
  opts: RunOptions;
  /** What has been done in the current town or camp. */
  done = new Set<string>();
  place = '';
  constructor(opts: RunOptions) {
    this.opts = opts;
    this.name = opts.bot;
    this.skill = BOTS[opts.bot];
    this.rng = makeRng(opts.seed ^ 0xb07);
  }

  once(key: string): boolean {
    if (this.done.has(key)) return false;
    this.done.add(key);
    return true;
  }

  act(v: View): Action {
    if (v.minigame) {
      const skill = v.minigame.game === 'captcha' ? this.skill.captcha : this.skill.forage;
      const success = this.rng.chance(skill);
      const score = v.minigame.game === 'captcha' ? Number(success) : Math.min(1, Math.max(0, skill + this.rng.range(-0.25, 0.25)));
      return { t: 'minigame', result: { score, success } };
    }
    if (v.input) return { t: 'input', value: v.screen === 'leader' ? 'Testpilgrim' : '' };
    const id = this.pick(v);
    return id === null ? { t: 'tick' } : { t: 'choose', id };
  }

  pick(v: View): string | null {
    const h = v.hud;
    if (h) {
      const place = `${h.nextName}/${h.day}`;
      if (place !== this.place) { this.place = place; this.done.clear(); }
    }
    const first = (): string => {
      const c = v.choices.find((x) => !x.disabled) ?? (v.cards ?? []).find((x) => x.id && !x.disabled);
      if (!c?.id) throw new StuckError(`no way forward on ${v.screen}`, [v]);
      return c.id;
    };
    const burn = h ? h.party.filter((p) => p.alive).length * (h.effort === 'terse' ? 2 : h.effort === 'extended' ? 5 : 3) : 15;
    const fuel = h ? number(h.credits) / Math.max(1, burn) : 0;
    const crew = h?.party.filter((p) => p.alive) ?? [];
    const low = crew.length ? Math.min(...crew.map((p) => p.coherence)) : 100;
    const ill = crew.some((p) => p.ill);
    const careless = this.name === 'careless';
    const { era, route, order } = this.opts;

    switch (v.screen) {
      case 'title': return 'new';
      case 'era': return `era.${era}`;
      case 'route':
        if (!enabled(v, `route.${route}`)) throw new StuckError(`route ${route} is not on offer`, [v]);
        return `route.${route}`;
      case 'order': return `order.${order}`;
      case 'shop': {
        if (!this.skill.buys || !h) return v.choices[0]!.id;
        const start = v.choices.some((c) => c.id === 'leave');
        const price = (res: string): number => number(v.cards?.find((c) => c.id === `buy.${res}`)?.stats?.[0]?.value);
        const cash = number(h.budget);
        const want = start ? this.skill.buyDays + 2 : this.skill.buyDays;
        // An expert keeps nothing in reserve for a bed when the wallet is short; a sensible pilgrim likes a cushion.
        const cushion = start ? (this.name === 'expert' ? 250 : 200) : this.name === 'expert' ? 0 : 40;
        if (fuel < want && enabled(v, 'buy.credits') && cash - price('credits') >= cushion) return 'buy.credits';
        if (ill && h.patches === 0 && enabled(v, 'buy.patches')) return 'buy.patches';
        if (h.patches < (this.name === 'expert' ? 3 : 1) && enabled(v, 'buy.patches') && cash - price('patches') >= 250) return 'buy.patches';
        return start ? 'leave' : 'back';
      }
      case 'travel': {
        if (careless && h?.pace !== 'crunch') return 'camp';
        if (careless || !h) return null;
        const patchable = ill && h.patches > 0;
        const tired = h.fatigue >= (this.name === 'expert' ? 75 : 85);
        const hungry = fuel < (this.name === 'expert' ? 4 : 1.5);
        const key = `camp${h.day}`;
        return (patchable || tired || low < 35 || hungry) && this.once(key) ? 'camp' : null;
      }
      case 'camp': {
        if (!h) return 'leave';
        if (careless) return h.pace !== 'crunch' ? 'pace' : 'leave';
        if (ill && h.patches > 0 && this.once('status')) return 'status';
        if (fuel < 4 && enabled(v, 'forage')) return 'forage';
        // Rest only while the calendar allows it: a day in camp does little for the ill.
        const slack = daysToSpare(h);
        if (((h.fatigue >= 70 && slack > -4) || (low < 35 && slack > 2)) && fuel > 1 && this.once('rest')) return 'rest';
        return 'leave';
      }
      case 'town': {
        if (!h) return 'leave';
        if (careless) return h.pace !== 'crunch' ? 'pace' : 'leave';
        if (ill && h.patches > 0 && this.once('status')) return 'status';
        if (enabled(v, 'store') && this.once('store')) return 'store';
        const cash = number(h.budget);
        const slack = daysToSpare(h);
        const again = v.lines[0]?.text.startsWith('Morning') ?? false;
        const worn = again ? (low < 45 || h.fatigue >= 70) && slack > 0 : h.fatigue >= 45 || low < 75 || ill;
        if (worn && enabled(v, 'lodging') && this.once('lodging')) return 'lodging';
        if (cash < (this.name === 'expert' ? 160 : 80) && slack > -3 && enabled(v, 'gig') && !this.done.has('worked')) {
          this.done.add('worked');
          return 'gig';
        }
        if (h.fatigue >= 85 && this.once('rough')) return 'rough';
        return 'leave';
      }
      case 'pace': return careless ? 'pace.crunch' : 'back';
      case 'status': {
        const sick = (v.cards ?? []).filter((c) => c.id && !c.disabled);
        sick.sort((a, b) => (a.bar?.value ?? 1) - (b.bar?.value ?? 1));
        return sick[0]?.id ?? 'back';
      }
      case 'lodging.offers': {
        const cash = number(h?.budget);
        const rooms = (v.cards ?? []).filter((c): c is Card & { id: string } => !!c.id && !c.disabled && this.fits(c, cash, h?.points));
        // The best room it can pay for, and next time the next best.
        rooms.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0));
        const room = rooms.find((c) => this.once(`tried.${c.title}`));
        return room?.id ?? (h && h.fatigue >= 80 ? 'rough' : 'back');
      }
      case 'lodging.terms': {
        for (const id of ['stay.1.points', 'stay.1.budget']) if (enabled(v, id)) return id;
        return 'back';
      }
      case 'lodging.captchaFailed': return enabled(v, 'retry') ? 'retry' : 'back';
      case 'boss': return this.move(v);
      case 'memorial': return this.rng.chance(0.5) ? 'respects' : 'search';
      case 'event': return this.event(v, first);
      default: return first();
    }
  }

  /** Leaves enough for a bundle of credits. */
  fits(card: Card, cash: number, points = '0'): boolean {
    const rate = number(card.stats?.[0]?.value);
    return number(points) >= rate * 10 || cash - rate >= (this.name === 'expert' ? 60 : 40);
  }

  event(v: View, first: () => string): string {
    const open = v.choices.filter((c) => !c.disabled);
    if (!open.length) return first();
    if (this.name === 'careless') return this.rng.pick(open).id;
    // Judge a choice by what the author wrote about it: spend when rich, avoid the reckless one.
    const all = [...CONTENT.events, ...CONTENT.routes.flatMap((r) => r.waypoints.flatMap((p) => (p.encounter ? [p.encounter] : [])))];
    const def = all.find((e) => e.choices.length <= v.choices.length && e.choices.every((c, i) => v.choices[i]?.id === c.id)
      && v.title?.toLowerCase() === e.title.toLowerCase());
    if (!def || this.rng.chance(this.name === 'expert' ? 0.1 : 0.5)) return this.rng.pick(open).id;
    const value = (c: Choice): number => {
      const choice = def.choices.find((x) => x.id === c.id);
      if (!choice) return -100;
      const cost = (choice.cost?.budget ?? 0) * 0.3 + (choice.cost?.credits ?? 0) * 0.5 + (choice.cost?.patches ?? 0) * 12 + (choice.cost?.spares ?? 0) * 8;
      const total = choice.outcomes.reduce((s, o) => s + (o.weight ?? 1), 0);
      return -cost + choice.outcomes.reduce((s, o) => s + ((o.weight ?? 1) / total) * (o.effects ?? []).reduce((t, e) => {
        const crowd = 'who' in e && e.who === 'all' ? 5 : 1;
        switch (e.k) {
          case 'res': return t + e.n * { credits: 0.5, budget: 0.3, points: 0.03, patches: 12, spares: 8 }[e.res];
          case 'health': return t + e.n * 0.6 * crowd;
          case 'ail': return t - 12 * crowd;
          case 'cure': return t + 6 * crowd;
          case 'kill': return t - 80;
          case 'morale': return t + e.n * 0.4;
          case 'fatigue': return t - e.n * 0.4;
          case 'days': return t - e.n * 14;
          case 'miles': return t + e.n * 0.8;
          case 'recruit': return t + 30;
          case 'minigame': return t + 15;
          default: return t;
        }
      }, 0), 0);
    };
    return open.map((c) => ({ c, n: value(c) })).sort((a, b) => b.n - a.n)[0]!.c.id;
  }

  /** Reads the telegraph like a player: usually right, otherwise a guess. */
  move(v: View): string {
    const words = v.lines[v.lines.length - 1]?.text ?? '';
    const boss = CONTENT.bosses.find((b) => b.id === v.scene.boss);
    // The telegraph on screen has names and era words filled in, so compare the plain stretches of the original.
    const seen = boss?.moves.find((m) => m.telegraph.split(/\{\w+\}|(?:\b[Aa]n? )?\[\w+\]|\$\d+/).every((s) => words.includes(s)));
    const open = v.choices.filter((c) => !c.disabled && c.id.startsWith('move.')).map((c) => c.id);
    const right = seen ? `move.${seen.counter satisfies MoveType}` : '';
    if (open.includes(right) && this.rng.chance(this.skill.counter)) return right;
    const wrong = open.filter((id) => id !== right);
    return this.rng.pick(wrong.length ? wrong : open);
  }
}

export function playRun(engine: Engine, opts: RunOptions): RunResult {
  const bot = new Bot(opts);
  const last: View[] = [];
  const causes: string[] = [];
  let deserted = 0;
  let dry = false;
  let day = 1;
  let survivors = 0;
  let kind: EndingKind | null = null;
  let v = engine.view();
  for (let actions = 0; actions < (opts.maxActions ?? 2000); actions++) {
    last.push(v);
    if (last.length > 3) last.shift();
    opts.onView?.(v);
    const ending = /^ending\.(triumph|arrived|late|wipe|missed|twist)$/.exec(v.screen);
    if (ending) kind = ending[1] as EndingKind;
    if (v.screen === 'ending.score') {
      survivors = (v.cards ?? []).filter((c) => !c.disabled).length;
      return { kind: kind ?? 'wipe', score: number(v.lines[0]?.text), day, survivors, causes, dry, actions, deserted };
    }
    if (v.hud) {
      day = v.hud.day;
      if (number(v.hud.credits) === 0) dry = true;
    }
    if (v.screen === 'death') causes.push(/has died of ([^,;.]+)/.exec(v.lines[0]?.text ?? '')?.[1]?.trim() ?? 'unknown');
    if (v.screen === 'desertion') deserted++;
    let next: View;
    try {
      next = engine.act(bot.act(v));
    } catch (error) {
      throw new StuckError(error instanceof Error ? error.stack ?? error.message : String(error), last);
    }
    if (next === v) throw new StuckError(`the bot's choice was refused on ${v.screen}`, last);
    v = next;
  }
  throw new StuckError('more than the allowed number of actions', last);
}

const ERA_IDS: EraId[] = ['classic', 'victorian', 'modern', 'ancient'];
const ROUTE_IDS: RouteId[] = ['beach', 'snow', 'mountain', 'south'];
const ORDER_IDS: OrderId[] = ['unicorn', 'enterprise', 'collective'];

function main(argv: string[]): void {
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i] ?? '';
    if (!/^--(runs|era|route|order|bot|seed)$/.test(key) || argv[i + 1] === undefined) {
      console.error(`autoplay: bad flag ${key}`);
      process.exit(2);
    }
    flags.set(key.slice(2), argv[i + 1]!);
  }
  const oneOf = <T extends string>(key: string, all: readonly T[]): T[] => {
    const v = flags.get(key);
    if (v === undefined) return [...all];
    if (!all.includes(v as T)) { console.error(`autoplay: --${key} must be one of ${all.join(', ')}`); process.exit(2); }
    return [v as T];
  };
  const count = (key: string, fallback: number): number => {
    const n = Number(flags.get(key) ?? fallback);
    if (!Number.isInteger(n) || n < 1) { console.error(`autoplay: --${key} must be a positive whole number`); process.exit(2); }
    return n;
  };
  const runs = count('runs', 200);
  const seed0 = count('seed', 1);
  const bot = flags.has('bot') ? oneOf('bot', Object.keys(BOTS) as BotName[])[0]! : 'sensible';
  const orders = oneOf('order', ORDER_IDS);
  const pct = (n: number): string => `${Math.round((100 * n) / runs)}%`.padStart(4);

  console.log(`bot ${bot}, ${runs} runs each, seeds from ${seed0}, orders ${orders.join('/')}`);
  for (const era of oneOf('era', ERA_IDS)) {
    for (const route of oneOf('route', ROUTE_IDS)) {
      const results: RunResult[] = [];
      for (let i = 0; i < runs; i++) {
        const seed = seed0 + i;
        const order = orders[i % orders.length]!;
        try {
          results.push(playRun(createEngine(CONTENT, unlockedStore(), seed), { era, route, order, bot, seed }));
        } catch (error) {
          console.error(`FAILED: seed ${seed}, era ${era}, route ${route}, order ${order}, bot ${bot}`);
          console.error(error instanceof Error ? error.message : error);
          for (const v of error instanceof StuckError ? error.views : []) {
            console.error(JSON.stringify({ screen: v.screen, title: v.title, lines: v.lines, choices: v.choices, cards: v.cards, hud: v.hud }, null, 1));
          }
          process.exit(1);
        }
      }
      const mean = (f: (r: RunResult) => number): number => results.reduce((s, r) => s + f(r), 0) / runs;
      const share = (f: (r: RunResult) => boolean): string => pct(results.filter(f).length);
      const tally = new Map<string, number>();
      for (const r of results) for (const c of r.causes) tally.set(c, (tally.get(c) ?? 0) + 1);
      const top = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `${c} ${n}`).join(', ');
      console.log(
        `${era.padEnd(9)} ${route.padEnd(8)} arrive ${share((r) => r.kind !== 'wipe' && r.kind !== 'missed')}`
        + ` on-time ${share((r) => r.kind === 'triumph' || r.kind === 'arrived' || (r.kind === 'twist' && r.day <= deadlineFor(CONTENT.routes.find((x) => x.id === route)!, CONTENT.eras.find((x) => x.id === era)!)))}`
        + ` wipe ${share((r) => r.kind === 'wipe')} alive ${mean((r) => r.survivors).toFixed(1)} dead ${mean((r) => r.causes.length).toFixed(1)}`
        + ` left ${mean((r) => r.deserted).toFixed(1)} days ${mean((r) => r.day).toFixed(0)} dry ${share((r) => r.dry)}`
        + ` score ${mean((r) => r.score).toFixed(0)} | ${top}`,
      );
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
