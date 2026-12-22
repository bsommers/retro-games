// MARLEY: Scrooge's late partner, as Dickens left him. Pigtail, waistcoat, spectacles pushed up on the
// forehead, a kerchief holding his jaw shut, and the chain he forged in life.
import { PixBuf } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

function link(b: PixBuf, x: number, y: number, flat: boolean): void {
  b.ellipse(x, y, flat ? 2.5 : 1.5, flat ? 1.5 : 2.5, '9').set(x, y, '0').set(x - 1, y - 1, '7');
}
function chain(b: PixBuf, pts: ReadonlyArray<readonly [number, number]>): void {
  pts.forEach((p, i) => link(b, p[0], p[1], i % 2 === 0));
}
function cashbox(b: PixBuf, x: number, y: number): void {
  b.rect(x, y, 11, 8, 'd').rect(x, y, 11, 2, 'p').rect(x, y + 7, 11, 1, 'c').rect(x + 4, y + 2, 3, 3, 'q').set(x + 5, y + 3, '0');
}
function padlock(b: PixBuf, x: number, y: number): void {
  b.rect(x + 1, y, 5, 1, '7').rect(x + 1, y, 1, 4, '7').rect(x + 5, y, 1, 4, '7');
  b.rect(x, y + 3, 7, 6, '8').rect(x, y + 8, 7, 1, '9').rect(x + 3, y + 5, 1, 2, '0');
}

/** `stage` 0..2 = wear; at 2 the kerchief slips and the jaw drops to his chest. */
function marley(stage: number, wince: boolean): PixBuf {
  const b = new PixBuf(60, 62), cx = 30;
  // coat, ending in tatters of mist instead of feet
  b.poly([[cx - 12, 23], [cx + 12, 23], [cx + 15, 44], [cx + 11, 58], [cx + 8, 50], [cx + 4, 60], [cx + 1, 51],
    [cx - 4, 57], [cx - 7, 49], [cx - 13, 56], [cx - 15, 43]], 'v');
  b.poly([[cx + 5, 24], [cx + 12, 24], [cx + 15, 44], [cx + 11, 55], [cx + 8, 47], [cx + 6, 34]], '2');
  b.line(cx - 11, 26, cx - 13, 43, 'w').line(cx - 7, 46, cx - 6, 51, '4');
  // waistcoat, buttons, neckcloth
  b.poly([[cx - 6, 24], [cx + 6, 24], [cx + 5, 41], [cx, 45], [cx - 5, 41]], '8');
  b.rect(cx - 1, 29, 2, 2, 'p').rect(cx - 1, 33, 2, 2, 'p').rect(cx - 1, 37, 2, 2, 'p');
  b.poly([[cx - 4, 23], [cx + 4, 23], [cx, 30]], '6');
  b.line(cx - 7, 24, cx - 3, 36, '1').line(cx + 7, 24, cx + 3, 36, '1');

  // arms held out under the weight
  for (const s of [-1, 1]) {
    b.line(cx + s * 10, 26, cx + s * 18, 34, 'v', 5).line(cx + s * 18, 34, cx + s * 22, 27, 'v', 4);
    b.rect(cx + s * 22 - 2, 27, 5, 2, '6');
    b.ellipse(cx + s * 22, 25, 2, 2, '5').set(cx + s * 24, 22, '5').set(cx + s * 22, 22, '5');
  }

  // head
  b.ellipse(cx, 13, 9, 10, '5');
  b.line(cx + 6, 9, cx + 7, 18, '4', 2);
  // hair and pigtail
  b.ellipse(cx - 9, 13, 2, 4, '9').ellipse(cx + 9, 13, 2, 4, '9');
  b.line(cx + 9, 16, cx + 14, 20, '8', 2).rect(cx + 14, 20, 3, 3, '0');
  // hollow eyes, heavy brows
  if (wince) b.line(cx - 6, 13, cx - 3, 14, '1', 2).line(cx + 3, 14, cx + 6, 13, '1', 2);
  else {
    b.rect(cx - 6, 11, 4, 4, '1').rect(cx + 3, 11, 4, 4, '1');
    b.set(cx - 5, 12, '6').set(cx + 4, 12, '6');
  }
  b.line(cx - 7, 9, cx - 2, 10, '9').line(cx + 7, 9, cx + 2, 10, '9');
  b.line(cx, 12, cx - 1, 17, '8').line(cx - 1, 17, cx + 1, 17, '8');
  // spectacles pushed up
  for (const s of [-1, 1]) b.ellipse(cx + s * 4, 6, 2.5, 2, 'p').ellipse(cx + s * 4, 6, 1, 1, '5');
  b.rect(cx - 1, 5, 3, 1, 'p');

  if (stage < 2) {
    b.rect(cx - 3, 20, 7, 1, '2');
    // the kerchief: a narrow band under the chin and up both cheeks, knotted on top
    const tie: ReadonlyArray<readonly [number, number]> = [[cx - 6, 3], [cx - 8, 10], [cx - 7, 18], [cx - 2, 21], [cx + 2, 21], [cx + 7, 18], [cx + 8, 10], [cx + 6, 3]];
    for (const [k, t] of [['2', 4], ['6', 2]] as const) for (let i = 0; i + 1 < tie.length; i++) b.line(tie[i]![0], tie[i]![1], tie[i + 1]![0], tie[i + 1]![1], k, t);
    for (const s of [-1, 1]) b.poly([[cx + s, 3], [cx + s * 8, 0], [cx + s * 7, 4]], '6').line(cx + s * 2, 3, cx + s * 6, 2, '8');
    b.ellipse(cx, 2, 2, 1.5, '7');
    b.line(cx - 3, 19, cx + 3, 19, '2');
  } else {
    // unbound: the lower jaw hangs on his breast
    b.poly([[cx - 6, 18], [cx + 6, 18], [cx + 4, 32], [cx - 4, 32]], '1');
    b.rect(cx - 5, 18, 11, 2, '6').set(cx - 2, 19, '1').set(cx + 2, 19, '1');
    b.poly([[cx - 6, 29], [cx + 6, 29], [cx + 3, 35], [cx - 3, 35]], '5').rect(cx - 3, 29, 7, 2, '6');
    b.line(cx + 9, 16, cx + 12, 36, '6', 2).line(cx - 10, 17, cx - 8, 20, '6', 2);
  }

  // the chain: hands to waist, round the waist, and trailing
  chain(b, [[cx - 22, 29], [cx - 21, 33], [cx - 19, 37], [cx - 16, 40], [cx - 12, 41], [cx - 8, 43], [cx - 4, 44], [cx, 45], [cx + 4, 44],
    [cx + 8, 43], [cx + 12, 41], [cx + 16, 40], [cx + 19, 37], [cx + 21, 33], [cx + 22, 29]]);
  if (stage === 0) {
    cashbox(b, cx - 26, 40);
    chain(b, [[cx - 21, 38], [cx - 6, 48], [cx - 7, 52]]);
    padlock(b, cx - 10, 49);
  } else chain(b, [[cx - 21, 37], [cx - 22, 41]]);
  if (stage < 2) {
    padlock(b, cx + 15, 43);
    chain(b, [[cx + 21, 36], [cx + 23, 40], [cx + 23, 44]]);
  }
  // a ledger swinging at the belt
  chain(b, [[cx + 6, 46], [cx + 7, 49]]);
  b.rect(cx + 3, 51, 11, 8, 'c').rect(cx + 4, 52, 9, 6, 'f').rect(cx + 8, 51, 1, 8, 'b').rect(cx + 5, 54, 2, 1, '9').rect(cx + 10, 55, 2, 1, '9');
  if (stage > 0) b.line(cx - 12, 30, cx - 9, 36, '1').line(cx + 10, 45, cx + 13, 52, '1', 2).line(cx - 11, 47, cx - 9, 54, '.', 2);
  return b.outline('1');
}

/** Just the edge of the body, lit: flashed while he is pulling himself together. */
function rim(src: PixBuf): PixBuf {
  const o = src.clone().outline('q'), b = new PixBuf(o.w, o.h);
  for (let i = 0; i < o.d.length; i++) if (o.d[i] && !src.d[i]) b.d[i] = o.d[i]!;
  return b;
}

/** 0 lying flat, 1 edge on. */
function chainLink(flat: boolean): PixBuf {
  const b = new PixBuf(9, 9);
  b.ellipse(4, 4, flat ? 3 : 2, flat ? 2 : 3, '8').ellipse(4, 4, flat ? 1 : 0, flat ? 0 : 1, '0').set(3, 2, '7');
  return b.outline('0');
}
function box(): PixBuf {
  const b = new PixBuf(24, 20);
  b.rect(2, 5, 20, 13, 'd').rect(2, 5, 20, 4, 'p').rect(3, 5, 18, 1, 'q').rect(2, 16, 20, 2, 'c');
  b.rect(4, 5, 2, 13, '9').rect(18, 5, 2, 13, '9').rect(10, 8, 4, 5, 'q').rect(11, 10, 2, 2, '0');
  b.rect(9, 2, 6, 1, '8').rect(9, 2, 1, 3, '8').rect(14, 2, 1, 3, '8');
  return b.outline('0');
}
function lock(): PixBuf {
  const b = new PixBuf(15, 17);
  b.ellipse(7, 6, 4, 4, '7').ellipse(7, 6, 2, 2, '.');
  b.rect(2, 7, 11, 8, '8').rect(2, 7, 11, 2, '7').rect(2, 13, 11, 2, '9').rect(6, 9, 3, 2, '0').rect(7, 11, 1, 2, '0');
  return b.outline('0');
}
function ledger(open: boolean): PixBuf {
  const b = new PixBuf(26, 17);
  if (open) {
    b.poly([[1, 3], [12, 5], [12, 15], [1, 13]], 'c').poly([[24, 3], [13, 5], [13, 15], [24, 13]], 'c');
    b.poly([[3, 3], [12, 5], [12, 13], [3, 11]], 'f').poly([[22, 3], [13, 5], [13, 13], [22, 11]], 'f');
    for (let y = 6; y < 12; y += 2) b.line(5, y - 1, 10, y, '9').line(15, y, 20, y - 1, '9');
  } else {
    b.rect(6, 2, 14, 13, 'c').rect(6, 2, 3, 13, 'b').rect(18, 4, 2, 10, 'f').rect(11, 5, 6, 3, 'p').rect(9, 14, 11, 1, 'f');
  }
  return b.outline('0');
}
function paper(): PixBuf {
  const b = new PixBuf(7, 8);
  b.rect(1, 1, 5, 6, '6').rect(2, 2, 3, 1, '9').rect(2, 4, 3, 1, '9').set(5, 1, 'f');
  return b.outline('k');
}
function coin(): PixBuf {
  const b = new PixBuf(7, 7);
  b.ellipse(3, 3, 2, 2, 'p').set(2, 2, 'q').set(3, 3, 'd');
  return b.outline('0');
}

export function paint(): BossArt {
  const body: PixBuf[] = [], rims: PixBuf[] = [];
  // frame = stage * 2 + wince
  for (let stage = 0; stage < 3; stage++) for (const wince of [false, true]) {
    const m = marley(stage, wince);
    body.push(m); rims.push(rim(m));
  }
  return [
    ['b_marley', body],
    ['b_marley_rim', rims],
    ['b_marley_link', [chainLink(true), chainLink(false)]],
    ['b_marley_box', [box()]],
    ['b_marley_lock', [lock()]],
    ['b_marley_ledger', [ledger(false), ledger(true)]],
    ['b_marley_paper', [paper()]],
    ['b_marley_coin', [coin()]],
  ];
}
