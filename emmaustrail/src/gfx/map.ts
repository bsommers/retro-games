// The route map: a parchment sheet with the trail drawn through its waypoints.
import type { MapPoint, SceneSpec } from '../core/types.ts';
import { disc, makeBuffer, noise, peak, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import { drawText, textWidth } from './font.ts';
import type { Paint } from './palette.ts';
import { H } from './backdrop.ts';

const INK = '#4a2e1c', FADE = '#a8824f', RED = '#a83028';

function routeY(t: number, seed: number): number {
  const a = noise(seed, 1) * 6.28, b = noise(seed, 2) * 6.28;
  return Math.round(64 + Math.sin(t * 8.5 + a) * 16 + Math.sin(t * 19 + b) * 7);
}
const routeX = (t: number, w: number): number => Math.round(11 + Math.max(0, Math.min(1, t)) * (w - 23));

export function paintMap(w: number, spec: SceneSpec, p: Paint): HTMLCanvasElement {
  const [cv, g] = makeBuffer(w, H);
  const c = p.s, seed = spec.seed;
  const paper = p.era === 'modern' ? '#d8d4f0' : p.era === 'victorian' ? '#dcc89c' : '#ead6a4';
  rect(g, c(paper), 0, 0, w, H);
  for (let i = 0; i < w * 3; i++) rect(g, c(i % 3 ? '#dfc48c' : '#f4e6bc'), noise(seed, i) * w, noise(i, seed) * H, 1 + (i % 3), 1);
  // Ragged, darkened edges and a double rule.
  for (let x = 0; x < w; x++) {
    const a = 1 + Math.floor(noise(x >> 1, 3) * 3), b = 1 + Math.floor(noise(x >> 1, 4) * 3);
    rect(g, c('#6a4a2c'), x, 0, 1, a); rect(g, c('#c09c64'), x, a, 1, 2); rect(g, c('#6a4a2c'), x, H - b, 1, b); rect(g, c('#c09c64'), x, H - b - 2, 1, 2);
  }
  for (let y = 0; y < H; y++) {
    const a = 1 + Math.floor(noise(y >> 1, 5) * 3), b = 1 + Math.floor(noise(y >> 1, 6) * 3);
    rect(g, c('#6a4a2c'), 0, y, a, 1); rect(g, c('#6a4a2c'), w - b, y, b, 1);
  }
  // Doodled scenery, kept away from the route.
  const terrain = spec.route === 'beach' ? 'sea' : spec.route === 'mountain' ? 'peak' : 'tree';
  for (let i = 0; i < w / 9; i++) {
    const x = 8 + Math.floor(noise(seed + 3, i) * (w - 20)), y = 12 + Math.floor(noise(i, seed + 4) * 94);
    if (Math.abs(y - routeY((x - 11) / (w - 23), seed)) < 17) continue;
    const kind = i % 3 === 0 ? 'peak' : terrain;
    if (kind === 'peak') { peak(g, c(FADE), x, y + 6, 6, 7); peak(g, c(paper), x, y + 7, 4, 6); }
    else if (kind === 'sea') { for (let k = 0; k < 10; k++) rect(g, c('#5c88a0'), x + k, y + (k % 4 < 2 ? 0 : 1), 1, 1); }
    else { peak(g, c('#8a8a50'), x, y + 5, 3, 6); rect(g, c(INK), x, y + 5, 1, 2); }
  }
  // Compass rose.
  const cx = w - 13, cy = 14;
  peak(g, c(RED), cx, cy, 2, 7); for (let i = 0; i < 7; i++) rect(g, c(INK), cx - 2 + Math.floor(i / 3), cy + i, 5 - Math.floor(i / 3) * 2, 1);
  rect(g, c(INK), cx - 7, cy, 15, 1); drawText(g, 'N', cx - 1, cy - 13, c(INK));

  const points = spec.map ?? [];
  // The route: walked stretch solid, the rest dashed.
  const len = w - 23;
  for (let i = 0; i <= len; i++) {
    const t = i / len, x = 11 + i, y = routeY(t, seed), y2 = routeY((i + 1) / len, seed);
    const walked = t <= spec.progress;
    if (!walked && i % 5 > 2) continue;
    rect(g, c(walked ? RED : INK), x, Math.min(y, y2), walked ? 2 : 1, Math.abs(y2 - y) + (walked ? 2 : 1));
  }
  for (const pt of points) drawPoint(g, c, pt, routeX(pt.t, w), routeY(pt.t, seed), paper);

  // Labels: start, destination, next stop. Earlier ones win the space.
  const next = points.find((q) => !q.passed && q.kind !== 'start');
  const wanted: MapPoint[] = [];
  for (const q of [next, points.find((q) => q.kind === 'destination'), points.find((q) => q.kind === 'start')]) {
    if (q && !wanted.includes(q)) wanted.push(q);
  }
  const taken: [number, number, number, number][] = [[w - 22, 0, 22, 24]];
  // Labels keep off the waypoint icons, the marker and the caption.
  for (const q of points) taken.push([routeX(q.t, w) - 4, routeY(q.t, seed) - 5, 9, 10]);
  taken.push([routeX(spec.progress, w) - 4, routeY(spec.progress, seed) - 10, 9, 12]);
  if (spec.caption) taken.push([0, 0, textWidth(spec.caption) + 10, 14]);
  const max = Math.max(6, Math.floor((w - 10) / 4));
  for (const q of wanted) {
    const text = q.name.length > max ? q.name.slice(0, max - 2) + '..' : q.name;
    const tw = textWidth(text) + 4, px = routeX(q.t, w), py = routeY(q.t, seed);
    const x = Math.max(4, Math.min(w - tw - 4, px - (tw >> 1)));
    const below = q === next ? py < 62 : py > 62;
    const tries = below ? [py + 9, py - 20, py + 20, py - 31, py + 31] : [py - 20, py + 9, py - 31, py + 20, py + 31];
    const y = tries.find((ty) => ty >= 6 && ty <= H - 14 && !taken.some(([a, b, ww, hh]) => x < a + ww && x + tw > a && ty < b + hh && ty + 9 > b));
    if (y === undefined) continue;
    taken.push([x, y, tw, 9]);
    rect(g, c(INK), x - 1, y - 1, tw + 2, 9);
    rect(g, c(q === next ? '#fff4c8' : paper), x, y, tw, 7);
    drawText(g, text, x + 2, y + 1, c(q === next ? RED : INK));
  }
  return cv;
}

function drawPoint(g: Ctx, c: (hex: string) => string, pt: MapPoint, x: number, y: number, paper: string): void {
  const fill = c(pt.passed ? RED : paper), ink = c(INK);
  switch (pt.kind) {
    case 'town':
      peak(g, ink, x, y - 1, 5, 5); rect(g, ink, x - 4, y - 1, 9, 6); rect(g, fill, x - 3, y - 1, 7, 5); rect(g, ink, x - 1, y + 1, 2, 3);
      break;
    case 'boss':
      disc(g, ink, x, y, 5); disc(g, c(pt.passed ? '#7a6048' : '#c83830'), x, y, 4);
      rect(g, ink, x - 3, y - 7, 1, 3); rect(g, ink, x + 3, y - 7, 1, 3);
      rect(g, c('#fff0d0'), x - 2, y - 1, 1, 2); rect(g, c('#fff0d0'), x + 2, y - 1, 1, 2); rect(g, c('#fff0d0'), x - 1, y + 2, 3, 1);
      break;
    case 'obstacle':
      peak(g, ink, x, y + 4, 5, 8); peak(g, fill, x, y + 3, 3, 6);
      break;
    case 'destination':
      rect(g, ink, x - 6, y - 7, 13, 12); rect(g, c(pt.passed ? RED : '#5878a8'), x - 5, y - 6, 11, 10);
      for (let i = 0; i < 3; i++) { rect(g, c(paper), x - 3, y - 4 + i * 3, 4, 1); rect(g, c('#50c070'), x + 3, y - 4 + i * 3, 1, 1); }
      rect(g, ink, x, y - 12, 1, 5); rect(g, c(RED), x + 1, y - 12, 4, 3);
      break;
    default:
      disc(g, ink, x, y, 3); disc(g, fill, x, y, 2);
  }
}

export function drawMapMarker(g: Ctx, w: number, spec: SceneSpec, p: Paint, t: number): void {
  const x = routeX(spec.progress, w), y = routeY(spec.progress, spec.seed) - (Math.floor(t * 2.5) % 2);
  const c = p.e;
  g.globalAlpha = 0.25 + (Math.sin(t * 3) + 1) * 0.12; disc(g, c('#ffb020'), x, y, 8); g.globalAlpha = 1;
  // A tiny pilgrim standing on the spot.
  rect(g, c('#181018'), x - 3, y - 9, 7, 10);
  rect(g, c('#3f6aa0'), x - 2, y - 5, 5, 5); rect(g, c('#3f6aa0'), x - 1, y - 8, 3, 3);
  rect(g, c('#ffe890'), x - 1, y - 6, 1, 1); rect(g, c('#ffe890'), x + 1, y - 6, 1, 1);
}
