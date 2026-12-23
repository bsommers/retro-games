// The browser shell: a canvas, the clock, and the translation of keys, pads and fingers into Input.
// The game itself never touches the DOM; this file is the only place that does.
import { Game } from './game/game.ts';
import { BOSS, CLIMES, ERAS, STEP, type BossId, type ClimeId, type EraId } from './game/config.ts';
import { fitLayout, noInput, type Input, type Insets, type Store } from './game/types.ts';
import { Synth } from './audio/synth.ts';

declare const __DEV__: boolean;
declare const __BUILD__: string;

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const g2d = canvas.getContext('2d', { alpha: false })!;
const probe = document.getElementById('probe');
const params = new URLSearchParams(location.search);
const num = (k: string): number | undefined => { const v = params.get(k); return v === null || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v); };

let touch = params.get('touch') === '1' || (params.get('touch') !== '0' && (matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0)));

const store: Store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: play without saving */ } },
};
const synth = new Synth();

// ------------------------------------------------------------------ layout
/** Logical pixels are whole device pixels times an integer, so the art is never resampled. */
function measure(): { k: number; dpr: number; cw: number; ch: number; sw: number; sh: number; safe: Insets; finger: number } {
  const dpr = window.devicePixelRatio || 1;
  const cw = Math.max(1, Math.round(window.innerWidth * dpr)), ch = Math.max(1, Math.round(window.innerHeight * dpr));
  const k = Math.max(1, Math.floor(Math.min(cw, ch) / 224));
  const sw = Math.max(96, Math.floor(cw / k)), sh = Math.max(96, Math.floor(ch / k));
  const safe: Insets = { t: 0, r: 0, b: 0, l: 0 };
  if (probe) {
    const cs = getComputedStyle(probe), px = (v: string): number => Math.ceil(((parseFloat(v) || 0) * dpr) / k);
    safe.t = px(cs.paddingTop); safe.r = px(cs.paddingRight); safe.b = px(cs.paddingBottom); safe.l = px(cs.paddingLeft);
  }
  // a fingertip is about 44 CSS px wide whatever the screen: say how many game pixels that is here
  return { k, dpr, cw, ch, sw, sh, safe, finger: Math.ceil((44 * dpr) / k) };
}

let m = measure();
const game = new Game({ layout: fitLayout(m.sw, m.sh, touch, m.safe, m.finger), store, audio: synth, seed: num('seed') ?? (Date.now() & 0x7fffffff) });
let image: ImageData | null = null;
let imageOf: Uint32Array | null = null;

function place(): void {
  canvas.width = m.sw; canvas.height = m.sh;
  canvas.style.width = `${(m.sw * m.k) / m.dpr}px`;
  canvas.style.height = `${(m.sh * m.k) / m.dpr}px`;
  // whole device pixels, or the browser resamples the picture
  canvas.style.left = `${Math.floor((m.cw - m.sw * m.k) / 2) / m.dpr}px`;
  canvas.style.top = `${Math.floor((m.ch - m.sh * m.k) / 2) / m.dpr}px`;
}

function relayout(): void {
  m = measure();
  game.resize(fitLayout(m.sw, m.sh, touch, m.safe, m.finger));
  place();
}
place();
addEventListener('resize', relayout);
addEventListener('orientationchange', () => setTimeout(relayout, 60));
window.visualViewport?.addEventListener('resize', relayout);

function present(): void {
  const s = game.draw();
  if (imageOf !== s.px) {
    imageOf = s.px;
    image = new ImageData(new Uint8ClampedArray(s.px.buffer as ArrayBuffer, s.px.byteOffset, s.px.byteLength), s.w, s.h);
  }
  g2d.putImageData(image!, 0, 0);
}

// ------------------------------------------------------------------ keyboard
const held = new Set<string>();
const presses: string[] = [];
const GAME_KEYS = /^(Arrow|Space|Enter|Escape|Backspace|Key[ADWSZXKJBPF]|Shift|NumpadEnter)/;
let unlocked = false;
function unlock(): void {
  synth.unlock();
  if (unlocked) return;
  unlocked = true;
  wake();
}
function wake(): void {
  const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<unknown> } };
  nav.wakeLock?.request('screen').catch(() => { /* not allowed right now: fine */ });
}
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (GAME_KEYS.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  unlock();
  held.add(e.code);
  presses.push(e.code);
  if (e.code === 'KeyF') { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => { /* refused */ }); }
});
addEventListener('keyup', (e) => { held.delete(e.code); });
addEventListener('blur', () => { held.clear(); });
const any = (...codes: string[]): boolean => codes.some((c) => held.has(c));

// ------------------------------------------------------------------ gamepad
const pad = { x: 0, fire: false, was: new Array<boolean>(18).fill(false), wasX: 0, wasY: 0 };
const padEdges = { ok: false, back: false, jingle: false, up: false, down: false, left: false, right: false };
function pollPad(): void {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  let p: Gamepad | null = null;
  for (const g of list) if (g && g.connected) { p = g; break; }
  if (!p) { pad.x = 0; pad.fire = false; return; }
  const b = (i: number): boolean => !!p!.buttons[i]?.pressed;
  const hit = (i: number): boolean => b(i) && !pad.was[i];
  const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
  pad.x = b(14) ? -1 : b(15) ? 1 : Math.abs(ax) > 0.25 ? ax : 0;
  pad.fire = b(0) || b(7);
  const sx = ax < -0.5 ? -1 : ax > 0.5 ? 1 : 0, sy = ay < -0.5 ? -1 : ay > 0.5 ? 1 : 0;
  if (hit(0) || hit(9)) padEdges.ok = true;
  if (hit(8) || hit(9)) padEdges.back = true;
  if (hit(1) || hit(2) || hit(3) || hit(5)) padEdges.jingle = true;
  if (hit(12) || (sy < 0 && pad.wasY >= 0)) padEdges.up = true;
  if (hit(13) || (sy > 0 && pad.wasY <= 0)) padEdges.down = true;
  if (hit(14) || (sx < 0 && pad.wasX >= 0)) padEdges.left = true;
  if (hit(15) || (sx > 0 && pad.wasX <= 0)) padEdges.right = true;
  pad.wasX = sx; pad.wasY = sy;
  for (let i = 0; i < pad.was.length; i++) pad.was[i] = b(i);
}

// ------------------------------------------------------------------ pointer: mouse and fingers
let steer: { id: number; mode: 'drag' | 'stick'; lastX: number; originX: number; gain: number; reach: number } | null = null;
let dragDx = 0, stickX = 0;
let tap: { x: number; y: number } | null = null;
function logical(e: PointerEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * m.sw) / r.width, ((e.clientY - r.top) * m.sh) / r.height];
}
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlock();
  if (e.pointerType === 'touch' && !touch) { touch = true; relayout(); }
  const [x, y] = logical(e);
  tap = { x, y };
  if (game.scene !== 'play' || game.hit(x, y) || steer) return;
  // Any finger, anywhere off the buttons, steers: left-handers and tablets on a table are not told where to hold.
  const L = game.layout, mode = e.pointerType === 'mouse' ? 'drag' : game.steer;
  // Dragging right across a tablet is a long way for a hand: past phone width a drag carries the sleigh further
  // than the finger went, so one comfortable sweep (about 420 CSS px) still crosses the field.
  const gain = e.pointerType === 'mouse' ? 1 : Math.min(2, Math.max(1, (L.pw * m.k) / m.dpr / 420));
  steer = { id: e.pointerId, mode, lastX: x, originX: x, gain, reach: Math.max(8, L.finger * 0.9) };
  if (mode === 'stick') game.thumb = { x, y };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (!steer || e.pointerId !== steer.id) return;
  const [x] = logical(e);
  if (steer.mode === 'drag') { dragDx += (x - steer.lastX) * steer.gain; steer.lastX = x; return; }
  // a floating stick: the origin follows a thumb that wanders. Full tilt is a bit less than a fingertip of travel.
  const reach = steer.reach;
  if (x - steer.originX > reach) steer.originX = x - reach; else if (steer.originX - x > reach) steer.originX = x + reach;
  const v = (x - steer.originX) / reach;
  stickX = Math.abs(v) < 0.18 ? 0 : v;
  if (game.thumb) game.thumb.x = steer.originX;
});
const release = (e: PointerEvent): void => { if (steer && e.pointerId === steer.id) { steer = null; stickX = 0; game.thumb = null; } };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
// iOS Safari: no pinch zoom, and no zoom when the bell is hammered twice in a row
for (const type of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

// ------------------------------------------------------------------ the clock
const inp: Input = noInput();
function gather(first: boolean): void {
  const kx = (any('ArrowRight', 'KeyD') ? 1 : 0) - (any('ArrowLeft', 'KeyA') ? 1 : 0);
  inp.x = kx !== 0 ? kx : pad.x !== 0 ? pad.x : stickX;
  inp.fire = any('Space', 'KeyZ', 'KeyK', 'ArrowUp', 'KeyW') || pad.fire || steer !== null;
  inp.dx = 0;
  inp.ok = inp.back = inp.jingle = inp.up = inp.down = inp.left = inp.right = inp.tap = false;
  if (!first) return;
  // edges and drags are spent on the first step of a frame
  inp.dx = dragDx; dragDx = 0;
  for (const c of presses) {
    if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space' || c === 'KeyZ') inp.ok = true;
    if (c === 'Escape' || c === 'KeyP' || c === 'Backspace') inp.back = true;
    if (c === 'KeyX' || c === 'KeyJ' || c === 'KeyB' || c === 'ShiftLeft' || c === 'ShiftRight') inp.jingle = true;
    if (c === 'ArrowUp' || c === 'KeyW') inp.up = true;
    if (c === 'ArrowDown' || c === 'KeyS') inp.down = true;
    if (c === 'ArrowLeft' || c === 'KeyA') inp.left = true;
    if (c === 'ArrowRight' || c === 'KeyD') inp.right = true;
  }
  presses.length = 0;
  for (const k of Object.keys(padEdges) as Array<keyof typeof padEdges>) { if (padEdges[k]) inp[k] = true; padEdges[k] = false; }
  if (tap) { inp.tap = true; inp.tapX = tap.x; inp.tapY = tap.y; tap = null; }
}

let last = performance.now(), acc = 0, frames = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  if (Math.abs(dt - STEP) < 0.004) dt = STEP; // a 60 Hz display: one step per frame, no judder
  acc += dt;
  pollPad();
  let steps = 0;
  while (acc >= STEP - 1e-6 && steps < 6) { gather(steps === 0); game.update(inp); acc -= STEP; steps++; }
  if (steps === 6) acc = 0;
  if (steps > 0 || frames === 0) { present(); frames++; }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { game.suspend(); synth.suspend(true); held.clear(); }
  else { synth.suspend(false); last = performance.now(); acc = 0; if (unlocked) wake(); }
});

// ------------------------------------------------------------------ start
const pick = <T extends string>(k: string, all: readonly T[]): T | undefined => { const v = params.get(k) as T | null; return v && all.includes(v) ? v : undefined; };
if (params.get('mute') === '1') synth.volume(0, 0);
if (params.get('autostart') === '1') {
  game.start({ era: pick<EraId>('era', ERAS), clime: pick<ClimeId>('clime', CLIMES), stage: num('stage'), loop: num('loop'), diff: num('diff'),
    boss: pick<BossId>('boss', Object.keys(BOSS) as BossId[]), bot: num('bot'), seed: num('seed') });
}

/** The handle the QA tools use: is the simulation alive, and what does it think is going on. */
(window as unknown as { __game: unknown }).__game = {
  get t(): number { return game.t; },
  get outcome(): string { return game.outcome; },
  get frames(): number { return frames; },
  get audio(): string { return synth.state; },
  get audioLevel(): number { return synth.level(); },
  build: __BUILD__,
  snapshot: () => game.snapshot(),
};

if (!__DEV__ && 'serviceWorker' in navigator && location.protocol !== 'file:' && params.get('nosw') !== '1') {
  // The worker answers from its saved copy, so a visit after a new release opens the old game; the new build
  // then arrives as a new worker that takes this page over. When that happens, start again on the new build,
  // but only from the title screen: a run in progress, or a name being entered, waits until it is over.
  const sw = navigator.serviceWorker, KEY = 'santashollow.restartedFrom';
  let ctl = sw.controller, pending = false;
  const restart = (): void => {
    if (!pending || game.scene !== 'title') return;
    pending = false;
    try {
      if (sessionStorage.getItem(KEY) === __BUILD__) return; // already restarted from this build once: never loop
      sessionStorage.setItem(KEY, __BUILD__);
    } catch { return; } // no storage means no loop guard, so leave it for the next launch
    location.reload();
  };
  sw.addEventListener('controllerchange', () => {
    const was = ctl;
    ctl = sw.controller;
    if (was && ctl && was !== ctl) { pending = true; restart(); } // the very first install is not an update
  });
  setInterval(restart, 1500);
  addEventListener('load', () => {
    sw.register('sw.js').then((reg) => {
      // an installed game can stay open for days: look for a new build each time it comes back into view
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => undefined); });
    }).catch(() => { /* offline play is a bonus */ });
  });
}
requestAnimationFrame(frame);
