// SANDY CLAWS: a beach crab in a Santa hat. Stalked eyes, a seaweed beard, two big pincers and a tiny list.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;

/** Body canvas is 76 x 46, shell centred on (34, 27). `dmg` 0..2, `shut` = blink or wince. */
function body(dmg: number, shut: boolean): P {
  const b = new PixBuf(76, 46), cx = 34;
  // eye stalks, then eyeballs; the right one droops once badly hurt
  for (const s of [-1, 1]) {
    const bent = dmg === 2 && s === 1;
    const ex = cx + s * (bent ? 17 : 14), ey = bent ? 11 : 6;
    b.line(cx + s * 10, 20, ex, ey + 3, 'k', 4).line(cx + s * 10 - 1, 20, ex - 1, ey + 3, 'l', 2);
    b.ellipse(ex, ey, 4.5, 4.5, '6').ellipse(ex, ey + 3, 3, 1, '7');
    if (shut) b.ellipse(ex, ey, 4.5, 4.5, 'l').rect(ex - 4, ey, 9, 2, 'k');
    else b.rect(ex - 1 - s, ey, 3, 3, '0').set(ex - 1 - s, ey, '6');
    // cross brows
    b.line(ex - s * 4, ey - (dmg ? 1 : 3), ex + s * 4, ey - 5, 'k', 2);
  }
  // shell
  b.ellipse(cx, 27, 25, 12, 'k');
  b.ellipse(cx, 26, 24, 11, 'l');
  b.ellipse(cx - 3, 22, 17, 5, 'm');
  b.rect(cx - 14, 19, 6, 1, 'n').rect(cx - 17, 21, 3, 1, 'n');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.rect(cx + s * (26 - i), 22 + i * 4, 2, 2, 'l'); // side spines
    b.rect(cx + s * 17, 27, 2, 2, 'k').set(cx + s * 20, 24, 'k').set(cx + s * 14, 33, 'k');
  }
  // mouth, then the seaweed beard around it
  b.ellipse(cx, 29, 7, 3, '0');
  if (shut) b.rect(cx - 6, 29, 13, 1, 'k'); else b.rect(cx - 3, 30, 7, 1, 'n');
  b.poly([[cx - 14, 28], [cx - 7, 26], [cx - 3, 31], [cx + 3, 31], [cx + 7, 26], [cx + 14, 28], [cx + 9, 37], [cx - 9, 37]], 'h');
  if (!shut) b.ellipse(cx, 30, 4, 2, '0').rect(cx - 2, 31, 5, 1, 'n');
  for (let i = -3; i <= 3; i++) {
    const x = cx + i * 4, len = 44 - Math.abs(i) * 2;
    b.line(x, 33, x + (i & 1 ? 2 : -2), len - 4, 'h', 3).line(x + (i & 1 ? 2 : -2), len - 4, x, len - 1, 'g', 2);
    b.line(x + 1, 32, x + (i & 1 ? 2 : -1), len - 5, 'i', 1);
  }
  for (const s of [-1, 1]) b.line(cx, 27, cx + s * 8, 26, 'h', 2).line(cx + s * 8, 26, cx + s * 13, 30, 'g', 2);
  // wounds
  if (dmg > 0) {
    b.line(cx - 18, 18, cx - 13, 23, '0').line(cx - 13, 23, cx - 17, 27, '0').line(cx - 17, 27, cx - 14, 31, '0');
    b.rect(cx + 14, 19, 8, 3, 'f').rect(cx + 17, 17, 3, 7, 'f').set(cx + 18, 20, 'e');
  }
  if (dmg > 1) {
    b.line(cx + 22, 26, cx + 16, 30, '0').line(cx + 16, 30, cx + 20, 35, '0').line(cx - 8, 17, cx - 4, 22, '0').line(cx - 4, 22, cx - 9, 24, '0');
    b.rect(cx - 22, 28, 4, 3, 'e').set(cx - 20, 29, 'c');
  }
  // THE LIST, pinched by a little leg
  b.line(cx + 23, 33, cx + 31, 31, 'l', 3);
  b.rect(cx + 29, 23, 10, 17, 'f').rect(cx + 28, 22, 12, 2, 'e').rect(cx + 28, 39, 12, 2, 'e');
  for (let i = 0; i < 5; i++) b.rect(cx + 31, 26 + i * 3, i & 1 ? 4 : 6, 1, '9');
  b.set(cx + 37, 29, 'l').set(cx + 37, 35, 'h');
  b.rect(cx + 27, 30, 4, 3, 'm');
  return b.outline('0');
}

/** Little walking legs, two frames. Same canvas as the body; drawn behind it. */
function legs(f: number): P {
  const b = new PixBuf(76, 46), cx = 34;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const up = (i + f + (s > 0 ? 1 : 0)) & 1;
    const kx = cx + s * (29 + i * 1 - (i === 2 ? 5 : 0)), ky = 25 + i * 5 - up * 3;
    b.line(cx + s * 19, 28 + i * 3, kx, ky, 'l', 3).line(kx, ky, kx + s * 3, ky + 9 - up, 'k', 2);
    b.set(kx + s * 3, ky + 10 - up, 'f');
  }
  return b.outline('0');
}

/** The hat, 24 x 18, brim at the bottom. */
function hat(): P {
  const b = new PixBuf(26, 19);
  b.poly([[5, 14], [9, 5], [15, 2], [21, 5], [23, 11], [18, 8], [19, 14]], 'l');
  b.line(9, 9, 14, 4, 'm', 2).line(17, 7, 19, 13, 'k', 2);
  b.ellipse(21, 12, 2.5, 2.5, '6').set(22, 13, '7');
  b.rect(3, 13, 19, 4, '6').rect(4, 17, 17, 1, '7');
  for (let x = 5; x < 20; x += 4) b.set(x, 14, '7');
  return b.outline('0');
}

/** Big pincer for the left side, 28 x 28: orange against the red shell, two long jaws with a clear bite. */
function claw(open: boolean): P {
  const b = new PixBuf(28, 28);
  // wrist and palm
  b.ellipse(13, 21, 9, 5.5, 'd').ellipse(13, 20, 8, 5, 'o').ellipse(10, 18, 4, 1.5, 'p');
  if (open) {
    b.poly([[5, 20], [1, 13], [2, 6], [7, 1], [6, 8], [8, 12], [12, 17]], 'o');
    b.poly([[13, 17], [19, 11], [20, 3], [25, 8], [26, 15], [21, 21]], 'o');
    b.line(3, 7, 3, 13, 'p', 1).line(7, 1, 5, 5, 'f', 2).line(20, 3, 23, 7, 'f', 2);
    b.set(8, 11, 'f').set(10, 14, 'f').set(16, 13, 'f').set(18, 11, 'f');
  } else {
    // nearly shut: the jaw tips stay apart so it still reads as a pincer
    b.poly([[5, 20], [2, 13], [3, 6], [8, 1], [8, 7], [10, 12], [13, 17]], 'o');
    b.poly([[13, 17], [15, 11], [16, 6], [15, 2], [21, 5], [24, 11], [21, 21]], 'o');
    b.line(4, 8, 4, 14, 'p', 1).line(8, 1, 6, 4, 'f', 2).line(15, 2, 18, 4, 'f', 2);
    b.line(12, 14, 13, 18, 'b', 1).set(9, 9, 'f').set(11, 13, 'f').set(15, 11, 'f').set(14, 15, 'f');
  }
  b.rect(17, 22, 2, 2, 'd').set(9, 23, 'd').set(20, 18, 'd');
  return b.outline('0');
}

/** 9 x 9 bubble: the same size as what it can hit. */
function bubble(): P {
  const b = new PixBuf(11, 11);
  b.ellipse(5, 5, 4, 4, '6');
  b.ellipse(5, 5, 3, 3, '4');
  b.ellipse(5, 5, 2, 2, '5');
  b.rect(3, 3, 2, 2, '6').set(7, 7, '6');
  return b.outline('2');
}

export function paint(): BossArt {
  const bodies: P[] = [];
  for (let d = 0; d < 3; d++) bodies.push(body(d, false), body(d, true));
  const c = claw(false), o = claw(true), h = hat();
  return [
    ['b_sandyclaws', bodies],
    ['b_sandyclaws_legs', [legs(0), legs(1)]],
    ['b_sandyclaws_hat', [h, h.rot90(), h.rot90().rot90(), h.rot90().rot90().rot90()]],
    // closed, open, then the same two pointing down for the pinch
    ['b_sandyclaws_claw', [c, o, c.rot90().rot90().flipX(), o.rot90().rot90().flipX()]],
    ['b_sandyclaws_bubble', [bubble()]],
  ];
}
