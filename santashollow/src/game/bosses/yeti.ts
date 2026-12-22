// THE YODEL YETI. Boulders, a yodel that comes back as an echo, an alphorn you do not want to be under,
// and, when it gets upset, the whole mountainside.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { Bullet, World } from '../world.ts';

type Mode = 'rest' | 'boulders' | 'yodel' | 'horn' | 'rumble' | 'avalanche';
interface Ring { t: number; x: number; y: number; gap: number; echo: boolean }
interface Rock { b: Bullet; tx: number }
interface Chunk { t: number; x: number }

/** Alphorn timing: seconds spent following the sleigh, holding still over a marked column, and blowing. */
const AIM = 0.8, MARK = 0.75, BLOW = 0.7, COL = 22;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** 0 on a tall field, 1 on a 240 px one. */
const short = (w: World): number => clamp((360 - w.H) / 120, 0, 1);

export class Yeti extends Boss {
  private stage = 0;
  private mode: Mode = 'rest';
  private modeT = 1;
  private fireT = 0;
  private cycle = -1;
  private count = 0;
  private roam = 0;
  private hand = 1;
  private throwT = 0;
  private rings: Ring[] = [];
  private rocks: Rock[] = [];
  private marks: number[] = [];
  private chunks: Chunk[] = [];
  private lobT = 2;
  private gapX = 0;
  private dir = 1;

  constructor(w: World) { super(w, 'yeti'); }

  override homeY(w: World): number { return Math.max(72, w.H * 0.2); }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) this.upset(w, want);
    this.stepRings(w);
    this.stepRocks(w);
    this.throwT -= STEP;
    // between the set pieces it keeps lobbing whatever is to hand, straight at you
    if (this.mode === 'rest' || this.mode === 'yodel' || (this.mode === 'horn' && this.modeT > MARK + BLOW)) {
      this.lobT -= STEP * w.diff.fire;
      if (this.lobT <= 0) { this.lobT = (1.8 - this.stage * 0.25) * (w.W > w.H ? 1.1 + 0.4 * short(w) : 1); this.heave(w, w.player.x); }
    }
    this.modeT -= STEP;

    if (this.mode !== 'horn') {
      this.roam += STEP * (0.5 + this.stage * 0.18);
      const tx = w.W / 2 + Math.sin(this.roam) * Math.min(w.W / 2 - 42, 130);
      this.x += clamp(tx - this.x, -130 * STEP, 130 * STEP);
      this.y = this.homeY(w) - Math.abs(Math.sin(this.t * (2.2 + this.stage))) * (3 + this.stage * 2);
    }

    switch (this.mode) {
      case 'rest':
        if (this.modeT <= 0) this.next(w);
        break;
      case 'boulders':
        this.fireT -= STEP * w.diff.fire;
        if (this.fireT <= 0 && this.marks.length) {
          this.fireT = 0.42 - this.stage * 0.05;
          this.heave(w, this.marks.shift()!);
        }
        if (!this.marks.length && this.modeT <= 0) this.rest(1);
        break;
      case 'yodel':
        if (this.modeT <= 0) this.rest(0.8);
        break;
      case 'horn': {
        const left = this.modeT;
        this.y = this.homeY(w) + (left < BLOW ? Math.sin(w.t * 60) * 1.5 : 0);
        if (left > MARK + BLOW) this.x += clamp(w.player.x - this.x, -170 * w.sx * STEP, 170 * w.sx * STEP);
        else if (left <= BLOW && left > 0) {
          this.fireT -= STEP;
          if (this.fireT <= 0) {
            this.fireT = 0.085;
            for (const o of [-15, -5, 5, 15]) w.fire('b_yeti_blast', this.x + o, this.y + 40, 0, this.speed(w, 2.6), { r: 3 });
            w.shakeAdd(2);
          }
        }
        if (left <= MARK + BLOW && left + STEP > MARK + BLOW) w.sfx('warn');
        if (left <= BLOW && left + STEP > BLOW) { w.sfx('growl'); w.float('BWAAAAH', this.x, this.y + 6, 'q'); w.shakeAdd(5); this.fireT = 0; }
        if (left <= 0) this.rest(1.1);
        break;
      }
      case 'rumble':
        w.shakeAdd(34 * STEP);
        if (w.rng.chance(0.5)) w.burst(w.rng.range(0, w.W), 0, 2, ['6', '7', '5'], 40, 160);
        if (this.modeT <= 0) { this.mode = 'avalanche'; this.count = 0; this.fireT = 0; w.sfx('slam'); }
        break;
      case 'avalanche':
        this.avalanche(w);
        break;
    }
  }

  private speed(w: World, k: number): number { return w.bs(k) * (w.W > w.H ? 1 : Math.min(1.25, Math.max(1, w.H / 340))); }
  private rest(t: number): void { this.mode = 'rest'; this.modeT = t - this.stage * 0.22; }

  private upset(w: World, stage: number): void {
    this.stage = stage;
    w.burst(this.x, this.y - 24, 22, stage === 2 ? ['h', 'g', 'l', '6'] : ['8', '9', 'c'], 110);
    w.sfx('growl'); w.shakeAdd(6);
    w.float(stage === 2 ? 'MY HAT!' : 'OI!', this.x, this.y + 34, 'm');
    if (stage === 2) { this.cycle = -1; if (this.mode === 'rest') this.modeT = 0.6; }
  }

  private next(w: World): void {
    const order: Mode[] = this.stage === 2 ? ['rumble', 'horn', 'yodel', 'rumble', 'boulders'] : ['boulders', 'yodel', 'horn'];
    this.mode = order[++this.cycle % order.length]!;
    const p = w.player;
    if (this.mode === 'boulders') {
      this.marks = [p.x];
      const n = 3 + this.stage - (short(w) > 0.5 ? 1 : 0);
      for (let i = 1; i < n; i++) this.marks.push(clamp(p.x + (i % 2 ? 1 : -1) * w.rng.range(34, 95) * Math.ceil(i / 2) * 0.8, 14, w.W - 14));
      this.fireT = 0.6; this.modeT = 1.6; this.throwT = 0.6;
      w.sfx('growl');
    } else if (this.mode === 'yodel') {
      w.float('YO-DEL-AY-HEE', this.x, this.y + 34, 'q');
      w.sfx('bell');
      // each gap is a short walk from the last one, so they never line up but can always be reached
      const n = this.stage === 0 ? 3 : 4;
      let gx = clamp(p.x + w.rng.range(-30, 30), 30, w.W - 30), d = w.rng.chance(0.5) ? 1 : -1;
      this.rings = [];
      const echo: Ring[] = [];
      for (let i = 0; i < n; i++) {
        if (gx + d * 48 < 24 || gx + d * 48 > w.W - 24) d = -d;
        gx += d * w.rng.range(36, 52);
        const y = this.y - 2, gap = Math.atan2(Math.max(40, p.y - y), gx - this.x), t = 0.55 + i * 0.5;
        this.rings.push({ t, x: this.x, y, gap, echo: false });
        echo.push({ t: t + 0.5 * (n - 1) + 1.1, x: this.x, y, gap, echo: true });
      }
      this.rings.push(...echo);
      this.modeT = echo[n - 1]!.t + 0.3;
    } else if (this.mode === 'horn') {
      this.modeT = AIM + MARK + BLOW;
      w.sfx('wisp');
    } else if (this.mode === 'rumble') {
      this.modeT = 1.2;
      this.dir = p.x < w.W / 2 ? 1 : -1;
      this.gapX = clamp(p.x + this.dir * 24, 40, w.W - 40);
      w.float('AVALANCHE!', w.W / 2, this.y + 40, '6');
      w.sfx('warn');
    }
  }

  private heave(w: World, tx: number): void {
    this.hand = -this.hand;
    this.throwT = 0.3;
    const x = this.x + this.hand * 22, y = this.y - 24, T = 1.5;
    const ty = w.groundAt(tx) - 4, vy = -95 * w.sy, before = w.bullets.length;
    w.fire('b_yeti_rock', x, y, (tx - x) / T, vy, { ay: (2 * (ty - y - vy * T)) / (T * T), r: 5 });
    if (w.bullets.length > before) this.rocks.push({ b: w.bullets[w.bullets.length - 1]!, tx });
    w.sfx('whoosh');
  }

  /** A boulder that reaches the ground breaks, and once the yeti is cross the bits fly. */
  private stepRocks(w: World): void {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i]!;
      const gy = w.groundAt(r.b.x);
      if (!r.b.dead && !(r.b.vy > 0 && r.b.y >= gy - 4)) continue;
      this.rocks.splice(i, 1);
      if (r.b.dead && r.b.y < gy - 16) continue; // swept away by a jingle, or it hit the sleigh
      r.b.dead = true;
      w.burst(r.b.x, gy - 3, 10, ['8', '9', 'a', '6'], 80);
      w.sfx('thud'); w.shakeAdd(2);
      if (this.stage > 0) for (const d of [-1, 1]) w.fire('eb_nut', r.b.x, gy - 5, d * 48 * w.sx * (1 - 0.3 * short(w)), -78 * w.sy, { ay: 230 * w.sy });
    }
  }

  private stepRings(w: World): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.t -= STEP;
      if (r.t > 0) continue;
      this.rings.splice(i, 1);
      if (r.echo && !this.rings.some((o) => o.echo && o.t > 0.45 + r.t)) w.float('ECHO', r.x, r.y + 36, '4');
      const sp = this.speed(w, r.echo ? 0.95 : 1.5), sprite = r.echo ? 'b_yeti_echo' : 'b_yeti_note';
      // only the lower half and a little over the shoulders: the rest would just sail away
      for (let a = -0.3; a <= Math.PI + 0.3; a += 0.19) {
        if (Math.abs(a - r.gap) < (w.W > w.H ? 0.16 : 0.2) || w.bullets.length > 92) continue;
        w.fire(sprite, r.x, r.y, Math.cos(a) * sp, Math.sin(a) * sp);
      }
      w.sfx(r.echo ? 'tick' : 'chomp');
    }
  }

  /** Rows of snow peel off the top edge, one side first, and the gap walks across the mountain. */
  private avalanche(w: World): void {
    this.fireT -= STEP;
    const rows = 7 - Math.round(2 * short(w));
    if (this.fireT <= 0 && this.count < rows) {
      this.fireT = 0.72 + 0.25 * short(w);
      for (let x = 8; x <= w.W - 6; x += w.W > 300 ? 19 : 17) {
        if (Math.abs(x - this.gapX) < 27 + 17 * short(w)) continue;
        this.chunks.push({ t: ((this.dir > 0 ? x : w.W - x) / w.W) * 0.45, x });
      }
      this.count++;
      if (this.gapX + this.dir * 30 < 34 || this.gapX + this.dir * 30 > w.W - 34) this.dir = -this.dir;
      this.gapX += this.dir * 30;
      w.sfx('thud');
    }
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i]!;
      c.t -= STEP;
      if (c.t > 0) continue;
      this.chunks.splice(i, 1);
      w.fire('b_yeti_snow', c.x, -6, 0, w.H * 0.37, { r: 4 });
    }
    w.shakeAdd(8 * STEP);
    if (this.count >= rows && !this.chunks.length && this.fireT <= -1.6) this.rest(1.4);
  }

  override whileDead(w: World): void {
    this.rings.length = this.rocks.length = this.chunks.length = 0;
    super.whileDead(w);
  }

  circles(): HitCircle[] {
    const x = this.x, y = this.y;
    return [
      { x, y: y + 12, r: 19, k: 0.6 },
      { x: x - 11, y: y + 24, r: 8, k: 0.6 },
      { x: x + 11, y: y + 24, r: 8, k: 0.6 },
      { x, y: y - 13, r: 13, k: 0.6 },
    ];
  }

  draw(s: Surface, w: World): void {
    const x = Math.round(this.x), y = Math.round(this.y);
    const horn = this.mode === 'horn' && !this.dead;
    this.marking(s, w);

    const blink = this.dead || this.flash > 0 || (this.t % 3.3) < 0.13;
    let pose = blink ? 1 : 0;
    if (!this.dead) {
      if (horn) pose = 4;
      else if (this.mode === 'yodel' && this.rings.some((r) => !r.echo)) pose = 3;
      else if (this.mode === 'rumble' || (this.mode === 'boulders' && this.throwT > 0)) pose = 2;
    }
    const stage = this.dead ? 2 : this.stage;
    this.put(s, w, 'b_yeti', stage * 5 + pose, x, y);
    if (horn) this.put(s, w, 'b_yeti_aim', this.modeT <= MARK + BLOW && ((w.t * 12) & 1) ? 1 : 0, x, y + 21);
    else if (!this.dead && pose < 2) this.put(s, w, 'b_yeti_horn', 0, x + 2, y + 20);
  }

  /** Everything that says "not here": boulder targets, the horn's column, the avalanche's first gap. */
  private marking(s: Surface, w: World): void {
    if (this.dead) return;
    const blink = (w.t * 10) | 0;
    const spot = (tx: number, half: number, key: string): void => {
      for (let i = -half; i < half; i += 4) if (((i >> 2) + blink) & 1) s.rect(Math.round(tx + i), w.groundAt(tx + i) - 1, 3, 2, w.c(key));
    };
    for (const m of this.marks) spot(m, 10, 'm');
    for (const r of this.rocks) spot(r.tx, 10, 'm');
    if (this.mode === 'horn' && this.modeT <= MARK + BLOW) {
      spot(this.x, COL, 'm');
      for (let y = Math.round(this.y) + 44 + (blink % 3) * 4; y < w.groundAt(this.x) - 4; y += 12) for (const d of [-COL, COL]) s.rect(Math.round(this.x + d), y, 2, 6, w.c('p'));
    }
    if (this.mode === 'rumble') {
      spot(this.gapX, 24, 'i');
      const gy = w.groundAt(this.gapX) - 24;
      for (let k = 0; k < 3; k++) {
        const ax = Math.round(this.gapX + this.dir * (k * 9 + (blink % 3) * 3 - 8));
        for (let j = 0; j < 4; j++) s.rect(ax - this.dir * j, gy - j, 2, 1, w.c('i')), s.rect(ax - this.dir * j, gy + j, 2, 1, w.c('i'));
      }
    }
  }
}
