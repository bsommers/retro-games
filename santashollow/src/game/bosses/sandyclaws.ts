// SANDY CLAWS. A giant crab who holds both claws in front of its face: it can only be hurt on a side whose
// claw has left to attack. Snaps out bubbles, pinches down at the sleigh, drifts bubble curtains, and in
// the last third throws its hat.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World } from '../world.ts';

type Act = 'guard' | 'snap' | 'pinch' | 'raise';
interface Claw {
  s: -1 | 1; act: Act; t: number; x: number; y: number; open: boolean;
  /** pinch target and the point the reach starts from */
  tx: number; ty: number; fx: number; fy: number; fired: number;
}

const CLAW_R = 11;
const SNAP_WIND = 0.6, SNAP_END = 1.9, SNAP_BACK = 0.3;
const PINCH_WIND = 0.85, PINCH_LOCK = 0.55, PINCH_DOWN = 0.55, PINCH_HOLD = 0.3, PINCH_UP = 0.65;
const HAT_WIND = 0.8, HAT_FLY = 2.6;

const ease = (u: number): number => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
/** 0 on a tall field, 1 on a 240 px one: how much to ease off where there is less room to read an attack. */
const short = (w: World): number => Math.max(0, Math.min(1, (360 - w.H) / 120));
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;

export class SandyClaws extends Boss {
  private readonly claws: Claw[] = ([-1, 1] as const).map((s) => ({ s, act: 'guard', t: 0, x: 0, y: -60, open: false, tx: 0, ty: 0, fx: 0, fy: 0, fired: 0 }));
  private stage = 0;
  private restT = 0.8;
  private move = 0;
  private side: -1 | 1 = -1;
  // scuttle
  private goalX = -1;
  private pauseT = 0.5;
  private walk = 0;
  private addT = 5;
  // curtain
  private curtainT = -1;
  private curtainRow = 0;
  private gap = 0;
  // hat
  private hatT = -1;
  private hatCool = 2;
  private hx = 0; private hy = 0; private hx0 = 0; private hy0 = 0; private htx = 0; private hty = 0;

  constructor(w: World) { super(w, 'sandyclaws'); }

  /** Low enough that shots which melt at 60% of the way up still reach the face. */
  override homeY(w: World): number { return Math.max(60, Math.round((w.groundAt(w.W / 2) - 9) * 0.4 + 12)); }

  /** Wide playfields make the sleigh quicker sideways, so the bubbles keep pace. */
  private wide(w: World): number { return Math.max(1, Math.min(1.35, w.sx)); }

  private guardX(c: Claw): number { return this.x + c.s * 13; }
  private guardY(): number { return this.y + 15; }

  private start(w: World, c: Claw, act: Act): void {
    c.act = act; c.t = 0; c.fired = 0;
    if (act !== 'raise') w.sfx('warn');
  }

  override step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want;
      w.shakeAdd(5); w.sfx('growl');
      w.burst(this.x, this.y, 20, ['l', 'm', 'f'], 100);
      w.float(want === 1 ? 'BOTH CLAWS!' : 'HO HO HOLD STILL', this.x, this.y - 32, 'q');
      this.restT = 0.9;
    }
    this.scuttle(w);
    this.think(w);
    for (const c of this.claws) this.stepClaw(w, c);
    this.stepCurtain(w);
    this.stepHat(w);
    this.addT -= STEP;
    if (this.addT <= 0) {
      this.addT = 8 - this.stage;
      let n = 0;
      for (const e of w.enemies) if (!e.dead && e.kind === 'crab') n++;
      if (n < Math.min(3, this.stage + 1)) {
        const x = w.rng.chance(0.5) ? 16 : w.W - 16;
        w.spawn('crab', x, this.y - 10);
        w.burst(x, this.y - 10, 10, ['e', 'f'], 60);
      }
    }
  }

  /** Quick sideways dashes with pauses; never a glide. */
  private scuttle(w: World): void {
    const lo = 44, hi = w.W - 44;
    if (this.goalX < 0) {
      this.pauseT -= STEP;
      if (this.pauseT <= 0) {
        const near = w.rng.chance(0.4);
        const t = near ? w.player.x + w.rng.range(-40, 40) : this.x + w.rng.pick([-1, 1]) * w.rng.range(30, 90);
        this.goalX = Math.max(lo, Math.min(hi, t));
      }
    } else {
      const v = (110 + this.stage * 35) * w.sx * STEP, d = this.goalX - this.x;
      this.walk += STEP * 14;
      if (Math.abs(d) <= v) { this.x = this.goalX; this.goalX = -1; this.pauseT = w.rng.range(0.5, 1.1) - this.stage * 0.12; }
      else this.x += Math.sign(d) * v;
    }
    this.y = this.homeY(w) - (this.goalX < 0 ? 0 : (this.walk | 0) & 1);
  }

  private think(w: World): void {
    if (this.curtainT >= 0 || this.claws.some((c) => c.act !== 'guard')) return;
    this.restT -= STEP * w.diff.fire;
    if (this.restT > 0) return;
    const [l, r] = this.claws as [Claw, Claw];
    const near = w.player.x < this.x ? l : r;
    this.side = this.side === 1 ? -1 : 1;
    const one = this.side < 0 ? l : r, other = this.side < 0 ? r : l;
    const k = this.move++ % (this.stage === 2 ? 2 : 3);
    this.restT = 1.1 - this.stage * 0.2 + 0.35 * short(w);
    if (this.stage === 0) {
      if (k === 0) this.start(w, one, 'snap');
      else if (k === 1) this.start(w, near, 'pinch');
      else this.startCurtain(w);
    } else if (this.stage === 1) {
      if (k === 0) { this.start(w, l, 'snap'); this.start(w, r, 'snap'); r.t = -0.45; }
      else if (k === 1) { this.start(w, near, 'pinch'); this.start(w, near === l ? r : l, 'snap'); }
      else this.startCurtain(w);
    } else if (k === 0) {
      // the wide curtain, pinching through it
      this.startCurtain(w);
      this.start(w, near, 'pinch'); near.t = -0.7;
    } else { this.start(w, one, 'pinch'); this.start(w, other, 'snap'); other.t = -0.5; }
  }

  private stepClaw(w: World, c: Claw): void {
    const gx = this.guardX(c), gy = this.guardY();
    c.t += STEP;
    const t = c.t;
    const down = PINCH_DOWN * (1 + 0.4 * short(w));
    const reach = (x: number, y: number, u: number): void => { c.x = mix(gx, x, ease(u)); c.y = mix(gy, y, ease(u)); };
    switch (c.act) {
      case 'guard': c.x = gx; c.y = gy + Math.sin(this.t * 3 + c.s) * 1.5; c.open = false; break;
      case 'raise': {
        reach(this.x + c.s * 36, this.y - 6, t / 0.3);
        c.open = ((t * 5) | 0) % 2 === 0;
        if (this.curtainT < 0) { c.act = 'guard'; c.open = false; }
        break;
      }
      case 'snap': {
        const ox = this.x + c.s * 36, oy = this.y + 2;
        if (t < SNAP_END) reach(ox, oy, t / 0.3); else reach(ox, oy, 1 - (t - SNAP_END) / SNAP_BACK);
        const shots = [SNAP_WIND, SNAP_WIND + 0.7];
        c.open = t > 0.15 && t < SNAP_END && !shots.some((s) => t >= s && t < s + 0.15);
        if (c.fired < shots.length && t >= shots[c.fired]!) {
          const n = 3 + Math.min(2, this.stage) - (c.fired && this.stage === 0 ? 1 : 0) + (w.sx > 1.3 && !short(w) ? 2 : 0);
          w.fireAimed('b_sandyclaws_bubble', c.x, c.y - 4, w.bs(0.8 * this.wide(w)), n, 0.34 * (n - 1));
          for (let i = w.bullets.length - n; i < w.bullets.length; i++) if (i >= 0) w.bullets[i]!.r = 4;
          w.burst(c.x, c.y - 8, 8, ['5', '6'], 50, 0);
          w.sfx('chomp');
          c.fired++;
        }
        if (t >= SNAP_END + SNAP_BACK) { c.act = 'guard'; c.open = false; }
        break;
      }
      case 'pinch': {
        const ox = this.x + c.s * 34, oy = this.y + 6;
        if (t < PINCH_WIND) {
          reach(ox, oy, t / 0.3);
          c.open = t > 0.2;
          // a short field drops the claw slower and locks its aim earlier
          if (t < PINCH_WIND - mix(PINCH_LOCK / Math.max(1, w.sx), 0.65, short(w))) c.tx = Math.max(14, Math.min(w.W - 14, w.player.x));
          c.ty = w.groundAt(c.tx) - 11;
          c.fx = c.x; c.fy = c.y;
        } else if (t < PINCH_WIND + down) {
          if (!c.fired) { c.fired = 1; w.sfx('whoosh'); }
          const u = (t - PINCH_WIND) / down;
          c.x = mix(c.fx, c.tx, ease(u)); c.y = mix(c.fy, c.ty, u * u);
        } else if (t < PINCH_WIND + down + PINCH_HOLD) {
          if (c.fired === 1) {
            c.fired = 2; c.open = false; w.sfx('chomp'); w.shakeAdd(4);
            w.burst(c.tx, c.ty + 8, 14, ['e', 'f', 'd'], 90);
          }
          c.x = c.tx; c.y = c.ty;
        } else {
          const u = ease((t - PINCH_WIND - down - PINCH_HOLD) / PINCH_UP);
          c.x = mix(c.tx, gx, u); c.y = mix(c.ty, gy, u);
          if (u >= 1) c.act = 'guard';
        }
        break;
      }
    }
  }

  private startCurtain(w: World): void {
    this.curtainT = 0; this.curtainRow = 0;
    this.gap = w.rng.int(0, this.stage === 2 ? 5 : 4);
    w.sfx('bell');
    for (const c of this.claws) if (c.act === 'guard') this.start(w, c, 'raise');
  }

  /** Columns of the curtain that carry bubbles: runs with gaps a sleigh can sit in. */
  private columns(w: World): number[] {
    const n = Math.floor((w.W - 12) / 24), x0 = (w.W - (n - 1) * 24) / 2, out: number[] = [];
    const period = this.stage === 2 ? 6 : 5, filled = period - 2;
    for (let i = 0; i < n; i++) if ((i + this.gap) % period < filled) out.push(x0 + i * 24);
    return out;
  }

  private stepCurtain(w: World): void {
    if (this.curtainT < 0) return;
    this.curtainT += STEP;
    const rows = 3 + (this.stage > 0 ? 1 : 0);
    if (this.curtainRow < rows && this.curtainT >= 0.7 + this.curtainRow * 0.45) {
      this.curtainRow++;
      const cols = this.columns(w);
      cols.forEach((x, i) => { if (w.bullets.length < 80) w.fire('b_sandyclaws_bubble', x + w.rng.range(-2, 2), this.y - 30 + (i & 1) * 9, 0, w.bs(0.55 * this.wide(w)), { r: 4 }); });
      w.sfx('shoot2');
    }
    if (this.curtainT > 0.7 + rows * 0.45 + 0.5) this.curtainT = -1;
  }

  private stepHat(w: World): void {
    if (this.stage < 2) return;
    if (this.hatT < 0) {
      this.hatCool -= STEP * w.diff.fire;
      if (this.hatCool > 0) return;
      this.hatT = 0; w.sfx('warn');
      w.float('HO HO HOLD STILL', this.x, this.y - 34, 'q');
      this.htx = Math.max(20, Math.min(w.W - 20, w.player.x));
    }
    this.hatT += STEP;
    if (this.hatT < HAT_WIND) {
      this.hx0 = this.x; this.hy0 = this.y - 16;
      this.hty = w.groundAt(this.htx) - 11;
      this.hx = this.hx0; this.hy = this.hy0;
      return;
    }
    const u = (this.hatT - HAT_WIND) / HAT_FLY;
    if (u >= 1) { this.hatT = -1; this.hatCool = 3.2; return; }
    [this.hx, this.hy] = this.hatAt(u);
    if (((this.hatT * 60) | 0) % 16 === 0) w.sfx('whoosh');
  }

  /** Out to the sleigh's old spot and home again, bowing sideways both ways. */
  private hatAt(u: number): [number, number] {
    const k = Math.sin(Math.PI * u), bow = Math.sin(Math.PI * 2 * u) * 40 * (this.htx < this.hx0 ? -1 : 1);
    return [mix(this.hx0, this.htx, k) + bow, mix(this.hy0, this.hty, k)];
  }

  override whileDead(w: World): void {
    super.whileDead(w);
    this.hatT = -1; this.curtainT = -1;
    for (const c of this.claws) { c.act = 'guard'; c.open = true; c.x = this.x + c.s * (13 + this.deadT * 18); c.y = this.guardY() + this.deadT * this.deadT * 9; }
  }

  private away(c: Claw): boolean { return Math.hypot(c.x - this.guardX(c), c.y - this.guardY()) > 9; }

  override circles(): HitCircle[] {
    const out: HitCircle[] = this.claws.map((c) => ({ x: c.x, y: c.y, r: CLAW_R, k: 0 }));
    for (const c of this.claws) if (this.away(c)) out.push({ x: this.x + c.s * 8, y: this.y + 3, r: 11, k: 1.15 });
    return out;
  }

  override hurt(): HitCircle[] {
    const out: HitCircle[] = this.claws.map((c) => ({ x: c.x, y: c.y, r: CLAW_R - 3, k: 0 }));
    out.push({ x: this.x, y: this.y, r: 16, k: 1 });
    if (this.hatT >= HAT_WIND) out.push({ x: this.hx, y: this.hy, r: 8, k: 0 });
    return out;
  }

  override onDeflect(w: World, _c: HitCircle, x: number, y: number): void {
    w.burst(x, y, 2, ['n', 'f'], 40);
  }

  override draw(s: Surface, w: World): void {
    const flashing = ((w.t * 10) | 0) & 1;
    // ground markers under a coming pinch or hat
    const marker = (x: number, half: number): void => {
      const gy = w.groundAt(x);
      for (let i = -half; i < half; i += 4) if (((i >> 2) + ((w.t * 12) | 0)) & 1) s.rect(x + i, gy - 1, 3, 2, w.c('l'));
      if (flashing) { s.rect(x - 1, gy - 12, 3, 6, w.c('q')); s.rect(x - 1, gy - 5, 3, 2, w.c('q')); }
    };
    if (!this.dead) for (const c of this.claws) if (c.act === 'pinch' && c.t >= 0 && c.t < PINCH_WIND + PINCH_DOWN * (1 + 0.4 * short(w))) marker(c.tx, 14);
    if (this.hatT >= 0 && this.hatT < HAT_WIND + HAT_FLY * 0.5) {
      marker(this.htx, 12);
      if (this.hatT < HAT_WIND) for (let u = 0.04; u < 1; u += 0.04) { const [x, y] = this.hatAt(u); s.rect(x - 1, y - 1, 2, 2, w.c(flashing ? 'q' : '6')); }
    }
    // where the curtain will fall
    if (this.curtainT >= 0 && this.curtainT < 0.7) for (const x of this.columns(w)) s.circO(x, this.y - 26, 1 + ((this.curtainT * 6) | 0), w.c(flashing ? '6' : '4'));

    const blink = this.dead || this.flash > 0 || (this.t % 2.9) < 0.13;
    const bx = this.x + 4, by = this.y - 2; // the body canvas is off centre to make room for the list
    this.put(s, w, 'b_sandyclaws_legs', this.goalX < 0 ? 0 : (this.walk >> 0) & 1, bx, by, false);
    // jointed arms
    for (const c of this.claws) {
      const sx = this.x + c.s * 20, sy = this.y + 6;
      const far = Math.hypot(c.x - sx, c.y - sy);
      const ex = (sx + c.x) / 2 + c.s * (far > 40 ? 22 : 15), ey = (sy + c.y) / 2 + (far > 40 ? -10 : 7);
      const limb = (x0: number, y0: number, x1: number, y1: number): void => {
        for (const d of [-3, 3]) s.line(x0 + d, y0, x1 + d, y1, w.c('0'));
        for (let d = -2; d <= 2; d++) s.line(x0 + d, y0, x1 + d, y1, w.c(d < 0 ? 'm' : d < 2 ? 'l' : 'k'));
      };
      limb(sx, sy, ex, ey); limb(ex, ey, c.x, c.y);
      // shell joints along a stretched arm
      if (far > 40) for (const [x0, y0, x1, y1] of [[sx, sy, ex, ey], [ex, ey, c.x, c.y]] as const) for (const u of [0.33, 0.66]) {
        const jx = mix(x0, x1, u), jy = mix(y0, y1, u);
        s.circ(jx, jy, 3, w.c('0')); s.circ(jx, jy, 2, w.c('o'));
      }
      s.circ(ex, ey, 4, w.c('0')); s.circ(ex, ey, 3, w.c('m'));
    }
    this.put(s, w, 'b_sandyclaws', this.stage * 2 + (blink ? 1 : 0), bx, by);
    const hatted = this.hatT < HAT_WIND;
    if (hatted) {
      const jig = this.hatT >= 0 ? (flashing ? 2 : -2) : 0;
      this.put(s, w, 'b_sandyclaws_hat', 0, this.x + 1 + jig, this.y - 14);
    }
    for (const c of this.claws) {
      const down = c.act === 'pinch' && c.t >= PINCH_WIND && c.t < PINCH_WIND + PINCH_DOWN * (1 + 0.4 * short(w)) + PINCH_HOLD + 0.2;
      // wind-up: the claw that is about to act flashes
      const warn = c.act !== 'guard' && c.act !== 'raise' && c.t >= 0 && c.t < SNAP_WIND && !!flashing;
      this.put(s, w, 'b_sandyclaws_claw', (down ? 2 : 0) + (c.open ? 1 : 0), c.x, c.y, warn, c.s > 0);
    }
    if (!hatted) this.put(s, w, 'b_sandyclaws_hat', ((this.hatT * 12) | 0) & 3, this.hx, this.hy, false);
  }
}
