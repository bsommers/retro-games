// Wave scripts per chapter. A wave is a list of squads; squads fill the formation grid from the top row down,
// so list the tough ones first. `carry` enemies hold a stolen ornament and drop it when shot.
import type { ChapterId, ClimeId, EraId } from './config.ts';

export interface Squad { kind: string; n: number; from: 'L' | 'R' | 'T' | 'S'; carry: number }
export type Wave = Squad[];

const q = (kind: string, n: number, from: Squad['from'], carry = 0): Squad => ({ kind, n, from, carry });

export const WAVES: Record<ChapterId, Wave[]> = {
  north: [
    [q('ginger', 6, 'L', 2), q('ginger', 6, 'R', 2)],
    [q('bat', 6, 'T', 2), q('ginger', 8, 'S', 2), q('humbug', 2, 'T')],
    [q('nutcracker', 4, 'T', 1), q('bat', 8, 'S', 2), q('ginger', 6, 'L', 2), q('humbug', 2, 'R')],
    [q('nutcracker', 5, 'T', 1), q('bat', 8, 'L', 2), q('ginger', 8, 'R', 2), q('humbug', 3, 'T')],
  ],
  misfit: [
    [q('top', 6, 'L', 2), q('teeth', 6, 'R', 2)],
    [q('top', 8, 'S', 2), q('teeth', 6, 'T', 2), q('humbug', 2, 'T')],
    [q('nutcracker', 4, 'T', 1), q('teeth', 8, 'S', 2), q('top', 6, 'L', 2), q('humbug', 3, 'R')],
    [q('top', 10, 'S', 3), q('teeth', 8, 'T', 2), q('humbug', 3, 'L')],
  ],
  south: [
    [q('penguin', 7, 'L', 2), q('penguin', 7, 'R', 2)],
    [q('wisp', 5, 'T', 2), q('penguin', 10, 'S', 3), q('humbug', 2, 'T')],
    [q('wisp', 6, 'T', 2), q('penguin', 8, 'L', 2), q('bat', 6, 'R', 2), q('humbug', 3, 'T')],
    [q('nutcracker', 4, 'T', 1), q('wisp', 6, 'S', 2), q('penguin', 10, 'S', 3), q('humbug', 3, 'R')],
  ],
  hollow: [
    [q('wisp', 4, 'T', 1), q('imp', 8, 'S', 3)],
    [q('nutcracker', 4, 'T', 1), q('imp', 10, 'S', 3), q('humbug', 3, 'T')],
    [q('wisp', 6, 'T', 2), q('imp', 8, 'L', 2), q('bat', 8, 'R', 2), q('humbug', 3, 'T')],
    [q('nutcracker', 5, 'T', 2), q('wisp', 5, 'S', 2), q('imp', 12, 'S', 3), q('humbug', 4, 'L')],
  ],
};

/** Free-roaming extras: [kind, first appearance in seconds, interval in seconds]. */
export type Special = readonly [kind: string, first: number, every: number];

export const CHAPTER_SPECIALS: Record<ChapterId, Special[]> = {
  north: [['cane', 14, 9]],
  misfit: [['cube', 10, 16], ['spring', 18, 13]],
  south: [['skua', 9, 7]],
  hollow: [['mask', 12, 15], ['bell', 20, 17]],
};
export const ERA_SPECIALS: Record<EraId, Special[]> = {
  classic: [],
  victorian: [['bell', 26, 24]],
  modern: [['drone', 12, 11]],
  ancient: [['mask', 24, 22]],
};
export const CLIME_SPECIALS: Record<ClimeId, Special[]> = {
  snow: [],
  beach: [['coconut', 8, 4.2]],
  mountain: [['rock', 7, 2.6]],
};
