// KRAMPUS: ribbed horns, shaggy fur, a long red tongue, one cloven hoof and one clawed foot, chains with
// bells, a bundle of birch switches, and a wicker basket that rides on his back.
//
// Body canvas is 80 x 62. Frames: 0 idle, 1 breathe, 2 wince, 3 wind-up, 4 strike, 5 roar, 6 tongue lash
// (mouth open, tongue drawn by the fight); 7..13 are the same poses enraged.
import { PixBuf, ci } from '../../core/pix.ts';
import type { BossArt } from '../bossart.ts';

type P = PixBuf;
type Pt = readonly [number, number];
const W = 80, H = 62, CX = 40;

/** Paint a part on its own layer, outline it, and lay it on top: that keeps limbs readable against fur. */
function layer(dst: P, paint: (p: P) => void): void {
  const p = new PixBuf(dst.w, dst.h);
  paint(p);
  dst.paste(p.outline('0'), 0, 0);
}

/** Ragged tufts along a run of points. */
function tufts(p: P, pts: ReadonlyArray<Pt>, dx: number, dy: number, k: string): void {
  for (const [x, y] of pts) p.poly([[x - 2, y], [x + 2, y], [x + dx, y + dy]], k);
}

/** A thick tapering limb. */
function limb(p: P, a: Pt, b: Pt, r0: number, r1: number, k: string): void {
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = r0 + (r1 - r0) * t;
    p.ellipse(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), r, r, k);
  }
}

function horn(p: P, s: number, lift: number): void {
  const pt = (t: number): Pt => {
    const u = 1 - t;
    const x = u * u * u * 6 + 3 * u * u * t * 24 + 3 * u * t * t * 35 + t * t * t * 19;
    const y = u * u * u * 21 + 3 * u * u * t * 20 + 3 * u * t * t * 4 + t * t * t * 2;
    return [CX + s * x - (s < 0 ? 1 : 0), y + lift * u];
  };
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, [x, y] = pt(t), r = 3.3 * (1 - t) + 0.45;
    p.ellipse(Math.round(x), Math.round(y), r, r, 'e');
  }
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, [x, y] = pt(t), r = 3.3 * (1 - t) + 0.45;
    p.set(x - s * r * 0.5, y - r * 0.6, 'f');
  }
  // growth rings
  for (const t of [0.12, 0.25, 0.38, 0.51, 0.64]) {
    const [x, y] = pt(t), [nx, ny] = pt(t + 0.03), r = 3.3 * (1 - t) + 0.6;
    const len = Math.hypot(nx - x, ny - y) || 1, ux = -(ny - y) / len, uy = (nx - x) / len;
    p.line(x - ux * r, y - uy * r, x + ux * r, y + uy * r, 'd');
  }
}

/** A tied bundle of birch switches held at `h`, pointing along angle `a`. */
function switches(p: P, h: Pt, a: number): void {
  for (let i = 0; i < 6; i++) {
    const b = a + (i - 2.5) * 0.14, len = 17 + ((i * 5) % 4);
    p.line(h[0] - Math.cos(a) * 4, h[1] - Math.sin(a) * 4, h[0] + Math.cos(b) * len, h[1] + Math.sin(b) * len, i % 2 ? 'f' : 'e');
    p.set(h[0] + Math.cos(b) * len * 0.62, h[1] + Math.sin(b) * len * 0.62, 'z');
  }
  const tx = h[0] + Math.cos(a) * 5, ty = h[1] + Math.sin(a) * 5;
  p.line(tx - Math.sin(a) * 3, ty + Math.cos(a) * 3, tx + Math.sin(a) * 3, ty - Math.cos(a) * 3, 'l', 2);
}

function bell(p: P, x: number, y: number): void {
  p.rect(x - 1, y - 3, 3, 1, 'p').rect(x - 2, y - 2, 5, 3, 'p').rect(x - 3, y + 1, 7, 1, 'p');
  p.set(x - 1, y - 2, 'q').set(x - 1, y - 1, 'q').set(x + 2, y, 'o').set(x, y + 2, '0');
}

function chain(p: P, a: Pt, b: Pt, sag: number): void {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.2);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * sag);
    if (i % 2) p.rect(x - 1, y, 3, 2, '8').set(x, y, '7');
    else p.rect(x, y - 1, 2, 3, '9').set(x, y - 1, '8');
  }
}

interface Pose {
  /** Upper body offset (breathing, rearing back). */
  bob: number;
  head: number;
  eyes: 'open' | 'shut' | 'narrow' | 'wide';
  mouth: 'snarl' | 'grin' | 'roar' | 'lash';
  left: Pt; right: Pt;
  switchAngle: number;
  sway: number;
}

const POSES: readonly Pose[] = [
  { bob: 0, head: 0, eyes: 'open', mouth: 'snarl', left: [13, 40], right: [67, 40], switchAngle: -1.95, sway: 0 },
  { bob: 1, head: 0, eyes: 'open', mouth: 'snarl', left: [13, 41], right: [67, 41], switchAngle: -1.88, sway: 1 },
  { bob: 1, head: 1, eyes: 'shut', mouth: 'grin', left: [14, 41], right: [66, 41], switchAngle: -1.9, sway: -1 },
  { bob: -1, head: 0, eyes: 'narrow', mouth: 'grin', left: [12, 22], right: [68, 38], switchAngle: -2.15, sway: -1 },
  { bob: 2, head: 2, eyes: 'narrow', mouth: 'roar', left: [22, 47], right: [68, 34], switchAngle: 2.75, sway: 2 },
  { bob: -1, head: -2, eyes: 'wide', mouth: 'roar', left: [10, 25], right: [70, 25], switchAngle: -1.75, sway: 0 },
  { bob: -2, head: -3, eyes: 'wide', mouth: 'lash', left: [12, 33], right: [68, 33], switchAngle: -2.3, sway: 0 },
];

function body(q: Pose): P {
  const b = new PixBuf(W, H), by = q.bob, hy = q.bob + q.head;

  // legs stay planted while the rest of him breathes
  layer(b, (p) => {
    // goat leg with a cloven hoof
    limb(p, [33, 45], [27, 50], 5, 3.5, 'b');
    limb(p, [27, 50], [31, 56], 3, 2, 'b');
    tufts(p, [[28, 49], [30, 53]], -3, 3, 'b');
    p.poly([[28, 55], [34, 55], [36, 60], [26, 60]], 'z').rect(29, 56, 2, 1, '9').line(31, 57, 31, 60, '0');
    // the other foot has claws
    limb(p, [47, 45], [53, 51], 5, 3.5, 'b');
    limb(p, [53, 51], [49, 56], 3, 2, 'b');
    tufts(p, [[52, 50], [51, 53]], 3, 3, 'b');
    p.ellipse(51, 57, 5, 2, 'y').rect(48, 56, 6, 1, 'x');
    for (const x of [46, 50, 54]) p.rect(x, 58, 2, 2, '7').set(x + 1, 60, '6');
    p.rect(30, 46, 2, 5, 'c').rect(48, 46, 2, 5, 'c');
  });

  // hunched torso
  layer(b, (p) => {
    p.poly([[23, 21 + by], [31, 16 + by], [49, 16 + by], [57, 21 + by], [59, 32 + by], [53, 47], [46, 50], [34, 50], [27, 47], [21, 32 + by]], 'b');
    tufts(p, [[23, 23 + by], [22, 29 + by], [23, 35 + by], [25, 41 + by]], -4, 4, 'b');
    tufts(p, [[57, 23 + by], [58, 29 + by], [57, 35 + by], [55, 41 + by]], 4, 4, 'b');
    tufts(p, [[30, 48], [35, 49], [40, 50], [45, 49], [50, 48]], q.sway, 4, 'b');
    tufts(p, [[28, 18 + by], [33, 17 + by], [47, 17 + by], [52, 18 + by]], 0, -3, 'b');
    // shaggy locks: light on top of each, shadow under
    for (let i = 0; i < 46; i++) {
      const x = 24 + ((i * 29) % 33), y = 20 + by + ((i * 17) % 27), lean = x < CX ? -1 : 1;
      p.line(x, y, x + lean, y + 3, i % 3 ? 'c' : 'z');
    }
    p.line(31, 17 + by, 24, 21 + by, 'd').line(49, 17 + by, 56, 21 + by, 'd');
    // chains slung crosswise, with bells
    chain(p, [24, 23 + by], [53, 45], 3);
    chain(p, [56, 23 + by], [28, 45], 3);
    bell(p, 29, 44);
    bell(p, 52, 44);
  });

  // arms
  for (const s of [-1, 1]) {
    const hand = s < 0 ? q.left : q.right;
    const sh: Pt = [CX + s * 17, 24 + by];
    const el: Pt = [(sh[0] + hand[0]) / 2 + s * 5, (sh[1] + hand[1]) / 2 + 3];
    layer(b, (p) => {
      limb(p, sh, el, 6, 4, 'b');
      limb(p, el, hand, 4, 3, 'b');
      tufts(p, [[el[0], el[1]], [(el[0] + sh[0]) / 2, (el[1] + sh[1]) / 2]], s * 4, 4, 'b');
      p.line(sh[0] + s, sh[1] - 4, el[0] + s * 2, el[1] - 2, 'c', 2);
      p.line(el[0], el[1] + 2, (el[0] + hand[0]) / 2, (el[1] + hand[1]) / 2 + 2, 'z');
    });
    if (s < 0) layer(b, (p) => switches(p, hand, q.switchAngle));
    else {
      layer(b, (p) => {
        const end: Pt = [hand[0] + q.sway, Math.min(55, hand[1] + 12)];
        chain(p, hand, end, 0);
        bell(p, end[0], end[1] + 3);
      });
    }
    layer(b, (p) => {
      p.ellipse(hand[0], hand[1], 3, 3, 'y').rect(hand[0] - 2, hand[1] - 2, 3, 1, 'x');
      for (const i of [-2, 0, 2]) p.set(hand[0] + i, hand[1] + 3, '7').set(hand[0] + i, hand[1] + 4, '7');
    });
  }

  // horns sit behind the head
  layer(b, (p) => horn(p, -1, hy));
  layer(b, (p) => horn(p, 1, hy));

  // head
  layer(b, (p) => {
    // fur mane and pointed ears
    p.ellipse(CX, 25 + hy, 11, 10, 'b');
    for (const s of [-1, 1]) {
      p.poly([[CX + s * 9, 23 + hy], [CX + s * 17, 24 + hy], [CX + s * 10, 29 + hy]], 'y');
      p.line(CX + s * 10, 25 + hy, CX + s * 14, 25 + hy, 'k');
      tufts(p, [[CX + s * 9, 30 + hy], [CX + s * 7, 33 + hy]], s * 4, 4, 'b');
    }
    tufts(p, [[CX - 4, 16 + hy], [CX, 15 + hy], [CX + 4, 16 + hy]], 0, -3, 'b');
    // face
    p.poly([[CX - 8, 20 + hy], [CX + 8, 20 + hy], [CX + 9, 27 + hy], [CX + 5, 36 + hy], [CX - 5, 36 + hy], [CX - 9, 27 + hy]], 'y');
    p.rect(CX - 1, 19 + hy, 3, 4, 'x').rect(CX - 8, 28 + hy, 2, 3, 'x').rect(CX + 7, 28 + hy, 2, 3, 'x');
    // heavy brow in a V
    p.line(CX - 9, 21 + hy, CX - 1, 25 + hy, 'z', 2).line(CX + 9, 21 + hy, CX + 1, 25 + hy, 'z', 2);
    for (const s of [-1, 1]) {
      const ex = CX + s * 4;
      if (q.eyes === 'shut') p.rect(ex - 2, 26 + hy, 5, 1, '0');
      else {
        const tall = q.eyes === 'narrow' ? 2 : q.eyes === 'wide' ? 4 : 3;
        p.rect(ex - 2, 25 + hy, 5, tall, 'q').rect(ex - 2 + (s < 0 ? 3 : 0), 25 + hy, 2, 1, 'y');
        p.rect(ex - s, 25 + hy + (tall > 2 ? 1 : 0), 1, tall > 2 ? 2 : 1, '0');
      }
    }
    // snout
    p.rect(CX - 2, 28 + hy, 5, 3, 'd').rect(CX - 2, 30 + hy, 2, 1, '0').rect(CX + 1, 30 + hy, 2, 1, '0');
    // mouth
    if (q.mouth === 'roar' || q.mouth === 'lash') {
      p.ellipse(CX, 36 + hy, 6, 4, 'k').rect(CX - 3, 35 + hy, 7, 4, '0');
      for (const s of [-1, 1]) {
        p.poly([[CX + s * 5, 32 + hy], [CX + s * 3, 32 + hy], [CX + s * 4, 36 + hy]], '6');
        p.poly([[CX + s * 4, 40 + hy], [CX + s * 2, 40 + hy], [CX + s * 3, 36 + hy]], '6');
      }
    } else {
      p.rect(CX - 6, 32 + hy, 13, 3, 'k');
      for (const x of [-5, -2, 2, 5]) p.set(CX + x, 32 + hy, '6');
      p.rect(CX - 5, 32 + hy, 1, 3, '6').rect(CX + 5, 32 + hy, 1, 3, '6');
    }
    // goatee tufts either side of the tongue
    for (const s of [-1, 1]) p.poly([[CX + s * 8, 33 + hy], [CX + s * 3, 36 + hy], [CX + s * 7, 42 + hy]], 'z');
  });

  // the tongue lolls out over his chest
  if (q.mouth === 'snarl' || q.mouth === 'grin' || q.mouth === 'roar') {
    layer(b, (p) => {
      const top = (q.mouth === 'roar' ? 37 : 34) + hy, len = q.mouth === 'grin' ? 7 : 12, w = q.sway;
      p.rect(CX - 2, top, 5, len * 0.5, 'l').rect(CX - 2 + w, top + len * 0.5, 5, len * 0.35, 'l');
      p.ellipse(CX + w * 2, top + len * 0.85, 2, 2, 'l');
      p.line(CX, top + 1, CX + w, top + len - 3, 'k').rect(CX - 1, top + 1, 1, len * 0.5, 'm');
    });
  }
  return rim(b.outline('0'));
}

/** A lit edge on the top of the fur, so he stands off a dark cavern. */
function rim(b: P): P {
  const fur = ci('b'), edge = ci('0'), lit = ci('c');
  for (let y = 1; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.get(x, y) === fur && (b.get(x, y - 1) === edge || b.get(x, y - 2) === edge)) b.set(x, y, lit);
  return b;
}

/** Red fur, burning horns. */
function enraged(src: P): P {
  return src.clone().swap('c', 'l').swap('b', 'k').swap('e', 'o').swap('f', 'q').swap('d', 'l');
}

function basket(full: boolean): P {
  const b = new PixBuf(24, 24);
  b.poly([[3, 9], [20, 9], [17, 21], [6, 21]], 'd');
  for (let y = 11; y < 21; y += 3) b.rect(5, y, 14, 1, 'c');
  for (let x = 7; x < 18; x += 3) for (let y = 9; y < 21; y += 3) b.rect(x + ((y / 3) % 2 ? 1 : 0), y, 1, 2, 'b');
  b.rect(2, 8, 20, 2, 'e').rect(2, 10, 20, 1, 'b');
  if (full) {
    for (const [x, y] of [[7, 6], [12, 4], [16, 6]] as const) {
      b.ellipse(x, y, 3, 2, 'e').set(x - 1, y - 1, 'b').set(x + 1, y, 'b').set(x, y + 1, 'b');
    }
  }
  return b.outline('0');
}

function cookie(): P {
  const b = new PixBuf(8, 8);
  b.ellipse(3.5, 3.5, 2.5, 2.5, 'e').set(3, 2, 'b').set(5, 4, 'b').set(2, 5, 'b').set(2, 2, 'f');
  return b.outline('0');
}

/** The chime that rides the bottom of a dropped chain, and a length of chain above it. */
function bigBell(): P {
  const b = new PixBuf(11, 12);
  b.rect(4, 1, 3, 2, '8').rect(3, 3, 5, 1, 'p').rect(2, 4, 7, 4, 'p').rect(1, 8, 9, 2, 'p');
  b.rect(3, 4, 1, 4, 'q').rect(7, 5, 1, 4, 'o').rect(4, 10, 3, 1, '8');
  return b.outline('0');
}

function link(): P {
  const b = new PixBuf(5, 8);
  b.rect(1, 1, 3, 6, '8').rect(2, 2, 1, 4, '0').set(1, 1, '7').set(1, 2, '7');
  return b.outline('0');
}

/** A birch twig in flight, along the direction (dx, 6). */
function twig(dx: number): P {
  const b = new PixBuf(11, 11);
  b.line(5 - dx * 0.66, 1, 5 + dx * 0.66, 9, 'f', 1).line(6 - dx * 0.66, 1, 6 + dx * 0.66, 9, 'e');
  b.set(5, 5, 'b').set(5 - dx * 0.3 + 2, 3, 'e').set(5 + dx * 0.3 - 2, 6, 'e');
  return b.outline('0');
}

/** A shard of the cavern ceiling. */
function spike(): P {
  const b = new PixBuf(9, 15);
  b.poly([[1, 1], [7, 1], [4, 13]], '9').poly([[1, 1], [3, 1], [4, 11]], '8').rect(2, 1, 3, 1, '7');
  return b.outline('0');
}

/** The tip of the long tongue. */
function tongueTip(): P {
  const b = new PixBuf(11, 11);
  b.poly([[2, 1], [8, 1], [9, 5], [5, 9], [1, 5]], 'l').rect(3, 2, 2, 4, 'm').line(5, 2, 5, 7, 'k');
  return b.outline('0');
}

export function paint(): BossArt {
  const calm = POSES.map(body);
  return [
    ['b_krampus', [...calm, ...calm.map(enraged)]],
    ['b_krampus_basket', [basket(true), basket(false)]],
    ['b_krampus_cookie', [cookie()]],
    ['b_krampus_bell', [bigBell()]],
    ['b_krampus_link', [link()]],
    ['b_krampus_twig', [twig(0)]],
    ['b_krampus_twigl', [twig(-5)]],
    ['b_krampus_twigr', [twig(5)]],
    ['b_krampus_spike', [spike()]],
    ['b_krampus_tongue', [tongueTip()]],
  ];
}
