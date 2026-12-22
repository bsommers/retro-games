// App icons, drawn with the sprite painter: node tools/icons.ts [--out <dir>]   (default: static)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore: plain JS helper shared by the repo's tools
import { writePNG } from '../../tools/png.mjs';
import { PAL, Painter } from '../src/gfx/sprites.ts';

const ICON_PAL: Record<string, string> = {
  ...PAL,
  1: '#0d1230', // navy sky, top to horizon
  2: '#17204a',
  3: '#2b2c5c',
  4: '#7a4a52',
  5: '#d98a35',
  6: '#ffc45a', // amber glow
  7: '#fff0b8',
  8: '#241a2c', // ground
  9: '#100c18', // silhouette
};

/** Full-bleed sky and ground on an n x n grid. */
function ground(n: number): Painter {
  const p = new Painter(n);
  const at = (f: number): number => Math.round(n * f);
  const bands: [number, string][] = [[0, '1'], [0.3, '2'], [0.48, '3'], [0.62, '4'], [0.72, '5']];
  for (const [f, c] of bands) p.rect(0, at(f), n, n - at(f), c);
  for (let i = 1; i < bands.length; i++) {
    const [f, c] = bands[i] as [number, string];
    const above = (bands[i - 1] as [number, string])[1];
    p.dither(above, c, 0, at(f) - 2, n, 2);
  }
  p.rect(0, at(0.8), n, n - at(0.8), '8');
  p.line(0, at(0.8), n - 1, at(0.8), '4');
  // the lit road to the door
  p.poly([[at(0.62), at(0.81)], [at(0.74), at(0.81)], [at(0.6), n - 1], [at(0.2), n - 1]], '4');
  for (const [x, y] of [[0.09, 0.1], [0.27, 0.06], [0.45, 0.14], [0.9, 0.08], [0.14, 0.3], [0.93, 0.27], [0.7, 0.05]] as const) p.px(at(x), at(y), '7');
  return p;
}

/** The datacenter and the pilgrim, on a transparent 64 x 64 grid. */
function subject(): Painter {
  const p = new Painter(64);
  // datacenter: a lit hall with a dome of cooling towers
  p.part((q) => {
    q.rect(28, 28, 32, 23, '3');
    q.rect(33, 21, 9, 8, '3').rect(46, 16, 9, 13, '3');
    q.rect(33, 21, 9, 2, '6').rect(46, 16, 9, 2, '6');
    q.rect(28, 28, 32, 2, '6');
    for (let y = 33; y <= 41; y += 4) for (let x = 31; x <= 55; x += 5) q.rect(x, y, 3, 2, (x + y) % 3 === 0 ? '7' : '6');
    q.rect(40, 44, 9, 7, '7').rect(42, 46, 5, 5, '6');
  }, '6');
  p.dots('6', [[36, 17], [37, 15], [36, 13], [50, 12], [51, 10], [50, 8]]).dots('5', [[37, 17], [51, 12], [52, 8]]);
  // hooded pilgrim robot in silhouette, rim-lit from the datacenter
  const hero = new Painter(64);
  hero.poly([[14, 29], [26, 29], [30, 38], [33, 57], [6, 57], [10, 39]], '9'); // cloak
  hero.ellipse(20, 21, 10, 11, '9'); // hood
  hero.poly([[13, 14], [9, 8], [20, 10]], '9');
  hero.rect(11, 56, 7, 5, '9').rect(23, 56, 7, 5, '9');
  hero.line(27, 35, 37, 39, '9', 4); // arm
  hero.line(38, 17, 38, 60, '9', 3); // staff
  hero.ellipse(39, 15, 4, 4, '9');
  hero.outline('6');
  p.stamp(hero);
  p.ellipse(23, 22, 6, 6, 'K'); // face plate in the hood
  p.rect(20, 20, 3, 4, 't').rect(26, 20, 3, 4, 't').dots('w', [[20, 20], [26, 20]]);
  p.line(21, 26, 26, 26, 'x');
  p.ellipse(39, 15, 2, 2, '6').dots('7', [[38, 14], [39, 14], [38, 15]]);
  p.rect(36, 37, 6, 4, 'x').dots('W', [[36, 37], [37, 37]]);
  p.line(13, 33, 10, 52, '3').line(19, 36, 18, 54, '3').line(13, 31, 26, 40, 'Y', 2);
  return p;
}

interface Image { size: number; data: Uint8Array }

/** Upscale a painter by k, then crop the centre `size` x `size`. Every pixel is opaque. */
function render(p: Painter, k: number, size: number): Image {
  const data = new Uint8Array(size * size * 4);
  const off = Math.floor((p.w * k - size) / 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = p.get(Math.floor((x + off) / k), Math.floor((y + off) / k));
      const v = parseInt((ICON_PAL[c] ?? '#0d1230').slice(1), 16);
      data.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * size + x) * 4);
    }
  }
  return { size, data };
}

const full = ground(64).stamp(subject());

/** The maskable icon: full-bleed background, subject shrunk into the central 60%. */
function maskable(): Image {
  const bg = render(ground(103), 5, 512);
  const s = subject();
  const k = 5;
  const off = (512 - 64 * k) / 2;
  for (let y = 0; y < 64 * k; y++) {
    for (let x = 0; x < 64 * k; x++) {
      const c = s.get(Math.floor(x / k), Math.floor(y / k));
      if (c === '.') continue;
      const v = parseInt((ICON_PAL[c] as string).slice(1), 16);
      bg.data.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((y + off) * 512 + x + off) * 4);
    }
  }
  return bg;
}

/** Drawn separately at 32 px so the face and staff survive. */
function favicon(): Painter {
  const p = ground(32);
  p.part((q) => {
    q.rect(17, 14, 13, 12, '3').rect(22, 8, 6, 7, '3').rect(17, 14, 13, 1, '6').rect(22, 8, 6, 1, '6');
    for (const y of [17, 21]) for (const x of [22, 26]) q.rect(x, y, 2, 2, '6');
  }, '6');
  p.part((q) => {
    q.poly([[6, 14], [13, 14], [16, 29], [2, 29]], '9');
    q.ellipse(9, 10, 6, 6, '9');
    q.line(19, 8, 19, 29, '9', 2).line(13, 18, 18, 19, '9', 2);
  }, '6');
  p.rect(7, 8, 7, 6, 'K').rect(8, 9, 2, 3, 't').rect(12, 9, 2, 3, 't');
  p.rect(18, 5, 4, 4, '6').dots('7', [[19, 6], [20, 6]]);
  return p;
}

const i = process.argv.indexOf('--out');
const root = fileURLToPath(new URL('..', import.meta.url));
const dir = path.resolve(root, (i < 0 ? undefined : process.argv[i + 1]) ?? 'static');
const icons: [string, Image][] = [
  ['icon-192.png', render(full, 3, 192)],
  ['icon-512.png', render(full, 8, 512)],
  ['icon-maskable-512.png', maskable()],
  ['apple-touch-icon.png', render(full, 3, 180)],
  ['favicon.png', render(favicon(), 1, 32)],
];
for (const [name, img] of icons) writePNG(path.join(dir, name), img.size, img.size, img.data);
console.log(`wrote ${icons.length} icons to ${dir}`);
