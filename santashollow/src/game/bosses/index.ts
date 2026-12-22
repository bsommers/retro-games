// Boss registry: one file per boss in this directory, one maker per id.
import type { BossId } from '../config.ts';
import type { Boss } from '../boss.ts';
import type { World } from '../world.ts';
import { Fruitcake } from './fruitcake.ts';
import { Assembled } from './assembled.ts';
import { Atnas } from './atnas.ts';
import { Krampus } from './krampus.ts';
import { Tangle } from './tangle.ts';
import { Marley } from './marley.ts';
import { Inflatable } from './inflatable.ts';
import { YuleCat } from './yulecat.ts';
import { SnowGlobe } from './snowglobe.ts';
import { SandyClaws } from './sandyclaws.ts';
import { Yeti } from './yeti.ts';

const MAKERS: Record<BossId, (w: World) => Boss> = {
  fruitcake: (w) => new Fruitcake(w),
  assembled: (w) => new Assembled(w),
  atnas: (w) => new Atnas(w),
  krampus: (w) => new Krampus(w),
  tangle: (w) => new Tangle(w),
  marley: (w) => new Marley(w),
  inflatable: (w) => new Inflatable(w),
  yulecat: (w) => new YuleCat(w),
  snowglobe: (w) => new SnowGlobe(w),
  sandyclaws: (w) => new SandyClaws(w),
  yeti: (w) => new Yeti(w),
};

export function makeBoss(id: BossId, w: World): Boss { return MAKERS[id](w); }
