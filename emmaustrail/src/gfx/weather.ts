// Sun, moon, stars, aurora, and the weather drawn over the picture. All motion is a pure function of time.
import { disc, noise, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import type { Paint } from './palette.ts';
import { GROUND, H } from './backdrop.ts';

export function drawCelestial(ctx: Ctx, w: number, t: number, seed: number, p: Paint): void {
  const w_ = p.weather;
  if (w_ === 'rain' || w_ === 'storm' || w_ === 'fog' || w_ === 'snow') return;
  const night = p.time === 'night' || w_ === 'aurora';
  if (night || p.time === 'dusk') {
    const count = Math.round((w * (night ? 60 : 16)) / 200);
    for (let i = 0; i < count; i++) {
      const x = Math.floor(noise(seed, i) * w), y = Math.floor(noise(i, seed + 7) * (night ? 58 : 26));
      const tw = (t * (0.4 + noise(i, 3)) + i) % 3;
      rect(ctx, p.s(tw < 0.3 ? '#8090c0' : '#fff4d8'), x, y, 1, 1);
      if (i % 17 === 0 && tw > 1) { rect(ctx, p.s('#b0c0f0'), x - 1, y, 3, 1); rect(ctx, p.s('#b0c0f0'), x, y - 1, 1, 3); rect(ctx, p.s('#ffffff'), x, y, 1, 1); }
    }
  }
  const sx = Math.round(w * (0.16 + noise(seed, 91) * 0.16));
  if (night) {
    disc(ctx, p.s('#e8ecd8'), sx, 18, 7);
    disc(ctx, p.sky[1]!, sx + 3, 16, 6);
  } else if (p.time === 'day') {
    disc(ctx, p.s('#fff6b8'), sx, 18, w_ === 'heat' ? 10 : 7);
    disc(ctx, p.s('#ffffe8'), sx, 18, w_ === 'heat' ? 7 : 4);
  } else {
    const y = p.time === 'dawn' ? 54 : 58;
    disc(ctx, p.s('#ffd070'), sx, y, 10);
    disc(ctx, p.s('#ffe8a0'), sx, y, 7);
    for (let i = 0; i < 4; i++) rect(ctx, p.sky[3]!, sx - 11, y + 2 + i * 3, 23, 1);
  }
}

export function drawClouds(ctx: Ctx, w: number, t: number, seed: number, p: Paint): void {
  if (p.weather === 'aurora' || p.time === 'night') return;
  const heavy = p.weather === 'rain' || p.weather === 'storm' || p.weather === 'snow';
  if (p.weather === 'heat') return;
  const n = heavy ? 9 : 4;
  const body = heavy ? p.sky[1]! : p.s(p.time === 'day' ? '#f4fbff' : '#f0a8a0');
  const under = heavy ? p.sky[0]! : p.s(p.time === 'day' ? '#c8e0f4' : '#b46c8c');
  const span = w + 80;
  for (let i = 0; i < n; i++) {
    const x = ((noise(seed, 40 + i) * span + t * (1 + noise(i, 9) * 1.5)) % span) - 40;
    const y = Math.round((heavy ? 2 : 14) + noise(i, seed) * (heavy ? 20 : 24));
    const s = 10 + Math.floor(noise(seed + i, 5) * (heavy ? 30 : 16));
    rect(ctx, body, x, y, s, 4); rect(ctx, body, x + 3, y - 2, s >> 1, 2); rect(ctx, body, x + (s >> 2), y - 4, s >> 2, 2);
    rect(ctx, under, x + 2, y + 4, s - 4, 2);
  }
}

export function drawAurora(ctx: Ctx, w: number, t: number, p: Paint): void {
  const colours = [p.e('#4cf0a0'), p.e('#40c8e8'), p.e('#a070f0')];
  for (let r = 0; r < 3; r++) {
    ctx.fillStyle = colours[r]!;
    const base = 12 + r * 11;
    for (let x = 0; x < w; x++) {
      const wave = Math.sin(x * 0.035 + t * 0.35 + r * 2.1) * 6 + Math.sin(x * 0.09 - t * 0.55 + r) * 3;
      const shimmer = 0.55 + 0.45 * Math.sin(x * 0.23 + t * 1.3 + r * 4);
      const y = Math.round(base + wave);
      ctx.globalAlpha = 0.6 * shimmer + 0.3;
      ctx.fillRect(x, y, 1, 2);
      ctx.globalAlpha = 0.28 * shimmer + 0.08;
      ctx.fillRect(x, y - 9, 1, 9);
      ctx.globalAlpha = 0.12;
      ctx.fillRect(x, y - 16, 1, 7);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawWeather(ctx: Ctx, buffer: HTMLCanvasElement, w: number, t: number, p: Paint): void {
  switch (p.weather) {
    case 'rain':
    case 'storm': {
      const storm = p.weather === 'storm';
      const n = Math.round(w * (storm ? 1 : 0.6));
      ctx.fillStyle = p.e('#a8c4e8');
      ctx.globalAlpha = 0.65;
      for (let i = 0; i < n; i++) {
        const speed = 130 + noise(i, 1) * 60;
        const y = ((noise(i, 2) * 140 + t * speed) % 140) - 10;
        const x = (((noise(i, 3) * (w + 60) - t * speed * 0.35) % (w + 60)) + w + 60) % (w + 60) - 20;
        ctx.fillRect(Math.round(x) + 2, Math.round(y), 1, 2);
        ctx.fillRect(Math.round(x) + 1, Math.round(y) + 2, 1, 2);
        if (storm) ctx.fillRect(Math.round(x), Math.round(y) + 4, 1, 2);
      }
      // Splashes on the ground.
      for (let i = 0; i < w / 8; i++) {
        const beat = Math.floor(t * 6 + i * 0.37);
        ctx.fillRect(Math.floor(noise(beat, i) * w), GROUND + 4 + Math.floor(noise(i, beat) * 24), 2, 1);
      }
      ctx.globalAlpha = 1;
      if (storm) {
        const cycle = Math.floor(t / 4.5), at = t - cycle * 4.5 - noise(cycle, 8) * 3;
        if (at >= 0 && at < 0.45) {
          if (at < 0.09 || (at > 0.18 && at < 0.26)) { ctx.globalAlpha = 0.35; rect(ctx, '#e8f0ff', 0, 0, w, H); ctx.globalAlpha = 1; }
          let x = Math.round(w * (0.15 + noise(cycle, 4) * 0.7)), y = 0;
          for (let i = 0; y < 70; i++) {
            const nx = x + Math.round((noise(cycle, i + 20) - 0.5) * 14);
            for (let j = 0; j < 8; j++) rect(ctx, '#fffce0', x + Math.round(((nx - x) * j) / 8), y + j, at < 0.26 ? 2 : 1, 1);
            x = nx; y += 8;
          }
        }
      }
      break;
    }
    case 'snow': {
      const n = Math.round(w * 0.55);
      ctx.fillStyle = p.e('#ffffff');
      for (let i = 0; i < n; i++) {
        const speed = 9 + noise(i, 1) * 16;
        const y = (noise(i, 2) * 124 + t * speed) % 124 - 2;
        const x = (((noise(i, 3) * w + Math.sin(t * 1.1 + i) * 4 - t * 4) % w) + w) % w;
        const s = i % 7 === 0 ? 2 : 1;
        ctx.fillRect(Math.round(x), Math.round(y), s, s);
      }
      break;
    }
    case 'fog': {
      ctx.fillStyle = p.e('#dce2e4');
      for (let band = 0; band < 5; band++) {
        const y = 48 + band * 13, drift = t * (3 + band * 1.3) * (band % 2 ? 1 : -1);
        ctx.globalAlpha = 0.13 + (band % 3) * 0.05;
        for (let x = 0; x < w; x += 2) {
          const top = Math.round(Math.sin((x + drift) * 0.045 + band) * 3 + Math.sin((x + drift) * 0.11) * 2);
          ctx.fillRect(x, y + top, 2, 9);
          ctx.fillRect(x, y + top + 2, 2, 4);
        }
      }
      ctx.globalAlpha = 0.14;
      ctx.fillRect(0, 0, w, H);
      ctx.globalAlpha = 1;
      break;
    }
    case 'heat': {
      // Shimmer: shift thin slices around the horizon.
      for (let y = 70; y < 96; y += 2) {
        const off = Math.round(Math.sin(t * 5 + y * 0.9) * 0.8);
        if (off) ctx.drawImage(buffer, 0, y, w, 1, off, y, w, 1);
      }
      ctx.globalAlpha = 0.1;
      rect(ctx, p.e('#ffb040'), 0, 0, w, H);
      ctx.globalAlpha = 1;
      break;
    }
    default:
      break;
  }
}
