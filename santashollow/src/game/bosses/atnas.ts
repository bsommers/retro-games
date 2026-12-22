// ATNAS. He mirrors the sleigh, hides behind a sack that returns your shots as coal, and in the end
// brings a shadow that stands where you stand.
import type { Surface } from '../../core/surface.ts';
import { clamp } from '../../core/util.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import { spr } from '../sprites.ts';
import type { World } from '../world.ts';

interface Present { x: number; y: number; vx: number; vy: number; fuseY: number; t: number }

const GUARD = 0, LIFT = 1, ATTACK = 2, LOWER = 3;

export class Atnas extends Boss {
  private stage = 0;
  private mode = GUARD;
  private modeT = 2;
  private fireT = 0.8;
  private throwT = 1.2;
  private returnCool = 0;
  private barkCool = 0;
  /** Seconds until he next copies you; then a warning, then the copy itself. */
  private copyWait = 4;
  private copyWarn = 0;
  private copyT = 0;
  private presents: Present[] = [];
  private shadowX = 0;
  private shadowT = 0;
  private shadowFire = 1.5;

  constructor(w: World) { super(w, 'atnas'); }

  /** Clear of the health bar, and low enough to be hit where the sun melts long shots. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.groundAt(w.W / 2) * (1 - w.clime.range) + 4 : 0;
    return Math.max(62, w.H * 0.2, reach);
  }

  private chase(w: World, x: number, want: number, ease: number): number {
    const max = 165 * w.sx * STEP;
    return clamp(x + clamp((want - x) * Math.min(1, ease * STEP), -max, max), 22, w.W - 22);
  }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want;
      this.copyT = 0; this.copyWarn = 0; this.copyWait = 2;
      w.shakeAdd(6); w.sfx('growl');
      w.burst(this.x, this.y, 24, ['h', 'i', 's', '0'], 100, 0);
      if (want === 1) w.float('I KNOW WHERE YOU STAND', this.x, this.y - 34, 'i');
      else { this.shadowX = this.x; this.shadowT = 0; w.float('MEET YOUR SHADOW', this.x, this.y - 34, 't'); }
    }
    if (this.returnCool > 0) this.returnCool -= STEP;
    if (this.barkCool > 0) this.barkCool -= STEP;

    // copying: only in the middle stage
    if (this.stage === 1) {
      if (this.copyT > 0) { this.copyT -= STEP; if (this.copyT <= 0) { this.copyWait = w.rng.range(3.5, 6); w.sfx('whoosh'); } }
      else if (this.copyWarn > 0) { this.copyWarn -= STEP; if (this.copyWarn <= 0) this.copyT = 3; }
      else { this.copyWait -= STEP; if (this.copyWait <= 0) { this.copyWarn = 0.8; w.sfx('warn'); w.float('NOW I AM YOU', this.x, this.y - 34, 'm'); } }
    }
    const target = this.copyT > 0 ? w.player.x : w.W - w.player.x;
    this.x = this.chase(w, this.x, target, 3);
    this.y = this.homeY(w) + Math.sin(this.t * 1.9) * 3;

    this.modeT -= STEP;
    this.fireT -= STEP * w.diff.fire;
    const speed = 1 + this.stage * 0.18;
    switch (this.mode) {
      case GUARD:
        // coal shaken out from behind the sack
        if (this.fireT <= 0) {
          this.fireT = 0.52 / speed;
          const side = w.rng.chance(0.5) ? -1 : 1;
          w.fire('eb_coal', this.x + side * 18, this.y + 22, side * w.rng.range(4, 26) * w.sx, w.bs(0.82), { ay: 55 * w.sy, r: 3 });
        }
        if (this.modeT <= 0) {
          this.mode = LIFT; this.modeT = 0.5; w.sfx('bell');
          w.float('OH OH OH', this.x, this.y - 30, 'j');
        }
        break;
      case LIFT:
        if (this.modeT <= 0) { this.mode = ATTACK; this.modeT = 3.4; this.fireT = 0.25; this.throwT = 0.5; }
        break;
      case ATTACK:
        if (this.fireT <= 0) {
          this.fireT = 0.82 / speed;
          const n = this.stage === 0 ? 3 : this.stage === 1 ? 4 : 3;
          w.fireAimed('eb_coal', this.x, this.y + 16, w.bs(1.08), n, 0.26 * (n - 1));
          w.sfx('shoot2');
        }
        if (this.stage >= 1) {
          this.throwT -= STEP * w.diff.fire;
          if (this.throwT <= 0 && this.modeT > 0.5) { this.throwT = this.stage === 1 ? 1.5 : 1.9; this.toss(w); }
        }
        if (this.modeT <= 0) { this.mode = LOWER; this.modeT = 0.3; }
        break;
      default:
        if (this.modeT <= 0) { this.mode = GUARD; this.modeT = this.stage === 2 ? 1.3 : 1.5; this.fireT = 0.3; }
    }

    this.stepPresents(w);

    if (this.stage === 2) {
      this.shadowT += STEP;
      this.shadowX = this.chase(w, this.shadowX, w.player.x, this.shadowT < 1 ? 1.2 : 2.4);
      this.shadowFire -= STEP * w.diff.fire;
      if (this.shadowFire <= 0) {
        this.shadowFire = 1.35;
        const y = this.homeY(w) + 38;
        for (const d of [-1, 0, 1]) w.fire('eb_green', this.shadowX + d * 6, y, d * 22 * w.sx, w.bs(1.0), { r: 2.5 });
        w.sfx('shoot2');
      }
    }
  }

  private toss(w: World): void {
    const x = this.x + (w.player.x > this.x ? 14 : -14), y = this.y - 8, g = 230 * w.sy;
    const vy = -70 * w.sy, fuseY = w.H * 0.6;
    const tFall = (-vy + Math.sqrt(vy * vy + 2 * g * Math.max(20, fuseY - y))) / g;
    const to = clamp(w.player.x + w.rng.range(-36, 36), 20, w.W - 20);
    this.presents.push({ x, y, vx: (to - x) / tFall, vy, fuseY, t: 0 });
    w.sfx('whoosh');
  }

  private stepPresents(w: World): void {
    const g = 230 * w.sy;
    for (let i = this.presents.length - 1; i >= 0; i--) {
      const p = this.presents[i]!;
      p.t += STEP; p.vy += g * STEP; p.x += p.vx * STEP; p.y += p.vy * STEP;
      if (p.y < p.fuseY) continue;
      this.presents.splice(i, 1);
      w.fireRing('eb_coal', p.x, p.y, 8, w.bs(0.8), w.rng.range(0, 0.78));
      w.burst(p.x, p.y, 14, ['h', 'i', 's', 'z'], 90);
      w.sfx('pop'); w.shakeAdd(2);
    }
  }

  private sackPos(): { x: number; y: number; up: number } {
    const up = this.mode === ATTACK ? 1 : this.mode === LIFT ? 1 - clamp(this.modeT / 0.5, 0, 1) : this.mode === LOWER ? clamp(this.modeT / 0.3, 0, 1) : 0;
    return { x: this.x + 24 * up, y: this.y + 30 - 46 * up + Math.sin(this.t * 3) * 1.5, up };
  }

  circles(): HitCircle[] {
    const out: HitCircle[] = [], s = this.sackPos();
    if (!this.dead && s.up < 0.35) out.push({ x: s.x, y: s.y, r: 15, k: 0 });
    out.push({ x: this.x, y: this.y - 11, r: 8, k: 1.9 }, { x: this.x, y: this.y + 4, r: 11, k: 1.35 }, { x: this.x, y: this.y + 18, r: 9, k: 1.35 });
    return out;
  }

  /** He stays up high; only what he throws can touch the sleigh. */
  override hurt(): HitCircle[] { return this.presents.map((p) => ({ x: p.x, y: p.y, r: 6, k: 0 })); }

  override onDeflect(w: World, _c: HitCircle, x: number, y: number): void {
    if (this.returnCool > 0) return;
    this.returnCool = (this.stage === 0 ? 0.8 : 0.65) / w.diff.fire;
    w.fireAimed('eb_coal', x, y + 6, w.bs(1.05));
    if (this.barkCool <= 0 && w.rng.chance(0.3)) { this.barkCool = 4; w.float('RETURN TO SENDER', this.x, this.y + 48, '7'); }
  }

  private frame(up: boolean, eyes: number): number { return this.stage * 6 + (up ? 3 : 0) + eyes; }

  draw(s: Surface, w: World): void {
    const sk = this.sackPos(), up = sk.up > 0.5;
    const blink = this.dead || this.flash > 0 || (this.t % 3.7) < 0.12;
    // red eyes: he is you now. flickering: he is about to be.
    const red = this.copyT > 0 || (this.copyWarn > 0 && ((w.t * 10) | 0) % 2 === 0);

    if (this.stage === 2 && !this.dead) {
      const g = spr(w.bank, 'b_atnas', this.frame(false, this.shadowFire < 0.45 && ((w.t * 14) | 0) % 2 ? 1 : 0));
      const y = this.homeY(w) + 20;
      s.blitA(g, this.shadowX - (g.w >> 1), y - (g.h >> 1), 0.38);
      // the gathering shot
      if (this.shadowFire < 0.5) s.circ(this.shadowX, y + 20, 2 + (0.5 - this.shadowFire) * 6, w.c(((w.t * 14) | 0) % 2 ? 'i' : 'h'));
    }

    this.put(s, w, 'b_atnas', this.frame(up, blink ? 2 : red ? 1 : 0), this.x, this.y);
    this.put(s, w, 'b_atnas_sack', this.mode === ATTACK || this.mode === LIFT ? 1 : 0, sk.x, sk.y, false);
    for (const p of this.presents) {
      const near = p.y > p.fuseY - 90 * w.sy;
      this.put(s, w, 'b_atnas_present', near && ((p.t * 12) | 0) % 2 ? 1 : 0, p.x, p.y, false);
      if (near) s.circO(p.x, p.y, 11, w.c('m'));
    }
  }
}
