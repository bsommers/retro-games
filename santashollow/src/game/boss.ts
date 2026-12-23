// Boss base class. A boss exposes hit circles (what shots can strike, with a damage multiplier; 0 deflects)
// and hurt circles (what kills the sleigh on contact). Everything else is the boss's own business.
import type { Surface } from '../core/surface.ts';
import { BOSS, STEP, type BossId, type BossMeta } from './config.ts';
import { spr } from './sprites.ts';
import type { World } from './world.ts';

export interface HitCircle { x: number; y: number; r: number; /** damage multiplier; 0 = deflects */ k: number; tag?: number }

export abstract class Boss {
  readonly id: BossId;
  readonly meta: BossMeta;
  x: number;
  y = -50;
  hp: number;
  readonly maxHp: number;
  /** Seconds since the fight proper began. */
  t = 0;
  flash = 0;
  entering = true;
  dead = false;
  /** Seconds since death, for the death animation. */
  deadT = 0;

  constructor(w: World, id: BossId) {
    this.id = id;
    this.meta = BOSS[id];
    this.x = w.W / 2;
    this.maxHp = Math.round(this.meta.hp * w.diff.hp * w.bossScale);
    this.hp = this.maxHp;
  }

  /**
   * Resting height; a function of the playfield so bosses survive a rotation. Where shots melt before the
   * top of the screen (the beach), the boss hangs just inside their reach.
   */
  homeY(w: World): number {
    const base = Math.max(46, w.H * 0.2);
    return w.clime.range < 1 ? Math.max(base, w.player.y * (1 - w.clime.range) + 22) : base;
  }

  /** Health fraction 1..0. */
  get frac(): number { return Math.max(0, this.hp / this.maxHp); }

  update(w: World): void {
    if (this.flash > 0) this.flash -= STEP;
    if (this.dead) { this.deadT += STEP; this.whileDead(w); return; }
    if (this.entering) {
      this.y += (this.homeY(w) - this.y) * Math.min(1, 2.2 * STEP) + 12 * STEP;
      if (this.y >= this.homeY(w) - 1) { this.y = this.homeY(w); this.entering = false; }
      return;
    }
    this.t += STEP;
    this.step(w);
  }

  /** Apply damage that landed on a vulnerable circle. Override to route damage to parts. */
  damage(w: World, dmg: number, _c: HitCircle): void {
    this.hp -= dmg;
    this.flash = 0.07;
    w.sfx('bosshit');
  }

  /** Where a telegraphed attack is about to land: what a shadow or warning line shows the player. Only the
   *  bot reads this, the way a person reads the drawing; the game never does. */
  warned(_w: World): HitCircle[] { return []; }

  /** A shot bounced off a circle with k = 0 at (x, y). Override to answer back (reflect, taunt, flinch). */
  onDeflect(_w: World, _c: HitCircle, _x: number, _y: number): void {}

  /** Default death: sink and shake while the world sets off the fireworks. */
  whileDead(w: World): void {
    this.y += 14 * STEP;
    this.x += Math.sin(this.deadT * 60) * 0.8;
    if (w.rng.chance(0.3)) {
      const cs = this.circles();
      const c = cs.length ? w.rng.pick(cs) : { x: this.x, y: this.y, r: 16 };
      w.burst(c.x + w.rng.range(-c.r, c.r), c.y + w.rng.range(-c.r, c.r), 10, ['q', 'o', 'm', '6'], 90);
      if (w.rng.chance(0.4)) w.sfx('boom');
    }
  }

  abstract step(w: World): void;
  abstract draw(s: Surface, w: World): void;
  abstract circles(): HitCircle[];
  hurt(): HitCircle[] { return this.circles(); }

  /** Blit a sprite centred on a point, white when recently hit. */
  protected put(s: Surface, w: World, name: string, frame: number, x: number, y: number, flash = this.flash > 0, flipX = false): void {
    const g = spr(w.bank, name, frame);
    s.blit(g, x - (g.w >> 1), y - (g.h >> 1), flipX, false, flash ? w.c('6') : 0);
  }
}
