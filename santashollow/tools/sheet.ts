// Sprite contact sheet: every sprite frame, in one or all eras, upscaled for judging.
//   node tools/sheet.ts [--era classic|victorian|modern|ancient|all] [--only substr] [--scale 4] [--out out/sheet.png]
import { Surface, hex } from '../src/core/surface.ts';
import { text } from '../src/core/font.ts';
import { makePalette } from '../src/game/palette.ts';
import { bakeSprites } from '../src/game/sprites.ts';
import { ERAS, type EraId } from '../src/game/config.ts';
import { writePNG, upscale } from '../../tools/png.mjs';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] ?? d : d; };
const eraArg = arg('era', 'classic'), only = arg('only', ''), scale = Number(arg('scale', '4')), out = arg('out', 'out/sheet.png');
const eras = (eraArg === 'all' ? ERAS : [eraArg]) as EraId[];
const bgs: Record<EraId, string> = { classic: '101018', victorian: '3a2f25', modern: '1a0f33', ancient: '2a2420' };

const SHEET_W = 300;
const panels: Surface[] = [];
for (const era of eras) {
  const bank = bakeSprites(makePalette(era));
  const names = [...bank.keys()].filter((n) => n.includes(only));
  // flow layout
  let x = 4, y = 14, rowH = 0;
  const place: Array<[Surface, number, number, string]> = [];
  for (const n of names) {
    const frames = bank.get(n)!;
    const w = frames.reduce((a, f) => a + f.w + 2, 0), h = Math.max(...frames.map((f) => f.h));
    if (x + Math.max(w, n.length * 6) > SHEET_W - 4) { x = 4; y += rowH + 12; rowH = 0; }
    let fx = x;
    for (const f of frames) { place.push([f, fx, y, '']); fx += f.w + 2; }
    place.push([frames[0]!, x, y + h + 2, n]);
    x += Math.max(w, n.length * 6) + 6; rowH = Math.max(rowH, h);
  }
  const panel = new Surface(SHEET_W, y + rowH + 14);
  panel.clear(hex(bgs[era]));
  // half the panel on a light strip so outlines can be judged against snow and sand too
  panel.rect(SHEET_W / 2, 0, SHEET_W / 2, panel.h, hex(era === 'classic' ? '303848' : 'cfd8e6'));
  text(panel, era.toUpperCase(), 4, 3, hex('ffffff'), { shadow: hex('000000') });
  for (const [s, px, py, label] of place) {
    if (label) text(panel, label.slice(0, 12), px, py, hex('ffe9a0'), { shadow: hex('000000') });
    else panel.blit(s, px, py);
  }
  panels.push(panel);
}
const H = panels.reduce((a, p) => a + p.h, 0);
const all = new Surface(SHEET_W, H);
let oy = 0;
for (const p of panels) { all.copy(p, 0, oy); oy += p.h; }
const up = upscale(all.w, all.h, all.px, scale);
writePNG(out, up.w, up.h, up.px);
console.log(`${out} ${up.w}x${up.h} (${eras.join(',')})`);
