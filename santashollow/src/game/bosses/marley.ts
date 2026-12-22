// MARLEY. A ghost nothing can touch until he pulls himself solid to swing something at you.
import type { Surface } from '../../core/surface.ts';
import { clamp } from '../../core/util.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import { spr } from '../sprites.ts';
import type { Enemy } from '../enemies.ts';
import type { Bullet, World } from '../world.ts';

const GHOST = 0, FORM = 1, SOLID = 2, FADE = 3;
type Attack = 'whip' | 'ledger' | 'lock' | 'box';
interface Ledger { x: number; y: number; fx: number; fy: number; tx: number; ty: number; t: number }
interface Lock { x: number; vx: number; wait: number; hops: number; b: Bullet | null }

const PLAN: Attack[][] = [['whip', 'ledger'], ['box', 'ledger', 'lock', 'whip'], ['box', 'lock', 'ledger', 'whip']];

export class Marley extends Boss {
  private stage = 0;
  private state = GHOST;
  private stateT = 1.2;
  private turn = 0;
  private attack: Attack = 'whip';
  private atkT = 0;
  private shots = 0;
  private nextThrow = 0;
  private driftTo = 0;
  private rattleT = 0;
  private fireT = 1;
  // whip
  private whipOn = false;
  private side = 1;
  private angle = 0;
  private reach = 0;
  private len = 0;
  private ax = 0;
  private ay = 0;
  // cash-box
  private boxOn = false;
  private boxX = 0;
  private boxY = 0;
  private boxT = 0;
  private boxDown = false;
  private drop: Bullet | null = null;
  private ledgers: Ledger[] = [];
  private locks: Lock[] = [];
  private wisps: Enemy[] = [];
  private wispT = 1;

  constructor(w: World) { super(w, 'marley'); this.driftTo = w.W / 2; }

  /** Clear of the health bar, and low enough to be hit where the sun melts long shots. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.groundAt(w.W / 2) * (1 - w.clime.range) + 4 : 0;
    return Math.max(62, w.H * 0.2, reach);
  }

  private get solid(): boolean { return this.state === SOLID; }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want; this.turn = 0;
      w.shakeAdd(5); w.sfx('slam');
      w.burst(this.x, this.y + 10, 22, ['8', '9', 'p', '7'], 100);
      w.float(want === 1 ? 'I WEAR THE CHAIN I FORGED' : 'EXPECT THE FIRST AT ONE', this.x, this.y - 36, want === 1 ? '7' : 'w');
      if (want === 2) { this.wispT = 0.5; this.state = GHOST; this.stateT = 1; this.whipOn = false; this.boxOn = false; this.drop = null; }
    }

    this.stateT -= STEP;
    switch (this.state) {
      case GHOST:
        this.x += clamp(this.driftTo - this.x, -90 * w.sx * STEP, 90 * w.sx * STEP);
        if (this.stateT <= 0) { this.state = FORM; this.stateT = this.stage === 2 ? 0.4 : 0.65; this.rattleT = 0; }
        break;
      case FORM:
        this.rattleT -= STEP;
        if (this.rattleT <= 0) { this.rattleT = 0.12; w.sfx('nut'); }
        if (this.stateT <= 0) this.begin(w);
        break;
      case SOLID:
        this.atkT += STEP;
        if (this.stage === 2) {
          if (this.stateT <= 0) this.fade(w);
        } else if (this.stateT <= 0 && !this.whipOn && !this.boxOn) this.fade(w);
        break;
      default:
        if (this.stateT <= 0) { this.state = GHOST; this.stateT = this.stage === 2 ? 0.55 : 1.3; }
    }
    this.y = this.homeY(w) + Math.sin(this.t * 1.7) * (this.solid ? 2 : 6);

    this.stepWhip(w);
    this.stepBox(w);
    this.stepLedgers(w);
    this.stepLocks(w);
    if (this.solid && this.attack === 'ledger' && this.shots > 0 && this.atkT >= this.nextThrow) { this.nextThrow += 0.42; this.shots--; this.throwLedger(w); }

    if (this.stage === 2) {
      this.wisps = this.wisps.filter((e) => !e.dead);
      this.wispT -= STEP;
      if (this.wispT <= 0 && this.wisps.length < 3) { this.wispT = 3.5; this.callWisp(w); }
    }
  }

  private begin(w: World): void {
    const plan = PLAN[this.stage]!;
    this.attack = plan[this.turn++ % plan.length]!;
    this.state = SOLID; this.atkT = 0; this.nextThrow = 0;
    this.stateT = this.stage === 2 ? 1.7 : 3.4;
    w.burst(this.x, this.y, 10, ['5', 'w', '6'], 70, 0);
    switch (this.attack) {
      case 'whip': {
        this.side = w.player.x >= this.x ? 1 : -1;
        this.whipOn = true;
        this.aimWhip(w);
        w.sfx('whoosh');
        break;
      }
      case 'ledger': this.shots = (this.stage === 0 ? 2 : 3) + (w.W > w.H ? 1 : 0); break;
      case 'lock': {
        const n = clamp(Math.round(w.W / 80), 3, 6) + (this.stage === 2 ? 1 : 0), gap = w.W / n, off = w.rng.range(0.25, 0.75);
        for (let i = 0; i < n; i++) {
          const x = clamp((i + off) * gap + w.rng.range(-8, 8), 14, w.W - 14);
          this.locks.push({ x, vx: (w.rng.chance(0.5) ? 1 : -1) * 34 * w.sx, wait: 0.7 + i * 0.18, hops: 1, b: null });
        }
        break;
      }
      case 'box':
        this.boxOn = true; this.boxDown = false; this.boxT = 0;
        this.boxX = w.player.x; this.boxY = this.y + 14;
        break;
    }
  }

  private fade(w: World): void {
    this.state = FADE; this.stateT = 0.3;
    this.whipOn = false; this.boxOn = false; this.drop = null; this.shots = 0;
    this.driftTo = clamp(w.W / 2 + w.rng.range(-0.34, 0.34) * w.W, 36, w.W - 36);
    w.sfx('wisp');
  }

  // ---------------------------------------------------------------- chain whip
  private aimWhip(w: World): void {
    this.ax = this.x + this.side * 22; this.ay = this.y - 6;
    const drop = w.groundAt(this.ax) - 9 - this.ay;
    this.reach = Math.min(w.W * 0.4, 105);
    this.len = Math.hypot(drop, this.reach);
    this.angle = 1.35 * this.side;
  }

  /** Where the swing stops (unsigned by side): short of the spot right under him, until he is desperate. */
  private endAngle(w: World): number {
    const stop = this.stage === 2 ? 9 : 15;
    return Math.atan2(stop - 22, w.groundAt(this.ax) - 9 - this.ay);
  }

  /** 0..0.8 wound up, then the swing. */
  private stepWhip(w: World): void {
    if (!this.whipOn) return;
    const wind = 0.8, swing = this.stage === 2 ? 0.75 : 0.95;
    this.ax = this.x + this.side * 22; this.ay = this.y - 6;
    if (this.atkT < wind) this.angle = (1.35 + Math.sin(this.atkT * 30) * 0.03) * this.side;
    else {
      if (this.atkT - STEP < wind) w.sfx('whoosh');
      const u = Math.min(1, (this.atkT - wind) / swing);
      this.angle = (1.35 - (1.35 - this.endAngle(w)) * u * u * (3 - 2 * u)) * this.side;
      if (u >= 1) this.whipOn = false;
    }
  }

  private whipLinks(): Array<{ x: number; y: number }> {
    const out: Array<{ x: number; y: number }> = [];
    // the free end trails the hand, so the chain bows
    const lag = this.atkT < 0.8 ? 0 : 0.12 * this.side;
    for (let d = 8; d <= this.len; d += 7) {
      const a = this.angle + lag * Math.sin((d / this.len) * Math.PI);
      out.push({ x: this.ax + Math.sin(a) * d, y: this.ay + Math.cos(a) * d });
    }
    return out;
  }

  // ---------------------------------------------------------------- cash-box
  private stepBox(w: World): void {
    if (!this.boxOn) return;
    this.boxT += STEP;
    const track = 0.45, lock = 0.95, top = this.y + 40;
    if (this.boxT < lock) {
      if (this.boxT < track) this.boxX += clamp(w.player.x - this.boxX, -240 * w.sx * STEP, 240 * w.sx * STEP);
      this.boxY += (top - this.boxY) * Math.min(1, 8 * STEP);
    } else if (!this.boxDown) {
      // the plunge itself is an enemy bullet, so shields, jingles and the eye all treat it as one
      const floor = w.groundAt(this.boxX) - 9;
      if (!this.drop) {
        w.fire('b_marley_box', this.boxX, this.boxY, 0, 240 * w.sy, { ay: 650 * w.sy, r: 8 });
        this.drop = w.bullets[w.bullets.length - 1] ?? null;
        w.sfx('whoosh');
      }
      const d = this.drop;
      if (d) this.boxY = Math.min(floor, d.y);
      if (!d || d.dead || d.y >= floor) {
        if (d) d.dead = true;
        this.drop = null;
        this.boxY = floor; this.boxDown = true; this.boxT = lock;
        w.shakeAdd(7); w.sfx('thud');
        const n = 2 + this.stage;
        for (let i = 0; i < n; i++) for (const dir of [-1, 1]) {
          const k = (i + 1) / n;
          w.fire('b_marley_coin', this.boxX + dir * 12, this.boxY - 4, dir * (28 + 66 * k) * w.sx, -(130 + 40 * k) * w.sy, { ay: 230 * w.sy, r: 2 });
        }
      }
    } else if (this.boxT > lock + 0.45) {
      this.boxY -= 420 * w.sy * STEP;
      if (this.boxY <= top) this.boxOn = false;
    }
  }

  // ---------------------------------------------------------------- ledgers and padlocks
  private throwLedger(w: World): void {
    const tx = clamp(w.player.x + w.rng.range(-70, 70), 24, w.W - 24);
    const ty = w.H * w.rng.range(0.36, 0.48);
    this.ledgers.push({ x: this.x, y: this.y, fx: this.x, fy: this.y, tx, ty, t: 0 });
    w.sfx('tick');
  }

  private stepLedgers(w: World): void {
    for (let i = this.ledgers.length - 1; i >= 0; i--) {
      const l = this.ledgers[i]!;
      const before = l.t;
      l.t += STEP;
      const u = Math.min(1, l.t / 0.55), k = u * (2 - u);
      l.x = l.fx + (l.tx - l.fx) * k; l.y = l.fy + (l.ty - l.fy) * k;
      if (before < 0.65 && l.t >= 0.65) w.sfx('warn');
      if (l.t < 1.15) continue;
      const n = this.stage === 0 ? 5 : 6;
      w.fireAimed('b_marley_paper', l.x, l.y + 4, w.bs(1.0), n, 0.27 * (n - 1));
      w.sfx('shoot2');
      w.burst(l.x, l.y, 8, ['f', '6'], 60);
      this.ledgers.splice(i, 1);
    }
  }

  /** Padlocks are bullets too; he only teaches them to hop. */
  private stepLocks(w: World): void {
    for (let i = this.locks.length - 1; i >= 0; i--) {
      const l = this.locks[i]!;
      if (l.wait > 0) {
        l.wait -= STEP;
        if (l.wait <= 0) {
          w.fire('b_marley_lock', l.x, -12, 0, 0, { ay: 420 * w.sy, r: 5.5 });
          l.b = w.bullets[w.bullets.length - 1] ?? null;
        }
        continue;
      }
      const b = l.b;
      if (!b || b.dead) { this.locks.splice(i, 1); continue; }
      l.x = b.x;
      const floor = w.groundAt(b.x) - 7;
      if (b.y >= floor && b.vy > 0) {
        w.sfx('clink'); w.burst(b.x, floor + 6, 6, ['7', '8'], 60);
        if (l.hops > 0) { l.hops--; b.y = floor; b.vy = -150 * w.sy; b.vx = l.vx; }
        else { b.dead = true; this.locks.splice(i, 1); }
      }
    }
  }

  private callWisp(w: World): void {
    const n = this.wisps.length, cols = w.cols;
    const e = w.spawn('wisp', this.x, this.y);
    const used = this.wisps.map((o) => o.col);
    const col = [1, cols - 2, (cols - 1) >> 1].find((c) => !used.includes(c)) ?? n;
    e.col = col; e.row = 3; e.t = 0; e.dur = 1.4;
    e.path = [this.x, this.y, this.x, this.y + 70, w.W / 2 + (col - (cols - 1) / 2) * 30, this.y + 60, 0, 0];
    this.wisps.push(e);
    w.sfx('bell');
    if (n === 0) w.float('EXPECT THE FIRST AT ONE', this.x, this.y - 36, 'w');
  }

  // ---------------------------------------------------------------- the world's view
  circles(): HitCircle[] {
    if (!this.solid && !this.dead) return [];
    return [{ x: this.x, y: this.y - 17, r: 9, k: 1.4 }, { x: this.x, y: this.y + 3, r: 14, k: 1 }, { x: this.x, y: this.y + 19, r: 9, k: 1 }];
  }

  override hurt(): HitCircle[] {
    const out: HitCircle[] = [];
    if (this.whipOn && this.atkT >= 0.8) for (const p of this.whipLinks()) out.push({ x: p.x, y: p.y, r: 3, k: 0 });
    if (this.boxOn && this.boxDown) out.push({ x: this.boxX, y: this.boxY, r: 10, k: 0 });
    return out;
  }

  override damage(w: World, dmg: number, c: HitCircle): void {
    // a jingle cannot touch what is not there
    if (this.solid) super.damage(w, dmg, c);
  }

  private links(s: Surface, w: World, x0: number, y0: number, x1: number, y1: number, sag: number, lit: boolean): void {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      this.put(s, w, 'b_marley_link', i & 1, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag, lit);
    }
  }

  /** Dashes on the ground between two points: something is about to land here. */
  private mark(s: Surface, w: World, x0: number, x1: number): void {
    const a = Math.max(2, Math.min(x0, x1)), b = Math.min(w.W - 2, Math.max(x0, x1));
    for (let x = a; x < b; x += 4) if (((((x - a) / 4) | 0) + ((w.t * 12) | 0)) & 1) s.rect(x, w.groundAt(x) - 4, 3, 3, w.c('m'));
  }

  draw(s: Surface, w: World): void {
    const blink = this.dead || this.flash > 0 || (this.t % 2.9) < 0.14;
    const frame = this.stage * 2 + (blink ? 1 : 0);
    const g = spr(w.bank, 'b_marley', frame), x = this.x - (g.w >> 1), y = this.y - (g.h >> 1);
    const flick = ((w.t * 12) | 0) % 2 === 0;

    if (this.solid || this.dead) this.put(s, w, 'b_marley', frame, this.x, this.y);
    else {
      const a = this.entering ? 0.4 : this.state === FORM ? 0.3 + 0.4 * (1 - clamp(this.stateT / 0.65, 0, 1))
        : this.state === FADE ? 0.3 + 0.5 * clamp(this.stateT / 0.3, 0, 1) : 0.3 + Math.sin(this.t * 4) * 0.05;
      s.blitA(g, x, y, a);
      if (this.state === FORM && flick) s.blit(spr(w.bank, 'b_marley_rim', frame), x, y);
    }

    if (this.whipOn) {
      const winding = this.atkT < 0.8;
      if (winding) {
        const drop = w.groundAt(this.ax) - 9 - this.ay;
        this.mark(s, w, this.ax + this.side * this.reach, this.ax + this.side * drop * Math.tan(this.endAngle(w)));
      }
      const pts = this.whipLinks();
      pts.forEach((p, i) => this.put(s, w, 'b_marley_link', i & 1, p.x, p.y, winding && flick));
      const tip = pts[pts.length - 1];
      if (tip) this.put(s, w, 'b_marley_lock', 0, tip.x, tip.y, false);
    }
    if (this.boxOn) {
      if (this.boxT < 0.95) this.mark(s, w, this.boxX - 14, this.boxX + 14);
      this.links(s, w, this.x, this.y + 8, this.boxX, this.boxY - 9, this.boxT < 0.95 ? 10 : 0, false);
      // while it falls the world draws it
      if (!this.drop) this.put(s, w, 'b_marley_box', 0, this.boxX, this.boxY, this.boxT >= 0.45 && this.boxT < 0.95 && flick);
    }
    for (const l of this.ledgers) {
      const open = l.t >= 0.65;
      this.put(s, w, 'b_marley_ledger', open ? 1 : 0, l.x, l.y, open && flick);
    }
    for (const l of this.locks) this.mark(s, w, l.x - 8, l.x + 8);
  }
}
