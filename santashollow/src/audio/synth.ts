// The sound chip. Everything is synthesised with WebAudio oscillators and one buffer of noise: no samples,
// no files. Sound effects are tiny voice lists; music is the songbook walked on a sixteenth-note grid, with
// a different band for each era (arcade pulse waves, a music box, a club, a flute by a fire).
import type { AudioSink } from '../game/types.ts';
import { SONGS, compile, freq, type Chord, type Seq } from './songs.ts';

type Wave = 'sq' | 'pulse' | 'saw' | 'tri' | 'sine' | 'noise';
/** One voice of an effect: wave, start Hz, end Hz, seconds, volume, delay. */
type V = readonly [wave: Wave, f0: number, f1: number, dur: number, vol: number, delay?: number];
interface ToneOpts { a?: number; hold?: number; lp?: number; vib?: number; det?: number; q?: number }

const up = (wave: Wave, notes: number[], step: number, dur: number, vol: number): V[] => notes.map((f, i) => [wave, f, f, dur, vol, i * step] as const);

export const SFX: Record<string, readonly V[]> = {
  shoot: [['pulse', 980, 260, 0.09, 0.2]],
  shoot2: [['sq', 320, 130, 0.12, 0.16]],
  hit: [['noise', 3200, 1200, 0.05, 0.22]],
  pop: [['sq', 540, 90, 0.11, 0.24], ['noise', 2200, 500, 0.08, 0.18]],
  boom: [['noise', 900, 70, 0.42, 0.5], ['sine', 130, 38, 0.36, 0.5]],
  clink: [['tri', 2700, 2500, 0.05, 0.2], ['tri', 4000, 3800, 0.07, 0.12, 0.02]],
  die: [['saw', 620, 48, 0.75, 0.34], ['noise', 2600, 90, 0.85, 0.42], ['sine', 200, 40, 0.6, 0.4, 0.05]],
  jingle: [...up('tri', [2093, 2637, 3136, 4186], 0.05, 0.55, 0.22), ['noise', 7000, 3500, 0.4, 0.14], ['noise', 900, 120, 0.5, 0.35]],
  catch: [['sq', 988, 988, 0.06, 0.2], ['sq', 1319, 1319, 0.13, 0.2, 0.06]],
  smash: [['noise', 5200, 1800, 0.26, 0.34], ['tri', 1900, 800, 0.1, 0.2]],
  power: up('pulse', [523, 659, 784, 1047], 0.065, 0.1, 0.2),
  extra: up('sq', [784, 988, 1175, 1568, 1175, 1568], 0.085, 0.13, 0.2),
  cookie: [['sq', 660, 880, 0.07, 0.18], ['sq', 880, 1175, 0.09, 0.18, 0.07]],
  shieldpop: [['noise', 4200, 700, 0.26, 0.3], ['sine', 900, 180, 0.26, 0.3]],
  deny: [['sq', 150, 110, 0.15, 0.22]],
  warn: [0, 0.42, 0.84, 1.26, 1.68, 2.1].flatMap((d) => [['saw', 392, 622, 0.34, 0.22, d], ['sq', 196, 311, 0.34, 0.12, d]] as V[]),
  bosshit: [['sq', 210, 120, 0.06, 0.2], ['noise', 1500, 600, 0.05, 0.16]],
  bossdie: [['noise', 1300, 55, 1.7, 0.55], ['sine', 170, 28, 1.5, 0.55], ['saw', 320, 40, 1.2, 0.26, 0.2],
    ['noise', 3200, 200, 0.5, 0.35, 0.55], ['noise', 3200, 200, 0.5, 0.35, 1.1], ['noise', 2400, 120, 0.7, 0.4, 1.7]],
  fanfare: [...up('pulse', [523, 659, 784, 1047, 784, 1047], 0.12, 0.2, 0.2), ...up('tri', [262, 330, 392, 523, 392, 523], 0.12, 0.2, 0.2), ['pulse', 1319, 1319, 0.5, 0.2, 0.72]],
  bah: [['saw', 190, 85, 0.32, 0.3], ['saw', 143, 66, 0.32, 0.26, 0.02]],
  nut: [['noise', 2600, 2000, 0.03, 0.26], ['sq', 1250, 600, 0.04, 0.16]],
  tick: [['sq', 1500, 1500, 0.02, 0.12]],
  chomp: [['sq', 310, 100, 0.06, 0.26], ['sq', 290, 90, 0.06, 0.26, 0.09]],
  boing: [['sine', 170, 540, 0.2, 0.3], ['tri', 340, 1080, 0.2, 0.1]],
  growl: [['saw', 92, 54, 0.6, 0.34], ['saw', 95, 57, 0.6, 0.26], ['noise', 300, 120, 0.6, 0.2]],
  bell: [['sine', 1568, 1568, 0.65, 0.26], ['sine', 3136, 3136, 0.4, 0.1], ['sine', 4704, 4704, 0.3, 0.05]],
  wisp: [['sine', 1200, 1850, 0.32, 0.13], ['sine', 1213, 1840, 0.32, 0.09]],
  whoosh: [['noise', 380, 3200, 0.3, 0.3]],
  slam: [['noise', 620, 55, 0.32, 0.6], ['sine', 95, 34, 0.32, 0.6]],
  thud: [['sine', 115, 48, 0.12, 0.36], ['noise', 520, 200, 0.06, 0.18]],
};

interface Playing { id: string; era: string; seq: Seq; step: number; time: number }

export class Synth implements AudioSink {
  private ctx: AudioContext | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private meter: AnalyserNode | null = null;
  private meterBuf: Float32Array<ArrayBuffer> | null = null;
  private pulse!: PeriodicWave;
  private vSfx = 1;
  private vMusic = 0.67;
  private want: { id: string; era: string } | null = null;
  private cur: Playing | null = null;
  private tempoK = 1;
  private paused = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly last = new Map<string, number>();
  private readonly seqs = new Map<string, Seq>();

  /** 'locked' until the first gesture, then the audio context's own state. */
  get state(): string { return this.ctx ? this.ctx.state : 'locked'; }

  /** Peak of what is going to the speakers right now, 0..1. For tests: proof that sound is being made. */
  level(): number {
    if (!this.meter || !this.meterBuf) return 0;
    this.meter.getFloatTimeDomainData(this.meterBuf);
    let peak = 0;
    for (const v of this.meterBuf) { const a = v < 0 ? -v : v; if (a > peak) peak = a; }
    return peak;
  }

  /** Create or wake the audio context. Browsers only allow this from inside a user gesture. */
  unlock(): void {
    if (!this.ctx) {
      const w = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const AC = w.AudioContext ?? w.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      const master = ctx.createDynamicsCompressor();
      master.threshold.value = -14; master.ratio.value = 6;
      master.connect(ctx.destination);
      this.meter = ctx.createAnalyser(); this.meter.fftSize = 2048;
      this.meterBuf = new Float32Array(this.meter.fftSize);
      master.connect(this.meter);
      this.sfxBus = ctx.createGain(); this.sfxBus.connect(master);
      this.musicBus = ctx.createGain(); this.musicBus.connect(master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // a 25% pulse: the thin, nasal square of old arcade boards
      const n = 24, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
      this.pulse = ctx.createPeriodicWave(re, im);
      this.applyVolume();
      this.timer = setInterval(() => this.tick(), 28);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.want && !this.cur) this.begin();
  }

  /** The page went to the background, or came back. */
  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend(); else void this.ctx.resume();
  }

  volume(sfx: number, music: number): void { this.vSfx = sfx; this.vMusic = music; this.applyVolume(); }

  private applyVolume(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.vSfx * 0.6, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.paused ? 0 : this.vMusic * 0.5, t, 0.03);
  }

  pause(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    this.applyVolume();
    if (!on && this.cur && this.ctx) this.cur.time = this.ctx.currentTime + 0.06;
  }

  tempo(k: number): void { this.tempoK = k < 0.5 ? 0.5 : k > 2 ? 2 : k; }

  music(song: string | null, era = 'classic'): void {
    if (!song || !SONGS[song]) { this.want = null; this.cur = null; this.tempoK = 1; return; }
    if (this.want && this.want.id === song && this.want.era === era && (this.cur || !this.ctx)) return;
    this.want = { id: song, era };
    this.tempoK = 1;
    this.cur = null;
    if (this.ctx) this.begin();
  }

  private begin(): void {
    const w = this.want, ctx = this.ctx;
    if (!w || !ctx) return;
    let seq = this.seqs.get(w.id);
    if (!seq) { seq = compile(SONGS[w.id]!); this.seqs.set(w.id, seq); }
    this.cur = { id: w.id, era: w.era, seq, step: 0, time: ctx.currentTime + 0.08 };
  }

  sfx(name: string, pitch = 1): void {
    const ctx = this.ctx, voices = SFX[name];
    if (!ctx || !voices || ctx.state !== 'running' || this.vSfx <= 0) return;
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < 0.04) return;
    this.last.set(name, now);
    for (const [wave, f0, f1, dur, vol, delay] of voices) {
      const k = wave === 'noise' ? 1 : pitch;
      this.tone(this.sfxBus, wave, f0 * k, f1 * k, now + (delay ?? 0), dur, vol);
    }
  }

  /** One enveloped oscillator or noise burst. */
  private tone(dest: AudioNode, wave: Wave, f0: number, f1: number, t: number, dur: number, vol: number, o: ToneOpts = {}): void {
    const ctx = this.ctx!, g = ctx.createGain(), a = Math.min(o.a ?? 0.004, dur * 0.5), hold = (o.hold ?? 0) * dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold > a) g.gain.setValueAtTime(vol, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let src: AudioScheduledSourceNode, out: AudioNode;
    if (wave === 'noise') {
      const b = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      b.buffer = this.noise; b.loop = true;
      f.type = 'bandpass'; f.Q.value = o.q ?? 0.8;
      f.frequency.setValueAtTime(Math.max(30, f0), t);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      b.connect(f); src = b; out = f;
      b.start(t, Math.random() * 0.7);
    } else {
      const osc = ctx.createOscillator();
      if (wave === 'pulse') osc.setPeriodicWave(this.pulse);
      else osc.type = wave === 'sq' ? 'square' : wave === 'saw' ? 'sawtooth' : wave === 'tri' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      if (o.det) osc.detune.value = o.det;
      if (o.vib) {
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = 5.5; lg.gain.value = f0 * o.vib;
        l.connect(lg); lg.connect(osc.frequency);
        l.start(t); l.stop(t + dur + 0.05);
      }
      src = osc; out = osc;
      if (o.lp) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.Q.value = o.q ?? 2;
        f.frequency.setValueAtTime(o.lp * 4, t);
        f.frequency.exponentialRampToValueAtTime(o.lp, t + dur * 0.6);
        osc.connect(f); out = f;
      }
      osc.start(t);
    }
    out.connect(g); g.connect(dest);
    src.stop(t + dur + 0.04);
  }

  // ------------------------------------------------------------------ sequencer
  private tick(): void {
    const ctx = this.ctx, c = this.cur;
    if (!ctx || !c || this.paused || ctx.state !== 'running' || this.vMusic <= 0) return;
    const now = ctx.currentTime;
    if (c.time < now - 0.25) c.time = now + 0.04; // the tab was asleep: do not replay the backlog
    while (this.cur === c && c.time < now + 0.14) {
      const spb = 60 / (c.seq.bpm * this.tempoK);
      this.step(c, c.time, spb);
      c.step++; c.time += spb / 4;
      if (c.step >= c.seq.steps) { if (c.seq.loop) c.step = 0; else this.cur = null; }
    }
  }

  private step(c: Playing, t: number, spb: number): void {
    const s = c.seq, perBar = s.beats * 4, inBar = c.step % perBar, bar = Math.floor(c.step / perBar);
    const ch = s.chords[bar * 2 + (inBar >= perBar / 2 ? 1 : 0)]!;
    for (const [m, d] of s.lead[c.step]!) this.lead(c.era, m, t, d * spb, 1);
    for (const [m, d] of s.lead2[c.step]!) this.lead(c.era, m, t, d * spb, 0.5);
    this.backing(c.era, ch, inBar, s.beats, t, spb);
  }

  private lead(era: string, m: number, t: number, dur: number, k: number): void {
    const f = freq(m), b = this.musicBus;
    switch (era) {
      case 'victorian': // a music box: a struck sine that rings, with a glint on top
        this.tone(b, 'sine', f, f, t, Math.min(1.6, dur * 1.7 + 0.2), 0.15 * k);
        this.tone(b, 'sine', f * 3, f * 3, t, 0.12, 0.035 * k);
        break;
      case 'modern': // two saws and a filter that closes
        this.tone(b, 'saw', f, f, t, dur * 0.95, 0.075 * k, { det: -9, lp: f * 2.5, hold: 0.5 });
        this.tone(b, 'saw', f, f, t, dur * 0.95, 0.075 * k, { det: 9, lp: f * 2.5, hold: 0.5 });
        break;
      case 'ancient': // a flute with breath in it
        this.tone(b, 'tri', f, f, t, dur * 1.05, 0.2 * k, { a: 0.045, hold: 0.75, vib: dur > 0.3 ? 0.006 : 0 });
        this.tone(b, 'noise', f * 2, f * 2, t, Math.min(0.25, dur), 0.02 * k, { a: 0.02, q: 3 });
        break;
      default:
        this.tone(b, 'pulse', f, f, t, dur * 0.92, 0.12 * k, { hold: 0.65 });
    }
  }

  private backing(era: string, ch: Chord, inBar: number, beats: number, t: number, spb: number): void {
    const b = this.musicBus, onBeat = inBar % 4 === 0, beat = inBar >> 2, on8 = inBar % 2 === 0;
    const root = 36 + ch.root, third = ch.minor ? 3 : 4, tones = [0, third, 7, 12];
    const kick = (v: number): void => { this.tone(b, 'sine', 150, 42, t, 0.14, v); };
    const snare = (v: number): void => { this.tone(b, 'noise', 1900, 900, t, 0.1, v); };
    const hat = (v: number): void => { this.tone(b, 'noise', 8000, 7000, t, 0.03, v, { q: 2 }); };
    switch (era) {
      case 'victorian':
        if (onBeat) {
          if (beat === 0) this.tone(b, 'tri', freq(root), freq(root), t, spb * 1.4, 0.2, { a: 0.02 });
          else { this.tone(b, 'sine', freq(root + 12 + third), freq(root + 12 + third), t, spb * 0.6, 0.06); this.tone(b, 'sine', freq(root + 19), freq(root + 19), t, spb * 0.6, 0.06); }
          this.tone(b, 'noise', 9000, 8000, t, 0.05, 0.02, { q: 4 }); // sleigh bells, far off
        }
        break;
      case 'modern':
        if (onBeat) { kick(0.5); if (beat % 2 === 1) snare(0.16); }
        else if (on8) { hat(0.07); this.tone(b, 'saw', freq(root - 12), freq(root - 12), t, spb * 0.45, 0.2, { lp: 300, hold: 0.4 }); }
        break;
      case 'ancient':
        if (inBar === 0) {
          this.tone(b, 'sine', freq(root), freq(root), t, spb * beats, 0.16, { a: 0.2, hold: 0.8 });
          this.tone(b, 'sine', freq(root + 7), freq(root + 7), t, spb * beats, 0.09, { a: 0.3, hold: 0.8 });
        }
        if (inBar === 0 || inBar === beats * 2 + 2) { this.tone(b, 'sine', 95, 55, t, 0.22, 0.4); this.tone(b, 'noise', 400, 150, t, 0.1, 0.12); }
        else if (on8) this.tone(b, 'noise', 5000, 4000, t, 0.04, 0.025, { q: 2 });
        break;
      default: {
        if (onBeat) {
          const n = root + (beat % 2 ? 7 : 0);
          this.tone(b, 'tri', freq(n), freq(n), t, spb * 0.9, 0.24, { hold: 0.6 });
          if (beat % 2 === 0) kick(0.28); else snare(0.1);
        } else if (on8) hat(0.04);
        const n = root + 24 + tones[inBar % 4]!;
        this.tone(b, 'pulse', freq(n), freq(n), t, spb * 0.22, 0.035);
      }
    }
  }
}
