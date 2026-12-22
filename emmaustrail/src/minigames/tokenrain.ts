// Foraging for free-tier tokens falling from a promotional cloud.
import type { MinigameContext, MinigameFactory } from '../core/types.ts';
import { makeRng } from '../core/rng.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, el, fitCanvas, makeShell, spriteCanvas } from './util.ts';
import type { Shell } from './util.ts';

const DURATION = 20;
const STUN = 0.7;

type Kind = 'token' | 'gold' | 'bolt' | 'fake';

/** x and y are fractions of the play area, so a resize changes nothing about the game. */
interface Drop { at: number; kind: Kind; x: number; y: number; vx: number; fall: number; phase: number; live: boolean }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; colour: string }
interface Pop { x: number; y: number; life: number; text: string; colour: string }

const CSS = `
.mg-hud{display:flex;justify-content:space-between;gap:8px;font-size:15px;font-weight:700;margin-top:4px}
.mg-small .mg-hud{font-size:12px;margin-top:2px}
.mg-small .mg-bar{margin-top:2px}
.mg-main canvas{position:absolute;left:0;top:0;border:1px solid var(--border);border-radius:8px;background:var(--panel);cursor:ew-resize}
`;

/** The whole shower, decided by the seed before it starts. */
function forecast(rng: Rng, difficulty: number): Drop[] {
  const fall = 3 - 1.4 * difficulty;
  const gap = 0.52 - 0.16 * difficulty;
  const count = Math.floor((DURATION - fall - 0.4) / gap);
  const hazards = Math.round(count * (0.16 + 0.28 * difficulty));
  const gold = Math.max(2, Math.round(count * 0.09));
  const deck: Kind[] = [];
  for (let i = 0; i < count; i++) {
    deck.push(i < hazards ? (i % 2 ? 'fake' : 'bolt') : i < hazards + gold ? 'gold' : 'token');
  }
  let x = 0.5;
  return rng.shuffle(deck).map((kind, i) => {
    // Each drop lands within reach of the one before it.
    x += rng.range(-0.42, 0.42);
    if (x < 0.06) x = 0.12 - x;
    if (x > 0.94) x = 1.88 - x;
    return {
      at: 0.3 + i * gap, kind, x: clamp(x, 0.06, 0.94), y: 0,
      vx: rng.range(-0.12, 0.12) * difficulty,
      fall: kind === 'gold' ? fall / 1.35 : fall * rng.range(0.9, 1.05),
      phase: rng.range(0, Math.PI * 2), live: true,
    };
  });
}

export const tokenrain: MinigameFactory = (ctx: MinigameContext) => {
  const difficulty = clamp(ctx.request.difficulty, 0, 1);
  const rng = makeRng(ctx.request.seed);
  const drops = forecast(rng, difficulty);
  const goodValue = drops.reduce((s, d) => s + (d.kind === 'token' ? 1 : d.kind === 'gold' ? 3 : 0), 0);
  const target = Math.max(1, Math.round(goodValue * 0.6));
  // Visual effects use their own stream so they cannot disturb the layout.
  const fx = makeRng(ctx.request.seed ^ 0x5eed);

  let time = 0;
  let count = 0;
  let stun = 0;
  let shake = 0;
  let over = false;
  let px = 0.5;
  let aim: number | null = null;
  const held = new Set<string>();
  let sparks: Spark[] = [];
  let pops: Pop[] = [];
  let w = 1;
  let h = 1;
  let u = 1;

  const shell: Shell = makeShell(ctx, CSS, () => layout());
  const { top, main, bottom, root } = shell;
  bottom.remove();
  root.style.gridTemplateRows = 'auto minmax(0,1fr)';
  root.style.gridTemplateAreas = '"top" "main"';

  const hud = el('div', 'mg-hud');
  const tally = el('span', '', 'Tokens: 0');
  const clock = el('span', '', `${DURATION}s`);
  hud.append(tally, clock);
  const bar = el('div', 'mg-bar');
  const fill = el('i', '');
  bar.append(fill);
  top.append(hud, bar);

  const canvas = el('canvas', '');
  canvas.setAttribute('aria-label', 'A promotional cloud raining tokens. Move the pilgrim with the pointer or arrow keys.');
  main.append(canvas);
  let g = canvas.getContext('2d')!;

  const tokenArt = spriteCanvas(ctx.sprites.props.tokens);
  const errorArt = spriteCanvas(ctx.sprites.props.error);
  const recolour = (colour: string, alpha: number): HTMLCanvasElement | null => {
    const art = spriteCanvas(ctx.sprites.props.tokens);
    if (!art) return null;
    const a = art.getContext('2d')!;
    a.globalCompositeOperation = 'source-atop';
    a.globalAlpha = alpha;
    a.fillStyle = colour;
    a.fillRect(0, 0, art.width, art.height);
    return art;
  };
  const goldArt = recolour('#ffd23f', 0.72);
  const fakeArt = recolour('#a04dff', 0.6);

  function layout(): void {
    if (shell.dead()) return;
    root.classList.toggle('mg-small', ctx.host.clientWidth < 360 || ctx.host.clientHeight < 420);
    w = Math.max(1, main.clientWidth);
    h = Math.max(1, main.clientHeight);
    u = clamp(Math.min(w / 390, h / 420), 0.5, 1.5);
    g = fitCanvas(canvas, w, h);
    draw();
  }

  /** Where the rim of the bowl is. */
  const bowlY = (): number => h - 62 * u;
  const cloudY = (): number => 26 * u;

  function burst(x: number, y: number, colour: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = fx.range(0, Math.PI * 2);
      const v = fx.range(50, 150) * u;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * u, life: fx.range(0.25, 0.55), colour });
    }
  }

  function pop(x: number, y: number, text: string, colour: string): void {
    pops.push({ x, y, text, colour, life: 1 });
  }

  function caught(d: Drop, x: number, y: number): void {
    if (d.kind === 'token' || d.kind === 'gold') {
      const n = d.kind === 'gold' ? 3 : 1;
      count += n;
      burst(x, y, d.kind === 'gold' ? '#ffd23f' : ctx.theme.good, d.kind === 'gold' ? 18 : 8);
      pop(x, y, `+${n}`, ctx.theme.good);
      ctx.audio.sfx('coin');
    } else if (d.kind === 'fake') {
      count = Math.max(0, count - 2);
      burst(x, y, '#a04dff', 12);
      pop(x, y - 14 * u, 'it looked real', '#c48bff');
      ctx.audio.sfx('miss');
    } else {
      count = Math.max(0, count - 2);
      stun = STUN;
      shake = 0.4;
      burst(x, y, ctx.theme.bad, 14);
      pop(x, y - 14 * u, '429 slow down -2', ctx.theme.bad);
      ctx.audio.sfx('hit');
    }
    tally.textContent = `Tokens: ${count}`;
  }

  function step(dt: number): void {
    shake = Math.max(0, shake - dt);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * u * dt; s.life -= dt; }
    sparks = sparks.filter((s) => s.life > 0);
    for (const p of pops) { p.y -= 34 * u * dt; p.life -= dt; }
    pops = pops.filter((p) => p.life > 0);
    if (over) return;

    time += dt;
    const wasStunned = stun > 0;
    stun = Math.max(0, stun - dt);
    if (!wasStunned) {
      const dir = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      if (dir !== 0) px += dir * 0.95 * dt;
      else if (aim !== null) px += clamp(aim - px, -1.7 * dt, 1.7 * dt);
      px = clamp(px, 0.04, 0.96);
    }

    const rim = bowlY();
    const top0 = cloudY();
    for (const d of drops) {
      if (!d.live || d.at > time) continue;
      const before = top0 + d.y * (rim - top0);
      d.y += dt / d.fall;
      d.x += d.vx * dt;
      if (d.x < 0.04 || d.x > 0.96) { d.vx = -d.vx; d.x = clamp(d.x, 0.04, 0.96); }
      const y = top0 + d.y * (rim - top0);
      const x = d.x * w;
      // Caught while passing the rim, or just below it.
      if (y >= rim - 8 * u && before <= rim + 14 * u && Math.abs(x - px * w) <= 40 * u) {
        d.live = false;
        caught(d, x, rim);
      } else if (y > h + 24 * u) {
        d.live = false;
      }
    }

    const left = Math.max(0, DURATION - time);
    fill.style.transform = `scaleX(${left / DURATION})`;
    clock.textContent = `${Math.ceil(left)}s`;
    if (left <= 0) {
      over = true;
      const score = clamp(count / target, 0, 1);
      const success = score >= 0.4;
      ctx.audio.sfx(success ? 'win' : 'lose');
      shell.finish({ score, success });
    }
  }

  function drawItem(d: Drop, x: number, y: number): void {
    const size = 34 * u;
    g.save();
    g.translate(x, y);
    if (d.kind === 'bolt') {
      if (errorArt) {
        g.drawImage(errorArt, -size / 2, -size / 2, size, size);
      } else {
        g.fillStyle = ctx.theme.bad;
        g.beginPath();
        for (const [i, [bx, by]] of ([[0.1, -0.6], [-0.35, 0.1], [-0.02, 0.1], [-0.15, 0.6], [0.38, -0.12], [0.05, -0.12]] as const).entries()) {
          if (i) g.lineTo(bx * size, by * size);
          else g.moveTo(bx * size, by * size);
        }
        g.fill();
      }
      g.font = `700 ${Math.max(10, 13 * u)}px ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const tw = g.measureText('429').width + 6;
      g.fillStyle = ctx.theme.bad;
      g.fillRect(-tw / 2, size * 0.34, tw, 15 * u);
      g.fillStyle = '#fff';
      g.fillText('429', 0, size * 0.34 + 8 * u);
      g.restore();
      return;
    }
    if (d.kind === 'gold') {
      g.fillStyle = '#ffd23f';
      g.globalAlpha = 0.28;
      g.beginPath();
      g.arc(0, 0, size * (0.68 + 0.08 * Math.sin(time * 9 + d.phase)), 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    const art = d.kind === 'gold' ? goldArt : tokenArt;
    const coin = (colour: string): void => {
      g.fillStyle = colour;
      g.beginPath();
      g.arc(0, 0, size * 0.4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#0006';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#3a2a00';
      g.font = `700 ${16 * u}px ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('T', 0, 1);
    };
    if (art) g.drawImage(art, -size / 2, -size / 2, size, size);
    else coin(d.kind === 'gold' ? '#ffd23f' : '#d9a441');
    if (d.kind === 'fake') {
      // Almost the real thing: the purple comes and goes.
      g.globalAlpha = 0.55 + 0.45 * Math.sin(time * 7 + d.phase);
      if (fakeArt) g.drawImage(fakeArt, -size / 2, -size / 2, size, size);
      else coin('#a86ae0');
      g.fillStyle = '#e4c6ff';
      const a = time * 4 + d.phase;
      g.fillRect(Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.45, 3 * u, 3 * u);
    }
    g.restore();
  }

  function drawCloud(): void {
    const unit = 34 * u;
    const layers = [
      { colour: ctx.theme.dim, alpha: 0.35, y: cloudY() - 10 * u, r: 0.75, speed: 8, shift: 0.3 },
      { colour: ctx.theme.ink, alpha: 0.85, y: cloudY() - 6 * u, r: 0.62, speed: 18, shift: 0 },
    ];
    for (const c of layers) {
      g.fillStyle = c.colour;
      g.globalAlpha = c.alpha;
      const span = unit * 1.1;
      const slide = (time * c.speed * u + c.shift * span + (0.5 - px) * c.speed * 2) % (span * 3);
      g.beginPath();
      for (let i = -4; i * span < w + span * 4; i++) {
        const cx = i * span + slide;
        const r = unit * c.r * (1 + 0.3 * (((i % 3) + 3) % 3 === 1 ? 1 : 0));
        g.moveTo(cx + r, c.y);
        g.arc(cx, c.y, r, 0, Math.PI * 2);
      }
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = ctx.theme.bg;
    g.font = `700 ${11 * u}px ui-monospace, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('FREE TIER *', w / 2, Math.max(9, cloudY() - 8 * u));
  }

  /** A small hooded robot holding up a bowl. */
  function drawPilgrim(): void {
    g.save();
    g.translate(px * w + (stun > 0 ? Math.sin(time * 50) * 3 * u : 0), h - 4);
    g.scale(u, u);
    const path = (colour: string, pts: [number, number][]): void => {
      g.fillStyle = colour;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    };
    const box = (colour: string, x: number, y: number, bw: number, bh: number): void => { g.fillStyle = colour; g.fillRect(x, y, bw, bh); };
    box('#5c6672', -12, -6, 9, 6);
    box('#5c6672', 3, -6, 9, 6);
    path('#8a5a3b', [[-17, -5], [-11, -30], [11, -30], [17, -5]]);
    box('#d9b36c', -12, -19, 24, 3);
    // Hood and face.
    path('#8a5a3b', [[-15, -27], [-13, -44], [0, -52], [13, -44], [15, -27]]);
    box('#b8c4d0', -9, -43, 18, 15);
    const eye = stun > 0 ? ctx.theme.bad : '#2ad4d4';
    box(eye, -6, -39, 4, stun > 0 ? 2 : 5);
    box(eye, 2, -39, 4, stun > 0 ? 2 : 5);
    box('#5c6672', -4, -32, 8, 2);
    // Arms reaching past the hood to the bowl.
    g.strokeStyle = '#b8c4d0';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-12, -24); g.lineTo(-24, -36); g.lineTo(-20, -52);
    g.moveTo(12, -24); g.lineTo(24, -36); g.lineTo(20, -52);
    g.stroke();
    path('#c98b4a', [[-31, -58], [31, -58], [22, -48], [-22, -48]]);
    box('#f0c080', -31, -60, 62, 3);
    g.restore();
  }

  function draw(): void {
    g.save();
    g.clearRect(0, 0, w, h);
    if (shake > 0) g.translate(fx.range(-1, 1) * shake * 16, fx.range(-1, 1) * shake * 16);
    const rim = bowlY();
    const top0 = cloudY();
    for (const d of drops) if (d.live && d.at <= time) drawItem(d, d.x * w, top0 + d.y * (rim - top0));
    drawCloud();
    g.fillStyle = ctx.theme.border;
    g.fillRect(-20, h - 4, w + 40, 24);
    drawPilgrim();
    for (const s of sparks) {
      g.globalAlpha = clamp(s.life * 3, 0, 1);
      g.fillStyle = s.colour;
      g.fillRect(s.x - 2 * u, s.y - 2 * u, 4 * u, 4 * u);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.max(12, 16 * u)}px ui-monospace, monospace`;
    g.lineWidth = 4;
    g.strokeStyle = ctx.theme.bg;
    for (const p of pops) {
      g.globalAlpha = clamp(p.life * 2, 0, 1);
      const half = g.measureText(p.text).width / 2 + 4;
      const x = clamp(p.x, half, Math.max(half, w - half));
      g.strokeText(p.text, x, p.y);
      g.fillStyle = p.colour;
      g.fillText(p.text, x, p.y);
    }
    g.globalAlpha = 1;
    if (over) {
      const tail = count >= target ? 'Finance is suspicious.' : count >= target * 0.4 ? 'It will have to do.' : 'The cloud sends its regards.';
      const lines = [`Foraged ${count} ${count === 1 ? 'token' : 'tokens'}`, tail];
      const bh = 78 * u + 10;
      g.globalAlpha = 0.92;
      g.fillStyle = ctx.theme.bg;
      g.fillRect(8, h * 0.45 - bh / 2, w - 16, bh);
      g.globalAlpha = 1;
      g.fillStyle = ctx.theme.accent;
      g.font = `700 ${Math.max(16, 24 * u)}px ui-monospace, monospace`;
      g.fillText(lines[0]!, w / 2, h * 0.45 - bh * 0.17, w - 28);
      g.fillStyle = ctx.theme.ink;
      g.font = `${Math.max(11, 14 * u)}px ui-monospace, monospace`;
      g.fillText(lines[1]!, w / 2, h * 0.45 + bh * 0.24, w - 28);
    }
    g.restore();
  }

  const point = (e: PointerEvent): void => {
    const r = canvas.getBoundingClientRect();
    if (r.width > 0) aim = clamp((e.clientX - r.left) / r.width, 0, 1);
  };
  shell.on<PointerEvent>(root, 'pointerdown', (e) => {
    point(e);
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
  });
  shell.on<PointerEvent>(root, 'pointermove', point);

  const KEYS: Record<string, string> = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
  shell.on<KeyboardEvent>(window, 'keydown', (e) => {
    const dir = KEYS[e.key];
    if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    held.add(dir);
    aim = null;
  }, true);
  shell.on<KeyboardEvent>(window, 'keyup', (e) => { const dir = KEYS[e.key]; if (dir) held.delete(dir); }, true);
  shell.on(window, 'blur', () => held.clear());

  shell.frame((dt) => { step(dt); draw(); });
  layout();
  return { destroy: () => shell.destroy() };
};
