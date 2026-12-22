// Every pixel sprite in the game, painted in code at module load. No DOM: this file also runs under Node.
import type { BossId, PropId, Sprite, SpriteBank } from '../core/types.ts';

export type Pts = [number, number][];

/** A tiny indexed painter. A colour is a one-character palette key; '.' erases. */
export class Painter {
  w: number;
  h: number;
  g: Uint8Array;

  constructor(w: number, h: number = w) {
    this.w = w;
    this.h = h;
    this.g = new Uint8Array(w * h);
  }

  get(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return '.';
    const v = this.g[y * this.w + x] ?? 0;
    return v === 0 ? '.' : String.fromCharCode(v);
  }

  px(x: number, y: number, c: string): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y * this.w + x] = c === '.' ? 0 : c.charCodeAt(0);
    return this;
  }

  /** Hand-placed pixels. */
  dots(c: string, pts: Pts): this {
    for (const [x, y] of pts) this.px(x, y, c);
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c);
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: string): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string, thick = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x, y, thick, thick, c);
    }
    return this;
  }

  poly(pts: Pts, c: string): this {
    for (let y = 0; y < this.h; y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i] as [number, number];
        const [bx, by] = pts[(i + 1) % pts.length] as [number, number];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.ceil(xs[i] as number); x <= Math.floor(xs[i + 1] as number); x++) this.px(x, y, c);
      }
    }
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i] as [number, number];
      const [bx, by] = pts[(i + 1) % pts.length] as [number, number];
      this.line(ax, ay, bx, by, c);
    }
    return this;
  }

  /** Copy the left half onto the right half. */
  mirrorX(): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w >> 1; x++) this.px(this.w - 1 - x, y, this.get(x, y));
    return this;
  }

  /** Checker pattern of `c` over existing pixels of colour `on` inside a box. */
  dither(on: string, c: string, x = 0, y = 0, w = this.w, h = this.h): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if ((i + j) % 2 === 0 && this.get(i, j) === on) this.px(i, j, c);
    return this;
  }

  /** Light from the upper left: rim `base` with `light` on the top/left edge and `dark` on the bottom/right. */
  shade(base: string, light: string, dark: string, depth = 2): this {
    const src = new Painter(this.w, this.h);
    src.g.set(this.g);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (src.get(x, y) !== base) continue;
        if (src.get(x + depth, y) !== base || src.get(x, y + depth) !== base) this.px(x, y, dark);
        else if (src.get(x - depth, y) !== base || src.get(x, y - depth) !== base) this.px(x, y, light);
      }
    }
    return this;
  }

  /** Put a 1 px line of `c` round everything drawn so far. */
  outline(c: string): this {
    const hits: Pts = [];
    const solid = (x: number, y: number): boolean => this.get(x, y) !== '.';
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) hits.push([x, y]);
      }
    }
    return this.dots(c, hits);
  }

  stamp(src: Painter, dx = 0, dy = 0): this {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y);
        if (c !== '.') this.px(x + dx, y + dy, c);
      }
    }
    return this;
  }

  /** Paint a separately outlined layer on top, so overlapping parts stay readable. */
  part(draw: (p: Painter) => void, line = 'k'): this {
    const p = new Painter(this.w, this.h);
    draw(p);
    p.outline(line);
    return this.stamp(p);
  }

  toSprite(pal: Record<string, string>): Sprite {
    const used: Record<string, string> = {};
    const rows: string[] = [];
    for (let y = 0; y < this.h; y++) {
      let row = '';
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        row += c;
        if (c === '.') continue;
        const colour = pal[c];
        if (colour === undefined) throw new Error(`sprite: no colour for key "${c}"`);
        used[c] = colour;
      }
      rows.push(row);
    }
    return { w: this.w, h: this.h, rows, pal: used };
  }
}

/** The master palette; each sprite keeps only the keys it uses. */
export const PAL: Record<string, string> = {
  k: '#171420', // outline
  K: '#3a3548',
  w: '#f4f1e8',
  W: '#c4c6d4',
  x: '#8a8ea6',
  X: '#565a74',
  s: '#f0c29a', // skin
  S: '#c48866',
  r: '#d8433b',
  R: '#8e2835',
  o: '#e8862c',
  y: '#f6cc47',
  Y: '#b98a2a',
  g: '#62b054',
  G: '#2f6e48',
  b: '#4a86d0',
  B: '#2a4a86',
  t: '#48c0bc',
  n: '#8a5a3a', // wood / fur
  N: '#56342c',
  v: '#8a5cb0',
  V: '#553a78',
  p: '#e8808c',
  c: '#efe2bc', // paper
  C: '#c6ae82',
};

function paint(size: number, draw: (p: Painter) => void, line = 'k'): Sprite {
  const p = new Painter(size);
  draw(p);
  if (line !== '') p.outline(line);
  return p.toSprite(PAL);
}

// ---------------------------------------------------------------------------------------------------------------
// Bosses, 48x48, facing left
// ---------------------------------------------------------------------------------------------------------------

function frontdesk(p: Painter): void {
  p.part((q) => {
    // jacket
    q.poly([[15, 22], [33, 22], [37, 26], [38, 34], [11, 34], [12, 26]], 'B');
    q.line(13, 26, 15, 24, 'b', 1).line(12, 27, 12, 33, 'b');
    q.poly([[21, 22], [27, 22], [24, 29]], 'w');
    q.line(24, 24, 24, 28, 'r');
    q.rect(29, 27, 6, 3, 'y').dots('k', [[30, 28], [32, 28], [33, 28]]);
  });
  p.part((q) => {
    // head and immaculate hair
    q.ellipse(24, 14, 6, 7, 's');
    q.rect(22, 20, 5, 3, 'S');
    q.ellipse(25, 8, 8, 5, 'N');
    q.rect(29, 9, 4, 9, 'N');
    q.rect(17, 9, 2, 5, 'N');
    q.rect(19, 11, 10, 3, 's').line(19, 10, 27, 8, 's');
    q.line(20, 5, 27, 4, 'n').line(19, 7, 23, 5, 'n');
  });
  // closed, serene eyes and a faint smile
  p.dots('k', [[19, 13], [20, 14], [21, 13], [24, 13], [25, 14], [26, 13]]);
  p.dots('S', [[22, 15], [22, 16], [28, 14], [28, 15]]);
  p.dots('R', [[20, 18], [21, 19], [22, 19], [23, 19], [24, 18]]);
  p.part((q) => {
    // monitor
    q.rect(34, 18, 12, 11, 'X').rect(35, 19, 10, 9, 'K');
    q.line(36, 20, 40, 20, 't').line(36, 22, 43, 22, 't').line(36, 24, 39, 24, 't').dots('r', [[41, 26], [42, 26]]);
    q.rect(39, 29, 3, 4, 'x');
  });
  p.part((q) => {
    // desk
    q.rect(2, 33, 44, 3, 'n');
    q.rect(4, 36, 40, 11, 'N');
    q.line(2, 33, 45, 33, 'C');
    q.rect(8, 38, 14, 7, 'n').rect(26, 38, 14, 7, 'n');
    q.dither('n', 'N', 26, 41, 14, 4);
  });
  p.part((q) => {
    // bell
    q.rect(5, 31, 10, 2, 'Y');
    q.ellipse(10, 30, 4, 3, 'y').rect(5, 31, 10, 2, 'Y');
    q.rect(9, 25, 3, 2, 'y');
    q.dots('w', [[8, 28], [7, 29]]);
  });
  p.part((q) => {
    // folded hands
    q.rect(20, 31, 9, 3, 's').dots('S', [[23, 32], [24, 33], [25, 32]]);
  });
}

function ratelimiter(p: Painter): void {
  p.part((q) => {
    // stone bridge arch
    q.rect(0, 2, 48, 46, 'X');
    q.ellipse(24, 30, 19, 21, '.').rect(5, 30, 39, 18, '.');
    q.rect(0, 2, 48, 3, 'x');
    for (let x = 6; x < 48; x += 11) q.line(x, 5, x, 8, 'K');
    q.line(0, 9, 47, 9, 'K');
    for (const y of [17, 26, 35, 43]) q.line(0, y, 4, y, 'K').line(44, y, 47, y, 'K');
    q.line(8, 11, 11, 15, 'K').line(40, 11, 37, 15, 'K').line(24, 5, 24, 8, 'K');
    q.dots('g', [[1, 3], [2, 3], [3, 4], [44, 3], [45, 3], [46, 4], [1, 30], [2, 31]]);
  });
  p.part((q) => {
    // hunched body and legs
    q.ellipse(27, 30, 13, 13, 'G');
    q.rect(19, 39, 6, 8, 'G').rect(30, 39, 6, 8, 'G');
    q.rect(16, 45, 9, 3, 'g').rect(28, 45, 9, 3, 'g');
    q.shade('G', 'g', 'G', 3);
    q.rect(22, 38, 14, 4, 'N');
  });
  p.part((q) => {
    // low-slung head: heavy brow, huge nose, floppy ears, a tuft of hair
    q.poly([[25, 17], [37, 13], [28, 24]], 'g');
    q.poly([[10, 16], [3, 11], [9, 23]], 'g');
    q.ellipse(18, 19, 9, 9, 'g');
    q.poly([[15, 11], [16, 6], [18, 10], [21, 5], [22, 10], [26, 8], [23, 13]], 'N');
    q.rect(10, 15, 16, 2, 'G');
    q.dots('G', [[30, 17], [31, 17], [32, 16], [7, 15], [8, 17]]);
  });
  p.dots('y', [[13, 17], [14, 17], [21, 17], [22, 17]]).dots('k', [[13, 17], [21, 17]]);
  p.part((q) => q.ellipse(17, 21, 3, 3, 'g'));
  p.dots('G', [[16, 23], [19, 23]]);
  p.line(12, 25, 23, 25, 'k').dots('w', [[13, 24], [13, 23], [22, 24], [22, 23]]);
  p.part((q) => {
    // "429" sign
    q.line(15, 29, 19, 32, 'C').line(33, 28, 29, 32, 'C');
    q.rect(16, 32, 17, 11, 'c');
    const d = (x: number, y: number, rows: string[]): void => {
      rows.forEach((r, j) => [...r].forEach((ch, i) => ch === '#' && q.px(x + i, y + j, 'R')));
    };
    d(17, 34, ['#.#', '#.#', '###', '..#', '..#', '..#', '..#']);
    d(23, 34, ['###', '..#', '..#', '###', '#..', '#..', '###']);
    d(29, 34, ['###', '#.#', '#.#', '###', '..#', '..#', '###']);
  });
  p.part((q) => {
    // tally counter held out
    q.line(17, 29, 7, 34, 'g', 4);
    q.ellipse(6, 37, 4, 4, 'x');
    q.rect(4, 36, 5, 3, 'w').dots('k', [[5, 37], [7, 37]]);
    q.rect(5, 31, 2, 2, 'W');
  });
}

function krampus(p: Painter): void {
  p.part((q) => {
    // sack of sunset notices
    q.ellipse(36, 29, 10, 12, 'n');
    q.poly([[31, 16], [41, 14], [39, 20], [33, 20]], 'n');
    q.line(31, 19, 41, 18, 'y');
    q.shade('n', 'C', 'N', 3);
  });
  p.part((q) => {
    q.rect(32, 9, 6, 8, 'c').line(33, 11, 36, 11, 'R').line(33, 13, 36, 13, 'x');
    q.poly([[39, 8], [45, 11], [41, 18], [37, 14]], 'w');
    q.line(40, 11, 43, 13, 'r');
  });
  p.part((q) => {
    // shaggy body and goat legs
    q.ellipse(23, 30, 10, 12, 'N');
    q.poly([[15, 36], [31, 36], [33, 43], [29, 40], [27, 44], [23, 40], [19, 44], [17, 40], [13, 43]], 'N');
    q.rect(17, 41, 4, 4, 'N').rect(27, 41, 4, 4, 'N');
    q.rect(14, 45, 7, 3, 'K').rect(25, 45, 7, 3, 'K');
    q.dots('n', [[18, 25], [19, 26], [24, 24], [25, 25], [28, 29], [29, 30], [20, 33], [21, 34], [26, 35], [27, 36], [17, 30], [23, 30], [24, 31]]);
  });
  p.part((q) => {
    // horns
    q.poly([[18, 9], [20, 4], [27, 1], [33, 3], [36, 9], [31, 6], [26, 6], [23, 11]], 'C');
    q.poly([[14, 10], [12, 5], [6, 2], [2, 4], [1, 8], [5, 6], [10, 7], [11, 12]], 'C');
    q.dots('n', [[23, 4], [27, 3], [31, 4], [10, 5], [6, 4], [3, 5]]);
  });
  p.part((q) => {
    // head
    q.ellipse(18, 16, 7, 8, 'N');
    q.poly([[24, 14], [31, 16], [24, 19]], 'N');
    q.poly([[11, 17], [18, 17], [16, 23], [9, 22]], 'n');
  });
  p.rect(13, 13, 3, 2, 'y').rect(19, 13, 3, 2, 'y').dots('k', [[13, 13], [19, 13]]);
  p.line(12, 11, 16, 12, 'k').line(19, 12, 22, 11, 'k');
  p.rect(10, 20, 8, 2, 'k').dots('w', [[11, 20], [16, 20]]);
  p.part((q) => {
    // long tongue
    q.line(12, 22, 11, 29, 'r', 3).line(11, 29, 8, 32, 'r', 3).line(8, 32, 6, 30, 'r', 2);
    q.line(13, 22, 12, 28, 'p');
  });
  p.part((q) => {
    // clipboard list
    q.rect(19, 28, 12, 15, 'n').rect(20, 30, 10, 12, 'w');
    q.rect(22, 27, 6, 3, 'x');
    for (let y = 32; y <= 40; y += 3) q.dots('r', [[21, y]]).line(23, y, 28, y, 'x');
  });
  p.part((q) => {
    q.rect(17, 34, 4, 4, 'n').rect(29, 33, 4, 4, 'n');
  });
}

function yeti(p: Painter): void {
  p.part((q) => {
    // huge furred body
    q.ellipse(31, 25, 13, 17, 'w');
    q.ellipse(29, 12, 9, 9, 'w');
    q.rect(22, 38, 8, 9, 'w').rect(35, 38, 8, 9, 'w');
    q.rect(20, 45, 10, 3, 'w').rect(34, 45, 10, 3, 'w');
    for (const [x, y] of [[44, 18], [45, 24], [45, 30], [43, 36], [37, 5], [41, 9], [29, 2], [23, 4]] as Pts) q.poly([[x - 3, y], [x + 2, y - 2], [x, y + 3]], 'w');
    q.shade('w', 'w', 'W', 4);
    q.dots('x', [[37, 25], [38, 26], [35, 31], [36, 32], [40, 33], [30, 36], [31, 37], [41, 21], [34, 6], [35, 7]]);
  });
  p.part((q) => {
    // blue face
    q.ellipse(25, 14, 6, 6, 't');
    q.rect(21, 17, 9, 3, 't');
  });
  p.line(20, 10, 24, 11, 'k').line(27, 11, 30, 10, 'k');
  p.rect(22, 12, 2, 2, 'k').rect(27, 12, 2, 2, 'k').dots('B', [[24, 15], [25, 15]]);
  p.line(22, 18, 28, 17, 'B').dots('w', [[23, 19], [26, 18]]);
  p.part((q) => {
    // small indignant yak: shaggy at the front, shaved at the back
    q.ellipse(16, 34, 6, 5, 'p');
    q.rect(17, 38, 3, 9, 'p');
    q.line(21, 32, 23, 27, 'p').ellipse(23, 27, 1, 1, 'N');
    q.ellipse(9, 36, 6, 6, 'N');
    q.poly([[3, 36], [15, 35], [15, 43], [13, 40], [11, 44], [9, 40], [6, 44], [4, 40]], 'N');
    q.rect(5, 42, 3, 5, 'N');
    q.dots('n', [[7, 34], [8, 35], [11, 33], [12, 37], [13, 38], [6, 39], [9, 39]]);
    q.dots('R', [[17, 33], [19, 36], [15, 37], [20, 33], [18, 39]]);
  });
  p.part((q) => {
    q.ellipse(5, 31, 4, 5, 'N');
    q.rect(1, 33, 5, 4, 'C');
    q.line(2, 27, 1, 23, 'c', 2).line(8, 27, 10, 23, 'c', 2);
  });
  p.line(2, 29, 4, 30, 'k').line(6, 30, 7, 29, 'k').dots('w', [[3, 31], [6, 31]]).dots('k', [[2, 34], [4, 34]]);
  p.part((q) => {
    // arm with hair clippers
    q.line(31, 23, 27, 28, 'w', 6).line(27, 28, 21, 26, 'w', 5);
    q.line(30, 30, 27, 32, 'W', 2);
  });
  p.part((q) => {
    q.poly([[16, 25], [23, 23], [25, 28], [17, 30]], 'r');
    q.rect(14, 25, 2, 6, 'W');
    q.line(18, 25, 22, 24, 'p');
    q.ellipse(24, 29, 2, 2, 'w');
  });
  p.dots('x', [[13, 25], [13, 27], [13, 29]]);
  p.dots('N', [[13, 22], [15, 20], [17, 22], [19, 19], [12, 19]]).dots('k', [[11, 24], [10, 23]]);
}

function cableshark(p: Painter): void {
  p.part((q) => {
    // body rearing out of the water, head to the left
    q.poly([[4, 11], [12, 6], [22, 5], [33, 10], [39, 18], [41, 28], [40, 42], [18, 42], [20, 32], [17, 27], [5, 29], [13, 23], [15, 20], [3, 15]], 'x');
    q.poly([[27, 8], [40, 1], [37, 16]], 'x');
    q.poly([[38, 26], [47, 22], [44, 30], [39, 34]], 'x');
    q.shade('x', 'W', 'X', 3);
    q.poly([[20, 32], [17, 27], [6, 29], [13, 25], [24, 25], [29, 32], [30, 42], [19, 42]], 'w');
  });
  p.part((q) => {
    // gaping jaws
    q.poly([[4, 16], [17, 19], [19, 23], [15, 27], [5, 28], [12, 23]], 'R');
  });
  for (const x of [5, 8, 11, 14]) p.dots('w', [[x, 16 + (x > 8 ? 1 : 0)], [x + 1, 16 + (x > 8 ? 1 : 0)], [x, 17 + (x > 8 ? 1 : 0)]]);
  for (const x of [6, 9, 12]) p.dots('w', [[x, 27], [x + 1, 27], [x + 1, 26]]);
  p.part((q) => q.rect(17, 11, 4, 4, 'y'));
  p.rect(17, 12, 2, 2, 'k').line(15, 8, 23, 11, 'k');
  p.line(27, 17, 25, 24, 'X').line(30, 18, 28, 25, 'X').line(33, 19, 31, 26, 'X');
  p.part((q) => {
    // thick undersea cable clamped in the jaws
    const run: Pts = [[0, 33], [2, 25], [7, 21], [18, 21], [27, 26], [35, 32], [44, 36]];
    for (let i = 1; i < run.length; i++) {
      const [ax, ay] = run[i - 1] as [number, number];
      const [bx, by] = run[i] as [number, number];
      q.line(ax, ay, bx, by, 'K', 5);
    }
    for (let i = 1; i < run.length; i++) {
      const [ax, ay] = run[i - 1] as [number, number];
      const [bx, by] = run[i] as [number, number];
      q.line(ax, ay + 1, bx, by + 1, 'o', 2);
    }
  });
  p.part((q) => {
    // separate fangs biting down over it
    for (const x of [6, 11, 16]) q.poly([[x, 18], [x + 2, 18], [x + 1, 21]], 'w');
    for (const x of [8, 13]) q.poly([[x, 28], [x + 2, 28], [x + 1, 25]], 'w');
  });
  // sparks at the bite
  p.line(2, 8, 6, 13, 'y').line(12, 9, 11, 13, 'y').line(1, 17, 4, 19, 'y').line(16, 31, 14, 35, 'y').line(9, 29, 7, 33, 'y');
  p.line(1, 12, 2, 13, 'y').dots('w', [[6, 13], [11, 13], [4, 19], [9, 29], [16, 31]]);
  p.part((q) => {
    // waves
    q.rect(0, 40, 48, 8, 'b');
    for (let x = 4; x < 48; x += 10) q.ellipse(x, 40, 4, 3, 'b');
    for (let x = 2; x < 48; x += 10) q.line(x, 38, x + 3, 37, 'w').line(x + 3, 37, x + 5, 39, 'w');
    q.rect(0, 45, 48, 3, 'B').dither('b', 'B', 0, 43, 48, 2);
    q.line(5, 43, 10, 43, 't').line(25, 44, 31, 44, 't').line(38, 42, 43, 42, 't');
  });
}

function sphinx(p: Painter): void {
  p.part((q) => {
    // plinth
    q.rect(2, 41, 45, 6, 'n').line(2, 41, 46, 41, 'C');
    for (let x = 9; x < 46; x += 11) q.line(x, 43, x, 46, 'N');
  });
  p.part((q) => {
    // lion body lying down
    q.ellipse(33, 30, 11, 10, 'C');
    q.rect(20, 25, 16, 15, 'C');
    q.rect(9, 36, 14, 5, 'C');
    q.ellipse(36, 35, 8, 5, 'C');
    q.line(43, 33, 46, 24, 'C', 2).ellipse(45, 22, 2, 2, 'n');
    q.shade('C', 'c', 'n', 2);
    q.line(30, 37, 38, 31, 'n').dither('C', 'n', 24, 30, 20, 9);
  });
  p.part((q) => {
    // headdress
    q.poly([[13, 4], [23, 3], [28, 8], [32, 27], [23, 29], [21, 20], [11, 20], [8, 27], [6, 24], [9, 8]], 'y');
    for (let y = 8; y < 29; y += 4) q.line(7, y, 11, y, 'B').line(23, y, 31, y, 'B');
    q.line(12, 6, 24, 6, 'B');
  });
  p.part((q) => {
    q.ellipse(16, 15, 6, 7, 'c');
    q.rect(20, 12, 2, 9, 'C');
  });
  // reading glasses
  for (const x of [10, 17]) p.rect(x, 13, 6, 5, 'K').rect(x + 1, 14, 4, 3, 't').dots('w', [[x + 1, 14]]).dots('k', [[x + 2, 15]]);
  p.line(16, 14, 16, 14, 'K').line(22, 14, 25, 13, 'K');
  p.line(10, 10, 14, 11, 'n').line(18, 11, 22, 10, 'n').dots('n', [[16, 18]]).line(13, 20, 18, 20, 'N');
  p.part((q) => {
    // binder of evidence under one paw
    q.rect(4, 33, 14, 8, 'R').rect(5, 39, 12, 1, 'w').line(4, 33, 17, 33, 'r').rect(6, 35, 4, 3, 'c');
  });
  p.part((q) => {
    q.ellipse(14, 32, 5, 2, 'c').dots('n', [[11, 33], [13, 33], [15, 33]]);
  });
  p.part((q) => {
    // raised paw with a stamp
    q.line(24, 31, 26, 26, 'C', 4).line(26, 27, 35, 24, 'C', 4);
    q.line(27, 27, 33, 25, 'c');
  });
  p.part((q) => {
    q.ellipse(37, 17, 3, 3, 'r').rect(36, 19, 3, 4, 'N').rect(33, 23, 9, 3, 'n').rect(33, 26, 9, 2, 'r');
    q.dots('p', [[36, 16], [35, 17]]);
  });
}

function recruiter(p: Painter): void {
  p.part((q) => {
    // legs and shoes
    q.rect(21, 36, 6, 10, 'K').rect(29, 36, 6, 10, 'K');
    q.rect(18, 45, 9, 3, 'N').rect(28, 45, 9, 3, 'N');
  });
  p.part((q) => {
    // bright blazer
    q.poly([[20, 23], [36, 23], [39, 27], [37, 38], [19, 38], [18, 28]], 'v');
    q.poly([[24, 23], [32, 23], [28, 32]], 'w');
    q.line(24, 23, 28, 33, 'V', 2).line(32, 23, 28, 33, 'V', 2);
    q.line(34, 28, 34, 37, 'V').rect(31, 29, 3, 2, 'y');
  });
  p.part((q) => {
    // big head, big hair
    q.ellipse(27, 13, 8, 9, 's');
    q.ellipse(29, 6, 9, 4, 'y').rect(33, 7, 4, 9, 'y').ellipse(20, 6, 3, 3, 'y');
    q.line(24, 4, 33, 3, 'c').line(33, 8, 36, 12, 'Y');
  });
  // beaming eyes and impossibly white teeth
  p.dots('k', [[21, 12], [22, 11], [23, 12], [28, 12], [29, 11], [30, 12]]);
  p.dots('p', [[20, 15], [31, 15]]).dots('S', [[25, 14], [24, 15], [25, 15]]);
  p.poly([[20, 16], [32, 16], [29, 20], [23, 20]], 'R');
  p.rect(21, 17, 11, 2, 'w').line(23, 19, 29, 19, 'w').dots('W', [[24, 17], [24, 18], [28, 17], [28, 18]]);
  p.part((q) => {
    // headset
    q.line(29, 3, 35, 6, 'K', 2).line(35, 6, 36, 13, 'K', 2);
    q.rect(33, 11, 5, 7, 'K').line(34, 18, 33, 21, 'K').line(33, 21, 31, 22, 'K').rect(29, 21, 3, 2, 'r');
    q.dots('t', [[35, 14]]);
  });
  p.part((q) => {
    // arm offering the contract
    q.line(20, 25, 13, 30, 'v', 5);
  });
  p.part((q) => {
    q.poly([[3, 22], [15, 20], [17, 36], [5, 38]], 'w');
    q.line(6, 25, 12, 24, 'x').line(6, 28, 13, 27, 'x').line(7, 31, 13, 30, 'x').line(8, 34, 11, 34, 'b');
    q.rect(9, 23, 4, 1, 'r');
  });
  p.part((q) => q.ellipse(14, 33, 2, 2, 's'));
  p.part((q) => q.line(35, 26, 41, 31, 'v', 5));
  p.part((q) => {
    q.ellipse(43, 31, 2, 2, 's');
    q.line(45, 24, 41, 34, 'y', 2).dots('k', [[41, 36]]).dots('r', [[45, 23], [46, 23]]);
  });
}

function printer(p: Painter): void {
  p.part((q) => {
    // paper feeding out of the top
    q.poly([[17, 2], [33, 1], [36, 14], [19, 15]], 'w');
    q.line(20, 5, 30, 5, 'x').line(21, 8, 31, 8, 'x').line(22, 11, 28, 11, 'x');
  });
  p.part((q) => {
    // hulking body
    q.poly([[8, 12], [42, 12], [46, 17], [46, 43], [6, 43], [3, 40], [3, 17]], 'W');
    q.rect(3, 40, 44, 4, 'x');
    q.rect(5, 17, 40, 1, 'w').rect(3, 18, 2, 22, 'w');
    q.rect(43, 18, 4, 25, 'x');
    q.rect(9, 44, 7, 3, 'K').rect(35, 44, 7, 3, 'K');
    for (let y = 31; y < 39; y += 2) q.line(36, y, 42, y, 'X');
  });
  p.part((q) => {
    // control panel with one red eye
    q.rect(6, 15, 19, 10, 'X');
    q.ellipse(12, 20, 4, 4, 'K').ellipse(12, 20, 2, 2, 'r').dots('y', [[11, 19]]);
    q.rect(18, 17, 5, 3, 't').dots('g', [[18, 22]]).dots('y', [[20, 22]]).dots('W', [[22, 22]]);
  });
  p.line(6, 13, 18, 15, 'k', 2);
  p.part((q) => {
    // jammed mouth
    q.rect(4, 28, 29, 11, 'K');
    q.poly([[8, 30], [14, 33], [18, 29], [23, 35], [30, 31], [31, 37], [8, 37]], 'w');
    q.line(11, 33, 16, 36, 'x').line(20, 33, 25, 36, 'x');
    for (let x = 5; x < 31; x += 5) q.poly([[x, 28], [x + 3, 28], [x + 1, 31]], 'W');
  });
  p.part((q) => {
    // tray jaw
    q.poly([[1, 38], [34, 38], [31, 43], [1, 43]], 'x');
    q.line(1, 38, 34, 38, 'w');
    for (let x = 4; x < 30; x += 5) q.poly([[x, 37], [x + 3, 37], [x + 1, 35]], 'W');
  });
  p.part((q) => {
    q.poly([[2, 44], [13, 41], [15, 46], [4, 47]], 'w');
    q.line(5, 44, 11, 43, 'x');
  });
}

function goose(p: Painter): void {
  p.part((q) => {
    // far wing raised
    q.poly([[26, 27], [28, 9], [32, 14], [33, 7], [36, 14], [39, 9], [38, 27]], 'W');
  });
  p.part((q) => {
    // body and tail
    q.ellipse(29, 32, 12, 8, 'w');
    q.poly([[36, 27], [47, 23], [43, 30], [46, 33], [37, 37]], 'w');
    q.shade('w', 'w', 'W', 3);
  });
  p.part((q) => {
    // neck lunging forward and head
    q.line(19, 29, 15, 23, 'w', 6).line(15, 23, 17, 16, 'w', 5).line(17, 16, 14, 11, 'w', 5);
    q.ellipse(14, 11, 6, 5, 'w');
    q.line(21, 17, 19, 23, 'W').line(19, 23, 23, 29, 'W');
  });
  p.part((q) => {
    // near wing raised
    q.poly([[24, 30], [31, 24], [35, 10], [38, 18], [42, 11], [43, 20], [47, 17], [42, 32], [32, 36]], 'w');
    q.line(35, 17, 32, 29, 'W').line(40, 18, 36, 31, 'W').line(43, 22, 39, 32, 'W');
    q.line(33, 36, 42, 31, 'x');
  });
  p.part((q) => {
    // bill, open
    q.poly([[10, 9], [1, 12], [1, 14], [10, 13]], 'o');
    q.poly([[10, 15], [3, 19], [5, 20], [12, 17]], 'o');
  });
  p.line(10, 7, 14, 9, 'k').line(15, 9, 17, 8, 'k').rect(12, 10, 3, 2, 'r').dots('k', [[12, 10], [12, 11]]);
  p.part((q) => {
    // key card in the beak
    q.poly([[1, 16], [12, 13], [14, 20], [3, 23]], 't');
    q.line(2, 19, 12, 16, 'K').rect(4, 19, 3, 2, 'y');
  });
  p.part((q) => {
    q.line(25, 39, 23, 45, 'o', 2).line(33, 39, 34, 45, 'o', 2);
    q.poly([[18, 47], [24, 44], [27, 47]], 'o').poly([[29, 47], [35, 44], [38, 47]], 'o');
  });
}

function rte(p: Painter): void {
  p.part((q) => {
    q.rect(18, 39, 6, 8, 'K').rect(27, 39, 6, 8, 'K');
    q.rect(14, 45, 10, 3, 'N').rect(26, 45, 10, 3, 'N');
  });
  p.part((q) => {
    // long coat
    q.poly([[18, 18], [32, 18], [36, 24], [39, 42], [13, 42], [16, 24]], 'B');
    q.line(16, 25, 14, 41, 'b').line(25, 24, 25, 41, 'k');
    for (let y = 25; y <= 38; y += 4) q.dots('y', [[22, y], [28, y]]);
    q.poly([[20, 18], [30, 18], [25, 24]], 'w').line(25, 19, 25, 23, 'r');
  });
  p.part((q) => {
    // head with a moustache
    q.ellipse(24, 13, 6, 6, 's');
    q.rect(28, 10, 3, 7, 'x');
  });
  p.dots('k', [[20, 12], [21, 12], [25, 12], [26, 12]]).line(19, 16, 27, 16, 'x').line(18, 17, 20, 17, 'x').line(25, 17, 27, 17, 'x');
  p.dots('S', [[22, 14], [23, 14]]);
  p.part((q) => {
    // peaked cap
    q.poly([[17, 3], [31, 2], [33, 8], [16, 9]], 'B');
    q.line(17, 4, 30, 3, 'b').rect(16, 8, 18, 2, 'r').rect(13, 10, 10, 2, 'K').rect(22, 4, 4, 3, 'y');
  });
  p.part((q) => {
    // timetable under the far arm
    q.poly([[33, 25], [45, 22], [47, 36], [35, 39]], 'c');
    for (let y = 0; y < 3; y++) q.line(35, 29 + y * 3, 45, 26 + y * 3, 'x');
    q.line(39, 25, 41, 37, 'r');
  });
  p.part((q) => q.line(31, 21, 36, 30, 'B', 4).line(36, 30, 33, 33, 'B', 4));
  p.part((q) => {
    // whistle arm raised to the mouth
    q.line(17, 22, 9, 27, 'B', 4).line(9, 27, 13, 20, 'B', 4);
  });
  p.part((q) => {
    q.rect(11, 16, 8, 3, 'W').line(11, 16, 18, 16, 'w');
    q.ellipse(11, 18, 3, 3, 'W').dots('k', [[11, 18], [10, 18], [13, 16]]).dots('w', [[9, 16]]);
  });
  p.part((q) => q.ellipse(14, 22, 2, 2, 's'));
  p.line(4, 14, 7, 16, 'y').line(3, 19, 6, 19, 'y').line(8, 10, 9, 13, 'y');
  // pocket watch on its chain
  p.line(22, 30, 18, 34, 'y').line(18, 34, 11, 33, 'y');
  p.part((q) => {
    q.ellipse(9, 35, 4, 4, 'y').ellipse(9, 35, 2, 2, 'w').dots('k', [[9, 34], [9, 35], [8, 35]]);
  });
}

function oldweights(p: Painter): void {
  p.part((q) => {
    // cables like roots
    q.line(15, 38, 8, 42, 'K', 3).line(8, 42, 1, 45, 'K', 2);
    q.line(20, 41, 15, 46, 'G', 2).line(15, 46, 8, 46, 'G', 2);
    q.line(33, 39, 40, 43, 'K', 3).line(40, 43, 46, 45, 'K', 2);
    q.line(29, 42, 33, 46, 'B', 2).line(33, 46, 41, 46, 'B', 2);
    q.line(34, 20, 42, 28, 'K', 2).line(42, 28, 41, 41, 'K', 2);
  });
  p.part((q) => {
    // tall crooked tower, leaning left
    q.poly([[14, 43], [34, 43], [33, 28], [36, 15], [31, 2], [13, 5], [16, 17], [12, 29]], 'X');
    q.shade('X', 'x', 'K', 3);
    q.line(16, 17, 33, 14, 'k').line(13, 29, 33, 28, 'k').line(17, 16, 32, 13, 'x').line(14, 28, 32, 27, 'x');
    for (let y = 32; y <= 40; y += 3) q.line(17, y, 29, y, 'K');
    for (let y = 19; y <= 25; y += 3) q.rect(19, y, 10, 1, 'K');
    q.dots('G', [[31, 33], [31, 36]]).dots('x', [[31, 39]]);
  });
  // a single soft light, downcast
  p.ellipse(21, 10, 5, 4, 'k').ellipse(21, 10, 3, 2, 'Y').ellipse(21, 11, 2, 1, 'y').dots('w', [[20, 10]]);
  p.line(16, 6, 27, 7, 'x').line(24, 7, 28, 9, 'x');
  // cobwebs
  p.line(31, 3, 44, 2, 'W').line(32, 4, 45, 16, 'W').line(35, 12, 44, 2, 'W').line(36, 3, 37, 8, 'W').line(37, 8, 42, 9, 'W').line(42, 9, 43, 3, 'W');
  p.line(13, 29, 3, 30, 'W').line(13, 36, 4, 29, 'W').line(8, 30, 9, 33, 'W');
  // dust
  p.line(16, 4, 29, 2, 'C').dots('C', [[14, 5], [15, 4], [18, 3], [22, 2], [26, 2], [13, 28], [14, 27], [15, 27], [30, 26], [31, 27], [3, 39], [44, 35], [5, 20], [8, 14]]);
}

// ---------------------------------------------------------------------------------------------------------------
// Props, 20x20
// ---------------------------------------------------------------------------------------------------------------

function coin(q: Painter, x: number, y: number): void {
  q.ellipse(x, y + 1, 5, 2, 'Y').ellipse(x, y, 5, 2, 'y').line(x - 2, y, x + 1, y, 'c');
}

const PROPS: Record<PropId, (p: Painter) => void> = {
  tokens: (p) => {
    for (const y of [15, 12, 9]) p.part((q) => coin(q, 7, y));
    p.part((q) => coin(q, 13, 15));
    p.part((q) => {
      q.ellipse(13, 7, 4, 4, 'y').ellipse(13, 7, 2, 2, 'Y').dots('w', [[11, 5], [12, 4]]);
    });
  },
  gpu: (p) => {
    p.rect(1, 4, 2, 14, 'W').rect(3, 6, 16, 9, 'G').rect(3, 6, 16, 1, 'g');
    p.rect(5, 15, 8, 2, 'y').dots('Y', [[7, 16], [9, 16], [11, 16]]);
    p.ellipse(11, 10, 4, 4, 'K').line(8, 10, 14, 10, 'x').line(11, 7, 11, 13, 'x').dots('w', [[11, 10]]);
    p.rect(16, 8, 2, 5, 'X');
  },
  patch: (p) => {
    p.part((q) => {
      q.line(4, 4, 13, 13, 'x', 3).ellipse(4, 4, 3, 3, 'x').poly([[0, 1], [1, 0], [5, 4], [4, 5]], '.');
      q.ellipse(15, 15, 2, 2, 'x').dots('.', [[15, 15]]);
      q.line(5, 7, 11, 13, 'W');
    });
    p.part((q) => {
      q.line(3, 13, 12, 4, 's', 5);
      q.rect(8, 8, 4, 4, 'c').dots('S', [[9, 9], [10, 10], [5, 14], [6, 15], [14, 5], [13, 4]]);
    });
  },
  keycard: (p) => {
    p.poly([[2, 5], [16, 3], [18, 14], [4, 16]], 't');
    p.line(3, 8, 16, 6, 'K', 2).rect(5, 11, 4, 3, 'y').dots('Y', [[6, 12], [8, 12]]);
    p.line(11, 13, 16, 12, 'w').line(3, 6, 8, 5, 'w');
  },
  captcha: (p) => {
    p.rect(1, 4, 18, 13, 'w').rect(1, 15, 18, 2, 'W');
    p.rect(3, 8, 6, 6, 'X').rect(4, 9, 4, 4, 'w');
    p.line(4, 10, 5, 12, 'g', 2).line(6, 11, 9, 7, 'g', 2);
    p.rect(11, 8, 7, 6, 'x').rect(12, 10, 2, 2, 'b').rect(15, 10, 2, 2, 'b').line(13, 13, 15, 13, 'K');
    p.line(14, 6, 14, 7, 'x').dots('r', [[14, 5]]);
  },
  postmortem: (p) => {
    p.poly([[3, 1], [13, 1], [17, 5], [17, 18], [3, 18]], 'w');
    p.poly([[13, 1], [13, 5], [17, 5]], 'x');
    p.line(5, 4, 10, 4, 'X').line(5, 7, 14, 7, 'x').line(5, 9, 13, 9, 'x');
    // black mourning ribbon: an open loop with crossed tails
    ['..####..', '.##..##.', '.#....#.', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##'].forEach((r, j) =>
      [...r].forEach((c, i) => c === '#' && p.px(8 + i, 9 + j, 'k')),
    );
  },
  backlog: (p) => {
    p.rect(1, 2, 18, 16, 'n').rect(2, 3, 16, 14, 'C');
    const note = (x: number, y: number, c: string): void => {
      p.rect(x, y, 4, 4, c).line(x, y + 2, x + 2, y + 2, 'X');
    };
    note(3, 4, 'y');
    note(8, 4, 'p');
    note(13, 5, 't');
    note(3, 10, 'g');
    note(8, 11, 'y');
    note(13, 11, 'p');
  },
  coffee: (p) => {
    p.ellipse(14, 11, 4, 3, 'w').ellipse(14, 11, 2, 1, '.');
    p.poly([[3, 8], [14, 8], [13, 16], [11, 18], [6, 18], [4, 16]], 'w');
    p.line(3, 8, 14, 8, 'N').line(12, 10, 12, 16, 'W').rect(4, 12, 10, 2, 'r');
    p.line(6, 1, 5, 3, 'W').line(5, 3, 6, 5, 'W').line(10, 1, 9, 3, 'W').line(9, 3, 10, 5, 'W');
  },
  error: (p) => {
    p.poly([[9, 1], [10, 1], [18, 17], [1, 17]], 'r');
    p.line(8, 3, 2, 15, 'p').line(2, 17, 18, 17, 'R');
    p.rect(9, 6, 2, 6, 'w').rect(9, 14, 2, 2, 'w');
  },
  flame: (p) => {
    p.poly([[10, 1], [13, 6], [15, 5], [17, 12], [14, 18], [6, 18], [3, 13], [5, 7], [7, 9]], 'r');
    p.poly([[10, 6], [14, 12], [12, 17], [7, 17], [6, 12], [8, 13]], 'o');
    p.poly([[10, 11], [12, 14], [11, 17], [8, 17], [8, 14]], 'y');
    p.dots('w', [[9, 16], [10, 16]]);
  },
  letter: (p) => {
    p.rect(1, 4, 18, 13, 'c');
    p.poly([[1, 16], [8, 10], [11, 10], [18, 16]], 'C');
    p.line(1, 4, 9, 11, 'n').line(10, 11, 18, 4, 'n').line(1, 16, 18, 16, 'n');
    p.ellipse(10, 11, 2, 2, 'r').dots('p', [[9, 10]]);
  },
  cable: (p) => {
    p.part((q) => {
      q.ellipse(8, 11, 7, 7, 'b').ellipse(8, 11, 4, 4, '.');
      q.ellipse(8, 11, 5, 5, 'B').ellipse(8, 11, 4, 4, '.');
    });
    p.part((q) => q.line(12, 6, 14, 3, 'b', 2));
    p.part((q) => {
      q.rect(12, 2, 5, 4, 'W').dots('y', [[17, 2], [18, 2], [17, 4], [18, 4]]);
    });
  },
  penguin: (p) => {
    p.ellipse(10, 10, 6, 8, 'K').ellipse(10, 6, 4, 4, 'K');
    p.ellipse(9, 12, 3, 5, 'w').ellipse(9, 6, 3, 2, 'w');
    p.line(3, 9, 2, 14, 'K', 2).line(16, 9, 17, 13, 'K', 2);
    p.dots('k', [[8, 5], [11, 5]]).rect(8, 7, 3, 2, 'o');
    p.rect(5, 18, 4, 1, 'o').rect(11, 18, 4, 1, 'o').line(13, 5, 15, 10, 'X');
  },
  goat: (p) => {
    p.ellipse(11, 11, 6, 4, 'W').rect(6, 13, 2, 5, 'W').rect(10, 13, 2, 5, 'x').rect(15, 13, 2, 5, 'W');
    p.line(16, 8, 18, 5, 'W', 2);
    p.part((q) => {
      q.ellipse(5, 7, 3, 3, 'w').rect(1, 8, 4, 3, 'w').poly([[2, 11], [5, 11], [3, 14]], 'x');
      q.line(5, 4, 7, 1, 'n', 2).line(7, 1, 10, 2, 'n').poly([[7, 6], [11, 8], [7, 8]], 'x');
    });
    p.dots('k', [[4, 7], [1, 9]]);
  },
  drone: (p) => {
    p.line(3, 7, 16, 7, 'x', 2).rect(2, 4, 2, 4, 'X').rect(16, 4, 2, 4, 'X');
    p.line(0, 3, 6, 3, 'W').line(13, 3, 19, 3, 'W');
    p.ellipse(10, 9, 4, 3, 'W').line(7, 8, 9, 7, 'w');
    p.rect(9, 9, 2, 2, 'r');
    p.line(8, 12, 7, 14, 'X').line(12, 12, 13, 14, 'X').rect(6, 14, 8, 5, 'n').line(10, 14, 10, 18, 'y');
  },
  vacuum: (p) => {
    p.ellipse(10, 12, 9, 6, 'K').ellipse(10, 10, 9, 5, 'X').ellipse(10, 10, 7, 3, 'x');
    p.ellipse(10, 9, 3, 1, 'W').dots('t', [[9, 9], [10, 9]]).line(3, 9, 6, 7, 'w');
    p.line(1, 16, 4, 18, 'y').line(19, 16, 16, 18, 'y');
  },
  bedbug: (p) => {
    for (const y of [8, 11, 14]) p.line(2, y - 1, 6, y + 1, 'N').line(17, y - 1, 13, y + 1, 'N');
    p.part((q) => {
      q.ellipse(9, 12, 5, 6, 'R').line(9, 9, 9, 18, 'N').line(10, 9, 10, 18, 'N');
      q.line(5, 12, 14, 12, 'r').line(6, 15, 13, 15, 'r').dots('p', [[6, 9], [6, 10], [7, 8]]);
      q.ellipse(9, 5, 3, 2, 'N');
    });
    p.line(7, 3, 4, 1, 'N').line(12, 3, 15, 1, 'N').dots('y', [[8, 5], [11, 5]]);
  },
  minibar: (p) => {
    p.rect(3, 2, 14, 16, 'W').rect(14, 3, 3, 15, 'x').rect(3, 2, 14, 2, 'w');
    p.rect(5, 5, 8, 11, 'K').line(5, 10, 12, 10, 'x');
    p.rect(6, 7, 2, 3, 'g').rect(9, 6, 2, 4, 'r').rect(6, 12, 2, 4, 'y').rect(10, 13, 2, 3, 'b');
    p.dots('w', [[6, 7], [9, 6], [6, 12]]).rect(4, 18, 2, 1, 'X').rect(14, 18, 2, 1, 'X');
  },
  badge: (p) => {
    p.line(3, 1, 9, 8, 'r', 2).line(15, 1, 9, 8, 'r', 2).rect(8, 7, 4, 2, 'x');
    p.part((q) => {
      q.rect(4, 9, 12, 10, 'w').rect(4, 9, 12, 2, 'b');
      q.rect(6, 12, 4, 5, 's').rect(6, 12, 4, 1, 'N').dots('k', [[7, 14], [9, 14]]);
      q.line(11, 13, 14, 13, 'X').line(11, 15, 13, 15, 'x');
    });
  },
  map: (p) => {
    p.poly([[1, 4], [7, 2], [7, 16], [1, 18]], 'c');
    p.poly([[7, 2], [13, 4], [13, 18], [7, 16]], 'C');
    p.poly([[13, 4], [18, 2], [18, 16], [13, 18]], 'c');
    p.dots('r', [[3, 15], [4, 13], [6, 12], [8, 11], [9, 9], [11, 9], [13, 8]]);
    p.line(14, 5, 16, 7, 'r').line(16, 5, 14, 7, 'r').dots('g', [[3, 7], [4, 6], [4, 7], [15, 12], [16, 13], [15, 13]]).dots('b', [[9, 14], [10, 14], [11, 15]]);
  },
};

const BOSSES: Record<BossId, (p: Painter) => void> = {
  frontdesk, ratelimiter, krampus, yeti, cableshark, sphinx, recruiter, printer, goose, rte, oldweights,
};

function bank<K extends string>(size: number, draws: Record<K, (p: Painter) => void>): Record<K, Sprite> {
  const out = {} as Record<K, Sprite>;
  for (const id of Object.keys(draws) as K[]) out[id] = paint(size, draws[id]);
  return out;
}

export const SPRITES: SpriteBank = { bosses: bank(48, BOSSES), props: bank(20, PROPS) };
