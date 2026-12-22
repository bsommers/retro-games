// Procedural buildings and sights. Each is drawn in a local 48x48 box whose bottom edge (y=48) is the ground.
// `build` paints the still picture once; `live` adds the moving lights every frame.
import type { LandmarkId } from '../core/types.ts';
import { noise, peak, disc, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import { drawText } from './font.ts';
import { mix } from './palette.ts';
import type { Paint } from './palette.ts';

export const BOX = 48;

interface Landmark {
  build(g: Ctx, p: Paint, seed: number): void;
  live?(g: Ctx, p: Paint, t: number, seed: number): void;
}

const window_ = (p: Paint, lit: boolean): string => (lit ? (p.lamps ? p.e('#ffd36a') : p.c('#bfe0ee')) : p.c('#2c3450'));

/** A block with a shaded right side. */
function block(g: Ctx, p: Paint, x: number, y: number, w: number, h: number, colour: string): void {
  rect(g, p.c('#181420'), x - 1, y - 1, w + 2, h + 1);
  rect(g, p.c(colour), x, y, w, h);
  rect(g, p.c(mix(colour, '#000000', 0.28)), x + w - Math.max(2, w >> 3), y, Math.max(2, w >> 3), h);
  rect(g, p.c(mix(colour, '#ffffff', 0.3)), x, y, w, 1);
}

function roof(g: Ctx, p: Paint, cx: number, base: number, half: number, h: number, colour: string): void {
  peak(g, p.c('#181420'), cx, base, half + 1, h + 1);
  peak(g, p.c(colour), cx, base, half, h);
  for (let i = 3; i < h; i += 3) rect(g, p.c(mix(colour, '#000000', 0.3)), cx - Math.round((half * (h - i)) / h), base - i, Math.round((half * (h - i)) / h) * 2 + 1, 1);
}

function smoke(g: Ctx, p: Paint, x: number, y: number, t: number, big: boolean): void {
  g.fillStyle = p.c('#e0dce4');
  for (let i = 0; i < 4; i++) {
    const a = (t * 0.35 + i / 4) % 1;
    g.globalAlpha = 0.75 * (1 - a);
    const s = (big ? 4 : 2) + Math.round(a * (big ? 4 : 3));
    g.fillRect(Math.round(x + a * a * 8 - s / 2), Math.round(y - a * (big ? 12 : 10)), s, s - 1);
  }
  g.globalAlpha = 1;
}

function sign(g: Ctx, p: Paint, text: string, cx: number, y: number, ink: string, back: string): void {
  const w = text.length * 4 + 3, x = Math.round(cx - w / 2);
  rect(g, p.c('#181420'), x - 1, y - 1, w + 2, 9);
  rect(g, back, x, y, w, 7);
  drawText(g, text, x + 2, y + 1, ink);
}

export const LANDMARKS: Record<LandmarkId, Landmark> = {
  town: {
    build(g, p, seed) {
      const house = (x: number, w: number, h: number, wall: string, top: string, n: number): void => {
        block(g, p, x, 48 - h, w, h, wall);
        roof(g, p, x + (w >> 1), 48 - h, (w >> 1) + 2, 8, top);
        for (let wx = x + 2; wx < x + w - 3; wx += 5) rect(g, window_(p, noise(seed, wx + n) > 0.25), wx, 48 - h + 4, 3, 3);
        rect(g, p.c('#4a2c20'), x + (w >> 1) - 2, 40, 4, 8);
      };
      house(2, 14, 17, '#d8c4a0', '#a84438', 1);
      house(31, 15, 15, '#a8bcc4', '#4a5a88', 2);
      house(15, 17, 24, '#e8d8b0', '#8a3c50', 3);
      rect(g, p.c('#181420'), 26, 12, 4, 7); rect(g, p.c('#8a6a60'), 27, 13, 2, 6);
    },
    live(g, p, t) { smoke(g, p, 28, 10, t, false); },
  },
  hotel: {
    build(g, p, seed) {
      block(g, p, 6, 10, 30, 38, '#c8907c');
      rect(g, p.c('#181420'), 4, 6, 34, 4); rect(g, p.c('#8a4a50'), 5, 7, 32, 3);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const x = 9 + col * 6, y = 13 + row * 6;
        rect(g, window_(p, noise(seed + row, col) > 0.45), x, y, 3, 4);
        rect(g, p.c('#f0d8c8'), x - 1, y + 4, 5, 1);
      }
      rect(g, p.c('#7a2c3c'), 13, 36, 16, 3);
      rect(g, p.c('#2c1c20'), 16, 39, 10, 9);
      rect(g, window_(p, true), 17, 40, 3, 8); rect(g, window_(p, true), 22, 40, 3, 8);
      rect(g, p.c('#383040'), 42, 24, 2, 24);
    },
    live(g, p, t) {
      const inn = p.era === 'ancient' || p.era === 'victorian';
      drawText(g, inn ? 'INN' : 'HOTEL', inn ? 16 : 12, 1, p.e('#ffd36a'));
      const flicker = noise(Math.floor(t * 7), 5) > 0.16;
      // The vacancy sign, hanging off the side, not to be believed.
      rect(g, p.c('#181420'), 17, 29, 31, 9);
      drawText(g, 'VACANCY', 19, 31, flicker ? p.e('#ff5a7a') : p.c('#5a2838'));
      if (flicker) { g.globalAlpha = 0.2; rect(g, p.e('#ff5a7a'), 15, 27, 35, 13); g.globalAlpha = 1; }
    },
  },
  store: {
    build(g, p, seed) {
      block(g, p, 6, 22, 36, 26, '#d0b080');
      block(g, p, 10, 13, 28, 9, '#a07850');
      sign(g, p, 'STORE', 24, 14, p.e('#ffe9a8'), p.c('#24485a'));
      for (let i = 0; i < 10; i++) {
        const col = p.c(i % 2 ? '#f0e8d8' : '#c04848');
        rect(g, col, 4 + i * 4, 25, 4, 5); rect(g, col, 5 + i * 4, 30, 2, 1);
      }
      rect(g, window_(p, true), 9, 33, 16, 11);
      for (let i = 0; i < 5; i++) rect(g, p.c(['#3a7a4a', '#a0442c', '#3a5a9a'][i % 3]!), 10 + i * 3, 39 - (noise(seed, i) > 0.5 ? 2 : 0), 2, 5);
      rect(g, p.c('#181420'), 16, 33, 1, 11);
      rect(g, p.c('#4a2c20'), 29, 34, 9, 14); rect(g, p.e('#ffd36a'), 35, 41, 1, 2);
      rect(g, p.c('#8a5a34'), 1, 42, 6, 6); rect(g, p.c('#b8834c'), 1, 42, 6, 1);
    },
  },
  datacenter: {
    build(g, p) {
      const tower = (cx: number, top: number): void => {
        for (let y = top; y < 48; y++) {
          const k = (y - top) / (48 - top);
          const half = Math.round(5 + Math.abs(k - 0.35) * 5);
          rect(g, p.c('#181420'), cx - half - 1, y, half * 2 + 3, 1);
          rect(g, p.c('#b8bcc8'), cx - half, y, half * 2 + 1, 1);
          rect(g, p.c('#8a8ea4'), cx + half - 3, y, 4, 1);
        }
        rect(g, p.c('#d8dce4'), cx - 6, top, 13, 2);
      };
      tower(9, 14); tower(39, 19);
      block(g, p, 6, 28, 36, 20, '#6a7088');
      rect(g, p.c('#8c94ac'), 8, 25, 32, 3);
      for (let i = 0; i < 6; i++) rect(g, p.c('#10141f'), 9 + i * 5, 31, 4, 13);
      rect(g, p.c('#181420'), 20, 44, 8, 4);
    },
    live(g, p, t, seed) {
      const beat = Math.floor(t * 3);
      for (let i = 0; i < 6; i++) for (let row = 0; row < 6; row++) {
        const n = noise(seed + i * 7 + row, (beat + i + row * 2) >> 1);
        if (n < 0.35) continue;
        rect(g, p.e(n > 0.93 ? '#ffb040' : n > 0.6 ? '#50f0a0' : '#40c8ff'), 10 + i * 5, 32 + row * 2, n > 0.75 ? 2 : 1, 1);
      }
      smoke(g, p, 9, 12, t, true); smoke(g, p, 39, 17, t + 0.4, true);
    },
  },
  shrine: {
    build(g, p) {
      block(g, p, 3, 43, 42, 5, '#8a8490'); block(g, p, 7, 38, 34, 5, '#a49ca4');
      const server = (x: number, y: number, w: number): void => {
        block(g, p, x, y, w, 7, '#3c4458');
        for (let i = x + 2; i < x + w - 6; i += 2) rect(g, p.c('#181420'), i, y + 2, 1, 3);
      };
      server(10, 31, 28); server(13, 23, 22); server(16, 15, 16);
      roof(g, p, 24, 13, 12, 8, '#b8903c');
      rect(g, p.e('#ffe070'), 23, 0, 2, 5);
      for (const x of [5, 41]) { rect(g, p.c('#e8e0c8'), x, 32, 2, 6); }
    },
    live(g, p, t, seed) {
      const beat = Math.floor(t * 2);
      for (const [x, y, w] of [[10, 31, 28], [13, 23, 22], [16, 15, 16]] as const) {
        for (let i = 0; i < 2; i++) rect(g, p.e(noise(seed + y, beat + i) > 0.4 ? '#50f0a0' : '#206048'), x + w - 5 + i * 2, y + 3, 1, 1);
      }
      for (const x of [5, 41]) {
        const f = Math.floor(t * 8 + x) % 2;
        rect(g, p.e('#ffb040'), x, 29 + f, 2, 3 - f); rect(g, p.e('#fff0a0'), x, 31, 1, 1);
        g.globalAlpha = 0.2; disc(g, p.e('#ffb040'), x + 1, 30, 4); g.globalAlpha = 1;
      }
    },
  },
  bridge: {
    build(g, p) {
      // Water under the arches, then a stone deck with gate posts.
      rect(g, p.c('#285a80'), 0, 43, 48, 5);
      block(g, p, 0, 29, 48, 16, '#948890');
      for (const cx of [13, 35]) {
        disc(g, p.c('#181420'), cx, 43, 9);
        disc(g, p.c('#141828'), cx, 43, 8);
        rect(g, p.c('#285a80'), cx - 8, 44, 17, 4);
        rect(g, p.c('#6cb0d0'), cx - 5, 45, 8, 1);
      }
      rect(g, p.c('#285a80'), 0, 48, 48, 4);
      for (let x = 0; x < 48; x += 6) rect(g, p.c('#6a606c'), x, 31, 1, 3);
      for (let x = 2; x < 48; x += 5) rect(g, p.c('#584c58'), x, 25, 2, 4);
      rect(g, p.c('#b4a8ac'), 0, 24, 48, 2);
      block(g, p, 1, 15, 5, 10, '#a89ca0'); block(g, p, 42, 15, 5, 10, '#a89ca0');
    },
    live(g, p, t) {
      for (const x of [3, 44]) rect(g, p.e(Math.floor(t * 2) % 2 ? '#ffb040' : '#ff5050'), x, 12, 2, 2);
      for (let i = 0; i < 4; i++) rect(g, p.c('#8cd0e8'), (i * 13 + Math.floor(t * 6)) % 44, 46 + (i % 2), 3, 1);
    },
  },
  firewall: {
    build(g, p) {
      block(g, p, 1, 22, 46, 26, '#a0483c');
      for (let row = 0; row < 6; row++) {
        const y = 22 + row * 4;
        rect(g, p.c('#5c2830'), 1, y + 3, 46, 1);
        for (let x = 1 + (row % 2 ? 4 : 0); x < 47; x += 9) rect(g, p.c('#5c2830'), x, y, 1, 4);
      }
      rect(g, p.c('#241418'), 19, 32, 10, 16); rect(g, p.c('#241418'), 21, 30, 6, 2);
      sign(g, p, '403', 24, 23, p.e('#ff6a50'), p.c('#181420'));
    },
    live(g, p, t) {
      const beat = t * 9;
      for (let x = 1; x < 47; x += 2) {
        const h = 6 + Math.floor((Math.sin(x * 0.7 + beat * 0.9) + Math.sin(x * 1.9 - beat * 1.4)) * 3 + noise(x, Math.floor(beat)) * 8);
        const y = 22;
        rect(g, p.e('#d8381c'), x, y - h, 2, h);
        rect(g, p.e('#ff8a20'), x, y - (h * 2) / 3, 2, (h * 2) / 3);
        rect(g, p.e('#ffe060'), x, y - h / 3, 2, h / 3);
        if (noise(x, Math.floor(beat / 2)) > 0.86) rect(g, p.e('#ffb040'), x, y - h - 4, 1, 1);
      }
      g.globalAlpha = 0.16; disc(g, p.e('#ff8a20'), 24, 22, 22); g.globalAlpha = 1;
    },
  },
  tollbooth: {
    build(g, p) {
      block(g, p, 26, 20, 17, 28, '#d8b040');
      block(g, p, 23, 15, 23, 5, '#3c4a68');
      rect(g, window_(p, true), 29, 24, 11, 10);
      rect(g, p.c('#181420'), 32, 27, 5, 7); rect(g, p.c('#b8c4cc'), 33, 28, 3, 3);
      sign(g, p, 'TOLL', 35, 7, p.e('#ffe9a8'), p.c('#8a2c34'));
      for (let x = 27; x < 42; x += 4) rect(g, p.c('#181420'), x, 39, 2, 3);
      block(g, p, 20, 32, 4, 16, '#8a8e98');
    },
    live(g, p, t) {
      const lift = Math.max(0, Math.sin(t * 0.5)) * 3;
      for (let i = 0; i < 20; i++) {
        const x = 20 - i, y = 33 - Math.round((i * lift) / 10);
        rect(g, p.c('#181420'), x, y - 1, 1, 5);
        rect(g, p.c(Math.floor(i / 4) % 2 ? '#f0ece0' : '#d04040'), x, y, 1, 3);
      }
      rect(g, p.e(Math.floor(t * 1.5) % 2 ? '#ff4040' : '#601820'), 21, 29, 2, 2);
    },
  },
  lighthouse: {
    build(g, p) {
      peak(g, p.c('#5a5060'), 24, 48, 18, 7);
      for (let y = 14; y < 43; y++) {
        const half = 5 + Math.round(((y - 14) / 29) * 4);
        const band = Math.floor((y - 14) / 7) % 2;
        rect(g, p.c('#181420'), 23 - half, y, half * 2 + 3, 1);
        rect(g, p.c(band ? '#c84440' : '#ece8e0'), 24 - half, y, half * 2 + 1, 1);
        rect(g, p.c(band ? '#8a2c34' : '#b8b4bc'), 24 + half - 2, y, 3, 1);
      }
      block(g, p, 16, 12, 17, 2, '#383448');
      rect(g, p.c('#181420'), 19, 5, 11, 7);
      roof(g, p, 24, 5, 7, 4, '#383448');
      rect(g, p.c('#2c1c20'), 22, 36, 5, 7);
      rect(g, window_(p, true), 23, 23, 3, 3);
    },
    live(g, p, t) {
      const swing = Math.sin(t * 1.1);
      rect(g, p.e('#fff4a0'), 20, 6, 9, 5);
      rect(g, p.e('#ffffff'), 23 + Math.round(swing * 3), 7, 3, 3);
      if (!p.lamps && p.weather !== 'fog') return;
      g.fillStyle = p.e('#fff4a0');
      const dir = swing > 0 ? 1 : -1, len = Math.round(Math.abs(swing) * 46);
      g.globalAlpha = 0.22;
      for (let i = 5; i < len; i += 2) g.fillRect(24 + dir * i - 1, 8 - Math.floor(i / 9), 2, 2 + Math.floor(i / 5));
      g.globalAlpha = 1;
    },
  },
  igloo: {
    build(g, p) {
      disc(g, p.c('#4a648c'), 21, 47, 20);
      disc(g, p.c('#e4f0ff'), 21, 47, 19);
      disc(g, p.c('#ffffff'), 17, 42, 11);
      for (let r = 0; r < 4; r++) {
        const y = 46 - r * 5, half = Math.round(Math.sqrt(361 - (47 - y) * (47 - y)));
        rect(g, p.c('#96b4d8'), 21 - half, y, half * 2 + 1, 1);
        for (let x = 21 - half + 3 + (r % 2) * 4; x < 21 + half - 1; x += 8) rect(g, p.c('#96b4d8'), x, y - 4, 1, 4);
      }
      block(g, p, 33, 35, 13, 13, '#d0e0f4');
      disc(g, p.c('#181420'), 40, 42, 5); rect(g, p.c('#181420'), 35, 42, 11, 6);
      disc(g, p.e('#e89a40'), 40, 43, 3); rect(g, p.e('#e89a40'), 37, 43, 7, 5);
    },
    live(g, p, t) {
      g.globalAlpha = 0.14 + (Math.sin(t * 3) + 1) * 0.04; disc(g, p.e('#ffb040'), 40, 43, 8); g.globalAlpha = 1;
    },
  },
  cabin: {
    build(g, p, seed) {
      block(g, p, 7, 26, 34, 22, '#8a5a38');
      for (let y = 29; y < 48; y += 4) { rect(g, p.c('#5a3824'), 7, y, 34, 1); rect(g, p.c('#c08c58'), 5, y - 2, 2, 2); rect(g, p.c('#c08c58'), 41, y - 2, 2, 2); }
      roof(g, p, 24, 26, 22, 14, '#4c5a48');
      block(g, p, 33, 11, 5, 10, '#7a6a6c');
      rect(g, window_(p, true), 12, 32, 8, 7); rect(g, p.c('#181420'), 16, 32, 1, 7); rect(g, p.c('#181420'), 12, 35, 8, 1);
      rect(g, p.c('#3c2418'), 27, 33, 8, 15); rect(g, p.e('#ffd36a'), 33, 41, 1, 1);
      if (noise(seed, 1) > 0.5) rect(g, p.c('#d8d0c0'), 1, 43, 5, 5);
    },
    live(g, p, t) { smoke(g, p, 35, 9, t, false); },
  },
  cave: {
    build(g, p, seed) {
      for (let x = 0; x < 48; x++) {
        const h = Math.round(Math.sin((Math.PI * (x + 2)) / 52) * 34 + noise(seed, x >> 2) * 6);
        rect(g, p.c('#181420'), x, 47 - h, 1, h + 1);
        rect(g, p.c('#6c5c68'), x, 48 - h, 1, h);
        rect(g, p.c('#948490'), x, 48 - h, 1, 3);
      }
      for (let i = 0; i < 18; i++) rect(g, p.c('#514454'), 4 + noise(seed + 2, i) * 38, 24 + noise(i, seed) * 22, 4, 1);
      disc(g, p.c('#0a0610'), 24, 40, 11); rect(g, p.c('#0a0610'), 13, 40, 23, 8);
      for (let x = 17; x < 33; x += 4) peak(g, p.c('#948490'), x, 33, 1, 1);
      rect(g, p.c('#6c5c68'), 16, 29, 2, 6); rect(g, p.c('#6c5c68'), 29, 29, 2, 4);
    },
    live(g, p, t) {
      if (t % 5 > 0.2) { rect(g, p.e('#ffe060'), 20, 38, 2, 2); rect(g, p.e('#ffe060'), 27, 38, 2, 2); }
    },
  },
  dock: {
    build(g, p) {
      rect(g, p.c('#285a80'), 0, 40, 48, 8);
      block(g, p, 0, 34, 30, 3, '#a07850');
      for (let x = 2; x < 30; x += 8) { block(g, p, x, 34, 2, 14, '#6a4c34'); }
      for (let x = 3; x < 30; x += 3) rect(g, p.c('#6a4c34'), x, 34, 1, 3);
      block(g, p, 2, 22, 11, 12, '#8ca4b0'); roof(g, p, 7, 22, 8, 6, '#a84438');
      rect(g, window_(p, true), 5, 26, 4, 4);
    },
    live(g, p, t) {
      const bob = Math.sin(t * 1.8) > 0 ? 1 : 0;
      rect(g, p.c('#181420'), 39, 14 + bob, 1, 24);
      peak(g, p.c('#f0e8d8'), 40, 34 + bob, 6, 18);
      rect(g, p.c('#181420'), 30, 36 + bob, 19, 6); rect(g, p.c('#c84440'), 31, 37 + bob, 17, 2); rect(g, p.c('#8a5a34'), 33, 39 + bob, 13, 3);
      rect(g, p.c('#8cd0e8'), 29 + bob * 2, 43, 20, 1);
    },
  },
  island: {
    build(g, p) {
      rect(g, p.c('#2a6a90'), 0, 42, 48, 6);
      for (let x = 3; x < 45; x++) {
        const h = Math.round(Math.sin((Math.PI * (x - 3)) / 42) * 12);
        rect(g, p.c('#e8c888'), x, 43 - h, 1, h + 1);
        if (h > 6) rect(g, p.c('#3c8a48'), x, 43 - h, 1, h - 5);
      }
      for (let i = 0; i < 26; i++) rect(g, p.c('#7a5230'), 22 + Math.round((i * i) / 110), 31 - i, 2, 1);
      for (const [dx, dy] of [[-1, 0.6], [1, 0.6], [-1, -0.2], [1, -0.2]] as const) {
        for (let j = 0; j < 12; j++) rect(g, p.c(j % 2 ? '#2f8a4a' : '#1f6a40'), 29 + dx * j, 6 + Math.round(dy * j + (j * j) / 16), 2, 2);
      }
      // A crooked sign for the deprecated residents.
      rect(g, p.c('#6a4c34'), 13, 28, 2, 8); block(g, p, 8, 24, 13, 5, '#d8c4a0'); drawText(g, 'V0.9', 7, 24, p.c('#4a2c20'));
    },
    live(g, p, t) {
      for (let i = 0; i < 5; i++) rect(g, p.c('#d8f4ff'), (i * 11 + Math.floor(t * 3)) % 46, 44 + (i % 2) * 2, 3, 1);
    },
  },
  tower: {
    build(g, p) {
      const steel = p.c('#b0b4c4'), dark = p.c('#4c5068');
      for (let y = 4; y < 48; y++) {
        const half = 2 + Math.round(((y - 4) / 44) * 9);
        rect(g, steel, 23 - half, y, 2, 1); rect(g, dark, 24 + half, y, 2, 1);
        const k = (y - 4) % 8, x = -half + Math.round((k / 8) * half * 2);
        rect(g, dark, 24 + x, y, 1, 1); rect(g, steel, 24 - x, y, 1, 1);
        if (k === 0) rect(g, steel, 23 - half, y, half * 2 + 3, 1);
      }
      for (const [x, y] of [[17, 10], [28, 16]] as const) block(g, p, x, y, 4, 7, '#e0e0e8');
      block(g, p, 30, 40, 11, 8, '#8c7c70'); rect(g, window_(p, true), 33, 42, 3, 3);
    },
    live(g, p, t) {
      const on = Math.floor(t * 1.3) % 2 === 0;
      rect(g, p.e(on ? '#ff4040' : '#601820'), 23, 1, 3, 3);
      if (on) { g.globalAlpha = 0.25; disc(g, p.e('#ff4040'), 24, 2, 5); g.globalAlpha = 1; }
      g.fillStyle = p.e('#80e8ff');
      const k = Math.floor(t * 3) % 4;
      for (let i = 0; i <= k && i < 3; i++) { g.fillRect(17 - i * 4, 5 - i, 1, 4 + i * 2); g.fillRect(31 + i * 4, 5 - i, 1, 4 + i * 2); }
    },
  },
  ruins: {
    build(g, p, seed) {
      block(g, p, 1, 43, 46, 5, '#a89c88');
      const column = (x: number, h: number): void => {
        block(g, p, x, 43 - h, 6, h, '#d0c4a8');
        rect(g, p.c('#a89878'), x + 2, 43 - h, 1, h);
        block(g, p, x - 1, 43 - h - 2, 8, 2, '#d0c4a8');
      };
      column(5, 30); column(16, 16 + Math.floor(noise(seed, 1) * 6)); column(36, 24);
      block(g, p, 4, 8, 20, 4, '#bcb098');
      block(g, p, 24, 38, 9, 5, '#bcb098');
      for (let i = 0; i < 14; i++) rect(g, p.c('#4c7a40'), 2 + noise(seed, i) * 42, 40 + noise(i, seed) * 6, 3, 2);
    },
  },
  conference: {
    build(g, p, seed) {
      block(g, p, 2, 22, 44, 22, '#d8d4dc');
      roof(g, p, 24, 21, 24, 9, '#5a6488');
      for (let x = 5; x < 45; x += 6) rect(g, window_(p, noise(seed, x) > 0.3), x, 25, 4, 15);
      rect(g, p.c('#d8d4dc'), 2, 31, 44, 1);
      block(g, p, 19, 32, 10, 12, '#3c2c48'); rect(g, window_(p, true), 20, 34, 3, 10); rect(g, window_(p, true), 25, 34, 3, 10);
      rect(g, p.c('#b0a8b8'), 4, 44, 40, 2); rect(g, p.c('#8c8498'), 1, 46, 46, 2);
      sign(g, p, 'SUMMIT', 24, 12, p.e('#ffffff'), p.c('#3c2c68'));
    },
    live(g, p, t) {
      const colours = ['#e04868', '#38b0c8', '#e8a030'];
      [1, 12, 33, 44].forEach((x, i) => {
        rect(g, p.c('#181420'), x, 14, 1, 30);
        for (let y = 0; y < 13; y++) rect(g, p.c(colours[i % 3]!), x + 1 + Math.round(Math.sin(t * 2.5 + y * 0.5 + i) * 0.7), 24 + y, 3, 1);
      });
    },
  },
  monolith: {
    build(g, p) {
      rect(g, p.e('#3a3458'), 14, 1, 20, 47);
      rect(g, '#050409', 15, 2, 18, 46);
      rect(g, p.c('#181224'), 15, 2, 3, 46);
      rect(g, p.e('#8a7cc0'), 32, 2, 1, 46);
      for (const x of [3, 9, 39, 44]) peak(g, p.c('#4c4460'), x, 48, 3, 4);
    },
    live(g, p, t) {
      const pulse = (Math.sin(t * 0.8) + 1) / 2;
      g.globalAlpha = 0.25 + pulse * 0.75;
      rect(g, p.e('#c070ff'), 20, 16, 8, 1);
      g.globalAlpha = 0.04 + pulse * 0.08;
      disc(g, p.e('#c070ff'), 24, 24, 23);
      g.globalAlpha = 1;
    },
  },
  station: {
    build(g, p) {
      for (const x of [8, 18, 30, 40]) { block(g, p, x, 36, 2, 12, '#585c70'); }
      block(g, p, 5, 24, 39, 13, '#e07838');
      rect(g, p.c('#f4f0e8'), 5, 33, 39, 2);
      for (let x = 9; x < 40; x += 7) { rect(g, p.c('#181420'), x - 1, 26, 6, 6); rect(g, window_(p, true), x, 27, 4, 4); }
      disc(g, p.c('#181420'), 14, 23, 8); disc(g, p.c('#d8e0ec'), 14, 23, 7); rect(g, p.c('#e07838'), 5, 24, 20, 3);
      rect(g, p.c('#181420'), 36, 8, 1, 16);
      for (let i = 0; i < 8; i++) rect(g, p.c('#585c70'), 1 + i, 38 + i, 3, 2);
    },
    live(g, p, t) {
      const a = Math.sin(t * 0.7);
      const w = 2 + Math.round(Math.abs(a) * 6);
      rect(g, p.c('#181420'), 24, 18, 2, 6);
      rect(g, p.c('#181420'), 25 - w / 2 - 1, 11, w + 2, 8); rect(g, p.c('#e8ecf4'), 25 - w / 2, 12, w, 6);
      for (let x = 0; x < 9; x++) rect(g, p.c('#3cc0a0'), 37 + x, 8 + Math.round(Math.sin(t * 5 - x * 0.7)), 1, 5);
    },
  },
  memorial: {
    build(g, p, seed) {
      peak(g, p.c('#6c5c50'), 24, 48, 17, 5);
      block(g, p, 16, 24, 17, 22, '#9c9cac');
      disc(g, p.c('#181420'), 24, 24, 9); disc(g, p.c('#9c9cac'), 24, 24, 8); rect(g, p.c('#9c9cac'), 16, 24, 17, 8);
      // The filed postmortem.
      rect(g, p.c('#181420'), 19, 24, 11, 15); rect(g, p.c('#f4ecd4'), 20, 25, 9, 13);
      for (let y = 27; y < 36; y += 2) rect(g, p.c('#706858'), 21, y, 4 + Math.floor(noise(seed, y) * 4), 1);
      rect(g, p.e('#e04848'), 26, 35, 2, 2);
      for (let i = 0; i < 9; i++) {
        const x = 5 + Math.floor(noise(seed + 9, i) * 38), y = 43 + Math.floor(noise(i, seed) * 4);
        rect(g, p.c('#48803c'), x, y, 1, 3); rect(g, p.c(i % 2 ? '#f0c0d0' : '#ffe066'), x - 1, y - 1, 3, 2);
      }
      rect(g, p.c('#e8e0c8'), 36, 40, 2, 6);
    },
    live(g, p, t) {
      const f = Math.floor(t * 7) % 2;
      rect(g, p.e('#ffb040'), 36, 37 + f, 2, 3 - f);
      g.globalAlpha = 0.18; disc(g, p.e('#ffb040'), 37, 38, 6); g.globalAlpha = 1;
    },
  },
};

/** The small extra each era stands beside a building. (x, y) is the foot of the post. */
export function eraFixture(g: Ctx, p: Paint, x: number, y: number, t: number): void {
  if (p.era === 'victorian') {
    rect(g, p.c('#1c1820'), x, y - 24, 2, 24); rect(g, p.c('#1c1820'), x - 2, y - 2, 6, 2);
    rect(g, p.e('#b88830'), x - 2, y - 30, 6, 1); rect(g, p.e(Math.floor(t * 6) % 5 ? '#ffe488' : '#ffc850'), x - 1, y - 29, 4, 5);
    rect(g, p.e('#b88830'), x - 1, y - 24, 4, 1);
    g.globalAlpha = 0.16; disc(g, p.e('#ffd060'), x + 1, y - 27, 9); g.globalAlpha = 1;
  } else if (p.era === 'ancient') {
    rect(g, p.c('#6a4428'), x, y - 18, 2, 18); rect(g, p.c('#a4572f'), x - 2, y - 20, 6, 3);
    const f = Math.floor(t * 9) % 3;
    rect(g, p.e('#e85020'), x - 1, y - 25 + f, 4, 5 - f); rect(g, p.e('#ffb030'), x, y - 24 + (f % 2), 2, 4); rect(g, p.e('#fff090'), x, y - 22, 1, 2);
    g.globalAlpha = 0.17; disc(g, p.e('#ff9030'), x + 1, y - 22, 10); g.globalAlpha = 1;
  } else if (p.era === 'modern') {
    // A holographic sign hovering on a thin beam.
    const bob = Math.round(Math.sin(t * 2)), top = y - 36 + bob, col = p.e('#60f4ff');
    rect(g, p.c('#181030'), x - 7, top, 17, 13);
    g.globalAlpha = 0.3; rect(g, col, x - 7, top, 17, 13); rect(g, col, x, top + 13, 3, y - top - 13);
    g.globalAlpha = 0.9;
    rect(g, col, x - 7, top, 17, 1); rect(g, col, x - 7, top + 12, 17, 1);
    const page = Math.floor(t / 2) % 3;
    drawText(g, page === 0 ? 'SALE' : page === 1 ? 'APP' : '5.0', x - 5 + (page === 1 ? 2 : page === 2 ? 2 : 0), top + 4, p.e(Math.floor(t * 11) % 13 ? '#ff70d8' : '#60f4ff'));
    g.globalAlpha = 1;
    rect(g, p.c('#303048'), x - 1, y - 2, 5, 2);
  }
}
