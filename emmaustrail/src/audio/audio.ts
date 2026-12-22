// All of the game's sound, synthesised with the Web Audio API. Nothing is loaded.
import type { AudioApi, EraId, MusicId, SfxId } from '../core/types.ts';
import { ERA_MIX, playDrum, playNote } from './instruments.ts';
import type { Part } from './instruments.ts';
import { SFX } from './sfx.ts';
import { SONGS } from './songs.ts';
import type { Song } from './songs.ts';
import { createSynth, hz } from './synth.ts';
import type { Synth } from './synth.ts';

const MASTER = 0.6;
const MUSIC = 0.34;
const EFFECTS = 0.8;
const FADE = 0.5;
const LOOKAHEAD = 0.12;
const TICK_MS = 25;
/** No new effect starts while this many sources (music included) are pending. */
const MAX_LIVE = 40;
/** Minimum seconds between two plays of the same effect. */
const GAP: Partial<Record<SfxId, number>> = { type: 0.055, step: 0.11 };
const DEFAULT_GAP = 0.07;
const PARTS: Part[] = ['lead', 'harm', 'bass'];

/** Not part of AudioApi: used by the preview page. */
export interface AudioDebug {
  /** Oscillators and buffer sources started so far. */
  starts: number;
  errors: string[];
  state(): string;
  /** Clears the voice cap and the repeat limiter. */
  reset(): void;
}

interface Track {
  song: Song;
  /** Notes go in here; then pump, low-pass, fade, music bus. */
  input: GainNode;
  filter: BiquadFilterNode;
  fade: GainNode;
  step: number;
  time: number;
  drone: { osc: OscillatorNode[]; gain: GainNode } | null;
}

interface Rig {
  ctx: AudioContext;
  synth: Synth;
  master: GainNode;
  music: GainNode;
  effects: GainNode;
}

export function createAudio(): AudioApi {
  let rig: Rig | null = null;
  let track: Track | null = null;
  let wanted: MusicId | null = null;
  let era: EraId = 'classic';
  let muted = false;
  const lastPlayed = new Map<SfxId, number>();
  const debug: AudioDebug = {
    starts: 0,
    errors: [],
    state: () => rig?.ctx.state ?? 'none',
    reset() { lastPlayed.clear(); rig?.synth.forget(); },
  };

  /** Sound must never take the game down. */
  function safely(fn: () => void): void {
    try {
      fn();
    } catch (error) {
      if (debug.errors.length < 20) debug.errors.push(String(error));
    }
  }

  const hidden = (): boolean => typeof document !== 'undefined' && document.hidden;

  function follow(): void {
    if (!rig) return;
    const action = hidden() ? rig.ctx.suspend() : rig.ctx.resume();
    action.catch(() => {});
  }

  function build(): Rig | null {
    const scope = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Context = scope.AudioContext ?? scope.webkitAudioContext;
    if (!Context) return null;
    const ctx = new Context();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    const master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER;
    master.connect(limiter);
    const music = ctx.createGain();
    music.gain.value = MUSIC;
    music.connect(master);
    const effects = ctx.createGain();
    effects.gain.value = EFFECTS;
    effects.connect(master);
    return { ctx, master, music, effects, synth: createSynth(ctx, () => { debug.starts++; }) };
  }

  function stopDrone(t: Track, at: number): void {
    if (!t.drone) return;
    const { osc, gain } = t.drone;
    gain.gain.setTargetAtTime(0, at, 0.1);
    for (const o of osc) o.stop(at + 0.6);
    t.drone = null;
  }

  /** Applies the current era's filter and drone to a track. */
  function dress(r: Rig, t: Track): void {
    const now = r.ctx.currentTime;
    t.filter.frequency.setTargetAtTime(ERA_MIX[era].cutoff, now, 0.05);
    t.input.gain.cancelScheduledValues(now);
    t.input.gain.setValueAtTime(1, now);
    if (era !== 'ancient') { stopDrone(t, now); return; }
    if (t.drone) return;
    const gain = r.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(0.07, now, 0.3);
    gain.connect(t.filter);
    // Root and fifth, an octave above the written bass so small speakers can carry it.
    const osc = [t.song.root + 12, t.song.root + 19].map((midi) => {
      const o = r.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz(midi);
      o.connect(gain);
      o.start(now);
      debug.starts++;
      return o;
    });
    t.drone = { osc, gain };
  }

  function change(r: Rig): void {
    const now = r.ctx.currentTime;
    const old = track;
    if (old) {
      track = null;
      old.fade.gain.cancelScheduledValues(now);
      old.fade.gain.setValueAtTime(old.fade.gain.value, now);
      old.fade.gain.linearRampToValueAtTime(0, now + FADE);
      stopDrone(old, now + FADE);
      setTimeout(() => safely(() => old.fade.disconnect()), (FADE + LOOKAHEAD) * 1000 + 100);
    }
    const song = wanted ? SONGS[wanted] : undefined;
    if (!song) return;
    const input = r.ctx.createGain();
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = ERA_MIX[era].cutoff;
    const fade = r.ctx.createGain();
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + FADE);
    input.connect(filter);
    filter.connect(fade);
    fade.connect(r.music);
    track = { song, input, filter, fade, step: 0, time: now + 0.05, drone: null };
    dress(r, track);
  }

  function schedule(r: Rig, t: Track): void {
    const now = r.ctx.currentTime;
    // After a stall (throttled timer) skip ahead; never play the backlog in a burst.
    if (t.time < now) t.time = now + 0.02;
    const { song } = t;
    while (t.time < now + LOOKAHEAD) {
      const i = t.step;
      const at = t.time + (i % 2 ? song.swing * song.step : 0);
      const { pump } = ERA_MIX[era];
      if (pump && i % 2 === 0) {
        t.input.gain.setValueAtTime(1 - pump, t.time);
        t.input.gain.linearRampToValueAtTime(1, t.time + song.step * 1.6);
      }
      for (const part of PARTS) {
        const note = song[part][i];
        if (!note) continue;
        for (const midi of note.midi) playNote(r.synth, t.input, era, part, at, note.len * song.step, midi);
      }
      playDrum(r.synth, t.input, era, song.drums[i] ?? '.', at);
      t.time += song.step;
      t.step = i + 1 >= song.steps ? song.loopStart : i + 1;
    }
  }

  const api: AudioApi & { debug: AudioDebug } = {
    debug,
    unlock() {
      safely(() => {
        if (!rig) {
          rig = build();
          if (!rig) return;
          if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => safely(follow));
          const r = rig;
          setInterval(() => safely(() => { if (track && !hidden()) schedule(r, track); }), TICK_MS);
          change(r);
        }
        follow();
      });
    },
    sfx(id) {
      safely(() => {
        if (!rig || muted || hidden()) return;
        const { ctx, synth, effects } = rig;
        const now = ctx.currentTime;
        const last = lastPlayed.get(id);
        if (last !== undefined && now - last < (GAP[id] ?? DEFAULT_GAP)) return;
        if (synth.live() >= MAX_LIVE) return;
        lastPlayed.set(id, now);
        SFX[id]?.(synth, effects, now + 0.005);
      });
    },
    music(id) {
      if (id === wanted) return;
      wanted = id;
      safely(() => { if (rig) change(rig); });
    },
    setEra(next) {
      if (next === era) return;
      era = next;
      safely(() => { if (rig && track) dress(rig, track); });
    },
    setMuted(next) {
      muted = next;
      safely(() => { rig?.master.gain.setTargetAtTime(next ? 0 : MASTER, rig.ctx.currentTime, 0.04); });
    },
    get muted() { return muted; },
  };
  return api;
}
