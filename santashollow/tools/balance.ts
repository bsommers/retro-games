// Balance report: the bot plays whole runs (six stages, title to Krampus) and we count how far it gets.
// A skill-0.9 bot stands in for a good player, 0.6 for an average one, 0.3 for a first evening.
//   node tools/balance.ts [--era classic,modern|all] [--clime snow|all] [--skill 0.3,0.6,0.9] [--seeds 4]
//                         [--diff 1] [--size 240x426] [--max 1500] [--seed0 1]
import { Game } from '../src/game/game.ts';
import { CLIMES, ERAS, DIFFICULTY, STEP, stagesFor, type ClimeId, type EraId } from '../src/game/config.ts';
import { fitLayout, noInput } from '../src/game/types.ts';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] ?? d : d; };
const list = <T extends string>(k: string, all: readonly T[], d: string): T[] => { const v = arg(k, d); return v === 'all' ? [...all] : (v.split(',') as T[]); };
const eras = list<EraId>('era', ERAS, 'all'), climes = list<ClimeId>('clime', CLIMES, 'all');
const skills = arg('skill', '0.3,0.6,0.9').split(',').map(Number), seeds = Number(arg('seeds', '4')), seed0 = Number(arg('seed0', '1'));
const diff = Number(arg('diff', '1')), maxT = Number(arg('max', '1500'));
const [sw, sh] = arg('size', '240x426').split('x').map(Number) as [number, number];

interface Run { stage: number; cleared: boolean; t: number; score: number; timeout: boolean }
function play(era: EraId, clime: ClimeId, skill: number, seed: number): Run {
  const game = new Game({ layout: fitLayout(sw, sh, false), seed });
  game.start({ era, clime, diff, seed, bot: skill });
  const inp = noInput();
  let stage = 0, score = 0;
  while (game.t < maxT) {
    game.update(inp);
    if (game.outcome === 'playing' && game.loopsCleared === 0) { stage = game.stageIndex; score = game.run.score; }
    if (!Number.isFinite(game.run.score)) { console.error(`NaN score: ${era} ${clime} skill ${skill} seed ${seed}`); process.exit(1); }
    if (game.loopsCleared >= 1) return { stage: 6, cleared: true, t: game.t, score, timeout: false };
    if (game.outcome === 'gameover') return { stage, cleared: false, t: game.t, score, timeout: false };
  }
  const snap = game.snapshot();
  console.log(`  stalled: ${era} ${clime} skill ${skill} seed ${seed}: stage ${stage + 1}, phase ${String(snap.phase)}, tree ${JSON.stringify(snap.tree)}, boss ${JSON.stringify(snap.boss)}, enemies ${String(snap.enemies)}, lives ${String(snap.lives)}`);
  return { stage, cleared: false, t: game.t, score, timeout: true };
}

const t0 = Date.now();
let steps = 0, timeouts = 0;
console.log(`balance: ${sw}x${sh}, ${DIFFICULTY[diff]?.name ?? diff}, ${seeds} seeds each. "died at" counts runs ending on each stage (1..6), C = cleared the loop.`);
console.log('era        clime     skill  cleared  mean-stage  mean-time  mean-score  died at 1 2 3 4 5 6 C');
const totals = new Map<number, { n: number; cleared: number; stage: number }>();
for (const era of eras) for (const clime of climes) {
  const names = stagesFor(era, clime).map((s) => s.boss);
  for (const skill of skills) {
    const runs: Run[] = [];
    for (let i = 0; i < seeds; i++) runs.push(play(era, clime, skill, seed0 + i * 7919));
    const mean = (f: (r: Run) => number): number => runs.reduce((a, r) => a + f(r), 0) / runs.length;
    const hist = [0, 0, 0, 0, 0, 0, 0];
    for (const r of runs) { hist[r.stage]!++; steps += r.t / STEP; if (r.timeout) timeouts++; }
    const cleared = runs.filter((r) => r.cleared).length;
    const tot = totals.get(skill) ?? { n: 0, cleared: 0, stage: 0 };
    tot.n += runs.length; tot.cleared += cleared; tot.stage += runs.reduce((a, r) => a + r.stage, 0); totals.set(skill, tot);
    console.log(`${era.padEnd(10)} ${clime.padEnd(9)} ${skill.toFixed(1).padEnd(6)} ${(cleared + '/' + runs.length).padEnd(8)} ${mean((r) => r.stage).toFixed(2).padEnd(11)} ${(mean((r) => r.t).toFixed(0) + 's').padEnd(10)} ${mean((r) => r.score).toFixed(0).padEnd(11)} ${hist.join(' ')}${skill === skills[skills.length - 1] ? '   bosses: ' + names.join(' > ') : ''}`);
  }
}
for (const [skill, t] of totals) console.log(`== skill ${skill.toFixed(1)}: cleared ${t.cleared}/${t.n} (${Math.round((100 * t.cleared) / t.n)}%), mean stage reached ${(t.stage / t.n).toFixed(2)} of 6`);
console.log(`${Math.round(steps)} steps in ${((Date.now() - t0) / 1000).toFixed(1)} s${timeouts ? `, ${timeouts} runs hit the ${maxT}s limit` : ''}`);
