// ATNAS: Santa seen in a black mirror. Gaunt, a black suit trimmed in sickly green, pale lamps for eyes,
// a hat that flops the wrong way, and a sack with nothing inside it, not even light.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

/** `stage` 0..2 = wear. `eyes` 0 pale, 1 red (he is copying you), 2 shut. `up` = arms raised for the sack. */
function atnas(stage: number, eyes: number, up: boolean): PixBuf {
  const b = new PixBuf(52, 56), cx = 26;

  // thin legs and long curled boots, toes turned inward
  for (const s of [-1, 1]) {
    b.line(cx + s * 4, 40, cx + s * 7, 49, 'a', 4);
    b.rect(cx + s * 7 - 3, 45, 6, 2, 'h');
    b.poly([[cx + s * 4, 49], [cx + s * 10, 48], [cx + s * 10, 53], [cx + s * 2, 53], [cx + s * 1, 50]], 'z');
    b.rect(cx + s * 6 - 1, 49, 3, 1, '9');
  }
  // coat: pinched waist, ragged hem
  b.poly([[cx - 10, 22], [cx + 10, 22], [cx + 6, 33], [cx + 12, 43], [cx + 7, 40], [cx + 4, 45], [cx, 41],
    [cx - 4, 45], [cx - 7, 40], [cx - 12, 43], [cx - 6, 33]], 'a');
  b.poly([[cx + 2, 23], [cx + 9, 23], [cx + 5, 33], [cx + 10, 41], [cx + 4, 42], [cx + 2, 33]], 'z');
  b.line(cx - 9, 23, cx - 6, 32, '9');
  // trim: a green placket, a belt with an upside-down buckle
  b.rect(cx - 1, 25, 3, 16, 'h').rect(cx - 1, 25, 1, 16, 'i');
  b.rect(cx - 7, 32, 15, 3, 'g').rect(cx - 3, 31, 7, 5, 'i').rect(cx - 1, 32, 3, 4, 'z');
  b.line(cx - 11, 43, cx - 6, 39, 'h', 2).line(cx + 11, 43, cx + 6, 39, 'h', 2);

  // long arms, pale fingers
  for (const s of [-1, 1]) {
    const hx = cx + s * (up ? 21 : 13), hy = up ? 14 : 41;
    const ex = cx + s * (up ? 17 : 17), ey = up ? 27 : 31;
    b.line(cx + s * 8, 24, ex, ey, 'a', 4).line(ex, ey, hx, hy, 'a', 3);
    b.ellipse(hx, hy, 2, 2, 'h');
    const d = up ? -1 : 1;
    for (const f of [-2, 0, 2]) b.line(hx + f * 0.5, hy + d * 2, hx + f, hy + d * 5, '7');
  }

  // high pointed collar
  b.poly([[cx - 11, 17], [cx - 2, 24], [cx - 8, 26]], 'h');
  b.poly([[cx + 11, 17], [cx + 2, 24], [cx + 8, 26]], 'h');

  // long hollow face
  b.poly([[cx - 7, 11], [cx + 7, 11], [cx + 7, 18], [cx + 3, 25], [cx - 3, 25], [cx - 7, 18]], '7');
  b.line(cx - 6, 19, cx - 4, 22, '8', 2).line(cx + 6, 19, cx + 4, 22, '8', 2);
  // sockets and lamps
  b.rect(cx - 6, 13, 5, 5, '1').rect(cx + 2, 13, 5, 5, '1');
  if (eyes === 2) b.rect(cx - 5, 15, 3, 1, '8').rect(cx + 3, 15, 3, 1, '8');
  else {
    const glow = eyes === 1 ? 'm' : 'w', core = eyes === 1 ? 'q' : '6';
    for (const ex of [cx - 4, cx + 4]) b.rect(ex - 1, 14, 3, 3, glow).set(ex, 15, core);
  }
  b.line(cx - 7, 11, cx - 2, 13, '0').line(cx + 7, 11, cx + 2, 13, '0');
  b.rect(cx, 16, 1, 4, '8');
  // a thin smile, far too wide
  b.line(cx - 5, 20, cx - 2, 22, '0').line(cx - 2, 22, cx + 2, 22, '0').line(cx + 2, 22, cx + 5, 20, '0');
  b.set(cx - 2, 21, '6').set(cx + 1, 21, '6');
  // forked iron beard
  b.poly([[cx - 6, 22], [cx - 1, 24], [cx - 6, 33]], '9');
  b.poly([[cx + 6, 22], [cx + 1, 24], [cx + 6, 33]], '9');
  b.line(cx - 5, 24, cx - 5, 30, '8').line(cx + 4, 24, cx + 5, 30, '8');

  // hat: it climbs, breaks and hangs off to the wrong side
  b.poly([[cx - 8, 11], [cx + 8, 11], [cx + 3, 2], [cx - 5, 1]], 'z');
  b.poly([[cx - 5, 1], [cx + 1, 4], [cx - 14, 8], [cx - 18, 17], [cx - 20, 8], [cx - 14, 2]], 'a');
  b.line(cx - 6, 2, cx - 15, 4, '9');
  b.ellipse(cx - 19, 19, 3, 3, 'i').set(cx - 20, 18, 'j');
  b.rect(cx - 9, 9, 19, 3, 'h').rect(cx - 9, 9, 19, 1, 'i');

  if (stage > 0) {
    // the green shows through the seams
    b.line(cx - 9, 25, cx - 3, 31, 'i', 2).line(cx + 4, 35, cx + 9, 40, 'i', 2).line(cx + 7, 24, cx + 4, 30, 'j');
    b.line(cx + 2, 2, cx - 1, 9, 'i', 2);
  }
  if (stage > 1) {
    // the face splits and the hat comes apart
    b.line(cx + 5, 11, cx + 2, 16, 'i', 2).line(cx + 2, 16, cx + 6, 22, 'i', 2).line(cx - 8, 36, cx - 3, 42, 'j', 2);
    b.line(cx - 11, 2, cx - 13, 10, '.', 3);
    b.poly([[cx - 12, 44], [cx - 4, 38], [cx - 6, 46]], '.');
  }
  return b.outline(eyes === 1 ? 'l' : 'h');
}

/** 0 closed (held as a shield), 1 gaping. */
function sack(open: boolean): PixBuf {
  const b = new PixBuf(36, 32), cx = 18;
  b.ellipse(cx, 19, 15, 11, 'z').ellipse(cx - 8, 21, 7, 8, 'z').ellipse(cx + 9, 22, 6, 7, 'z');
  b.ellipse(cx - 1, 20, 9, 7, '0');
  b.line(cx - 13, 16, cx - 9, 27, 'r', 2).line(cx + 12, 15, cx + 9, 25, 'r').line(cx - 3, 28, cx + 5, 27, 'r');
  if (open) {
    b.ellipse(cx, 9, 11, 6, 'r').ellipse(cx, 9, 8, 4, '0');
    b.set(cx - 3, 8, 's').set(cx + 2, 10, 's').set(cx + 4, 8, 't').set(cx - 1, 11, 'r');
  } else {
    b.poly([[cx - 5, 10], [cx - 9, 2], [cx - 3, 5], [cx, 1], [cx + 3, 5], [cx + 9, 3], [cx + 5, 10]], 'z');
    b.rect(cx - 6, 8, 13, 3, 'h').rect(cx - 6, 8, 13, 1, 'i');
    // a slow whirl where the light goes
    b.line(cx - 5, 18, cx, 15, 's').line(cx, 15, cx + 5, 19, 'r').line(cx + 5, 19, cx + 1, 23, 'r').line(cx + 1, 23, cx - 3, 21, 's');
    b.set(cx - 1, 19, 't');
  }
  return b.outline('s');
}

function present(lit: boolean): PixBuf {
  const b = new PixBuf(15, 16);
  b.rect(2, 5, 11, 9, 'z').rect(2, 5, 11, 2, 'a');
  b.rect(6, 5, 3, 9, lit ? 'q' : 'h').rect(2, 9, 11, 2, lit ? 'q' : 'h');
  b.ellipse(5, 3, 2, 1.5, lit ? 'q' : 'i').ellipse(9, 3, 2, 1.5, lit ? 'q' : 'i');
  return b.outline(lit ? 'm' : 's');
}

export function paint(): BossArt {
  const body: PixBuf[] = [];
  // frame = stage * 6 + (arms up ? 3 : 0) + eyes
  for (let stage = 0; stage < 3; stage++) for (const up of [false, true]) for (let eyes = 0; eyes < 3; eyes++) body.push(atnas(stage, eyes, up));
  return [
    ['b_atnas', body],
    ['b_atnas_sack', [sack(false), sack(true)]],
    ['b_atnas_present', [present(false), present(true)]],
  ];
}
