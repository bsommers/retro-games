// THE YODEL YETI: slate blue-grey shag, lederhosen braces, a Tyrolean hat, a handlebar moustache and an alphorn.
// (Deliberately a mountain local: dark fur, leather face, small eyes. No relation to any television snowman.)
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;
const W = 72, H = 66, CX = 36;

/** poses: 0 idle, 1 blink / wince, 2 heaving a boulder, 3 yodelling, 4 blowing the horn */
function yeti(stage: number, pose: number): P {
  const b = new PixBuf(W, H);
  // legs and great flat feet
  for (const s of [-1, 1]) {
    b.ellipse(CX + s * 11, 55, 8, 8, '9');
    b.ellipse(CX + s * 13, 61, 9, 3, 'y').ellipse(CX + s * 13, 62, 8, 2, 'c');
    for (let i = -5; i <= 5; i += 4) b.rect(CX + s * 13 + i, 61, 1, 3, 'b');
  }
  // body with ragged locks
  b.ellipse(CX, 37, 20, 18, '9');
  b.ellipse(CX - 4, 33, 13, 11, '8');
  b.ellipse(CX - 4, 35, 13, 11, '9');
  for (let i = -18; i <= 18; i += 6) b.poly([[CX + i - 3, 50], [CX + i + 3, 50], [CX + i - 1, 56 - (Math.abs(i) % 4)]], '9');
  // shag strokes
  for (let i = 0; i < 46; i++) {
    const x = CX - 17 + ((i * 29) % 35), y = 24 + ((i * 17) % 28);
    if (b.get(x, y)) b.line(x, y, x - 1, y + 2, i % 3 === 0 ? '8' : 'a');
  }
  // arms
  const up = pose === 2, cup = pose === 3;
  for (const s of [-1, 1]) {
    const sh = CX + s * 17;
    const hx = up ? CX + s * 22 : cup ? CX + s * 13 : pose === 4 ? CX + s * 6 : CX + s * 25;
    const hy = up ? 9 : cup ? 24 : pose === 4 ? 36 : 46;
    const ex = CX + s * (pose === 4 ? 23 : 26), ey = up ? 24 : cup || pose === 4 ? 38 : 35;
    b.line(sh, 30, ex, ey, 'a', 10).line(ex, ey, hx, hy, 'a', 8);
    b.line(sh - s, 29, ex - s, ey - 1, '9', 8).line(ex - s, ey - 1, hx - s, hy, '9', 6);
    b.line(sh, 26, ex, ey - 4, '8', 2);
    for (let i = 0; i < 4; i++) b.line(ex - 3 + i * 2, ey + 3, ex - 4 + i * 2, ey + 6, '9');
    b.ellipse(hx, hy, 4, 4, 'y').ellipse(hx - s, hy - 1, 2, 2, 'x');
    b.set(hx - 2, hy + 3, 'c').set(hx, hy + 4, 'c').set(hx + 2, hy + 3, 'c');
  }
  // lederhosen: shorts, braces, chest strap with an edelweiss
  b.poly([[CX - 14, 44], [CX + 14, 44], [CX + 15, 55], [CX + 3, 55], [CX, 50], [CX - 3, 55], [CX - 15, 55]], 'c');
  b.rect(CX - 14, 44, 29, 2, 'b').rect(CX - 14, 46, 29, 1, 'd').rect(CX - 2, 44, 5, 3, 'p').rect(CX - 14, 53, 10, 1, 'b').rect(CX + 5, 53, 10, 1, 'b');
  b.line(CX - 12, 27, CX - 9, 44, 'c', 4).line(CX - 13, 27, CX - 10, 44, 'd', 1);
  if (stage < 1) b.line(CX + 12, 27, CX + 9, 44, 'c', 4).line(CX + 11, 27, CX + 8, 44, 'd', 1);
  else b.line(CX + 9, 44, CX + 17, 51, 'c', 3).rect(CX + 16, 51, 3, 3, 'p'); // a brace has gone
  b.rect(CX - 11, 36, 23, 5, 'c').rect(CX - 11, 36, 23, 1, 'd').rect(CX - 11, 40, 23, 1, 'b');
  b.rect(CX - 1, 36, 3, 5, '6').rect(CX - 2, 37, 5, 3, '6').set(CX, 38, 'p');
  b.rect(CX - 11, 43, 3, 3, 'p').rect(CX + 8, 43, 3, 3, 'p');
  // head
  b.ellipse(CX, 19, 14, 13, '9');
  b.ellipse(CX - 3, 14, 8, 6, '8').ellipse(CX - 3, 16, 9, 7, '9');
  for (const s of [-1, 1]) {
    b.poly([[CX + s * 10, 14], [CX + s * 18, 24], [CX + s * 12, 24], [CX + s * 15, 31], [CX + s * 6, 29]], '9');
    b.line(CX + s * 12, 19, CX + s * 14, 24, 'a').line(CX + s * 10, 24, CX + s * 11, 28, '8');
  }
  // leathery face: heavy brow, small deep-set eyes, big nose
  b.ellipse(CX, 21, 9, 8, 'y');
  b.ellipse(CX, 20, 7, 5, 'x');
  const wince = pose === 1;
  for (const s of [-1, 1]) {
    if (wince) b.line(CX + s * 7, 18, CX + s * 3, 19, 'b').line(CX + s * 3, 19, CX + s * 6, 21, 'b');
    else if (pose >= 3) b.line(CX + s * 6, 20, CX + s * 4, 18, '0').line(CX + s * 4, 18, CX + s * 2, 20, '0');
    else b.rect(CX + s * 4 - 1, 18, 3, 3, '0').set(CX + s * 4 - (s > 0 ? 1 : 0), 18, '6');
    const tilt = stage >= 2 ? 2 : 0;
    b.line(CX + s * 1, 17 + (tilt ? 0 : -1), CX + s * 8, 15 - tilt + 1, 'a', 2);
  }
  b.ellipse(CX, 22, 3, 2, 'c').set(CX - 1, 21, 'y').set(CX - 2, 23, 'b').set(CX + 2, 23, 'b');
  // mouth
  if (pose === 3) b.ellipse(CX, 29, 4, 4, '0').ellipse(CX, 31, 2, 1, 'l');
  else if (pose === 4) b.ellipse(CX - 8, 25, 3, 3, 'n').ellipse(CX + 8, 25, 3, 3, 'n').rect(CX - 2, 27, 5, 3, '0');
  else if (wince || pose === 2) b.rect(CX - 4, 28, 9, 2, '0');
  else b.rect(CX - 2, 28, 5, 1, 'b');
  // handlebar moustache
  for (const s of [-1, 1]) {
    b.line(CX, 25, CX + s * 7, 27, 'f', 3).line(CX + s * 7, 27, CX + s * 12, 25, 'f', 2).line(CX + s * 12, 25, CX + s * 12, 22, 'f');
    b.line(CX + s * 2, 26, CX + s * 8, 28, 'e');
  }
  // the hat: proud, then knocked crooked, then gone
  if (stage < 2) {
    const k = stage * 4;
    b.poly([[CX - 9 + k, 9], [CX - 6 + k, 1 + stage], [CX + 1 + k, 3 + stage], [CX + 7 + k, 1 + stage * 3], [CX + 9 + k, 9 + stage * 3]], 'h');
    b.line(CX - 8 + k, 7, CX + 8 + k, 7 + stage * 3, 'l', 2);
    b.line(CX - 14 + k, 10 - stage, CX + 14 + k, 10 + stage * 3, 'g', 2);
    b.line(CX - 5 + k, 2 + stage, CX - 1 + k, 2 + stage, 'i');
    b.line(CX + 8 + k, 6 + stage * 2, CX + 15 + k, 1 + stage * 5, '6', 2).line(CX + 10 + k, 5 + stage * 3, CX + 16 + k, 1 + stage * 6, 'm');
    b.set(CX + 8 + k, 7 + stage * 2, 'p');
  } else {
    // bare crown: a cowlick and a sticking plaster
    b.line(CX - 2, 7, CX - 5, 2, '9', 3).line(CX + 1, 7, CX + 2, 2, '8', 2);
    b.line(CX + 4, 8, CX + 11, 13, 'f', 3).line(CX + 10, 8, CX + 5, 13, 'f', 3).set(CX + 8, 10, 'e');
  }
  return b.outline('0');
}

/** The horn slung across the chest at rest. */
function hornRest(): P {
  const b = new PixBuf(72, 34);
  b.line(5, 4, 58, 24, 'c', 4).line(5, 3, 58, 23, 'd', 2).line(8, 3, 56, 21, 'e');
  b.poly([[55, 20], [68, 19], [70, 31], [58, 30]], 'd');
  b.line(68, 20, 69, 30, 'b', 3).line(57, 21, 66, 21, 'e');
  for (const t of [16, 32, 48]) b.line(t + 1, 6 + (t * 20) / 53, t - 1, 11 + (t * 20) / 53, 'p', 2);
  b.rect(2, 2, 4, 4, '8');
  return b.outline('0');
}

/** Levelled: pointing straight down, bell and all. */
function hornAim(glow: boolean): P {
  const b = new PixBuf(28, 42);
  b.rect(12, 1, 5, 28, 'd').rect(12, 1, 2, 28, 'e').rect(16, 1, 1, 28, 'c').rect(12, 1, 5, 3, '8');
  b.poly([[12, 28], [16, 28], [20, 33], [25, 37], [3, 37], [8, 33]], 'd');
  b.line(12, 29, 6, 36, 'e', 2).line(17, 29, 22, 36, 'c', 2);
  for (const y of [8, 17, 26]) b.rect(11, y, 7, 2, 'p');
  b.ellipse(14, 37, 12, 3, 'e').ellipse(14, 37, 9, 1.5, glow ? 'q' : 'b');
  return b.outline('0');
}

function boulder(turn: number): P {
  let b = new PixBuf(13, 13);
  b.poly([[4, 1], [9, 1], [11, 4], [11, 9], [8, 11], [3, 10], [1, 7], [1, 4]], '9');
  b.poly([[4, 2], [8, 2], [9, 4], [5, 5], [2, 5]], '8').rect(5, 2, 3, 1, '6').line(6, 6, 9, 9, 'a').line(3, 8, 5, 8, 'a');
  for (let i = 0; i < turn; i++) b = b.rot90();
  return b.outline('0');
}

function chunk(): P {
  const b = new PixBuf(11, 11);
  b.poly([[3, 1], [7, 1], [9, 3], [9, 7], [6, 9], [2, 8], [1, 5]], '6');
  b.line(3, 8, 8, 6, '5', 2).line(6, 9, 9, 6, '4');
  return b.outline('2');
}

function note(k: string, o: string): P {
  const b = new PixBuf(8, 9);
  b.rect(4, 1, 1, 6, k).rect(5, 1, 2, 2, k).ellipse(2.5, 6, 1.5, 1, k);
  return b.outline(o);
}

function blast(): P {
  const b = new PixBuf(14, 9);
  b.line(1, 2, 7, 6, 'q', 2).line(7, 6, 12, 2, 'q', 2).line(3, 2, 7, 4, '6').line(7, 4, 10, 2, '6');
  return b.outline('o');
}

export function paint(): BossArt {
  const bodies: P[] = [];
  for (let s = 0; s < 3; s++) for (let p = 0; p < 5; p++) bodies.push(yeti(s, p));
  return [
    ['b_yeti', bodies],
    ['b_yeti_horn', [hornRest()]],
    ['b_yeti_aim', [hornAim(false), hornAim(true)]],
    ['b_yeti_rock', [boulder(0), boulder(1), boulder(2), boulder(3)]],
    ['b_yeti_snow', [chunk()]],
    ['b_yeti_note', [note('q', '0')]],
    ['b_yeti_echo', [note('4', '2')]],
    ['b_yeti_blast', [blast()]],
  ];
}
