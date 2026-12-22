// The saved state of a run, the phases of the flow, and what persists between runs.
import type {
  BossId, Effort, EndingKind, EraId, Line, MinigameId, MusicId, OrderId, Pace, PropId, ResKey, RouteId, SfxId, TimeOfDay,
  TraitId, Weather,
} from '../core/types.ts';

export interface ActiveAilment { id: string; days: number }

export interface Pilgrim {
  id: number;
  name: string;
  trait: TraitId;
  coherence: number;
  alive: boolean;
  ailments: ActiveAilment[];
  misfit: boolean;
  /** Misfits only: what is wrong with them. */
  flaw?: string;
  /** Set when dead ("died of ...") or gone ("left to ..."). */
  cause?: string;
  /** Walked out rather than died. */
  deserted?: boolean;
}

export interface Offer {
  hotel: string;
  rate: number;
  soldOut: boolean;
  reason: string;
  last: boolean;
  fails: number;
}

export interface RunStats {
  hotelNights: number;
  roughNights: number;
  captchaFails: number;
  captchaWins: number;
  bossesBeaten: number;
  bossesLost: number;
  tokensBurned: number;
  events: number;
  deaths: number;
  starvedDays: number;
}

export interface GameState {
  seed: number;
  /** RNG state. */
  rng: number;
  era: EraId;
  route: RouteId;
  order: OrderId;
  day: number;
  mile: number;
  /** Index of the next waypoint ahead. */
  next: number;
  /** Index of the waypoint the party is standing in, or -1 on the trail. */
  at: number;
  weather: Weather;
  pace: Pace;
  effort: Effort;
  res: Record<ResKey, number>;
  morale: number;
  fatigue: number;
  party: Pilgrim[];
  flags: Record<string, number>;
  /** Recently fired event ids, newest last. */
  recent: string[];
  log: Line[];
  stats: RunStats;
  /** State of the current town visit. */
  town: { lodged: boolean; gig: boolean; chats: number; offers: Offer[] | null; bought: Partial<Record<ResKey, number>> };
  /** Postmortems of earlier parties that lie ahead on this route, fixed when the run starts. */
  graves: { memorial: Memorial; found: boolean }[];
  /** The first day on which the party may forage again. */
  forageDay: number;
  /** How many days in a row the wallet has been empty. */
  starving: number;
  nextPilgrimId: number;
}

export type BossAfter = 'waypoint' | 'final' | 'hotel' | 'event';

/** Where the flow is. Everything here is plain data so that it saves with the state. */
export type Phase =
  | { p: 'title' }
  | { p: 'help' }
  | { p: 'scores' }
  | { p: 'wall' }
  | { p: 'era' }
  | { p: 'route' }
  | { p: 'order' }
  | { p: 'leader' }
  | { p: 'party' }
  | { p: 'briefing' }
  | { p: 'shop'; start: boolean; note?: Line }
  | { p: 'travel' }
  | { p: 'camp' }
  | { p: 'pace'; back: 'camp' | 'town' }
  | { p: 'effort'; back: 'camp' | 'town' }
  | { p: 'status'; back: 'camp' | 'town'; note?: Line }
  | { p: 'map'; back: 'camp' | 'town' }
  | { p: 'quit' }
  | { p: 'event'; id: string; subject: number; other: number; waypoint: boolean }
  | { p: 'note'; screen: string; title?: string; lines: Line[]; scene?: NoteScene; sfx?: SfxId[]; music?: MusicId }
  | { p: 'arrive'; wp: number }
  | { p: 'town' }
  | { p: 'offers'; note?: Line }
  | { p: 'terms'; offer: number }
  | { p: 'captcha'; offer: number; nights: number; pay: 'budget' | 'points'; seed: number }
  | { p: 'captchaFailed'; offer: number; nights: number; pay: 'budget' | 'points' }
  | { p: 'forage'; fromEvent: boolean; seed: number; game: MinigameId }
  | {
      p: 'boss'; id: BossId; resolve: number; hits: number; round: number; move: number;
      /** Pilgrim ids: who {name} and {other} are for the whole fight. */
      subject: number; other: number;
      stage: 'intro' | 'pick' | 'end'; last: Line[]; after: BossAfter; outcome?: 'won' | 'lost' | 'fled';
      /** For `after: 'hotel'`: the booking that resumes on a win. */
      booking?: { offer: number; nights: number; pay: 'budget' | 'points' };
    }
  | { p: 'death'; pilgrim: number; stage: 'notice' | 'epitaph' }
  | { p: 'memorial'; index: number }
  | { p: 'ending'; kind: EndingKind; stage: 'story' | 'score'; score: number; breakdown: [string, string][] };

export interface NoteScene {
  kind: 'trail' | 'place' | 'prop' | 'memorial';
  prop?: PropId;
  time?: TimeOfDay;
  mood?: 'normal' | 'grim' | 'festive' | 'dark';
}

export interface Memorial {
  name: string;
  cause: string;
  epitaph: string;
  route: RouteId;
  mile: number;
  day: number;
}

export interface ScoreEntry {
  score: number;
  leader: string;
  era: EraId;
  route: RouteId;
  order: OrderId;
  kind: EndingKind;
  day: number;
  alive: number;
}

/** Kept between runs. */
export interface Meta {
  unlockedSouth: boolean;
  runs: number;
  scores: ScoreEntry[];
  memorials: Memorial[];
}

export interface Save {
  v: number;
  state: GameState;
  phase: Phase;
  pending: Phase[];
  /** Sounds of the View on screen, so that a reload shows the identical View. */
  cue: SfxId[];
}

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'emmaus.save';
export const META_KEY = 'emmaus.meta';
/** Counts pilgrimages started, to seed runs when no seed is given. */
export const COUNTER_KEY = 'emmaus.count';

export function emptyMeta(): Meta {
  return { unlockedSouth: false, runs: 0, scores: [], memorials: [] };
}

export function emptyStats(): RunStats {
  return {
    hotelNights: 0, roughNights: 0, captchaFails: 0, captchaWins: 0, bossesBeaten: 0, bossesLost: 0,
    tokensBurned: 0, events: 0, deaths: 0, starvedDays: 0,
  };
}

export function living(g: GameState): Pilgrim[] {
  return g.party.filter((p) => p.alive);
}

export function hasTrait(g: GameState, trait: TraitId): boolean {
  return g.party.some((p) => p.alive && p.trait === trait);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Used by tools: which minigames exist, for exhaustive handling. */
export const MINIGAME_IDS: MinigameId[] = ['captcha', 'tokenrain'];
