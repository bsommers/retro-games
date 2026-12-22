// Interfaces between the pure game (src/game, src/core) and whatever hosts it (browser shell, Node tools, tests).

/** One fixed step of player intent. Edges (`jingle`, `ok`, ...) are true for exactly one step. */
export interface Input {
  /** Horizontal intent, -1..1 (keys, d-pad, stick). */
  x: number;
  /** Relative drag this step in playfield pixels (touch); applied straight to position. */
  dx: number;
  fire: boolean;
  jingle: boolean;
  ok: boolean;
  back: boolean;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  /** Pointer tap this step, in screen (framebuffer) pixels. */
  tap: boolean;
  tapX: number;
  tapY: number;
}

export function noInput(): Input {
  return { x: 0, dx: 0, fire: false, jingle: false, ok: false, back: false, up: false, down: false, left: false, right: false, tap: false, tapX: 0, tapY: 0 };
}

/** Sound is fire-and-forget from the sim's point of view; hosts without audio pass NULL_AUDIO. */
export interface AudioSink {
  sfx(name: string, pitch?: number): void;
  /** Start a song by id, or stop with null. `era` picks the arrangement. */
  music(song: string | null, era?: string): void;
  /** Tempo multiplier for the current song (bosses speed up as they weaken). */
  tempo(k: number): void;
  /** Mixer levels, each 0..1. */
  volume(sfx: number, music: number): void;
  /** Freeze or resume the music clock (pause screen). */
  pause(on: boolean): void;
}
export const NULL_AUDIO: AudioSink = { sfx() {}, music() {}, tempo() {}, volume() {}, pause() {} };

export interface Store { get(key: string): string | null; set(key: string, value: string): void }
export function memoryStore(): Store {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
}

/** Where things go on the framebuffer. The playfield is a sub-rectangle; the rest is cabinet. */
export interface Layout {
  /** Framebuffer size in logical pixels. */
  sw: number;
  sh: number;
  /** Playfield rectangle. */
  px: number;
  py: number;
  pw: number;
  ph: number;
  /** Touch device: draw the control deck and enlarge tap targets. */
  touch: boolean;
  /** Where the spare space went. */
  deck: 'none' | 'bottom' | 'sides';
  /** Insets (logical px) that notches, rounded corners and home indicators claim. */
  safe: Insets;
  /** How many logical pixels a fingertip needs (about 44 CSS px on the glass). 0 without touch. */
  finger: number;
}
export interface Insets { t: number; r: number; b: number; l: number }

/**
 * Fit a playfield into a framebuffer. Playfield aspect is clamped to 9:16 .. 16:10 (16:9 without touch);
 * leftover height becomes a bottom deck (portrait) and leftover width becomes two side gutters (landscape).
 * `safe` insets (logical px) keep the playfield clear of notches and home indicators.
 */
export function fitLayout(sw: number, sh: number, touch: boolean, safe: Insets = { t: 0, r: 0, b: 0, l: 0 }, finger = 28): Layout {
  const aw = sw - safe.l - safe.r, ah = sh - safe.t - safe.b;
  const minA = 9 / 16, maxA = touch ? 1.6 : 16 / 9;
  let pw = aw, ph = ah, px = safe.l, py = safe.t;
  let deck: Layout['deck'] = 'none';
  const a = aw / ah;
  if (a < minA) { ph = Math.round(aw / minA); deck = 'bottom'; }
  else if (a > maxA) { pw = Math.round(ah * maxA); px = safe.l + ((aw - pw) >> 1); deck = 'sides'; }
  return { sw, sh, px, py, pw, ph, touch, deck, safe, finger: touch ? Math.max(8, Math.round(finger)) : 0 };
}
