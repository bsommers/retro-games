// Render real frames of the game without a browser: the Game runs headless, a bot plays, and the
// framebuffer is written as PNG. This is how the art, the HUD and the layouts get looked at.
//   node tools/frames.ts [--era classic|...|all] [--clime snow|...|all] [--stage 0..5] [--boss id] [--loop n]
//     (--boss takes a list; add --home to show each in its own chapter, era and clime)
//     [--size 240x426] [--touch] [--safe t,r,b,l] [--at 3,8,20] [--skill 0.9] [--seed 7] [--diff 0..2]
//     [--scene play|title] [--keys down,down,ok,wait] [--scale 2] [--out ../out/frames] [--sheet [--cols n]] [--nofilter]
// --keys taps one menu input every 10 frames before the clock for --at starts. --sheet writes one contact
// sheet (rows = era/clime combinations, columns = --at times) instead of one file per frame.
import { Surface, hex } from '../src/core/surface.ts';
import { text } from '../src/core/font.ts';
import { Game } from '../src/game/game.ts';
import { CLIMES, ERAS, type BossId, type ClimeId, type EraId } from '../src/game/config.ts';
import { fitLayout, memoryStore, noInput, type Input } from '../src/game/types.ts';
import { writePNG, upscale } from '../../tools/png.mjs';

const argv = process.argv.slice(2);
const has = (k: string): boolean => argv.includes('--' + k);
const arg = (k: string, d: string): string => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] ?? d : d; };
const list = <T extends string>(v: string, all: readonly T[]): T[] => (v === 'all' ? [...all] : (v.split(',') as T[]));

const eras = list<EraId>(arg('era', 'classic'), ERAS), climes = list<ClimeId>(arg('clime', 'snow'), CLIMES);
const [sw, sh] = arg('size', '240x426').split('x').map(Number) as [number, number];
const safe = arg('safe', '0,0,0,0').split(',').map(Number) as [number, number, number, number];
const at = arg('at', '4,12').split(',').map(Number).sort((a, b) => a - b);
const scale = Number(arg('scale', '2')), out = arg('out', '../out/frames'), scene = arg('scene', 'play');
const keys = arg('keys', '').split(',').filter(Boolean);
const bosses = arg('boss', '').split(',') as Array<BossId | ''>;
// with --home each boss is shown where it normally lives: its chapter, and its own era or clime
const HOME: Partial<Record<BossId, { stage: number; era?: EraId; clime?: ClimeId }>> = {
  fruitcake: { stage: 0 }, assembled: { stage: 1 }, atnas: { stage: 3 }, krampus: { stage: 5 },
  tangle: { stage: 2, era: 'classic' }, marley: { stage: 2, era: 'victorian' }, inflatable: { stage: 2, era: 'modern' }, yulecat: { stage: 2, era: 'ancient' },
  snowglobe: { stage: 4, clime: 'snow' }, sandyclaws: { stage: 4, clime: 'beach' }, yeti: { stage: 4, clime: 'mountain' },
};

const shots: Array<{ label: string; s: Surface }> = [];
for (const boss of bosses) for (const era0 of eras) for (const clime0 of climes) {
  const home = boss && has('home') ? HOME[boss] : undefined;
  const era = home?.era ?? era0, clime = home?.clime ?? clime0, stage = home ? home.stage : Number(arg('stage', '0'));
  const layout = fitLayout(sw, sh, has('touch'), { t: safe[0], r: safe[1], b: safe[2], l: safe[3] });
  const game = new Game({ layout, store: memoryStore(), seed: Number(arg('seed', '7')) });
  game.saved.settings.era = era; game.saved.settings.clime = clime;
  if (has('nofilter')) game.saved.settings.filter = false;
  if (scene === 'play') game.start({ era, clime, stage, loop: Number(arg('loop', '0')), boss: boss || undefined, bot: Number(arg('skill', '0.9')), diff: Number(arg('diff', '1')) });
  else game.start({ era, clime }), (game as unknown as { toTitle(): void }).toTitle();
  const inp: Input = noInput();
  const step = (): void => { game.update(inp); inp.ok = inp.back = inp.up = inp.down = inp.left = inp.right = inp.jingle = inp.tap = false; };
  for (const k of keys) {
    if (k !== 'wait') (inp as unknown as Record<string, boolean>)[k] = true;
    for (let i = 0; i < 10; i++) step();
  }
  let frame = 0;
  for (const t of at) {
    while (frame < Math.round(t * 60)) { step(); frame++; }
    const src = game.draw(), s = new Surface(src.w, src.h);
    s.copy(src, 0, 0);
    const snap = game.snapshot();
    shots.push({ label: `${boss ? boss + ' ' : ''}${era} ${clime} ${t}s ${String(snap.scene)}${snap.phase ? '/' + String(snap.phase) : ''}`, s });
    if (!has('sheet')) {
      const up = upscale(s.w, s.h, s.px, scale), file = `${out}/${era}-${clime}-${boss || 's' + stage}-${sw}x${sh}-t${t}.png`;
      writePNG(file, up.w, up.h, up.px);
      console.log(file, JSON.stringify(snap));
    }
  }
}
if (has('sheet')) {
  const cols = Number(arg('cols', String(at.length))), rows = Math.ceil(shots.length / cols), cw = sw + 4, ch = sh + 12;
  const sheet = new Surface(cols * cw + 4, rows * ch + 4);
  sheet.clear(hex('20242c'));
  shots.forEach((sh2, i) => {
    const x = 4 + (i % cols) * cw, y = 2 + Math.floor(i / cols) * ch;
    text(sheet, sh2.label.slice(0, Math.floor(sw / 6)), x, y + 1, hex('ffe9a0'));
    sheet.copy(sh2.s, x, y + 10);
  });
  const up = upscale(sheet.w, sheet.h, sheet.px, scale), file = out.endsWith('.png') ? out : out + '.png';
  writePNG(file, up.w, up.h, up.px);
  console.log(`${file} ${up.w}x${up.h} (${shots.length} frames)`);
}
