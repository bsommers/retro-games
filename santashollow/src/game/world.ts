// One stage of play: the sleigh, its shots, the formation, the tree, pickups, the boss and the weather.
// Pure and deterministic: a fixed 60 Hz step driven by Input, all randomness from one seeded Rng.
import { Surface, type Color } from '../core/surface.ts';
import { Rng, TAU, approach, clamp } from '../core/util.ts';
import { CALM, CHAPTER, CLIME, ERA, REF_H, REF_W, STEP, type ChapterDef, type ClimeDef, type ClimeId, type Difficulty, type EraDef, type EraId, type StageDef } from './config.ts';
import { makeBackdrop, type Backdrop } from './backdrop.ts';
import { pc } from './palette.ts';
import { spr, type Bank } from './sprites.ts';
import { Enemy, KINDS, beginDive, stepEnemy } from './enemies.ts';
import { CHAPTER_SPECIALS, CLIME_SPECIALS, ERA_SPECIALS, WAVES, type Special } from './waves.ts';
import type { Boss } from './boss.ts';
import { makeBoss } from './bosses/index.ts';
import type { AudioSink, Input } from './types.ts';

/** What carries over from stage to stage. */
export interface Run {
  score: number; lives: number; jingles: number; power: number; helpers: number; shield: boolean;
  nextExtra: number; streak: number;
  fired: number; hits: number; caught: number; smashed: number; deaths: number; kills: number;
}
export function newRun(diff: Difficulty): Run {
  // outside KRAMPUS a run starts inside a bubble: the first mistake is free, and it shows what a shield is
  return { score: 0, lives: diff.lives, jingles: 2, power: 0, helpers: 0, shield: diff.ease >= 1, nextExtra: 20000, streak: 0,
    fired: 0, hits: 0, caught: 0, smashed: 0, deaths: 0, kills: 0 };
}

export type PickupType = 'orn' | 'power' | 'shield' | 'jingle' | 'life' | 'deer' | 'cookie';
const PICK_SPR: Record<PickupType, string> = { orn: 'orn', power: 'pw_power', shield: 'pw_shield', jingle: 'pw_jingle', life: 'pw_life', deer: 'pw_deer', cookie: 'pw_cookie' };
export const ORN_KEYS = ['l', '3', 'h', 'p', 's', 'v'];

export interface Shot { x: number; y: number; vx: number; vy: number; dmg: number; pierce: boolean; splash: number; spr: string; frame: number;
  trav: number; range: number; far: number; echo: boolean; seen: number[] | null; counts: boolean; dead: boolean }
export interface Bullet { x: number; y: number; vx: number; vy: number; ax: number; ay: number; spr: string; r: number; t: number; dead: boolean }
export interface Pickup { x: number; y: number; vx: number; vy: number; type: PickupType; frame: number; t: number; rest: number; dead: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; c: Color; size: number; grav: number }
export interface Floater { x: number; y: number; text: string; c: Color; life: number }
/** The sleigh's hurt radius in pixels: well inside the drawing, so a near miss is a miss. */
export const HURT = 3;
export type Phase = 'intro' | 'trim' | 'warn' | 'boss' | 'bossdead' | 'clear' | 'dead';

export interface WorldOpts {
  W: number; H: number; era: EraId; clime: ClimeId; stage: StageDef; stageIndex: number; loop: number;
  diff: Difficulty; run: Run; seed: number; audio: AudioSink; bank: Bank; pal: Uint32Array;
}

interface Queued { t: number; kind: string; col: number; row: number; from: 'L' | 'R' | 'T'; carry: number }

export class World {
  W: number; H: number;
  readonly era: EraDef; readonly clime: ClimeDef; readonly stage: StageDef; readonly chapter: ChapterDef;
  readonly stageIndex: number; readonly loop: number; readonly diff: Difficulty; readonly run: Run;
  readonly rng: Rng; readonly audio: AudioSink; readonly bank: Bank; readonly pal: Uint32Array;
  private readonly seed: number;
  /** Difficulty ramp: stage index plus four per completed loop. */
  readonly level: number;
  /** How much this stage holds back, 0..1 (config CALM): slower, sparser attacks and milder weather. */
  readonly calm: number;
  readonly bossScale: number;

  t = 0;
  phase: Phase = 'intro';
  phaseT = 0;
  /** What last hit the sleigh (a bullet's sprite, an enemy kind, or 'boss'): for the QA tools, never read by the game. */
  hurtBy = '';
  /** Vertical and horizontal speed scales for the current playfield. */
  sy = 1; sx = 1;
  backdrop!: Backdrop;
  /** Current render target, valid during draw (enemy `under` hooks draw into it). */
  surf!: Surface;

  player = { x: 0, y: 0, vx: 0, cool: 0, inv: 2, dead: 0, hcool: 0 };
  shots: Shot[] = [];
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  floats: Floater[] = [];
  boss: Boss | null = null;
  tree = { x: 0, baseY: 0, h: 50, w: 36, slots: [] as Array<{ x: number; y: number; frame: number }>, count: 0, quota: 8 };
  wind = 0;
  shake = 0;
  flash = 0;
  private parts: Particle[] = [];
  private echoes: Array<{ t: number; x: number; y: number; power: number }> = [];
  private ring = { x: 0, y: 0, r: -1 };
  private queue: Queued[] = [];
  private waveNo = 0;
  private waveGap = 0.6;
  private waveT = 0;
  private diveT = 2.5;
  private specials: Array<{ s: Special; next: number }> = [];
  private sinceDrop = 0;
  private nextDrop = 8;
  private flakes: Float32Array;
  private readonly slot = { x: 0, y: 0 };
  private readonly weather: 'snow' | 'light' | 'ember' | 'ash' | 'none';
  /** The phase the last sleigh was lost in, so a continue can pick the fight back up. */
  private deadFrom: Phase = 'trim';

  constructor(o: WorldOpts) {
    this.W = o.W; this.H = o.H;
    this.era = ERA[o.era]; this.stage = o.stage; this.chapter = CHAPTER[o.stage.chapter];
    this.stageIndex = o.stageIndex; this.loop = o.loop; this.run = o.run;
    // enemies and bosses read their pace from `diff` and the weather from `clime`, so calming those calms everything
    const c = this.calm = o.loop > 0 ? 0 : (CALM[o.stageIndex] ?? 0) * o.diff.ease, cl = CLIME[o.clime];
    this.diff = c > 0 ? { ...o.diff, speed: o.diff.speed * (1 - 0.2 * c), fire: o.diff.fire * (1 - 0.45 * c) } : o.diff;
    this.clime = c > 0 ? { ...cl, wind: cl.wind * (1 - 0.6 * c), accel: cl.accel * (1 + 2 * c) } : cl;
    this.seed = o.seed; this.rng = new Rng(o.seed); this.audio = o.audio; this.bank = o.bank; this.pal = o.pal;
    this.level = o.stageIndex + o.loop * 4;
    this.bossScale = (1 + o.loop * 0.3) * (o.stage.bossOnly ? 1 : 1 + o.stageIndex * 0.04) * (1 - 0.3 * c);
    this.diveT = 2.5 + 2.5 * c;
    this.weather = this.chapter.id === 'hollow' ? 'ember' : this.chapter.id === 'south' ? 'ash' : o.clime === 'snow' ? 'snow' : o.clime === 'mountain' ? 'light' : 'none';
    this.flakes = new Float32Array(0);
    this.tree.quota = this.chapter.quota;
    this.layout();
    this.player.x = this.W / 2;
    this.player.y = this.groundAt(this.player.x) - 9;
    if (o.stage.bossOnly) { this.tree.count = this.tree.quota; for (const s of this.tree.slots) s.frame = this.rng.int(0, 5); }
    const lists = o.stage.bossOnly ? [CLIME_SPECIALS[o.clime]] : [CHAPTER_SPECIALS[o.stage.chapter], ERA_SPECIALS[o.era], CLIME_SPECIALS[o.clime]];
    for (const list of lists) for (const s of list) this.specials.push({ s, next: s[1] * (1 + c) });
    this.audio.music(this.chapter.song, o.era);
  }

  // ------------------------------------------------------------------ geometry
  private layout(): void {
    const { W, H } = this;
    this.sy = Math.sqrt(H / REF_H); this.sx = Math.pow(W / REF_W, 0.75);
    this.backdrop = makeBackdrop(W, H, this.era.id, this.clime.id, this.chapter.id, this.clime.relief, this.seed);
    const T = this.tree;
    T.x = Math.round(W / 2); T.baseY = Math.round(this.groundAt(T.x)) + 1;
    T.h = clamp(Math.round(H * 0.21), 46, 68); T.w = Math.round(T.h * 0.74);
    const old = T.slots;
    T.slots = [];
    for (let i = 0; i < T.quota; i++) {
      const v = (i + 0.5) / T.quota;
      const y = T.baseY - 9 - v * (T.h - 20), hw = (1 - v * 0.92) * (T.w / 2) * 0.72;
      T.slots.push({ x: Math.round(T.x + hw * Math.sin(i * 2.4 + 0.5)), y: Math.round(y), frame: old[i]?.frame ?? 0 });
    }
    const n = this.weather === 'none' ? 0 : Math.round((W * H) / (this.weather === 'snow' ? 900 : 1900));
    this.flakes = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.flakes[i * 3] = this.rng.range(0, W); this.flakes[i * 3 + 1] = this.rng.range(0, H); this.flakes[i * 3 + 2] = this.rng.range(0.4, 1); }
  }

  /** The window changed shape: keep everything where it proportionally was. */
  resize(W: number, H: number): void {
    if (W === this.W && H === this.H) return;
    const kx = W / this.W, ky = H / this.H;
    this.W = W; this.H = H;
    const scale = (o: { x: number; y: number }): void => { o.x *= kx; o.y *= ky; };
    for (const e of this.enemies) { scale(e); e.a = e.kind === 'bell' ? e.a * kx : e.a; for (let i = 0; i < 8; i += 2) { e.path[i]! *= kx; e.path[i + 1]! *= ky; } }
    this.shots.forEach(scale); this.bullets.forEach(scale); this.pickups.forEach(scale); this.floats.forEach(scale); this.parts.forEach(scale);
    if (this.boss) scale(this.boss);
    this.layout();
    this.player.x = clamp(this.player.x * kx, 10, W - 10);
    this.player.y = this.groundAt(this.player.x) - 9;
  }

  groundAt(x: number): number { return this.backdrop.ground[clamp(Math.round(x), 0, this.W)]!; }
  c(key: string): Color { return pc(this.pal, key); }
  get cols(): number { return Math.max(5, Math.floor((this.W - 36) / 22)); }

  /** Formation slot position right now (the grid sways). Returns a shared object: read it before calling again. */
  slotPos(col: number, row: number): { x: number; y: number } {
    const cols = this.cols, margin = (this.W - cols * 22) / 2;
    const amp = clamp(margin - 2, 0, 16);
    this.slot.x = this.W / 2 + (col - (cols - 1) / 2) * 22 + Math.sin(this.t * 0.9) * amp;
    this.slot.y = Math.max(34, this.H * 0.11) + row * 18 + Math.sin(this.t * 1.7 + col * 0.6) * 2;
    return this.slot;
  }

  /** Enemy bullet speed for this level; k scales a particular shot. */
  bs(k = 1): number { return (56 + this.level * 6) * this.sy * this.diff.speed * k; }

  // ------------------------------------------------------------------ services for enemies and bosses
  sfx(name: string, pitch?: number): void { this.audio.sfx(name, pitch); }
  shakeAdd(n: number): void { this.shake = Math.min(12, this.shake + n); }
  float(text: string, x: number, y: number, key = '6'): void { this.floats.push({ x, y, text, c: this.c(key), life: 1.1 }); }

  fire(sprite: string, x: number, y: number, vx: number, vy: number, o: { ax?: number; ay?: number; r?: number } = {}): void {
    if (this.bullets.length >= 260) return;
    this.bullets.push({ x, y, vx, vy, ax: o.ax ?? 0, ay: o.ay ?? 0, spr: sprite, r: o.r ?? 2, t: 0, dead: false });
  }
  /** Fire n shots toward the sleigh, fanned over `arc` radians. */
  fireAimed(sprite: string, x: number, y: number, speed: number, n = 1, arc = 0): void {
    const a0 = Math.atan2(this.player.x - x, Math.max(24, this.player.y - y));
    for (let i = 0; i < n; i++) {
      const a = a0 + (n === 1 ? 0 : -arc / 2 + (arc * i) / (n - 1));
      this.fire(sprite, x, y, Math.sin(a) * speed, Math.cos(a) * speed);
    }
  }
  fireRing(sprite: string, x: number, y: number, n: number, speed: number, phase = 0): void {
    for (let i = 0; i < n; i++) { const a = phase + (i * TAU) / n; this.fire(sprite, x, y, Math.cos(a) * speed, Math.sin(a) * speed); }
  }
  spawn(kind: string, x: number, y: number): Enemy {
    const e = new Enemy(kind, this, x, y);
    if (!KINDS[kind]!.init) { e.x = x; e.y = y; }
    this.enemies.push(e);
    return e;
  }
  burst(x: number, y: number, n: number, keys: string[], speed: number, grav = 120): void {
    for (let i = 0; i < n && this.parts.length < 420; i++) {
      const a = this.rng.range(0, TAU), v = this.rng.range(0.25, 1) * speed, life = this.rng.range(0.25, 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, life, max: life, c: this.c(this.rng.pick(keys)), size: this.rng.chance(0.3) ? 2 : 1, grav });
    }
  }
  addScore(n: number): void {
    const r = this.run;
    r.score += n;
    if (r.score >= r.nextExtra) {
      r.nextExtra += r.nextExtra < 60000 ? 40000 : 60000;
      r.lives++;
      this.float('EXTRA SLEIGH!', this.player.x, this.player.y - 26, 'i');
      this.sfx('extra');
    }
  }
  streakBreak(): void { this.run.streak = 0; }
  /** A humbug takes the newest ornament off the tree; returns its colour. */
  stealOrnament(): number {
    const T = this.tree;
    if (T.count <= 0) return -1;
    T.count--;
    return T.slots[T.count]!.frame;
  }
  dropPickup(type: PickupType, x: number, y: number, frame = 0): void {
    this.pickups.push({ x: clamp(x, 8, this.W - 8), y, vx: 0, vy: (type === 'orn' ? 36 : 42) * this.sy, type, frame, t: 0, rest: -1, dead: false });
  }

  // ------------------------------------------------------------------ step
  update(inp: Input): void {
    const dt = STEP;
    this.t += dt; this.phaseT += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 26 * dt);
    if (this.flash > 0) this.flash -= dt;
    if (this.clime.wind) {
      const g = Math.sin(this.t * 0.31) + 0.6 * Math.sin(this.t * 0.73 + 1.3);
      const k = Math.max(0, Math.abs(g) - 0.45) / 1.15;
      this.wind = Math.sign(g) * k * this.clime.wind * this.sx;
    }
    this.stepPlayer(inp);
    for (let i = this.echoes.length - 1; i >= 0; i--) if (this.echoes[i]!.t <= this.t) { const e = this.echoes[i]!; this.echoes.splice(i, 1); this.volley(e.x, e.y, e.power, true); }
    if (this.phase === 'trim') this.direct();
    this.runSpecials();
    if (this.boss) this.boss.update(this);
    for (const e of this.enemies) if (!e.dead) stepEnemy(e, this);
    this.stepShots();
    this.stepBullets();
    this.stepContacts();
    this.stepPickups();
    this.stepFx();
    this.stepPhase();
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.shots = this.shots.filter((s) => !s.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.pickups = this.pickups.filter((p) => !p.dead);
  }

  private stepPlayer(inp: Input): void {
    const p = this.player, r = this.run;
    if (this.phase === 'dead') return;
    if (p.dead > 0) {
      p.dead -= STEP;
      if (p.dead <= 0) {
        if (r.lives <= 0) { this.deadFrom = this.phase; this.setPhase('dead'); this.audio.music(null); return; }
        p.inv = 2.6; p.vx = 0;
        this.clearBullets(false);
      }
      return;
    }
    if (p.inv > 0) p.inv -= STEP;
    const maxV = 152 * this.sx;
    const want = clamp(inp.x, -1, 1) * maxV;
    if (Number.isFinite(this.clime.accel)) {
      // ice: intent becomes acceleration. A dragging finger carries the sleigh exactly, and when the finger
      // stops the sleigh keeps a little of that speed
      if (inp.dx !== 0) p.vx = clamp(inp.dx / STEP, -maxV, maxV) * 0.3;
      else p.vx = approach(p.vx, want, this.clime.accel * this.sx * STEP);
    } else p.vx = want;
    p.x = clamp(p.x + (inp.dx !== 0 ? inp.dx : p.vx * STEP), 10, this.W - 10);
    if ((p.x <= 10 && p.vx < 0) || (p.x >= this.W - 10 && p.vx > 0)) p.vx = 0;
    p.y = this.groundAt(p.x) - 9;

    const playing = this.phase !== 'clear' && this.phase !== 'intro';
    p.cool -= STEP; p.hcool -= STEP;
    if (inp.fire && playing && p.cool <= 0) {
      const wdef = this.era.weapon;
      let live = 0;
      for (const s of this.shots) if (s.counts) live++;
      if (live + wdef.count[r.power]! <= wdef.maxShots[r.power]! + (wdef.count[r.power]! - 1)) {
        p.cool = wdef.cooldown[r.power]! * this.clime.cooldownMul;
        this.volley(p.x, p.y - 9, r.power, false);
        if (this.clime.echo > 0) this.echoes.push({ t: this.t + this.clime.echo, x: p.x, y: p.y - 9, power: r.power });
        this.sfx('shoot');
      }
      if (r.helpers > 0 && p.hcool <= 0) {
        p.hcool = 0.5;
        for (let i = 0; i < r.helpers; i++) {
          const hx = p.x + (i === 0 ? -17 : 17);
          this.shots.push({ x: hx, y: p.y - 8, vx: 0, vy: -330 * this.sy, dmg: 0.5, pierce: false, splash: 0, spr: 'shot_ball', frame: 0, trav: 0,
            range: this.rangeFor(), far: Math.max(1, p.y - 8), echo: false, seen: null, counts: false, dead: false });
        }
      }
    }
    if (inp.jingle && playing) this.jingle();
  }

  private rangeFor(): number { return this.clime.range >= 1 ? Infinity : this.clime.range * this.player.y; }

  private volley(x: number, y: number, power: number, echo: boolean): void {
    const wdef = this.era.weapon, n = wdef.count[power]!, sp = wdef.spread[power]!;
    for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 7;
      const a = sp > 0 ? (n === 1 ? 0 : ((i - (n - 1) / 2) / ((n - 1) / 2)) * sp) + this.rng.range(-sp * 0.5, sp * 0.5) : 0;
      this.shots.push({
        x: x + off, y, vx: Math.sin(a) * wdef.speed * this.sy, vy: -Math.cos(a) * wdef.speed * this.sy,
        dmg: wdef.damage * (echo ? 0.25 : 1), pierce: wdef.pierce, splash: wdef.splash[power]!, spr: wdef.shot,
        frame: wdef.shot === 'shot_led' ? (this.run.fired + i) % 3 : 0, trav: 0, range: this.rangeFor(), far: Math.max(1, y), echo,
        seen: wdef.pierce ? [] : null, counts: !echo, dead: false,
      });
    }
    if (!echo) this.run.fired += n;
  }

  private jingle(): void {
    const r = this.run, p = this.player;
    if (r.jingles <= 0) { this.sfx('deny'); return; }
    r.jingles--;
    p.inv = Math.max(p.inv, 1.7);
    this.flash = 0.22; this.shakeAdd(5);
    this.ring.x = p.x; this.ring.y = p.y; this.ring.r = 4;
    this.clearBullets(true);
    for (const e of this.enemies) if (!e.dead && !e.inv && e.y > -10) this.hitEnemy(e, 4);
    if (this.boss && !this.boss.dead && !this.boss.entering) this.boss.damage(this, 8, { x: this.boss.x, y: this.boss.y, r: 1, k: 1 });
    this.sfx('jingle');
    this.float('JINGLE!', p.x, p.y - 24, 'q');
  }

  private clearBullets(score: boolean): void {
    for (const b of this.bullets) {
      b.dead = true;
      this.burst(b.x, b.y, 2, ['q', '6'], 30, 0);
      if (score) this.run.score += 10;
    }
  }

  // ------------------------------------------------------------------ director
  private launchWave(): void {
    const list = WAVES[this.stage.chapter];
    const idx = this.waveNo < list.length ? this.waveNo : 1 + ((this.waveNo - 1) % (list.length - 1));
    const cols = this.cols;
    let row = 0, delay = 0;
    for (const sq of list[idx]!) {
      const carriers = new Set<number>();
      while (carriers.size < Math.min(sq.carry, sq.n)) carriers.add(this.rng.int(0, sq.n - 1));
      let i = 0;
      while (i < sq.n) {
        const m = Math.min(cols, sq.n - i), start = Math.floor((cols - m) / 2);
        for (let j = 0; j < m; j++, i++) {
          const from = sq.from === 'S' ? (i % 2 ? 'R' : 'L') : sq.from;
          this.queue.push({ t: this.t + delay + i * 0.1, kind: sq.kind, col: start + j, row, from, carry: carriers.has(i) ? this.rng.int(0, 5) : -1 });
        }
        row++;
      }
      delay += 0.8;
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.waveNo++; this.waveT = 0;
  }

  private enter(q: Queued): void {
    const e = new Enemy(q.kind, this, 0, 0), { W, H } = this;
    e.col = q.col; e.row = q.row; e.carry = q.carry; e.state = 'enter'; e.t = 0;
    const s = this.slotPos(q.col, q.row);
    if (q.from === 'T') { const side = s.x < W / 2 ? -1 : 1; e.path = [s.x + side * 30, -20, s.x - side * 70, H * 0.5, s.x + side * 50, H * 0.34, 0, 0]; }
    else { const d = q.from === 'L' ? 1 : -1, x0 = q.from === 'L' ? -20 : W + 20; e.path = [x0, H * 0.22, W / 2 + d * W * 0.05, H * 0.66, W / 2 + d * W * 0.38, H * 0.14, 0, 0]; }
    e.x = e.path[0]!; e.y = e.path[1]!; e.dur = 1.9 / Math.sqrt(this.diff.speed);
    this.enemies.push(e);
  }

  private direct(): void {
    while (this.queue.length && this.queue[0]!.t <= this.t) this.enter(this.queue.shift()!);
    let formation = 0, diving = 0;
    const holders: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead || !e.def.formation) continue;
      formation++;
      if (e.state === 'dive') diving++;
      else if (e.state === 'hold' && e.def.dives) holders.push(e);
    }
    this.waveT += STEP;
    if (!this.queue.length && formation === 0) {
      this.waveGap -= STEP;
      if (this.waveGap <= 0) { this.launchWave(); this.waveGap = 1.3; }
      return;
    }
    // a wave that drags on gets pushier; the opening stage waits longer and sends one diver at a time
    const gentle = this.calm > 0.8, late = this.waveT > 34 + 26 * this.calm;
    this.diveT -= STEP * (late ? 2 : 1);
    if (this.diveT <= 0 && holders.length && this.player.dead <= 0) {
      const max = gentle ? (late ? 2 : 1) : 2 + (this.level >> 1) + (late ? 2 : 0);
      if (diving < max) {
        const thief = this.tree.count > 0 && this.rng.chance(0.45) ? holders.find((h) => h.kind === 'humbug') : undefined;
        beginDive(thief ?? this.rng.pick(holders), this);
      }
      this.diveT = Math.max(0.45, (1.9 - this.level * 0.12) / this.diff.fire) * this.rng.range(0.7, 1.3);
    }
  }

  private runSpecials(): void {
    if (this.phase !== 'trim' && this.phase !== 'boss') return;
    if (this.phase === 'boss' && this.calm > 0.8) return; // the first boss of a run fights alone
    for (const sp of this.specials) {
      if (this.t < sp.next) continue;
      sp.next = this.t + (sp.s[2] * this.rng.range(0.8, 1.2)) / (1 + this.level * 0.05) * (this.phase === 'boss' ? 1.6 : 1) * (1 + 1.2 * this.calm);
      if (this.enemies.length < 46) this.spawn(sp.s[0], 0, 0);
    }
  }

  // ------------------------------------------------------------------ combat
  hitEnemy(e: Enemy, dmg: number): void {
    e.hp -= dmg; e.flash = 0.08;
    e.def.onHit?.(e, this);
    if (e.hp <= 0.001) this.kill(e); else this.sfx('hit');
  }

  kill(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    const r = this.run;
    r.kills++;
    this.addScore(e.def.score);
    const g = spr(this.bank, e.def.spr, 0);
    // debris in the sprite's own colours
    for (let i = 0; i < 9 && this.parts.length < 420; i++) {
      const c = g.px[this.rng.int(0, g.px.length - 1)]!;
      if (!(c >>> 24)) continue;
      const a = this.rng.range(0, TAU), v = this.rng.range(30, 110), life = this.rng.range(0.3, 0.7);
      this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life, max: life, c, size: 2, grav: 160 });
    }
    this.sfx('pop'); this.shakeAdd(1);
    if (e.carry >= 0) { this.dropPickup('orn', e.x, e.y, e.carry); e.carry = -1; return; }
    if (this.phase === 'trim' || this.phase === 'boss') {
      this.sinceDrop++;
      if (this.sinceDrop >= this.nextDrop) { this.sinceDrop = 0; this.nextDrop = this.rng.int(9, 15); this.dropPickup(this.pickType(), e.x, e.y); }
    }
  }

  private pickType(): PickupType {
    const r = this.run;
    const opts: Array<[PickupType, number]> = [['power', r.power < 2 ? 4 : 0.5], ['cookie', 3], ['jingle', r.jingles < 5 ? 1.4 : 0],
      ['shield', r.shield ? 0 : 1.2], ['deer', r.helpers < 2 ? 1 : 0], ['life', 0.3]];
    let total = 0;
    for (const o of opts) total += o[1];
    let roll = this.rng.next() * total;
    for (const o of opts) { roll -= o[1]; if (roll <= 0) return o[0]; }
    return 'cookie';
  }

  private stepShots(): void {
    const boss = this.boss && !this.boss.dead ? this.boss : null;
    const circles = boss ? boss.circles() : null;
    for (const s of this.shots) {
      if (this.wind) s.vx += this.wind * STEP;
      s.x += s.vx * STEP; s.y += s.vy * STEP; s.trav += Math.abs(s.vy) * STEP;
      // past its range a shot is melting: it flies on, but shrinks to a third of its bite by the top of the sky
      const melt = s.trav > s.range ? 1 - 0.65 * clamp((s.trav - s.range) / Math.max(1, s.far - s.range), 0, 1) : 1;
      if (melt < 1 && (((this.t * 60) | 0) + ((s.x * 7) | 0)) % 9 === 0) this.parts.push({ x: s.x, y: s.y + 3, vx: 0, vy: 30, life: 0.3, max: 0.3, c: this.c('5'), size: 1, grav: 260 });
      if (s.y < -8 || s.x < -8 || s.x > this.W + 8) { s.dead = true; continue; }
      for (const e of this.enemies) {
        if (e.dead || e.inv) continue;
        const dx = e.x + e.ox - s.x, dy = e.y + e.oy - s.y, rr = e.def.r + 3;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (s.seen) { if (s.seen.includes(e.id)) continue; s.seen.push(e.id); }
        this.run.hits++;
        this.hitEnemy(e, s.dmg * melt);
        if (!s.pierce) { s.dead = true; break; }
      }
      if (!s.dead && circles && !(s.seen && s.seen.includes(-1))) {
        for (const c of circles) {
          const dx = c.x - s.x, dy = c.y - s.y, rr = c.r + 2;
          if (dx * dx + dy * dy > rr * rr) continue;
          if (c.k <= 0 || boss!.entering) {
            this.burst(s.x, s.y, 3, ['7', '8'], 50); this.sfx('clink'); s.dead = true;
            if (!boss!.entering) boss!.onDeflect(this, c, s.x, s.y);
          }
          else {
            this.run.hits++;
            boss!.damage(this, s.dmg * c.k * melt, c);
            this.burst(s.x, s.y, 3, ['q', '6'], 50);
            if (s.seen) s.seen.push(-1); else s.dead = true;
          }
          break;
        }
      }
      if (s.dead && s.splash > 0) {
        for (const e of this.enemies) {
          if (e.dead || e.inv) continue;
          const dx = e.x - s.x, dy = e.y - s.y;
          if (dx * dx + dy * dy < s.splash * s.splash) this.hitEnemy(e, 1);
        }
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.parts.push({ x: s.x, y: s.y, vx: Math.cos(a) * s.splash * 2.4, vy: Math.sin(a) * s.splash * 2.4, life: 0.32, max: 0.32, c: this.c(i % 2 ? 'o' : 'q'), size: 2, grav: 0 }); }
        this.sfx('boom'); this.shakeAdd(1);
      }
    }
  }

  private stepBullets(): void {
    const p = this.player, live = p.dead <= 0 && this.phase !== 'dead';
    for (const b of this.bullets) {
      b.t += STEP;
      b.vx += b.ax * STEP; b.vy += b.ay * STEP;
      b.x += b.vx * STEP; b.y += b.vy * STEP;
      if (b.y > this.groundAt(b.x) + 2 || b.y < -30 || b.x < -12 || b.x > this.W + 12) { b.dead = true; continue; }
      if (live) {
        const dx = b.x - p.x, dy = b.y - p.y, rr = b.r + HURT;
        if (dx * dx + dy * dy < rr * rr) { b.dead = true; this.hurtBy = b.spr; this.hurtPlayer(); }
      }
    }
  }

  private stepContacts(): void {
    const p = this.player;
    if (p.dead > 0 || this.phase === 'dead') return;
    for (const e of this.enemies) {
      if (e.dead || e.inv) continue;
      const dx = e.x + e.ox - p.x, dy = e.y + e.oy - p.y, rr = e.def.r + HURT;
      if (dx * dx + dy * dy < rr * rr) {
        if (p.inv <= 0) { this.hurtBy = e.kind; this.hurtPlayer(); if (e.def.hp <= 2) this.kill(e); }
        break;
      }
    }
    if (this.boss && !this.boss.dead && !this.boss.entering) for (const c of this.boss.hurt()) {
      const dx = c.x - p.x, dy = c.y - p.y, rr = c.r + HURT - 0.5;
      if (dx * dx + dy * dy < rr * rr) { this.hurtBy = 'boss'; this.hurtPlayer(); break; }
    }
  }

  hurtPlayer(): void {
    const p = this.player, r = this.run;
    if (p.inv > 0 || p.dead > 0 || this.phase === 'bossdead' || this.phase === 'clear' || this.phase === 'dead') return;
    if (r.shield) {
      r.shield = false; p.inv = 1.3;
      this.burst(p.x, p.y, 16, ['4', '5', '6'], 100);
      this.sfx('shieldpop');
      return;
    }
    p.dead = 1.5; r.lives--; r.deaths++; r.streak = 0;
    r.power = Math.max(0, r.power - 1); r.helpers = Math.max(0, r.helpers - 1);
    this.burst(p.x, p.y, 34, ['l', 'm', '6', 'p', 'q'], 150);
    this.shakeAdd(9); this.flash = 0.12;
    this.sfx('die');
  }

  private stepPickups(): void {
    const p = this.player;
    for (const k of this.pickups) {
      k.t += STEP;
      const gy = this.groundAt(k.x) - 5;
      if (k.rest < 0) {
        if (this.wind) k.vx = approach(k.vx, this.wind * 0.35, 60 * STEP);
        k.x = clamp(k.x + (k.vx + Math.sin(k.t * 3.2) * 9) * STEP, 6, this.W - 6);
        k.y += k.vy * STEP;
        if (k.y >= gy) {
          k.y = gy;
          if (k.type === 'orn') {
            k.dead = true; this.run.smashed++; this.streakBreak();
            this.burst(k.x, k.y, 12, [ORN_KEYS[k.frame]!, '6', '5'], 90);
            this.sfx('smash');
            this.float('SMASH', k.x, k.y - 12, '8');
            continue;
          }
          k.rest = 0;
        }
      } else { k.rest += STEP; if (k.rest > 3.2) { k.dead = true; continue; } }
      if (p.dead > 0) continue;
      const dx = k.x - p.x, dy = k.y - (p.y - 2);
      if (dx * dx + dy * dy < 14 * 14) { k.dead = true; this.collect(k); }
    }
  }

  private collect(k: Pickup): void {
    const r = this.run, p = this.player;
    switch (k.type) {
      case 'orn': {
        const T = this.tree;
        r.caught++; r.streak++;
        const pts = 250 * Math.min(5, r.streak);
        this.addScore(pts);
        this.float(r.streak > 1 ? `${pts} X${Math.min(5, r.streak)}` : String(pts), p.x, p.y - 22, 'q');
        this.sfx('catch', 1 + Math.min(5, r.streak) * 0.08);
        if (T.count < T.quota) { T.slots[T.count]!.frame = k.frame; T.count++; }
        break;
      }
      case 'power':
        if (r.power < 2) { r.power++; this.float(this.era.weapon.name + ' +', p.x, p.y - 22, 'i'); } else { this.addScore(1000); this.float('1000', p.x, p.y - 22, 'q'); }
        this.sfx('power'); break;
      case 'shield': r.shield = true; this.float('SNOW GLOBE', p.x, p.y - 22, '5'); this.sfx('power'); break;
      case 'jingle': r.jingles = Math.min(5, r.jingles + 1); this.float('+1 JINGLE', p.x, p.y - 22, 'p'); this.sfx('power'); break;
      case 'life': r.lives++; this.float('EXTRA SLEIGH!', p.x, p.y - 22, 'i'); this.sfx('extra'); break;
      case 'deer':
        if (r.helpers < 2) { r.helpers++; this.float(r.helpers === 1 ? 'DASHER JOINS' : 'DANCER JOINS', p.x, p.y - 22, 'e'); } else this.addScore(1000);
        this.sfx('power'); break;
      case 'cookie': this.addScore(300); this.float('300', p.x, p.y - 22, 'e'); this.sfx('cookie'); break;
    }
  }

  private stepFx(): void {
    for (const q of this.parts) { q.life -= STEP; q.vy += q.grav * STEP; q.x += q.vx * STEP; q.y += q.vy * STEP; }
    if (this.parts.length) this.parts = this.parts.filter((q) => q.life > 0);
    for (const f of this.floats) { f.life -= STEP; f.y -= 22 * STEP; }
    if (this.floats.length) this.floats = this.floats.filter((f) => f.life > 0);
    if (this.ring.r >= 0) { this.ring.r += 420 * STEP; if (this.ring.r > Math.max(this.W, this.H)) this.ring.r = -1; }
    const fl = this.flakes, n = fl.length / 3, up = this.weather === 'ember';
    for (let i = 0; i < n; i++) {
      const k = fl[i * 3 + 2]!;
      fl[i * 3]! += (this.wind * 0.4 + Math.sin(this.t * 1.3 + i) * 6) * k * STEP;
      fl[i * 3 + 1]! += (up ? -22 : this.weather === 'snow' ? 34 : 20) * k * STEP;
      if (fl[i * 3 + 1]! > this.H) { fl[i * 3 + 1] = -2; fl[i * 3] = this.rng.range(0, this.W); }
      if (fl[i * 3 + 1]! < -3) { fl[i * 3 + 1] = this.H; fl[i * 3] = this.rng.range(0, this.W); }
      if (fl[i * 3]! < 0) fl[i * 3]! += this.W; else if (fl[i * 3]! >= this.W) fl[i * 3]! -= this.W;
    }
  }

  private setPhase(p: Phase): void { this.phase = p; this.phaseT = 0; }

  /** Waves launched so far in this stage. */
  get wave(): number { return this.waveNo; }

  /** Continue after the last sleigh: the caller refills `run.lives`; the fight resumes where it stopped. */
  revive(): void {
    if (this.phase !== 'dead') return;
    const p = this.player;
    this.phase = this.deadFrom; this.phaseT = 0;
    p.dead = 0; p.inv = 3; p.vx = 0;
    this.clearBullets(false);
    if (this.phase === 'warn') this.sfx('warn');
    else this.audio.music(this.boss && !this.boss.dead ? this.boss.meta.song : this.chapter.song, this.era.id);
  }

  private stepPhase(): void {
    switch (this.phase) {
      case 'intro':
        if (this.phaseT >= 2) {
          if (this.stage.bossOnly) { this.setPhase('warn'); this.beginWarn(); } else this.setPhase('trim');
        }
        break;
      case 'trim':
        if (this.tree.count >= this.tree.quota) { this.setPhase('warn'); this.beginWarn(); }
        break;
      case 'warn':
        if (this.phaseT >= 3.4) {
          this.boss = makeBoss(this.stage.boss, this);
          this.setPhase('boss');
          this.audio.music(this.boss.meta.song, this.era.id);
        }
        break;
      case 'boss': {
        const b = this.boss!;
        this.audio.tempo(1 + (1 - b.frac) * 0.45);
        if (b.hp <= 0 && !b.dead) {
          b.dead = true;
          this.setPhase('bossdead');
          this.clearBullets(true);
          for (const e of this.enemies) this.kill(e);
          this.addScore(b.meta.score);
          this.float(String(b.meta.score), b.x, b.y - 20, 'q');
          this.shakeAdd(12); this.flash = 0.3;
          this.sfx('bossdie');
          this.audio.music(null);
        }
        break;
      }
      case 'bossdead':
        if (this.phaseT >= 3) { this.boss = null; this.setPhase('clear'); this.sfx('fanfare'); }
        break;
      default: break;
    }
  }

  private beginWarn(): void {
    this.queue.length = 0;
    for (const e of this.enemies) { e.state = 'flee'; e.vy = -20; e.vx = (e.x < this.W / 2 ? -1 : 1) * 30; e.inv = true; if (e.carry >= 0) e.carry = -1; }
    this.clearBullets(false);
    this.audio.music(null);
    this.sfx('warn');
  }

  // ------------------------------------------------------------------ draw
  draw(dst: Surface): void {
    this.surf = dst;
    const t = this.t, p = this.player;
    dst.copy(this.backdrop.base, 0, 0);
    this.backdrop.animate(dst, t);
    this.drawWeather(dst, 0);
    if (this.clime.range < 1) {
      // where the sun starts to win: past this line shots melt, and hit softer the further they go
      const y = p.y - this.rangeFor();
      for (let x = ((t * 14) | 0) % 8; x < this.W; x += 8) dst.shade(x, y + Math.sin(x * 0.2 + t * 3) * 1.5, 3, 1, this.c('q'), 0.5);
    }
    this.drawTree(dst);
    for (const k of this.pickups) {
      if (k.rest > 2.2 && ((t * 12) | 0) % 2) continue;
      const g = spr(this.bank, PICK_SPR[k.type], k.frame);
      dst.blit(g, k.x - (g.w >> 1), k.y - (g.h >> 1) + (k.rest >= 0 ? 0 : Math.sin(k.t * 6) * 1));
    }
    for (const e of this.enemies) {
      e.def.under?.(e, this);
      if (e.kind === 'coconut' && e.a > 0) continue;
      const g = spr(this.bank, e.def.spr, e.frame), x = e.x + e.ox - (g.w >> 1), y = e.y + e.oy - (g.h >> 1);
      if (e.carry >= 0) { const o = spr(this.bank, 'orn', e.carry); dst.blit(o, e.x + e.ox - (o.w >> 1), y + g.h - 4); }
      if (e.flash > 0) dst.blit(g, x, y, false, false, this.c('6'));
      else if (e.alpha < 1) dst.blitA(g, x, y, e.alpha);
      else dst.blit(g, x, y, e.vx < 0 && !e.def.formation);
    }
    this.boss?.draw(dst, this);
    for (const s of this.shots) {
      const g = spr(this.bank, s.spr, s.frame);
      const melting = s.trav > s.range;
      if (melting) dst.blitA(g, s.x - (g.w >> 1), s.y - (g.h >> 1), 0.85 - 0.5 * clamp((s.trav - s.range) / Math.max(1, s.far - s.range), 0, 1));
      else if (s.echo) dst.blitA(g, s.x - (g.w >> 1), s.y - (g.h >> 1), 0.5);
      else dst.blit(g, s.x - (g.w >> 1), s.y - (g.h >> 1));
    }
    if (p.dead <= 0 && this.phase !== 'dead' && !(p.inv > 0 && ((t * 16) | 0) % 2)) {
      const g = spr(this.bank, 'p_' + this.era.id, 0);
      dst.blit(g, p.x - (g.w >> 1), p.y + 9 - g.h + 1);
      for (let i = 0; i < this.run.helpers; i++) {
        const d = spr(this.bank, 'deer', 0);
        dst.blit(d, p.x + (i === 0 ? -17 : 17) - (d.w >> 1), p.y - 6 + Math.sin(t * 5 + i * 2) * 2 - (d.h >> 1));
      }
      if (this.run.shield) { dst.circO(p.x, p.y - 1, 12, this.c('5')); if (((t * 8) | 0) % 2) dst.circO(p.x, p.y - 1, 13, this.c('4')); }
    }
    for (const b of this.bullets) { const g = spr(this.bank, b.spr, 0); dst.blit(g, b.x - (g.w >> 1), b.y - (g.h >> 1)); }
    if (this.ring.r >= 0) { dst.circO(this.ring.x, this.ring.y, this.ring.r, this.c('q')); dst.circO(this.ring.x, this.ring.y, this.ring.r * 0.86, this.c('p')); }
    for (const q of this.parts) dst.rect(q.x, q.y, q.size, q.size, q.c);
    this.drawWeather(dst, 1);
    if (this.flash > 0) dst.shade(0, 0, this.W, this.H, this.c('6'), Math.min(0.7, this.flash * 2.6));
  }

  private drawWeather(dst: Surface, layer: number): void {
    const fl = this.flakes, n = fl.length / 3;
    if (!n) return;
    const key = this.weather === 'ember' ? 'o' : this.weather === 'ash' ? '9' : '6';
    const c = this.c(key), c2 = this.c(this.weather === 'ember' ? 'w' : '7');
    for (let i = layer; i < n; i += 2) {
      const k = fl[i * 3 + 2]!;
      if (k > 0.82 && this.weather !== 'ash') dst.rect(fl[i * 3]!, fl[i * 3 + 1]!, 2, 2, c);
      else dst.pset(fl[i * 3]!, fl[i * 3 + 1]!, i % 5 === 0 ? c2 : c);
    }
  }

  private drawTree(dst: Surface): void {
    const T = this.tree, cx = T.x, by = T.baseY, top = by - T.h, t = this.t;
    const lit = T.count >= T.quota, snowy = this.clime.id !== 'beach';
    dst.rect(cx - 2, by - 6, 5, 6, this.c('c')); dst.rect(cx - 2, by - 6, 1, 6, this.c('b'));
    const span = by - 5 - top;
    for (let y = top; y < by - 5; y++) {
      const v = (y - top) / span, saw = (v * 4) % 1;
      const hw = Math.max(1, Math.round((T.w / 2) * v * (0.68 + 0.32 * saw)));
      dst.rect(cx - hw, y, hw * 2 + 1, 1, this.c('h'));
      dst.rect(cx - hw, y, Math.max(1, hw >> 1), 1, this.c('g'));
      if (hw > 3) dst.pset(cx + hw - 1 - ((y * 3) % 3), y, this.c('i'));
      if (snowy && saw > 0.84) dst.rect(cx - hw, y, hw * 2 + 1, 1, this.c('7'));
    }
    for (let i = 0; i < T.quota; i++) {
      const s = T.slots[i]!;
      if (i < T.count) {
        dst.rect(s.x - 2, s.y - 1, 4, 4, this.c('0'));
        dst.rect(s.x - 1, s.y, 3, 3, this.c(ORN_KEYS[s.frame]!));
        dst.pset(s.x - 1, s.y, this.c('6'));
        if (lit && Math.sin(t * 6 + i * 1.9) > 0.3) dst.pset(s.x + 1, s.y + 2, this.c('q'));
      } else dst.pset(s.x, s.y + 1, this.c('g'));
    }
    const star = spr(this.bank, 'star', 0), sx = cx - (star.w >> 1), sy = top - star.h + 3;
    if (lit) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 8);
      dst.shade(cx - 9, sy - 3, 19, star.h + 6, this.c('q'), 0.12 + 0.1 * pulse);
      dst.blit(star, sx, sy);
      const r = 8 + pulse * 3;
      for (let a = 0; a < 8; a++) { const an = (a / 8) * TAU + t; dst.pset(cx + Math.cos(an) * r, sy + 5 + Math.sin(an) * r, this.c('q')); }
    } else dst.blit(star, sx, sy, false, false, this.c('9'));
  }
}
