// Indexed pixel buffers: sprites are authored as ASCII maps or painted with integer primitives, in
// palette indices, then baked to Surfaces through the active era palette. Nothing here antialiases.
import { Surface } from './surface.ts';

/** Palette keys: '.' or ' ' is transparent, then '0'-'9' and 'a'-'z' are indices 1..36. */
export const KEYS = '0123456789abcdefghijklmnopqrstuvwxyz';
export function ci(ch: string): number {
  if (ch === '.' || ch === ' ') return 0;
  const i = KEYS.indexOf(ch);
  if (i < 0) throw new Error(`bad palette key "${ch}"`);
  return i + 1;
}

export class PixBuf {
  readonly w: number;
  readonly h: number;
  readonly d: Uint8Array;

  constructor(w: number, h: number) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }

  /**
   * Parse rows of palette keys. With `mirror`, each row is the left half and is mirrored to the right;
   * with `mirror: 'odd'` the last column is the shared centre column.
   */
  static ascii(art: string, mirror: boolean | 'odd' = false, name = 'sprite'): PixBuf {
    const rows = art.split('\n').map((r) => r.trim()).filter((r) => r.length > 0);
    if (!rows.length) throw new Error(`${name}: empty art`);
    const hw = rows[0]!.length;
    const full = rows.map((r, i) => {
      if (r.length !== hw) throw new Error(`${name}: row ${i} is ${r.length} wide, expected ${hw}: "${r}"`);
      if (!mirror) return r;
      const rev = r.split('').reverse().join('');
      return r + (mirror === 'odd' ? rev.slice(1) : rev);
    });
    const b = new PixBuf(full[0]!.length, full.length);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) b.d[y * b.w + x] = ci(full[y]!.charAt(x));
    return b;
  }

  clone(): PixBuf { const b = new PixBuf(this.w, this.h); b.d.set(this.d); return b; }
  get(x: number, y: number): number { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x]! : 0; }
  set(x: number, y: number, k: string | number): this {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = typeof k === 'string' ? ci(k) : k;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, k: string): this {
    const v = ci(k);
    for (let yy = Math.round(y); yy < Math.round(y) + Math.round(h); yy++)
      for (let xx = Math.round(x); xx < Math.round(x) + Math.round(w); xx++) this.set(xx, yy, v);
    return this;
  }

  /** Filled ellipse centred on (cx, cy) with radii rx, ry (half-pixel radii allowed). */
  ellipse(cx: number, cy: number, rx: number, ry: number, k: string): this {
    const v = ci(k);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / (rx + 0.35), ny = (y - cy) / (ry + 0.35);
        if (nx * nx + ny * ny <= 1) this.set(x, y, v);
      }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, k: string, thick = 1): this {
    const v = ci(k);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (thick <= 1) this.set(x, y, v);
      else for (let a = 0; a < thick; a++) for (let b = 0; b < thick; b++) this.set(x + a - (thick >> 1), y + b - (thick >> 1), v);
    }
    return this;
  }

  /** Filled convex or concave polygon (even-odd scanline). Points are [x, y] pairs. */
  poly(pts: ReadonlyArray<readonly [number, number]>, k: string): this {
    const v = ci(k);
    let ymin = Infinity, ymax = -Infinity;
    for (const p of pts) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    for (let y = Math.floor(ymin); y <= Math.ceil(ymax); y++) {
      const xs: number[] = [];
      const sy = y + 0.01;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]!); x <= Math.round(xs[i + 1]!); x++) this.set(x, y, v);
    }
    return this;
  }

  /** Paint every transparent pixel that touches an opaque one (4-neighbour). Art needs a 1 px margin. */
  outline(k: string): this {
    const v = ci(k), src = this.d.slice();
    const at = (x: number, y: number): number => (x >= 0 && y >= 0 && x < this.w && y < this.h ? src[y * this.w + x]! : 0);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.d[y * this.w + x] = v;
    return this;
  }

  /** Replace one palette key with another everywhere (recolours, team variants). */
  swap(from: string, to: string): this {
    const a = ci(from), b = ci(to);
    for (let i = 0; i < this.d.length; i++) if (this.d[i] === a) this.d[i] = b;
    return this;
  }

  /** Paste another buffer's opaque pixels at (dx, dy). */
  paste(src: PixBuf, dx: number, dy: number, flipX = false): this {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.d[y * src.w + (flipX ? src.w - 1 - x : x)]!;
      if (v) this.set(dx + x, dy + y, v);
    }
    return this;
  }

  /** New buffer mirrored left-right. */
  flipX(): PixBuf {
    const b = new PixBuf(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) b.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x]!;
    return b;
  }

  /** New buffer rotated 90 degrees clockwise. */
  rot90(): PixBuf {
    const b = new PixBuf(this.h, this.w);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) b.d[x * b.w + (this.h - 1 - y)] = this.d[y * this.w + x]!;
    return b;
  }

  /** New buffer with rows y0..y1 shifted horizontally by dx (cheap second animation frame). */
  shiftRows(y0: number, y1: number, dx: number): PixBuf {
    const b = this.clone();
    for (let y = y0; y <= y1 && y < this.h; y++) for (let x = 0; x < this.w; x++) b.d[y * this.w + x] = this.get(x - dx, y);
    return b;
  }

  /** New buffer padded by `n` transparent pixels on every side (room for an outline). */
  pad(n = 1): PixBuf { return new PixBuf(this.w + n * 2, this.h + n * 2).paste(this, n, n); }

  /** Bake to pixels through a palette (index 0 is transparent). */
  bake(pal: Uint32Array): Surface {
    const s = new Surface(this.w, this.h);
    for (let i = 0; i < this.d.length; i++) s.px[i] = this.d[i] ? pal[this.d[i]!]! : 0;
    return s;
  }
}
