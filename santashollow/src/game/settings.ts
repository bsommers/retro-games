// What survives between visits: options and the score table. Everything goes through the Store interface,
// so the browser uses localStorage and the tools use memory.
import { CLIMES, ERAS, type ClimeId, type EraId } from './config.ts';
import type { Store } from './types.ts';

export interface Settings {
  era: EraId; clime: ClimeId;
  /** Index into DIFFICULTY. */
  diff: number;
  /** Mixer levels 0..3. */
  sfx: number; music: number;
  autofire: boolean; filter: boolean; shake: boolean;
  /** How a finger steers. AUTO drags upright and uses a thumb stick sideways. */
  steer: Steer;
}
export const STEERS = ['auto', 'drag', 'stick'] as const;
export type Steer = (typeof STEERS)[number];
export interface ScoreRow { name: string; score: number; era: EraId; clime: ClimeId; stage: number; loop: number }

const KEY = 'santashollow.v1';
export const TABLE_SIZE = 8;

const HOUSE: ScoreRow[] = [
  { name: 'MRS', score: 30000, era: 'victorian', clime: 'snow', stage: 5, loop: 0 },
  { name: 'ELF', score: 22000, era: 'classic', clime: 'snow', stage: 4, loop: 0 },
  { name: 'YAK', score: 16000, era: 'ancient', clime: 'mountain', stage: 3, loop: 0 },
  { name: 'HOH', score: 11000, era: 'modern', clime: 'beach', stage: 2, loop: 0 },
  { name: 'NOG', score: 7000, era: 'classic', clime: 'beach', stage: 1, loop: 0 },
  { name: 'FIG', score: 4000, era: 'victorian', clime: 'mountain', stage: 1, loop: 0 },
  { name: 'BAH', score: 2000, era: 'modern', clime: 'snow', stage: 0, loop: 0 },
  { name: 'SOX', score: 1000, era: 'ancient', clime: 'snow', stage: 0, loop: 0 },
];

export function defaultSettings(touch: boolean): Settings {
  return { era: 'classic', clime: 'snow', diff: 1, sfx: 3, music: 2, autofire: touch, filter: true, shake: true, steer: 'auto' };
}

export interface Saved { settings: Settings; scores: ScoreRow[] }

export function loadSaved(store: Store, touch: boolean): Saved {
  const out: Saved = { settings: defaultSettings(touch), scores: HOUSE.map((r) => ({ ...r })) };
  try {
    const raw = store.get(KEY);
    if (!raw) return out;
    const j = JSON.parse(raw) as Partial<Saved>;
    const s = (j.settings ?? {}) as Partial<Settings>, d = out.settings;
    const lvl = (v: unknown, def: number): number => (typeof v === 'number' && v >= 0 && v <= 3 ? Math.round(v) : def);
    out.settings = {
      era: ERAS.includes(s.era as EraId) ? (s.era as EraId) : d.era,
      clime: CLIMES.includes(s.clime as ClimeId) ? (s.clime as ClimeId) : d.clime,
      diff: typeof s.diff === 'number' && s.diff >= 0 && s.diff <= 2 ? Math.round(s.diff) : d.diff,
      sfx: lvl(s.sfx, d.sfx), music: lvl(s.music, d.music),
      autofire: typeof s.autofire === 'boolean' ? s.autofire : d.autofire,
      filter: typeof s.filter === 'boolean' ? s.filter : d.filter,
      shake: typeof s.shake === 'boolean' ? s.shake : d.shake,
      steer: STEERS.includes(s.steer as Steer) ? (s.steer as Steer) : d.steer,
    };
    if (Array.isArray(j.scores)) {
      const rows = j.scores.filter((r): r is ScoreRow => !!r && typeof r.name === 'string' && typeof r.score === 'number' && Number.isFinite(r.score)
        && ERAS.includes(r.era) && CLIMES.includes(r.clime))
        .map((r) => ({ name: r.name.slice(0, 3).toUpperCase(), score: Math.max(0, Math.floor(r.score)), era: r.era, clime: r.clime, stage: Number(r.stage) || 0, loop: Number(r.loop) || 0 }));
      if (rows.length) out.scores = rows.sort((a, b) => b.score - a.score).slice(0, TABLE_SIZE);
    }
  } catch { /* a corrupt save is the same as no save */ }
  return out;
}

export function storeSaved(store: Store, saved: Saved): void {
  try { store.set(KEY, JSON.stringify(saved)); } catch { /* private mode, full disk: play on without saving */ }
}

/** Rank a score would take in the table (0 = first), or -1 if it does not place. */
export function rankOf(scores: ScoreRow[], score: number): number {
  if (score <= 0) return -1;
  let i = 0;
  while (i < scores.length && scores[i]!.score >= score) i++;
  return i < TABLE_SIZE ? i : -1;
}

export function insertScore(scores: ScoreRow[], row: ScoreRow): number {
  const i = rankOf(scores, row.score);
  if (i < 0) return -1;
  scores.splice(i, 0, row);
  scores.length = Math.min(scores.length, TABLE_SIZE);
  return i;
}
