// KRAMPUS, the finale. Three acts: birch and chains, tongue and basket, then enraged (stomps, leaps, both
// hands at once). Every attack draws its warning before anything can hurt.
import type { Surface } from '../../core/surface.ts';
import { approach, clamp } from '../../core/util.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import { beginDive } from '../enemies.ts';
import { spr } from '../sprites.ts';
import type { World } from '../world.ts';

type Mode = 'rest' | 'sweep' | 'chains' | 'combo' | 'tongue' | 'leap' | 'stomp' | 'roar';

const CYCLES: ReadonlyArray<ReadonlyArray<Mode>> = [
  ['sweep', 'chains'],
  ['tongue', 'chains', 'tongue', 'sweep'],
  ['stomp', 'leap', 'combo', 'tongue', 'leap', 'combo'],
];
const BARKS = ['', 'INTO THE SACK!', 'NO MORE COOKIES!'];

const T_FACE = 1, T_BASKET = 9;
/** Warning times, in seconds. */
const SWEEP_WARN = 0.6, DROP_WARN = 0.65, TONGUE_WARN = 0.75, TONGUE_OUT = 0.4, TONGUE_HOLD = 0.5, LEAP_WARN = 0.8;

interface Drop { x: number; t: number; spike: boolean }
interface Sweep { t: number; xs: number[]; volleys: number }
interface Hop { x: number; dir: number; n: number; t: number }
interface Loose { x: number; y: number; vx: number; vy: number }

export class Krampus extends Boss {
  private stage = 0;
  private mode: Mode = 'rest';
  private modeT = 0;
  private restFor = 1;
  private cycle = 0;
  private sway = 0;
  private wince = 0;
  private strike = 0;
  private jabbed = false;
  private tx = 0;
  private tipY = 0;
  private sweep: Sweep | null = null;
  private drops: Drop[] = [];
  private hops: Hop[] = [];
  private basket: { x: number; y: number; hp: number; hold: number; up: boolean; flash: number } | null = null;
  private basketT = 1.5;
  private impT = 3;
  private bells: Loose[] = [];
  private cookies: Loose[] = [];
  private fallen: Loose | null = null;
  private act = 0;

  constructor(w: World) { super(w, 'krampus'); }

  override homeY(w: World): number {
    // where shots melt (beach) he has to stoop to where they can still reach him
    const reach = w.clime.range < 1 ? (w.H - 22) * (1 - w.clime.range) - 4 : 0;
    return Math.max(64, w.H * 0.21, reach);
  }

  private rage(): boolean { return this.stage >= 2; }

  // ------------------------------------------------------------------ the fight
  step(w: World): void {
    const speed = 1 + this.stage * 0.18;
    this.modeT += STEP;
    if (this.wince > 0) this.wince -= STEP;
    if (this.strike > 0) this.strike -= STEP;

    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage && this.mode === 'rest') {
      this.stage++;
      this.set('roar');
      this.drops = []; this.hops = []; this.sweep = null;
      if (this.basket) this.basket.up = true;
      w.float(BARKS[this.stage]!, this.x, this.y + 34, 'm');
      w.sfx('growl'); w.shakeAdd(10); w.flash = 0.18;
    }

    const home = this.homeY(w);
    switch (this.mode) {
      case 'rest':
        this.drift(w, speed, home);
        if (this.modeT >= this.restFor / (speed * w.diff.fire)) this.begin(w);
        break;
      case 'roar':
        this.x = approach(this.x, w.W / 2, 90 * w.sx * STEP);
        this.y = home + Math.sin(this.modeT * 55) * 2;
        if (w.rng.chance(0.3)) w.burst(this.x + w.rng.range(-22, 22), this.y - 6, 3, this.rage() ? ['o', 'q', 'l'] : ['8', '7'], 90);
        if (this.modeT >= 1.5) { this.cycle = 0; this.rest(0.3); }
        break;
      case 'sweep':
        this.y = approach(this.y, home, 40 * STEP);
        if (!this.sweep) this.rest(0.9);
        break;
      case 'chains':
        this.drift(w, speed * 0.5, home);
        if (this.modeT >= DROP_WARN + 0.7) this.rest(0.8);
        break;
      case 'combo':
        this.drift(w, speed * 0.4, home);
        if (this.modeT >= 0.5 && !this.jabbed) { this.jabbed = true; this.startSweep(w); }
        if (this.jabbed && !this.sweep && this.modeT > 1.8) this.rest(0.8);
        break;
      case 'tongue': this.stepTongue(w, home); break;
      case 'leap': this.stepLeap(w, home); break;
      case 'stomp': this.stepStomp(w, home); break;
    }

    this.stepSweep(w);
    this.stepDrops(w);
    this.stepHops(w);
    if (this.stage >= 1 && this.mode !== 'roar') { this.stepBasket(w); this.stepImps(w); }
    else if (this.basket) this.stepBasket(w);
    if (this.rage() && w.rng.chance(0.25)) {
      const s = w.rng.chance(0.5) ? 1 : -1;
      w.burst(this.x + s * w.rng.range(18, 30), this.y - w.rng.range(14, 28), 1, ['o', 'q', 'm'], 18, -60);
    }
  }

  private set(m: Mode): void { this.mode = m; this.modeT = 0; this.act = 0; this.jabbed = false; }
  private rest(t: number): void { this.set('rest'); this.restFor = t; }

  private drift(w: World, speed: number, home: number): void {
    this.sway += STEP * 0.75 * speed;
    const tx = w.W / 2 + Math.sin(this.sway) * Math.max(0, w.W / 2 - 46);
    this.x = approach(this.x, tx, 110 * w.sx * speed * STEP);
    this.y = approach(this.y, home + Math.sin(this.t * 2.3) * 3, 70 * STEP);
    // a lump of coal for anyone standing still
    this.act += STEP * w.diff.fire;
    if (this.act >= 0.8 - this.stage * 0.08) {
      this.act = 0;
      w.fireAimed('eb_coal', this.x, this.y + 8, w.bs(1.15), this.stage === 1 ? 3 : 1, 0.55);
      w.sfx('shoot2');
    }
  }

  private begin(w: World): void {
    const list = CYCLES[this.stage]!;
    const m = list[this.cycle++ % list.length]!;
    this.set(m);
    if (m === 'sweep') this.startSweep(w);
    else if (m === 'chains' || m === 'combo') this.startChains(w);
    else if (m === 'tongue') { this.tx = clamp(w.player.x, 18, w.W - 18); w.sfx('warn'); }
  }

  // ---- birch sweep: a line passes over the ground, then twigs fly down it
  private startSweep(w: World): void {
    const gap = (this.rage() ? 28 : 33), half = Math.ceil((95 * w.sx) / gap), px = w.player.x;
    const xs: number[] = [];
    for (let i = -half; i <= half; i++) { const x = px + i * gap; if (x > 4 && x < w.W - 4) xs.push(x); }
    if (px < w.W / 2) xs.reverse();
    this.sweep = { t: 0, xs, volleys: this.stage >= 1 ? 2 : 1 };
    w.sfx('warn');
  }

  private hand(): { x: number; y: number } { return { x: this.x - 25, y: this.y - 6 }; }

  private stepSweep(w: World): void {
    const sw = this.sweep;
    if (!sw) return;
    sw.t += STEP;
    if (sw.t < SWEEP_WARN) return;
    const h = this.hand(), v = w.bs(1.55);
    for (const x of sw.xs) {
      const dx = x - h.x, dy = w.groundAt(x) - 9 - h.y, d = Math.hypot(dx, dy) || 1;
      const lean = dx / Math.max(1, dy);
      const sprite = lean < -0.35 ? 'b_krampus_twigl' : lean > 0.35 ? 'b_krampus_twigr' : 'b_krampus_twig';
      w.fire(sprite, h.x, h.y, (dx / d) * v, (dy / d) * v, { r: 2 });
    }
    this.strike = 0.35;
    w.sfx('whoosh');
    if (--sw.volleys > 0) {
      // the backhand falls between where the first one did
      const gap = sw.xs.length > 1 ? Math.abs(sw.xs[1]! - sw.xs[0]!) : 30;
      sw.xs = sw.xs.map((x) => x + gap / 2).filter((x) => x < w.W - 4);
      sw.t = SWEEP_WARN - 0.55;
    } else this.sweep = null;
  }

  // ---- chains and stalactites: both are columns that are marked first
  private startChains(w: World): void {
    const n = Math.max(6, Math.floor((w.W - 12) / 30)), lw = (w.W - 12) / n;
    const lane = clamp(Math.floor((w.player.x - 6) / lw), 0, n - 1);
    // one safe lane within reach of the sleigh, one anywhere else
    const near = lane === 0 ? 1 : lane === n - 1 ? n - 2 : lane + (w.rng.chance(0.5) ? 1 : -1);
    let far = w.rng.int(0, n - 1);
    while (far === near || far === lane) far = (far + 1) % n;
    const pool: number[] = [];
    for (let i = 0; i < n; i++) if (i !== near && i !== far && i !== lane) pool.push(i);
    const count = Math.min(pool.length, 3 + this.stage + (n > 10 ? 2 : 0));
    const picks = [lane];
    for (let i = 0; i < count; i++) picks.push(...pool.splice(w.rng.int(0, pool.length - 1), 1));
    for (const i of picks) this.drops.push({ x: 6 + (i + 0.5) * lw, t: 0, spike: false });
    w.sfx('bell');
  }

  private startSpikes(w: World): void {
    const xs = [clamp(w.player.x, 8, w.W - 8)];
    const count = 6 + Math.floor(Math.max(0, w.W - 240) / 50);
    for (let tries = 0; tries < 60 && xs.length < count; tries++) {
      const x = w.rng.range(8, w.W - 8);
      if (xs.every((o) => Math.abs(o - x) >= 27)) xs.push(x);
    }
    for (const x of xs) this.drops.push({ x, t: -w.rng.range(0, 0.25), spike: true });
  }

  private stepDrops(w: World): void {
    if (!this.drops.length) return;
    for (const d of this.drops) {
      d.t += STEP;
      if (d.t < DROP_WARN || d.t - STEP >= DROP_WARN) continue;
      if (d.spike) w.fire('b_krampus_spike', d.x, 10, 0, 70 * w.sy, { ay: 360 * w.sy, r: 3 });
      else {
        const vy = 95 * w.sy, ay = 270 * w.sy;
        w.fire('b_krampus_bell', d.x, 7, 0, vy, { ay, r: 3.5 });
        for (let i = 1; i <= 4; i++) w.fire('b_krampus_link', d.x, 7 - i * 8, 0, vy, { ay, r: 2 });
      }
    }
    // the marker stays while the thing is still in the air
    this.drops = this.drops.filter((d) => d.t < DROP_WARN + (d.spike ? 0.8 : 1));
  }

  // ---- tongue
  private mouthY(): number { return this.y + 6; }

  private stepTongue(w: World, home: number): void {
    const t = this.modeT, fast = this.rage() ? 0.08 : 0;
    this.y = approach(this.y, home - (t < TONGUE_WARN - fast ? 7 : -4), 60 * STEP);
    this.x += (this.tx - this.x) * Math.min(1, 6 * STEP);
    const out = t - (TONGUE_WARN - fast);
    if (out < 0) { this.tipY = 0; return; }
    const from = this.mouthY(), floor = w.groundAt(this.tx) - 6;
    if (this.act === 0) {
      this.act = 1;
      // two beads, so the column has no gap between one step and the next
      for (const up of [0, 18]) w.fire('b_krampus_tongue', this.tx, from - up, 0, (floor - from) / TONGUE_OUT, { r: 4 });
      w.sfx('chomp');
    }
    if (out < TONGUE_OUT) this.tipY = from + (floor - from) * (out / TONGUE_OUT);
    else if (out < TONGUE_OUT + TONGUE_HOLD) {
      this.tipY = floor;
      if (this.act === 1) { this.act = 2; w.shakeAdd(4); w.sfx('thud'); w.burst(this.tx, floor + 4, 14, ['l', 'm', '8'], 80); }
    } else if (out < TONGUE_OUT + TONGUE_HOLD + 0.25) this.tipY = floor + (from - floor) * ((out - TONGUE_OUT - TONGUE_HOLD) / 0.25);
    else {
      this.tipY = 0;
      // enraged, he licks twice
      if (this.rage() && !this.jabbed) { this.modeT = 0.05; this.act = 0; this.jabbed = true; this.tx = clamp(w.player.x, 18, w.W - 18); }
      else this.rest(this.stage === 1 ? 0.7 : 0.5);
    }
  }

  // ---- leap: shadow, jump, land, shockwaves hop away along the ground
  private stepLeap(w: World, home: number): void {
    const t = this.modeT;
    if (this.act === 0) {
      if (t < LEAP_WARN - 0.25) this.tx = clamp(w.player.x, 30, w.W - 30);
      this.x += (this.tx - this.x) * Math.min(1, 5 * STEP);
      this.y = approach(this.y, home - 16, 50 * STEP);
      if (t >= LEAP_WARN) { this.act = 1; w.sfx('whoosh'); }
    } else if (this.act === 1) {
      this.x += (this.tx - this.x) * Math.min(1, 12 * STEP);
      this.y += 540 * w.sy * STEP;
      const floor = w.groundAt(this.tx) - 29;
      if (this.y >= floor) {
        this.y = floor; this.x = this.tx; this.act = 2; this.modeT = 0;
        w.shakeAdd(11); w.sfx('slam');
        w.burst(this.x, this.y + 28, 28, ['8', '9', 'e', 'o'], 140);
        for (const dir of [-1, 1]) this.hops.push({ x: this.x + dir * 24, dir, n: 5, t: 0 });
      }
    } else if (this.act === 2) {
      if (t >= 0.8) this.act = 3;
    } else {
      this.y -= 130 * w.sy * STEP;
      if (this.y <= home) { this.y = home; this.rest(0.7); }
    }
  }

  /** One hop: low enough to hit, high enough to sit under. */
  private arc(w: World): { g: number; up: number; air: number } {
    const g = 430 * w.sy, up = Math.sqrt(2 * g * 30);
    return { g, up, air: (2 * up) / g };
  }

  private stepHops(w: World): void {
    if (!this.hops.length) return;
    const { g, up, air } = this.arc(w), vx = 62 * w.sx;
    for (const h of this.hops) {
      h.t -= STEP;
      if (h.t > 0 || h.n <= 0) continue;
      h.n--; h.t = air;
      if (h.x < 2 || h.x > w.W - 2) { h.n = 0; continue; }
      w.fire('eb_fire', h.x, w.groundAt(h.x) - 3, h.dir * vx, -up, { ay: g, r: 2.5 });
      h.x += h.dir * vx * air;
    }
    this.hops = this.hops.filter((h) => h.n > 0);
  }

  // ---- stomp: the cavern answers
  private stepStomp(w: World, home: number): void {
    const t = this.modeT;
    this.x = approach(this.x, w.W / 2, 60 * w.sx * STEP);
    const beat = this.act >> 1, start = beat * 0.95;
    if (beat >= 2) { if (t > 2.2) this.rest(0.6); this.y = approach(this.y, home, 60 * STEP); return; }
    if (t < start + 0.4) this.y = approach(this.y, home - 12, 45 * STEP);
    else if (this.act % 2 === 0) { this.act++; w.shakeAdd(10); w.sfx('slam'); this.startSpikes(w); }
    else { this.y = approach(this.y, home + 7, 260 * STEP); if (t > start + 0.7) this.act++; }
  }

  // ---- the basket: it cannot kill, but it can steal, and it can be shot
  private stepBasket(w: World): void {
    let b = this.basket;
    if (!b) {
      this.basketT -= STEP * w.diff.fire;
      if (this.basketT > 0 || this.mode === 'leap' || this.mode === 'roar') return;
      b = this.basket = { x: this.x + 24, y: this.y - 8, hp: 5, hold: 0.9, up: false, flash: 0 };
      w.sfx('bell');
      return;
    }
    if (b.flash > 0) b.flash -= STEP;
    const floor = w.groundAt(b.x) - 11;
    if (b.up) {
      b.y -= 190 * w.sy * STEP;
      b.x = approach(b.x, this.x + 24, 120 * w.sx * STEP);
      if (b.y <= this.y - 8) { this.basket = null; this.basketT = this.rage() ? 7 : 4.5; }
      return;
    }
    b.x = approach(b.x, w.player.x, 42 * w.sx * STEP);
    if (b.y < floor) b.y = Math.min(floor, b.y + 78 * w.sy * STEP);
    else if ((b.hold -= STEP) <= 0) b.up = true;
    const p = w.player;
    if (p.dead <= 0 && Math.abs(b.x - p.x) < 13 && Math.abs(b.y - p.y) < 13) {
      b.up = true;
      if (w.run.lives > 1) {
        w.run.lives--;
        p.inv = Math.max(p.inv, 1.2);
        w.float('INTO THE BASKET!', clamp(p.x, 50, w.W - 50), p.y - 24, 'm');
        w.sfx('chomp'); w.shakeAdd(5);
      } else { w.float('EMPTY POCKETS', clamp(p.x, 45, w.W - 45), p.y - 24, '7'); w.sfx('bah'); }
    }
  }

  private stepImps(w: World): void {
    let alive = 0;
    for (const e of w.enemies) {
      if (e.dead || e.kind !== 'imp') continue;
      alive++;
      if (e.state === 'hold' && e.t > 1.4 && this.mode === 'rest') beginDive(e, w);
    }
    this.impT -= STEP * w.diff.fire;
    if (this.impT > 0) return;
    this.impT = this.rage() ? 8 : 6;
    for (let i = 0; i < 2 && alive + i < 4; i++) {
      const e = w.spawn('imp', this.x + (i ? 30 : -30), -10);
      e.state = 'return'; e.t = 0; e.row = 0;
      e.col = w.rng.int(0, w.cols - 1);
    }
    w.sfx('growl');
  }

  // ------------------------------------------------------------------ being hit, and hitting
  override damage(w: World, dmg: number, c: HitCircle): void {
    this.hp -= dmg;
    w.sfx('bosshit');
    const b = this.basket;
    if (c.tag === T_BASKET && b) {
      b.flash = 0.035;
      b.hp -= dmg;
      if (b.hp <= 0 && !b.up) { b.up = true; w.float('BACK YOU GO', b.x, b.y - 16, 'q'); w.sfx('boing'); }
      return;
    }
    this.flash = 0.035;
    if (c.tag === T_FACE && w.rng.chance(0.12)) this.wince = 0.18;
  }

  override onDeflect(w: World, _c: HitCircle, x: number, y: number): void {
    w.burst(x, y, 3, ['q', 'e'], 60);
  }

  circles(): HitCircle[] {
    const { x, y } = this, out: HitCircle[] = [], b = this.basket;
    if (b) out.push({ x: b.x, y: b.y, r: 9, k: 1, tag: T_BASKET });
    for (const s of [-1, 1]) {
      out.push({ x: x + s * 26, y: y - 17, r: 4, k: 0 });
      out.push({ x: x + s * 23, y: y - 26, r: 4, k: 0 });
      out.push({ x: x + s * 14, y: y - 12, r: 3, k: 0 });
    }
    out.push({ x, y: y - 2, r: 8, k: 1.5, tag: T_FACE });
    for (const s of [-1, 1]) {
      out.push({ x: x + s * 15, y: y + 1, r: 8, k: 1 });
      out.push({ x: x + s * 10, y: y + 17, r: 7, k: 1 });
    }
    return out;
  }

  override hurt(): HitCircle[] {
    const { x, y } = this;
    const out: HitCircle[] = [{ x, y, r: 13, k: 1 }];
    for (const s of [-1, 1]) out.push({ x: x + s * 14, y: y + 2, r: 8, k: 1 }, { x: x + s * 9, y: y + 19, r: 8, k: 1 });
    if (this.mode === 'tongue' && this.tipY > 0) {
      for (let ty = this.tipY; ty > this.mouthY() + 12; ty -= 8) out.push({ x: this.tx, y: ty, r: 4, k: 1 });
    }
    return out;
  }

  // ------------------------------------------------------------------ death: bells, basket, cookies
  override whileDead(w: World): void {
    const t = this.deadT, ground = w.groundAt(this.x);
    if (!this.fallen) {
      this.drops = []; this.hops = []; this.sweep = null; this.tipY = 0;
      this.fallen = this.basket ? { x: this.basket.x, y: this.basket.y, vx: 0, vy: -30 } : { x: this.x + 24, y: this.y - 8, vx: 34, vy: -70 };
      this.basket = null;
      w.sfx('growl'); w.flash = 0.25; w.shakeAdd(10);
    }
    if (t < 0.9) {
      this.x += Math.sin(t * 70) * 1.2;
      if (this.bells.length < 7 && t > 0.15 + this.bells.length * 0.09) {
        const s = this.bells.length % 2 ? 1 : -1;
        this.bells.push({ x: this.x + s * w.rng.range(6, 22), y: this.y + w.rng.range(2, 14), vx: s * w.rng.range(15, 75), vy: -w.rng.range(50, 140) });
        w.sfx('bell'); w.burst(this.x + s * 14, this.y + 8, 8, ['q', 'p', '6'], 70);
      }
    } else if (t < 2.25) this.y = Math.min(ground - 29, this.y + (20 + (t - 0.9) * 260) * w.sy * STEP);
    const fall = (o: Loose, floor: number, keep: number): void => {
      o.vy += 320 * STEP; o.x = clamp(o.x + o.vx * STEP, 6, w.W - 6); o.y += o.vy * STEP;
      if (o.y > floor) { o.y = floor; o.vy = o.vy > 40 ? -o.vy * keep : 0; o.vx *= 0.7; }
    };
    for (const b of this.bells) fall(b, w.groundAt(b.x) - 6, 0.5);
    const f = this.fallen, was = f.y;
    fall(f, w.groundAt(f.x) - 9, 0.3);
    if (!this.cookies.length && f.y >= w.groundAt(f.x) - 9 && was < f.y) {
      for (let i = 0; i < 16; i++) this.cookies.push({ x: f.x, y: f.y - 6, vx: w.rng.range(-90, 90), vy: -w.rng.range(60, 190) });
      w.sfx('thud'); w.float('OVERDUE COOKIES', clamp(f.x, 55, w.W - 55), f.y - 24, 'q');
    }
    for (const c of this.cookies) fall(c, w.groundAt(c.x) - 3, 0.45);
    if (t < 2.25 && w.rng.chance(0.2)) {
      w.burst(this.x + w.rng.range(-26, 26), this.y + w.rng.range(-24, 24), 10, ['q', 'o', 'm', '6'], 90);
      if (w.rng.chance(0.3)) w.sfx('boom');
    }
    if (t >= 2.25 && t - STEP < 2.25) {
      w.burst(this.x, this.y, 80, ['q', 'o', 'l', 'c', '6'], 190);
      w.sfx('boom'); w.shakeAdd(12); w.flash = 0.3;
    }
  }

  // ------------------------------------------------------------------ drawing
  private pose(): number {
    if (this.dead) return this.deadT < 0.9 ? 5 : 2;
    if (this.mode === 'roar') return this.modeT < 0.3 ? 3 : 5;
    if (this.mode === 'tongue') return 6;
    if (this.mode === 'leap') return this.act === 0 ? 3 : this.act === 1 ? 5 : 4;
    if (this.mode === 'stomp') return this.act % 2 ? 4 : this.act < 4 ? 5 : 0;
    if (this.strike > 0) return 4;
    if (this.sweep) return 3;
    if (this.mode === 'chains' && this.modeT < DROP_WARN) return 5;
    if (this.wince > 0 || (this.t % 3.4) < 0.14) return 2;
    return ((this.t * (this.rage() ? 4 : 2.2)) | 0) & 1;
  }

  private marker(s: Surface, w: World, x: number, half: number, key: string): void {
    const gy = w.groundAt(x), blink = (w.t * 10) | 0;
    for (let i = -half; i < half; i += 4) if (((i >> 2) + blink) & 1) s.rect(x + i, gy - 2, 3, 3, w.c(key));
  }

  private chain(s: Surface, w: World, x0: number, y0: number, x1: number, y1: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      s.rect(x - 1, y - 1, i % 2 ? 3 : 2, 3, w.c(i % 2 ? '8' : '9'));
    }
  }

  draw(s: Surface, w: World): void {
    const x = Math.round(this.x), y = Math.round(this.y);
    // warnings first, so he stands in front of them
    for (const d of this.drops) {
      if (d.t < 0) continue;
      this.marker(s, w, d.x, d.spike ? 8 : 10, 'q');
      if (d.t < DROP_WARN) {
        for (let yy = (w.t * 60) % 8; yy < w.groundAt(d.x) - 4; yy += 8) s.rect(d.x, yy, 1, 3, w.c(d.spike ? '8' : 'p'));
        if (d.spike) this.put(s, w, 'b_krampus_spike', 0, d.x + (((w.t * 30) | 0) & 1), 6, false);
      }
    }
    const sw = this.sweep;
    if (sw && sw.xs.length) {
      const h = this.hand(), u = clamp(sw.t / (SWEEP_WARN * 0.85), 0, 1), k = u * (sw.xs.length - 1), i = Math.floor(k);
      const a = sw.xs[i]!, lx = a + ((sw.xs[i + 1] ?? a) - a) * (k - i);
      s.line(h.x, h.y, lx, w.groundAt(lx) - 2, w.c((((w.t * 14) | 0) & 1) ? 'q' : 'f'));
      for (let j = 0; j <= i; j++) this.marker(s, w, sw.xs[j]!, 4, 'f');
    }
    if (this.mode === 'tongue' && !this.dead && this.modeT < TONGUE_WARN + TONGUE_OUT) {
      this.marker(s, w, this.tx, 10, 'm');
      const gy = w.groundAt(this.tx);
      s.circO(this.tx, gy - 9, 5 + (((w.t * 12) | 0) & 1) * 2, w.c('m'));
    }
    if (this.mode === 'leap' && this.act < 2) this.marker(s, w, this.tx, 30, 'm');

    if (this.dead && this.deadT >= 2.25) { this.drawLoot(s, w); return; }

    // the basket rides on his back until he lowers it or dies
    if (!this.basket && !this.dead) this.put(s, w, 'b_krampus_basket', 0, x + 25, y - 6 + Math.round(Math.sin(this.t * 2.3 + 1)), false);
    const bob = this.mode === 'rest' && !this.dead ? Math.round(Math.sin(this.t * 1.9) * 1.4) : 0;
    this.put(s, w, 'b_krampus', this.pose() + (this.rage() ? 7 : 0), x + bob, y);

    if (this.rage() && !this.dead) {
      // the horns smoulder
      const hot = w.c((((w.t * 9) | 0) & 1) ? '6' : 'q');
      for (const sd of [-1, 1]) for (const [hx, hy] of [[20, -29], [27, -22], [28, -16]] as const) {
        if (((w.t * 7 + hx) | 0) % 3 === 0) s.rect(x + bob + sd * hx, y + hy, 2, 2, hot);
      }
    }

    if (this.mode === 'tongue' && this.tipY > 0 && !this.dead) {
      const top = this.mouthY() + 1;
      for (let ty = top; ty < this.tipY; ty++) {
        const u = clamp((ty - top) / 34, 0, 1);
        const px = Math.round(x + (this.tx - x) * u + Math.sin(ty * 0.11 + w.t * 16) * 1.4);
        s.rect(px - 3, ty, 7, 1, w.c('0')); s.rect(px - 2, ty, 5, 1, w.c('l')); s.rect(px - 1, ty, 1, 1, w.c('n')); s.rect(px + 1, ty, 1, 1, w.c('k'));
      }
      this.put(s, w, 'b_krampus_tongue', 0, this.tx, this.tipY, false);
    }

    const b = this.basket;
    if (b) {
      this.chain(s, w, x + 24, y - 2, b.x, b.y - 8);
      this.put(s, w, 'b_krampus_basket', 1, b.x, b.y, b.flash > 0);
    }
    if (this.dead) this.drawLoot(s, w);
  }

  private drawLoot(s: Surface, w: World): void {
    const f = this.fallen;
    if (f) {
      // tipped on its side once it has landed
      const g = spr(w.bank, 'b_krampus_basket', 1);
      if (this.cookies.length) s.blit(g, Math.round(f.x) - 12, Math.round(f.y) - 9, false, true);
      else s.blit(g, Math.round(f.x) - 12, Math.round(f.y) - 12);
    }
    for (const b of this.bells) this.put(s, w, 'b_krampus_bell', 0, b.x, b.y, false);
    for (const c of this.cookies) this.put(s, w, 'b_krampus_cookie', 0, c.x, c.y, false);
  }
}
