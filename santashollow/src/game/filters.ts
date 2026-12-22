// Era post filters, applied to the finished frame. Each era looks through a different piece of glass:
// an arcade tube, a tinted photographic plate, a failing LED wall, a fire in a cave.
// These use their own little random stream: the simulation's Rng must never be touched from drawing.
import type { Surface } from '../core/surface.ts';
import type { EraDef } from './config.ts';

export class PostFx {
  private w = 0; private h = 0;
  /** Distance from the centre of the playfield, 0..255 (255 = a corner). */
  private dist = new Uint8Array(0);
  /** Brightness by distance, 0..256, one table per channel so the dark can be warm. */
  private readonly lr = new Uint16Array(256);
  private readonly lg = new Uint16Array(256);
  private readonly lb = new Uint16Array(256);
  private seed = 12345;
  private row = new Uint32Array(0);
  /** Seconds of forced glitch left (set when the sleigh is hit). */
  kick = 0;

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  resize(w: number, h: number, cx: number, cy: number, rx: number, ry: number): void {
    this.w = w; this.h = h;
    this.dist = new Uint8Array(w * h);
    this.row = new Uint32Array(w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      this.dist[y * w + x] = Math.min(255, Math.round(Math.sqrt(dx * dx + dy * dy) * 180));
    }
  }

  private vignette(px: Uint32Array): void {
    const { dist, lr, lg, lb } = this;
    for (let i = 0; i < px.length; i++) {
      const d = dist[i]!, k = lb[d]!;
      if (k >= 256) continue;
      const p = px[i]!;
      px[i] = ((255 << 24) | ((((p >>> 16) & 255) * k) >> 8 << 16) | ((((p >>> 8) & 255) * lg[d]!) >> 8 << 8) | (((p & 255) * lr[d]!) >> 8)) >>> 0;
    }
  }

  apply(s: Surface, era: EraDef, t: number): void {
    if (s.w !== this.w || s.h !== this.h) return;
    const px = s.px, W = this.w, H = this.h;
    switch (era.filter) {
      case 'scanlines':
        // every other row at 3/4 brightness
        for (let y = 1; y < H; y += 2) for (let i = y * W, e = i + W; i < e; i++) { const p = px[i]!; px[i] = ((255 << 24) | (((p >>> 1) & 0x7f7f7f) + ((p >>> 2) & 0x3f3f3f))) >>> 0; }
        break;
      case 'plate': {
        const flick = this.rnd() < 0.06 ? 0.93 : 1;
        for (let d = 0; d < 256; d++) { const u = Math.max(0, (d - 120) / 135); this.lr[d] = this.lg[d] = this.lb[d] = Math.round(256 * flick * (1 - 0.62 * u * u)); }
        this.vignette(px);
        // dust and one scratch that wanders
        for (let i = 0; i < 5; i++) if (this.rnd() < 0.5) px[(this.rnd() * px.length) | 0] = 0xff1a2a36;
        const sx = Math.round(W * (0.5 + 0.42 * Math.sin(t * 0.37) * Math.cos(t * 0.11)));
        if (((t * 9) | 0) % 5 === 0) for (let y = 0; y < H; y += 2) if (this.rnd() < 0.7) { const i = y * W + sx, p = px[i]!; px[i] = ((255 << 24) | (((p >>> 1) & 0x7f7f7f) + 0x5a6a76)) >>> 0; }
        break;
      }
      case 'glitch': {
        if (this.kick > 0) this.kick -= 1 / 60;
        const on = this.kick > 0 || ((t * 60) | 0) % 260 < 9;
        if (!on) break;
        const bands = this.kick > 0 ? 4 : 2;
        for (let b = 0; b < bands; b++) {
          const y0 = (this.rnd() * H) | 0, bh = 2 + ((this.rnd() * 9) | 0), sh = ((this.rnd() * 13) | 0) - 6;
          for (let y = y0; y < Math.min(H, y0 + bh); y++) {
            const o = y * W;
            this.row.set(px.subarray(o, o + W));
            for (let x = 0; x < W; x++) {
              const a = this.row[(x + sh + W) % W]!, c = this.row[(x + sh + 3 + W) % W]!;
              px[o + x] = ((255 << 24) | (a & 0xffff00) | (c & 0xff)) >>> 0;
            }
          }
        }
        break;
      }
      case 'torch': {
        const f = 0.5 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7.3 + 1) + (this.rnd() - 0.5) * 0.25;
        const r0 = 92 + f * 9;
        for (let d = 0; d < 256; d++) {
          const u = Math.max(0, (d - r0) / (255 - r0)), v = u * (2 - u);
          this.lr[d] = Math.round(256 * (1 - 0.6 * v)); this.lg[d] = Math.round(256 * (1 - 0.72 * v)); this.lb[d] = Math.round(256 * (1 - 0.84 * v));
        }
        this.vignette(px);
        break;
      }
    }
  }
}
