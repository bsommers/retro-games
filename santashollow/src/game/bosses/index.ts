// Boss registry. Bosses not built yet fall back to the Fruitcake so every stage stays playable.
import type { BossId } from '../config.ts';
import type { Boss } from '../boss.ts';
import type { World } from '../world.ts';
import { Fruitcake } from './fruitcake.ts';

const MAKERS: Partial<Record<BossId, (w: World) => Boss>> = {
  fruitcake: (w) => new Fruitcake(w),
};

/** Ids that have their own implementation (the rest borrow the Fruitcake for now). */
export const BUILT_BOSSES = Object.keys(MAKERS) as BossId[];

export function makeBoss(id: BossId, w: World): Boss {
  return (MAKERS[id] ?? MAKERS.fruitcake!)(w);
}
