// The songbook: our own chiptune arrangements of public-domain tunes, written as text.
// A lead is a list of `note[:beats]` tokens (`r` is a rest, `|` is decoration); chords are one per bar, or
// two as `X/Y`. Everything is compiled to a sixteenth-note grid that the synth walks.
// Pure data and pure functions: no audio API in this file, so the tests can check every song.

export interface SongDef {
  /** Where the tune comes from, for the credits. */
  from: string;
  bpm: number;
  /** Beats per bar. */
  beats: number;
  lead: string;
  /** Optional second voice, played quieter. */
  lead2?: string;
  chords: string;
  loop?: boolean;
  /** Octaves to shift the lead. */
  oct?: number;
}

export interface Chord { root: number; minor: boolean }
export type Hit = readonly [midi: number, beats: number];
export interface Seq {
  bpm: number; beats: number; loop: boolean;
  /** Total sixteenth steps. */
  steps: number;
  lead: Hit[][]; lead2: Hit[][];
  /** Two chords per bar (first half, second half). */
  chords: Chord[];
}

const SEMI: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export function midi(note: string): number {
  const m = /^([a-g])(#|b)?(-?\d)$/.exec(note.toLowerCase());
  if (!m) throw new Error(`bad note "${note}"`);
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const freq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function chord(sym: string): Chord {
  const m = /^([A-G])(#|b)?(m)?/.exec(sym);
  if (!m) throw new Error(`bad chord "${sym}"`);
  return { root: SEMI[m[1]!.toLowerCase()]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), minor: !!m[3] };
}

/** Parse a lead into [startBeat, midi, beats] and its total length in beats. */
export function parseLead(src: string, oct = 0): { notes: Array<[number, number, number]>; beats: number } {
  const notes: Array<[number, number, number]> = [];
  let t = 0;
  for (const tok of src.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const [n, l] = tok.split(':');
    const d = l === undefined ? 1 : Number(l);
    if (!(d > 0) || Math.abs(d * 4 - Math.round(d * 4)) > 1e-9) throw new Error(`bad length in "${tok}"`);
    if (n !== 'r') notes.push([t, midi(n!) + oct * 12, d]);
    t += d;
  }
  return { notes, beats: t };
}

export function compile(def: SongDef): Seq {
  const bars = def.chords.trim().split(/\s+/);
  const steps = bars.length * def.beats * 4;
  const grid = (src: string | undefined): Hit[][] => {
    const out: Hit[][] = Array.from({ length: steps }, () => []);
    if (!src) return out;
    const { notes, beats } = parseLead(src, def.oct ?? 0);
    if (Math.abs(beats - bars.length * def.beats) > 1e-9) throw new Error(`lead is ${beats} beats, chords cover ${bars.length * def.beats}`);
    for (const [t, m, d] of notes) out[Math.round(t * 4)]!.push([m, d]);
    return out;
  };
  const chords: Chord[] = [];
  for (const b of bars) { const [x, y] = b.split('/'); chords.push(chord(x!), chord(y ?? x!)); }
  return { bpm: def.bpm, beats: def.beats, loop: def.loop ?? true, steps, lead: grid(def.lead), lead2: grid(def.lead2), chords };
}

/** Mirror a diatonic C-major melody around a pivot note and drop it into C minor: carols from the other pole. */
export function mirrorMinor(src: string, pivot: string): string {
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  const NAMES = ['c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'ab', 'a', 'bb', 'b'];
  const deg = (m: number): number => { const i = MAJ.indexOf(((m % 12) + 12) % 12); if (i < 0) throw new Error('melody is not diatonic'); return Math.floor(m / 12) * 7 + i; };
  const pd = deg(midi(pivot));
  return src.split(/\s+/).filter(Boolean).map((tok) => {
    if (tok === '|') return tok;
    const [n, l] = tok.split(':');
    if (n === 'r') return tok;
    const d = 2 * pd - deg(midi(n!)), m = Math.floor(d / 7) * 12 + MIN[((d % 7) + 7) % 7]!;
    return NAMES[m % 12]! + (Math.floor(m / 12) - 1) + (l === undefined ? '' : ':' + l);
  }).join(' ');
}

const JINGLE_VERSE = `g4 e5 d5 c5 | g4:3 g4:.5 g4:.5 | g4 e5 d5 c5 | a4:4 | a4 f5 e5 d5 | b4:4 | g5 g5 f5 d5 | e5:4 |
  g4 e5 d5 c5 | g4:4 | g4 e5 d5 c5 | a4:3 a4 | a4 f5 e5 d5 | g5 g5 g5 g5 | a5 g5 f5 d5 | c5:2 g5:2`;
const JINGLE_CHORUS = `e5 e5 e5:2 | e5 e5 e5:2 | e5 g5 c5:1.5 d5:.5 | e5:4 | f5 f5 f5:1.5 f5:.5 | f5 e5 e5 e5:.5 e5:.5 | e5 d5 d5 e5 | d5:2 g5:2 |
  e5 e5 e5:2 | e5 e5 e5:2 | e5 g5 c5:1.5 d5:.5 | e5:4 | f5 f5 f5:1.5 f5:.5 | f5 e5 e5 e5:.5 e5:.5 | g5 g5 f5 d5 | c5:4`;
const BELLS = 'bb4 a4:.5 bb4:.5 g4 ';

export const SONGS: Record<string, SongDef> = {
  title: {
    from: 'Deck the Halls (Welsh traditional)', bpm: 132, beats: 4,
    lead: `g5:1.5 f5:.5 e5 d5 | c5 d5 e5 c5 | d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 | c5 b4 c5:2 |
      g5:1.5 f5:.5 e5 d5 | c5 d5 e5 c5 | d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 | c5 b4 c5:2 |
      d5:1.5 e5:.5 f5 d5 | e5:1.5 f5:.5 g5 d5 | e5:.5 f#5:.5 g5 a5:.5 b5:.5 c6 | b5 a5 g5:2 |
      g5:1.5 f5:.5 e5 d5 | c5 d5 e5 c5 | a5:.5 a5:.5 a5:.5 a5:.5 g5:1.5 f5:.5 | e5 d5 c5:2`,
    chords: 'C C G/C G/C C C G/C G/C G C Am/D G C C F/C G/C',
  },
  jingle: {
    from: 'Jingle Bells (J. L. Pierpont, 1857)', bpm: 150, beats: 4,
    lead: JINGLE_VERSE + ' | ' + JINGLE_CHORUS,
    chords: 'C C C F Dm G G C C C C F Dm C G C  C C C C F C D G C C C C F C G C',
  },
  elgnij: {
    from: 'Jingle Bells, mirrored and in the minor', bpm: 104, beats: 4,
    lead: mirrorMinor(JINGLE_CHORUS, 'e5'),
    chords: 'Cm Cm Cm Cm Cm Cm G G Cm Cm Cm Cm Cm Cm G Cm',
  },
  sugarplum: {
    from: 'after Dance of the Sugar Plum Fairy (Tchaikovsky, 1892)', bpm: 100, beats: 2,
    lead: `g5:.5 e5:.5 g5:.5 f#5:.5 | d#5 e5 | d5:.25 d5:.25 d5:.5 c#5:.25 c#5:.25 c#5:.5 | c5:.25 c5:.25 c5:.5 b4:.25 b4:.25 b4:.5 |
      e5:.5 c5:.5 e5:.5 b4:.5 | a4:.5 f#4:.5 b4 | g5:.5 e5:.5 g5:.5 f#5:.5 | d#5 e5 |
      d5:.25 d5:.25 d5:.5 c#5:.25 c#5:.25 c#5:.5 | c5:.25 c5:.25 c5:.5 b4:.25 b4:.25 b4:.5 | a4:.5 c5:.5 b4:.5 d#5:.5 | e5:2`,
    chords: 'Em Em B B Am B Em Em B B B Em',
  },
  godrest: {
    from: 'God Rest Ye Merry, Gentlemen (English traditional)', bpm: 126, beats: 4, oct: 1,
    lead: `r:3 e4 | e4 b4 b4 a4 | g4 f#4 e4 d4 | e4 f#4 g4 a4 | b4:3 e4 | e4 b4 b4 a4 | g4 f#4 e4 d4 | e4 f#4 g4 a4 | b4:3 b4 |
      c5 a4 b4 c5 | d5 e5 b4 a4 | g4 e4 f#4 g4 | a4:2 g4 a4 | b4:2 c5 b4 | b4 a4 g4 f#4 | e4:2 g4:.5 f#4:.5 e4 | a4:2 g4 a4 |
      b4 c5 d5 e5 | b4 a4 g4 f#4 | e4:4`,
    chords: 'Em Em Em Em B Em Em Em B Am G Em D Em B Em D G B Em',
  },
  mountainking: {
    from: 'In the Hall of the Mountain King (Grieg, 1875)', bpm: 132, beats: 4, oct: 1,
    lead: `b3:.5 c#4:.5 d4:.5 e4:.5 f#4:.5 d4:.5 f#4 | f4:.5 c#4:.5 f4 e4:.5 c4:.5 e4 | b3:.5 c#4:.5 d4:.5 e4:.5 f#4:.5 d4:.5 f#4:.5 b4:.5 | a4:.5 f#4:.5 d4:.5 f#4:.5 a4:2 |
      f#4:.5 g#4:.5 a#4:.5 b4:.5 c#5:.5 a#4:.5 c#5 | d5:.5 a#4:.5 d5 c#5:.5 a#4:.5 c#5 | f#4:.5 g#4:.5 a#4:.5 b4:.5 c#5:.5 a#4:.5 c#5 | d5:.5 a#4:.5 d5 c#5:2 |
      b3:.5 c#4:.5 d4:.5 e4:.5 f#4:.5 d4:.5 f#4 | f4:.5 c#4:.5 f4 e4:.5 c4:.5 e4 | b3:.5 c#4:.5 d4:.5 e4:.5 f#4:.5 d4:.5 f#4:.5 b4:.5 | a4:.5 f#4:.5 d4:.5 f#4:.5 a4:2`,
    chords: 'Bm Bm Bm D F# F# F# F# Bm Bm Bm D',
  },
  bells: {
    from: 'Shchedryk / Carol of the Bells (Leontovych, 1916)', bpm: 176, beats: 3,
    lead: BELLS.repeat(4) + 'd5 c5:.5 d5:.5 bb4 '.repeat(4)
      + `g5 g5:.5 g5:.5 f5:.5 eb5:.5 | d5 d5:.5 d5:.5 c5:.5 bb4:.5 | c5 c5:.5 c5:.5 d5:.5 c5:.5 | g4 g4:.5 g4:.5 g4 |
      d4:.5 e4:.5 f#4:.5 g4:.5 a4:.5 bb4:.5 | c5:.5 d5:.5 c5 bb4 | d4:.5 e4:.5 f#4:.5 g4:.5 a4:.5 bb4:.5 | c5:.5 d5:.5 c5 bb4`,
    lead2: 'r:12 ' + 'bb3 a3:.5 bb3:.5 g3 '.repeat(12),
    chords: 'Gm Gm Gm Gm Gm F Eb D Gm Bb Cm Gm D D D D',
  },
  victory: {
    from: 'Joy to the World (Mason, 1839)', bpm: 116, beats: 4,
    lead: `c6 b5:.75 a5:.25 g5:1.5 f5:.5 | e5 d5 c5:1.5 g5:.5 | a5:1.5 a5:.5 b5:1.5 b5:.5 | c6:3 r |
      c6:.5 c6:.5 b5:.5 a5:.5 g5:.5 g5:.75 f5:.25 e5:.5 | c6:.5 c6:.5 b5:.5 a5:.5 g5:.5 g5:.75 f5:.25 e5:.5 |
      e5:.5 e5:.5 e5:.5 e5:.5 e5:.25 f5:.25 g5:1.5 | f5:.25 e5:.25 d5:.5 d5:.5 d5:.5 d5:.25 e5:.25 f5:1.5 |
      e5:.25 d5:.25 c5:.5 c6 a5:.5 g5:.75 f5:.25 e5:.5 | f5:.5 e5 d5 c5:1.5`,
    chords: 'C G/C F/G C C C C G C G/C',
  },
  gameover: {
    from: 'Silent Night (Gruber, 1818)', bpm: 80, beats: 3, loop: false,
    lead: 'g4:1.5 a4:.5 g4 | e4:3 | g4:1.5 a4:.5 g4 | e4:3 | d5:2 d5 | b4:3',
    chords: 'C C C C G G',
  },
};
