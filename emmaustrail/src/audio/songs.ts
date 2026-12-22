// The seven pieces, as data. One step is an eighth note; every bar is 8 steps.
// Lead bars are written note by note ("E5:4" = E5 for four steps, "-" = rest). Bass and harmony are a one-bar
// pattern of chord-tone numbers (0 root, 1 third, 2 fifth, 3 seventh/sixth/octave, "c" = the upper chord) applied
// to the chord of each bar. Drums are one character per step: k low drum, s snare, h hat, . rest.
import type { MusicId } from '../core/types.ts';

export interface SongSpec {
  bpm: number;
  /** Delay of every off-beat step, as a fraction of a step. */
  swing?: number;
  /** Bar to jump back to after the last one (bars before it are an introduction). */
  loopFrom?: number;
  chords: string;
  lead: string[];
  bass: string[];
  harm: string[];
  drums: string[];
}

export interface Note { len: number; midi: number[] }
export interface Song {
  step: number;
  swing: number;
  steps: number;
  loopStart: number;
  /** Indexed by step. */
  lead: (Note | undefined)[];
  bass: (Note | undefined)[];
  harm: (Note | undefined)[];
  drums: string;
  /** MIDI note for the ancient era's drone. */
  root: number;
}

export const SPECS: Record<MusicId, SongSpec> = {
  title: {
    bpm: 92,
    chords: 'D A Bm G D F#m G A G A F#m Bm Em G A D',
    lead: [
      'A4:3 F#4:1 D4:2 E4:2', 'E4:4 C#4:2 E4:2', 'F#4:3 B4:1 D5:2 C#5:2', 'B4:6 -:2',
      'A4:3 B4:1 D5:2 F#5:2', 'E5:4 C#5:2 A4:2', 'D5:3 B4:1 G4:2 B4:2', 'A4:6 -:2',
      'B4:2 D5:2 G5:3 F#5:1', 'E5:4 -:2 C#5:2', 'F#5:2 E5:2 C#5:2 A4:2', 'B4:6 D5:2',
      'G5:3 F#5:1 E5:2 D5:2', 'B4:2 D5:2 E5:4', 'E5:2 D5:2 C#5:2 E5:2', 'D5:6 -:2',
    ],
    bass: ['0:2 1:2 2:2 1:2', '0:2 2:2 1:2 2:2'],
    harm: ['-:2 c:2 -:2 c:2'],
    drums: ['k.h.s.h.', 'k.h.s.hh'],
  },
  trail: {
    bpm: 84,
    chords: 'Am G Am Em F C Dm E C G Dm Am F G Em Am Am G C Em F G E Am',
    lead: [
      // A
      'E4:4 A4:2 B4:2', 'B4:3 A4:1 G4:4', 'C5:4 B4:2 A4:2', 'B4:6 -:2',
      'A4:2 C5:2 F5:3 E5:1', 'E5:4 C5:2 G4:2', 'A4:3 G4:1 F4:2 D4:2', 'E4:6 -:2',
      // B
      '-:2 G4:2 C5:2 E5:2', 'D5:6 B4:2', '-:2 A4:2 D5:2 F5:2', 'E5:5 C5:1 A4:2',
      'F4:2 A4:2 C5:4', 'D5:2 B4:2 G4:4', 'B4:3 C5:1 B4:2 G4:2', 'A4:6 -:2',
      // A, varied
      '-:2 E4:2 A4:2 C5:2', 'B4:4 D5:4', 'E5:6 D5:1 C5:1', 'B4:4 G4:4',
      'A4:3 C5:1 F5:2 C5:2', 'D5:4 B4:2 D5:2', 'G#4:4 B4:4', 'A4:6 -:2',
    ],
    bass: ['0:3 -:1 2:3 -:1', '0:3 -:1 2:2 1:2', '0:3 -:1 2:3 -:1', '0:2 -:2 2:2 3:2'],
    harm: [
      '-:2 1:2 -:2 2:2', '-:2 1:2 -:2 2:2', '-:2 2:2 -:2 1:2', '-:2 1:2 2:2 -:2',
      '-:2 1:2 -:2 2:2', '-:2 1:2 -:2 2:2', '-:2 2:2 -:2 1:2', '-:2 1:2 2:2 -:2',
      '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 2:2 1:2 2:2',
    ],
    drums: ['k...s...', 'k...s.h.', 'k...s...', 'k..ks.h.'],
  },
  town: {
    bpm: 112,
    swing: 0.34,
    chords: 'F6 Dm7 Gm7 C7 Am7 D7 Gm7 C7 Bbmaj7 Bbm6 Am7 D7 Gm7 C7 F6 C7',
    lead: [
      'C5:1 -:1 A4:1 C5:1 D5:2 -:2', '-:1 F5:1 E5:1 D5:1 A4:3 -:1', 'A#4:1 -:1 D5:1 F5:1 G5:2 F5:2',
      'E5:3 C5:1 -:4', 'E5:1 -:1 C5:1 E5:1 G5:2 -:2', 'F#5:2 D5:1 C5:1 A4:4',
      '-:1 A#4:1 C5:1 D5:1 F5:2 D5:2', 'C5:2 A#4:1 G4:1 E4:2 -:2',
      'D5:3 F5:1 A5:4', 'G5:3 F5:1 C#5:4', 'C5:2 E5:2 G5:2 E5:2', 'F#5:3 A5:1 D5:4',
      'A#4:2 D5:1 F5:1 A5:2 G5:2', 'E5:1 -:1 A#4:1 -:1 G4:1 -:1 C5:2', 'A4:2 C5:1 D5:1 F5:2 -:2',
      '-:2 E5:1 -:1 G5:1 -:3',
    ],
    bass: ['0:2 1:2 2:2 3:2', '0:2 2:2 3:2 2:2'],
    harm: ['-:3 c:1 -:3 c:1', '-:1 c:1 -:4 c:1 -:1'],
    drums: ['k.hhs.hh', 'h.hhs.h.'],
  },
  boss: {
    bpm: 144,
    chords: 'Cm Cm Ab G Cm Fm Ab G Fm Db Cm G Fm Ab G G',
    lead: [
      'C5:1 -:1 C5:1 D#5:1 D5:2 C5:2', 'G4:3 -:1 A#4:2 B4:2', 'C5:2 D#5:2 G#5:3 G5:1', 'G5:2 F5:2 D5:2 B4:2',
      'C5:1 -:1 C5:1 D#5:1 G5:4', 'F5:2 G#5:2 C6:3 A#5:1', 'G#5:2 G5:2 D#5:2 C5:2', 'D5:4 B4:2 G4:2',
      'F5:3 D#5:1 C5:4', 'C#5:3 F5:1 G#5:4', 'G5:3 D#5:1 C5:4', 'B4:2 D5:2 G5:4',
      'G#5:1 G5:1 F5:2 G#5:1 G5:1 F5:2', 'C6:1 A#5:1 G#5:2 C6:1 A#5:1 G#5:2', 'G5:2 -:2 G5:2 -:2',
      'G5:1 F5:1 D#5:1 D5:1 C5:1 B4:1 G4:2',
    ],
    bass: ['0:1 0:1 3:1 0:1 0:1 0:1 3:1 0:1'],
    harm: ['0:1 1:1 2:1 1:1 0:1 1:1 2:1 1:1'],
    drums: ['k.h.s.h.', 'k.hks.h.', 'k.h.s.h.', 'kkh.s.ss'],
  },
  dirge: {
    bpm: 56,
    chords: 'Dm Bb Gm A Dm F Gm Dm',
    lead: ['A4:6 -:2', 'F4:4 D4:4', 'G4:6 A#4:2', 'A4:8', 'D5:4 C5:4', 'A4:6 -:2', 'A#4:2 A4:2 G4:4', 'D4:8'],
    bass: ['0:8'],
    harm: ['-:2 1:6', '-:4 2:4'],
    drums: ['k.......', '........'],
  },
  victory: {
    bpm: 108,
    loopFrom: 4,
    chords: 'C F G C C F Am G F C Dm G',
    lead: [
      'G4:1 C5:1 E5:1 G5:3 E5:1 G5:1', 'A5:3 G5:1 F5:2 A5:2', 'G5:2 D5:2 B5:3 A5:1', 'C6:6 -:2',
      'E5:6 G5:2', 'A5:4 F5:4', 'E5:4 C5:4', 'D5:6 -:2', 'C5:4 A4:4', 'E5:6 D5:2', 'F5:4 A4:4', 'B4:4 D5:4',
    ],
    bass: ['0:2 0:2 2:2 2:2', '0:2 0:2 2:2 2:2', '0:2 0:2 2:2 2:2', '0:2 2:2 0:4',
      '0:4 2:4', '0:4 2:4', '0:4 2:4', '0:4 2:4', '0:4 2:4', '0:4 2:4', '0:4 2:4', '0:4 2:4'],
    harm: ['c:1 c:1 c:2 -:2 c:2', 'c:1 c:1 c:2 -:2 c:2', 'c:1 c:1 c:2 -:2 c:2', 'c:8',
      '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2',
      '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2', '0:2 1:2 2:2 1:2'],
    drums: ['k.hhs.hh', 'k.hhs.hh', 'k.hhs.hh', 'k...ssss',
      'k...h...', 'k...h...', 'k...h...', 'k...h...', 'k...h...', 'k...h...', 'k...h...', 'k...h.h.'],
  },
  dark: {
    bpm: 50,
    chords: 'Ddim Ddim Ddim Ddim Ddim Ddim Ddim Ddim',
    lead: ['-:4 D4:4', 'G#4:8', '-:2 G4:2 D#4:4', '-:8', 'D4:2 A4:2 A#4:4', '-:8', 'G#4:4 G4:4', 'C#5:8'],
    bass: ['0:8'],
    harm: ['-:8', '-:8', '-:4 2:4', '-:8'],
    drums: ['k.......', '........', '........', '........'],
  },
};

const NAMES: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10,
  Bb: 10, B: 11,
};
const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7, 12], m: [0, 3, 7, 12], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11], m6: [0, 3, 7, 9], dim: [0, 3, 6, 12],
};

function noteNumber(name: string): number {
  const m = /^([A-G][#b]?)(\d)$/.exec(name);
  return m ? 12 * (Number(m[2]) + 1) + (NAMES[m[1] ?? 'C'] ?? 0) : 60;
}

function chord(name: string, octave: number): number[] {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const root = 12 * (octave + 1) + (NAMES[m?.[1] ?? 'C'] ?? 0);
  return (QUALITIES[m?.[2] ?? ''] ?? [0, 4, 7, 12]).map((i) => root + i);
}

/** Writes one bar of tokens into `out`; returns how many steps the bar filled. */
function bar(out: (Note | undefined)[], at: number, text: string, pitch: (token: string) => number[]): number {
  let used = 0;
  for (const token of text.split(' ')) {
    const [name = '-', length = '1'] = token.split(':');
    const len = Number(length);
    if (name !== '-') out[at + used] = { len, midi: pitch(name) };
    used += len;
  }
  return used;
}

/** Bars whose written length is not 8 steps (empty when the data is sound). */
export const badBars: string[] = [];

function compile(id: string, s: SongSpec): Song {
  const chords = s.chords.split(' ');
  const steps = s.lead.length * 8;
  const song: Song = {
    step: 30 / s.bpm, swing: s.swing ?? 0, steps, loopStart: (s.loopFrom ?? 0) * 8,
    lead: new Array<Note | undefined>(steps), bass: new Array<Note | undefined>(steps),
    harm: new Array<Note | undefined>(steps), drums: '', root: chord(chords[0] ?? 'C', 2)[0] ?? 36,
  };
  if (chords.length !== s.lead.length) badBars.push(`${id}: ${chords.length} chords, ${s.lead.length} bars`);
  s.lead.forEach((text, i) => {
    const name = chords[i] ?? 'C';
    const low = chord(name, 2);
    const mid = chord(name, 3);
    const lengths = [
      bar(song.lead, i * 8, text, (t) => [noteNumber(t)]),
      bar(song.bass, i * 8, s.bass[i % s.bass.length] ?? '-:8', (t) => [low[Number(t)] ?? 36]),
      bar(song.harm, i * 8, s.harm[i % s.harm.length] ?? '-:8', (t) => (t === 'c' ? mid.slice(1) : [mid[Number(t)] ?? 48])),
    ];
    const drums = s.drums[i % s.drums.length] ?? '........';
    song.drums += drums;
    if (lengths.some((n) => n !== 8) || drums.length !== 8) badBars.push(`${id}: bar ${i + 1} (${lengths.join('/')})`);
  });
  return song;
}

export const SONGS = Object.fromEntries(
  Object.entries(SPECS).map(([id, spec]) => [id, compile(id, spec)]),
) as Record<MusicId, Song>;
