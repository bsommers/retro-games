// 5x7 bitmap font, uppercase arcade style. Each glyph is 7 rows of 5 bits (hex pairs, MSB = left column).
import type { Color, Surface } from './surface.ts';

const G: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F',
  F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C',
  K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111', O: '0E11111111110E',
  P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404',
  U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404',
  Z: '1F01020408101F',
  '0': '0E11131519110E', '1': '040C040404040E', '2': '0E11010204081F', '3': '1E01010E01011E', '4': '02060A121F0202',
  '5': '1F101E0101110E', '6': '0608101E11110E', '7': '1F010204080808', '8': '0E11110E11110E', '9': '0E11110F01020C',
  ' ': '00000000000000', '.': '00000000000C0C', ',': '000000000C0408', '!': '04040404040004', '?': '0E110102040004',
  "'": '0C040800000000', '"': '0A0A0A00000000', '-': '0000001F000000', '+': '0004041F040400', ':': '000C0C000C0C00',
  '/': '01010204081010', '(': '02040808080402', ')': '08040202020408', '%': '18190204081303', '*': '0004150E150400',
  '<': '02040810080402', '>': '08040201020408', '=': '00001F001F0000', '#': '0A0A1F0A1F0A0A', '&': '0C12140815120D',
  _: '0000000000001F', ';': '000C0C000C0408',
  // Custom glyphs: ^ heart, ~ star, { left arrow, } right arrow, [ up arrow, ] down arrow, | bell, ` ornament,
  // @ snowflake, $ pause bars
  '^': '000A1F1F0E0400', '~': '04041F0E0E0A11', '{': '02060E1E0E0602', '}': '080C0E0F0E0C08',
  '[': '040E1F04040400', ']': '0004041F0E0400',
  '|': '040E0E0E1F0400', '`': '040E111111110E', '@': '15040E1F0E0415', $: '001B1B1B1B1B00',
};

const ROWS = new Map<string, Uint8Array>();
for (const [ch, hx] of Object.entries(G)) {
  const r = new Uint8Array(7);
  for (let i = 0; i < 7; i++) r[i] = parseInt(hx.slice(i * 2, i * 2 + 2), 16);
  ROWS.set(ch, r);
}

export const GLYPH_W = 6;
export const GLYPH_H = 7;

export interface TextOpts {
  scale?: number;
  /** 0 left (default), 0.5 centred, 1 right: `x` is the anchor. */
  align?: number;
  /** Drop shadow colour, drawn at (+scale, +scale). */
  shadow?: Color;
  /** Outline colour (4-neighbour). */
  outline?: Color;
}

export function textW(s: string, scale = 1): number { return s.length ? (s.length * GLYPH_W - 1) * scale : 0; }

function raw(dst: Surface, s: string, x: number, y: number, c: Color, k: number): void {
  for (let i = 0; i < s.length; i++) {
    const rows = ROWS.get(s.charAt(i)) ?? ROWS.get(s.charAt(i).toUpperCase()) ?? ROWS.get('?')!;
    const gx = x + i * GLYPH_W * k;
    for (let r = 0; r < 7; r++) {
      const bits = rows[r]!;
      if (!bits) continue;
      for (let b = 0; b < 5; b++) if (bits & (16 >> b)) dst.rect(gx + b * k, y + r * k, k, k, c);
    }
  }
}

export function text(dst: Surface, s: string, x: number, y: number, c: Color, o: TextOpts = {}): void {
  const k = o.scale ?? 1;
  x = Math.round(x - textW(s, k) * (o.align ?? 0)); y = Math.round(y);
  if (o.outline !== undefined) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) raw(dst, s, x + ox * k, y + oy * k, o.outline, k);
  if (o.shadow !== undefined) raw(dst, s, x + k, y + k, o.shadow, k);
  raw(dst, s, x, y, c, k);
}

/** Like `text`, but each of the seven glyph rows gets its own colour (logos with snow on top). */
export function textRows(dst: Surface, s: string, x: number, y: number, rows: readonly Color[], scale = 1, align = 0): void {
  x = Math.round(x - textW(s, scale) * align); y = Math.round(y);
  for (let i = 0; i < s.length; i++) {
    const g = ROWS.get(s.charAt(i)) ?? ROWS.get(s.charAt(i).toUpperCase()) ?? ROWS.get('?')!;
    const gx = x + i * GLYPH_W * scale;
    for (let r = 0; r < 7; r++) {
      const bits = g[r]!;
      if (!bits) continue;
      for (let b = 0; b < 5; b++) if (bits & (16 >> b)) dst.rect(gx + b * scale, y + r * scale, scale, scale, rows[r]!);
    }
  }
}

/** Greedy word wrap to a pixel width; returns lines. */
export function wrap(s: string, maxW: number, scale = 1): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (textW(t, scale) > maxW && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}
