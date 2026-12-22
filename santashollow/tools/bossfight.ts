// Put the bot in the ring with one boss and report how the fight went. Used to tune bosses.
//   node tools/bossfight.ts --boss krampus [--era classic|all] [--clime snow|all] [--size 240x426] [--seeds 6]
//     [--skill 0.9] [--diff 1] [--loop 0] [--max 180] [--power 1]
// One line per fight, then a summary. A healthy boss: a skill-0.9 bot on SANTA wins most fights in 30-90 s
// and loses a sleigh or two doing it; a skill-0.3 bot should usually lose.
import { World, newRun } from '../src/game/world.ts';
import { Bot } from '../src/game/bot.ts';
import { BOSS, CLIMES, DIFFICULTY, ERAS, stagesFor, type BossId, type ClimeId, type EraId, type StageDef } from '../src/game/config.ts';
import { makePalette } from '../src/game/palette.ts';
import { bakeSprites } from '../src/game/sprites.ts';
import { NULL_AUDIO, noInput } from '../src/game/types.ts';

const argv = process.argv.slice(2);
const arg = (k: string, d: string): string => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] ?? d : d; };
const list = <T extends string>(v: string, all: readonly T[]): T[] => (v === 'all' ? [...all] : (v.split(',') as T[]));
const boss = arg('boss', 'fruitcake') as BossId;
if (!BOSS[boss]) { console.error(`unknown boss "${boss}". One of: ${Object.keys(BOSS).join(', ')}`); process.exit(2); }
const eras = list<EraId>(arg('era', 'classic'), ERAS), climes = list<ClimeId>(arg('clime', 'snow'), CLIMES);
const [W, H] = arg('size', '240x426').split('x').map(Number) as [number, number];
const seeds = Number(arg('seeds', '6')), skill = Number(arg('skill', '0.9')), diff = DIFFICULTY[Number(arg('diff', '1'))]!;
const maxT = Number(arg('max', '180')), loop = Number(arg('loop', '0')), power = Number(arg('power', '1'));
// the chapter a boss normally appears in, for the right backdrop and stage level
const home: Partial<Record<BossId, number>> = { fruitcake: 0, assembled: 1, atnas: 3, krampus: 5 };

let wins = 0, total = 0, sumT = 0, sumDeaths = 0, peakAll = 0;
for (const era of eras) for (const clime of climes) for (let seed = 1; seed <= seeds; seed++) {
  const stages = stagesFor(era, clime);
  const idx = home[boss] ?? stages.findIndex((s) => s.boss === boss && s.bossOnly);
  const base = stages[idx < 0 ? 2 : idx]!;
  const stage: StageDef = { chapter: base.chapter, boss, bossOnly: true, title: BOSS[boss].name };
  const pal = makePalette(era), run = newRun(diff);
  run.power = power;
  const w = new World({ W, H, era, clime, stage, stageIndex: idx < 0 ? 2 : idx, loop, diff, run, seed: seed * 7717, audio: NULL_AUDIO, bank: bakeSprites(pal), pal });
  const bot = new Bot(skill, seed), inp = noInput();
  let peak = 0, start = -1, minFrac = 1;
  while (w.t < maxT && w.phase !== 'clear' && w.phase !== 'dead') {
    bot.drive(w, inp);
    w.update(inp);
    if (w.phase === 'boss' && start < 0) start = w.t;
    if (w.bullets.length > peak) peak = w.bullets.length;
    if (w.boss) minFrac = Math.min(minFrac, w.boss.frac);
    if (!Number.isFinite(w.player.x) || (w.boss && !(Number.isFinite(w.boss.x) && Number.isFinite(w.boss.y) && Number.isFinite(w.boss.hp)))) {
      console.error(`NaN in ${boss} ${era}/${clime} seed ${seed} at t=${w.t.toFixed(2)}`); process.exit(1);
    }
  }
  const won = w.phase === 'clear', dur = start < 0 ? 0 : w.t - start - (won ? 3 : 0);
  total++; if (won) { wins++; sumT += dur; } sumDeaths += run.deaths; peakAll = Math.max(peakAll, peak);
  console.log(`${boss} ${era}/${clime} ${W}x${H} seed ${seed}: ${won ? 'WON ' : w.phase === 'dead' ? 'LOST' : 'TIMEOUT'} fight ${dur.toFixed(1)}s deaths ${run.deaths} jingles left ${run.jingles} peak bullets ${peak} boss hp left ${(minFrac * 100).toFixed(0)}%`);
}
console.log(`== ${boss} skill ${skill} ${diff.name}: won ${wins}/${total}, mean win time ${wins ? (sumT / wins).toFixed(1) : '-'}s, mean deaths ${(sumDeaths / total).toFixed(2)}, peak bullets ${peakAll}`);
