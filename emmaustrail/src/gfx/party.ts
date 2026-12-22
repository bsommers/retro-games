// The pilgrims (small hooded robots), their handcart and lantern. Sprites are painted once per variant.
import type { PartySprite } from '../core/types.ts';
import { disc, drawSprite, makeBuffer, noise, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import { mix } from './palette.ts';
import type { Paint } from './palette.ts';

// H hood light, h hood, d hood shade, m face plate, v face dark, e eyes, b belt, l leg, f foot
const BODY = [
  '...HHH....',
  '..HHHHh...',
  '.HHhhhhh..',
  '.HhvvvvvH.',
  '.HhvevvevH',
  '.dhvvvvvv.',
  '..dhmmmh..',
  '.dhhhhhhH.',
  '.dhhhhhhHm',
  '.dhbbbbbb.',
  'ddhhhhhhH.',
  'ddhhhhhhH.',
  'dddhhhhhH.',
];
const LEGS = [
  ['...l..l...', '...l..l...', '...ff.ff..'],
  ['..l....l..', '.ll....l..', '.ff....ff.'],
  ['....ll....', '....ll....', '....fff...'],
];
const CLOAKS = ['#9a5a38', '#3f6aa0', '#52824a', '#a04458', '#b08a34'];
const SIGNS = ['#ffe066', '#ff8fb0', '#8ff0d0'];

export type Pose = 'walk' | 'stand' | 'bowed' | 'cheer' | 'silhouette';

const cache = new Map<string, HTMLCanvasElement>();
/** 14x22 canvas per pilgrim; the feet sit on the last row but one, the body starts at x=2. */
const PW = 14, PH = 22;

function pilgrim(p: Paint, slot: number, m: PartySprite, frame: number, pose: Pose): HTMLCanvasElement {
  const key = `${p.key}|${slot}|${+m.ill}${+m.misfit}|${frame}|${pose}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let cloak = m.misfit ? '#d040c8' : CLOAKS[slot % CLOAKS.length]!;
  if (m.ill) cloak = mix(cloak, '#9ab84a', 0.55);
  // Pilgrims keep more of their own colour after dark than the land does, so they stay readable.
  const lift = p.time === 'night' || p.weather === 'aurora' ? 0.68 : p.time === 'dusk' ? 0.35 : 0;
  const lit = (hex: string): string => mix(p.c(hex), p.e(hex), lift);
  const metal = m.ill ? '#b0cc80' : m.misfit ? '#e8c060' : '#b8c4cc';
  const pal: Record<string, string> = {
    H: mix(cloak, '#ffffff', 0.28), h: cloak, d: mix(cloak, '#000000', 0.38), v: '#14141f', m: metal,
    b: '#3a2a20', l: mix(metal, '#000000', 0.35), f: '#2a2024', e: '#000000',
  };
  const [body, b] = makeBuffer(PW, PH);
  const bow = pose === 'bowed' ? 2 : 0, stoop = m.ill ? 1 : 0;
  const rows = [...BODY, ...LEGS[frame]!];
  const top = 5;
  // Upper body leans when stooped or bowed.
  const paint = (from: number, to: number, dx: number, dy: number): void => {
    drawSprite(b, { w: 10, h: to - from, rows: rows.slice(from, to), pal }, 2 + dx, top + from + dy, 1, false, lit);
  };
  paint(6, rows.length, 0, 0);
  paint(0, 6, stoop + (bow ? 1 : 0), stoop + bow);
  const hx = 2 + stoop + (bow ? 1 : 0), hy = top + stoop + bow;
  // Eyes (or visor) glow.
  if (pose !== 'silhouette') {
    if (p.era === 'modern') rect(b, p.e(m.ill ? '#c8ff60' : '#50f4ff'), hx + 3, hy + 4, 7, 1);
    else if (!bow) {
      rect(b, p.e(m.ill ? '#c8ff60' : '#ffe890'), hx + 4, hy + 4, 1, 1);
      rect(b, p.e(m.misfit ? '#ff5050' : m.ill ? '#c8ff60' : '#ffe890'), hx + 7, hy + (m.misfit ? 3 : 4), 1, m.misfit ? 2 : 1);
    }
  }
  if (p.era === 'victorian') {
    const hat = p.c('#1c1820'), brass = p.e('#d8a840');
    rect(b, hat, hx + 2, hy - 4, 5, 4); rect(b, hat, hx + 1, hy, 8, 1); rect(b, brass, hx + 2, hy - 1, 5, 1);
  } else if (p.era === 'ancient') {
    rect(b, p.c('#e8d8b0'), hx + 2, hy + 1, 6, 1); rect(b, p.c('#2e579c'), hx + 1, hy + 2, 2, 4);
  }
  if (m.misfit) {
    // A bent antenna.
    const a = p.c('#c8ccd0');
    rect(b, a, hx + 3, hy - 3, 1, 3); rect(b, a, hx + 4, hy - 4, 2, 1); rect(b, a, hx + 6, hy - 3, 1, 1);
    rect(b, p.e('#ff4040'), hx + 6, hy - 2, 2, 2);
  }
  // Dark outline, so the figure reads against any ground.
  const [shadow, s] = makeBuffer(PW, PH);
  s.drawImage(body, 0, 0);
  s.globalCompositeOperation = 'source-in';
  // Silhouettes get a rim of the sky's light instead of a dark outline.
  s.fillStyle = pose === 'silhouette' ? p.horizon : p.c('#120c18');
  s.fillRect(0, 0, PW, PH);
  const [out, o] = makeBuffer(PW, PH);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) o.drawImage(shadow, dx, dy);
  o.drawImage(body, 0, 0);
  if (pose === 'silhouette') {
    o.clearRect(0, 0, PW, PH);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]] as const) o.drawImage(shadow, dx, dy);
    const [dim, d] = makeBuffer(PW, PH);
    d.drawImage(body, 0, 0);
    d.globalCompositeOperation = 'source-atop';
    d.globalAlpha = 0.85;
    d.fillStyle = p.c('#0a0816');
    d.fillRect(0, 0, PW, PH);
    o.drawImage(dim, 0, 0);
  }
  if (cache.size > 600) cache.clear();
  cache.set(key, out);
  return out;
}

function staff(ctx: Ctx, p: Paint, x: number, y: number, raised: boolean, dark: boolean): void {
  const wood = p.c(dark ? '#140e14' : '#c09060');
  rect(ctx, wood, x, y - (raised ? 21 : 15), 1, raised ? 17 : 15);
  rect(ctx, wood, x - 1, y - (raised ? 22 : 16), 3, 2);
}

function glow(ctx: Ctx, color: string, x: number, y: number, r: number): void {
  ctx.globalAlpha = 0.13;
  disc(ctx, color, x, y, r);
  ctx.globalAlpha = 0.18;
  disc(ctx, color, x, y, Math.round(r * 0.55));
  ctx.globalAlpha = 1;
}

function lantern(ctx: Ctx, p: Paint, x: number, y: number, t: number): void {
  const lit = p.lamps || p.time === 'dawn' || p.mood === 'dark';
  if (lit) glow(ctx, p.e('#ffc860'), x + 1, y + 2, 11 + (Math.sin(t * 9) > 0.4 ? 1 : 0));
  rect(ctx, p.c('#4a3420'), x + 1, y - 2, 1, 2);
  rect(ctx, p.c('#4a3420'), x, y, 3, 5);
  rect(ctx, lit ? p.e('#ffe070') : p.c('#c8d8d8'), x, y + 1, 3, 3);
  if (lit) rect(ctx, p.e('#ffffe0'), x + 1, y + 2, 1, 1);
}

/** The handcart carrying the Sacred Backlog, about 22x20, with its wheel base at (x, y). */
export function drawCart(ctx: Ctx, p: Paint, x: number, y: number, frame: number, dark = false): void {
  const lift = p.time === 'night' || p.weather === 'aurora' ? 0.45 : p.time === 'dusk' ? 0.2 : 0;
  const c = (hex: string): string => (dark ? p.c(mix(hex, '#08060e', 0.82)) : mix(p.c(hex), p.e(hex), lift));
  // In silhouette the outline catches the sky's light, as the pilgrims' does.
  const out = dark ? p.horizon : c('#140e14'), wood = c('#8a5a34'), woodL = c('#b8834c');
  // Stacked backlog: boxes, scrolls, a loose sheaf.
  const stack: [number, number, number, number, string][] = [
    [2, -16, 8, 7, '#d8ccb0'], [10, -15, 7, 6, '#c09a68'], [4, -21, 7, 5, '#a8b8c0'], [11, -19, 5, 4, '#e8e0c8'], [6, -24, 4, 3, '#ffe066'],
  ];
  for (const [dx, dy, w, h, col] of stack) {
    rect(ctx, out, x + dx - 1, y + dy - 1, w + 2, h + 2);
    rect(ctx, c(col), x + dx, y + dy, w, h);
    rect(ctx, c(mix(col, '#000000', 0.3)), x + dx, y + dy + h - 2, w, 1);
    rect(ctx, c(mix(col, '#ffffff', 0.4)), x + dx, y + dy, w, 1);
  }
  rect(ctx, c('#ff8fb0'), x + 4, y - 14, 3, 3);
  rect(ctx, c('#ffe066'), x + 12, y - 13, 2, 2);
  rect(ctx, out, x - 1, y - 10, 21, 6);
  rect(ctx, wood, x, y - 9, 19, 4);
  rect(ctx, woodL, x, y - 9, 19, 1);
  rect(ctx, c('#c8a040'), x + 1, y - 9, 1, 4); rect(ctx, c('#c8a040'), x + 17, y - 9, 1, 4);
  // Pull handle.
  rect(ctx, out, x + 20, y - 8, 4, 3); rect(ctx, woodL, x + 19, y - 7, 5, 1);
  disc(ctx, out, x + 8, y - 4, 5);
  disc(ctx, woodL, x + 8, y - 4, 4);
  disc(ctx, out, x + 8, y - 4, 2);
  rect(ctx, woodL, x + 8, y - 4, 1, 1);
  if (frame === 0) { rect(ctx, out, x + 8, y - 8, 1, 9); rect(ctx, out, x + 4, y - 4, 9, 1); }
  else for (let i = -3; i <= 3; i++) { rect(ctx, out, x + 8 + i, y - 4 + i, 1, 1); rect(ctx, out, x + 8 + i, y - 4 - i, 1, 1); }
  rect(ctx, woodL, x + 8, y - 4, 1, 1);
}

export interface PartyOptions {
  x: number;
  feet: number;
  t: number;
  pose: Pose;
  cart: boolean;
  lantern: boolean;
  /** Horizontal distance between pilgrims. */
  gap: number;
}

export const partyWidth = (count: number, gap: number, cart: boolean): number => (cart ? 27 : 0) + Math.max(0, count - 1) * gap + 14;

export function drawParty(ctx: Ctx, p: Paint, members: readonly PartySprite[], o: PartyOptions): void {
  let count = 0;
  for (const m of members) if (m.alive) count++;
  if (!count) return;
  const { t, pose, feet } = o;
  const dark = pose === 'silhouette';
  const walking = pose === 'walk';
  const step = Math.floor(t * 4.5);
  let x = o.x;
  if (o.cart) {
    drawCart(ctx, p, x, feet + 1 - (walking && step % 4 === 0 ? 1 : 0), walking ? step & 1 : 0, dark);
    if (walking) {
      // Sticky notes shaken loose from the backlog.
      for (let i = 0; i < 3; i++) {
        const age = t * 0.45 + i * 0.37, k = Math.floor(age), a = age - k;
        if (noise(k, i) < 0.3) continue;
        const nx = x + 6 - a * 26, ny = feet - 22 + a * a * 24 + Math.sin(a * 14 + i) * 2;
        rect(ctx, p.c(SIGNS[(k + i) % 3]!), nx, ny, Math.sin(a * 20) > 0 ? 3 : 2, Math.sin(a * 20) > 0 ? 2 : 3);
      }
    }
    x += 25;
  }
  let drawn = 0;
  // Marching order: members[0] leads, so it is drawn rightmost and last.
  for (let i = members.length - 1; i >= 0; i--) {
    const m = members[i]!;
    if (!m.alive) continue;
    const leader = drawn === count - 1;
    const phase = step + i;
    const frame = walking ? (m.ill ? [0, 2, 0, 2][phase & 3]! : [0, 2, 1, 2][phase & 3]!) : 0;
    const bob = walking ? (phase & 1 ? -1 : 0) : pose === 'cheer' ? (Math.sin(t * 6 + i * 1.9) > 0.3 ? -2 : 0) : 0;
    const px = x + drawn * o.gap - (m.ill && walking ? 3 : 0);
    const lifted = feet + bob;
    ctx.globalAlpha = dark ? 1 : 0.28;
    if (!dark) rect(ctx, '#000000', px + 2, feet, 9, 2);
    ctx.globalAlpha = 1;
    staff(ctx, p, px + 12, feet + 1 + bob, pose === 'cheer', dark);
    ctx.drawImage(pilgrim(p, i, m, frame, pose), px, lifted - (PH - 2) + 1);
    if (leader && o.lantern) lantern(ctx, p, px + 11, lifted - 12 + (walking && phase & 2 ? 1 : 0), t);
    drawn++;
  }
}
