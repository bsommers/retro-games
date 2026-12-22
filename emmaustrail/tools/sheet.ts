// Contact sheet of every sprite, for judging the art: node tools/sheet.ts [--only <substring>] [--scale <n>]
// Writes ../out/emmaus/sheet.png (relative to the project).
import { fileURLToPath } from 'node:url';
// @ts-ignore: plain JS helper shared by the repo's tools
import { writePNG } from '../../tools/png.mjs';
import { SPRITES } from '../src/gfx/sprites.ts';
import type { Sprite } from '../src/core/types.ts';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const only = arg('--only') ?? '';
const scale = Math.max(1, Number(arg('--scale') ?? 6) | 0);

// 3x5 font, 15 bits per glyph, row by row from the top left.
const GLYPHS: Record<string, number> = {
  a: 0x2bed, b: 0x6bae, c: 0x3923, d: 0x6b6e, e: 0x79a7, f: 0x79a4, g: 0x396b, h: 0x5bed, i: 0x7497, j: 0x126a,
  k: 0x5bad, l: 0x4927, m: 0x5fed, n: 0x6b6d, o: 0x2b6a, p: 0x6ba4, q: 0x2b73, r: 0x6bad, s: 0x388e, t: 0x7492,
  u: 0x5b6f, v: 0x5b6a, w: 0x5bfd, x: 0x5aad, y: 0x5a92, z: 0x72a7,
};

const blocks = [Object.entries(SPRITES.bosses), Object.entries(SPRITES.props)]
  .map((list, b) => ({
    list: list.filter(([id]) => id.includes(only)) as [string, Sprite][],
    cell: (b === 0 ? 48 : 20) * scale,
    cols: b === 0 ? 4 : 7,
  }))
  .filter((b) => b.list.length > 0);
if (blocks.length === 0) throw new Error(`no sprite matches "${only}"`);

const GAP = 12;
const LABEL = 22;
const width = Math.max(...blocks.map((b) => Math.min(b.cols, b.list.length) * (b.cell + GAP))) + GAP;
const height = blocks.reduce((h, b) => h + Math.ceil(b.list.length / b.cols) * (b.cell + LABEL + GAP), 0) + GAP * 2;
const px = new Uint8Array(width * height * 4);

const fill = (x: number, y: number, w: number, h: number, hex: string): void => {
  const v = parseInt(hex.slice(1), 16);
  for (let j = y; j < Math.min(y + h, height); j++) {
    for (let i = x; i < Math.min(x + w, width); i++) px.set([v >> 16, (v >> 8) & 255, v & 255, 255], (j * width + i) * 4);
  }
};
const text = (s: string, x: number, y: number): void => {
  [...s].forEach((ch, n) => {
    const bits = GLYPHS[ch] ?? 0;
    for (let i = 0; i < 15; i++) if ((bits >> (14 - i)) & 1) fill(x + n * 12 + (i % 3) * 3, y + Math.floor(i / 3) * 3, 3, 3, '#101018');
  });
};

fill(0, 0, width, height, '#77777f');
let top = GAP;
for (const b of blocks) {
  b.list.forEach(([id, s], n) => {
    const x = GAP + (n % b.cols) * (b.cell + GAP);
    const y = top + Math.floor(n / b.cols) * (b.cell + LABEL + GAP);
    const q = scale * 4;
    for (let j = 0; j < b.cell; j += q) {
      for (let i = 0; i < b.cell; i += q) {
        fill(x + i, y + j, Math.min(q, b.cell - i), Math.min(q, b.cell - j), ((i + j) / q) % 2 ? '#8a8a92' : '#7f7f87');
      }
    }
    s.rows.forEach((row, j) => {
      [...row].forEach((c, i) => {
        const colour = s.pal[c];
        if (colour) fill(x + i * scale, y + j * scale, scale, scale, colour);
      });
    });
    text(id, x, y + b.cell + 4);
  });
  top += Math.ceil(b.list.length / b.cols) * (b.cell + LABEL + GAP) + GAP;
}

const file = fileURLToPath(new URL('../../out/emmaus/sheet.png', import.meta.url));
writePNG(file, width, height, px);
console.log(`${file} ${width}x${height}`);
