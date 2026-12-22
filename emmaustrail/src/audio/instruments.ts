// How each era plays the same notes.
import type { EraId } from '../core/types.ts';
import { hz } from './synth.ts';
import type { Synth } from './synth.ts';

export type Part = 'lead' | 'harm' | 'bass';

/** Per-era shaping of the whole music track: low-pass cutoff and how far the level ducks on each beat. */
export const ERA_MIX: Record<EraId, { cutoff: number; pump: number }> = {
  classic: { cutoff: 9000, pump: 0 },
  victorian: { cutoff: 12000, pump: 0 },
  modern: { cutoff: 1900, pump: 0.4 },
  ancient: { cutoff: 5000, pump: 0 },
};

export function playNote(s: Synth, dest: AudioNode, era: EraId, part: Part, at: number, dur: number, midi: number): void {
  const freq = hz(midi);
  if (era === 'victorian') {
    // Plucked: fast decay, plus a slightly sharp octave.
    const ring = part === 'bass' ? Math.min(dur + 0.2, 1.1) : Math.min(dur + 0.3, 1.4);
    const gain = part === 'lead' ? 0.2 : part === 'harm' ? 0.07 : 0.24;
    s.tone(dest, at, { wave: part === 'harm' ? 'sawtooth' : 'triangle', freq, dur: ring, gain, attack: 0.003, decay: true });
    s.tone(dest, at, {
      wave: part === 'lead' ? 'square' : 'sine', freq: freq * 2, detune: 9, dur: ring * 0.55,
      gain: gain * (part === 'lead' ? 0.16 : 0.3), attack: 0.002, decay: true,
    });
  } else if (era === 'modern') {
    const gain = part === 'lead' ? 0.1 : part === 'harm' ? 0.045 : 0.15;
    s.tone(dest, at, { wave: 'sawtooth', freq, dur: dur * 0.95, gain, attack: 0.012 });
    if (part === 'lead') s.tone(dest, at, { wave: 'sawtooth', freq, detune: -11, dur: dur * 0.95, gain: gain * 0.5 });
  } else if (era === 'ancient') {
    // Hollow and breathy, with a slow onset.
    const gain = part === 'lead' ? 0.2 : part === 'harm' ? 0.06 : 0.2;
    s.tone(dest, at, {
      wave: part === 'bass' ? 'triangle' : 'sine', freq, dur, gain, attack: 0.05,
      ...(part === 'lead' && dur > 0.4 ? { wobble: [5, freq * 0.006] as [number, number] } : {}),
    });
    if (part === 'lead') {
      s.tone(dest, at, { wave: 'sine', freq: freq * 3, dur: dur * 0.8, gain: gain * 0.07, attack: 0.08 });
      s.noise(dest, at, { dur: 0.09, gain: 0.05, filter: 'bandpass', freq: freq * 2, q: 4, attack: 0.02 });
    }
  } else {
    const gain = part === 'lead' ? 0.09 : part === 'harm' ? 0.038 : 0.22;
    s.tone(dest, at, { wave: part === 'bass' ? 'triangle' : 'square', freq, dur: dur * 0.92, gain });
  }
}

export function playDrum(s: Synth, dest: AudioNode, era: EraId, kind: string, at: number): void {
  if (kind !== 'k' && kind !== 's' && kind !== 'h') return;
  if (era === 'ancient') {
    // Frame drum: a soft skin thump, a dry slap, a brushed rim.
    if (kind === 'k') s.tone(dest, at, { wave: 'sine', freq: 120, to: 70, dur: 0.28, gain: 0.22, decay: true });
    s.noise(dest, at, {
      dur: kind === 'h' ? 0.05 : 0.14, gain: kind === 's' ? 0.09 : 0.05, filter: 'bandpass',
      freq: kind === 'k' ? 250 : kind === 's' ? 800 : 2500, q: 1.5,
    });
    return;
  }
  const soft = era === 'victorian' ? 0.55 : 1;
  if (kind === 'k') s.tone(dest, at, { wave: 'sine', freq: 140, to: 45, dur: 0.14, gain: 0.26 * soft, decay: true });
  else if (kind === 's') s.noise(dest, at, { dur: 0.11, gain: 0.1 * soft, filter: 'bandpass', freq: 1800 });
  else s.noise(dest, at, { dur: 0.035, gain: 0.05 * soft, filter: 'highpass', freq: 7000 });
}
