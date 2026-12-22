// The scene renderer: composes the picture into a small buffer and blits it up without smoothing.
import type { SceneRenderer, SceneSpec, SpriteBank, TimeOfDay, Weather } from '../core/types.ts';
import { blitLayer, GROUND, H, paintLayers, paintSky } from './backdrop.ts';
import type { Layers } from './backdrop.ts';
import { disc, drawSprite, makeBuffer, noise, peak, rect } from './draw.ts';
import type { Ctx } from './draw.ts';
import { drawText, textWidth } from './font.ts';
import { BOX, eraFixture, LANDMARKS } from './landmarks.ts';
import { drawMapMarker, paintMap } from './map.ts';
import { makePaint, mix } from './palette.ts';
import type { Paint } from './palette.ts';
import { drawCart, drawParty, partyWidth } from './party.ts';
import type { Pose } from './party.ts';
import { drawAurora, drawCelestial, drawClouds, drawWeather } from './weather.ts';

const FEET = 106;

interface Cache {
  w: number;
  p: Paint;
  sky: HTMLCanvasElement;
  layers: Layers | null;
  landmark: HTMLCanvasElement | null;
  map: HTMLCanvasElement | null;
  vignette: HTMLCanvasElement | null;
}

const specKey = (s: SceneSpec): string =>
  [s.kind, s.era, s.route, s.terrain, s.weather, s.time, s.mood, s.landmark, s.seed,
    s.kind === 'map' ? s.progress.toFixed(4) + (s.map ?? []).map((m) => m.name + m.t + +m.passed + m.kind).join(';') : ''].join('|');

/** Some kinds fix the hour or the sky, whatever the spec says. */
function lighting(s: SceneSpec): [TimeOfDay, Weather] {
  if (s.kind === 'memorial') return ['dusk', s.weather === 'aurora' || s.weather === 'storm' ? 'clear' : s.weather];
  if (s.kind === 'ending') {
    if (s.mood === 'dark') return ['night', 'aurora'];
    if (s.mood === 'festive') return ['night', 'clear'];
    if (s.mood === 'grim') return [s.time, s.weather];
    return ['dusk', 'clear'];
  }
  return [s.time, s.weather];
}

function paintVignette(w: number): HTMLCanvasElement {
  const [cv, g] = makeBuffer(w, H);
  g.fillStyle = '#04020a';
  for (let y = 0; y < H; y += 2) for (let x = 0; x < w; x += 2) {
    const dx = (x - w / 2) / (w / 2), dy = (y - H / 2) / (H / 2);
    const d = dx * dx + dy * dy;
    if (d <= 0.55) continue;
    g.globalAlpha = Math.min(0.8, Math.round((d - 0.55) * 6) * 0.11);
    g.fillRect(x, y, 2, 2);
  }
  return cv;
}

export function createSceneRenderer(canvas: HTMLCanvasElement, sprites: SpriteBank): SceneRenderer {
  const screen = canvas.getContext('2d')!;
  let w = 200;
  let [buffer, ctx] = makeBuffer(w, H);
  let spec: SceneSpec | null = null;
  let key = '';
  let cache: Cache | null = null;
  let frameId = 0;
  let running = false;
  let last = 0;
  /** Animation clock and distance walked, in seconds and ground pixels. */
  let clock = 0;
  let walked = 0;
  let sized = false;
  canvas.style.imageRendering = 'pixelated';
  canvas.style.objectFit = 'cover';
  canvas.style.objectPosition = '50% 100%';

  function build(s: SceneSpec): Cache {
    const [time, weather] = lighting(s);
    const p = makePaint(s, time, weather);
    const [sky, sg] = makeBuffer(w, H);
    paintSky(sg, w, p);
    const terrain = s.kind === 'title' ? 'plains' : s.terrain;
    let landmark: HTMLCanvasElement | null = null;
    const id = landmarkOf(s);
    if (id) {
      const [cv, g] = makeBuffer(BOX, BOX);
      LANDMARKS[id]?.build(g, p, s.seed);
      landmark = cv;
    }
    return {
      w, p, sky, landmark,
      layers: s.kind === 'map' || s.kind === 'title' ? null : paintLayers(terrain, s.seed, p),
      map: s.kind === 'map' ? paintMap(w, s, p) : null,
      vignette: s.mood === 'dark' ? paintVignette(w) : null,
    };
  }

  function landmarkOf(s: SceneSpec): SceneSpec['landmark'] {
    if (s.kind === 'memorial') return 'memorial';
    if (s.kind === 'ending') return s.mood === 'dark' ? 'monolith' : s.mood === 'grim' ? undefined : 'datacenter';
    if (s.kind === 'title') return 'datacenter';
    if (s.kind === 'trail' || s.kind === 'place') return s.landmark;
    return undefined;
  }

  const live = document.createElement('canvas');
  live.width = BOX + 40; live.height = BOX + 16;
  const lg = live.getContext('2d')!;

  /** The landmark with its moving parts, its base centred at (cx, base). Extra margin lets glows and smoke spill. */
  function drawLandmark(c: Cache, s: SceneSpec, cx: number, base: number, scale: number): void {
    const id = landmarkOf(s);
    if (!id || !c.landmark) return;
    lg.clearRect(0, 0, live.width, live.height);
    lg.save();
    lg.translate(20, 16);
    lg.drawImage(c.landmark, 0, 0);
    LANDMARKS[id]?.live?.(lg, c.p, clock, s.seed);
    lg.restore();
    ctx.drawImage(live, Math.round(cx - (20 + BOX / 2) * scale), Math.round(base - (16 + BOX) * scale), live.width * scale, live.height * scale);
  }

  function alive(s: SceneSpec): number {
    let n = 0;
    for (const m of s.party) if (m.alive) n++;
    return n;
  }

  /** The party, placed to fit left of `limit` where it can. */
  function party(c: Cache, s: SceneSpec, limit: number, pose: Pose, feet = FEET, cart = true): void {
    const n = alive(s);
    if (!n) return;
    let gap = 13;
    while (gap > 9 && partyWidth(n, gap, cart) > limit) gap--;
    const width = partyWidth(n, gap, cart);
    const x = Math.max(2, Math.min(Math.round(w * 0.1) + 2, limit - width));
    const lantern = pose !== 'bowed';
    // Nobody stands on open water.
    if (s.terrain === 'sea' && s.kind !== 'title') raft(c.p, x - 1, width + 4, feet);
    drawParty(ctx, c.p, s.party, { x, feet, t: clock, pose, cart, lantern, gap });
  }

  function backdrop(c: Cache, s: SceneSpec): void {
    const { p, layers } = c;
    ctx.drawImage(c.sky, 0, 0);
    if (p.weather === 'aurora') drawAurora(ctx, w, clock, p);
    drawCelestial(ctx, w, clock, s.seed, p);
    drawClouds(ctx, w, clock, s.seed, p);
    if (!layers) return;
    const offset = walked + (s.seed % 479);
    const sea = s.terrain === 'sea';
    blitLayer(ctx, layers.far, offset * layers.farRate, w);
    blitLayer(ctx, layers.near, offset * layers.nearRate + (sea ? clock * 5 : 0), w, sea ? Math.round(Math.sin(clock * 1.6)) : 0);
    blitLayer(ctx, layers.ground, offset + (sea ? clock * 9 : 0), w);
    if (s.terrain === 'sea' || s.terrain === 'beach') {
      for (let i = 0; i < w / 9; i++) {
        const k = Math.floor(clock * 2 + i * 0.6);
        if (noise(k, i) > 0.55) rect(ctx, p.e('#d8f4ff'), noise(i, k) * w, 71 + noise(k + 3, i) * 13, 2, 1);
      }
    }
    if (s.terrain === 'swamp') {
      ctx.globalAlpha = 0.2;
      for (let x = 0; x < w; x += 2) rect(ctx, p.e('#b8c8b0'), x, 82 + Math.sin((x + offset * 0.6 + clock * 5) * 0.06) * 3, 2, 8);
      ctx.globalAlpha = 1;
    }
  }

  /** A log raft under the travelling party at sea. */
  function raft(p: Paint, x: number, width: number, y: number): void {
    rect(ctx, p.c('#181018'), x - 1, y - 1, width + 2, 8);
    for (let i = 0; i < 3; i++) rect(ctx, p.c(i % 2 ? '#8a5a34' : '#a8764a'), x, y + i * 2, width, 2);
    for (let px = x + 8; px < x + width - 3; px += 19) rect(ctx, p.c('#d8c090'), px, y, 2, 6);
    for (let px = x - 3; px < x + width; px += 7) rect(ctx, p.c('#d8f4ff'), px + Math.floor(clock * 4) % 3, y + 7, 4, 1);
  }

  function walkingParty(c: Cache, s: SceneSpec, limit: number, pose: Pose): void {
    if (s.terrain !== 'sea') { party(c, s, limit, pose); return; }
    const n = alive(s);
    if (!n) return;
    const bob = Math.round(Math.sin(clock * 1.9));
    let gap = 13;
    while (gap > 9 && partyWidth(n, gap, true) > limit) gap--;
    const width = partyWidth(n, gap, true);
    const x = Math.max(2, Math.min(Math.round(w * 0.1) + 2, limit - width));
    raft(c.p, x - 1, width + 4, FEET + bob);
    drawParty(ctx, c.p, s.party, { x, feet: FEET + bob, t: clock, pose: 'stand', cart: true, lantern: true, gap });
  }

  function festoon(p: Paint, y: number, sag: number, from: number, to: number): void {
    const colours = ['#ff5060', '#ffd040', '#50e080', '#40c0ff', '#e070ff'];
    const span = 44;
    for (let x = from; x < to; x++) {
      const u = ((x - from) % span) / span;
      const yy = Math.round(y + Math.sin(u * Math.PI) * sag);
      rect(ctx, p.c('#201828'), x, yy, 1, 1);
      if ((x - from) % 7 === 3) {
        const i = Math.floor((x - from) / 7);
        const on = (i + Math.floor(clock * 2)) % 3 !== 0;
        const col = p.e(colours[i % colours.length]!);
        rect(ctx, on ? col : mix(col, '#201828', 0.5), x - 1, yy + 1, 2, 3);
        if (on) { ctx.globalAlpha = 0.2; disc(ctx, col, x, yy + 2, 3); ctx.globalAlpha = 1; }
      }
    }
  }

  function trailScene(c: Cache, s: SceneSpec): void {
    const place = s.kind === 'place';
    const scale = place && w >= 150 ? 2 : 1;
    let limit = w - 2;
    if (c.landmark) {
      const half = (BOX / 2) * scale;
      const cx = Math.round(Math.min(w - half - 2, Math.max(half + 2, w * (place ? (w < 150 ? 0.72 : 0.68) : 0.8))));
      const base = place ? 99 : 97;
      drawLandmark(c, s, cx, base, scale);
      const side = cx - half - 8 > 6 ? cx - half - 6 : cx + half + 4;
      eraFixture(ctx, c.p, side, base, clock);
      limit = Math.max(cx - half + (place ? 0 : 10), 64);
    }
    walkingParty(c, s, limit, s.moving && !place ? 'walk' : 'stand');
  }

  function bossScene(c: Cache, s: SceneSpec): void {
    const p = c.p;
    // A tense sky: darkened towards the top, a red pall around the boss.
    const cx = Math.max(48, Math.round(Math.min(w - 50, w * 0.72)));
    ctx.globalAlpha = 0.34; rect(ctx, '#14061c', 0, 0, w, GROUND);
    ctx.globalAlpha = 0.09;
    for (let r = 58; r > 24; r -= 8) disc(ctx, p.e('#ff3050'), cx, 52, r + Math.round(Math.sin(clock * 1.4) * 2));
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 14; i++) {
      const a = (clock * (0.06 + noise(i, 2) * 0.08) + noise(i, 1)) % 1;
      rect(ctx, p.e('#ff6a60'), cx - 50 + noise(i, 3) * 100, 96 - a * 90, 1, 2);
    }
    ctx.globalAlpha = 1;
    // Raised patch of ground.
    for (let i = 0; i < 12; i++) {
      const half = 40 + i * 2;
      rect(ctx, p.c(i < 2 ? '#8a7488' : i < 6 ? '#5c4c64' : '#453850'), cx - half, 92 + i, half * 2, 1);
    }
    for (let i = 0; i < 12; i++) rect(ctx, p.c('#2c2238'), cx - 40 + noise(s.seed, i) * 76, 95 + noise(i, s.seed) * 7, 4, 1);
    ctx.globalAlpha = 0.4; rect(ctx, '#000000', cx - 30, 92, 60, 3); ctx.globalAlpha = 1;
    const sprite = s.boss ? sprites.bosses?.[s.boss] : undefined;
    if (sprite) {
      const bob = Math.round(Math.sin(clock * 1.3) * 2);
      drawSprite(ctx, sprite, cx - sprite.w, 94 - sprite.h * 2 + bob, 2, false, p.e);
    }
    const tight = cx - 48 < partyWidth(alive(s), 9, false);
    party(c, s, Math.max(60, cx - 46), 'stand', tight ? 115 : FEET + 3, false);
  }

  function propScene(c: Cache, s: SceneSpec): void {
    const p = c.p;
    const cx = Math.max(32, Math.round(w * (w < 150 ? 0.6 : 0.55)));
    const bob = Math.round(Math.sin(clock * 1.8) * 2);
    const cy = 48 + bob;
    ctx.globalAlpha = 0.09;
    for (let r = 46; r >= 22; r -= 6) disc(ctx, p.e('#fff0b0'), cx, cy, r);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628 + clock * 0.25, r = 38 + Math.sin(clock * 2 + i * 2) * 4;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.9;
      rect(ctx, p.e('#fff4c0'), x, y - 1, 1, 3); rect(ctx, p.e('#fff4c0'), x - 1, y, 3, 1);
    }
    ctx.globalAlpha = 0.3; rect(ctx, '#000000', cx - 20 + bob, 96, 40 - bob * 2, 3); ctx.globalAlpha = 1;
    const sprite = s.prop ? sprites.props?.[s.prop] : undefined;
    if (sprite) drawSprite(ctx, sprite, cx - (sprite.w * 3) / 2, cy - (sprite.h * 3) / 2, 3, false, p.e);
    party(c, s, Math.max(70, cx - 24), 'stand', FEET + 2, w >= 170);
  }

  function memorialScene(c: Cache, s: SceneSpec): void {
    const scale = w >= 190 ? 2 : 1;
    const cx = Math.round(w - Math.max(26 * scale, w * 0.24));
    drawLandmark(c, s, cx, 100, scale);
    party(c, s, cx - 18 * scale, 'bowed', FEET + 1, w >= 170);
  }

  function titleScene(c: Cache, s: SceneSpec): void {
    const p = c.p;
    const hz = 76;
    const dx = Math.round(w * 0.68);
    // Distant ranges and the glow of the destination.
    ctx.globalAlpha = 0.1;
    for (let r = 44; r >= 16; r -= 7) disc(ctx, p.e('#8cf0ff'), dx, hz - 8, r + Math.round(Math.sin(clock) * 1.5));
    ctx.globalAlpha = 1;
    for (let i = -1; i < w / 34 + 1; i++) {
      const x = i * 34 + noise(s.seed, i) * 20;
      peak(ctx, mix(p.c('#4a4878'), p.horizon, 0.4), x, hz + 2, 24 + noise(i, 2) * 14, 10 + Math.floor(noise(i, s.seed) * 14));
    }
    for (let x = 0; x < w; x++) {
      const top = Math.round(hz + Math.sin(x * 0.035 + s.seed) * 2);
      rect(ctx, p.c('#2c4a48'), x, top, 1, H - top);
      const top2 = Math.round(94 + Math.sin(x * 0.028 + s.seed * 2) * 4);
      rect(ctx, p.c('#1c3234'), x, top2, 1, H - top2);
      rect(ctx, p.c('#3c6054'), x, top, 1, 1);
    }
    // The trail: wide in the foreground, winding to the datacenter's door.
    const sx = Math.round(w * 0.3);
    for (let y = H - 1; y > hz; y--) {
      const k = (H - y) / (H - hz);
      const x = sx + (dx - sx) * k + Math.sin(k * Math.PI * 2.5) * (1 - k) * w * 0.12;
      const half = Math.max(0.5, (1 - k) * (1 - k) * 15 + 0.6);
      rect(ctx, p.c('#c8a878'), x - half, y, half * 2, 1);
      rect(ctx, p.c('#e8d0a0'), x - half, y, 1, 1);
    }
    drawLandmark(c, s, dx, hz + 3, 1);
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(noise(s.seed + 5, i) * w);
      if (Math.abs(x - dx) < 34) continue;
      const h = 6 + Math.floor(noise(i, s.seed) * 10);
      peak(ctx, p.c('#162c2c'), x, 92, 3, h);
      rect(ctx, p.c('#162c2c'), x, 92, 1, 2);
    }
    party(c, s, Math.max(70, Math.round(w * 0.6)), 'silhouette', 113);
  }

  function endingScene(c: Cache, s: SceneSpec): void {
    const p = c.p;
    const n = alive(s);
    if (s.mood === 'grim') {
      // Nobody is coming back for the cart.
      const x = Math.round(w * 0.42);
      ctx.globalAlpha = 0.35; rect(ctx, '#000000', x - 3, FEET, 28, 3); ctx.globalAlpha = 1;
      drawCart(ctx, p, x, FEET + 1, 1);
      for (let i = 0; i < 12; i++) rect(ctx, p.c(['#ffe066', '#ff8fb0', '#f4f0e0'][i % 3]!), x - 30 + noise(s.seed, i) * 70 + Math.sin(clock * 0.6 + i), FEET - 2 + noise(i, s.seed) * 9, 3, 2);
      rect(ctx, p.c('#c09060'), x + 30, FEET + 3, 16, 1); rect(ctx, p.c('#c09060'), x - 22, FEET + 5, 14, 1);
      return;
    }
    if (s.mood === 'dark') {
      const scale = w >= 150 ? 2 : 1;
      const cx = Math.round(w - Math.max(24 * scale, w * 0.22));
      drawLandmark(c, s, cx, 99, scale);
      // Standing very still, in a row.
      let i = 0;
      const gap = w < 150 ? 10 : 14;
      drawParty(ctx, p, s.party, { x: Math.max(3, cx - 24 * scale - n * gap - 8), feet: FEET + 2, t: i, pose: 'stand', cart: false, lantern: false, gap });
      return;
    }
    const scale = w >= 150 ? 2 : 1;
    const cx = Math.round(w - Math.max(26 * scale, w * 0.27));
    drawLandmark(c, s, cx, 99, scale);
    eraFixture(ctx, p, Math.max(4, cx - 24 * scale - 10), 99, clock);
    if (s.mood === 'festive') {
      festoon(p, 6, 9, 0, w);
      festoon(p, scale === 2 ? 30 : 58, 6, cx - 24 * scale, cx + 24 * scale);
      for (let i = 0; i < w / 4; i++) {
        const y = (noise(i, 1) * 110 + clock * (10 + noise(i, 2) * 14)) % 110;
        rect(ctx, p.e(['#ff5060', '#ffd040', '#50e080', '#40c0ff'][i % 4]!), noise(i, 3) * w + Math.sin(clock * 2 + i) * 3, y, 2, 1);
      }
    }
    party(c, s, Math.max(70, cx - 20 * scale), s.mood === 'festive' ? 'cheer' : 'stand', FEET + 3, true);
  }

  function caption(p: Paint, s: SceneSpec): void {
    if (!s.caption) return;
    const max = Math.max(1, Math.floor((w - 10) / 4));
    const text = s.caption.length > max ? s.caption.slice(0, Math.max(1, max - 2)) + '..' : s.caption;
    const tw = textWidth(text) + 6;
    const right = s.kind === 'boss' || s.kind === 'memorial';
    const x = right ? w - tw - 2 : 2;
    // Keep clear of a party that stands low in a narrow box.
    const y = s.kind === 'boss' && w < 150 ? 2 : s.kind === 'map' ? 4 : H - 10;
    ctx.globalAlpha = 0.78; rect(ctx, '#0c0814', x, y, tw, 9); ctx.globalAlpha = 1;
    drawText(ctx, text, x + 3, y + 2, p.e('#fff0c8'));
  }

  function mood(c: Cache, s: SceneSpec): void {
    if (s.mood === 'festive' && s.kind !== 'ending' && s.kind !== 'map') festoon(c.p, 3, 7, 0, w);
    if (s.mood === 'dark' && c.vignette) ctx.drawImage(c.vignette, 0, 0);
  }

  function render(): void {
    const s = spec;
    if (!s) return;
    if (!cache || cache.w !== w) cache = build(s);
    const c = cache;
    ctx.globalAlpha = 1;
    if (c.map) {
      ctx.drawImage(c.map, 0, 0);
      drawMapMarker(ctx, w, s, c.p, clock);
    } else {
      backdrop(c, s);
      if (s.kind === 'boss') bossScene(c, s);
      else if (s.kind === 'prop') propScene(c, s);
      else if (s.kind === 'memorial') memorialScene(c, s);
      else if (s.kind === 'title') titleScene(c, s);
      else if (s.kind === 'ending') endingScene(c, s);
      else trailScene(c, s);
      drawWeather(ctx, buffer, w, clock, c.p);
    }
    mood(c, s);
    caption(c.p, s);
    screen.imageSmoothingEnabled = false;
    screen.drawImage(buffer, 0, 0, canvas.width, canvas.height);
  }

  function resize(): void {
    const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
    if (!cssW || !cssH) return;
    const dpr = window.devicePixelRatio || 1;
    const next = Math.max(96, Math.min(300, Math.round((H * cssW) / cssH)));
    if (next !== w) {
      w = next;
      [buffer, ctx] = makeBuffer(w, H);
    }
    // The largest integer multiple that fits the box; CSS covers any remainder without smoothing.
    const k = Math.max(1, Math.floor(Math.min((cssW * dpr) / w, (cssH * dpr) / H)));
    if (canvas.width !== w * k || canvas.height !== H * k) {
      canvas.width = w * k;
      canvas.height = H * k;
    }
    sized = true;
    render();
  }

  function frame(now: number): void {
    if (!running) return;
    frameId = requestAnimationFrame(frame);
    // Capped near 30 fps.
    if (now - last < 31) return;
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.033);
    last = now;
    if (document.hidden || !spec) return;
    if (!sized) resize();
    const speed = spec.mood === 'dark' ? 0.45 : 1;
    clock += dt * speed;
    if (spec.moving && (spec.kind === 'trail' || spec.kind === 'title')) walked += dt * speed * 16;
    render();
  }

  return {
    setScene(next: SceneSpec): void {
      const k = specKey(next);
      spec = next;
      if (k !== key) { key = k; cache = null; }
    },
    resize,
    start(): void {
      if (running) return;
      running = true;
      last = 0;
      resize();
      frameId = requestAnimationFrame(frame);
    },
    stop(): void {
      running = false;
      cancelAnimationFrame(frameId);
    },
  };
}
