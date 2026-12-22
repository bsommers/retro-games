// THE YULE CAT: only the parts that come out of the dark. Eyes, ears, grin, two paws, and what it throws.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;

/** `lid` 0 open, 1 narrowed, 2 shut. Drawn as the left eye (outer corner up and to the left). The slit is drawn live. */
function eye(lid: number): P {
  const b = new PixBuf(36, 26);
  if (lid === 2) {
    b.line(2, 8, 9, 13, '9', 2).line(9, 13, 22, 16, '9', 2).line(22, 16, 33, 15, '9', 2);
    b.line(6, 14, 4, 17, '9').line(15, 17, 14, 20, '9').line(10, 14, 28, 17, 'o');
    return b.outline('0');
  }
  if (lid === 0) {
    b.poly([[1, 4], [10, 4], [19, 6], [27, 10], [34, 17], [28, 21], [20, 23], [12, 21], [6, 16]], 'o');
    b.poly([[4, 6], [11, 6], [19, 8], [26, 11], [31, 17], [27, 19], [20, 21], [13, 19], [8, 15]], 'p');
    b.ellipse(18, 13, 8, 6, 'q').line(8, 8, 12, 8, 'i').line(9, 9, 11, 11, 'i');
    b.rect(12, 9, 3, 3, '6');
    b.line(1, 3, 19, 5, 'a', 2).line(19, 5, 34, 16, 'a', 2);
  } else {
    b.poly([[2, 8], [12, 10], [23, 12], [34, 17], [26, 19], [17, 20], [9, 16]], 'o');
    b.poly([[6, 11], [14, 12], [23, 13], [30, 17], [24, 18], [17, 18], [11, 15]], 'q');
    b.line(2, 7, 23, 11, 'a', 2).line(23, 11, 34, 16, 'a', 2);
  }
  return b.outline('0');
}

/** The left ear; flipped for the right. */
function ear(): P {
  const b = new PixBuf(42, 46);
  b.poly([[6, 2], [30, 18], [38, 44], [3, 44], [3, 24]], 'z');
  b.line(6, 2, 30, 18, '7').line(30, 18, 38, 44, '9').line(6, 2, 3, 24, '8').line(3, 24, 3, 43, '9');
  b.poly([[9, 11], [23, 22], [27, 37], [10, 38]], 'a').poly([[11, 17], [20, 25], [21, 34], [12, 34]], 'r');
  for (let i = 0; i < 4; i++) b.line(9 + i * 4, 40 - i, 11 + i * 4, 31 - i * 2, '9');
  b.line(6, 2, 4, 0, '7');
  return b.outline('0');
}

/** `mode` 0 grin, 1 wide open (throwing), 2 snarl (hurt). */
function grin(mode: number): P {
  const b = new PixBuf(108, 44), cx = 54;
  // nose
  b.poly([[cx - 7, 2], [cx + 7, 2], [cx, 8]], 'n').line(cx - 5, 3, cx + 4, 3, 'x').line(cx, 8, cx, 13, '9', 2);
  const drop = mode === 1 ? 19 : mode === 2 ? 6 : 10;
  const top = (x: number): number => 13 + Math.round(3 * Math.sin((Math.abs(x - cx) / 46) * Math.PI) - (Math.abs(x - cx) / 46) * 8);
  for (let x = cx - 46; x <= cx + 46; x++) {
    const u = (x - cx) / 46, y = top(x), d = Math.round(drop * (1 - u * u)) + 2;
    b.rect(x, y, 1, d, 'k').set(x, y - 1, 'l').set(x, y + d, 'l');
    if (mode === 1 && Math.abs(u) < 0.55) b.rect(x, y + d - Math.round(6 * (1 - (u / 0.55) ** 2)), 1, Math.round(6 * (1 - (u / 0.55) ** 2)), 'm');
  }
  // teeth: two rows of spikes with a pair of long fangs
  for (let x = cx - 40; x <= cx + 40; x += 8) {
    const u = (x - cx) / 46, y = top(x), d = Math.round(drop * (1 - u * u)) + 2;
    const fang = Math.abs(x - cx) === 16 || Math.abs(x - cx) === 24 && mode === 2;
    const len = Math.max(2, Math.min(d, fang ? 11 : 6));
    b.poly([[x - 3, y], [x + 3, y], [x, y + len]], '6').line(x + 2, y, x, y + len - 1, '7');
    b.poly([[x + 1, y + d], [x + 7, y + d], [x + 4, y + d - Math.max(2, Math.min(d - 1, 5))]], 'f');
  }
  return b.outline('0');
}

/** A huge forepaw seen from the front, leg running up out of sight. */
function paw(claws: boolean): P {
  const b = new PixBuf(46, 50);
  b.poly([[14, 1], [31, 1], [37, 24], [8, 24]], 'z').line(14, 1, 8, 23, '9', 2).line(31, 1, 37, 23, 'a', 2);
  b.ellipse(22.5, 29, 18, 13, 'z').ellipse(20, 26, 13, 8, 'a');
  for (let i = 0; i < 4; i++) {
    const x = 8 + i * 10, y = i === 0 || i === 3 ? 36 : 39;
    b.ellipse(x, y, 5, 5, '0').ellipse(x, y - 1, 5, 4, 'z').ellipse(x - 1, y - 2, 3, 2, '9').set(x - 2, y - 3, '8');
    if (claws) b.poly([[x - 2, y + 3], [x + 2, y + 3], [x + (i < 2 ? -2 : 2), y + 10]], '6').line(x, y + 3, x + (i < 2 ? -1 : 1), y + 7, '7');
    else b.rect(x - 1, y + 3, 2, 2, '8');
  }
  // fur tufts
  for (const [x, y] of [[6, 27], [39, 27], [10, 18], [35, 17], [23, 20]] as const) b.line(x, y, x + (x < 22 ? -3 : 3), y + 4, '9');
  return b.outline('8');
}

function yarn(): P {
  const b = new PixBuf(17, 17);
  b.ellipse(8, 8, 7, 7, 'l').ellipse(10, 10, 4, 4, 'k').ellipse(8, 8, 5, 5, 'l');
  b.line(2, 6, 12, 2, 'm').line(2, 10, 14, 5, 'm').line(4, 13, 14, 9, 'm').line(4, 3, 11, 14, 'n').line(8, 2, 14, 12, 'k');
  b.set(5, 4, '6').set(6, 4, 'n');
  return b.outline('6');
}

function hairball(): P {
  const b = new PixBuf(11, 11);
  b.ellipse(5, 5, 3, 3, 'c').line(1, 3, 4, 4, 'e').line(5, 1, 6, 3, 'd').line(9, 6, 7, 6, 'e').line(3, 9, 4, 7, 'd').set(4, 4, 'f').set(6, 6, 'b');
  return b.outline('f');
}

function mitten(glass: string, cuff: string): P {
  const b = new PixBuf(13, 14);
  b.ellipse(6, 5, 3, 4, glass).rect(3, 5, 7, 6, glass).ellipse(10, 7, 1.5, 2, glass);
  b.rect(3, 10, 7, 3, cuff).rect(4, 3, 1, 3, '6');
  return b.outline('6');
}

function sock(): P {
  const b = new PixBuf(12, 14);
  b.rect(3, 1, 5, 9, 'h').rect(3, 4, 5, 2, '6').rect(3, 1, 5, 2, 'l').ellipse(7, 10, 3, 2, 'h').rect(3, 8, 5, 3, 'h').rect(9, 9, 2, 3, 'l');
  return b.outline('6');
}

function claw(): P {
  const b = new PixBuf(9, 13);
  b.line(1, 1, 4, 11, '6').line(4, 1, 6, 9, '6').line(7, 1, 8, 6, '7').line(2, 1, 4, 8, '5');
  return b;
}

export function paint(): BossArt {
  return [
    ['b_yulecat_eye', [eye(0), eye(1), eye(2)]],
    ['b_yulecat_ear', [ear()]],
    ['b_yulecat', [grin(0), grin(1), grin(2)]],
    ['b_yulecat_paw', [paw(false), paw(true)]],
    ['b_yulecat_yarn', [yarn()]],
    ['b_yulecat_hair', [hairball()]],
    ['b_yulecat_mitten', [mitten('l', '7')]],
    ['b_yulecat_mitten2', [mitten('3', 'p')]],
    ['b_yulecat_sock', [sock()]],
    ['b_yulecat_claw', [claw()]],
  ];
}
