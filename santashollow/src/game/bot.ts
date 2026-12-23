// A look-ahead player. It drives the attract mode on the title screen and stands in for a human in the
// QA tools (frames, balance, smoke). `skill` 0..1 sets how far ahead it looks and how often it thinks.
// Below 0.3 it is also a first-timer on a phone: it reacts late, loses its place now and then, has a clumsy
// thumb, brakes late on ice and forgets the bell. That is the player the opening stage is tuned against.
import { Rng, clamp } from '../core/util.ts';
import type { Input } from './types.ts';
import { HURT, type World } from './world.ts';

interface Hazard { x: number; y: number; vx: number; vy: number; ax: number; ay: number; r: number }

export class Bot {
  readonly skill: number;
  private readonly rng: Rng;
  private readonly prev = new Map<number, { x: number; y: number }>();
  private bossPrev = { x: 0, y: 0, ok: false };
  private goal = -1;
  private wait = 0;
  private jingleCool = 0;
  private readonly haz: Hazard[] = [];
  /** First-timer handicap: 0 from skill 0.3 up, 1 at skill 0. */
  private readonly green: number;
  /** Decisions waiting out the reaction time before the thumb acts on them. */
  private readonly late: number[] = [];
  private slip = 0;

  constructor(skill = 1, seed = 1) {
    this.skill = clamp(skill, 0, 1); this.rng = new Rng(seed * 2654435761 + 99);
    this.green = clamp((0.3 - this.skill) / 0.3, 0, 1);
  }

  /** Fill `inp` for this step. Call once per World.update. */
  drive(w: World, inp: Input): void {
    const p = w.player;
    inp.x = 0; inp.dx = 0; inp.jingle = false;
    inp.fire = w.phase === 'trim' || w.phase === 'boss' || w.phase === 'warn';
    if (this.jingleCool > 0) this.jingleCool--;
    if (p.dead > 0 || w.phase === 'dead') { this.goal = -1; this.late.length = 0; return; }
    const g = this.green;
    if (--this.wait <= 0 || this.goal < 0) {
      this.wait = 2 + Math.round((1 - this.skill) * 9);
      // a first-timer sometimes just keeps doing what they were doing
      if (!(g > 0 && this.goal >= 0 && this.rng.chance(0.3 * g))) {
        this.think(w, inp);
        if (g > 0) this.slip = this.rng.range(-9, 9) * g;
      }
    }
    this.remember(w);
    let to = this.goal;
    if (g > 0) {
      // up to a third of a second between seeing and moving, and the thumb lands a little off
      const lag = Math.round(20 * g);
      this.late.push(this.goal + this.slip);
      to = this.late.length > lag ? this.late.shift()! : p.x;
    }
    const d = to - p.x;
    if (Number.isFinite(w.clime.accel)) {
      // on ice: ask for the fastest speed we can still brake from before the goal (a first-timer brakes late)
      const a = w.clime.accel * w.sx, vmax = 152 * w.sx;
      const v = Math.sign(d) * Math.min(vmax, Math.sqrt(2 * a * Math.abs(d)) * (0.85 + 0.9 * g));
      inp.x = Math.abs(d) < 1.5 ? 0 : clamp(v / vmax, -1, 1);
    } else inp.x = Math.abs(d) > 2.5 ? Math.sign(d) : 0;
  }

  private remember(w: World): void {
    this.prev.clear();
    for (const e of w.enemies) this.prev.set(e.id, { x: e.x + e.ox, y: e.y + e.oy });
    if (w.boss) { this.bossPrev.x = w.boss.x; this.bossPrev.y = w.boss.y; this.bossPrev.ok = true; } else this.bossPrev.ok = false;
  }

  private collect(w: World): void {
    const hz = this.haz;
    hz.length = 0;
    for (const b of w.bullets) hz.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, ax: b.ax, ay: b.ay, r: b.r + HURT });
    for (const e of w.enemies) {
      if (e.dead || e.inv || e.y < w.H * 0.3) continue;
      const q = this.prev.get(e.id), ex = e.x + e.ox, ey = e.y + e.oy;
      const vx = q ? (ex - q.x) * 60 : 0, vy = q ? (ey - q.y) * 60 : 0;
      hz.push({ x: ex, y: ey, vx: clamp(vx, -400, 400), vy: clamp(vy, -400, 600), ax: 0, ay: 0, r: e.def.r + HURT + 1 });
    }
    const boss = w.boss;
    if (boss && !boss.dead && !boss.entering) {
      const vx = this.bossPrev.ok ? (boss.x - this.bossPrev.x) * 60 : 0, vy = this.bossPrev.ok ? (boss.y - this.bossPrev.y) * 60 : 0;
      for (const c of boss.hurt()) hz.push({ x: c.x, y: c.y, vx: clamp(vx, -500, 500), vy: clamp(vy, -700, 700), ax: 0, ay: 0, r: c.r + HURT + 0.5 });
    }
  }

  /** 0 = safe, up to 1 = hit very soon, for walking from the sleigh's x toward `tx`. */
  private danger(w: World, tx: number, horizon: number): number {
    const p = w.player, speed = 152 * w.sx, margin = 3 + this.skill * 3;
    let worst = 0;
    for (let tau = 0.05; tau <= horizon; tau += 0.05) {
      const reach = speed * tau, x = Math.abs(tx - p.x) <= reach ? tx : p.x + Math.sign(tx - p.x) * reach;
      for (const h of this.haz) {
        const hx = h.x + h.vx * tau + 0.5 * h.ax * tau * tau, hy = h.y + h.vy * tau + 0.5 * h.ay * tau * tau;
        const dx = hx - x, dy = hy - p.y, rr = h.r + margin;
        if (dx * dx + dy * dy < rr * rr) { const d = 1 - (tau / horizon) * 0.6; if (d > worst) worst = d; }
      }
      if (worst > 0.9) break;
    }
    return worst;
  }

  private think(w: World, inp: Input): void {
    const p = w.player, W = w.W, speed = 152 * w.sx;
    const horizon = 0.4 + 0.8 * this.skill;
    this.collect(w);

    // what is worth standing under
    let aimX = W / 2, aimW = 10;
    const wantOrn = w.phase === 'trim' && w.tree.count < w.tree.quota;
    let best = Infinity;
    for (const e of w.enemies) {
      if (e.dead || e.inv || e.y < 0) continue;
      const cost = Math.abs(e.x - p.x) - (wantOrn && e.carry >= 0 ? 70 : 0) - e.y * 0.15;
      if (cost < best) { best = cost; aimX = e.x + e.ox; aimW = 40; }
    }
    const boss = w.boss;
    if (boss && !boss.dead) {
      let bd = Infinity;
      for (const c of boss.circles()) if (c.k > 0 && Math.abs(c.x - p.x) < bd) { bd = Math.abs(c.x - p.x); aimX = c.x; aimW = 60; }
    }
    // wind bends shots: lean into it a little
    if (w.wind) aimX -= w.wind * 0.12;

    // a shadow on the ground says where not to be standing shortly
    const warned = boss && !boss.dead ? boss.warned(w) : [];

    let bestX = p.x, bestV = -Infinity, minDanger = 1;
    const n = 19;
    for (let i = 0; i <= n; i++) {
      const x = i === n ? p.x : 10 + ((W - 20) * i) / (n - 1);
      const dg = this.danger(w, x, horizon);
      if (dg < minDanger) minDanger = dg;
      let v = -1000 * dg - Math.abs(x - p.x) * 0.12 - Math.abs(x - W / 2) * 0.03;
      for (const z of warned) if (Math.abs(x - z.x) < z.r + 6) v -= 700;
      v += aimW * Math.max(0, 1 - Math.abs(x - aimX) / 70);
      for (const k of w.pickups) {
        const gy = w.groundAt(k.x) - 5;
        const tLand = k.rest >= 0 ? 0 : (gy - k.y) / Math.max(1, k.vy);
        const window = k.type === 'orn' ? tLand : tLand + 3 - Math.max(0, k.rest);
        if (Math.abs(k.x - p.x) > speed * window + 16) continue;
        const worth = k.type === 'orn' ? 260 : k.type === 'life' ? 300 : k.type === 'cookie' ? 60 : 140;
        v += worth * Math.max(0, 1 - Math.abs(x - k.x) / 30) * (k.type === 'orn' ? 1 + (1 - clamp(tLand / 3, 0, 1)) : 1);
      }
      v += this.rng.range(0, 6 + (1 - this.skill) * 60);
      if (v > bestV) { bestV = v; bestX = x; }
    }
    this.goal = bestX;
    if (minDanger > 0.72 && w.run.jingles > 0 && p.inv <= 0 && this.jingleCool <= 0 && this.rng.chance((0.35 + 0.65 * this.skill) * (1 - 0.7 * this.green))) {
      inp.jingle = true;
      this.jingleCool = 50;
    }
  }
}
