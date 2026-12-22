// The two sound sources everything is made of: an enveloped oscillator and an enveloped burst of filtered noise.

export interface ToneOptions {
  wave: OscillatorType;
  freq: number;
  /** Frequency to glide to by the end. */
  to?: number;
  dur: number;
  gain: number;
  attack?: number;
  /** true: die away from the start (a pluck or a bell). false: hold, then release. */
  decay?: boolean;
  detune?: number;
  /** Pitch wobble: rate in Hz, depth in Hz. */
  wobble?: [number, number];
}

export interface NoiseOptions {
  dur: number;
  gain: number;
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
  attack?: number;
}

export interface Synth {
  readonly ctx: AudioContext;
  tone(dest: AudioNode, at: number, o: ToneOptions): void;
  noise(dest: AudioNode, at: number, o: NoiseOptions): void;
  /** Sources that have been started and have not yet reached their stop time. */
  live(): number;
  forget(): void;
}

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export function createSynth(ctx: AudioContext, onStart: () => void): Synth {
  let ends: number[] = [];
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function envelope(at: number, dur: number, gain: number, attack: number, decay: boolean): GainNode {
    const g = ctx.createGain();
    const a = Math.min(attack, dur / 2);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + a);
    if (!decay) g.gain.setValueAtTime(gain * 0.8, at + Math.max(a, dur * 0.7));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    return g;
  }

  function run(source: AudioScheduledSourceNode, at: number, end: number, nodes: AudioNode[], offset?: number): void {
    source.onended = () => { source.disconnect(); for (const n of nodes) n.disconnect(); };
    if (offset === undefined) source.start(at);
    else (source as AudioBufferSourceNode).start(at, offset);
    source.stop(end);
    ends.push(end);
    onStart();
  }

  function prune(): void {
    const now = ctx.currentTime;
    ends = ends.filter((end) => end > now);
  }

  return {
    ctx,
    tone(dest, at, o) {
      const osc = ctx.createOscillator();
      const end = at + o.dur + 0.02;
      osc.type = o.wave;
      osc.frequency.setValueAtTime(o.freq, at);
      if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
      if (o.detune) osc.detune.setValueAtTime(o.detune, at);
      const env = envelope(at, o.dur, o.gain, o.attack ?? 0.008, o.decay ?? false);
      osc.connect(env);
      env.connect(dest);
      const nodes: AudioNode[] = [env];
      if (o.wobble) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = o.wobble[0];
        depth.gain.value = o.wobble[1];
        lfo.connect(depth);
        depth.connect(osc.frequency);
        run(lfo, at, end, [depth]);
      }
      run(osc, at, end, nodes);
    },
    noise(dest, at, o) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = o.filter;
      filter.frequency.setValueAtTime(o.freq, at);
      if (o.to !== undefined) filter.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
      filter.Q.value = o.q ?? 0.7;
      const env = envelope(at, o.dur, o.gain, o.attack ?? 0.002, true);
      source.connect(filter);
      filter.connect(env);
      env.connect(dest);
      run(source, at, at + o.dur + 0.02, [filter, env], Math.random() * 0.9);
    },
    live() { prune(); return ends.length; },
    forget() { ends = []; },
  };
}
