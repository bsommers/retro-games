// THE INFLATABLE. A lawn decoration that stays pumped up for as long as its kit holds: cut the two
// sandbags loose, smash the blower underneath, then watch fourteen feet of festivity go soft.
import type { Surface } from '../../core/surface.ts';
import { STEP } from '../config.ts';
import { Boss, type HitCircle } from '../boss.ts';
import type { World } from '../world.ts';

/** 0 on a tall field, 1 on a 240 px one, where everything has less far to travel. */
const short = (w: World): number => Math.max(0, Math.min(1, (360 - w.H) / 120));
const BODY = 0, LEFT = 1, RIGHT = 2, BLOWER = 3;
const LEDS = ['b_inflatable_led_r', 'b_inflatable_led_g', 'b_inflatable_led_b'];
const DRIFT = 0, SPRAY = 1, GUST = 2, AIM = 3, FLOP = 4, RISE = 5, PLOT = 6, ZIP = 7;

export class Inflatable extends Boss {
  /** body, left bag, right bag, blower */
  private readonly part: number[];
  private readonly partFlash = [0, 0, 0, 0];
  private readonly bodyMax: number;
  /** Total it is ever allowed to pump back in, so the fight always ends. */
  private healLeft: number;
  private mode = DRIFT;
  private modeT = 1.5;
  private fireT = 0;
  private cycle = 0;
  private flopX = 0;
  private gustT = 0;
  private gustDir = 1;
  private volleys = 0;
  private path: Array<{ x: number; y: number }> = [];
  private leg = 0;
  private wasLoose = false;
  private wasFlat = false;

  constructor(w: World) {
    super(w, 'inflatable');
    const bag = this.maxHp * 0.11, blower = this.maxHp * 0.13;
    this.bodyMax = this.maxHp - bag * 2 - blower;
    this.part = [this.bodyMax, bag, bag, blower];
    this.healLeft = this.maxHp * 0.25;
  }

  /** Where shots die short (the beach) it has to hang low enough to be hit at all. */
  override homeY(w: World): number {
    const reach = w.clime.range < 1 ? w.player.y * (1 - w.clime.range) + 0 : 0;
    return Math.max(68, w.H * 0.21, reach);
  }

  private alive(i: number): boolean { return this.part[i]! > 0; }
  private get untethered(): boolean { return !this.alive(LEFT) && !this.alive(RIGHT); }
  private get pumping(): boolean { return this.alive(BLOWER); }
  /** Blower gone and mostly empty: it is a loose balloon now. */
  private get balloon(): boolean { return !this.pumping && this.frac <= 0.33; }
  private get sag(): number { return this.pumping ? 0 : this.balloon ? 2 : 1; }
  /** While pumped, the body cannot be let down past this: go for the kit. */
  private get floor(): number { return this.pumping ? this.bodyMax * 0.62 : 0; }

  private total(): void { this.hp = this.part[0]! + this.part[1]! + this.part[2]! + this.part[3]!; }

  private bagAt(side: number): { x: number; y: number } {
    return { x: this.x + side * 38, y: this.y + 20 + Math.sin(this.t * 2 + side) * 3 };
  }
  private blowerAt(): { x: number; y: number } {
    return { x: this.x + Math.sin(this.t * 2.7) * 12, y: this.y + 46 };
  }

  step(w: World): void {
    for (let i = 0; i < 4; i++) if (this.partFlash[i]! > 0) this.partFlash[i]! -= STEP;
    if (this.pumping && this.healLeft > 0 && this.part[BODY]! < this.bodyMax) {
      const add = Math.min(this.maxHp * 0.025 * STEP, this.healLeft, this.bodyMax - this.part[BODY]!);
      this.part[BODY]! += add; this.healLeft -= add; this.total();
    }
    this.blow(w);
    this.modeT -= STEP;
    if (this.balloon) {
      if (!this.wasFlat) {
        this.wasFlat = true; this.mode = PLOT; this.modeT = 1.2; this.plot(w);
        w.float('PFFFFFT!', this.x, this.y - 20, 'w'); w.sfx('whoosh'); w.shakeAdd(5);
      }
      this.fly(w);
      return;
    }
    const home = this.homeY(w), loose = this.untethered;
    // it rocks on its ropes; cut loose, it lurches
    const amp = Math.min(loose ? 96 : 60, Math.max(16, w.W / 2 - 50));
    const sway = loose ? Math.sin(this.t * 1.15) * 0.8 + Math.sin(this.t * 3.1) * 0.2 : Math.sin(this.t * 0.55);
    const driftX = w.W / 2 + sway * amp;
    switch (this.mode) {
      case DRIFT:
        this.x += (driftX - this.x) * Math.min(1, 2.5 * STEP);
        this.y = home + Math.sin(this.t * (loose ? 3.4 : 1.8)) * (loose ? 6 : 3);
        this.puffs(w);
        if (this.modeT <= 0) {
          this.mode = [SPRAY, AIM, GUST][this.cycle++ % 3]!;
          this.fireT = 0.6; this.volleys = 0;
          this.modeT = this.mode === SPRAY ? 2.4 : this.mode === AIM ? 1 + 0.3 * short(w) : 0.6;
          if (this.mode === SPRAY) w.sfx('bell');
          if (this.mode === AIM) w.sfx('warn');
          if (this.mode === GUST) { this.gustDir = w.player.x > this.x ? -1 : 1; w.float('GUST!', this.x, this.y - 34, 'w'); w.sfx('whoosh'); }
        }
        break;
      case SPRAY:
        this.x += (driftX - this.x) * Math.min(1, 2 * STEP);
        this.fireT -= STEP * w.diff.fire;
        if (this.fireT <= 0) {
          this.fireT = (loose ? 0.4 : 0.5) * (1 + 0.25 * short(w));
          // a string of lights: a fan with one hole that walks across
          const n = 9, gap = 1 + (this.volleys % 6), colour = LEDS[this.volleys % 3]!;
          for (let i = 0; i < n; i++) {
            if (i === gap || i === gap + 1) continue;
            const a = -0.85 + (1.7 * i) / (n - 1);
            w.fire(colour, this.x + Math.sin(a) * 14, this.y - 4 + Math.cos(a) * 4, Math.sin(a) * w.bs(0.9), Math.cos(a) * w.bs(0.9));
          }
          this.volleys++;
          w.sfx('shoot2');
        }
        if (this.modeT <= 0) { this.mode = DRIFT; this.modeT = loose ? 1 : 1.6; }
        break;
      case GUST:
        if (this.modeT <= 0) { this.gustT = 2.4; this.mode = DRIFT; this.modeT = 2.4; }
        break;
      case AIM:
        this.x += (w.player.x - this.x) * Math.min(1, 3 * STEP);
        this.y = home - 6 + Math.sin(this.t * 40) * (this.modeT < 0.4 ? 2 : 0);
        this.flopX = this.x;
        if (this.modeT <= 0) { this.mode = FLOP; w.sfx('whoosh'); }
        break;
      case FLOP: {
        this.y += 430 * w.sy * (1 - 0.3 * short(w)) * STEP;
        // the blower hangs lowest once it is out
        const floor = w.groundAt(this.flopX) - 30;
        if (this.y >= floor) {
          this.y = floor; this.mode = RISE; this.modeT = 0.7;
          w.shakeAdd(9); w.sfx('slam'); w.sfx('boing');
          w.burst(this.x, this.y + 24, 28, ['6', '7', '5'], 140);
          for (let i = 0; i < 4; i++) for (const d of [-1, 1]) {
            const k = (i + 1) / 4;
            w.fire('eb_snow', this.x + d * 24, this.y + 12, d * (25 + 75 * k) * w.sx, -(110 + 60 * k) * w.sy, { ay: 200 * w.sy });
          }
        }
        break;
      }
      case RISE:
        if (this.modeT <= 0) {
          this.y -= 130 * STEP;
          if (this.y <= home) { this.y = home; this.mode = DRIFT; this.modeT = loose ? 1.1 : 1.7; }
        }
        break;
    }
  }

  /** Small single shots between set pieces, so there is never a free ride. */
  private puffs(w: World): void {
    this.fireT -= STEP * w.diff.fire;
    if (this.fireT > 0) return;
    this.fireT = (this.untethered ? 0.55 : 0.75) * (1 + 0.3 * short(w));
    w.fireAimed('eb_snow', this.x, this.y - 6, w.bs(1.1), this.untethered ? 3 : 2, this.untethered ? 0.55 : 0.3);
  }

  private blow(w: World): void {
    if (this.gustT <= 0) return;
    this.gustT -= STEP;
    if (this.gustT > 0) {
      w.wind = this.gustDir * 85 * w.sx;
      if (w.rng.chance(0.5)) w.burst(this.gustDir > 0 ? w.rng.range(0, w.W * 0.6) : w.rng.range(w.W * 0.4, w.W), w.rng.range(this.y, w.player.y), 1, ['5', '6'], 20, 0);
    } else if (!w.clime.wind) w.wind = 0;
  }

  /** Choose the next zigzag: three legs from where it is, ending back up high. */
  private plot(w: World): void {
    const lo = 46, hi = w.W - 46, home = this.homeY(w), deep = home + (w.player.y - home) * 0.45;
    let side = this.x < w.W / 2 ? 1 : -1;
    this.path = [{ x: this.x, y: this.y }];
    for (let i = 0; i < 3; i++) {
      const x = side > 0 ? w.rng.range(w.W * 0.6, hi) : w.rng.range(lo, w.W * 0.4);
      this.path.push({ x, y: i === 2 ? home : w.rng.range(home, deep) });
      side = -side;
    }
    this.leg = 1;
  }

  private fly(w: World): void {
    if (this.mode === PLOT) {
      this.x += Math.sin(this.t * 45) * 0.8;
      this.puffs(w);
      if (this.modeT <= 0) { this.mode = ZIP; this.fireT = 0.1; w.sfx('whoosh'); }
      return;
    }
    const to = this.path[this.leg]!, dx = to.x - this.x, dy = to.y - this.y, d = Math.hypot(dx, dy), v = 190 * w.diff.speed * w.sx * STEP;
    if (d <= v) {
      this.x = to.x; this.y = to.y;
      w.sfx('boing');
      w.fireRing('b_inflatable_air', this.x, this.y, 8, w.bs(0.7), this.leg * 0.4);
      if (++this.leg >= this.path.length) { this.mode = PLOT; this.modeT = 1.5; this.plot(w); }
      return;
    }
    this.x += (dx / d) * v; this.y += (dy / d) * v;
    this.fireT -= STEP * w.diff.fire;
    if (this.fireT <= 0) {
      this.fireT = 0.13;
      // confetti flutters out of the leak and falls
      w.fire(w.rng.pick(LEDS), this.x, this.y + 10, w.rng.range(-55, 55) * w.sx, w.rng.range(-20, 50) * w.sy, { ay: 120 * w.sy });
      w.burst(this.x, this.y + 14, 3, ['u', 'p', 'w', 'i'], 60);
    }
  }

  override damage(w: World, dmg: number, c: HitCircle): void {
    let i = c.tag;
    // a JINGLE goes for the kit first
    if (i === undefined) i = this.alive(LEFT) ? LEFT : this.alive(RIGHT) ? RIGHT : this.alive(BLOWER) ? BLOWER : BODY;
    if (!this.alive(i)) return;
    const min = i === BODY ? this.floor : 0;
    // the LED sprayer shreds vinyl far faster than anything else; this is its own era's boss
    this.part[i] = Math.max(min, this.part[i]! - dmg * (w.era.id === 'modern' ? 0.6 : 1));
    this.partFlash[i] = 0.07;
    this.total();
    w.sfx('bosshit');
    if (this.alive(i) || i === BODY) return;
    const a = i === BLOWER ? this.blowerAt() : this.bagAt(i === LEFT ? -1 : 1);
    w.burst(a.x, a.y, 34, i === BLOWER ? ['9', '8', 'w', 'q'] : ['e', 'd', 'f'], 130);
    w.sfx('boom'); w.shakeAdd(5);
    if (i === BLOWER) { w.float('UNPLUGGED!', a.x, a.y - 16, 'q'); this.fireT = 0.5; }
    else if (this.untethered && !this.wasLoose) {
      this.wasLoose = true;
      w.float('CUT LOOSE!', this.x, this.y - 30, 'm');
    } else w.float('SNAP!', a.x, a.y - 14, 'q');
  }

  circles(): HitCircle[] {
    const out: HitCircle[] = [];
    if (this.untethered && this.pumping) { const a = this.blowerAt(); out.push({ x: a.x, y: a.y, r: 11, k: 1.1, tag: BLOWER }); }
    for (const [i, side] of [[LEFT, -1], [RIGHT, 1]] as const) {
      if (!this.alive(i)) continue;
      const a = this.bagAt(side);
      out.push({ x: a.x, y: a.y + 1, r: 9, k: 1.15, tag: i });
    }
    // a fully pumped body shrugs shots off once it is at its floor
    const k = this.part[BODY]! <= this.floor + 0.001 ? 0 : this.pumping ? 0.55 : 0.75;
    const s = this.sag, lean = s * 3;
    out.push({ x: this.x, y: this.y + 16 + s, r: 18, k, tag: BODY }, { x: this.x + lean, y: this.y - 2 + s * 2, r: 13, k, tag: BODY }, { x: this.x + lean, y: this.y - 21 + s * 4, r: 10, k, tag: BODY });
    return out;
  }

  override hurt(): HitCircle[] { return this.circles(); }

  override draw(s: Surface, w: World): void {
    const zip = this.mode === ZIP, blink = this.dead || this.partFlash[BODY]! > 0 || (this.t % 3.7) < 0.14;
    const jit = !this.dead && this.balloon ? Math.round(Math.sin(this.t * 33) * 2) : 0;
    // landing shadow
    if ((this.mode === AIM || this.mode === FLOP) && !this.dead && !this.balloon) {
      const gy = w.groundAt(this.flopX);
      for (let i = -28; i < 28; i += 4) if (((i >> 2) + ((w.t * 12) | 0)) & 1) s.rect(this.flopX + i, gy - 1, 3, 2, w.c('m'));
    }
    // the flight plan of the next zigzag, as a dotted trail
    if (this.balloon && this.mode === PLOT && !this.dead) {
      const key = w.c(((w.t * 10) | 0) & 1 ? 'q' : 'w');
      for (let i = 1; i < this.path.length; i++) {
        const a = this.path[i - 1]!, b = this.path[i]!, n = Math.max(1, (Math.hypot(b.x - a.x, b.y - a.y) / 9) | 0);
        for (let j = 0; j < n; j++) s.rect((a.x + ((b.x - a.x) * j) / n) | 0, (a.y + ((b.y - a.y) * j) / n) | 0, 2, 2, key);
      }
    }
    // guy ropes, hose
    for (const [i, side] of [[LEFT, -1], [RIGHT, 1]] as const) {
      const sx = (this.x + side * 11) | 0, sy = (this.y - 6) | 0;
      if (this.alive(i)) {
        const a = this.bagAt(side);
        s.line(sx, sy, a.x | 0, (a.y - 8) | 0, w.c('e'));
      } else if (this.pumping) s.line(sx, sy, sx + side * 5 + Math.round(Math.sin(this.t * 6 + side) * 3), sy + 16, w.c('e'));
    }
    const out = this.untethered && this.pumping;
    if (out) {
      const a = this.blowerAt(), mx = (this.x + a.x) / 2 - 10, my = this.y + 40;
      for (let o = -1; o <= 1; o++) {
        s.line((this.x + o) | 0, (this.y + 24) | 0, (mx + o) | 0, my | 0, w.c(o ? '9' : '8'));
        s.line((mx + o) | 0, my | 0, (a.x + o) | 0, (a.y - 8) | 0, w.c(o ? '9' : '8'));
      }
    }
    const frame = this.sag * 2 + (blink ? 1 : 0);
    // zipping, it flips to face the way it is going
    const flip = zip && this.path[this.leg] !== undefined && this.path[this.leg]!.x > this.x;
    this.put(s, w, 'b_inflatable', frame, this.x + jit, this.y, this.partFlash[BODY]! > 0 && ((w.t * 20) | 0) % 4 === 0, flip);
    for (const [i, side] of [[LEFT, -1], [RIGHT, 1]] as const) {
      if (!this.alive(i)) continue;
      const a = this.bagAt(side);
      this.put(s, w, 'b_inflatable_bag', 0, a.x, a.y, this.partFlash[i]! > 0);
    }
    if (out) {
      const a = this.blowerAt();
      this.put(s, w, 'b_inflatable_blower', ((this.t * 14) | 0) & 1, a.x, a.y, this.partFlash[BLOWER]! > 0 && ((w.t * 20) | 0) % 4 === 0);
    }
    // LEDs on the scarf flash before a spray
    if (this.mode === SPRAY && !this.dead && !this.balloon && ((w.t * 14) | 0) & 1) for (let i = -2; i <= 2; i++) s.circ((this.x + i * 6) | 0, (this.y - 9) | 0, 2, w.c(['m', 'i', 'w'][(i + 3) % 3]!));
    // healing shows
    if (this.pumping && !this.dead && this.healLeft > 0 && this.part[BODY]! < this.bodyMax - 1) {
      const k = (w.t * 30) % 30;
      for (const dx of [-24, 24]) { const px = (this.x + dx) | 0, py = (this.y + 8 - k) | 0; s.rect(px - 2, py, 5, 1, w.c('i')); s.rect(px, py - 2, 1, 5, w.c('i')); }
    }
    if (this.gustT > 0 && !this.dead) for (let i = 0; i < 6; i++) {
      const x = ((((w.t * 220 * this.gustDir + i * 97) % w.W) + w.W) % w.W) | 0, y = (this.y + 50 + i * ((w.player.y - this.y - 70) / 6)) | 0;
      s.line(x, y, x + 14, y, w.c('5'));
    }
  }

  override whileDead(w: World): void {
    if (this.gustT > 0) { this.gustT = 0; if (!w.clime.wind) w.wind = 0; }
    super.whileDead(w);
  }
}
