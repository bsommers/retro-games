// THE ABOMINABLE SNOW GLOBE. Everything it throws is six-fold, like a flake; and every so often it shakes.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { Bullet, World } from '../world.ts';

const SIXTH = Math.PI / 3;
/** A travelling ice crystal: brakes to a stop, then splits into six. */
interface Seed { b: Bullet; t: number; phase: number }

type Mode = 'rest' | 'rings' | 'spiral' | 'crystal' | 'wobble' | 'gust';

export class SnowGlobe extends Boss {
  private stage = 0;
  private mode: Mode = 'rest';
  private modeT = 1;
  private fireT = 0;
  private leakT = 1;
  private cycle = -1;
  private shakeT = 9;
  private dir = 1;
  private phase = 0;
  private spin = 0;
  private roll = 0;
  private lean = 0;
  private shots = 0;
  private seeds: Seed[] = [];
  private flakeT = 2;

  constructor(w: World) { super(w, 'snowglobe'); }

  override homeY(w: World): number { return Math.max(62, w.H * 0.2); }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) this.crack(w, want);
    this.move(w);
    this.stepSeeds(w);

    if (this.mode !== 'wobble' && this.mode !== 'gust') {
      this.shakeT -= STEP;
      if (this.shakeT <= 0) {
        this.mode = 'wobble'; this.modeT = 0.9; this.dir = w.rng.chance(0.5) ? 1 : -1;
        w.float('SHAKE!', this.x, this.y - 20, '5'); w.sfx('warn');
      }
    }
    if (this.stage === 2 && this.mode !== 'gust') this.leak(w);

    if (this.mode !== 'wobble' && this.mode !== 'gust') this.throwFlake(w);

    this.modeT -= STEP;
    this.fireT -= STEP * w.diff.fire;
    switch (this.mode) {
      case 'rest':
        if (this.modeT <= 0) {
          this.cycle++;
          this.mode = (['rings', 'crystal', 'spiral'] as const)[this.cycle % 3]!;
          this.modeT = this.mode === 'crystal' ? 2.4 : 2.6;
          this.fireT = 0.35; this.shots = 0;
          this.phase = w.rng.range(0, SIXTH);
          w.sfx('bell');
        }
        break;
      case 'rings':
        if (this.fireT <= 0 && w.bullets.length < 78) {
          this.fireT = 0.5 - this.stage * 0.05;
          // every third ring points an arm straight at you, so standing still is not a lane
          if (this.shots % 3 === 0) this.phase = Math.atan2(w.player.y - this.y - 6, w.player.x - this.x);
          const n = this.shots % 2 && this.stage > 0 ? 12 : 6;
          w.fireRing('eb_snow', this.x, this.y + 6, n, this.bs(w, 1.15), this.phase);
          if (this.stage === 0 && this.shots % 2) w.fireRing('eb_shard', this.x, this.y + 6, 6, this.bs(w, 0.9), this.phase + SIXTH / 2);
          this.phase += SIXTH * 0.29; this.shots++;
          w.sfx('shoot2');
        }
        if (this.modeT <= 0) this.rest(1.1);
        break;
      case 'spiral':
        if (this.fireT <= 0 && w.bullets.length < 84) {
          this.fireT = 0.2 - this.stage * 0.015;
          this.phase += this.cycle % 2 ? 0.13 : -0.13;
          w.fireRing('eb_shard', this.x, this.y + 6, 6, this.bs(w, 1.25), this.phase);
          if (this.shots++ % 3 === 0) w.sfx('tick');
        }
        if (this.modeT <= 0) this.rest(1.2);
        break;
      case 'crystal':
        if (this.fireT <= 0 && this.shots < 3) {
          this.fireT = 0.7;
          this.plant(w, this.shots % 2 ? SIXTH / 2 : 0);
          this.shots++;
        }
        if (this.modeT <= 0) this.rest(1.2);
        break;
      case 'wobble':
        if (this.modeT <= 0) { this.mode = 'gust'; this.modeT = 2.4 + this.stage * 0.3; this.fireT = 0.1; w.sfx('whoosh'); w.shakeAdd(8); }
        break;
      case 'gust':
        w.wind = this.dir * 110 * w.sx;
        w.shakeAdd(14 * STEP);
        if (this.fireT <= 0 && w.bullets.length < 80) {
          this.fireT = (0.17 - this.stage * 0.015) * (240 / Math.max(240, w.W * 0.8));
          // flakes slant with the wind, so seed them upwind of the screen too
          const slant = 0.55, reach = w.H * slant;
          const x = w.rng.range(-reach, w.W) + (this.dir < 0 ? reach : 0);
          const vy = this.bs(w, 1.25);
          const t = x < -8 ? (-8 - x) / (vy * slant) : x > w.W + 8 ? (x - w.W - 8) / (vy * slant) : 0;
          w.fire('eb_snow', x + this.dir * vy * slant * t, -8 + vy * t, this.dir * vy * slant, vy, { r: 2 });
        }
        if (this.modeT <= 0) { w.wind = 0; this.rest(1.4); this.shakeT = 10 - this.stage * 1.5; }
        break;
    }
  }

  private rest(t: number): void { this.mode = 'rest'; this.modeT = (t - this.stage * 0.25) * 0.7; }

  /** A tall sky gives more time to read a shot, so shots from up there fly a little faster. */
  private bs(w: World, k: number): number { return w.bs(k) * Math.min(1.3, Math.max(1, w.H / 320)); }

  private crack(w: World, stage: number): void {
    this.stage = stage;
    w.burst(this.x, this.y - 6, stage === 2 ? 44 : 20, ['5', '6', '4', 'w'], stage === 2 ? 170 : 90);
    w.sfx(stage === 2 ? 'boom' : 'hit'); w.shakeAdd(stage === 2 ? 10 : 4);
    w.float(stage === 2 ? 'IT IS LOOSE!' : 'CRACK!', this.x, this.y - 34, '6');
  }

  private move(w: World): void {
    if (this.mode === 'wobble') { this.lean = Math.sin(this.modeT * 34) > 0 ? 2 : 1; return; }
    const amp = Math.min(w.W / 2 - 40, 130), was = this.x;
    this.roll += STEP * (this.stage === 2 ? 0.95 : 0.42 + this.stage * 0.12);
    this.x = w.W / 2 + Math.sin(this.roll) * amp;
    this.y = this.homeY(w) + (this.stage === 2 ? Math.abs(Math.sin(this.roll * 5)) * 9 : Math.sin(this.t * 1.6) * 3);
    const v = (this.x - was) / STEP;
    this.lean = this.stage === 2 && Math.abs(v) > 20 ? (v < 0 ? 1 : 2) : 0;
  }

  /** The storm leaking out of the broken top: a spiral that never stops. */
  private leak(w: World): void {
    this.leakT -= STEP * w.diff.fire;
    if (this.leakT > 0 || w.bullets.length > 72) return;
    this.leakT = 0.36;
    this.spin += 0.23;
    w.fireRing('eb_snow', this.x, this.y - 6, 6, this.bs(w, 1.05), this.spin);
  }

  /** One big flake, lobbed at the sleigh: six points and a heart flying in formation. */
  private throwFlake(w: World): void {
    this.flakeT -= STEP * w.diff.fire;
    if (this.flakeT > 0 || w.bullets.length > 76) return;
    this.flakeT = 1.9 - this.stage * 0.3;
    const y = this.y + 14, a = Math.atan2(w.player.y - y, w.player.x - this.x), v = this.bs(w, 1.3);
    const vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    w.fire('eb_snow', this.x, y, vx, vy, { r: 3 });
    for (let i = 0; i < 6; i++) w.fire('eb_shard', this.x + Math.cos(i * SIXTH) * 9, y + Math.sin(i * SIXTH) * 9, vx, vy);
    w.sfx('whoosh');
  }

  private plant(w: World, offset: number): void {
    const y0 = this.y + 6, T = 0.85;
    // how far the crystals fly before they stop and branch
    const reach = Math.min(w.W * 0.3, w.H * 0.27);
    const aim = Math.atan2(w.player.y - y0, w.player.x - this.x) + offset;
    for (let i = 0; i < 6; i++) {
      const a = aim + i * SIXTH, c = Math.cos(a), s = Math.sin(a), v = (2 * reach) / T;
      const before = w.bullets.length;
      w.fire('eb_shard', this.x, y0, c * v, s * v, { ax: (-c * v) / T, ay: (-s * v) / T, r: 3 });
      if (w.bullets.length > before) this.seeds.push({ b: w.bullets[w.bullets.length - 1]!, t: T + 0.25, phase: a });
    }
    w.sfx('wisp');
  }

  private stepSeeds(w: World): void {
    for (let i = this.seeds.length - 1; i >= 0; i--) {
      const s = this.seeds[i]!;
      if (s.b.dead) { this.seeds.splice(i, 1); continue; }
      s.t -= STEP;
      if (s.b.t >= 0.85) { s.b.vx = s.b.vy = s.b.ax = s.b.ay = 0; }
      if (s.t > 0) continue;
      this.seeds.splice(i, 1);
      s.b.dead = true;
      const sp = this.bs(w, 1.05);
      // three branches, forward and to either side: six-fold geometry without the backwash
      for (const d of [-SIXTH, 0, SIXTH]) w.fire('eb_snow', s.b.x, s.b.y, Math.cos(s.phase + d) * sp, Math.sin(s.phase + d) * sp);
      w.burst(s.b.x, s.b.y, 3, ['5', '6', 'w'], 40, 0);
      w.sfx('tick');
    }
  }

  override whileDead(w: World): void {
    if (w.wind) w.wind = 0;
    this.seeds.length = 0;
    super.whileDead(w);
    if (w.rng.chance(0.25)) w.burst(this.x + w.rng.range(-24, 24), this.y + w.rng.range(-20, 20), 8, ['5', '6', '4'], 120, 220);
  }

  circles(): HitCircle[] {
    const x = this.x, y = this.y;
    return [
      { x, y: y + 29, r: 10, k: 0 },
      { x: x - 17, y: y + 6, r: 11, k: 1.7 },
      { x: x + 17, y: y + 6, r: 11, k: 1.7 },
      { x, y, r: 24, k: 1.5 },
    ];
  }

  draw(s: Surface, w: World): void {
    const x = Math.round(this.x), y = Math.round(this.y);
    const wince = this.dead || this.flash > 0 || (this.t % 2.7) < 0.12;
    const stage = this.dead ? 2 : this.stage;
    const jx = this.mode === 'wobble' || this.mode === 'gust' ? Math.round(Math.sin(w.t * 55) * 2) : 0;
    this.put(s, w, 'b_snowglobe_key', (w.t * (this.mode === 'wobble' ? 14 : 3)) & 1, x + 25 + jx, y + 23, false);
    this.put(s, w, 'b_snowglobe', stage * 6 + this.lean * 2 + (wince ? 1 : 0), x + jx, y + 6);

    // weather inside the glass
    const fast = this.mode === 'gust' || this.mode === 'wobble' ? 4 : 1;
    for (let i = 0; i < 26; i++) {
      const a = w.t * (0.6 + (i % 5) * 0.17) * fast + i * 2.4, r = 6 + ((i * 7) % 17);
      const fy = y + Math.sin(a) * r * 0.85 - (stage === 2 ? (i % 4) * 3 : 0);
      s.rect(Math.round(x + jx + Math.cos(a) * r), Math.round(fy), i % 6 ? 1 : 2, 1, w.c(i % 3 ? '6' : '5'));
    }

    // the spirit prowls, and every few seconds mashes its face on the glass nearest you
    const cyc = w.t % 3.4, pressed = stage < 2 && (cyc > 2.3 || this.mode === 'wobble');
    const side = Math.max(-1, Math.min(1, (w.player.x - this.x) / 60));
    let sx = x + Math.sin(w.t * 1.9 * fast) * 9, sy = y - 8 + Math.sin(w.t * 2.7 * fast) * 4;
    if (pressed) { sx = x + side * 11; sy = y - 1; }
    if (stage === 2) { sx = x + Math.sin(w.t * 3) * 4; sy = y - 20 + Math.sin(w.t * 5) * 3; }
    const mad = this.stage > 0 || this.mode === 'spiral' || this.mode === 'wobble';
    this.put(s, w, 'b_snowglobe_spirit', (mad ? 2 : 0) + (pressed ? 1 : 0), Math.round(sx) + jx, Math.round(sy));
    this.put(s, w, 'b_snowglobe_glass', stage * 3 + this.lean, x + jx, y + 6, false);

    // crystals about to split flash their six arms
    for (const sd of this.seeds) {
      if (sd.t > 0.4 || !((w.t * 14) & 1)) continue;
      for (const d of [-SIXTH, 0, SIXTH]) for (let k = 4; k <= 8; k += 2) s.rect(Math.round(sd.b.x + Math.cos(sd.phase + d) * k), Math.round(sd.b.y + Math.sin(sd.phase + d) * k), 1, 1, w.c('w'));
    }
  }
}
