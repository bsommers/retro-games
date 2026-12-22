// THE ABOMINABLE SNOW GLOBE: brass base, glass dome, a village that did not ask for this, and the blizzard in it.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;
const W = 66, H = 68, CX = 33, CY = 28, R = 26;

/** The broken dome's jagged mouth, erased from globe and glass alike. */
const HOLE: ReadonlyArray<readonly [number, number]> = [[9, 0], [56, 0], [53, 12], [47, 9], [43, 20], [37, 12], [31, 18], [26, 8], [21, 17], [16, 9], [13, 13]];

function house(b: P, x: number, y: number, w: number, wall: string, roof: string): void {
  b.rect(x, y, w, 7, wall);
  b.poly([[x - 1, y], [x + (w >> 1), y - 5], [x + w, y]], roof);
  b.line(x - 1, y - 1, x + (w >> 1), y - 6, '6');
  b.line(x + (w >> 1), y - 6, x + w, y - 1, '6');
  b.rect(x + 2, y + 2, 2, 2, 'q');
  if (w > 7) b.rect(x + w - 4, y + 3, 2, 4, 'b');
}

function tree(b: P, x: number, y: number): void {
  b.poly([[x - 4, y], [x, y - 7], [x + 4, y]], 'g');
  b.poly([[x - 3, y - 4], [x, y - 10], [x + 3, y - 4]], 'h');
  b.set(x, y - 10, '6').set(x - 2, y - 4, '6');
}

/** `stage` 0..2: whole, whole, broken open. `lit` false = the windows gutter (wince). */
function globe(stage: number, wince: boolean): P {
  const b = new PixBuf(W, H);
  b.ellipse(CX, CY, R, R, '4');
  b.ellipse(CX, CY, R - 1, R - 1, '3');
  b.ellipse(CX + 1, CY - 1, R - 4, R - 4, '2');
  // snowfield and village
  for (let y = 40; y <= CY + R; y++) for (let x = 0; x < W; x++)
    if ((x - CX) ** 2 + (y - CY) ** 2 <= (R - 1.5) ** 2 && y >= 41 + Math.round(Math.sin(x * 0.23) * 2)) b.set(x, y, y > 47 ? '7' : '6');
  tree(b, 15, 43); tree(b, 50, 43);
  house(b, 20, 39, 9, 'l', 'k');
  house(b, 41, 40, 7, 'd', 'c');
  // the chapel in the middle
  b.rect(31, 36, 7, 10, 'f').rect(33, 30, 3, 6, 'f').poly([[32, 30], [34, 24], [36, 30]], 'k').rect(33, 39, 3, 3, 'q').rect(33, 43, 3, 3, 'b');
  if (wince) b.swap('q', 'o');
  if (stage >= 2) {
    b.poly(HOLE, '.');
    for (let i = 2; i < HOLE.length - 1; i++) b.line(HOLE[i]![0], HOLE[i]![1] + 1, HOLE[i + 1]![0], HOLE[i + 1]![1] + 1, '5', 2);
  }
  // brass base: collar, pinched neck, footed plinth
  b.rect(13, 49, 41, 5, 'd').rect(13, 49, 41, 1, 'q').rect(15, 50, 37, 1, 'p').rect(13, 53, 41, 1, 'c');
  for (let x = 16; x < 52; x += 5) b.rect(x, 51, 2, 2, 'p');
  b.poly([[21, 54], [45, 54], [41, 58], [25, 58]], 'c');
  b.rect(27, 54, 3, 4, 'd').rect(28, 54, 1, 4, 'p');
  b.poly([[22, 58], [44, 58], [50, 64], [16, 64]], 'd');
  b.rect(22, 58, 23, 1, 'q').line(22, 59, 18, 63, 'p').rect(16, 64, 35, 1, 'c');
  b.rect(27, 60, 13, 3, 'b').rect(29, 61, 9, 1, 'p');
  b.ellipse(18, 65, 3, 1, 'p').ellipse(48, 65, 3, 1, 'p');
  return b.outline('0');
}

/** Drawn over the spirit: highlights and the cracks. */
function glass(stage: number): P {
  const b = new PixBuf(W, H);
  const arc = (a0: number, a1: number, r: number, k: string, t = 1): void => {
    for (let a = a0; a <= a1; a += 0.03) b.rect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, t, t, k);
  };
  arc(3.35, 4.3, R - 4, '6', 2);
  arc(3.1, 3.2, R - 4, '6', 2);
  arc(0.15, 0.75, R - 3, '5');
  b.rect(19, 15, 2, 2, '6');
  const crack = (pts: number[]): void => {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      b.line(pts[i]! + 1, pts[i + 1]!, pts[i + 2]! + 1, pts[i + 3]!, '0');
      b.line(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!, '6');
    }
  };
  if (stage >= 1) { crack([54, 17, 46, 21, 44, 28, 36, 30, 34, 36]); crack([46, 21, 41, 14]); crack([44, 28, 50, 33]); }
  if (stage >= 2) { b.poly(HOLE, '.'); crack([8, 24, 16, 28, 15, 36, 23, 42]); crack([16, 28, 24, 24]); crack([52, 40, 45, 38, 42, 45]); }
  return b;
}

/** The blizzard spirit: a knot of weather with a temper. `pressed` = face flat against the glass. */
function spirit(pressed: boolean, mad: boolean): P {
  const b = new PixBuf(24, 22);
  const cx = 12, cy = 10;
  if (pressed) {
    b.ellipse(cx, cy, 10, 8, '5').ellipse(cx, cy, 8, 6, '6');
    b.ellipse(3, 15, 2, 2, '5').ellipse(21, 15, 2, 2, '5').set(2, 14, '6').set(22, 14, '6');
  } else {
    b.ellipse(cx, cy - 1, 8, 8, '5').ellipse(cx - 1, cy - 2, 6, 6, '6');
    b.poly([[6, 15], [18, 15], [14, 18], [17, 20], [10, 19], [9, 17]], '5');
    b.line(2, 6, 5, 4, '6', 2).line(19, 4, 22, 7, '5', 2).line(1, 13, 5, 14, '5');
  }
  for (const s of [-1, 1]) {
    const ex = cx + s * 4;
    b.rect(ex - 2, 8, 4, 3, '1').set(ex - s, 9, mad ? 'm' : 'w');
    b.line(ex + s * 3, 4, ex - s * 2, 7, '1', 2);
  }
  if (pressed) b.ellipse(cx, 12, 2, 1, '4').rect(cx - 5, 14, 11, 3, '1').rect(cx - 3, 14, 2, 1, '6').rect(cx + 2, 16, 2, 1, '6');
  else b.ellipse(cx, 13, mad ? 4 : 3, mad ? 2 : 1, '1');
  return b.outline('3');
}

function key(turn: boolean): P {
  const b = new PixBuf(14, 14);
  b.rect(1, 6, 7, 2, '8').rect(1, 6, 7, 1, '7');
  if (turn) b.ellipse(9, 7, 2, 5, 'p').ellipse(9, 7, 0, 2, 'c').set(8, 3, 'q');
  else b.ellipse(9, 4, 2, 2, 'p').ellipse(9, 10, 2, 2, 'p').rect(8, 5, 3, 5, 'd').set(9, 4, 'c').set(9, 10, 'c').set(8, 3, 'q');
  return b.outline('0');
}

/** Lean the whole thing by shearing it about its foot: cheap rolling. */
function lean(src: P, k: number): P {
  const b = new PixBuf(src.w + 12, src.h);
  for (let y = 0; y < src.h; y++) {
    const dx = 6 + Math.round((k * (src.h - 8 - y)) / (src.h - 8) * 5);
    for (let x = 0; x < src.w; x++) if (src.d[y * src.w + x]) b.d[y * b.w + x + dx] = src.d[y * src.w + x]!;
  }
  return b;
}

export function paint(): BossArt {
  const globes: P[] = [], panes: P[] = [];
  // frame = stage * 6 + lean(0 upright, 1 left, 2 right) * 2 + wince
  for (let s = 0; s < 3; s++) for (const k of [0, -1, 1]) {
    for (const w of [false, true]) globes.push(lean(globe(s, w), k));
    panes.push(lean(glass(s), k));
  }
  return [
    ['b_snowglobe', globes],
    ['b_snowglobe_glass', panes],
    ['b_snowglobe_spirit', [spirit(false, false), spirit(true, false), spirit(false, true), spirit(true, true)]],
    ['b_snowglobe_key', [key(false), key(true)]],
  ];
}
