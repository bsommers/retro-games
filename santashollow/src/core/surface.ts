// Software framebuffer. The whole game renders into Uint32 pixels, so frames are identical in the
// browser (putImageData) and in Node (PNG), with no canvas API and no antialiasing anywhere.
import { bayer } from './util.ts';

/** Packed pixel, little-endian RGBA bytes: 0xAABBGGRR. Alpha 0 = transparent, anything else = opaque. */
export type Color = number;

export const rgb = (r: number, g: number, b: number): Color => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
export function hex(s: string): Color {
  const n = parseInt(s.charAt(0) === '#' ? s.slice(1) : s, 16);
  return rgb((n >> 16) & 255, (n >> 8) & 255, n & 255);
}
export const cr = (c: Color): number => c & 255;
export const cg = (c: Color): number => (c >>> 8) & 255;
export const cb = (c: Color): number => (c >>> 16) & 255;
/** Linear mix of two opaque colours, t in 0..1. */
export function mix(a: Color, b: Color, t: number): Color {
  const k = t <= 0 ? 0 : t >= 1 ? 256 : (t * 256) | 0, ik = 256 - k;
  return rgb(((a & 255) * ik + (b & 255) * k) >> 8, (((a >>> 8) & 255) * ik + ((b >>> 8) & 255) * k) >> 8,
    (((a >>> 16) & 255) * ik + ((b >>> 16) & 255) * k) >> 8);
}
/** Multiply brightness by k (0..n), clamped. */
export function scaleColor(c: Color, k: number): Color {
  const f = (v: number): number => { const o = (v * k) | 0; return o > 255 ? 255 : o; };
  return rgb(f(c & 255), f((c >>> 8) & 255), f((c >>> 16) & 255));
}
export const BLACK: Color = rgb(0, 0, 0);
export const WHITE: Color = rgb(255, 255, 255);

export class Surface {
  readonly w: number;
  readonly h: number;
  readonly px: Uint32Array;

  constructor(w: number, h: number) {
    this.w = Math.max(1, w | 0);
    this.h = Math.max(1, h | 0);
    this.px = new Uint32Array(this.w * this.h);
  }

  clear(c: Color = 0): void { this.px.fill(c); }

  pset(x: number, y: number, c: Color): void {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }

  pget(x: number, y: number): Color {
    x |= 0; y |= 0;
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x]! : 0;
  }

  /** Filled rectangle, clipped. */
  rect(x: number, y: number, w: number, h: number, c: Color): void {
    let x0 = Math.round(x), y0 = Math.round(y), x1 = x0 + Math.round(w), y1 = y0 + Math.round(h);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > this.w) x1 = this.w; if (y1 > this.h) y1 = this.h;
    if (x1 <= x0) return;
    for (let yy = y0; yy < y1; yy++) this.px.fill(c, yy * this.w + x0, yy * this.w + x1);
  }

  rectO(x: number, y: number, w: number, h: number, c: Color): void {
    this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c);
  }

  /** Alpha-blend a flat colour over a rectangle, a in 0..1. */
  shade(x: number, y: number, w: number, h: number, c: Color, a: number): void {
    let x0 = Math.round(x), y0 = Math.round(y), x1 = x0 + Math.round(w), y1 = y0 + Math.round(h);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > this.w) x1 = this.w; if (y1 > this.h) y1 = this.h;
    const k = a >= 1 ? 256 : a <= 0 ? 0 : (a * 256) | 0, ik = 256 - k;
    if (k === 0) return;
    const sr = (c & 255) * k, sg = ((c >>> 8) & 255) * k, sb = ((c >>> 16) & 255) * k, px = this.px;
    for (let yy = y0; yy < y1; yy++) {
      for (let i = yy * this.w + x0, e = yy * this.w + x1; i < e; i++) {
        const d = px[i]!;
        px[i] = ((255 << 24) | ((((d >>> 16) & 255) * ik + sb) >> 8 << 16) | ((((d >>> 8) & 255) * ik + sg) >> 8 << 8) | (((d & 255) * ik + sr) >> 8)) >>> 0;
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 4096; guard++) {
      this.pset(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Filled circle. */
  circ(cx: number, cy: number, r: number, c: Color): void {
    cx = Math.round(cx); cy = Math.round(cy);
    if (r < 0.5) { this.pset(cx, cy, c); return; }
    const r2 = r * r + r * 0.8;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      const s = r2 - dy * dy;
      if (s < 0) continue;
      const hw = Math.floor(Math.sqrt(s));
      this.rect(cx - hw, cy + dy, hw * 2 + 1, 1, c);
    }
  }

  /** Circle outline (1 px). */
  circO(cx: number, cy: number, r: number, c: Color): void {
    cx = Math.round(cx); cy = Math.round(cy);
    let x = Math.round(r), y = 0, err = 1 - x;
    while (x >= y) {
      this.pset(cx + x, cy + y, c); this.pset(cx + y, cy + x, c); this.pset(cx - y, cy + x, c); this.pset(cx - x, cy + y, c);
      this.pset(cx - x, cy - y, c); this.pset(cx - y, cy - x, c); this.pset(cx + y, cy - x, c); this.pset(cx + x, cy - y, c);
      y++;
      if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
    }
  }

  /** Copy opaque pixels of `s` (alpha test). `tint` replaces every opaque pixel with one colour (hit flash). */
  blit(s: Surface, dx: number, dy: number, flipX = false, flipY = false, tint: Color = 0): void {
    dx = Math.round(dx); dy = Math.round(dy);
    const sw = s.w, sh = s.h, W = this.w, H = this.h, src = s.px, dst = this.px;
    let y0 = 0, y1 = sh, x0 = 0, x1 = sw;
    if (dy < 0) y0 = -dy; if (dy + sh > H) y1 = H - dy;
    if (dx < 0) x0 = -dx; if (dx + sw > W) x1 = W - dx;
    if (x1 <= x0 || y1 <= y0) return;
    for (let y = y0; y < y1; y++) {
      const srow = (flipY ? sh - 1 - y : y) * sw, drow = (dy + y) * W + dx;
      for (let x = x0; x < x1; x++) {
        const p = src[srow + (flipX ? sw - 1 - x : x)]!;
        if (p >>> 24) dst[drow + x] = tint || p;
      }
    }
  }

  /** Blit with constant alpha (0..1) for ghosts, shields and fades. */
  blitA(s: Surface, dx: number, dy: number, a: number, flipX = false, flipY = false): void {
    if (a >= 0.995) { this.blit(s, dx, dy, flipX, flipY); return; }
    if (a <= 0.005) return;
    dx = Math.round(dx); dy = Math.round(dy);
    const sw = s.w, sh = s.h, W = this.w, H = this.h, src = s.px, dst = this.px;
    const k = (a * 256) | 0, ik = 256 - k;
    let y0 = 0, y1 = sh, x0 = 0, x1 = sw;
    if (dy < 0) y0 = -dy; if (dy + sh > H) y1 = H - dy;
    if (dx < 0) x0 = -dx; if (dx + sw > W) x1 = W - dx;
    for (let y = y0; y < y1; y++) {
      const srow = (flipY ? sh - 1 - y : y) * sw, drow = (dy + y) * W + dx;
      for (let x = x0; x < x1; x++) {
        const p = src[srow + (flipX ? sw - 1 - x : x)]!;
        if (!(p >>> 24)) continue;
        const d = dst[drow + x]!;
        dst[drow + x] = ((255 << 24) | ((((d >>> 16) & 255) * ik + ((p >>> 16) & 255) * k) >> 8 << 16) |
          ((((d >>> 8) & 255) * ik + ((p >>> 8) & 255) * k) >> 8 << 8) | (((d & 255) * ik + (p & 255) * k) >> 8)) >>> 0;
      }
    }
  }

  /** Nearest-neighbour integer upscale blit (logos, big numerals). */
  blitScale(s: Surface, dx: number, dy: number, k: number, tint: Color = 0): void {
    dx = Math.round(dx); dy = Math.round(dy); k = Math.max(1, k | 0);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const p = s.px[y * s.w + x]!;
      if (p >>> 24) this.rect(dx + x * k, dy + y * k, k, k, tint || p);
    }
  }

  /** Opaque row copy of a whole surface (backgrounds, world to screen). Optional vertical flip. */
  copy(s: Surface, dx: number, dy: number, flipY = false): void {
    dx = Math.round(dx); dy = Math.round(dy);
    let x0 = 0, x1 = s.w;
    if (dx < 0) x0 = -dx; if (dx + s.w > this.w) x1 = this.w - dx;
    if (x1 <= x0) return;
    for (let y = 0; y < s.h; y++) {
      const ty = dy + y;
      if (ty < 0 || ty >= this.h) continue;
      const sy = flipY ? s.h - 1 - y : y;
      this.px.set(s.px.subarray(sy * s.w + x0, sy * s.w + x1), ty * this.w + dx + x0);
    }
  }

  /** Vertical two-colour gradient with ordered dithering: `stops` are [t, colour] pairs, t ascending in 0..1. */
  gradient(x: number, y: number, w: number, h: number, stops: ReadonlyArray<readonly [number, Color]>, steps = 5): void {
    for (let yy = 0; yy < h; yy++) {
      const t = h <= 1 ? 0 : yy / (h - 1);
      let i = 0;
      while (i < stops.length - 2 && t > stops[i + 1]![0]) i++;
      const a = stops[i]!, b = stops[Math.min(i + 1, stops.length - 1)]!;
      const span = b[0] - a[0] || 1;
      const f = Math.max(0, Math.min(1, (t - a[0]) / span)) * steps;
      const lo = Math.floor(f), frac = f - lo;
      const c0 = mix(a[1], b[1], lo / steps), c1 = mix(a[1], b[1], Math.min(steps, lo + 1) / steps);
      for (let xx = 0; xx < w; xx++) this.pset(x + xx, y + yy, frac * 16 > bayer(x + xx, y + yy) ? c1 : c0);
    }
  }
}
