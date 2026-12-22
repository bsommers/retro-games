// Low level helpers: offscreen buffers, rectangles, discs, sprites.
import type { Sprite } from '../core/types.ts';

export type Ctx = CanvasRenderingContext2D;

export function makeBuffer(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, w);
  cv.height = Math.max(1, h);
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [cv, ctx];
}

export function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** A pixel disc (no anti-aliasing). */
export function disc(ctx: Ctx, color: string, cx: number, cy: number, r: number): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.round(Math.sqrt(r * r - dy * dy + r * 0.6));
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2 + 1, 1);
  }
}

/** A filled triangle standing on `base`, apex `h` above it. */
export function peak(ctx: Ctx, color: string, cx: number, base: number, halfW: number, h: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < h; i++) {
    const half = Math.round((halfW * (i + 1)) / h);
    ctx.fillRect(Math.round(cx) - half, Math.round(base) - h + i, half * 2 + 1, 1);
  }
}

export function drawSprite(
  ctx: Ctx, sprite: Sprite, x: number, y: number, scale: number, flipX = false, tint?: (hex: string) => string,
): void {
  const ox = Math.round(x), oy = Math.round(y);
  for (let row = 0; row < sprite.h; row++) {
    const line = sprite.rows[row];
    if (!line) continue;
    let col = 0;
    while (col < sprite.w) {
      const key = line[col] ?? '.';
      let end = col + 1;
      while (end < sprite.w && line[end] === key) end++;
      const colour = key === '.' ? undefined : sprite.pal[key];
      if (colour !== undefined) {
        ctx.fillStyle = tint ? tint(colour) : colour;
        const left = flipX ? sprite.w - end : col;
        ctx.fillRect(ox + left * scale, oy + row * scale, (end - col) * scale, scale);
      }
      col = end;
    }
  }
}

/** Deterministic noise in [0, 1) from two integers. */
export function noise(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
