// THE ASSEMBLED. Three bolted-on limbs, each with its own health and its own trick, around an armoured tin
// torso. Break them all and the chest hatch springs open on a wind-up heart, and it stops holding back.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World } from '../world.ts';

const BEAR = 0, CRANE = 1, HEAD = 2, CORE = 3, TIN = 4;
const BARKS = ['ARM OFF!', 'NO RETURNS!', 'LOST A PIECE!'];

export class Assembled extends Boss {
  /** bear, crane, head, core */
  private readonly part: number[];
  private readonly partFlash = [0, 0, 0, 0];
  /** Seconds until each limb starts its next wind-up, then the wind-up itself. */
  private readonly cool = [1.2, 3.2, 2.2];
  private readonly wind = [0, 0, 0];
  private blockX = 0;
  private markT = 0;
  private snorts = 0;
  private openT = 0;
  private ringT = 1.2;
  private springT = 2;
  private spin = 0;
  private side = 1;

  constructor(w: World) {
    super(w, 'assembled');
    const limb = this.maxHp * 0.22;
    this.part = [limb, limb, limb, this.maxHp - limb * 3];
  }

  /** Where shots die short (the beach) it has to hang low enough to be hit at all. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.player.y * (1 - w.clime.range) + 4 : 0;
    return Math.max(66, w.H * 0.21, reach);
  }

  /** A short, wide field gives the sleigh room to spare, so it works faster there. */
  private wide(w: World): number { return w.W > w.H ? 1.35 : 1; }

  private alive(i: number): boolean { return this.part[i]! > 0; }
  private get broken(): number { return (this.alive(BEAR) ? 0 : 1) + (this.alive(CRANE) ? 0 : 1) + (this.alive(HEAD) ? 0 : 1); }
  private get exposed(): boolean { return this.broken === 3; }

  private bearAt(): { x: number; y: number } { return { x: this.x - 31, y: this.y + 3 + (this.wind[BEAR]! > 0 ? -10 : Math.sin(this.t * 2.3) * 2) }; }
  private craneAt(): { x: number; y: number } { return { x: this.x + 32, y: this.y + 3 + (this.wind[CRANE]! > 0 ? 7 : Math.sin(this.t * 1.9 + 2) * 2) }; }
  private headAt(): { x: number; y: number } {
    const rear = this.wind[HEAD]! > 0 ? -4 : 0;
    return { x: this.x + Math.sin(this.t * 1.7) * 8, y: this.y + 33 + Math.sin(this.t * 3.4) * 2 + rear };
  }

  step(w: World): void {
    for (let i = 0; i < 4; i++) if (this.partFlash[i]! > 0) this.partFlash[i]! -= STEP;
    const home = this.homeY(w), amp = Math.min(84, Math.max(20, w.W / 2 - 52)), rate = (1 + this.broken * 0.35) * this.wide(w);
    if (this.markT > 0) this.markT -= STEP;
    if (!this.exposed) {
      this.spin += STEP * 3;
      // ease toward the drift so it never teleports, and hop unevenly: nothing here is level
      const tx = w.W / 2 + Math.sin(this.t * 0.55 * (1 + this.broken * 0.2)) * amp;
      this.x += (tx - this.x) * Math.min(1, 2.5 * STEP);
      this.y = home + Math.abs(Math.sin(this.t * 2.6)) * -4;
      for (let i = 0; i < 3; i++) this.limb(w, i, rate);
      return;
    }
    // ---- the heart is out: lurch, spin the key, shed springs
    this.spin += STEP * 16;
    this.openT += STEP;
    const tx = w.W / 2 + (Math.sin(this.t * 1.5) * 0.75 + Math.sin(this.t * 3.7) * 0.25) * amp;
    this.x += (tx - this.x) * Math.min(1, 4 * STEP);
    this.y = home + 8 + Math.sin(this.t * 4.3) * 6 + Math.sin(this.t * 1.1) * 8;
    if (this.openT < 1.1) return;
    this.ringT -= STEP * w.diff.fire * this.wide(w);
    if (this.ringT <= 0) {
      this.ringT = 1.55;
      w.fireRing('eb_nut', this.x, this.y - 8, 14, w.bs(0.75), this.t);
      w.sfx('tick');
    }
    this.springT -= STEP * w.diff.fire * this.wide(w);
    if (this.springT <= 0) {
      this.springT = 0.65;
      this.side = -this.side;
      // lobbed to land near the sleigh, with scatter
      this.lob(w, 'b_assembled_spring', this.x + this.side * 16, this.y + 4, w.player.x + w.rng.range(-50, 50), 1.25, 3);
      w.sfx('boing');
    }
  }

  private lob(w: World, sprite: string, x: number, y: number, tx: number, time: number, r: number): void {
    const t = time * Math.min(1, w.sy) / Math.sqrt(this.wide(w)) / w.diff.speed, g = 220 * w.sy, dy = w.player.y - y;
    w.fire(sprite, x, y, (tx - x) / t, (dy - 0.5 * g * t * t) / t, { ay: g, r });
  }

  private limb(w: World, i: number, rate: number): void {
    if (!this.alive(i)) return;
    if (this.wind[i]! > 0) {
      this.wind[i]! -= STEP;
      if (this.wind[i]! <= 0) this.strike(w, i, rate);
      return;
    }
    this.cool[i]! -= STEP * w.diff.fire * rate;
    if (this.cool[i]! > 0) return;
    this.wind[i] = i === CRANE ? 0.8 : 0.55;
    if (i === CRANE) { this.blockX = w.player.x; this.markT = 0.8 + 1.0; w.sfx('warn'); }
    if (i === HEAD) this.snorts = this.broken ? 2 : 1;
  }

  private strike(w: World, i: number, rate: number): void {
    if (i === BEAR) {
      const a = this.bearAt(), n = 4 + (this.broken > 1 ? 1 : 0);
      for (let k = 0; k < n; k++) this.lob(w, 'b_assembled_puff', a.x, a.y - 4, w.player.x + (k - (n - 1) / 2) * 30 * w.sx, 1.2 + k * 0.09, 3);
      w.sfx('chomp');
      this.cool[i] = 2.3;
    } else if (i === CRANE) {
      // the block leaves the claw above the marker
      const y = this.y + 14, t = 0.95, g = 2 * (w.groundAt(this.blockX) - y - 40 * t) / (t * t);
      w.fire('b_assembled_block', this.blockX, y, 0, 40, { ay: Math.max(60, g), r: 6 });
      this.markT = t;
      w.sfx('whoosh');
      this.cool[i] = 2.8;
    } else {
      const a = this.headAt();
      w.fireAimed('eb_snow', a.x - 8, a.y + 8, w.bs(1.05) * this.wide(w), this.broken > 1 ? 3 : 2, this.broken > 1 ? 0.5 : 0.2);
      w.sfx('shoot2');
      if (--this.snorts > 0) this.wind[i] = 0.3 / rate;
      else this.cool[i] = 1.9;
    }
  }

  override damage(w: World, dmg: number, c: HitCircle): void {
    let i = c.tag;
    if (i === undefined) {
      // a JINGLE rattles whichever piece is holding on hardest
      i = this.exposed ? CORE : this.part[BEAR]! >= this.part[CRANE]! && this.part[BEAR]! >= this.part[HEAD]! ? BEAR : this.part[CRANE]! >= this.part[HEAD]! ? CRANE : HEAD;
    }
    if (i === TIN || !this.alive(i)) return;
    this.part[i] = Math.max(0, this.part[i]! - dmg);
    this.partFlash[i] = 0.07;
    this.hp = this.part[0]! + this.part[1]! + this.part[2]! + this.part[3]!;
    w.sfx('bosshit');
    if (this.alive(i) || i === CORE) return;
    const a = i === BEAR ? this.bearAt() : i === CRANE ? this.craneAt() : this.headAt();
    w.burst(a.x, a.y, 40, i === BEAR ? ['c', 'e', '6', '6'] : i === CRANE ? ['p', 'o', '8', 'l'] : ['f', 'l', 'e', '6'], 130);
    w.sfx('boom'); w.shakeAdd(6);
    w.float(BARKS[this.broken - 1]!, a.x, a.y - 16, 'q');
    this.wind[i] = 0;
    if (i === CRANE) this.markT = 0;
    if (this.exposed) {
      this.openT = 0;
      w.flash = 0.15; w.sfx('boing');
      w.float('HATCH OPEN!', this.x, this.y - 26, 'm');
    }
  }

  circles(): HitCircle[] {
    const out: HitCircle[] = [];
    if (this.exposed) {
      out.push({ x: this.x - 1, y: this.y + 5, r: 10, k: 1.7, tag: CORE });
      for (const d of [-1, 1]) out.push({ x: this.x + d * 17, y: this.y - 4, r: 6, k: 0, tag: TIN });
      return out;
    }
    if (this.alive(HEAD)) { const a = this.headAt(); out.push({ x: a.x, y: a.y, r: 11, k: 1.7, tag: HEAD }); }
    if (this.alive(BEAR)) { const a = this.bearAt(); out.push({ x: a.x - 3, y: a.y + 4, r: 11, k: 1.7, tag: BEAR }); }
    if (this.alive(CRANE)) { const a = this.craneAt(); out.push({ x: a.x + 4, y: a.y + 5, r: 11, k: 1.7, tag: CRANE }); }
    out.push({ x: this.x, y: this.y - 4, r: 14, k: 0, tag: TIN });
    return out;
  }

  override draw(s: Surface, w: World): void {
    const open = this.exposed, blink = this.dead || (this.t % (open ? 0.9 : 3.4)) < 0.13;
    const jit = open && !this.dead ? Math.round(Math.sin(this.t * 37)) : 0;
    const x = this.x + jit, y = this.y;
    // where the block will land
    if (this.markT > 0 && !this.dead) {
      const gy = w.groundAt(this.blockX), col = w.c(((w.t * 10) | 0) & 1 ? 'm' : 'q');
      s.rect(this.blockX - 9, gy - 2, 19, 2, col);
      s.line(this.blockX - 4, gy - 12, this.blockX, gy - 8, col);
      s.line(this.blockX + 4, gy - 12, this.blockX, gy - 8, col);
      for (let yy = this.y + 44; yy < gy - 16; yy += 8) s.rect(this.blockX, yy, 1, 2, col);
    }
    this.put(s, w, 'b_assembled_key', (this.spin | 0) % 4, x + 9, y - 27, false);
    this.put(s, w, 'b_assembled', (open ? 2 : 0) + (blink ? 1 : 0), x, y, false);
    if (open) this.put(s, w, 'b_assembled_core', ((this.t * 5) | 0) & 1, x - 1, y + 5, this.partFlash[CORE]! > 0);
    if (this.alive(BEAR)) { const a = this.bearAt(); this.put(s, w, 'b_assembled_bear', this.wind[BEAR]! > 0 ? 1 : 0, a.x + jit, a.y, this.partFlash[BEAR]! > 0); }
    else this.stump(s, w, x - 20, y - 8);
    if (this.alive(CRANE)) { const a = this.craneAt(); this.put(s, w, 'b_assembled_crane', this.markT > 0.95 || this.wind[CRANE]! > 0 ? 0 : 1, a.x + jit, a.y + 2, this.partFlash[CRANE]! > 0); }
    else this.stump(s, w, x + 16, y - 6);
    if (this.alive(HEAD)) {
      const a = this.headAt(), flash = this.partFlash[HEAD]! > 0;
      // neck: a sprung coil bolted under the hips, never quite straight
      let px = x + 1, py = y + 21;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const nx = x + 1 + (a.x + 4 - x - 1) * t + (i & 1 ? 3 : -3) * (i < 6 ? 1 : 0), ny = y + 21 + (a.y - 8 - y - 21) * t;
        for (const [o, key] of [[-1, '0'], [0, flash ? '6' : '7'], [1, flash ? '6' : '8'], [2, '0']] as const) s.line(px | 0, (py + o) | 0, nx | 0, (ny + o) | 0, w.c(key));
        px = nx; py = ny;
      }
      this.put(s, w, 'b_assembled_head', this.wind[HEAD]! > 0 ? 1 : 0, a.x, a.y, flash);
      if (this.wind[HEAD]! > 0 && ((w.t * 16) | 0) & 1) s.circO((a.x - 10) | 0, (a.y + 6) | 0, 4, w.c('q'));
    }
    if (this.wind[BEAR]! > 0 && ((w.t * 16) | 0) & 1) { const a = this.bearAt(); s.circO((a.x - 4) | 0, (a.y - 12) | 0, 6, w.c('q')); }
  }

  private stump(s: Surface, w: World, x: number, y: number): void {
    s.rect(x, y, 5, 5, w.c('a'));
    s.line(x + 2, y + 4, x + (((w.t * 7) | 0) % 3) - 1, y + 11, w.c('l'));
    s.line(x + 3, y + 4, x + 6, y + 9, w.c('p'));
  }
}
