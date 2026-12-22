// THE ASSEMBLED: a dented tin-robot torso wearing whatever the reject bin had left. The limbs are
// separate sprites so they can be shot off; the neck is drawn live because it wobbles.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;
const fin = (b: P): P => b.outline('0');

/** Tin torso, 40 x 46. `open` shows the chest cavity behind the sprung hatch. */
function torso(open: boolean, blink: boolean): P {
  const b = new PixBuf(52, 46), x = 8;
  // shoulder bolts
  b.ellipse(x - 2, 15, 4, 4, '9').ellipse(x + 37, 15, 4, 4, '9').set(x - 2, 14, '7').set(x + 37, 14, '7');
  // body, lopsided: the right shoulder sits lower
  b.poly([[x, 4], [x + 35, 7], [x + 33, 38], [x + 3, 41]], '8');
  b.poly([[x + 27, 7], [x + 35, 7], [x + 33, 38], [x + 27, 38]], '9');
  b.line(x + 1, 5, x + 34, 8, '7', 2).line(x + 2, 7, x + 4, 39, '7', 2);
  // dent and patch plate
  b.ellipse(x + 8, 34, 3, 2, '9').line(x + 6, 33, x + 10, 33, 'a');
  b.rect(x + 25, 31, 7, 6, 'e').rect(x + 26, 32, 1, 1, 'b').rect(x + 30, 35, 1, 1, 'b');
  // eye lamps, mismatched
  b.ellipse(x + 10, 12, 4, 4, 'a').ellipse(x + 25, 13, 3, 3, 'a');
  if (blink) b.rect(x + 7, 12, 7, 1, 'q').rect(x + 23, 13, 5, 1, 'm');
  else b.ellipse(x + 10, 12, 2.5, 2.5, 'q').rect(x + 10, 12, 2, 2, '0').ellipse(x + 25, 13, 1.5, 1.5, 'm').set(x + 24, 12, '6');
  // chest hatch
  if (open) {
    b.rect(x + 7, 19, 21, 18, '0').rect(x + 8, 20, 19, 16, 'k').rect(x + 10, 22, 15, 12, '1');
    b.poly([[x + 28, 19], [x + 38, 22], [x + 38, 39], [x + 28, 36]], '7').line(x + 36, 25, x + 36, 36, '9');
  } else {
    b.rect(x + 7, 19, 21, 18, '9').rect(x + 8, 20, 19, 16, '7').rect(x + 8, 34, 19, 2, '8');
    for (const [cx, cy] of [[10, 22], [24, 22], [10, 33], [24, 33]] as const) b.rect(x + cx, cy, 2, 2, 'a');
    b.rect(x + 21, 27, 4, 3, 'p').rect(x + 12, 25, 6, 1, '9').rect(x + 12, 28, 6, 1, '9').rect(x + 12, 31, 6, 1, '9');
  }
  // stubby tin hips
  b.rect(x + 6, 40, 8, 4, '9').rect(x + 22, 39, 8, 4, '9').rect(x + 5, 43, 10, 2, 'l').rect(x + 21, 42, 10, 2, '3');
  // antenna stub
  b.line(x + 8, 4, x + 5, 1, '9', 2).rect(x + 4, 1, 3, 2, 'l');
  return fin(b);
}

/** Teddy arm, hanging (false) or cocked to lob (true). */
function bear(raised: boolean): P {
  const b = new PixBuf(28, 32);
  const hy = raised ? 9 : 23;
  b.line(23, 9, 12, raised ? 16 : 14, 'c', 9).line(12, raised ? 16 : 14, 10, hy, 'c', 8);
  b.ellipse(10, hy, 7, 7, 'c').ellipse(10, hy + 1, 4, 4, 'e');
  for (const [dx, dy] of [[-4, -4], [0, -5], [4, -4]] as const) b.rect(10 + dx, hy + dy, 2, 2, 'e');
  b.line(21, 6, 14, raised ? 12 : 10, 'd', 2);
  // stitches and stuffing leak
  for (let i = 0; i < 4; i++) b.rect(20 - i * 2, 11 + (i & 1), 1, 3, 'f');
  b.ellipse(22, 14, 2, 2, '6').set(24, 16, '6');
  if (raised) b.ellipse(10, 3, 4, 3, '6').ellipse(9, 4, 2, 1, '7');
  return fin(b);
}

/** Crane arm: lattice jib, cable and claw; `open` = letting go. */
function crane(open: boolean): P {
  const b = new PixBuf(30, 36);
  b.line(2, 9, 21, 4, 'p', 3).line(2, 14, 21, 7, 'o', 2);
  for (let i = 0; i < 4; i++) b.line(4 + i * 4, 9 - i, 6 + i * 4, 13 - i, 'o');
  b.ellipse(3, 11, 3, 4, '9').set(3, 11, '7');
  b.ellipse(21, 6, 3, 3, '9').set(21, 6, '7');
  b.line(21, 8, 21, open ? 22 : 18, 'a');
  const y = open ? 22 : 18, s = open ? 7 : 4;
  b.rect(18, y, 7, 4, 'l').rect(19, y, 5, 1, 'm');
  for (const d of [-1, 1]) b.line(21 + d * 2, y + 4, 21 + d * s, y + 8, '7', 2).line(21 + d * s, y + 8, 21 + d * (open ? 5 : 1), y + 12, '8', 2);
  return fin(b);
}

/** Rocking-horse head, facing the sleigh side-on; `snort` flares the nostril and opens the jaw. */
function horse(snort: boolean): P {
  const b = new PixBuf(30, 28);
  // mane
  for (let i = 0; i < 5; i++) b.ellipse(19 + i * 1.5, 4 + i * 4, 4, 3, i & 1 ? 'k' : 'l');
  // skull and muzzle
  b.ellipse(15, 10, 8, 7, 'f').poly([[8, 7], [18, 13], [11, 24], [3, 21]], 'f').ellipse(7, 20, 5, 4, 'f');
  b.poly([[13, 16], [20, 14], [11, 24]], 'e');
  // ears
  b.poly([[11, 5], [13, 0], [16, 5]], 'e').poly([[18, 5], [22, 1], [22, 8]], 'e');
  // painted eye, spots, bridle
  b.ellipse(14, 9, 3, 3, '6').rect(13, 9, 3, 3, '0').set(13, 9, '6').line(10, 6, 17, 4, 'b', 2);
  b.ellipse(19, 12, 2, 2, 'd').set(10, 14, 'd').set(12, 3, 'd');
  b.line(5, 15, 17, 16, 'l', 2).rect(16, 15, 3, 3, 'p');
  b.rect(4, 19, 2, 2, snort ? 'm' : 'b');
  if (snort) b.line(4, 24, 11, 23, '0', 3).rect(5, 23, 4, 1, '6').rect(2, 18, 4, 3, 'm');
  else b.line(4, 22, 9, 23, 'b');
  return fin(b);
}

/** Wind-up key, four turns. */
function key(f: number): P {
  const b = new PixBuf(20, 24), w = [8, 6, 2, 6][f]!;
  b.rect(8, 11, 3, 11, 'p').rect(10, 11, 1, 11, 'o').rect(6, 20, 7, 3, '9');
  for (const d of [-1, 1]) {
    b.ellipse(9.5 + d * w * 0.65, 7, Math.max(1, w * 0.55), 6, 'p');
    if (w > 4) b.ellipse(9.5 + d * w * 0.65, 7, w * 0.2, 2.5, 'b');
  }
  b.rect(8, 5, 3, 7, 'q');
  return fin(b);
}

function heart(big: boolean): P {
  const b = new PixBuf(20, 18), r = big ? 4.5 : 3.5;
  b.ellipse(10 - r + 1, 6, r, r, 'l').ellipse(10 + r - 2, 6, r, r, 'l');
  b.poly([[10 - r * 2 + 1, 7], [10 + r * 2 - 2, 7], [9.5, big ? 16 : 14]], 'l');
  b.rect(10 - r, 4, 2, 2, 'n').rect(8, 8, 4, 4, 'p').set(9, 9, 'b').set(10, 10, 'b');
  return fin(b);
}

function puff(f: number): P {
  const b = new PixBuf(9, 9);
  b.ellipse(3, 4, 2, 2, '6').ellipse(5, f ? 5 : 3, 2, 2, '6').ellipse(4, 5, 2, 1, '7');
  return fin(b);
}

function block(): P {
  const b = new PixBuf(15, 15);
  b.rect(1, 1, 13, 13, 'e').rect(2, 2, 11, 11, 'f').rect(1, 12, 13, 2, 'd');
  b.line(4, 11, 7, 3, 'l', 2).line(7, 3, 10, 11, 'l', 2).rect(5, 8, 5, 1, 'l');
  return fin(b);
}

function spring(f: number): P {
  const b = new PixBuf(11, 11);
  for (let i = 0; i < 4; i++) b.line(2, 2 + i * 2 + f, 8, 1 + i * 2 + f, '5').line(8, 1 + i * 2 + f, 2, 3 + i * 2 + f, '8');
  return fin(b);
}

export function paint(): BossArt {
  return [
    ['b_assembled', [torso(false, false), torso(false, true), torso(true, false), torso(true, true)]],
    ['b_assembled_bear', [bear(false), bear(true)]],
    ['b_assembled_crane', [crane(false), crane(true)]],
    ['b_assembled_head', [horse(false), horse(true)]],
    ['b_assembled_key', [key(0), key(1), key(2), key(3)]],
    ['b_assembled_core', [heart(false), heart(true)]],
    ['b_assembled_puff', [puff(0), puff(1)]],
    ['b_assembled_block', [block()]],
    ['b_assembled_spring', [spring(0), spring(1)]],
  ];
}
