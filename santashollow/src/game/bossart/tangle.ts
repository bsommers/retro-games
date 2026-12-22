// THE TANGLE: a snarled ball of light-string wire with a grumpy face in the knot, its bulbs, and its plug.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;

/** One loop of wire: a tilted ellipse outline, shaded top to bottom. */
function loop(b: P, cx: number, cy: number, rx: number, ry: number, tilt: number, light: string, dark: string): void {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  let px = 0, py = 0;
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
    const x = cx + ex * c - ey * s, y = cy + ex * s + ey * c;
    if (i) { b.line(px, py + 1, x, y + 1, '0'); b.line(px, py, x, y, y < cy ? light : dark); }
    px = x; py = y;
  }
}

/** `stage` 0..2 = how fried it is. */
function knot(stage: number, blink: boolean): P {
  const b = new PixBuf(52, 44), cx = 26, cy = 22;
  b.ellipse(cx, cy, 19, 16, 'g');
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39, r = 4 + (i % 3) * 2;
    loop(b, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 13 + (i % 4), 6 + (i % 3) * 2, a * 0.7, i % 3 ? 'h' : 'i', i % 2 ? 'g' : 'h');
  }
  // stray ends that stick out
  for (const [x0, y0, x1, y1] of [[10, 12, 2, 6], [42, 13, 49, 4], [9, 32, 2, 38], [43, 31, 50, 37], [24, 6, 29, 1]] as const) {
    b.line(x0, y0, x1, y1, 'h', 2);
  }
  // the face sits in a hollow of the knot
  b.ellipse(cx, cy + 1, 13, 11, '0').ellipse(cx, cy + 1, 12, 10, 'g');
  const eye = stage === 2 ? 'q' : '6';
  for (const s of [-1, 1]) {
    const ex = cx + s * 6;
    if (blink) b.rect(ex - 3, cy - 1, 6, 2, '0');
    else {
      b.ellipse(ex, cy - 1, 3, 3, eye);
      if (stage === 2 && s > 0) b.line(ex - 2, cy - 3, ex + 2, cy + 1, '0').line(ex + 2, cy - 3, ex - 2, cy + 1, '0');
      else b.rect(ex - (s > 0 ? 2 : 0), cy - 1, 2, 3, '0');
    }
    b.line(cx + s * 11, cy - 8, cx + s * 2, cy - 3, '0', 2);
    b.line(cx + s * 11, cy - 9, cx + s * 3, cy - 5, 'i');
  }
  // grimace of wire
  if (stage === 0) b.line(cx - 7, cy + 8, cx - 3, cy + 6, '0', 2).line(cx - 3, cy + 6, cx + 3, cy + 6, '0', 2).line(cx + 3, cy + 6, cx + 7, cy + 8, '0', 2);
  else {
    b.ellipse(cx, cy + 7, 7, stage === 2 ? 4 : 3, '0');
    for (let x = -5; x <= 3; x += 4) b.rect(cx + x, cy + 5 - (stage === 2 ? 1 : 0), 2, 2, '6').rect(cx + x + 2, cy + 8 + (stage === 2 ? 1 : 0), 2, 2, '6');
  }
  if (stage > 0) { // frayed copper
    b.line(2, 6, 0 + 1, 2, 'o').line(49, 4, 46, 1, 'o').line(3, 38, 1, 42, 'p');
    b.rect(12, 9, 3, 2, 'o').rect(38, 33, 3, 2, 'p');
  }
  if (stage > 1) b.ellipse(12, 30, 3, 2, 'z').ellipse(40, 12, 3, 2, 'z').rect(20, 35, 4, 2, 'o').rect(36, 8, 2, 3, 'q');
  return b.outline('0');
}

/** An upright C9 bulb, socket on top. `kind`: glass colour, shine colour. */
function bulb(glass: string, shade: string, shine: string): P {
  const b = new PixBuf(13, 17);
  b.rect(4, 1, 5, 4, 'h').rect(4, 2, 5, 1, 'g').rect(4, 4, 5, 1, 'g');
  b.ellipse(6, 9, 4, 4, glass).poly([[3, 11], [9, 11], [6, 15]], glass);
  b.ellipse(8, 10, 1.5, 3, shade);
  b.rect(3, 7, 2, 3, shine);
  return b.outline('0');
}

function popped(): P {
  const b = new PixBuf(13, 17);
  b.rect(4, 1, 5, 4, '9').rect(4, 3, 5, 1, 'a');
  b.poly([[3, 5], [5, 5], [3, 9]], '8').poly([[7, 5], [10, 5], [10, 11]], '8');
  b.line(6, 5, 6, 9, 'o').set(5, 8, 'z').set(7, 7, 'z');
  return b.outline('0');
}

function plug(hot: boolean): P {
  const b = new PixBuf(14, 18);
  b.rect(5, 1, 4, 4, 'h');
  b.rect(3, 4, 8, 7, hot ? 'q' : '7').rect(9, 4, 2, 7, hot ? 'o' : '8').rect(4, 5, 2, 4, '6');
  b.rect(4, 11, 2, 5, 'p').rect(8, 11, 2, 5, 'p').set(4, 15, 'q').set(8, 15, 'q');
  return b.outline('0');
}

function drop(glass: string): P {
  const b = new PixBuf(7, 10);
  b.rect(2, 1, 3, 2, 'h').ellipse(3, 5, 2, 2, glass).set(3, 8, glass).set(2, 4, '6');
  return b.outline('0');
}

function spark(): P {
  const b = new PixBuf(7, 7);
  b.line(3, 1, 3, 5, 'q').line(1, 3, 5, 3, 'q').set(2, 2, 'o').set(4, 4, 'o').set(2, 4, 'o').set(4, 2, 'o').set(3, 3, '6');
  return b;
}

export function paint(): BossArt {
  return [
    ['b_tangle', [knot(0, false), knot(0, true), knot(1, false), knot(1, true), knot(2, false), knot(2, true)]],
    // 0 lit, 1 next (dim glow), 2..4 dark, 5 popped
    ['b_tangle_bulb', [bulb('q', 'p', '6'), bulb('o', 'c', 'p'), bulb('k', 'b', '9'), bulb('2', '1', '9'), bulb('g', 'a', '9'), popped()]],
    ['b_tangle_plug', [plug(false), plug(true)]],
    ['b_tangle_drop0', [drop('m')]],
    ['b_tangle_drop1', [drop('4')]],
    ['b_tangle_drop2', [drop('q')]],
    ['b_tangle_spark', [spark()]],
  ];
}
