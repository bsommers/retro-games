// Where on a route the pilgrimage goes wrong: one line per leg (the walk to a waypoint and the stay there).
//   node tools/legs.ts --route mountain --bot novice --runs 300
// Flags: --route (required), --era (classic), --bot (sensible), --runs (300), --seed (1).
// Columns: reach = share of runs that got to the waypoint; days = mean days spent on the leg by the runs that
// started it; dry = share of those days with an empty wallet; dead = pilgrims lost on the leg per run that started it;
// credits and budget = what the wallet and the purse held on arriving. Use it beside tools/autoplay.ts, which says
// how runs end; this says where the damage is done.
import { CONTENT } from '../src/content/index.ts';
import type { EraId, OrderId, RouteId } from '../src/core/types.ts';
import { createEngine } from '../src/sim/engine.ts';
import { BOTS, playRun, unlockedStore } from './autoplay.ts';
import type { BotName } from './autoplay.ts';

const flags = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) flags.set((process.argv[i] ?? '').replace(/^--/, ''), process.argv[i + 1] ?? '');
const fail = (message: string): never => { console.error(`legs: ${message}`); process.exit(2); };
const route = CONTENT.routes.find((r) => r.id === (flags.get('route') as RouteId)) ?? fail('--route must name a route');
const era = (flags.get('era') ?? 'classic') as EraId;
const bot = (flags.get('bot') ?? 'sensible') as BotName;
if (!CONTENT.eras.some((e) => e.id === era)) fail('--era must name an era');
if (!(bot in BOTS)) fail(`--bot must be one of ${Object.keys(BOTS).join(', ')}`);
const runs = Number(flags.get('runs') ?? 300);
const seed0 = Number(flags.get('seed') ?? 1);
if (!Number.isInteger(runs) || runs < 1 || !Number.isInteger(seed0)) fail('--runs and --seed must be whole numbers');

const ORDERS: OrderId[] = ['unicorn', 'enterprise', 'collective'];
const digits = (text: string): number => Number(/-?\d+/.exec(text)?.[0] ?? 0);
const legs = route.waypoints.map(() => ({ started: 0, reached: 0, days: 0, dry: 0, dead: 0, credits: 0, budget: 0 }));

for (let i = 0; i < runs; i++) {
  const seed = seed0 + i;
  let leg = 0;
  let day = 0;
  let deaths = 0;
  const seen = new Set<number>();
  playRun(createEngine(CONTENT, unlockedStore(), seed), {
    era, route: route.id, order: ORDERS[i % ORDERS.length]!, bot, seed,
    onView: (v) => {
      if (v.screen === 'death') deaths++;
      const h = v.hud;
      if (!h) return;
      // Standing in a waypoint counts towards the leg that led to it.
      const at = route.waypoints.findIndex((w) => w.mile >= h.mile);
      leg = at < 0 ? route.waypoints.length - 1 : at;
      const stat = legs[leg]!;
      if (!seen.has(leg)) {
        seen.add(leg);
        stat.started++;
      }
      if (h.mile >= route.waypoints[leg]!.mile && !seen.has(-leg - 1)) {
        seen.add(-leg - 1);
        stat.reached++;
        stat.credits += digits(h.credits);
        stat.budget += digits(h.budget);
      }
      if (h.day > day) {
        stat.days += h.day - day;
        if (digits(h.credits) === 0) stat.dry += h.day - day;
        day = h.day;
      }
      stat.dead += deaths;
      deaths = 0;
    },
  });
}

console.log(`${route.id}, ${era}, bot ${bot}, ${runs} runs from seed ${seed0}`);
console.log('  mile  waypoint                      reach   days    dry   dead  credits  budget');
route.waypoints.forEach((w, i) => {
  const s = legs[i]!;
  const per = (n: number, d: number, places: number): string => (d ? (n / d).toFixed(places) : '-');
  console.log(
    `  ${String(w.mile).padStart(4)}  ${w.name.slice(0, 28).padEnd(28)} ${`${Math.round((100 * s.reached) / runs)}%`.padStart(6)}`
    + ` ${per(s.days, s.started, 1).padStart(6)} ${(s.days ? `${Math.round((100 * s.dry) / s.days)}%` : '-').padStart(6)}`
    + ` ${per(s.dead, s.started, 2).padStart(6)} ${per(s.credits, s.reached, 0).padStart(8)} ${per(s.budget, s.reached, 0).padStart(7)}`,
  );
});
