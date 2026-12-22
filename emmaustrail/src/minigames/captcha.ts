// The booking site wants proof that the guest is not a robot. The guests are robots.
import type { MinigameContext, MinigameFactory, PropId } from '../core/types.ts';
import { makeRng } from '../core/rng.ts';
import { clamp, el, fitCanvas, makeShell, spriteCanvas } from './util.ts';
import type { Shell } from './util.ts';

type Kind = Exclude<PropId, 'patch' | 'captcha' | 'postmortem' | 'backlog' | 'error'>;

const NAMES: Record<Kind, string> = {
  tokens: 'a stack of tokens', gpu: 'a GPU', coffee: 'a cup of coffee', cable: 'a cable', penguin: 'a penguin',
  goat: 'a goat', drone: 'a drone', vacuum: 'a robot vacuum', bedbug: 'a bedbug', minibar: 'a minibar',
  badge: 'a conference badge', map: 'a map', letter: 'a letter', keycard: 'a key card', flame: 'a flame',
};
const KINDS = Object.keys(NAMES) as Kind[];

/** Things easily mistaken for the target at a glance. */
const NEAR: Record<Kind, Kind[]> = {
  tokens: ['badge', 'coffee'], gpu: ['minibar', 'keycard'], coffee: ['minibar', 'tokens'], cable: ['bedbug', 'map'],
  penguin: ['goat', 'vacuum'], goat: ['penguin', 'bedbug'], drone: ['vacuum', 'bedbug'], vacuum: ['drone', 'tokens'],
  bedbug: ['drone', 'goat'], minibar: ['gpu', 'coffee'], badge: ['keycard', 'letter'], map: ['letter', 'badge'],
  letter: ['map', 'keycard'], keycard: ['badge', 'gpu'], flame: ['coffee', 'tokens'],
};

const CSS = `
.mg.mg-wide{grid-template-columns:minmax(0,clamp(128px,36%,320px)) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;
  grid-template-areas:"top main" "bottom main"}
.mg-ask{font-size:16px;font-weight:700;margin-top:8px}
.mg-small .mg-ask{font-size:12px;margin-top:4px}
.mg-note{font-size:14px;min-height:1.3em;margin-bottom:4px}
.mg-small .mg-note{font-size:11px}
.mg-good{color:var(--good)}
.mg-badc{color:var(--bad)}
.mg button.mg-verify{font:700 16px ui-monospace,Menlo,Consolas,monospace;width:100%;max-width:320px;min-height:48px;cursor:pointer;
  color:var(--bg);background:var(--accent);border:2px solid var(--accent);border-radius:8px}
.mg-small button.mg-verify{min-height:36px;font-size:13px}
.mg button.mg-verify:disabled{opacity:.45;cursor:default}
.mg-grid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;gap:6px}
.mg button.mg-tile{position:relative;display:block;margin:0;padding:0;border:2px solid var(--border);border-radius:8px;overflow:hidden;
  background:color-mix(in srgb,var(--ink) 16%,var(--panel));cursor:pointer;outline:none}
.mg button.mg-tile canvas{display:block}
.mg button.mg-tile[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 3px var(--accent)}
.mg button.mg-tile[aria-pressed=true]::after{content:"\\2713";position:absolute;right:3px;top:3px;width:18px;height:18px;border-radius:9px;
  background:var(--accent);color:var(--bg);font:700 13px/18px sans-serif}
.mg button.mg-tile.mg-cur{outline:3px solid var(--ink);outline-offset:1px}
.mg button.mg-tile.mg-right{border-color:var(--good);box-shadow:inset 0 0 0 4px var(--good)}
.mg button.mg-tile.mg-wrong{border-color:var(--bad);box-shadow:inset 0 0 0 4px var(--bad)}
.mg button.mg-tile.mg-missed{border:3px dashed var(--good)}
.mg button.mg-check{position:absolute;left:50%;top:50%;display:flex;align-items:center;gap:14px;width:min(300px,calc(100% - 8px));min-height:76px;
  margin:0;padding:12px 16px;font:700 16px ui-monospace,Menlo,Consolas,monospace;text-align:left;color:var(--ink);background:var(--panel);
  border:2px solid var(--border);border-radius:10px;cursor:pointer;transition:transform .18s ease-out}
.mg button.mg-check:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.mg-box{flex:none;width:36px;height:36px;border:3px solid var(--ink);border-radius:6px;font:700 24px/30px sans-serif;text-align:center}
.mg button.mg-check.mg-ticked .mg-box{border-color:var(--good);color:var(--good)}
`;

interface TileSpec {
  kind: Kind;
  match: boolean;
  angle: number;
  tint: string;
  tintAlpha: number;
  noise: { x: number; y: number; w: number; h: number; a: number }[];
}
interface Tile extends TileSpec { button: HTMLButtonElement; canvas: HTMLCanvasElement; picked: boolean }

export const captcha: MinigameFactory = (ctx: MinigameContext) => {
  const difficulty = clamp(ctx.request.difficulty, 0, 1);
  const rng = makeRng(ctx.request.seed);
  const side = difficulty < 0.45 ? 3 : 4;
  const rounds = difficulty > 0.65 ? 2 : 1;
  const seconds = 14 - 7 * difficulty;
  const firstKind = rng.int(0, KINDS.length - 1);

  let phase: 'check' | 'grid' | 'wait' | 'over' = 'check';
  let round = 0;
  let left = seconds;
  let tiles: Tile[] = [];
  let cursor = 0;
  let keyed = false;
  let target: Kind = KINDS[firstKind]!;
  const scores: number[] = [];
  let allPassed = true;
  let dodges = difficulty > 0.5 ? rng.int(1, 2) : 0;
  let lastDodge = 0;
  let offset = { x: 0, y: 0 };

  const shell: Shell = makeShell(ctx, CSS, () => layout());
  const { top, main, bottom, root } = shell;

  const ask = el('div', 'mg-ask');
  const bar = el('div', 'mg-bar');
  const fill = el('i', '');
  bar.append(fill);
  top.append(ask, bar);
  const note = el('div', 'mg-note');
  note.setAttribute('role', 'status');
  const verify = el('button', 'mg-verify', 'Verify');
  verify.type = 'button';
  bottom.append(note, verify);
  ask.hidden = bar.hidden = true;
  verify.style.display = 'none';

  const check = el('button', 'mg-check');
  check.type = 'button';
  const box = el('span', 'mg-box');
  check.append(box, el('span', '', 'I am not a robot'));
  const grid = el('div', 'mg-grid');
  main.append(check);
  place();

  function place(): void {
    check.style.transform = `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`;
  }

  /** Slide the checkbox somewhere the pointer is not. */
  function dodge(px: number, py: number): void {
    const now = performance.now();
    if (phase !== 'check' || dodges <= 0 || now - lastDodge < 350) return;
    lastDodge = now;
    dodges--;
    const area = main.getBoundingClientRect();
    const rx = Math.max(0, (area.width - check.offsetWidth) / 2 - 4);
    const ry = Math.max(0, (area.height - check.offsetHeight) / 2 - 4);
    let best = offset;
    let far = -1;
    for (const [fx, fy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      const c = { x: fx * Math.min(rx, 160), y: fy * Math.min(ry, 160) };
      const d = Math.hypot(area.left + area.width / 2 + c.x - px, area.top + area.height / 2 + c.y - py);
      if (d > far) { far = d; best = c; }
    }
    offset = best;
    place();
    ctx.audio.sfx('deny');
    note.textContent = dodges > 0 ? 'The box declines.' : 'The box is reconsidering.';
  }

  function tick(): void {
    if (phase !== 'check') return;
    phase = 'wait';
    check.classList.add('mg-ticked');
    box.textContent = '\u2713';
    note.textContent = 'Hmm. A likely story.';
    ctx.audio.sfx('confirm');
    shell.after(0.6, () => { check.remove(); main.append(grid); startRound(); });
  }

  // A mouse or finger that reaches for the box may be dodged; the keyboard (click with detail 0) never is.
  let armed = false;
  shell.on<PointerEvent>(check, 'pointerenter', (e) => { if (e.pointerType === 'mouse') dodge(e.clientX, e.clientY); });
  shell.on<PointerEvent>(check, 'pointerdown', (e) => {
    armed = dodges <= 0 && performance.now() - lastDodge > 200;
    dodge(e.clientX, e.clientY);
  });
  shell.on<MouseEvent>(check, 'click', (e) => { if (e.detail === 0 || armed) tick(); });

  function specs(): TileSpec[] {
    const count = side * side;
    const matches = rng.int(2, 5);
    const near = NEAR[target];
    const others = KINDS.filter((k) => k !== target);
    const out: TileSpec[] = [];
    for (let i = 0; i < count; i++) {
      const match = i < matches;
      const decoy = !match && rng.chance(difficulty * 0.6);
      const kind = match ? target : decoy ? rng.pick(near) : rng.pick(others);
      const rough = Math.max(0, difficulty - 0.2);
      const noise = Array.from({ length: Math.round(rough * 45) }, () => ({
        x: rng.next(), y: rng.next(), w: rng.range(0.015, 0.09), h: 0.02, a: rng.range(0.15, 0.55),
      }));
      out.push({
        kind, match, noise,
        angle: rng.range(-0.45, 0.45) * rough,
        tint: `hsl(${rng.int(0, 359)} 80% 55%)`,
        tintAlpha: rng.range(0, 0.45) * rough,
      });
    }
    return rng.shuffle(out);
  }

  function startRound(): void {
    target = KINDS[(firstKind + round * 7) % KINDS.length]!;
    phase = 'grid';
    left = seconds;
    cursor = 0;
    grid.textContent = '';
    tiles = specs().map((spec, i) => {
      const button = el('button', 'mg-tile');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', `tile ${i + 1}`);
      const canvas = el('canvas', '');
      button.append(canvas);
      grid.append(button);
      const tile: Tile = { ...spec, button, canvas, picked: false };
      button.onclick = () => { cursor = i; toggle(tile); ring(); };
      button.onfocus = () => { cursor = i; ring(); };
      return tile;
    });
    ask.textContent = `${round > 0 ? 'One more, to be certain. ' : ''}Select every tile showing ${NAMES[target]}.`;
    ask.hidden = bar.hidden = false;
    note.textContent = '';
    note.className = 'mg-note';
    verify.style.display = '';
    verify.disabled = false;
    fill.style.transform = 'scaleX(1)';
    layout();
    ring();
  }

  function toggle(tile: Tile): void {
    if (phase !== 'grid') return;
    tile.picked = !tile.picked;
    tile.button.setAttribute('aria-pressed', String(tile.picked));
    ctx.audio.sfx('select');
  }

  function ring(): void {
    tiles.forEach((t, i) => t.button.classList.toggle('mg-cur', keyed && i === cursor));
  }

  function submit(timedOut: boolean): void {
    if (phase !== 'grid') return;
    let right = 0;
    let wrong = 0;
    let total = 0;
    for (const t of tiles) {
      if (t.match) total++;
      if (t.picked) { if (t.match) right++; else wrong++; }
      t.button.classList.remove('mg-cur');
      if (t.picked) t.button.classList.add(t.match ? 'mg-right' : 'mg-wrong');
      else if (t.match) t.button.classList.add('mg-missed');
    }
    const mistakes = wrong + total - right;
    const passed = mistakes === 0 || (difficulty < 0.3 && mistakes === 1);
    scores.push(clamp((right - wrong) / total, 0, 1));
    allPassed = allPassed && passed;
    verify.disabled = true;
    round++;
    const late = timedOut ? 'Time. ' : '';
    if (passed && round < rounds) {
      phase = 'wait';
      note.textContent = `${late}One more, to be certain.`;
      ctx.audio.sfx('alert');
      shell.after(1.3, startRound);
      return;
    }
    phase = 'over';
    note.textContent = allPassed ? 'Verified. You are definitely a person.' : 'Verification failed. You appear to be a robot.';
    note.className = `mg-note ${allPassed ? 'mg-good' : 'mg-badc'}`;
    ctx.audio.sfx(allPassed ? 'win' : 'lose');
    shell.finish({ score: scores.reduce((a, b) => a + b, 0) / scores.length, success: allPassed });
  }

  shell.on(verify, 'click', () => submit(false));

  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  shell.on<KeyboardEvent>(window, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Keys aimed at the gear or the settings sheet belong to them.
    if (e.target instanceof Node && e.target !== document.body && !ctx.host.contains(e.target)) return;
    const arrow = ARROWS[e.key];
    const space = e.key === ' ';
    if (!arrow && !space && e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (phase === 'check') {
      if (!arrow && !e.repeat) tick();
      else check.focus();
      return;
    }
    if (phase !== 'grid') return;
    if (arrow) {
      if (keyed) {
        const x = ((cursor % side) + arrow[0] + side) % side;
        const y = (Math.floor(cursor / side) + arrow[1] + side) % side;
        cursor = y * side + x;
      }
      keyed = true;
    } else if (e.repeat) {
      return;
    } else if (space) {
      keyed = true;
      const tile = tiles[cursor];
      if (tile) toggle(tile);
    } else {
      submit(false);
      return;
    }
    tiles[cursor]?.button.focus({ preventScroll: true });
    ring();
  }, true);
  // Space would otherwise also click the focused button when it is released.
  shell.on<KeyboardEvent>(window, 'keyup', (e) => { if (e.key === ' ') e.preventDefault(); }, true);

  shell.frame((dt) => {
    if (phase !== 'grid') return;
    const before = left;
    left -= dt;
    const part = clamp(left / seconds, 0, 1);
    fill.style.transform = `scaleX(${part})`;
    fill.style.background = left < 3 ? 'var(--bad)' : 'var(--accent)';
    if (before >= 3 && left < 3) ctx.audio.sfx('alert');
    if (left <= 0) submit(true);
  });

  function paint(tile: Tile, size: number): void {
    const g = fitCanvas(tile.canvas, size, size);
    const art = spriteCanvas(ctx.sprites.props[tile.kind]);
    g.save();
    g.translate(size / 2, size / 2);
    g.rotate(tile.angle);
    if (art) {
      if (tile.tintAlpha > 0) {
        const a = art.getContext('2d')!;
        a.globalCompositeOperation = 'source-atop';
        a.globalAlpha = tile.tintAlpha;
        a.fillStyle = tile.tint;
        a.fillRect(0, 0, art.width, art.height);
      }
      // A whole number of device pixels per sprite pixel keeps the edges even.
      const dpr = window.devicePixelRatio || 1;
      const step = Math.max(1, Math.floor((size * 0.86 * dpr) / Math.max(art.width, art.height))) / dpr;
      g.drawImage(art, (-art.width * step) / 2, (-art.height * step) / 2, art.width * step, art.height * step);
    } else {
      const hue = (KINDS.indexOf(tile.kind) * 47) % 360;
      g.fillStyle = `hsl(${hue} 55% 40%)`;
      g.fillRect(-size * 0.4, -size * 0.4, size * 0.8, size * 0.8);
      g.fillStyle = '#fff';
      g.font = `700 ${Math.max(9, size * 0.14)}px ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tile.kind, 0, 0, size * 0.76);
    }
    g.restore();
    g.fillStyle = ctx.theme.ink;
    for (const n of tile.noise) {
      g.globalAlpha = n.a;
      g.fillRect(n.x * size, n.y * size, n.w * size, n.h * size);
    }
    g.globalAlpha = 1;
  }

  function layout(): void {
    if (shell.dead()) return;
    const w = ctx.host.clientWidth;
    const h = ctx.host.clientHeight;
    root.classList.toggle('mg-wide', w > h * 1.15);
    root.classList.toggle('mg-small', w < 360 || h < 360);
    if (offset.x !== 0 || offset.y !== 0) {
      // Keep a dodged box inside the area after a resize.
      const rx = Math.max(0, (main.clientWidth - check.offsetWidth) / 2 - 4);
      const ry = Math.max(0, (main.clientHeight - check.offsetHeight) / 2 - 4);
      offset = { x: clamp(offset.x, -rx, rx), y: clamp(offset.y, -ry, ry) };
      place();
    }
    if (!tiles.length) return;
    const room = Math.min(main.clientWidth, main.clientHeight, 560) - 4;
    const gap = room < 260 ? 4 : 6;
    const cell = Math.max(20, Math.floor((room - gap * (side - 1)) / side));
    grid.style.gap = `${gap}px`;
    grid.style.gridTemplateColumns = `repeat(${side}, ${cell}px)`;
    grid.style.gridAutoRows = `${cell}px`;
    for (const t of tiles) paint(t, cell - 4);
  }

  layout();
  return { destroy: () => shell.destroy() };
};
