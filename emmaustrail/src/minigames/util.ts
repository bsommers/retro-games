// Shared plumbing for the minigames: the frame around the play area, the clock, and sprite drawing.
import type { MinigameContext, MinigameResult, Sprite } from '../core/types.ts';

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const BASE_CSS = `
.mg{box-sizing:border-box;width:100%;height:100%;overflow:hidden;position:relative;display:grid;gap:6px;padding:8px;
  grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"top" "main" "bottom";
  background:var(--bg);color:var(--ink);font-family:ui-monospace,Menlo,Consolas,monospace;line-height:1.3;text-align:center;
  -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none}
.mg *{box-sizing:border-box}
.mg-top{grid-area:top;min-width:0}
.mg-main{grid-area:main;position:relative;min-width:0;min-height:0;overflow:hidden}
.mg-bottom{grid-area:bottom;min-width:0}
.mg-title{font-size:18px;font-weight:700;color:var(--accent)}
.mg-brief{font-size:13px;color:var(--dim)}
.mg-small .mg-title{font-size:14px}
.mg-small .mg-brief{font-size:11px;line-height:1.2}
.mg-bar{height:8px;border:1px solid var(--border);border-radius:4px;background:var(--panel);overflow:hidden;margin-top:6px}
.mg-bar>i{display:block;height:100%;width:100%;background:var(--accent);transform-origin:left}
`;

export interface Shell {
  root: HTMLDivElement;
  top: HTMLDivElement;
  main: HTMLDivElement;
  bottom: HTMLDivElement;
  /** True once destroy() has run. */
  dead(): boolean;
  /** Add a listener that destroy() removes. */
  on<E extends Event>(target: EventTarget, type: string, fn: (e: E) => void, opts?: boolean | AddEventListenerOptions): void;
  /** Run `fn` on every frame with the seconds elapsed (0 while the page is hidden). */
  frame(fn: (dt: number) => void): void;
  /** Run `fn` after `seconds` of visible time. */
  after(seconds: number, fn: () => void): void;
  /** Report the result after a pause. Only the first call counts. */
  finish(result: MinigameResult): void;
  destroy(): void;
}

export function makeShell(ctx: MinigameContext, css: string, onResize: (shell: Shell) => void): Shell {
  const root = el('div', 'mg');
  const t = ctx.theme;
  const vars: Record<string, string> = {
    '--bg': t.bg, '--panel': t.panel, '--ink': t.ink, '--dim': t.dim, '--accent': t.accent, '--good': t.good, '--bad': t.bad, '--border': t.border,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  const style = el('style', '', BASE_CSS + css);
  const top = el('div', 'mg-top');
  const main = el('div', 'mg-main');
  const bottom = el('div', 'mg-bottom');
  top.append(el('div', 'mg-title', ctx.request.title), el('div', 'mg-brief', ctx.request.brief));
  root.append(style, top, main, bottom);
  ctx.host.append(root);

  let dead = false;
  let finished = false;
  let raf = 0;
  let last = -1;
  let timers: { left: number; fn: () => void }[] = [];
  const frames: ((dt: number) => void)[] = [];
  const undo: (() => void)[] = [];

  const tick = (now: number): void => {
    if (dead) return;
    raf = requestAnimationFrame(tick);
    // `inert`: the settings sheet is over the game.
    const dt = last < 0 || document.hidden || ctx.host.inert ? 0 : clamp((now - last) / 1000, 0, 0.05);
    last = now;
    const due: (() => void)[] = [];
    timers = timers.filter((tm) => {
      tm.left -= dt;
      if (tm.left > 0) return true;
      due.push(tm.fn);
      return false;
    });
    for (const fn of due) if (!dead) fn();
    for (const fn of frames) if (!dead) fn(dt);
  };

  const shell: Shell = {
    root, top, main, bottom,
    dead: () => dead,
    on(target, type, fn, opts) {
      const listener = fn as unknown as EventListener;
      target.addEventListener(type, listener, opts);
      undo.push(() => target.removeEventListener(type, listener, opts));
    },
    frame(fn) { frames.push(fn); },
    after(seconds, fn) { timers.push({ left: seconds, fn }); },
    finish(result) {
      if (finished || dead) return;
      finished = true;
      shell.after(1.3, () => ctx.done(result));
    },
    destroy() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      for (const fn of undo) fn();
      timers = [];
      root.remove();
    },
  };

  shell.on(document, 'visibilitychange', () => { last = -1; });
  const observer = new ResizeObserver(() => { if (!dead) onResize(shell); });
  observer.observe(ctx.host);
  observer.observe(main);
  raf = requestAnimationFrame(tick);
  return shell;
}

/** Size a canvas to a CSS box at the screen's pixel density. Returns a context that draws in CSS pixels. */
export function fitCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingEnabled = false;
  return g;
}

/** The sprite at one canvas pixel per sprite pixel, or null when there is nothing usable to draw. */
export function spriteCanvas(sprite: Sprite | undefined): HTMLCanvasElement | null {
  if (!sprite || !sprite.rows || !sprite.pal || sprite.w <= 0 || sprite.h <= 0) return null;
  const c = document.createElement('canvas');
  c.width = sprite.w;
  c.height = sprite.h;
  const g = c.getContext('2d')!;
  for (let y = 0; y < sprite.h; y++) {
    const row = sprite.rows[y] ?? '';
    for (let x = 0; x < sprite.w; x++) {
      const colour = sprite.pal[row[x] ?? '.'];
      if (!colour) continue;
      g.fillStyle = colour;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
