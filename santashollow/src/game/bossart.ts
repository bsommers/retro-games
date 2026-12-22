// Boss art is painted with integer primitives (ellipses, polygons, lines) into indexed buffers, then
// outlined. Painting is deterministic and palette-indexed, so bosses regrade with the era like everything else.
// Each boss owns one file in bossart/ and returns its sprites as [name, frames] pairs; names start with b_<id>.
import type { PixBuf } from '../core/pix.ts';
import { paint as fruitcake } from './bossart/fruitcake.ts';
import { paint as assembled } from './bossart/assembled.ts';
import { paint as atnas } from './bossart/atnas.ts';
import { paint as krampus } from './bossart/krampus.ts';
import { paint as tangle } from './bossart/tangle.ts';
import { paint as marley } from './bossart/marley.ts';
import { paint as inflatable } from './bossart/inflatable.ts';
import { paint as yulecat } from './bossart/yulecat.ts';
import { paint as snowglobe } from './bossart/snowglobe.ts';
import { paint as sandyclaws } from './bossart/sandyclaws.ts';
import { paint as yeti } from './bossart/yeti.ts';

export type BossArt = Array<[name: string, frames: PixBuf[]]>;

/** name -> frames. Called once; results are cached by the sprite bank. */
export function paintBosses(): Map<string, PixBuf[]> {
  const m = new Map<string, PixBuf[]>();
  for (const paint of [fruitcake, assembled, atnas, krampus, tangle, marley, inflatable, yulecat, snowglobe, sandyclaws, yeti]) {
    for (const [name, frames] of paint()) {
      if (m.has(name)) throw new Error(`duplicate boss sprite "${name}"`);
      m.set(name, frames);
    }
  }
  return m;
}
