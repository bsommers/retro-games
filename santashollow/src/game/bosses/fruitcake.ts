// THE ETERNAL FRUITCAKE. Dense, patient, and it loses a slice each time you make real progress.
import type { Surface } from '../../core/surface.ts';
import { STEP, type BossId } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World } from '../world.ts';

/** 0 on a tall playfield, 1 on a phone held sideways: there is less sky to read a pattern in, so it thins out. */
const short = (w: World): number => Math.max(0, Math.min(1, (360 - w.H) / 120));

export class Fruitcake extends Boss {
  private stage = 0;
  /** 0 drift, 1 fan, 2 crumbs, 3 track, 4 slam, 5 rise */
  private mode = 0;
  private modeT = 2;
  private slamX = 0;
  private fireT = 0;
  private cycle = 0;

  constructor(w: World, id: BossId = 'fruitcake') { super(w, id); }

  private half(): number { return 31 - this.stage * 7; }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want;
      w.spawn('slice', this.x - this.half(), this.y + 6);
      w.burst(this.x - this.half(), this.y, 16, ['e', 'c', 'l', 'h', '6'], 90);
      w.sfx('boom'); w.shakeAdd(4);
      w.float('A SLICE!', this.x, this.y - 30, 'q');
    }
    // `rest` stretches the pauses between attacks while the stage is holding back
    const home = this.homeY(w), speed = 1 + this.stage * 0.35, rest = (1 + 0.6 * w.calm) / speed;
    this.modeT -= STEP;
    switch (this.mode) {
      case 0: // drift
        this.x = w.W / 2 + Math.sin(this.t * 0.7 * speed) * (w.W / 2 - 40);
        this.y = home + Math.sin(this.t * 2.1) * 4;
        if (this.modeT <= 0) { this.cycle++; this.mode = [1, 2, 3][this.cycle % 3]!; this.modeT = this.mode === 3 ? 0.9 + 0.35 * w.calm : 2.2; this.fireT = 0.2; }
        break;
      case 1: // candied fruit fan
        this.x = w.W / 2 + Math.sin(this.t * 0.7 * speed) * (w.W / 2 - 40);
        this.fireT -= STEP * w.diff.fire;
        if (this.fireT <= 0) {
          this.fireT = (0.55 * (1 + 0.6 * short(w))) / speed;
          // an even count leaves a gap straight down: on the opening stage, standing under it and shooting is safe
          const n = (w.calm > 0.8 ? 4 : 5) + this.stage * 2;
          for (let i = 0; i < n; i++) {
            const a = -0.7 + (1.4 * i) / (n - 1);
            w.fire(i % 2 ? 'eb_candy' : 'eb_green', this.x + Math.sin(a) * 20, this.y + 14, Math.sin(a) * w.bs(0.95), Math.cos(a) * w.bs(0.95));
          }
          w.sfx('shoot2');
        }
        if (this.modeT <= 0) { this.mode = 0; this.modeT = 1.6 * rest; }
        break;
      case 2: // crumb rain
        this.x = w.W / 2 + Math.sin(this.t * 0.7 * speed) * (w.W / 2 - 40);
        this.fireT -= STEP * w.diff.fire;
        if (this.fireT <= 0) {
          this.fireT = (0.16 * (1 + w.calm) * (1 + 0.6 * short(w))) / speed;
          w.fire('eb_nut', this.x + w.rng.range(-this.half(), this.half()), this.y + 14, w.rng.range(-18, 18), w.bs(1.1));
        }
        if (this.modeT <= 0) { this.mode = 0; this.modeT = 1.4 * rest; }
        break;
      case 3: { // line up over the sleigh, then hang there shaking: that is the moment to get out from under it
        const hold = 0.35 + 0.35 * w.calm;
        if (this.modeT > hold) this.x += (w.player.x - this.x) * Math.min(1, 3.2 * STEP);
        this.y = home + Math.sin(this.t * 50) * (this.modeT < hold ? 2 : 0);
        this.slamX = this.x;
        if (this.modeT <= 0) { this.mode = 4; w.sfx('whoosh'); }
        break;
      }
      case 4: { // slam
        this.y += 520 * (1 - 0.3 * w.calm) * w.sy * STEP;
        const floor = w.groundAt(this.slamX) - 24;
        if (this.y >= floor) {
          this.y = floor; this.mode = 5; this.modeT = 0.55;
          w.shakeAdd(9); w.sfx('slam');
          w.burst(this.x, this.y + 18, 24, ['6', '7', 'e'], 130);
          const n = Math.max(2, Math.round((4 + this.stage) * (1 - 0.4 * w.calm)));
          for (let i = 0; i < n; i++) for (const d of [-1, 1]) {
            const k = (i + 1) / n;
            w.fire('eb_nut', this.x + d * 20, this.y + 4, d * (30 + 70 * k) * w.sx, -(120 + 60 * k) * w.sy, { ay: 190 * w.sy });
          }
        }
        break;
      }
      case 5: // climb back
        if (this.modeT <= 0) {
          this.y -= 110 * STEP;
          if (this.y <= home) { this.y = home; this.mode = 0; this.modeT = 1.8 * rest; }
        }
        break;
    }
  }

  override warned(w: World): HitCircle[] {
    return this.mode === 3 || this.mode === 4 ? [{ x: this.slamX, y: w.player.y, r: this.half() + 4, k: 0 }] : [];
  }

  circles(): HitCircle[] {
    const h = this.half(), out: HitCircle[] = [];
    for (let x = -h + 12; x <= h - 12 + 0.01; x += (h * 2 - 24) / 2) out.push({ x: this.x + x + this.stage * 3, y: this.y + 3, r: 15, k: 1 });
    return out;
  }

  draw(s: Surface, w: World): void {
    // a shadow on the ground tells you where it means to land
    if (this.mode === 3 || this.mode === 4) {
      const gy = w.groundAt(this.slamX);
      for (let i = -this.half(); i < this.half(); i += 4) if (((i >> 2) + ((w.t * 12) | 0)) & 1) s.rect(this.slamX + i, gy - 1, 3, 2, w.c('m'));
    }
    const blink = !this.dead && (this.t % 3.1) < 0.14;
    this.put(s, w, 'b_fruitcake', this.stage * 2 + (blink || this.dead ? 1 : 0), this.x, this.y);
  }
}
