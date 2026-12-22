// Sky, the two scrolling terrain layers and the ground strip. Each layer is painted once into a tileable strip.
import type { Terrain } from '../core/types.ts';
import { makeRng } from '../core/rng.ts';
import type { Rng } from '../core/rng.ts';
import { disc, makeBuffer, noise, peak, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import { mix } from './palette.ts';
import type { Paint } from './palette.ts';

export const H = 120;
/** Where the ground strip begins. */
export const GROUND = 90;
/** Width of a tileable layer; wider than any logical screen. */
export const PERIOD = 480;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function paintSky(ctx: Ctx, w: number, p: Paint, bottom = GROUND): void {
  const n = p.sky.length - 1;
  const bandH = bottom / n;
  for (let band = 0; band < n; band++) {
    const y0 = Math.round(band * bandH), y1 = Math.round((band + 1) * bandH);
    rect(ctx, p.sky[band]!, 0, y0, w, y1 - y0);
    // Ordered dither: the lower half of each band fades into the next colour.
    ctx.fillStyle = p.sky[band + 1]!;
    const fade = Math.min(10, y1 - y0);
    for (let y = y1 - fade; y < y1; y++) {
      const level = ((y - (y1 - fade) + 1) / (fade + 1)) * 16;
      for (let x = 0; x < w; x++) if (BAYER[(y & 3) * 4 + (x & 3)]! < level) ctx.fillRect(x, y, 1, 1);
    }
  }
  rect(ctx, p.sky[n]!, 0, bottom, w, H - bottom);
}

/** Smooth tileable height noise in [-1, 1]. */
function ridge(rng: Rng, octaves: [number, number][]): (x: number) => number {
  const parts = octaves.map(([freq, amp]) => ({ freq, amp, phase: rng.next() * Math.PI * 2 }));
  const total = parts.reduce((a, b) => a + b.amp, 0);
  return (x) => {
    let v = 0;
    for (const o of parts) v += Math.sin((x / PERIOD) * Math.PI * 2 * o.freq + o.phase) * o.amp;
    return v / total;
  };
}

/** Fill from a height function down to `bottom`, with an optional lighter crest. */
function land(ctx: Ctx, height: (x: number) => number, color: string, bottom: number, crest?: string, crestH = 1): void {
  for (let x = 0; x < PERIOD; x++) {
    const top = Math.round(height(x));
    rect(ctx, color, x, top, 1, bottom - top);
    if (crest) rect(ctx, crest, x, top, 1, crestH);
  }
}

/** Run `fn` at x and at its wrapped copies, so shapes cross the seam cleanly. */
function wrap(x: number, fn: (x: number) => void): void {
  fn(x); fn(x - PERIOD); fn(x + PERIOD);
}

function scatter(rng: Rng, gapLo: number, gapHi: number, fn: (x: number, i: number) => void): void {
  let i = 0;
  for (let x = rng.int(0, gapLo); x < PERIOD - gapLo / 2; x += rng.int(gapLo, gapHi)) { wrap(x, (at) => fn(at, i)); i++; }
}

function conifer(ctx: Ctx, x: number, base: number, h: number, dark: string, lit: string, snow?: string): void {
  rect(ctx, dark, x, base - 2, 1, 3);
  const tiers = 3;
  for (let t = 0; t < tiers; t++) {
    const th = Math.ceil(h / 2.4);
    const tb = base - 2 - Math.round((t * (h - th - 1)) / (tiers - 1));
    const half = Math.max(2, Math.round(h / 3.2) - t);
    peak(ctx, dark, x, tb, half, th);
    rect(ctx, lit, x - half + 1, tb - 1, half - 1, 1);
    if (snow) rect(ctx, snow, x - 1, tb - th, 2, 2);
  }
}

function deadTree(ctx: Ctx, rng: Rng, x: number, base: number, h: number, color: string): void {
  rect(ctx, color, x, base - h, 2, h);
  for (let i = 0; i < 4; i++) {
    const y = base - h + 1 + Math.floor((i * h) / 6), dir = i % 2 ? 1 : -1, len = rng.int(2, 5);
    for (let j = 1; j <= len; j++) rect(ctx, color, x + (dir > 0 ? 1 : 0) + dir * j, y - Math.floor(j * 0.7), 1, 1);
  }
}

function building(ctx: Ctx, rng: Rng, p: Paint, x: number, base: number, w: number, h: number, body: string, litChance: number): void {
  const top = base - h;
  rect(ctx, body, x, top, w, h);
  rect(ctx, mix(body, '#ffffff', 0.12), x, top, w, 1);
  if (rng.chance(0.35)) rect(ctx, body, x + rng.int(1, Math.max(1, w - 3)), top - 4, 1, 4);
  const off = mix(body, '#000000', 0.3);
  const on = p.lamps ? p.e(rng.chance(0.25) && p.era === 'modern' ? '#6cf2ff' : '#ffd97a') : p.c('#a8cfe0');
  const chance = p.lamps ? litChance : litChance * 0.6;
  for (let wy = top + 3; wy < base - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) rect(ctx, rng.chance(chance) ? on : off, wx, wy, 1, 2);
}

function palm(ctx: Ctx, p: Paint, x: number, base: number, h: number): void {
  const trunk = p.c('#7a5230'), leaf = p.c('#2f8a4a'), leaf2 = p.c('#1f6a40');
  let tx = x;
  for (let i = 0; i < h; i++) { tx = x + Math.round((i * i) / (h * 3)); rect(ctx, trunk, tx, base - i, 2, 1); }
  const cx = tx + 1, cy = base - h;
  for (const [dx, dy, len] of [[-1, 0.5, 9], [1, 0.5, 9], [-1, -0.3, 7], [1, -0.3, 7], [0, -1, 4]] as const) {
    for (let j = 0; j < len; j++) {
      rect(ctx, j % 2 ? leaf : leaf2, cx + dx * j, cy + Math.round(dy * j + (j * j) / 14) - 1, 2, 2);
    }
  }
  disc(ctx, p.c('#5a3a20'), cx - 1, cy + 1, 1);
}

export interface Layers {
  far: HTMLCanvasElement;
  near: HTMLCanvasElement;
  ground: HTMLCanvasElement;
  /** Scroll factors relative to the ground. */
  farRate: number;
  nearRate: number;
}

export function paintLayers(terrain: Terrain, seed: number, p: Paint): Layers {
  const rng = makeRng((seed ^ 0x5eed) >>> 0);
  const [far, f] = makeBuffer(PERIOD, H);
  const [near, n] = makeBuffer(PERIOD, H);
  const [ground, g] = makeBuffer(PERIOD, H);
  const haze = (hex: string, t = 0.42): string => mix(p.c(hex), p.horizon, t);
  const c = p.c;

  const groundStrip = (top: string, body: string, deep: string, speck: string, path: string, edge = true): void => {
    rect(g, c(body), 0, GROUND, PERIOD, H - GROUND);
    if (edge) rect(g, c(top), 0, GROUND, PERIOD, 2);
    rect(g, c(deep), 0, 112, PERIOD, H - 112);
    // The beaten track the party walks on.
    rect(g, c(path), 0, 101, PERIOD, 8);
    rect(g, mix(c(path), c(deep), 0.5), 0, 108, PERIOD, 1);
    for (let i = 0; i < 620; i++) {
      const x = rng.int(0, PERIOD - 1), y = rng.int(GROUND + 2, H - 1);
      const onPath = y >= 101 && y < 109;
      rect(g, onPath ? mix(c(path), c(deep), 0.55) : c(i % 3 ? speck : deep), x, y, rng.int(1, 2), 1);
    }
  };
  const tufts = (color: string, gap: number): void => scatter(rng, gap, gap * 3, (x) => {
    const y = 93 + Math.floor(noise(x + PERIOD, 3) * 6);
    rect(g, c(color), x, y, 1, 2); rect(g, c(color), x + 2, y - 1, 1, 3); rect(g, c(color), x + 4, y, 1, 2);
  });

  let farRate = 0.18, nearRate = 0.45;
  switch (terrain) {
    case 'plains': {
      const a = ridge(rng, [[3, 1], [7, 0.4]]), b = ridge(rng, [[4, 1], [9, 0.5]]);
      land(f, (x) => 72 + a(x) * 9, haze('#4f8a6a'), GROUND, haze('#77aa72'), 2);
      const hill = (x: number): number => 84 + b(x) * 5;
      land(n, hill, c('#4c8c44'), GROUND, c('#7cb850'));
      scatter(rng, 60, 130, (x) => { disc(n, c('#2e6438'), x, 76, 5); disc(n, c('#3c7a3c'), x - 1, 74, 3); rect(n, c('#5a3c28'), x, 80, 2, 8); });
      for (let x = 4; x < PERIOD; x += 16) { rect(n, c('#7a5a3c'), x, 82, 2, 9); rect(n, c('#a98458'), x, 82, 2, 1); }
      rect(n, c('#8a6844'), 0, 84, PERIOD, 1); rect(n, c('#6a4c34'), 0, 87, PERIOD, 1);
      groundStrip('#8ccc50', '#5a9a3e', '#3c6e34', '#76b446', '#b89460');
      tufts('#8ccc50', 9);
      break;
    }
    case 'forest': {
      const a = ridge(rng, [[2, 1], [5, 0.5]]);
      land(f, (x) => 68 + a(x) * 7, haze('#2c5a50'), GROUND);
      scatter(rng, 5, 9, (x) => conifer(f, x, Math.round(70 + a(x + PERIOD) * 7) + 3, rng.int(9, 17), haze('#2c5a50'), haze('#2c5a50')));
      land(n, (x) => 88 + a(x * 2) * 2, c('#1c4030'), GROUND);
      scatter(rng, 11, 26, (x) => conifer(n, x, 90, rng.int(18, 38), c('#1a4232'), c('#2f6a44')));
      groundStrip('#4c8440', '#35602f', '#213f26', '#487a38', '#8a6a46');
      tufts('#5c9444', 8);
      break;
    }
    case 'city': {
      scatter(rng, 14, 26, (x) => building(f, rng, p, x, GROUND, rng.int(12, 24), rng.int(24, 56), haze('#4a5478', 0.35), 0.28));
      scatter(rng, 20, 44, (x) => building(n, rng, p, x, GROUND, rng.int(16, 28), rng.int(12, 32), c('#4c4658'), 0.4));
      scatter(rng, 54, 80, (x) => {
        rect(n, c('#22222c'), x, 68, 1, 22); rect(n, c('#22222c'), x, 68, 4, 1);
        rect(n, p.lamps ? p.e('#ffe9a0') : c('#d0d0c0'), x + 3, 69, 2, 2);
      });
      groundStrip('#b8b8b0', '#6a6a72', '#44444e', '#7a7a80', '#8c8a88');
      for (let x = 0; x < PERIOD; x += 12) { rect(g, c('#55555e'), x, 92, 1, 9); rect(g, c('#d8c060'), x, 115, 6, 1); }
      break;
    }
    case 'desert': {
      const a = ridge(rng, [[4, 1], [9, 0.4]]), b = ridge(rng, [[3, 1], [7, 0.3]]);
      land(f, () => 82, haze('#c0784c'), GROUND);
      scatter(rng, 50, 100, (x) => {
        const w = rng.int(18, 44), h = rng.int(14, 32), body = haze('#b0603c', 0.3);
        rect(f, body, x, 82 - h, w, h); peak(f, body, x, 82, 5, h - 1); peak(f, body, x + w, 82, 7, h - 3);
        rect(f, haze('#e09a60', 0.3), x, 82 - h, w, 2);
        for (let y = 82 - h + 6; y < 80; y += 6) rect(f, haze('#8c4834', 0.35), x - 1, y, w + 3, 1);
      });
      land(n, (x) => 84 + a(x) * 5, c('#d89a58'), GROUND, c('#f4c478'), 2);
      scatter(rng, 70, 140, (x) => {
        const col = c('#3c7a4a'), y = 90, h = rng.int(12, 20);
        rect(n, col, x, y - h, 3, h); rect(n, col, x - 4, y - h + 6, 4, 2); rect(n, col, x - 4, y - h + 2, 2, 5);
        rect(n, col, x + 3, y - h + 9, 4, 2); rect(n, col, x + 5, y - h + 5, 2, 5); rect(n, c('#66a860'), x, y - h, 1, h);
      });
      groundStrip('#f4c878', '#dca45c', '#b47c44', '#eebc70', '#c89458');
      for (let i = 0; i < 70; i++) rect(g, c('#f8d890'), rng.int(0, PERIOD - 1), rng.int(94, 99), rng.int(4, 12), 1);
      break;
    }
    case 'beach': {
      rect(f, haze('#2a6ea8', 0.2), 0, 68, PERIOD, GROUND - 68);
      rect(f, mix(p.horizon, '#ffffff', 0.25), 0, 68, PERIOD, 1);
      for (let i = 0; i < 160; i++) rect(f, haze(i % 2 ? '#64a8d0' : '#1e588c', 0.2), rng.int(0, PERIOD), rng.int(70, 88), rng.int(3, 10), 1);
      scatter(rng, 160, 240, (x) => { peak(f, haze('#3a6a58'), x, 69, 18, 8); peak(f, haze('#3a6a58'), x + 12, 69, 12, 5); });
      const a = ridge(rng, [[12, 1], [23, 0.6]]);
      land(n, (x) => 87 + a(x) * 1.6, c('#3c9ab8'), GROUND, c('#f0fbff'), 2);
      scatter(rng, 55, 130, (x) => palm(n, p, x, 93, rng.int(22, 34)));
      groundStrip('#fae6b0', '#e8c888', '#c8a468', '#f6dca0', '#d4b078');
      scatter(rng, 14, 40, (x) => rect(g, c(rng.pick(['#f08878', '#ffffff', '#9a7a58'])), x, rng.int(93, 99), 2, 1));
      break;
    }
    case 'sea': {
      rect(f, haze('#246298', 0.25), 0, 68, PERIOD, H - 68);
      rect(f, mix(p.horizon, '#ffffff', 0.25), 0, 68, PERIOD, 1);
      for (let i = 0; i < 170; i++) rect(f, haze(i % 2 ? '#5a9cc8' : '#174a7c', 0.2), rng.int(0, PERIOD), rng.int(70, 90), rng.int(3, 10), 1);
      scatter(rng, 180, 260, (x) => { peak(f, haze('#3a6a58'), x, 69, 14, 6); });
      const a = ridge(rng, [[16, 1], [29, 0.5]]), b = ridge(rng, [[20, 1], [33, 0.4]]);
      land(n, (x) => 87 + a(x) * 3, c('#1e5a90'), H, c('#6ab4d8'));
      land(g, (x) => 103 + b(x) * 3, c('#174878'), H, c('#8cd0e8'));
      for (let i = 0; i < 90; i++) rect(g, c(i % 3 ? '#2a6aa0' : '#0e325c'), rng.int(0, PERIOD), rng.int(108, 119), rng.int(4, 12), 1);
      nearRate = 0.6;
      break;
    }
    case 'mountain': {
      scatter(rng, 30, 62, (x) => {
        const h = rng.int(28, 56), w = Math.round(h * rng.range(0.65, 0.95));
        peak(f, haze('#56648c', 0.35), x, GROUND, w, h);
        const cap = Math.round(h * 0.28);
        peak(f, haze('#eef2ff', 0.25), x, GROUND - h + cap, Math.round((w * cap) / h), cap);
        for (let i = 0; i < 3; i++) rect(f, haze('#eef2ff', 0.25), x - 3 + i * 3, GROUND - h + cap, 1, 3 + (i % 2) * 2);
      });
      const a = ridge(rng, [[3, 1], [8, 0.5], [17, 0.25]]);
      const slope = (x: number): number => 77 + a(x) * 11;
      land(n, slope, c('#5c5058'), GROUND, c('#8c7c78'), 2);
      scatter(rng, 90, 150, (x) => {
        // Switchbacks climbing the slope.
        for (let leg = 0; leg < 3; leg++) for (let i = 0; i < 22; i++) {
          const lx = x + (leg % 2 ? 22 - i : i), ly = 89 - leg * 4 - Math.floor(i / 6);
          if (ly > slope(lx + PERIOD) + 1) rect(n, c('#c8b498'), lx, ly, 1, 1);
        }
      });
      scatter(rng, 26, 70, (x) => conifer(n, x, 90, rng.int(9, 15), c('#24463c'), c('#3c6a50')));
      groundStrip('#a89880', '#76686a', '#50464e', '#8c7e78', '#a48c70');
      scatter(rng, 18, 50, (x) => { const y = rng.int(94, 99); rect(g, c('#948688'), x, y, 4, 2); rect(g, c('#beb0a8'), x + 1, y - 1, 2, 1); });
      break;
    }
    case 'snow': {
      const a = ridge(rng, [[3, 1], [7, 0.5]]), b = ridge(rng, [[4, 1], [10, 0.4]]);
      land(f, (x) => 72 + a(x) * 11, haze('#c4d4ee', 0.3), GROUND, haze('#ffffff', 0.2), 2);
      land(n, (x) => 84 + b(x) * 5, c('#d4e2f4'), GROUND, c('#ffffff'), 2);
      scatter(rng, 30, 80, (x, i) => {
        if (i % 3 === 0) conifer(n, x, 90, rng.int(14, 24), c('#2a4a58'), c('#48707c'), c('#ffffff'));
        else deadTree(n, rng, x, 90, rng.int(14, 26), c('#4a3c48'));
      });
      groundStrip('#ffffff', '#dce8f8', '#b0c4e0', '#ffffff', '#c0d0e8');
      break;
    }
    case 'ice': {
      const a = ridge(rng, [[5, 1], [11, 0.4]]);
      // A far glow on the horizon behind the shelf.
      for (let i = 0; i < 6; i++) rect(f, mix(p.horizon, p.e('#8cf4e0'), 0.14 * (i + 1)), 0, 58 + i * 3, PERIOD, 3);
      land(f, (x) => 74 + (Math.round(a(x) * 3) * 2), haze('#7cb0d8', 0.25), GROUND, haze('#f0fcff', 0.15), 2);
      for (let x = 0; x < PERIOD; x += 7) rect(f, haze('#5a8cc0', 0.25), x + rng.int(0, 4), 79, 1, rng.int(4, 11));
      scatter(rng, 26, 60, (x) => {
        const h = rng.int(7, 17), lean = rng.chance(0.5) ? 1 : -1, w = rng.int(7, 15);
        for (let i = 0; i < h; i++) {
          const ww = Math.max(1, Math.round((w * (h - i)) / h)), sx = x + lean * Math.floor(i / 2);
          rect(n, c('#a8d4f0'), sx, 90 - i, ww, 1); rect(n, c('#f4feff'), lean > 0 ? sx : sx + ww - 2, 90 - i, 2, 1);
          rect(n, c('#6c9cc8'), lean > 0 ? sx + ww - 2 : sx, 90 - i, 2, 1);
        }
      });
      groundStrip('#f4feff', '#b4d8f0', '#80acd4', '#e0f4ff', '#9cc4e4');
      scatter(rng, 20, 50, (x) => { let cx = x, cy = rng.int(93, 116); for (let i = 0; i < 9; i++) { rect(g, c('#5c8cc0'), cx, cy, 2, 1); cx += 2; cy += rng.int(-1, 1); } });
      break;
    }
    case 'swamp': {
      const a = ridge(rng, [[4, 1], [9, 0.6]]);
      land(f, (x) => 76 + a(x) * 5, haze('#425848', 0.45), GROUND);
      scatter(rng, 16, 38, (x) => deadTree(f, rng, x, 80, rng.int(16, 30), haze('#2e4038', 0.5)));
      land(n, (x) => 89 + a(x * 3), c('#26382c'), GROUND);
      scatter(rng, 50, 96, (x) => deadTree(n, rng, x, 90, rng.int(24, 40), c('#2c2a28')));
      scatter(rng, 9, 24, (x) => {
        const h = rng.int(7, 14);
        rect(n, c('#6c8a48'), x, 90 - h, 1, h); rect(n, c('#587438'), x + 3, 92 - h, 1, h - 2);
        rect(n, c('#7a4c2c'), x, 90 - h, 1, 3);
      });
      groundStrip('#6c8440', '#44563a', '#2a3630', '#566a40', '#6e5c40');
      scatter(rng, 30, 70, (x) => {
        const w = rng.int(10, 24), y = rng.chance(0.5) ? rng.int(93, 98) : rng.int(111, 116);
        rect(g, c('#2a4a50'), x, y, w, 3); rect(g, c('#2a4a50'), x + 2, y - 1, w - 4, 5); rect(g, c('#7cb0a0'), x + 3, y, w >> 1, 1);
      });
      tufts('#90a850', 12);
      break;
    }
  }
  return { far, near, ground, farRate, nearRate };
}

/** Blit a tileable strip scrolled by `offset` pixels. */
export function blitLayer(ctx: Ctx, layer: HTMLCanvasElement, offset: number, w: number, dy = 0): void {
  const o = ((Math.floor(offset) % PERIOD) + PERIOD) % PERIOD;
  ctx.drawImage(layer, -o, dy);
  if (PERIOD - o < w) ctx.drawImage(layer, PERIOD - o, dy);
}
