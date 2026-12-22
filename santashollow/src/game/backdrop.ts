// Procedural backdrops. A scene is composed from three independent choices:
//   chapter -> sky mood and landmark, clime -> horizon and ground, era -> props and the colour grade.
// The static layers are baked once per stage; `animate` adds the few moving accents each frame.
import { Surface, mix, scaleColor, type Color } from '../core/surface.ts';
import { Rng, TAU, clamp } from '../core/util.ts';
import { text } from '../core/font.ts';
import { gradeHex } from './palette.ts';
import type { ChapterId, ClimeId, EraId } from './config.ts';

export interface Backdrop {
  base: Surface;
  /** Ground surface y for every x column. */
  ground: Float32Array;
  animate(dst: Surface, t: number): void;
}

type Stops = ReadonlyArray<readonly [number, string]>;
const SKY: Record<ChapterId, Record<ClimeId, Stops>> = {
  north: {
    snow: [[0, '070b24'], [0.55, '18246a'], [1, '3f63b0']],
    beach: [[0, '1f6fd0'], [0.6, '6fb7f2'], [1, 'd9f0ff']],
    mountain: [[0, '141a52'], [0.55, '6a5fa8'], [1, 'f0a39a']],
  },
  misfit: {
    snow: [[0, '1c1240'], [0.5, '6a3a86'], [1, 'e58a6a']],
    beach: [[0, '3a2a7a'], [0.5, 'e0608a'], [1, 'ffc56a']],
    mountain: [[0, '24143c'], [0.5, '8a3f7a'], [1, 'f2b05a']],
  },
  south: {
    snow: [[0, '010308'], [0.6, '06202a'], [1, '0f4a44']],
    beach: [[0, '02060f'], [0.6, '082a3a'], [1, '127a70']],
    mountain: [[0, '020208'], [0.6, '14143a'], [1, '2a4a5a']],
  },
  hollow: {
    snow: [[0, '0c0406'], [0.5, '2a0c16'], [1, '5a1a26']],
    beach: [[0, '14060a'], [0.5, '5a1420'], [1, 'c0502a']],
    mountain: [[0, '0a0408'], [0.5, '240c1e'], [1, '4a1c3a']],
  },
};

/** Backdrops sit behind the action, so they are dimmed per era (the classic tube is nearly black). */
const DIM: Record<EraId, number> = { classic: 0.34, victorian: 0.78, modern: 0.7, ancient: 0.74 };

export function groundProfile(W: number, H: number, relief: number): Float32Array {
  const g = new Float32Array(W + 1);
  for (let x = 0; x <= W; x++) {
    const u = x / W;
    const f = 0.6 * (0.5 + 0.5 * Math.cos(TAU * u)) + 0.4 * (0.5 + 0.5 * Math.sin(TAU * 2.5 * u + 0.6));
    g[x] = H - 13 - relief * f;
  }
  return g;
}

export function makeBackdrop(W: number, H: number, era: EraId, clime: ClimeId, chapter: ChapterId, relief: number, seed: number): Backdrop {
  const rng = new Rng(seed * 7919 + 17);
  const dim = DIM[era];
  const C = (h: string, k = 1): Color => scaleColor(gradeHex(era, h), dim * k);
  const s = new Surface(W, H);
  const ground = groundProfile(W, H, relief);
  const horizon = Math.round(H * (clime === 'beach' ? 0.7 : 0.78));

  // ---- sky
  s.gradient(0, 0, W, horizon + 8, SKY[chapter][clime].map(([t, h]) => [t, C(h)] as const), 6);
  const stars: Array<[number, number, number]> = [];
  const day = chapter === 'north' && clime === 'beach';
  if (!day) for (let i = 0; i < (W * H) / 900; i++) stars.push([rng.int(0, W - 1), rng.int(0, Math.round(horizon * 0.8)), rng.next()]);
  const starC = era === 'classic' ? scaleColor(gradeHex(era, 'ffffff'), 0.9) : C('fff8e0', 1.25);
  for (const [x, y, b] of stars) s.pset(x, y, mix(C('8090c0'), starC, b));

  // ---- sun, moon or worse
  const orbX = Math.round(W * (chapter === 'misfit' ? 0.2 : 0.8)), orbY = Math.round(H * 0.16);
  if (day) { s.circ(orbX, orbY, 11, C('fff27a', 1.3)); s.circ(orbX, orbY, 8, C('ffffff', 1.3)); }
  else if (chapter === 'north') { s.circ(orbX, orbY, 9, C('f4f0d8', 1.2)); s.circ(orbX - 3, orbY - 2, 2, C('c8c4b0', 1.1)); s.circ(orbX + 3, orbY + 3, 1, C('c8c4b0', 1.1)); }
  else if (chapter === 'misfit') { s.circ(orbX, orbY, 9, C('ffe9a0', 1.2)); s.circ(orbX + 4, orbY - 2, 8, C(SKY.misfit[clime][0]![1])); }
  else if (chapter === 'south') { s.circ(orbX, orbY, 10, C('0a0a10', 1)); s.circO(orbX, orbY, 10, C('5fe8c8', 1.2)); s.circO(orbX, orbY, 12, C('1f7a6a', 1)); }
  else { s.circ(orbX, orbY, 8, C('ff5a3a', 1.1)); s.circ(orbX, orbY, 5, C('ffb070', 1.2)); }

  // ---- ancient: constellations, a reindeer and a tree drawn in the stars
  if (era === 'ancient' && !day) {
    const pts: Array<[number, number]> = [[0.12, 0.1], [0.2, 0.16], [0.27, 0.1], [0.2, 0.24], [0.14, 0.3], [0.28, 0.3]];
    const p = pts.map(([u, v]) => [Math.round(W * u), Math.round(H * v)] as const);
    for (const [a, b] of [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] as const) s.line(p[a]![0], p[a]![1], p[b]![0], p[b]![1], C('4a5a8a', 1.1));
    for (const q of p) s.rect(q[0] - 1, q[1] - 1, 2, 2, C('fff8e0', 1.4));
  }

  // ---- far layer per clime
  const hill = (base: number, amp: number, f: number, ph: number, c: Color): void => {
    for (let x = 0; x < W; x++) {
      const y = Math.round(base - amp * (0.5 + 0.5 * Math.sin(x * f + ph)) - amp * 0.3 * Math.sin(x * f * 2.7 + ph * 2));
      s.rect(x, y, 1, H - y, c);
    }
  };
  const pine = (x: number, y: number, h: number, c: Color, snow: Color): void => {
    for (let i = 0; i < h; i++) { const w = 1 + ((i * 0.55) | 0) - ((i % 4 === 3) ? 1 : 0); s.rect(x - w, y - h + i, w * 2 + 1, 1, c); if (i % 4 === 0 && i) s.rect(x - w, y - h + i, w, 1, snow); }
    s.rect(x, y, 1, 2, c);
  };
  if (clime === 'snow') {
    hill(horizon, 16, 0.021, 1.3, C('3a4f8a'));
    hill(horizon + 8, 12, 0.033, 4.1, C('6a82b8'));
    for (let i = 0; i < W / 14; i++) { const x = rng.int(2, W - 3); pine(x, horizon + 6 + rng.int(-3, 3), rng.int(9, 16), C('173a2c'), C('cfe0f0')); }
    hill(horizon + 20, 9, 0.027, 2.2, C('a9bfe0'));
  } else if (clime === 'beach') {
    const seaTop = horizon - 10;
    s.gradient(0, seaTop, W, H - seaTop, [[0, C(chapter === 'south' ? '0a3a4a' : chapter === 'hollow' ? '5a1a2a' : '1f6fb0')], [1, C(chapter === 'south' ? '127a70' : chapter === 'hollow' ? 'a0402a' : '4fc0c8')]], 5);
    // distant island with one palm
    const ix = Math.round(W * 0.7);
    for (let x = -22; x <= 22; x++) { const h = Math.round(6 * Math.cos((x / 22) * (Math.PI / 2))); s.rect(ix + x, seaTop - h, 1, h, C('2c5a3a')); }
    s.line(ix + 4, seaTop - 5, ix + 8, seaTop - 18, C('3d2418')); s.line(ix + 5, seaTop - 5, ix + 9, seaTop - 18, C('3d2418'));
    for (const a of [-2.6, -2.0, -1.2, -0.5, 0.2]) s.line(ix + 9, seaTop - 18, ix + 9 + Math.cos(a) * 9, seaTop - 18 + Math.sin(a) * 6 + 3, C('1f8a3b'));
  } else {
    const peaks = (base: number, amp: number, step: number, c: Color, cap: Color): void => {
      let y = base - amp * rng.next(), dir = -1;
      const ys: number[] = [];
      for (let x = 0; x < W; x++) {
        if (x % step === 0) dir = rng.chance(0.5) ? -1 : 1;
        y = clamp(y + dir * rng.range(0.6, 1.5), base - amp, base);
        ys.push(Math.round(y));
      }
      for (let x = 0; x < W; x++) { s.rect(x, ys[x]!, 1, H - ys[x]!, c); if (ys[x]! < base - amp * 0.55) s.rect(x, ys[x]!, 1, Math.max(1, ((base - amp * 0.55 - ys[x]!) * 0.5) | 0), cap); }
    };
    peaks(horizon - 4, H * 0.3, 9, C('3a3f6a'), C('c9d2ee'));
    peaks(horizon + 6, H * 0.18, 6, C('54587a'), C('e6ecfa'));
    for (let i = 0; i < W / 22; i++) pine(rng.int(2, W - 3), horizon + 12 + rng.int(-2, 4), rng.int(8, 13), C('1c3a30'), C('cfe0f0'));
  }

  // ---- era props behind the landmark
  const baseY = clime === 'beach' ? horizon - 10 : horizon + 10;
  const lights: Array<[number, number, Color]> = [];
  if (era === 'victorian') {
    // terrace of soot-black houses with chimneys, and one clock tower
    let x = 0;
    while (x < W) {
      const w = rng.int(12, 22), h = rng.int(14, 30);
      s.rect(x, baseY - h, w, h + 30, C('1a1512'));
      s.rect(x + 2, baseY - h - 5, 3, 5, C('1a1512'));
      if (rng.chance(0.7)) lights.push([x + rng.int(3, w - 4), baseY - rng.int(4, h - 3), C('f7c531', 1.5)]);
      x += w;
    }
    const tx = Math.round(W * 0.14);
    s.rect(tx, baseY - 52, 11, 60, C('14100e')); s.rect(tx + 2, baseY - 60, 7, 8, C('14100e')); s.rect(tx + 5, baseY - 66, 1, 6, C('14100e'));
    s.circ(tx + 5, baseY - 44, 3, C('f4e3b5', 1.4)); s.line(tx + 5, baseY - 44, tx + 5, baseY - 46, C('14100e')); s.line(tx + 5, baseY - 44, tx + 7, baseY - 44, C('14100e'));
  } else if (era === 'modern') {
    let x = 0;
    while (x < W) {
      const w = rng.int(10, 20), h = rng.int(22, 58);
      s.rect(x, baseY - h, w, h + 30, C('14102a'));
      for (let wy = baseY - h + 3; wy < baseY - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3)
        if (rng.chance(0.42)) s.pset(wx, wy, C(rng.chance(0.8) ? 'ffe07a' : '5fe8e8', 1.4));
      if (rng.chance(0.3)) lights.push([x + (w >> 1), baseY - h - 2, C('ff3050', 1.6)]);
      x += w + 1;
    }
    // a billboard that has given up subtlety
    const bx = Math.round(W * 0.62), by = baseY - 62;
    s.rect(bx, by, 34, 15, C('e23fa0', 1.2)); s.rectO(bx, by, 34, 15, C('ffffff', 1.3)); s.rect(bx + 8, by + 15, 2, 12, C('14102a')); s.rect(bx + 24, by + 15, 2, 12, C('14102a'));
    text(s, 'SALE!', bx + 3, by + 4, C('fff27a', 1.6));
  } else if (era === 'ancient') {
    for (const u of [0.1, 0.24, 0.86]) {
      const x = Math.round(W * u), h = rng.int(20, 30);
      s.rect(x, baseY - h, 5, h + 8, C('4a463e')); s.rect(x + 11, baseY - h, 5, h + 8, C('4a463e')); s.rect(x - 2, baseY - h - 4, 20, 5, C('5a564c'));
      s.rect(x, baseY - h, 1, h, C('7a7466')); s.rect(x + 11, baseY - h, 1, h, C('7a7466'));
    }
  }

  // ---- chapter landmark, to one side so the tree owns the centre
  const lx = Math.round(W * (chapter === 'misfit' || chapter === 'hollow' ? 0.76 : 0.22)), ly = baseY + 2;
  const windows: Array<[number, number, number, number]> = [];
  if (chapter === 'north' || chapter === 'south') {
    const dark = chapter === 'south';
    const wall = C(dark ? '15151c' : '8a3a2a'), roof = C(dark ? '0b0b12' : 'e8eef8'), trim = C(dark ? '2a2a36' : 'f4e3b5');
    s.rect(lx - 20, ly - 22, 40, 24, wall);
    for (let i = 0; i < 16; i++) s.rect(lx - 24 + i, ly - 22 - i, 48 - i * 2, 1, roof);
    s.rect(lx - 24, ly - 22, 48, 2, trim);
    s.rect(lx + 9, ly - 40, 6, 12, wall); s.rect(lx + 8, ly - 42, 8, 2, roof);
    s.rect(lx - 3, ly - 10, 7, 12, C(dark ? '0b0b12' : '3d2418'));
    windows.push([lx - 15, ly - 16, 6, 6], [lx + 9, ly - 16, 6, 6]);
    for (const [wx, wy, ww, wh] of windows) { s.rect(wx, wy, ww, wh, C(dark ? '2fe89a' : 'ffd24a', 1.5)); s.rect(wx + (ww >> 1), wy, 1, wh, wall); }
    // the pole itself
    const px = lx + 34;
    for (let i = 0; i < 30; i++) s.rect(px, ly - 28 + i, 3, 1, ((i >> 2) & 1) ? C(dark ? '2a2a36' : 'd42a2a', 1.2) : C(dark ? '0b0b12' : 'ffffff', 1.2));
    s.circ(px + 1, ly - 31, 3, C(dark ? '2fe89a' : 'f7c531', 1.3));
    // picket sign
    s.rect(lx - 36, ly - 14, 1, 16, C('3d2418')); s.rect(lx - 46, ly - 22, 21, 9, C(dark ? '15151c' : 'f4e3b5', 1.2));
    text(s, dark ? 'ON' : 'ON', lx - 44, ly - 21, C(dark ? '2fe89a' : '7a0f1c', 1.3));
    s.rect(lx - 31, ly - 20, 4, 1, C(dark ? '2fe89a' : '7a0f1c')); s.rect(lx - 31, ly - 17, 4, 1, C(dark ? '2fe89a' : '7a0f1c'));
    if (dark) { s.rect(lx - 16, ly - 58, 5, 36, C('0b0b12')); s.rect(lx - 6, ly - 50, 5, 28, C('0b0b12')); lights.push([lx - 14, ly - 60, C('ff3050', 1.6)]); }
  } else if (chapter === 'misfit') {
    // an island of things assembled wrong: towers that disagree, a flag at half thought
    const mound = C('4a3a5a');
    for (let x = -38; x <= 38; x++) { const h = Math.round(12 * Math.cos((x / 38) * (Math.PI / 2))); s.rect(lx + x, ly - h, 1, h + 4, mound); }
    const tower = (x: number, w: number, h: number, body: string, cap: string, lean: number): void => {
      for (let i = 0; i < h; i++) s.rect(lx + x + Math.round((i / h) * lean), ly - 8 - i, w, 1, C(body));
      const tx = lx + x + lean;
      for (let i = 0; i < w; i++) s.rect(tx - 1 + (i >> 1), ly - 8 - h - i, w + 2 - i, 1, C(cap));
      windows.push([tx + (w >> 1) - 1, ly - 8 - h + 5, 2, 3]);
    };
    tower(-26, 9, 26, '3f6fd1', 'd42a2a', -3);
    tower(-10, 11, 38, 'f08a24', '1f8a3b', 2);
    tower(8, 8, 20, 'e23fa0', 'f7c531', 4);
    tower(20, 9, 30, '5fcf4a', '7a3fc0', -2);
    for (const [wx, wy, ww, wh] of windows) s.rect(wx, wy, ww, wh, C('fff27a', 1.5));
    // a spring that goes nowhere and a crooked pennant
    for (let i = 0; i < 14; i++) s.pset(lx - 34 + Math.round(Math.sin(i * 1.3) * 3), ly - 10 - i, C('c0c8d8', 1.2));
    s.line(lx - 4, ly - 46, lx - 1, ly - 58, C('f4e3b5')); s.rect(lx - 1, ly - 58, 6, 3, C('d42a2a', 1.2));
  } else {
    // the hollow: a horned arch with something awake inside
    const rock = C('1a0c12'), rock2 = C('2c1420');
    for (let x = -30; x <= 30; x++) { const h = Math.round(44 * Math.sqrt(Math.max(0, 1 - (x / 30) ** 2))); s.rect(lx + x, ly - h, 1, h + 4, rock2); }
    for (let x = -19; x <= 19; x++) { const h = Math.round(30 * Math.sqrt(Math.max(0, 1 - (x / 19) ** 2))); s.rect(lx + x, ly - h, 1, h + 4, rock); }
    for (const d of [-1, 1]) for (let i = 0; i < 20; i++) s.rect(lx + d * (24 + (i >> 2)) - 1, ly - 40 - i, Math.max(1, 5 - (i >> 2)), 1, rock2);
    windows.push([lx - 9, ly - 20, 4, 2], [lx + 6, ly - 20, 4, 2]);
    // dead trees
    for (const tx of [lx - 46, lx + 44]) { s.line(tx, ly + 2, tx, ly - 22, rock2); s.line(tx, ly - 12, tx - 6, ly - 20, rock2); s.line(tx, ly - 16, tx + 5, ly - 25, rock2); }
  }
  if (chapter === 'hollow') {
    // stalactites along the ceiling
    let x = 0;
    while (x < W) { const w = rng.int(5, 12), h = rng.int(6, 22); for (let i = 0; i < h; i++) { const ww = Math.max(1, Math.round(w * (1 - i / h))); s.rect(x + ((w - ww) >> 1), i, ww, 1, C('16080e')); } x += w; }
  }

  // ---- foreground props for the era
  const lamps: Array<[number, number]> = [];
  if (era === 'victorian') for (const u of [0.07, 0.93]) {
    const x = Math.round(W * u), gy = Math.round(ground[clamp(x, 0, W)]!);
    s.rect(x, gy - 34, 2, 34, C('0e0c0a')); s.rect(x - 2, gy - 40, 6, 6, C('0e0c0a')); s.rect(x - 1, gy - 42, 4, 2, C('0e0c0a'));
    lamps.push([x, gy - 37]);
  }
  if (era === 'modern') {
    // a sagging string of bulbs across the sky
    for (let x = 0; x < W; x++) { const y = 6 + Math.round(6 * Math.sin((x / W) * Math.PI)); s.pset(x, y, C('2a2a40')); if (x % 9 === 4) lights.push([x, y + 1, C(['ff3050', '5fe8e8', 'fff27a', '5fcf4a', 'e23fa0'][(x / 9 | 0) % 5]!, 1.7)]); }
  }
  let fire: [number, number] | null = null;
  if (era === 'ancient' || chapter === 'hollow') {
    const x = Math.round(W * (chapter === 'hollow' ? 0.3 : 0.72)), gy = Math.round(ground[clamp(x, 0, W)]!);
    s.rect(x - 5, gy - 2, 11, 2, C('3d2418')); s.line(x - 5, gy - 1, x + 5, gy - 4, C('2a1810')); s.line(x - 5, gy - 4, x + 5, gy - 1, C('2a1810'));
    fire = [x, gy - 4];
  }

  // ---- ground
  const gTop = clime === 'snow' ? C('f2f6ff', 1.2) : clime === 'beach' ? C('f0d8a0', 1.15) : C('8a8698', 1.1);
  const gBody = clime === 'snow' ? C('a8bce0') : clime === 'beach' ? C('c9a468') : C('4a4860');
  const gDeep = clime === 'snow' ? C('6a82b8') : clime === 'beach' ? C('9a7a48') : C('2c2a3c');
  for (let x = 0; x < W; x++) {
    const gy = Math.round(ground[x]!);
    s.rect(x, gy, 1, 2, gTop);
    s.rect(x, gy + 2, 1, 5, gBody);
    s.rect(x, gy + 7, 1, H - gy - 7, gDeep);
    if (((x * 7 + gy * 3) % 11) === 0) s.pset(x, gy + 4 + ((x * 5) % 6), gDeep);
    if (clime === 'mountain' && ((x * 13) % 17) < 5) s.rect(x, gy, 1, 3, C('e6ecfa', 1.2));
  }
  if (clime === 'beach') for (const u of [0.04, 0.96]) {
    // a palm in fairy lights at each edge
    const x = Math.round(W * u), gy = Math.round(ground[clamp(x, 0, W)]!), d = u < 0.5 ? 1 : -1;
    for (let i = 0; i < 40; i++) s.rect(x + Math.round(d * i * i * 0.006), gy - i, 3, 1, i % 5 === 0 ? C('5a3a20') : C('7a5230'));
    const tx = x + Math.round(d * 9.6), ty = gy - 40;
    for (const a of [-2.8, -2.2, -1.5, -0.8, -0.2, 0.5]) for (let i = 0; i < 15; i++) s.rect(tx + Math.cos(a) * i, ty + Math.sin(a) * i * 0.6 + i * i * 0.03, 2, 1, C('1f8a3b'));
    for (let i = 4; i < 36; i += 6) lights.push([x + Math.round(d * i * i * 0.006) + 1, gy - i, C(['ff3050', 'fff27a', '5fe8e8'][(i / 6 | 0) % 3]!, 1.7)]);
  }

  // ---- animated accents
  const auroraC = chapter === 'south' ? C('b06af0', 1.3) : C('5fe89a', 1.3);
  const hasAurora = !day && era !== 'modern' && (chapter === 'north' || chapter === 'south');
  const smokeAt: [number, number] | null = (chapter === 'north' || chapter === 'south') ? [lx + 12, ly - 44] : null;
  const seaTop = horizon - 10;
  const animate = (dst: Surface, t: number): void => {
    for (let i = 0; i < stars.length; i += 3) { const st = stars[i]!; if (Math.sin(t * (1.5 + st[2] * 3) + i) > 0.6) dst.pset(st[0], st[1], starC); }
    if (hasAurora) for (let x = 0; x < W; x += 1) {
      const y = H * 0.2 + Math.sin(x * 0.045 + t * 0.6) * 7 + Math.sin(x * 0.013 - t * 0.35) * 12;
      const len = 9 + Math.sin(x * 0.11 + t * 1.3) * 6;
      dst.shade(x, y, 1, len, auroraC, 0.1 + 0.08 * Math.sin(x * 0.07 + t));
    }
    for (const [wx, wy, ww, wh] of windows) {
      const k = chapter === 'hollow' ? (Math.sin(t * 0.7) > 0.93 ? 0 : 1) : 0.75 + 0.25 * Math.sin(t * 5 + wx);
      if (chapter === 'hollow') { if (k) dst.rect(wx, wy, ww, wh, C('ffd24a', 1.6)); }
      else dst.shade(wx, wy, ww, wh, C('ffffff'), 0.12 * k);
    }
    for (let i = 0; i < lights.length; i++) { const l = lights[i]!; if (Math.sin(t * 3 + i * 2.1) > -0.2) { dst.rect(l[0], l[1], 2, 2, l[2]); } }
    for (const [x, y] of lamps) { dst.rect(x - 1, y, 4, 3, C('ffe07a', 1.6)); dst.shade(x - 5, y - 4, 12, 11, C('ffd24a'), 0.1 + 0.03 * Math.sin(t * 9 + x)); }
    if (smokeAt) for (let i = 0; i < 4; i++) {
      const k = (t * 0.35 + i / 4) % 1;
      dst.shade(smokeAt[0] + Math.sin(k * 5 + i) * 3 - 2, smokeAt[1] - k * 22, 4 + k * 3, 3 + k * 2, C(chapter === 'south' ? '2fe89a' : 'd9dee8'), 0.32 * (1 - k));
    }
    if (clime === 'beach') for (let i = 0; i < 5; i++) {
      const y = seaTop + 4 + i * 5, off = Math.sin(t * 0.9 + i * 1.7) * 8;
      for (let x = ((off | 0) % 24) - 24; x < W; x += 24) dst.shade(x + i * 5, y, 9, 1, C('ffffff'), 0.3);
    }
    if (fire) {
      const cold = chapter === 'hollow';
      for (let i = 0; i < 7; i++) {
        const k = (t * 1.6 + i * 0.37) % 1;
        dst.rect(fire[0] - 3 + ((i * 3) % 7) + Math.sin(t * 7 + i) * 1.2, fire[1] - k * 11, 2, 2, mix(C(cold ? '5fe8e8' : 'fff27a', 1.6), C(cold ? '2a3a8e' : 'd42a2a', 1.2), k));
      }
    }
  };
  return { base: s, ground, animate };
}
