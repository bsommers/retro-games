// THE TANGLE. Only the lit bulb takes damage; the light chases round a slowly turning snarl of wire.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World } from '../world.ts';

const N = 8, TAU = Math.PI * 2, RX = 40, RY = 27;
const WHIP_TELL = 0.75, WHIP_DOWN = 0.2, WHIP_HOLD = 0.2, WHIP_UP = 0.3;
const ARC_TELL = 0.85, ARC_STRIKE = 0.3;

export class Tangle extends Boss {
  private stage = 0;
  private rot = 0.4;
  private readonly popped: boolean[] = Array.from({ length: N }, () => false);
  private lit = 2;
  private soak = 0;
  private litT = 2.6;
  private fakeT = 1;
  private fake = -1;
  private dripT = 2;
  private whipT = 3.5;
  /** Seconds into a whip lash, or -1. */
  private whip = -1;
  private whipX = 0;
  private again = false;
  private strT = 2;
  /** Seconds into the sideways strings, or -1. */
  private str = -1;
  private dropped = 0;
  private arcT = 1.5;
  private arc = -1;
  private arcX: number[] = [];

  constructor(w: World) { super(w, 'tangle'); }

  /** Where shots die short (the beach) it has to hang low enough to be hit at all. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.groundAt(w.W / 2) * (1 - w.clime.range) + 4 : 0;
    return Math.max(64, w.H * 0.2, reach + RY - 8);
  }

  private bulbPos(i: number): { x: number; y: number } {
    const a = this.rot + (i * TAU) / N, k = 1 + Math.sin(this.rot * 3 + i * 2.2) * 0.06;
    return { x: this.x + Math.cos(a) * RX * k, y: this.y + Math.sin(a) * RY * k };
  }

  private nextAlive(from: number): number {
    for (let d = 1; d <= N; d++) { const i = (from + d) % N; if (!this.popped[i]) return i; }
    return from;
  }

  private advance(w: World): void {
    if (this.stage < 2) this.lit = this.nextAlive(this.lit);
    else {
      const opts: number[] = [];
      for (let i = 0; i < N; i++) if (!this.popped[i] && i !== this.lit) opts.push(i);
      if (opts.length) this.lit = w.rng.pick(opts);
    }
    const gone = this.popped.filter(Boolean).length;
    this.litT = this.stage < 2 ? Math.max(1.1, 3.4 - this.stage * 0.4 - gone * 0.15) : w.rng.range(1.4, 2.3);
  }

  override damage(w: World, dmg: number, c: HitCircle): void {
    if (c.tag !== undefined && c.tag !== this.lit) return;
    super.damage(w, dmg, c);
    this.soak += dmg;
    if (this.soak < this.maxHp / 11 || this.hp <= 0) return;
    this.soak = 0;
    const p = this.bulbPos(this.lit);
    this.popped[this.lit] = true;
    w.burst(p.x, p.y, 22, ['q', 'o', '6', 'p'], 130);
    w.sfx('boom'); w.shakeAdd(3);
    const n = 5 + this.stage * 2;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - 0.5;
      w.fire('b_tangle_spark', p.x, p.y, u * 150 * w.sx, w.bs(0.5), { ay: 90 * w.sy });
    }
    if (this.popped.every(Boolean)) {
      this.popped.fill(false);
      w.float('NEW STRING!', this.x, this.y + 36, 'i');
      w.sfx('power');
    }
    this.advance(w);
  }

  override onDeflect(w: World, _c: HitCircle, x: number, y: number): void {
    w.burst(x, y, 2, ['o', 'q'], 40);
  }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want;
      w.float(want === 1 ? 'IT UNSPOOLS!' : 'SHORT CIRCUIT!', this.x, this.y + 38, 'q');
      w.sfx('growl'); w.shakeAdd(5);
      if (want === 2) this.str = -1;
    }
    const home = this.homeY(w);
    this.rot += STEP * (0.24 + this.stage * 0.06);
    const reach = Math.max(10, w.W / 2 - RX - 34);
    this.x += (w.W / 2 + Math.sin(this.t * (0.28 + this.stage * 0.04)) * reach - this.x) * Math.min(1, 3 * STEP);
    this.y = home + Math.sin(this.t * 1.7) * 3 + (this.stage === 2 ? Math.sin(this.t * 37) * 0.7 : 0);

    // the chase
    this.litT -= STEP;
    if (this.litT <= 0) this.advance(w);
    if (this.stage === 2) {
      this.fakeT -= STEP;
      if (this.fakeT <= -0.14) { this.fakeT = w.rng.range(0.35, 0.8); this.fake = w.rng.int(0, N - 1); }
    }

    // dark bulbs drip sparks
    this.dripT -= STEP * w.diff.fire;
    if (this.dripT <= 0) {
      this.dripT = 0.62 - this.stage * 0.09;
      const i = w.rng.int(0, N - 1);
      if (i !== this.lit) {
        if (this.stage > 0 && w.rng.chance(0.3)) w.fireAimed('b_tangle_spark', this.x, this.y + 10, w.bs(1.1), 3, 0.5);
        const p = this.bulbPos(i);
        const t = Math.max(1, (w.player.y - p.y) / w.bs(1.05));
        const vx = Math.max(-45, Math.min(45, (w.player.x - p.x) / t * 0.6)) + w.rng.range(-30, 30) * w.sx;
        w.fire('b_tangle_spark', p.x, p.y + 6, vx, w.bs(this.popped[i] ? 1.15 : 0.95));
      }
    }

    // the plug lashes
    if (this.whip < 0) {
      this.whipT -= STEP * w.diff.fire;
      if (this.whipT <= 0 && this.arc < 0) { this.whip = 0; this.whipX = w.player.x; w.sfx('warn'); }
    } else {
      const before = this.whip;
      this.whip += STEP;
      const hit = WHIP_TELL + WHIP_DOWN;
      if (before < WHIP_TELL && this.whip >= WHIP_TELL) w.sfx('whoosh');
      if (before < hit && this.whip >= hit) {
        const gy = w.groundAt(this.whipX);
        w.shakeAdd(5); w.sfx('slam');
        w.burst(this.whipX, gy - 3, 16, ['q', '6', 'o'], 110);
      }
      if (this.whip >= hit + WHIP_HOLD + WHIP_UP) { this.whip = -1; this.again = this.stage > 0 && !this.again; this.whipT = this.again ? 0.45 : 4.8 - this.stage * 0.6; }
    }

    // two strings stretch across and shed their bulbs
    if (this.stage >= 1) {
      if (this.str < 0) {
        this.strT -= STEP * w.diff.fire;
        if (this.strT <= 0) { this.str = 0; this.dropped = 0; w.sfx('wisp'); }
      } else {
        this.str += STEP;
        const list = this.strBulbs(w);
        while (this.dropped < list.length && this.str > 1.1 + this.dropped * 0.27) {
          const b = list[this.dropped]!;
          w.fire('b_tangle_drop' + (this.dropped % 3), b.x, b.y + 4, 0, w.bs(0.55), { ay: 75 * w.sy, r: 2.5 });
          w.sfx('tick');
          this.dropped++;
        }
        if (this.str > 1.6 + list.length * 0.27) { this.str = -1; this.strT = this.stage === 2 ? 9 : 6; }
      }
    }

    // short circuit: columns of current
    if (this.stage === 2) {
      if (this.arc < 0) {
        this.arcT -= STEP * w.diff.fire;
        if (this.arcT <= 0 && this.whip < 0) {
          this.arc = 0;
          const first = w.player.x;
          let other = first + (w.rng.chance(0.5) ? 1 : -1) * w.rng.range(62, 100);
          if (other < 12 || other > w.W - 12) other = first * 2 - other;
          this.arcX = [first, other];
          w.sfx('warn');
        }
      } else {
        const before = this.arc;
        this.arc += STEP;
        if (before < ARC_TELL && this.arc >= ARC_TELL) {
          w.sfx('slam'); w.shakeAdd(4);
          for (const x of this.arcX) w.burst(x, w.groundAt(x) - 3, 12, ['6', 'w', 'q'], 100);
        }
        if (this.arc >= ARC_TELL + ARC_STRIKE) { this.arc = -1; this.arcT = 2.6; }
      }
    }
  }

  /** Bulbs on the two sideways strings, in the order they fall (alternating, inside out). */
  private strBulbs(w: World): Array<{ x: number; y: number }> {
    const out: Array<{ x: number; y: number }> = [];
    const gap = Math.max(38, w.W / 9), y0 = this.homeY(w) + 46;
    for (let i = 0; i < 6; i++) for (const d of [-1, 1]) {
      const x = w.W / 2 + d * (gap * (i + 0.6) + (d > 0 ? gap * 0.35 : 0));
      if (x > 8 && x < w.W - 8) out.push({ x, y: y0 + Math.sin((x / gap) * Math.PI) * 5 });
    }
    return out;
  }

  private knotBlocks(lit: { x: number; y: number }, x: number, y: number, r: number): boolean {
    // never let dead weight sit directly under the lit bulb: it has to be reachable from below
    return !(y > lit.y && Math.abs(x - lit.x) < r + 4);
  }

  circles(): HitCircle[] {
    const lp = this.bulbPos(this.lit);
    const out: HitCircle[] = [{ x: lp.x, y: lp.y + 1, r: 10, k: 1, tag: this.lit }];
    for (let i = 0; i < N; i++) {
      if (i === this.lit || this.popped[i]) continue;
      const p = this.bulbPos(i);
      if (this.knotBlocks(lp, p.x, p.y, 5)) out.push({ x: p.x, y: p.y + 1, r: 5, k: 0, tag: i });
    }
    if (this.knotBlocks(lp, this.x, this.y, 15)) out.push({ x: this.x, y: this.y, r: 15, k: 0 });
    return out;
  }

  override hurt(): HitCircle[] {
    const out: HitCircle[] = [{ x: this.x, y: this.y, r: 18, k: 0 }];
    if (this.whip >= WHIP_TELL && this.whip < WHIP_TELL + WHIP_DOWN + WHIP_HOLD) {
      const pts = this.whipPath();
      for (let i = 2; i < pts.length; i++) out.push({ x: pts[i]!.x, y: pts[i]!.y, r: 6, k: 0 });
    }
    if (this.arc >= ARC_TELL) for (const x of this.arcX) out.push({ x, y: this.groundY, r: 7, k: 0 });
    return out;
  }

  /** Sleigh height, remembered from the last frame for the hurt circles. */
  private groundY = 0;
  private whipTo = 0;

  /** Cord from the knot to the plug. */
  private whipPath(): Array<{ x: number; y: number }> {
    const x0 = this.x, y0 = this.y + 16;
    let ex: number, ey: number, bow = 0;
    const rest = { x: this.x + 30 + Math.sin(this.t * 2.3) * 5, y: this.y + 34 + Math.sin(this.t * 3.1) * 3 };
    const hit = WHIP_TELL + WHIP_DOWN, back = hit + WHIP_HOLD;
    if (this.whip < 0) { ex = rest.x; ey = rest.y; bow = 10; }
    else if (this.whip < WHIP_TELL) {
      // rear up, pointing at the mark
      const k = Math.min(1, this.whip / 0.35);
      const ux = this.x + (this.whipX - this.x) * 0.35, uy = this.y + 38;
      ex = rest.x + (ux - rest.x) * k; ey = rest.y + (uy - rest.y) * k; bow = 18 * k;
    } else {
      const k = this.whip < hit ? (this.whip - WHIP_TELL) / WHIP_DOWN : this.whip < back ? 1 : 1 - (this.whip - back) / WHIP_UP;
      const sx = this.x + (this.whipX - this.x) * 0.35, sy = this.y + 38;
      ex = sx + (this.whipX - sx) * k; ey = sy + (this.whipTo - sy) * k; bow = 24 * (1 - k);
    }
    const out: Array<{ x: number; y: number }> = [];
    const n = Math.max(6, Math.ceil(Math.hypot(ex - x0, ey - y0) / 7));
    const side = ex < x0 ? -1 : 1;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      out.push({ x: x0 + (ex - x0) * u + Math.sin(u * Math.PI) * bow * side, y: y0 + (ey - y0) * u + Math.sin(u * TAU) * 3 });
    }
    return out;
  }

  private wire(s: Surface, w: World, x0: number, y0: number, x1: number, y1: number, sag: number): void {
    let px = x0, py = y0;
    for (let i = 1; i <= 10; i++) {
      const u = i / 10, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag;
      s.line(px, py + 1, x, y + 1, w.c('0'));
      s.line(px, py, x, y, w.c('h'));
      px = x; py = y;
    }
  }

  private bolt(s: Surface, w: World, x0: number, y0: number, x1: number, y1: number, wide: number): void {
    let px = x0, py = y0;
    const n = Math.max(3, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 9));
    for (let i = 1; i <= n; i++) {
      const j = i === n ? 0 : Math.sin(i * 7.3 + Math.floor(w.t * 30) * 2.1) * wide;
      const x = x0 + ((x1 - x0) * i) / n + j, y = y0 + ((y1 - y0) * i) / n;
      s.line(px - 1, py, x - 1, y, w.c('w')); s.line(px + 1, py, x + 1, y, w.c('w')); s.line(px, py, x, y, w.c('6'));
      px = x; py = y;
    }
  }

  draw(s: Surface, w: World): void {
    this.groundY = w.player.y;
    if (this.whip >= 0) this.whipTo = w.groundAt(this.whipX) - 7;
    const alive = !this.dead;
    const blinkTick = ((w.t * 12) | 0) & 1;

    // ground marks come first
    if (alive && this.whip >= 0 && this.whip < WHIP_TELL + WHIP_DOWN) {
      const gy = w.groundAt(this.whipX);
      for (let i = -10; i <= 10; i += 4) if ((((i + 20) >> 2) + blinkTick) & 1) s.rect(this.whipX + i - 1, gy - 1, 3, 2, w.c('q'));
      s.circO(this.whipX, gy - 9, 4 + (1 - this.whip / (WHIP_TELL + WHIP_DOWN)) * 10, w.c('m'));
    }

    // sideways strings
    if (alive && this.str >= 0) {
      const list = this.strBulbs(w), y0 = this.homeY(w) + 46;
      const grow = Math.min(1, this.str / 0.6);
      for (const d of [-1, 1]) this.wire(s, w, this.x + d * 14, this.y + 8, this.x + ((d < 0 ? 0 : w.W) - this.x) * grow, y0 - 4, 9 * grow);
      list.forEach((b, i) => {
        if (i < this.dropped || Math.abs(b.x - w.W / 2) > (w.W / 2) * grow) return;
        const soon = this.str > 1.1 + i * 0.27 - 0.55;
        if (soon && blinkTick) s.circ(b.x, b.y + 2, 5, w.c('6'));
        this.put(s, w, 'b_tangle_drop' + (i % 3), 0, b.x, b.y + 1 + (soon ? Math.sin(w.t * 40) : 0), false);
      });
    }

    // wires to the ring
    for (let i = 0; i < N; i++) {
      const p = this.bulbPos(i), q = this.bulbPos((i + 1) % N);
      this.wire(s, w, p.x, p.y - 6, q.x, q.y - 6, 7);
      this.wire(s, w, this.x, this.y, p.x, p.y - 6, i & 1 ? 6 : -4);
    }

    // tail and plug
    const tail = this.whipPath();
    for (let i = 1; i < tail.length; i++) {
      const a = tail[i - 1]!, b = tail[i]!;
      s.line(a.x + 1, a.y, b.x + 1, b.y, w.c('g')); s.line(a.x - 1, a.y, b.x - 1, b.y, w.c('0')); s.line(a.x, a.y, b.x, b.y, w.c('h'));
    }
    const end = tail[tail.length - 1]!;
    const hot = this.whip >= 0 && (this.whip > WHIP_TELL || blinkTick > 0);
    this.put(s, w, 'b_tangle_plug', hot ? 1 : 0, end.x, end.y + 3, false);

    const wince = this.dead || this.flash > 0 || (this.t % 3.3) < 0.15;
    this.put(s, w, 'b_tangle', this.stage * 2 + (wince ? 1 : 0), this.x, this.y, false);

    // bulbs: popped/dark first, the lit one on top
    const next = this.stage < 2 ? this.nextAlive(this.lit) : -1;
    const fake = this.stage === 2 && this.fakeT <= 0 ? this.fake : -1;
    for (let n = 0; n <= N; n++) {
      const i = n === N ? this.lit : n;
      if (n < N && i === this.lit) continue;
      const p = this.bulbPos(i);
      let f = this.popped[i] ? 5 : i === next ? 1 : 2 + (i % 3);
      if (i === this.lit && alive) f = 0;
      if (!this.popped[i] && i === fake && i !== this.lit) f = 0;
      if (this.dead) f = this.deadT * 4 > i * 0.8 ? 5 : ((w.t * 16) | 0) & 1 ? 0 : 2 + (i % 3);
      if (f === 1) s.circO(p.x, p.y + 1, 8, w.c('c'));
      if (f === 0 && i === this.lit && alive) {
        s.circ(p.x, p.y + 1, 9, w.c('o'));
        s.circ(p.x, p.y + 1, 8, w.c('p'));
        const spin = w.t * 3;
        for (let k = 0; k < 6; k++) {
          const a = spin + (k * TAU) / 6, r1 = 14 + (blinkTick ? 3 : 0);
          s.line(p.x + Math.cos(a) * 11, p.y + 1 + Math.sin(a) * 11, p.x + Math.cos(a) * r1, p.y + 1 + Math.sin(a) * r1, w.c('q'));
        }
      }
      this.put(s, w, 'b_tangle_bulb', f, p.x, p.y, f === 0 && this.flash > 0);
    }

    // arcs
    if (alive && this.arc >= 0) {
      this.arcX.forEach((x, k) => {
        const a = this.bulbPos((this.lit + 2 + k * 3) % N), b = this.bulbPos((this.lit + 3 + k * 3) % N);
        const top = this.y + RY + 8, gy = w.groundAt(x);
        this.bolt(s, w, a.x, a.y, b.x, b.y, 3);
        if (this.arc < ARC_TELL) {
          for (let y = top + ((w.t * 60) % 10); y < gy - 4; y += 10) s.rect(x - 1, y, 2, 4, w.c(blinkTick ? 'w' : '3'));
          s.line(a.x, a.y, x, top, w.c('3')); s.line(b.x, b.y, x, top, w.c('3'));
          for (let i = -8; i <= 8; i += 4) if ((((i + 16) >> 2) + blinkTick) & 1) s.rect(x + i - 1, gy - 1, 3, 2, w.c('w'));
        } else {
          this.bolt(s, w, a.x, a.y, x, top, 3);
          this.bolt(s, w, x, top, x, gy, 5);
          s.circ(x, gy - 3, 5, w.c('6'));
        }
      });
    }
  }
}
