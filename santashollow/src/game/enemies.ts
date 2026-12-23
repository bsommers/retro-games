// Enemy kinds. Formation kinds enter along a curve, hold a slot in the grid and peel off to dive;
// free kinds do their own thing. All behaviour is data plus small step functions over the World.
import { TAU, approach, bezier, clamp, sign } from '../core/util.ts';
import { STEP } from './config.ts';
import type { World } from './world.ts';

export type EState = 'enter' | 'hold' | 'dive' | 'return' | 'free' | 'flee';

export interface KindDef {
  spr: string;
  hp: number;
  score: number;
  r: number;
  /** Animation frames per second. */
  fps: number;
  formation: boolean;
  /** May be picked by the director to dive. */
  dives?: boolean;
  /** Dive speed multiplier. */
  quick?: number;
  init?(e: Enemy, w: World): void;
  /** Called every step while holding in formation. */
  hold?(e: Enemy, w: World): void;
  /** Start a dive; return false to use the standard swoop. */
  startDive?(e: Enemy, w: World): boolean;
  /** Custom dive step; return true when the dive is over. */
  diveStep?(e: Enemy, w: World): boolean;
  /** Extra motion and firing layered on the standard swoop; u is 0..1 along the path. */
  onPath?(e: Enemy, w: World, u: number, pu: number): void;
  /** Step for free-roaming kinds. */
  free?(e: Enemy, w: World): void;
  /** Extra drawing under the sprite (chains, springs). */
  under?(e: Enemy, w: World): void;
  onHit?(e: Enemy, w: World): void;
}

let nextId = 1;

export class Enemy {
  id = nextId++;
  kind: string;
  def: KindDef;
  x = 0; y = 0; vx = 0; vy = 0;
  /** Drawn offset from the simulated position (weaves and shakes that should not move the hitbox far). */
  ox = 0; oy = 0;
  hp: number;
  state: EState = 'free';
  /** Seconds in the current state. */
  t = 0;
  col = 0; row = 0;
  /** Ornament colour carried, or -1. */
  carry = -1;
  flash = 0;
  dead = false;
  /** Cannot be hurt right now (faded wisps, entering bosses' adds). */
  inv = false;
  alpha = 1;
  frame = 0;
  /** Bezier control points x0,y0 .. x3,y3 and duration for enter and dive. */
  path: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  dur = 1;
  /** Scratch registers for kind logic. */
  a = 0; b = 0; c = 0; d = 0;
  mode = 0;

  constructor(kind: string, w: World, x: number, y: number) {
    const def = KINDS[kind];
    if (!def) throw new Error(`unknown enemy kind "${kind}"`);
    this.kind = kind; this.def = def; this.x = x; this.y = y;
    this.hp = Math.max(1, Math.round(def.hp * (def.hp > 1 ? w.diff.hp : 1)));
    this.state = def.formation ? 'enter' : 'free';
    def.init?.(this, w);
  }
}

/** Fire one or more shots down the page, with the level's bullet speed. */
function drop(w: World, e: Enemy, spr: string, n = 1, arc = 0.5, k = 1): void {
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? 0 : -arc / 2 + (arc * i) / (n - 1);
    w.fire(spr, e.x, e.y + 5, Math.sin(a) * w.bs(k), Math.cos(a) * w.bs(k));
  }
}

function standardDive(e: Enemy, w: World): void {
  const side = e.x < w.player.x ? 1 : -1, s = w.rng.chance(0.5) ? 1 : -1;
  // aimed at the sleigh, give or take; the opening stages aim worse
  const tx = clamp(w.player.x + w.rng.range(-26, 26) * (1 + 1.2 * w.calm), 8, w.W - 8);
  e.path = [e.x, e.y, e.x + s * 46, e.y - 34, tx - side * 70, w.H * 0.52, tx, w.H + 26];
  e.dur = ((w.H - e.y + 70) / (118 * w.sy * w.diff.speed * (1 + w.level * 0.035) * (e.def.quick ?? 1)));
}

export const KINDS: Record<string, KindDef> = {
  // ------------------------------------------------------------ north pole
  ginger: {
    spr: 'ginger', hp: 1, score: 50, r: 6, fps: 4, formation: true, dives: true,
    onPath(e, w, u, pu) { if (pu < 0.32 && u >= 0.32) drop(w, e, 'eb_candy', w.level >= 3 ? 2 : 1, 0.35); },
  },
  bat: {
    spr: 'bat', hp: 1, score: 80, r: 6, fps: 7, formation: true, dives: true,
    onPath(e, w, u, pu) {
      e.ox = Math.sin(e.t * 9) * 13 * Math.sin(Math.PI * u);
      for (const th of [0.28, 0.5]) if (pu < th && u >= th) w.fire('eb_shard', e.x + e.ox, e.y + 5, 0, w.bs(1.15));
    },
  },
  humbug: {
    spr: 'humbug', hp: 2, score: 150, r: 6, fps: 6, formation: true, dives: true,
    startDive(e, w) {
      if (w.phase !== 'trim' || w.tree.count <= 0) return false;
      e.mode = 1; // 1 fly to tree, 2 carry away
      return true;
    },
    diveStep(e, w) {
      if (e.mode === 1) {
        if (w.tree.count <= 0) { e.mode = 2; return false; }
        const slot = w.tree.slots[w.tree.count - 1]!;
        const dx = slot.x - e.x, dy = slot.y - e.y, d = Math.hypot(dx, dy);
        const v = 105 * w.sy * w.diff.speed * STEP;
        if (d <= v + 1) {
          e.carry = w.stealOrnament();
          e.mode = 2;
          w.float('BAH!', e.x, e.y - 10, 'q');
          w.sfx('bah');
        } else { e.x += (dx / d) * v; e.y += (dy / d) * v; }
        return false;
      }
      e.y -= 62 * w.sy * STEP;
      e.ox = Math.sin(e.t * 8) * 3;
      if (e.y < -18) {
        if (e.carry >= 0) { e.carry = -1; w.float('HUMBUG!', clamp(e.x, 30, w.W - 30), 22, 'm'); w.streakBreak(); }
        e.mode = 0;
        return true;
      }
      return false;
    },
  },
  nutcracker: {
    spr: 'nutcracker', hp: 3, score: 200, r: 7, fps: 0, formation: true,
    init(e, w) { e.a = w.rng.range(1.5, 4); },
    hold(e, w) {
      e.a -= STEP * w.diff.fire; e.b -= STEP;
      e.frame = e.b > 0 ? 1 : 0;
      if (e.a <= 0) {
        const near = Math.abs(w.player.x - e.x) < 30;
        if (near || w.rng.chance(0.25)) { w.fire('eb_nut', e.x, e.y + 7, 0, w.bs(1.5 - 0.4 * w.calm)); e.b = 0.3; w.sfx('nut'); }
        e.a = w.rng.range(1.1, 2.6);
      }
    },
  },
  cane: {
    spr: 'cane', hp: 1, score: 120, r: 6, fps: 12, formation: false,
    init(e, w) {
      e.x = w.rng.range(20, w.W - 20); e.y = -10;
      e.vx = (w.rng.chance(0.5) ? 1 : -1) * w.rng.range(60, 95) * w.sx; e.vy = w.rng.range(48, 66) * w.sy * w.diff.speed;
    },
    free(e, w) {
      e.x += e.vx * STEP; e.y += e.vy * STEP;
      if ((e.x < 8 && e.vx < 0) || (e.x > w.W - 8 && e.vx > 0)) { e.vx = -e.vx; w.sfx('tick'); }
      if (e.y > w.H + 16) e.dead = true;
    },
  },

  // ------------------------------------------------------------ misfit isle
  top: {
    spr: 'top', hp: 1, score: 90, r: 6, fps: 10, formation: true, dives: true,
    onPath(e, w, u, pu) {
      const k = Math.sin(Math.PI * u);
      e.ox = Math.cos(e.t * 7) * 24 * k; e.oy = Math.sin(e.t * 7) * 9 * k;
      if (pu < 0.45 && u >= 0.45) w.fireRing('eb_green', e.x + e.ox, e.y, w.level >= 3 ? 6 : 4, w.bs(0.85), e.t);
    },
  },
  teeth: {
    spr: 'teeth', hp: 2, score: 110, r: 6, fps: 8, formation: true, dives: true,
    startDive(e) { e.a = 0; e.mode = 0; return true; },
    diveStep(e, w) {
      // hop, pause, hop: a staircase that leans toward the sleigh
      e.a -= STEP;
      if (e.a <= 0) {
        e.a = 0.34 / w.diff.speed;
        e.vx = sign(w.player.x - e.x) * 62 * w.sx;
        e.vy = 150 * w.sy;
        e.mode = 1;
        if (e.y > 0 && e.y < w.H) w.sfx('chomp');
      }
      if (e.mode === 1) {
        e.x = clamp(e.x + e.vx * STEP, 8, w.W - 8); e.y += e.vy * STEP;
        if (e.a < 0.17) e.mode = 0;
      }
      return e.y > w.H + 18;
    },
  },
  cube: {
    spr: 'cube', hp: 3, score: 250, r: 7, fps: 0, formation: false,
    init(e, w) {
      e.x = w.rng.range(30, w.W - 30); e.y = -12;
      e.vx = (w.rng.chance(0.5) ? 1 : -1) * 70 * w.sx; e.vy = 64 * w.sy; e.a = 2;
    },
    free(e, w) {
      e.x += e.vx * STEP; e.y += e.vy * STEP;
      const floor = w.H * 0.64;
      if ((e.x < 9 && e.vx < 0) || (e.x > w.W - 9 && e.vx > 0)) { e.vx = -e.vx; w.sfx('tick'); }
      if (e.t < 11) { if ((e.y < 26 && e.vy < 0) || (e.y > floor && e.vy > 0)) { e.vy = -e.vy; w.sfx('tick'); } }
      else if (e.y < -20 || e.y > w.H + 20) e.dead = true;
      e.a -= STEP * w.diff.fire;
      if (e.a <= 0 && e.y > 10) { e.a = 2.3; w.fireAimed('eb_candy', e.x, e.y, w.bs(0.95)); }
    },
  },
  spring: {
    spr: 'spring', hp: 3, score: 300, r: 7, fps: 0, formation: false,
    init(e, w) { e.x = clamp(w.player.x + w.rng.range(-40, 40), 14, w.W - 14); e.y = -14; e.b = 20; e.mode = 0; e.a = 1.1; e.c = 0; },
    free(e, w) {
      // mode 0 aim, 1 lunge, 2 hang, 3 retract, 4 leave
      e.a -= STEP;
      const rest = e.b;
      if (e.mode === 0) {
        e.y = approach(e.y, rest, 90 * STEP);
        if (e.a > 0.4) e.x = approach(e.x, clamp(w.player.x, 14, w.W - 14), 70 * w.sx * w.diff.speed * STEP);
        else e.ox = Math.sin(e.t * 60) * 1.5;
        if (e.a <= 0) { e.mode = 1; e.ox = 0; w.sfx('boing'); }
      } else if (e.mode === 1) {
        const bottom = w.groundAt(e.x) - 12;
        e.y += 620 * w.sy * STEP;
        if (e.y >= bottom) { e.y = bottom; e.mode = 2; e.a = 0.28; w.shakeAdd(2); }
      } else if (e.mode === 2) {
        if (e.a <= 0) e.mode = 3;
      } else if (e.mode === 3) {
        e.y -= 190 * w.sy * STEP;
        if (e.y <= rest) { e.y = rest; e.c++; if (e.c >= 4) e.mode = 4; else { e.mode = 0; e.a = 1.0 / w.diff.fire; } }
      } else { e.y -= 80 * STEP; if (e.y < -20) e.dead = true; }
    },
    under(e, w) {
      // the spring itself: a zigzag from the ceiling to the head
      const c0 = w.c('8'), c1 = w.c('7');
      const n = Math.max(3, Math.round((e.y + 8) / 5));
      for (let i = 0; i < n; i++) {
        const y0 = -4 + ((e.y + 2) * i) / n, y1 = -4 + ((e.y + 2) * (i + 1)) / n;
        w.surf.line(e.x + e.ox + (i % 2 ? 4 : -4), y0, e.x + e.ox + (i % 2 ? -4 : 4), y1, i % 2 ? c0 : c1);
      }
    },
  },

  // ------------------------------------------------------------ south pole
  penguin: {
    spr: 'penguin', hp: 1, score: 70, r: 6, fps: 5, formation: true, dives: true,
    startDive(e, w) {
      const dx = w.player.x - e.x, dy = Math.max(60, w.player.y - e.y), d = Math.hypot(dx, dy);
      const v = 170 * w.sy * w.diff.speed * (1 + w.level * 0.03);
      e.vx = (dx / d) * v; e.vy = (dy / d) * v; e.a = 0.35;
      return true;
    },
    diveStep(e, w) {
      // a wind-up wobble, then a belly slide in a dead straight line
      if (e.a > 0) { e.a -= STEP; e.ox = Math.sin(e.t * 50) * 1.5; return false; }
      e.ox = 0; e.x += e.vx * STEP; e.y += e.vy * STEP;
      return e.y > w.H + 18 || e.x < -20 || e.x > w.W + 20;
    },
  },
  skua: {
    spr: 'skua', hp: 1, score: 130, r: 6, fps: 6, formation: false,
    init(e, w) {
      const left = w.rng.chance(0.5);
      e.x = left ? -12 : w.W + 12; e.y = w.rng.range(30, w.H * 0.34);
      e.vx = (left ? 1 : -1) * w.rng.range(64, 88) * w.sx * w.diff.speed; e.a = 0.6;
    },
    free(e, w) {
      e.x += e.vx * STEP; e.oy = Math.sin(e.t * 4) * 4;
      e.a -= STEP * w.diff.fire;
      if (e.a <= 0 && e.x > 10 && e.x < w.W - 10) { e.a = 0.85; w.fire('eb_shard', e.x, e.y + 5, e.vx * 0.15, w.bs(1.05)); }
      if (e.x < -20 || e.x > w.W + 20) e.dead = true;
    },
  },
  wisp: {
    spr: 'wisp', hp: 2, score: 160, r: 6, fps: 5, formation: true, dives: true,
    init(e, w) { e.a = w.rng.range(0, 4); },
    hold(e, w) {
      // fade out of reach, fade back in, and fire on arrival
      e.a += STEP;
      const cyc = e.a % 4.4;
      const was = e.inv;
      e.alpha = cyc < 2.4 ? 1 : cyc < 2.8 ? 1 - (cyc - 2.4) / 0.4 * 0.82 : cyc < 4.0 ? 0.18 : 0.18 + ((cyc - 4.0) / 0.4) * 0.82;
      e.inv = e.alpha < 0.6;
      if (was && !e.inv && w.rng.chance(0.75 * w.diff.fire)) { w.fireAimed('eb_fire', e.x, e.y + 4, w.bs(0.9)); w.sfx('wisp'); }
    },
    onPath(e, w, u, pu) { e.alpha = 1; e.inv = false; if (pu < 0.4 && u >= 0.4) w.fireAimed('eb_fire', e.x, e.y, w.bs(1.0), 2, 0.4); },
  },

  // ------------------------------------------------------------ the hollow
  imp: {
    spr: 'imp', hp: 1, score: 100, r: 6, fps: 7, formation: true, dives: true, quick: 1.3,
    onPath(e, w, u, pu) { if (pu < 0.3 && u >= 0.3) w.fireAimed('eb_coal', e.x, e.y, w.bs(1.05), 3, 0.5); },
  },
  mask: {
    spr: 'mask', hp: 4, score: 350, r: 7, fps: 0, formation: false,
    init(e, w) { e.x = w.rng.range(30, w.W - 30); e.y = -14; e.b = w.H * w.rng.range(0.26, 0.34); e.a = 2.2; e.mode = 0; e.c = 0; },
    free(e, w) {
      // mode 0 shadow the sleigh, 1 shake, 2 charge, 3 climb, 4 leave
      e.a -= STEP;
      if (e.mode === 0) {
        e.y = approach(e.y, e.b, 80 * STEP);
        e.x += (w.player.x - e.x) * Math.min(1, 1.8 * w.diff.speed * STEP);
        if (e.a <= 0) { e.mode = 1; e.a = 0.5; w.sfx('growl'); }
      } else if (e.mode === 1) {
        e.ox = Math.sin(e.t * 55) * 2;
        if (e.a <= 0) { e.mode = 2; e.ox = 0; }
      } else if (e.mode === 2) {
        e.y += 300 * w.sy * w.diff.speed * STEP;
        if (e.y >= w.groundAt(e.x) - 10) { e.mode = 3; w.shakeAdd(3); w.fireRing('eb_coal', e.x, e.y - 6, 5, w.bs(0.8), Math.PI); }
      } else if (e.mode === 3) {
        e.y -= 120 * STEP;
        if (e.y <= e.b) { e.c++; if (e.c >= 3) e.mode = 4; else { e.mode = 0; e.a = 2.0 / w.diff.fire; } }
      } else { e.y -= 90 * STEP; if (e.y < -20) e.dead = true; }
    },
  },
  bell: {
    spr: 'bell', hp: 5, score: 400, r: 7, fps: 0, formation: false,
    init(e, w) { e.a = w.rng.range(30, w.W - 30); e.b = w.H * w.rng.range(0.36, 0.5); e.c = w.rng.range(0, TAU); e.d = 0; e.mode = 0; },
    free(e, w) {
      // a pendulum on a chain: e.a pivot x, e.b chain length, e.d hits taken
      const len = e.mode === 0 ? Math.min(e.b, e.t * 110) : Math.max(0, e.b - (e.t - 14) * 110);
      if (e.t > 14) e.mode = 1;
      const th = 0.85 * Math.sin(e.t * 1.7 + e.c);
      e.x = e.a + Math.sin(th) * len; e.y = -6 + Math.cos(th) * len;
      if (e.mode === 1 && len <= 0) e.dead = true;
    },
    under(e, w) { w.surf.line(e.a, -6, e.x, e.y - 6, w.c('9')); },
    onHit(e, w) {
      e.d++;
      w.sfx('bell', 1 + e.d * 0.06);
      if (e.d % 2 === 0) w.fireRing('eb_candy', e.x, e.y, 6, w.bs(0.8), e.t);
    },
  },

  // ------------------------------------------------------------ era and clime extras
  drone: {
    spr: 'drone', hp: 2, score: 180, r: 6, fps: 14, formation: false,
    init(e, w) { e.x = w.rng.range(24, w.W - 24); e.y = -12; e.b = w.H * w.rng.range(0.16, 0.3); e.vx = (w.rng.chance(0.5) ? 1 : -1) * 46 * w.sx; e.a = 1.4; },
    free(e, w) {
      if (e.t < 9) {
        e.y = approach(e.y, e.b, 70 * STEP);
        e.x += e.vx * STEP;
        if ((e.x < 14 && e.vx < 0) || (e.x > w.W - 14 && e.vx > 0)) e.vx = -e.vx;
        e.a -= STEP * w.diff.fire;
        if (e.a <= 0) { e.a = 1.9; w.fireAimed('eb_nut', e.x, e.y + 6, w.bs(1.0)); w.sfx('nut'); }
      } else { e.y -= 90 * STEP; if (e.y < -20) e.dead = true; }
      e.oy = Math.sin(e.t * 6) * 1.5;
    },
  },
  rock: {
    spr: 'rock', hp: 2, score: 100, r: 5, fps: 0, formation: false,
    init(e, w) { e.x = w.rng.range(16, w.W - 16); e.y = -10; e.vx = w.rng.range(-30, 30); e.vy = 30; e.c = 0; },
    free(e, w) {
      e.vy += 150 * w.sy * STEP; e.x += e.vx * STEP; e.y += e.vy * STEP;
      const g = w.groundAt(e.x) - 5;
      if (e.y >= g && e.vy > 0) {
        e.c++;
        if (e.c >= 2) { e.dead = true; w.burst(e.x, e.y, 8, ['8', '9', 'a'], 60); w.sfx('thud'); }
        else {
          // bounce away down the slope
          const slope = w.groundAt(e.x + 3) - w.groundAt(e.x - 3);
          e.y = g; e.vy = -e.vy * 0.5; e.vx += slope * 14; w.sfx('thud'); w.shakeAdd(1);
        }
      }
      if (e.x < -14 || e.x > w.W + 14) e.dead = true;
    },
  },
  coconut: {
    spr: 'coconut', hp: 1, score: 60, r: 4, fps: 0, formation: false,
    init(e, w) { e.x = clamp(w.player.x + w.rng.range(-50, 50), 12, w.W - 12); e.y = -40; e.a = 0.9; e.vy = 0; },
    free(e, w) {
      // a warning on the sand first, then the coconut
      if (e.a > 0) { e.a -= STEP; e.y = -40; return; }
      if (e.y < -10) e.y = -10;
      e.vy += 260 * w.sy * STEP; e.y += e.vy * STEP;
      if (e.y >= w.groundAt(e.x) - 4) { e.dead = true; w.burst(e.x, e.y, 8, ['e', 'f', 'c'], 70); w.sfx('thud'); }
    },
    under(e, w) {
      if (e.a > 0 && ((e.t * 8) | 0) % 2 === 0) {
        const gy = w.groundAt(e.x);
        w.surf.rect(e.x - 1, gy - 9, 2, 5, w.c('m')); w.surf.rect(e.x - 1, gy - 3, 2, 2, w.c('m'));
      }
    },
  },
  slice: {
    spr: 'b_slice', hp: 3, score: 200, r: 8, fps: 0, formation: false,
    free(e, w) {
      e.y += 52 * w.sy * w.diff.speed * STEP;
      e.x = approach(e.x, w.player.x, 34 * w.sx * STEP);
      e.ox = Math.sin(e.t * 6) * 2;
      if (e.y > w.H + 20) e.dead = true;
    },
  },
  crab: {
    spr: 'crab', hp: 2, score: 150, r: 6, fps: 0, formation: false,
    init(e, w) { e.vx = (w.rng.chance(0.5) ? 1 : -1) * 58 * w.sx; e.vy = 34 * w.sy * w.diff.speed; },
    free(e, w) {
      // sideways, obviously
      e.x += e.vx * STEP; e.y += e.vy * STEP * (0.4 + 0.6 * Math.abs(Math.sin(e.t * 3)));
      if ((e.x < 10 && e.vx < 0) || (e.x > w.W - 10 && e.vx > 0)) e.vx = -e.vx;
      if (e.y > w.H + 16) e.dead = true;
    },
  },
};

/** One fixed step for an enemy. */
export function stepEnemy(e: Enemy, w: World): void {
  const def = e.def;
  e.t += STEP;
  if (e.flash > 0) e.flash -= STEP;
  if (def.fps > 0) e.frame = (w.t * def.fps) | 0;
  switch (e.state) {
    case 'enter': {
      const u = Math.min(1, e.t / e.dur), s = w.slotPos(e.col, e.row), p = e.path;
      const k = u * u * (3 - 2 * u);
      e.x = bezier(p[0]!, p[2]!, p[4]!, s.x, k); e.y = bezier(p[1]!, p[3]!, p[5]!, s.y, k);
      if (u >= 1) { e.state = 'hold'; e.t = 0; }
      break;
    }
    case 'hold': {
      const s = w.slotPos(e.col, e.row);
      e.x = s.x; e.y = s.y; e.ox = 0; e.oy = 0;
      def.hold?.(e, w);
      break;
    }
    case 'dive': {
      let done: boolean;
      if (def.diveStep && e.mode !== -1) done = def.diveStep(e, w);
      else {
        const pu = Math.max(0, (e.t - STEP) / e.dur), u = Math.min(1, e.t / e.dur), p = e.path;
        e.x = bezier(p[0]!, p[2]!, p[4]!, p[6]!, u); e.y = bezier(p[1]!, p[3]!, p[5]!, p[7]!, u);
        def.onPath?.(e, w, u, pu);
        done = u >= 1;
      }
      if (done) { e.state = 'return'; e.t = 0; e.ox = 0; e.oy = 0; e.mode = 0; }
      break;
    }
    case 'return': {
      const s = w.slotPos(e.col, e.row), u = Math.min(1, e.t / 0.9);
      e.x = s.x; e.y = -20 + (s.y + 20) * u * (2 - u);
      if (u >= 1) { e.state = 'hold'; e.t = 0; }
      break;
    }
    case 'free':
      def.free?.(e, w);
      break;
    case 'flee':
      e.vy -= 260 * STEP; e.y += e.vy * STEP; e.x += e.vx * STEP;
      if (e.y < -30) e.dead = true;
      break;
  }
}

/** Send a holding enemy into its dive. */
export function beginDive(e: Enemy, w: World): void {
  e.state = 'dive'; e.t = 0; e.mode = 0;
  if (!e.def.startDive?.(e, w)) { e.mode = -1; standardDive(e, w); }
}
