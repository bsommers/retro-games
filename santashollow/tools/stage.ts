// How one stage treats a player: the bot plays a single stage from a fresh run, and we count the sleighs it
// loses, what took them and whether it got through. Skill below 0.3 is the first-timer model (src/game/bot.ts).
//   node tools/stage.ts [--stage 0] [--era classic,modern|all] [--clime snow|all] [--skill 0,0.15,0.3] [--seeds 20]
//                       [--diff 1] [--size 240x426] [--max 420] [--seed0 1]
import { Game } from '../src/game/game.ts';
import { CLIMES, ERAS, DIFFICULTY, type ClimeId, type EraId } from '../src/game/config.ts';
import { fitLayout, noInput } from '../src/game/types.ts';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] ?? d : d; };
const list = <T extends string>(k: string, all: readonly T[], d: string): T[] => { const v = arg(k, d); return v === 'all' ? [...all] : (v.split(',') as T[]); };
const eras = list<EraId>('era', ERAS, 'all'), climes = list<ClimeId>('clime', CLIMES, 'all');
const skills = arg('skill', '0,0.15,0.3').split(',').map(Number), seeds = Number(arg('seeds', '20')), seed0 = Number(arg('seed0', '1'));
const diff = Number(arg('diff', '1')), maxT = Number(arg('max', '420')), stage = Number(arg('stage', '0'));
const [sw, sh] = arg('size', '240x426').split('x').map(Number) as [number, number];

interface Run { cleared: boolean; lost: number; inWaves: number; inBoss: number; t: number; waves: number; by: string[] }
function play(era: EraId, clime: ClimeId, skill: number, seed: number): Run {
  const game = new Game({ layout: fitLayout(sw, sh, false), seed });
  game.start({ era, clime, diff, seed, bot: skill, stage });
  const inp = noInput(), r: Run = { cleared: false, lost: 0, inWaves: 0, inBoss: 0, t: 0, waves: 0, by: [] };
  let deaths = 0;
  while (game.t < maxT) {
    game.update(inp);
    const w = game.world;
    if (game.stageIndex !== stage || game.loopsCleared > 0) { r.cleared = true; break; }
    if (w) {
      r.waves = Math.max(r.waves, w.wave);
      if (game.run.deaths > deaths) {
        deaths = game.run.deaths; r.lost++;
        if (w.phase === 'boss' || w.phase === 'warn' || w.boss) r.inBoss++; else r.inWaves++;
        r.by.push(w.hurtBy);
      }
    }
    if (game.outcome === 'gameover') break;
  }
  r.t = game.t;
  return r;
}

const t0 = Date.now();
const pct = (a: number, b: number): string => Math.round((100 * a) / Math.max(1, b)) + '%';
console.log(`stage ${stage + 1}: ${sw}x${sh}, ${DIFFICULTY[diff]?.name ?? diff} (${DIFFICULTY[diff]?.lives} sleighs), ${seeds} seeds each.`);
console.log('era        clime     skill  through  no-loss  lost  in-waves  in-boss  waves  time   what took the sleighs');
const totals = new Map<number, { n: number; cleared: number; clean: number; lost: number; inWaves: number; inBoss: number; by: Map<string, number> }>();
for (const era of eras) for (const clime of climes) for (const skill of skills) {
  const runs: Run[] = [];
  for (let i = 0; i < seeds; i++) runs.push(play(era, clime, skill, seed0 + i * 7919));
  const n = runs.length, sum = (f: (r: Run) => number): number => runs.reduce((a, r) => a + f(r), 0);
  const by = new Map<string, number>();
  for (const r of runs) for (const b of r.by) by.set(b, (by.get(b) ?? 0) + 1);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(', ');
  const cleared = runs.filter((r) => r.cleared).length, clean = runs.filter((r) => r.cleared && r.lost === 0).length;
  const tot = totals.get(skill) ?? { n: 0, cleared: 0, clean: 0, lost: 0, inWaves: 0, inBoss: 0, by: new Map<string, number>() };
  tot.n += n; tot.cleared += cleared; tot.clean += clean; tot.lost += sum((r) => r.lost); tot.inWaves += sum((r) => r.inWaves); tot.inBoss += sum((r) => r.inBoss);
  for (const [k, v] of by) tot.by.set(k, (tot.by.get(k) ?? 0) + v);
  totals.set(skill, tot);
  console.log(`${era.padEnd(10)} ${clime.padEnd(9)} ${skill.toFixed(2).padEnd(6)} ${pct(cleared, n).padEnd(8)} ${pct(clean, n).padEnd(8)} ${(sum((r) => r.lost) / n).toFixed(2).padEnd(5)} ${(sum((r) => r.inWaves) / n).toFixed(2).padEnd(9)} ${(sum((r) => r.inBoss) / n).toFixed(2).padEnd(8)} ${(sum((r) => r.waves) / n).toFixed(1).padEnd(6)} ${(sum((r) => r.t) / n).toFixed(0).padStart(3)}s   ${top}`);
}
for (const [skill, t] of totals) {
  const top = [...t.by].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(', ');
  console.log(`== skill ${skill.toFixed(2)}: through ${pct(t.cleared, t.n)}, no sleigh lost ${pct(t.clean, t.n)}, mean lost ${(t.lost / t.n).toFixed(2)} (waves ${(t.inWaves / t.n).toFixed(2)}, boss ${(t.inBoss / t.n).toFixed(2)}); ${top}`);
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
