// THE INFLATABLE: three blobs of cheap vinyl, seams showing, a sticker grin, a traffic cone for a nose and
// the price tag nobody removed. `sag` 0..2 lets the air out of it.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;
const fin = (b: P): P => b.outline('0');

/** A glossy vinyl bag: shaded, lit from the upper left, with a panel seam. */
function blob(b: P, cx: number, cy: number, rx: number, ry: number): void {
  const m = new PixBuf(b.w, b.h);
  m.ellipse(cx, cy, rx + 1, ry + 1, '0');
  b.paste(m, 0, 0);
  b.ellipse(cx, cy, rx, ry, '8').ellipse(cx - 1, cy - 1, rx - 2, ry - 2, '7').ellipse(cx - 3, cy - 2, rx - 5, ry - 4, '6');
  for (let y = -ry + 1; y < ry; y++) {
    const x = cx + Math.round(rx * 0.55 * Math.sqrt(1 - (y * y) / (ry * ry)));
    b.set(x, cy + y, y & 1 ? '8' : '9');
  }
  b.line(cx - rx * 0.6, cy - ry * 0.35, cx - rx * 0.4, cy - ry * 0.6, '5', 2);
}

/** 58 x 68; the body centre is the middle of the sprite. */
function snowman(sag: number, wince: boolean): P {
  const b = new PixBuf(58, 68);
  const lean = [0, 2, 6][sag]!, drop = [0, 4, 10][sag]!, hx = 29 + lean, hy = 13 + drop;
  blob(b, 29, 51 + (sag >> 1), 19 + sag * 3, 14 - sag * 2);
  blob(b, 29 + (lean >> 1), 33 + (drop >> 1), 14 - sag, 12 - sag);
  if (sag) for (let i = 0; i < sag * 3; i++) b.line(16 + i * 5, 45 + (i & 1) * 3, 20 + i * 5, 49 + (i % 3) * 3, '8');
  blob(b, hx, hy, 11, 10 - sag);
  // earmuffs on a band
  b.line(hx - 11, hy - 2, hx - 6, hy - 11 + sag, 's', 2).line(hx - 6, hy - 11 + sag, hx + 6, hy - 11 + sag, 's', 2).line(hx + 6, hy - 11 + sag, hx + 11, hy - 2 + sag, 's', 2);
  for (const d of [-1, 1]) b.ellipse(hx + d * 12, hy + (d > 0 ? sag : 0), 3, 4, 'u').ellipse(hx + d * 12 - 1, hy - 1 + (d > 0 ? sag : 0), 1, 2, 'n');
  // printed sticker eyes: tall ovals, deliberately not quite level
  for (const d of [-1, 1]) {
    const ex = hx + d * 4, ey = hy - 3 + (d > 0 ? 1 + sag : 0);
    if (wince) b.line(ex - 2, ey - 2 * d, ex + 2, ey + 2 * d, '0');
    else b.ellipse(ex, ey, 2, 3, '5').rect(ex - 1, ey, 2, 3, '2').set(ex - 1, ey, '6');
  }
  // the stuck-on grin, on its own white sticker, one corner peeling
  b.poly([[hx - 8, hy + 4], [hx + 8, hy + 3 + sag], [hx + 5, hy + 9], [hx - 5, hy + 9]], '6');
  if (sag === 2) b.line(hx - 6, hy + 7, hx - 2, hy + 5, '0').line(hx - 2, hy + 5, hx + 5, hy + 8, '0');
  else {
    b.line(hx - 7, hy + 5, hx - 3, hy + 8, '0').line(hx - 3, hy + 8, hx + 3, hy + 8, '0').line(hx + 3, hy + 8, hx + 7, hy + 4, '0');
    b.rect(hx - 2, hy + 6, 2, 2, '7').rect(hx + 1, hy + 6, 2, 2, '7');
  }
  b.poly([[hx + 6, hy + 2 + sag], [hx + 9, hy + 3 + sag], [hx + 9, hy + sag]], '8');
  // traffic-cone nose, poking out sideways
  b.poly([[hx - 1, hy - 2], [hx + 2, hy + 2], [hx - 9 - sag, hy + 2 + sag * 2]], 'o');
  b.line(hx - 3, hy, hx - 2, hy + 2, '6').rect(hx + 1, hy - 2, 2, 5, 'd');
  // scarf with LEDs
  const sx = 29 + (lean >> 1), sy = 22 + drop;
  b.rect(sx - 11, sy, 22, 5, 'l').rect(sx - 11, sy + 4, 22, 1, 'k');
  for (let i = 0; i < 5; i++) b.rect(sx - 9 + i * 4, sy, 2, 4, 'h');
  b.poly([[sx + 5, sy + 4], [sx + 11, sy + 4], [sx + 13, sy + 17], [sx + 8, sy + 18]], 'l').rect(sx + 8, sy + 11, 5, 2, 'h');
  for (let i = 0; i < 3; i++) b.set(sx + 8 + i * 2, sy + 19, 'k');
  // air valve
  b.ellipse(29, 41 + (drop >> 1), 2, 2, '9').set(29, 41 + (drop >> 1), 'a');
  // price tag on a red string
  const tx = 8 - sag, ty = 52 + sag;
  b.line(17, 44 + sag, tx + 3, ty, 'l').rect(tx - 4, ty, 12, 9, 'f').rect(tx - 4, ty + 8, 12, 1, 'e').set(tx + 3, ty + 1, '0');
  b.rect(tx - 2, ty + 3, 1, 4, 'k').rect(tx, ty + 3, 3, 4, 'k').rect(tx + 1, ty + 4, 1, 2, 'f').rect(tx + 4, ty + 3, 3, 4, 'k').rect(tx + 5, ty + 4, 1, 2, 'f');
  // patches of repair tape once it has been hurt
  if (sag) b.rect(36, 50, 7, 4, '9').rect(37, 51, 5, 2, '8');
  if (sag > 1) b.rect(19, 30 + drop / 2, 4, 6, '9').rect(20, 31 + drop / 2, 2, 4, '8');
  return fin(b);
}

function sandbag(f: number): P {
  const b = new PixBuf(18, 20);
  b.poly([[5, 5], [12, 5], [16, 16], [13, 18], [4, 18], [1, 16]], 'e').poly([[11, 6], [12, 5], [16, 16], [13, 18], [11, 18]], 'd');
  b.ellipse(8 + f, 3, 3, 2, 'e').rect(5, 5, 8, 2, 'b').line(5, 10, 6, 15, 'f', 2);
  b.rect(6, 12, 6, 1, 'b').rect(7, 14, 4, 1, 'b');
  return fin(b);
}

/** The blower: a plastic drum with a grille and a spinning fan. */
function blower(f: number): P {
  const b = new PixBuf(24, 20);
  b.rect(3, 3, 18, 14, '9').rect(3, 3, 18, 2, '8').rect(3, 15, 18, 2, 'a').rect(1, 6, 2, 8, 'a').rect(21, 6, 2, 8, 'a');
  b.ellipse(11.5, 10, 6, 6, '0').ellipse(11.5, 10, 5, 5, 'a');
  if (f) b.line(8, 6, 15, 14, 'w', 2).line(15, 6, 8, 14, 'w', 2);
  else b.line(11, 5, 11, 15, 'w', 2).line(6, 10, 17, 10, 'w', 2);
  b.ellipse(11.5, 10, 1.5, 1.5, 'p');
  b.rect(18, 5, 2, 2, 'i').rect(10, 1, 4, 2, 'l').rect(4, 17, 4, 2, 'z').rect(16, 17, 4, 2, 'z');
  return fin(b);
}

function led(k: string): P {
  const b = new PixBuf(7, 7);
  b.ellipse(3, 3, 2, 2, k).set(2, 2, '6').set(3, 2, '6');
  return fin(b);
}

function air(f: number): P {
  const b = new PixBuf(9, 9);
  b.ellipse(4, 4, 3, 3, '5').ellipse(4 + (f ? 1 : -1), 4, 1.5, 1.5, '6');
  return b.outline('4');
}

export function paint(): BossArt {
  return [
    ['b_inflatable', [snowman(0, false), snowman(0, true), snowman(1, false), snowman(1, true), snowman(2, false), snowman(2, true)]],
    ['b_inflatable_bag', [sandbag(0), sandbag(1)]],
    ['b_inflatable_blower', [blower(0), blower(1)]],
    ['b_inflatable_led_r', [led('m')]],
    ['b_inflatable_led_g', [led('i')]],
    ['b_inflatable_led_b', [led('w')]],
    ['b_inflatable_air', [air(0), air(1)]],
  ];
}
