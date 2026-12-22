// The nineteen effects. Each draws into `dest` starting at `t`.
import type { SfxId } from '../core/types.ts';
import { hz } from './synth.ts';
import type { Synth, ToneOptions } from './synth.ts';

type Draw = (s: Synth, dest: AudioNode, t: number) => void;

/** A run of MIDI notes, `gap` seconds apart. */
function run(s: Synth, dest: AudioNode, t: number, notes: number[], gap: number,
  o: Omit<ToneOptions, 'freq'>): void {
  notes.forEach((n, i) => s.tone(dest, t + i * gap, { ...o, freq: hz(n) }));
}

export const SFX: Record<SfxId, Draw> = {
  select: (s, d, t) => s.tone(d, t, { wave: 'triangle', freq: 1250, to: 900, dur: 0.045, gain: 0.16, decay: true }),
  confirm: (s, d, t) => run(s, d, t, [72, 79], 0.08, { wave: 'square', dur: 0.12, gain: 0.12 }),
  deny: (s, d, t) => {
    s.tone(d, t, { wave: 'sawtooth', freq: 110, dur: 0.24, gain: 0.16 });
    s.tone(d, t, { wave: 'square', freq: 116, dur: 0.24, gain: 0.08 });
  },
  step: (s, d, t) => {
    s.noise(d, t, { dur: 0.06, gain: 0.07, filter: 'lowpass', freq: 380 });
    s.tone(d, t, { wave: 'sine', freq: 90, to: 55, dur: 0.06, gain: 0.07, decay: true });
  },
  coin: (s, d, t) => {
    s.tone(d, t, { wave: 'square', freq: hz(83), dur: 0.07, gain: 0.1 });
    s.tone(d, t + 0.065, { wave: 'square', freq: hz(88), dur: 0.28, gain: 0.11, decay: true });
  },
  spend: (s, d, t) => run(s, d, t, [88, 84, 81, 76], 0.07, { wave: 'triangle', dur: 0.11, gain: 0.17, decay: true }),
  hurt: (s, d, t) => {
    s.tone(d, t, { wave: 'square', freq: 320, to: 80, dur: 0.22, gain: 0.16 });
    s.noise(d, t, { dur: 0.12, gain: 0.16, filter: 'lowpass', freq: 1400 });
  },
  sick: (s, d, t) => s.tone(d, t, {
    wave: 'triangle', freq: 260, to: 180, dur: 0.55, gain: 0.24, attack: 0.05, wobble: [9, 38],
  }),
  cure: (s, d, t) => run(s, d, t, [72, 76, 79, 84, 88], 0.07, { wave: 'sine', dur: 0.2, gain: 0.18, decay: true }),
  death: (s, d, t) => {
    run(s, d, t, [69, 65, 64], 0.3, { wave: 'triangle', dur: 0.36, gain: 0.22 });
    s.tone(d, t + 0.9, { wave: 'triangle', freq: hz(57), to: hz(56), dur: 0.58, gain: 0.24 });
    s.tone(d, t + 0.9, { wave: 'sine', freq: hz(45), dur: 0.58, gain: 0.18 });
  },
  arrive: (s, d, t) => {
    run(s, d, t, [67, 72, 76], 0.09, { wave: 'square', dur: 0.09, gain: 0.11 });
    for (const n of [72, 76, 79]) s.tone(d, t + 0.29, { wave: 'square', freq: hz(n), dur: 0.29, gain: 0.07 });
  },
  book: (s, d, t) => {
    // Desk bell: inharmonic partials.
    [[1, 0.2], [2.76, 0.09], [5.4, 0.04]].forEach(([ratio = 1, gain = 0.1]) =>
      s.tone(d, t, { wave: 'sine', freq: 1180 * ratio, dur: 0.58 / Math.sqrt(ratio), gain, attack: 0.002, decay: true }));
  },
  boss: (s, d, t) => {
    for (const n of [38, 44, 50]) s.tone(d, t, { wave: 'sawtooth', freq: hz(n), to: hz(n - 1), dur: 0.55, gain: 0.13 });
    s.noise(d, t, { dur: 0.3, gain: 0.2, filter: 'lowpass', freq: 900, to: 120 });
  },
  hit: (s, d, t) => {
    s.noise(d, t, { dur: 0.09, gain: 0.28, filter: 'bandpass', freq: 1500 });
    s.tone(d, t, { wave: 'square', freq: 220, to: 60, dur: 0.13, gain: 0.18, decay: true });
  },
  miss: (s, d, t) => s.noise(d, t, {
    dur: 0.25, gain: 0.2, filter: 'bandpass', freq: 500, to: 3200, q: 3, attack: 0.09,
  }),
  win: (s, d, t) => {
    run(s, d, t, [72, 76, 79, 84], 0.12, { wave: 'square', dur: 0.14, gain: 0.11 });
    run(s, d, t + 0.52, [79], 0, { wave: 'square', dur: 0.13, gain: 0.1 });
    for (const n of [76, 79, 84]) s.tone(d, t + 0.68, { wave: 'square', freq: hz(n), dur: 0.72, gain: 0.07 });
    s.tone(d, t + 0.68, { wave: 'triangle', freq: hz(48), dur: 0.72, gain: 0.2 });
  },
  lose: (s, d, t) => {
    run(s, d, t, [67, 66, 65], 0.25, { wave: 'sawtooth', dur: 0.22, gain: 0.11 });
    s.tone(d, t + 0.75, { wave: 'sawtooth', freq: hz(64), to: hz(52), dur: 0.7, gain: 0.12 });
  },
  type: (s, d, t) => s.noise(d, t, { dur: 0.018, gain: 0.035, filter: 'bandpass', freq: 3200, q: 2 }),
  alert: (s, d, t) => run(s, d, t, [81, 76, 81], 0.13, { wave: 'square', dur: 0.1, gain: 0.12 }),
};
