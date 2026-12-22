// THE YULE CAT. Too big for the screen: eyes, grin and paws out of the dark. Only an open eye can be hurt.
import { rgb, type Surface } from '../../core/surface.ts';
import { bayer } from '../../core/util.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World, Bullet } from '../world.ts';

type Attack = 'slam' | 'double' | 'hair' | 'yarn' | 'swipe' | 'rain';
const PLAN: Attack[][] = [
  ['slam', 'hair', 'slam', 'rain', 'yarn'],
  ['double', 'swipe', 'hair', 'slam', 'rain', 'yarn'],
  ['double', 'yarn', 'swipe', 'double', 'hair', 'rain'],
];
const DUR: Record<Attack, number> = { slam: 2, double: 2.7, hair: 2.1, yarn: 1.5, swipe: 3, rain: 2.8 };
// slam timeline, seconds: look, raise, fall, pin, climb back
const RAISE = 0.45, FALL = 0.95, LAND = 1.15, LIFT = 1.65, HOME = 2.2;
const SWIPE_GO = 0.75, SWIPE_END = 2.55;

interface Paw {
  x: number; y: number;
  /** Seconds into a slam, or -1. */
  slam: number;
  tx: number; ty: number;
}

export class YuleCat extends Boss {
  private stage = 0;
  private atk: Attack | null = null;
  private atkT = 1.2;
  private idx = 0;
  private shot = 0;
  private readonly paws: Paw[] = [{ x: 30, y: -60, slam: -1, tx: 0, ty: 0 }, { x: 210, y: -60, slam: -1, tx: 0, ty: 0 }];
  private readonly open = [1, 1];
  private swipe = -1;
  private swipeDir = 1;
  private swipeDrop = 0;
  private swipeGap = 0;
  private balls: Bullet[] = [];
  private purrT = 0;
  private gapAt = 0;

  constructor(w: World) { super(w, 'yulecat'); }

  /** Where shots die short (the beach) it has to lean down far enough for the eyes to be hit at all. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.groundAt(w.W / 2) * (1 - w.clime.range) + 4 : 0;
    return Math.max(72, w.H * 0.2, reach);
  }

  private sep(w: World): number { return Math.min(48, w.W * 0.18); }

  private eyePos(w: World, i: number): { x: number; y: number } {
    let x = this.x + (i ? 1 : -1) * this.sep(w), y = this.y;
    if (this.stage === 2) {
      // the eyes go their own ways
      x += Math.sin(this.t * (i ? 1.3 : 0.9) + i * 2) * 18;
      y += Math.sin(this.t * (i ? 1.1 : 1.6) + i * 4) * 13;
    }
    return { x, y };
  }

  private restPos(w: World, i: number): { x: number; y: number } {
    const x = this.x + (i ? 1 : -1) * (this.sep(w) + 50);
    return { x: Math.max(20, Math.min(w.W - 20, x)), y: this.y + 46 + Math.sin(this.t * 1.8 + i * 3) * 3 };
  }

  private startSlam(w: World, i: number): void {
    const p = this.paws[i]!;
    p.slam = 0;
    p.tx = Math.max(18, Math.min(w.W - 18, w.player.x));
    p.ty = w.groundAt(p.tx) - 19;
    w.sfx('warn');
  }

  private start(w: World, a: Attack): void {
    this.atk = a; this.atkT = 0; this.shot = 0;
    if (a === 'slam' || a === 'double') this.startSlam(w, w.player.x < this.x ? 0 : 1);
    else if (a === 'swipe') {
      this.swipe = 0; this.swipeDir = w.player.x < w.W / 2 ? -1 : 1; this.swipeDrop = 0;
      this.swipeGap = Math.max(34, Math.min(w.W - 34, w.player.x + (w.rng.chance(0.5) ? 44 : -44)));
      w.sfx('growl');
    } else if (a === 'rain') {
      w.float('NEW CLOTHES?', w.W / 2, this.y + 82, 'q');
      this.gapAt = w.rng.int(0, this.slots(w) - 3);
      w.sfx('bell');
    } else w.sfx('wisp');
  }

  private slots(w: World): number { return Math.floor((w.W - 12) / 27); }

  override damage(w: World, dmg: number, c: HitCircle): void {
    super.damage(w, dmg, c);
    if (w.rng.chance(0.08)) w.float('MRRROW!', c.x, c.y - 18, 'm');
  }

  override onDeflect(w: World, c: HitCircle, x: number, y: number): void {
    if (c.tag !== undefined) w.burst(x, y, 2, ['9', '8'], 30);
  }

  step(w: World): void {
    const want = this.frac > 0.66 ? 0 : this.frac > 0.33 ? 1 : 2;
    if (want > this.stage) {
      this.stage = want; this.idx = 0;
      w.float(want === 1 ? 'STILL IN LAST YEAR\'S SOCKS?' : 'LIGHTS OUT.', w.W / 2, this.y + 82, 'm');
      w.sfx('growl'); w.shakeAdd(7);
    }
    const reach = Math.max(0, Math.min(w.W * 0.17, w.W / 2 - this.sep(w) - 26));
    this.x += (w.W / 2 + Math.sin(this.t * 0.45) * reach - this.x) * Math.min(1, 2.5 * STEP);
    this.y = this.homeY(w) + Math.sin(this.t * 1.3) * 3;

    // choose what to do next
    this.atkT += STEP * (this.atk ? 1 : w.diff.fire);
    if (!this.atk) {
      if (this.atkT >= 1 - this.stage * 0.3) { const plan = PLAN[this.stage]!; this.start(w, plan[this.idx++ % plan.length]!); }
    } else {
      this.attack(w, this.atk);
      if (this.atkT >= DUR[this.atk]) { this.atk = null; this.atkT = 0; }
    }

    this.stepPaws(w);
    this.stepEyes();
    this.stepYarn(w);

    if (this.stage === 2) {
      this.purrT -= STEP;
      if (this.purrT <= 0) { this.purrT = 0.45; w.shakeAdd(1.6); if (w.rng.chance(0.2)) { w.sfx('growl'); w.float('PRRRRRR', this.x, this.y + 58, 's'); } }
    }
  }

  private attack(w: World, a: Attack): void {
    const t = this.atkT, mx = this.x, my = this.y + 40;
    if (a === 'double' && this.shot === 0 && t > 0.75) {
      this.shot = 1;
      const other = this.paws[0]!.slam >= 0 ? 1 : 0;
      this.startSlam(w, other);
    } else if (a === 'hair') {
      const n = 4 + this.stage;
      if (this.shot < n && t > 0.65 + this.shot * 0.2) {
        const spread = [0, -58, 58, -108, 108, -30][this.shot]!;
        const tx = Math.max(10, Math.min(w.W - 10, w.player.x + spread * w.sx + w.rng.range(-9, 9)));
        const T = 1.35 + w.rng.range(0, 0.25), ay = 210 * w.sy, gy = w.groundAt(tx);
        w.fire('b_yulecat_hair', mx, my, (tx - mx) / T, (gy - my - 0.5 * ay * T * T) / T, { ay, r: 4 });
        w.sfx('shoot2');
        this.shot++;
      }
    } else if (a === 'yarn') {
      const n = this.stage === 0 ? 1 : 2;
      if (this.shot < n && t > 0.7 + this.shot * 0.6) {
        const dir = (this.shot + this.idx) & 1 ? -1 : 1, x = dir > 0 ? -8 : w.W + 8;
        const before = w.bullets.length;
        w.fire('b_yulecat_yarn', x, w.groundAt(dir > 0 ? 0 : w.W) - 64 * w.sy, dir * (54 + this.shot * 16) * w.sx * w.diff.speed, 0, { ay: 330 * w.sy, r: 6 });
        if (w.bullets.length > before) this.balls.push(w.bullets[w.bullets.length - 1]!);
        w.sfx('boing');
        this.shot++;
      }
    } else if (a === 'rain') {
      const waves = 2 + Math.min(1, this.stage), n = this.slots(w);
      if (this.shot < waves && t > 0.5 + this.shot * 0.85) {
        const step = (w.W - 12) / n;
        this.gapAt = Math.max(0, Math.min(n - 3, this.gapAt + w.rng.pick([-2, -1, 1, 2])));
        const gapW = step * 3 > 70 ? 3 : 4;
        for (let i = 0; i < n; i++) {
          if (i >= this.gapAt && i < this.gapAt + gapW) continue;
          if (w.W > 300 && (i + this.shot) % 3 === 0) continue;
          const kind = ['b_yulecat_mitten', 'b_yulecat_sock', 'b_yulecat_mitten2'][(i + this.shot) % 3]!;
          w.fire(kind, 6 + step * (i + 0.5), -8 - (i & 1) * 13, 0, w.bs(1.05), { r: 4 });
        }
        w.sfx('whoosh');
        this.shot++;
      }
    }
  }

  private stepPaws(w: World): void {
    const ease = Math.min(1, 7 * STEP);
    for (let i = 0; i < 2; i++) {
      const p = this.paws[i]!, rest = this.restPos(w, i);
      if (p.slam >= 0) {
        const before = p.slam;
        p.slam += STEP;
        if (p.slam < RAISE) { p.x += (rest.x - p.x) * ease; p.y += (rest.y - p.y) * ease; }
        else if (p.slam < FALL) { p.x += (p.tx - p.x) * Math.min(1, 11 * STEP); p.y += (this.y + 26 - p.y) * ease; }
        else if (p.slam < LAND) {
          if (before < FALL) w.sfx('whoosh');
          const k = (p.slam - FALL) / (LAND - FALL);
          p.x = p.tx; p.y = this.y + 26 + (p.ty - this.y - 26) * k * k;
        } else if (p.slam < LIFT) {
          if (before < LAND) {
            w.shakeAdd(9); w.sfx('slam');
            w.burst(p.x, p.ty + 16, 24, ['6', '7', '5'], 130);
          }
          p.x = p.tx; p.y = p.ty;
        } else if (p.slam < HOME) { p.x += (rest.x - p.x) * ease; p.y += (rest.y - p.y) * ease; }
        else p.slam = -1;
      } else if (this.swipe >= 0 && i === (this.swipeDir > 0 ? 0 : 1)) {
        this.stepSwipe(w, p, rest);
      } else { p.x += (rest.x - p.x) * ease; p.y += (rest.y - p.y) * ease; }
    }
  }

  private stepSwipe(w: World, p: Paw, rest: { x: number; y: number }): void {
    this.swipe += STEP;
    const from = this.swipeDir > 0 ? 22 : w.W - 22, to = w.W - from;
    const mid = this.y + (w.player.y - this.y) * 0.45;
    const ease = Math.min(1, 8 * STEP);
    if (this.swipe < SWIPE_GO) { p.x += (from - p.x) * ease; p.y += (mid - p.y) * ease; }
    else if (this.swipe < SWIPE_END) {
      const k = (this.swipe - SWIPE_GO) / (SWIPE_END - SWIPE_GO);
      p.x = from + (to - from) * k;
      p.y = mid + Math.sin(k * Math.PI) * 16;
      this.swipeDrop -= STEP;
      if (this.swipeDrop <= 0) {
        this.swipeDrop = (0.17 - this.stage * 0.015) * w.diff.fire * (240 / Math.max(240, w.W)) ** 0.5;
        if (Math.abs(p.x - this.swipeGap) > 24) w.fire('b_yulecat_claw', p.x, p.y + 20, 0, w.bs(1.15), { r: 3 });
      }
    } else { p.x += (rest.x - p.x) * ease; p.y += (rest.y - p.y) * ease; if (this.swipe > SWIPE_END + 0.45) this.swipe = -1; }
  }

  private stepEyes(): void {
    for (let i = 0; i < 2; i++) {
      let want = 1;
      const s = this.paws[i]!.slam;
      // the eye behind a striking paw screws up and shuts
      if (s >= RAISE && s < LIFT) want = s < 0.7 ? 0.5 : 0;
      else if (s >= LIFT && s < LIFT + 0.2) want = 0.5;
      if (this.swipe >= 0 && this.swipe < SWIPE_GO) want = Math.min(want, this.swipe < 0.45 ? 0.5 : 0);
      if (this.atk === 'hair' && this.atkT < 0.65) want = Math.min(want, 0.5);
      if ((this.t + i * 0.09) % 4.3 < 0.16) want = 0;
      const o = this.open[i]!;
      this.open[i] = want > o ? Math.min(want, o + 7 * STEP) : Math.max(want, o - 7 * STEP);
    }
  }

  private stepYarn(w: World): void {
    for (const b of this.balls) {
      if (b.dead) continue;
      const floor = w.groundAt(b.x) - 7;
      if (b.y >= floor && b.vy > 0) {
        b.y = floor; b.vy = -Math.sqrt(2 * b.ay * 68 * w.sy);
        w.sfx('boing');
      }
    }
    this.balls = this.balls.filter((b) => !b.dead);
  }

  circles(): HitCircle[] {
    const out: HitCircle[] = [];
    const w = this.world;
    if (!w) return out;
    for (let i = 0; i < 2; i++) {
      const e = this.eyePos(w, i);
      out.push({ x: e.x, y: e.y, r: 13, k: this.open[i]! > 0.35 ? 1.5 : 0, tag: i + 1 });
    }
    for (const p of this.paws) out.push({ x: p.x, y: p.y + 3, r: 16, k: 0 });
    return out;
  }

  override hurt(): HitCircle[] {
    const out: HitCircle[] = [];
    for (const p of this.paws) out.push({ x: p.x, y: p.y + 6, r: 15, k: 0 });
    return out;
  }

  /** The playfield, noted on every update so circles() can place the eyes. */
  private world: World | null = null;

  override update(w: World): void {
    this.world = w;
    super.update(w);
    if (this.entering) for (let i = 0; i < 2; i++) { const r = this.restPos(w, i); this.paws[i]!.x = r.x; this.paws[i]!.y = r.y; }
  }

  override whileDead(w: World): void {
    for (const p of this.paws) p.y -= 45 * STEP;
    if (this.deadT > 1.6) this.y -= 70 * STEP;
    else this.x += Math.sin(this.deadT * 55) * 1.2;
    if (w.rng.chance(0.25)) {
      const x = this.x + w.rng.range(-90, 90), y = this.y + w.rng.range(-30, 40);
      w.burst(x, y, 10, ['q', 'p', '6', 's'], 90);
      if (w.rng.chance(0.3)) w.sfx('boom');
    }
  }

  private ellipseFill(s: Surface, cx: number, cy: number, rx: number, ry: number, c: number): void {
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.round(rx * Math.sqrt(1 - (y / ry) ** 2));
      s.rect(cx - hw, cy + y, hw * 2 + 1, 1, c);
    }
  }

  /** The night the head is made of: ragged black fur, barely rim-lit. */
  private head(s: Surface, w: World): void {
    const cx = Math.round(this.x), cy = Math.round(this.y), sep = this.sep(w);
    s.shade(0, 0, w.W, cy - 10, w.c('0'), 0.55);
    s.shade(0, cy - 10, w.W, 40, w.c('0'), 0.35);
    s.shade(0, cy + 30, w.W, 20, w.c('0'), 0.18);
    const rx = sep + 56, ry = 56, oy = cy + 8;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2, len = 7 + ((i * 5) % 7) + Math.sin(this.t * 2 + i) * 1.5;
      const x = cx + Math.cos(a) * (rx - 3), y = oy + Math.sin(a) * (ry - 3);
      const tx = cx + Math.cos(a + 0.09) * (rx + len), ty = oy + Math.sin(a + 0.09) * (ry + len);
      for (let d = -2; d <= 2; d++) s.line(x - Math.sin(a) * d, y + Math.cos(a) * d, tx, ty, w.c(d === 0 && i % 3 === 0 ? 'a' : 'z'));
    }
    this.ellipseFill(s, cx, oy - 1, rx + 1, ry, w.c('9'));
    this.ellipseFill(s, cx, oy, rx, ry, w.c('z'));
    for (let i = 0; i < 26; i++) {
      const x = cx + (((i * 53) % (rx * 2 - 30)) - rx + 15), y = oy - ry + 14 + ((i * 29) % (ry * 2 - 28));
      s.line(x, y, x + (x < cx ? -2 : 2), y + 4, w.c('a'));
    }
    for (const d of [-1, 1]) {
      const twitch = (this.t + (d > 0 ? 1.7 : 0)) % 5 < 0.2 ? 2 : 0;
      this.put(s, w, 'b_yulecat_ear', 0, cx + d * (sep + 30), cy - 38 + twitch, false, d > 0);
    }
  }

  /** Last third: everything goes out except what the eyes light and the lamp on the sleigh. */
  private darkness(s: Surface, w: World): void {
    const a = this.eyePos(w, 0), b = this.eyePos(w, 1), p = w.player;
    const px = s.px;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const da = Math.hypot(x - a.x, y - a.y) - 34, db = Math.hypot(x - b.x, y - b.y) - 34, dp = Math.hypot(x - p.x, y - p.y + 6) - 40;
      // a faint cone rises from the sleigh so its shots can be followed
      const dc = y < p.y ? Math.abs(x - p.x) - 8 - (p.y - y) * 0.06 + 10 : 99;
      const d = Math.min(da, db, dp, dc);
      if (d <= 0) continue;
      const lv = Math.min(4, Math.floor(d / 5 + bayer(x, y) / 16));
      const k = [1, 0.7, 0.48, 0.3, 0.17][lv]!;
      if (k === 1) continue;
      const i = y * s.w + x, c = px[i]!;
      px[i] = rgb(((c & 255) * k) | 0, (((c >>> 8) & 255) * k) | 0, (((c >>> 16) & 255) * k) | 0);
    }
  }

  private shadow(s: Surface, w: World, p: Paw): void {
    const gy = w.groundAt(p.tx), k = Math.min(1, p.slam / LAND), hw = Math.round(8 + 14 * k);
    for (let i = -2; i <= 2; i++) s.shade(p.tx - hw + Math.abs(i) * 3, gy + i - 1, (hw - Math.abs(i) * 3) * 2, 1, w.c('0'), 0.75);
    if (((w.t * 12) | 0) & 1) {
      for (const d of [-1, 1]) { s.rect(p.tx + d * 22 - 1, gy - 6, 3, 5, w.c('m')); s.rect(p.tx + d * 22 - (d > 0 ? 4 : -1), gy - 2, 4, 2, w.c('m')); }
    }
  }

  private whiskers(s: Surface, w: World): void {
    const y = this.y + 26;
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x0 = this.x + d * 16, y0 = y + i * 5;
      const x1 = this.x + d * (70 + i * 3), y1 = y0 - 10 + i * 6 + Math.sin(this.t * 2.2 + i + d) * 2;
      const x2 = this.x + d * (118 - i * 4), y2 = y1 + 3 + i * 5;
      s.line(x0, y0, x1, y1, w.c('7')); s.line(x1, y1, x2, y2, w.c('8'));
    }
  }

  draw(s: Surface, w: World): void {
    this.world = w;
    const alive = !this.dead;
    this.head(s, w);
    if (alive && this.stage === 2 && !this.entering) this.darkness(s, w);

    // marks on the ground
    for (const p of this.paws) if (alive && p.slam >= 0 && p.slam < LAND) this.shadow(s, w, p);
    if (alive && this.atk === 'yarn' && this.atkT < 0.7) {
      const dir = this.idx & 1 ? -1 : 1, x = dir > 0 ? 9 : w.W - 10, y = w.groundAt(x) - 64 * w.sy;
      if (((w.t * 10) | 0) & 1) { this.put(s, w, 'b_yulecat_yarn', 0, x, y, false); s.circO(x, y, 12, w.c('q')); }
    }
    for (const b of this.balls) if (!b.dead) {
      let px = b.x, py = b.y + 4;
      for (let i = 1; i <= 8; i++) { const x = b.x - Math.sign(b.vx) * i * 5, y = w.groundAt(x) - 1 - Math.max(0, 3 - i) * 4 - (i & 1); s.line(px, py, x, y, w.c('l')); px = x; py = y; }
    }

    this.whiskers(s, w);
    const throwing = (this.atk === 'hair' || this.atk === 'yarn') && this.atkT > 0.35 && this.atkT < 1.6;
    this.put(s, w, 'b_yulecat', !alive || this.flash > 0 ? 2 : throwing ? 1 : 0, this.x, this.y + 36 + (throwing ? 3 : 0), false);

    // eyes: the pupils find whatever it means to eat
    const aim = this.paws.find((p) => p.slam >= 0 && p.slam < LAND);
    const tx = aim ? aim.tx : w.player.x, ty = w.player.y;
    for (let i = 0; i < 2; i++) {
      const e = this.eyePos(w, i);
      let o = this.open[i]!;
      if (this.dead) o = this.deadT < 1 && ((w.t * 14) | 0) & 1 ? 1 : 0;
      const lid = o > 0.75 ? 0 : o > 0.35 ? 1 : 2;
      this.put(s, w, 'b_yulecat_eye', lid, e.x, e.y, lid < 2 && this.flash > 0, i === 1);
      if (lid < 2) {
        const d = Math.hypot(tx - e.x, ty - e.y) || 1;
        const lx = e.x + ((tx - e.x) / d) * 6, ly = e.y + 1 + ((ty - e.y) / d) * 2 + (lid ? 2 : 0);
        const h = lid === 0 ? 7 : 3, wide = aim ? 2 : 1;
        // a slit that tapers to points
        for (let y = -h; y <= h; y++) {
          const hw = Math.round(wide * (1 - (y / (h + 1)) ** 2));
          s.rect(lx - hw, ly + y, hw * 2 + 1, 1, w.c('0'));
        }
        if (lid === 0) s.rect(lx - wide - 2, ly - 4, 2, 2, w.c('6'));
      }
    }

    // legs and paws
    for (let i = 0; i < 2; i++) {
      const p = this.paws[i]!, ax = this.restPos(w, i).x;
      const x0 = ax + (p.x - ax) * 0.35, y0 = this.y - 40, x1 = p.x, y1 = p.y - 18;
      if (y1 > y0 + 4) for (let y = y0; y <= y1; y++) {
        const u = (y - y0) / (y1 - y0), x = x0 + (x1 - x0) * u * u, hw = 12 - Math.round(Math.sin(u * Math.PI) * 2);
        // fades in out of the dark
        if (u < 0.3 && ((y | 0) & 1)) continue;
        if (y1 - y0 > 90 && ((y | 0) % 9) === 0) s.rect(x - hw - 2, y, 3, 1, w.c('9'));
        s.rect(x - hw, y, hw * 2, 1, w.c('z')); s.pset(x - hw, y, w.c('9')); s.pset(x + hw - 1, y, w.c('a'));
      }
      const striking = p.slam >= RAISE && p.slam < LIFT;
      const swiping = this.swipe >= 0 && this.swipe < SWIPE_END && i === (this.swipeDir > 0 ? 0 : 1);
      this.put(s, w, 'b_yulecat_paw', striking || swiping ? 1 : 0, p.x, p.y, false, i === 1);
    }
    if (alive && this.swipe >= 0 && this.swipe < SWIPE_GO && (((w.t * 10) | 0) & 1)) {
      // the way through is where it will not scratch
      const y = w.groundAt(this.swipeGap) - 4;
      for (const d of [-1, 1]) s.line(this.swipeGap + d * 14, y - 6, this.swipeGap + d * 14, y, w.c('i'));
      s.line(this.swipeGap - 14, y, this.swipeGap + 14, y, w.c('i'));
    }
  }
}
