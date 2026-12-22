// One master palette, authored in natural colours, graded per era. Every sprite and backdrop is baked
// through the graded palette, so switching era recolours the whole game (like swapping the monitor).
import { KEYS, ci } from '../core/pix.ts';
import { rgb, type Color } from '../core/surface.ts';
import type { EraId } from './config.ts';

/** key -> natural colour. Order matches KEYS ('0'-'9', 'a'-'z'). */
export const BASE: Record<string, string> = {
  '0': '0b0b12', // black
  '1': '1b1f3b', // dark navy
  '2': '2a3a6e', // navy
  '3': '3f6fd1', // blue
  '4': '6fb7f2', // sky
  '5': 'bfe6ff', // ice
  '6': 'ffffff', // white
  '7': 'd9dee8', // pale grey
  '8': '9aa3b5', // grey
  '9': '5a6072', // dark grey
  a: '2e3140', // charcoal
  b: '3d2418', // dark brown
  c: '6b3e23', // brown
  d: 'b5651d', // ginger
  e: 'd9a066', // tan
  f: 'f4e3b5', // cream
  g: '134d2b', // dark green
  h: '1f8a3b', // green
  i: '5fcf4a', // lime
  j: 'a6f0b0', // mint
  k: '7a0f1c', // dark red
  l: 'd42a2a', // red
  m: 'ff5a4a', // bright red
  n: 'ff9ab0', // pink
  o: 'f08a24', // orange
  p: 'f7c531', // gold
  q: 'fff27a', // yellow
  r: '3b1f5e', // dark purple
  s: '7a3fc0', // purple
  t: 'b98af0', // violet
  u: 'e23fa0', // magenta
  v: '1fa6a6', // teal
  w: '5fe8e8', // cyan
  x: 'f2b890', // skin
  y: 'c9825a', // skin shade
  z: '16161d', // coal
};

type RGB = [number, number, number];
const clamp8 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const lum = (c: RGB): number => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const lerp3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function saturate(c: RGB, k: number): RGB { const l = lum(c); return [l + (c[0] - l) * k, l + (c[1] - l) * k, l + (c[2] - l) * k]; }
const hx = (s: string): RGB => { const n = parseInt(s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** Earth pigments for the Ancient era: everything snaps toward what a mosaic or a cave wall could hold. */
const PIGMENTS: RGB[] = ['1c1714', '3b2a20', '7a4426', 'b5532c', 'd49a3a', 'e8c98a', 'f3ead2', 'cdbf9f', '8c8474', '5a5750',
  '3f7d5a', '2c4a33', '7fb8a0', '2b4a8c', '1b2748', '6f97c9', 'a32a2a', 'd4452a', '5b2a5e', '9a7bb0', 'e8b93a', 'b9d9e8'].map(hx);

function nearest(c: RGB, set: RGB[]): RGB {
  let best = set[0]!, bd = Infinity;
  for (const p of set) {
    const d = (p[0] - c[0]) ** 2 * 0.3 + (p[1] - c[1]) ** 2 * 0.59 + (p[2] - c[2]) ** 2 * 0.11;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** Era colour grade for one natural colour. Pure, so the Node tools and the browser agree. */
export function grade(era: EraId, c: RGB): RGB {
  switch (era) {
    case 'classic': {
      // Arcade tube: push saturation, then snap each channel toward six levels.
      const s = saturate(c, 1.3);
      const q = s.map((v) => Math.round(clamp8(v) / 51) * 51) as RGB;
      return lerp3(s, q, 0.7);
    }
    case 'victorian': {
      // Hand-tinted plate: mostly sepia, with a little of the original pigment left in.
      const l = lum(c);
      const sepia: RGB = [l * 1.08 + 14, l * 0.9 + 8, l * 0.64 + 2];
      return lerp3(saturate(c, 0.8), sepia, 0.6);
    }
    case 'modern': {
      // LED signage: hot saturation, shadows fall to violet, highlights lean cyan.
      const s = saturate(c, 1.55), l = lum(s) / 255;
      const sh = lerp3(s, [46, 12, 92], 0.42 * (1 - l) * (1 - l));
      return lerp3(sh, [170, 255, 250], 0.14 * l * l);
    }
    case 'ancient':
      return lerp3(c, nearest(c, PIGMENTS), 0.82);
  }
}

/** Graded palette indexed like PixBuf data: index 0 is transparent, 1..36 follow KEYS. */
export function makePalette(era: EraId): Uint32Array {
  const pal = new Uint32Array(KEYS.length + 1);
  for (let i = 0; i < KEYS.length; i++) {
    const g = grade(era, hx(BASE[KEYS.charAt(i)]!));
    pal[i + 1] = rgb(clamp8(g[0]), clamp8(g[1]), clamp8(g[2]));
  }
  return pal;
}

/** Grade an arbitrary hex colour for the era (backdrops use colours outside the master palette). */
export function gradeHex(era: EraId, s: string): Color {
  const g = grade(era, hx(s.charAt(0) === '#' ? s.slice(1) : s));
  return rgb(clamp8(g[0]), clamp8(g[1]), clamp8(g[2]));
}

/** Colour of a palette key in a graded palette. */
export const pc = (pal: Uint32Array, key: string): Color => pal[ci(key)]!;
