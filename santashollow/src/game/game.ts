// Everything above a single stage: scenes, menus, the HUD, the tally, and the cabinet around the playfield.
// Like the World it is pure: one fixed step per `update(input)`, one finished frame per `draw()`.
import { Surface, type Color } from '../core/surface.ts';
import { text, textRows, textW, wrap } from '../core/font.ts';
import { clamp } from '../core/util.ts';
import { BOSS, CLIME, CLIMES, DIFFICULTY, ERA, ERAS, STEP, stagesFor, type BossId, type ClimeId, type EraId, type StageDef } from './config.ts';
import { makePalette, pc } from './palette.ts';
import { bakeSprites, spr, type Bank } from './sprites.ts';
import { World, newRun, type Run } from './world.ts';
import { Bot } from './bot.ts';
import { PostFx } from './filters.ts';
import { STEERS, insertScore, loadSaved, rankOf, storeSaved, type Saved } from './settings.ts';
import { NULL_AUDIO, memoryStore, noInput, type AudioSink, type Input, type Layout, type Store } from './types.ts';

export type SceneId = 'title' | 'options' | 'help' | 'scores' | 'card' | 'play' | 'pause' | 'tally' | 'over' | 'entry' | 'ending';
export interface GameOpts { layout: Layout; store?: Store; audio?: AudioSink; seed?: number }
/** Jump straight into a run. `boss` replaces the stage with a single boss fight; `bot` lets the game play itself. */
export interface StartOpts { era?: EraId; clime?: ClimeId; diff?: number; stage?: number; loop?: number; boss?: BossId; seed?: number; bot?: number }

interface Item { label: string; value?: () => string; left?: () => void; right?: () => void; ok?: () => void; hint?: () => string; when?: () => boolean }
interface Rect { x: number; y: number; w: number; h: number }
interface Hot extends Rect { act: () => void }
interface TallyLine { label: string; value: string; pts: number }

const LEVELS = ['OFF', 'LOW', 'MID', 'HIGH'];
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ .!';
const NO_RECT: Rect = { x: 0, y: 0, w: 0, h: 0 };
const ENDING = [
  'KRAMPUS SETTLED FOR ONE COOKIE AND A FIRM HANDSHAKE.',
  'THE TREE IS TRIMMED. THE STRIKE IS OVER. THE FRUITCAKE IS BACK IN THE POST.',
  '...BUT THE HOLLOW GOES DEEPER.',
];

export class Game {
  screen: Surface = new Surface(1, 1);
  layout: Layout;
  scene: SceneId = 'title';
  /** Seconds in the current scene. */
  sceneT = 0;
  t = 0;
  outcome: 'menu' | 'playing' | 'gameover' | 'won' = 'menu';
  readonly saved: Saved;
  world: World | null = null;
  run: Run;
  stageIndex = 0;
  loop = 0;
  loopsCleared = 0;
  era: EraId;
  clime: ClimeId;

  private field: Surface = new Surface(1, 1);
  private readonly store: Store;
  private readonly audio: AudioSink;
  private seed: number;
  private stages: StageDef[];
  private pal!: Uint32Array;
  private bank!: Bank;
  private readonly looks = new Map<EraId, { pal: Uint32Array; bank: Bank }>();
  private readonly fx = new PostFx();
  private hot: Hot[] = [];
  private sel = 0;
  private readonly sels: Partial<Record<SceneId, number>> = {};
  /** Where OPTIONS returns to. */
  private from: SceneId = 'title';
  private demo: World | null = null;
  private demoBot = new Bot(0.85, 3);
  private demoN = 0;
  private bot: Bot | null = null;
  private bossOverride: BossId | null = null;
  private readonly pin: Input = noInput();
  private stickX = 0;
  /** Where the steering thumb rests on the framebuffer, while a thumb stick is held. The shell sets it; only drawing reads it. */
  thumb: { x: number; y: number } | null = null;
  private tapJingle = false;
  private mark = { fired: 0, hits: 0, caught: 0, smashed: 0, deaths: 0 };
  private lastDeaths = 0;
  private tally: TallyLine[] = [];
  private tallyTotal = 0;
  private tallyAfter = '';
  private tallyShown = 0;
  private entry = { name: [0, 0, 0], pos: 0, rank: 0 };
  private lastRank = -1;
  private helpPage = 0;
  private btnJingle: Rect = NO_RECT;
  private btnPause: Rect = NO_RECT;
  private overlayBtns = false;
  private readonly menus: { title: Item[]; options: Item[]; pause: Item[] };

  constructor(o: GameOpts) {
    this.store = o.store ?? memoryStore();
    this.audio = o.audio ?? NULL_AUDIO;
    this.seed = (o.seed ?? 1) >>> 0;
    this.layout = o.layout;
    this.saved = loadSaved(this.store, o.layout.touch);
    const st = this.saved.settings;
    this.era = st.era; this.clime = st.clime;
    this.stages = stagesFor(this.era, this.clime);
    this.run = newRun(DIFFICULTY[st.diff]!);

    const cyc = <T>(list: readonly T[], cur: T, d: number): T => list[(list.indexOf(cur) + d + list.length) % list.length]!;
    const look = (): void => { this.setLook(st.era); this.clime = st.clime; this.newDemo(); this.audio.music('title', this.era); this.save(); this.sfx('tick'); };
    const era = (d: number) => (): void => { st.era = cyc(ERAS, st.era, d); look(); };
    const clime = (d: number) => (): void => { st.clime = cyc(CLIMES, st.clime, d); look(); };
    const diff = (d: number) => (): void => { st.diff = (st.diff + d + DIFFICULTY.length) % DIFFICULTY.length; this.save(); this.sfx('tick'); };
    const level = (k: 'sfx' | 'music', d: number) => (): void => { st[k] = clamp(st[k] + d, 0, 3); this.applyVolume(); this.save(); this.sfx(k === 'sfx' ? 'catch' : 'tick'); };
    const flag = (k: 'autofire' | 'filter' | 'shake') => (): void => { st[k] = !st[k]; this.save(); this.sfx('tick'); };
    const steer = (d: number) => (): void => { st.steer = cyc(STEERS, st.steer, d); this.save(); this.sfx('tick'); };
    const onoff = (v: boolean): string => (v ? 'ON' : 'OFF');
    this.menus = {
      title: [
        { label: 'START', ok: () => { this.sfx('bell'); this.start(); }, hint: () => (this.layout.touch ? 'TAP A ROW TO CHANGE IT. TAP START TO FLY.' : 'ARROWS CHOOSE. ENTER OR SPACE STARTS.') },
        { label: 'ERA', value: () => ERA[st.era].name, left: era(-1), right: era(1), hint: () => `${ERA[st.era].year}. ${ERA[st.era].blurb}` },
        { label: 'CLIME', value: () => CLIME[st.clime].name, left: clime(-1), right: clime(1), hint: () => CLIME[st.clime].blurb },
        { label: 'SKILL', value: () => DIFFICULTY[st.diff]!.name, left: diff(-1), right: diff(1),
          hint: () => `${DIFFICULTY[st.diff]!.lives} SLEIGHS. ${['EVERYTHING IS A LITTLE SLOWER.', 'AS INTENDED.', 'YOU ASKED FOR THIS.'][st.diff]}` },
        { label: 'OPTIONS', ok: () => { this.from = 'title'; this.sfx('tick'); this.go('options'); } },
        { label: 'HOW TO PLAY', ok: () => { this.helpPage = 0; this.sfx('tick'); this.go('help'); } },
        { label: 'HI SCORES', ok: () => { this.lastRank = -1; this.sfx('tick'); this.go('scores'); } },
      ],
      options: [
        { label: 'MUSIC', value: () => LEVELS[st.music]!, left: level('music', -1), right: level('music', 1) },
        { label: 'SOUND', value: () => LEVELS[st.sfx]!, left: level('sfx', -1), right: level('sfx', 1) },
        { label: 'AUTO FIRE', value: () => onoff(st.autofire), left: flag('autofire'), right: flag('autofire'),
          hint: () => (st.autofire ? 'THE SLEIGH FIRES BY ITSELF.' : this.layout.touch ? 'IT FIRES WHILE A FINGER IS DOWN.' : 'HOLD SPACE TO FIRE.') },
        { label: 'STEER', value: () => st.steer.toUpperCase(), left: steer(-1), right: steer(1), when: () => this.layout.touch,
          hint: () => ({ auto: 'DRAG WHEN UPRIGHT. A THUMB STICK WHEN SIDEWAYS.', drag: 'THE SLEIGH FOLLOWS YOUR FINGER. DRAG ANYWHERE.', stick: 'HOLD ANYWHERE AND SLIDE. THE SLEIGH KEEPS GOING.' })[st.steer] },
        { label: 'ERA FILTER', value: () => onoff(st.filter), left: flag('filter'), right: flag('filter') },
        { label: 'SHAKE', value: () => onoff(st.shake), left: flag('shake'), right: flag('shake') },
        { label: 'BACK', ok: () => { this.sfx('tick'); this.go(this.from); } },
      ],
      pause: [
        { label: 'RESUME', ok: () => this.resume() },
        { label: 'OPTIONS', ok: () => { this.from = 'pause'; this.go('options'); } },
        { label: 'QUIT TO TITLE', ok: () => this.toTitle() },
      ],
    };

    this.setLook(this.era);
    this.resize(o.layout);
    this.applyVolume();
    this.toTitle();
  }

  // ------------------------------------------------------------------ plumbing
  private c(key: string): Color { return pc(this.pal, key); }
  private sfx(name: string): void { this.audio.sfx(name); }
  private save(): void { storeSaved(this.store, this.saved); }
  private applyVolume(): void { this.audio.volume(this.saved.settings.sfx / 3, this.saved.settings.music / 3); }

  private setLook(era: EraId): void {
    let l = this.looks.get(era);
    if (!l) { const pal = makePalette(era); l = { pal, bank: bakeSprites(pal) }; this.looks.set(era, l); }
    this.pal = l.pal; this.bank = l.bank; this.era = era;
  }

  private go(s: SceneId): void {
    this.sels[this.scene] = this.sel;
    this.scene = s; this.sceneT = 0; this.hot = [];
    this.sel = s === 'title' || s === 'options' ? this.sels[s] ?? 0 : 0;
  }

  /** The window changed size or shape. Safe to call at any time, in any scene. */
  resize(l: Layout): void {
    this.layout = l;
    if (this.screen.w !== l.sw || this.screen.h !== l.sh) this.screen = new Surface(l.sw, l.sh);
    if (this.field.w !== l.pw || this.field.h !== l.ph) this.field = new Surface(l.pw, l.ph);
    this.world?.resize(l.pw, l.ph);
    this.demo?.resize(l.pw, l.ph);
    this.fx.resize(l.sw, l.sh, l.px + l.pw / 2, l.py + l.ph / 2, l.pw / 2, l.ph / 2);
    this.btnJingle = NO_RECT; this.btnPause = NO_RECT; this.overlayBtns = false;
    if (!l.touch) return;
    const below = l.sh - l.safe.b - (l.py + l.ph), side = l.sw - l.safe.r - (l.px + l.pw);
    if (l.deck === 'bottom' && below >= 34) {
      const d = clamp(below - 8, 26, 46), y = l.py + l.ph + ((below - d) >> 1);
      this.btnJingle = { x: l.sw - l.safe.r - d - 10, y, w: d, h: d };
      this.btnPause = { x: l.safe.l + 8, y: y + ((d - 20) >> 1), w: 26, h: 20 };
    } else if (l.deck === 'sides' && side >= 34) {
      const d = clamp(side - 8, 26, 48), x0 = l.px + l.pw;
      this.btnJingle = { x: x0 + ((side - d) >> 1), y: Math.round(l.sh * 0.62) - (d >> 1), w: d, h: d };
      this.btnPause = { x: x0 + ((side - 26) >> 1), y: l.safe.t + 8, w: 26, h: 20 };
    } else {
      this.overlayBtns = true;
      this.btnJingle = { x: l.px + l.pw - 36, y: l.py + l.ph - 70, w: 32, h: 32 };
      // up in a corner: the bottom corners are where hands hold a tablet, and a resting thumb must not pause the game
      this.btnPause = { x: l.px + l.pw - 28, y: l.py + 24, w: 24, h: 20 };
    }
  }

  /** True when a screen point is on a button during play, so the shell does not start a steering drag there. */
  hit(x: number, y: number): boolean {
    if (this.scene !== 'play') return false;
    for (const h of this.hot) if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return true;
    return false;
  }

  /** The tab was hidden or the app lost focus. */
  suspend(): void { if (this.scene === 'play' && !this.bot) this.pause(); }

  snapshot(): Record<string, unknown> {
    const w = this.world, l = this.layout;
    return {
      scene: this.scene, t: Math.round(this.t * 100) / 100, outcome: this.outcome, era: this.era, clime: this.clime,
      stage: this.stageIndex, loop: this.loop, loopsCleared: this.loopsCleared, score: this.run.score, lives: this.run.lives,
      phase: w?.phase ?? null, worldT: w ? Math.round(w.t * 100) / 100 : 0, tree: w ? [w.tree.count, w.tree.quota] : null,
      boss: w?.boss ? { id: w.boss.id, hp: Math.round(w.boss.hp), max: w.boss.maxHp } : null,
      enemies: w?.enemies.length ?? 0, bullets: w?.bullets.length ?? 0, kills: this.run.kills, fired: this.run.fired, jingles: this.run.jingles,
      player: w ? [Math.round(w.player.x), Math.round(w.player.y)] : null,
      screen: [l.sw, l.sh], field: [l.px, l.py, l.pw, l.ph], deck: l.deck, touch: l.touch, finger: l.finger, steer: this.steer,
      targets: this.hot.map((h) => [Math.round(h.x), Math.round(h.y), Math.round(h.w), Math.round(h.h)]),
    };
  }

  // ------------------------------------------------------------------ flow
  private toTitle(): void {
    this.world = null; this.bot = null; this.bossOverride = null; this.outcome = 'menu';
    this.setLook(this.saved.settings.era); this.clime = this.saved.settings.clime;
    this.newDemo();
    this.audio.pause(false);
    this.audio.music('title', this.era);
    this.go('title');
  }

  private newDemo(): void {
    const stages = stagesFor(this.era, this.clime), idx = [0, 1, 5][this.demoN++ % 3]!;
    const diff = DIFFICULTY[0]!;
    this.demoBot = new Bot(0.85, this.demoN);
    this.demo = new World({ W: this.layout.pw, H: this.layout.ph, era: this.era, clime: this.clime, stage: stages[idx]!, stageIndex: Math.min(idx, 2), loop: 0,
      diff, run: newRun(diff), seed: this.seed + this.demoN * 7, audio: NULL_AUDIO, bank: this.bank, pal: this.pal });
  }

  start(o: StartOpts = {}): void {
    const st = this.saved.settings;
    if (o.era) st.era = o.era;
    if (o.clime) st.clime = o.clime;
    if (o.diff !== undefined) st.diff = clamp(o.diff | 0, 0, DIFFICULTY.length - 1);
    if (o.seed !== undefined) this.seed = o.seed >>> 0;
    this.setLook(st.era); this.clime = st.clime;
    this.stages = stagesFor(this.era, this.clime);
    this.run = newRun(DIFFICULTY[st.diff]!);
    this.loop = Math.max(0, o.loop ?? 0);
    this.stageIndex = clamp(o.stage ?? 0, 0, this.stages.length - 1);
    this.bossOverride = o.boss ?? null;
    this.bot = o.bot !== undefined ? new Bot(o.bot, this.seed) : null;
    this.demo = null; this.outcome = 'playing'; this.loopsCleared = 0;
    this.audio.pause(false);
    this.beginStage();
  }

  private beginStage(): void {
    let stage = this.stages[this.stageIndex]!;
    if (this.bossOverride) stage = { chapter: stage.chapter, boss: this.bossOverride, bossOnly: true, title: BOSS[this.bossOverride].name };
    const r = this.run;
    this.mark = { fired: r.fired, hits: r.hits, caught: r.caught, smashed: r.smashed, deaths: r.deaths };
    this.lastDeaths = r.deaths;
    this.world = new World({ W: this.layout.pw, H: this.layout.ph, era: this.era, clime: this.clime, stage, stageIndex: this.stageIndex, loop: this.loop,
      diff: DIFFICULTY[this.saved.settings.diff]!, run: r, seed: this.seed + this.stageIndex * 101 + this.loop * 1009 + 1, audio: this.audio, bank: this.bank, pal: this.pal });
    this.go('card');
  }

  private pause(): void { this.audio.pause(true); this.sfx('tick'); this.go('pause'); }
  private resume(): void { this.audio.pause(false); this.go('play'); }

  private beginTally(): void {
    const w = this.world!, r = this.run, m = this.mark, lines: TallyLine[] = [];
    const caught = r.caught - m.caught, smashed = r.smashed - m.smashed, fired = r.fired - m.fired, hits = r.hits - m.hits, deaths = r.deaths - m.deaths;
    if (!w.stage.bossOnly) {
      lines.push({ label: 'ORNAMENTS CAUGHT', value: String(caught), pts: caught * 100 });
      if (smashed > 0) lines.push({ label: 'ORNAMENTS SMASHED', value: String(smashed), pts: 0 });
    }
    const acc = fired > 0 ? Math.min(100, Math.round((hits / fired) * 100)) : 0;
    lines.push({ label: 'ACCURACY', value: acc + '%', pts: acc * 10 });
    lines.push(deaths === 0 ? { label: 'NO SLEIGH LOST', value: '', pts: 2000 } : { label: 'SLEIGHS LOST', value: String(deaths), pts: 0 });
    this.tally = lines;
    this.tallyTotal = lines.reduce((a, l) => a + l.pts, 0);
    this.tallyAfter = BOSS[w.stage.boss].after ?? '';
    this.tallyShown = 0;
    w.addScore(this.tallyTotal);
    this.go('tally');
  }

  private nextStage(): void {
    if (this.bossOverride) { this.beginStage(); return; }
    this.stageIndex++;
    if (this.stageIndex >= this.stages.length) {
      this.loopsCleared++; this.outcome = 'won';
      this.audio.music('victory', this.era);
      this.go('ending');
      return;
    }
    this.beginStage();
  }

  private continueRun(): void {
    const r = this.run;
    const d = DIFFICULTY[this.saved.settings.diff]!;
    r.lives = d.lives; r.score = 0; r.nextExtra = 20000; r.streak = 0; r.jingles = Math.max(r.jingles, 2); r.shield = r.shield || d.ease >= 1;
    this.world!.revive();
    this.sfx('extra');
    this.go('play');
  }

  private finish(): void {
    this.outcome = 'gameover';
    const rank = this.bot ? -1 : rankOf(this.saved.scores, this.run.score);
    this.lastRank = -1;
    if (rank >= 0) { this.entry = { name: [0, 0, 0], pos: 0, rank }; this.go('entry'); } else this.go('scores');
  }

  private commitEntry(): void {
    const e = this.entry, name = e.name.map((i) => ALPHA.charAt(i)).join('');
    this.lastRank = insertScore(this.saved.scores, { name, score: this.run.score, era: this.era, clime: this.clime, stage: this.stageIndex, loop: this.loop });
    this.save();
    this.sfx('fanfare');
    this.go('scores');
  }

  // ------------------------------------------------------------------ update
  update(inp: Input): void {
    this.t += STEP; this.sceneT += STEP;
    this.stickX = inp.x;
    let tap = inp.tap;
    if (tap) {
      const was = this.scene;
      for (const h of this.hot) if (inp.tapX >= h.x && inp.tapX < h.x + h.w && inp.tapY >= h.y && inp.tapY < h.y + h.h) { h.act(); tap = false; break; }
      if (this.scene !== was) return;
    }
    const any = inp.ok || tap;
    switch (this.scene) {
      case 'title': {
        const d = this.demo;
        if (d) {
          this.demoBot.drive(d, this.pin);
          d.update(this.pin);
          if (d.phase === 'dead' || d.phase === 'clear' || d.t > 45) this.newDemo();
        }
        this.stepMenu(this.items('title'), inp);
        break;
      }
      case 'options':
        if (inp.back) this.go(this.from); else this.stepMenu(this.items('options'), inp);
        break;
      case 'help':
        if (inp.back) this.go('title');
        else if (any && this.sceneT > 0.25) { this.sfx('tick'); if (++this.helpPage > 1) this.go('title'); else this.sceneT = 0; }
        break;
      case 'scores':
        if ((this.sceneT > 0.5 && (any || inp.back)) || (!this.bot && this.sceneT > 16)) this.toTitle();
        break;
      case 'card':
        if ((this.sceneT > 0.4 && any) || this.sceneT > (this.bot ? 0.6 : 5)) this.go('play');
        break;
      case 'play': {
        const w = this.world!;
        if (inp.back) { this.pause(); break; }
        const p = this.pin;
        if (this.bot) this.bot.drive(w, p);
        else { p.x = inp.x; p.dx = inp.dx; p.fire = inp.fire || this.saved.settings.autofire; p.jingle = inp.jingle || this.tapJingle; }
        this.tapJingle = false;
        w.update(p);
        if (w.run.deaths !== this.lastDeaths) { this.lastDeaths = w.run.deaths; this.fx.kick = 0.45; }
        if (w.phase === 'clear' && w.phaseT > 1.8) this.beginTally();
        else if (w.phase === 'dead' && w.phaseT > 1.2) { this.audio.music('gameover', this.era); this.go('over'); }
        break;
      }
      case 'pause':
        if (inp.back) this.resume(); else this.stepMenu(this.items('pause'), inp);
        break;
      case 'tally': {
        const total = this.tally.length + 3, shown = Math.min(total, Math.floor(this.sceneT / 0.45));
        if (shown > this.tallyShown) { this.tallyShown = shown; this.sfx(shown === this.tally.length + 1 ? 'bell' : 'tick'); }
        if (any && this.sceneT > 0.3) { if (shown < total) this.sceneT = total * 0.45; else this.nextStage(); }
        else if (this.sceneT > total * 0.45 + (this.bot ? 0.4 : 7)) this.nextStage();
        break;
      }
      case 'over': {
        if (this.bot) { if (this.sceneT > 1) this.finish(); break; }
        if (this.sceneT > 0.7 && inp.ok) this.continueRun();
        else if (inp.back || this.sceneT > 10.5) this.finish();
        else if (this.sceneT > 1 && Math.floor(this.sceneT) !== Math.floor(this.sceneT - STEP)) this.sfx('tick');
        break;
      }
      case 'entry': {
        const e = this.entry, n = ALPHA.length;
        if (inp.up) { e.name[e.pos] = (e.name[e.pos]! + 1) % n; this.sfx('tick'); }
        if (inp.down) { e.name[e.pos] = (e.name[e.pos]! + n - 1) % n; this.sfx('tick'); }
        if (inp.left && e.pos > 0) e.pos--;
        if (inp.right && e.pos < 2) e.pos++;
        if (inp.ok) { if (e.pos < 2) { e.pos++; this.sfx('tick'); } else this.commitEntry(); }
        break;
      }
      case 'ending':
        if ((this.sceneT > 1.5 && any) || this.sceneT > (this.bot ? 2.5 : 45)) {
          this.loop++; this.stageIndex = 0; this.outcome = 'playing';
          this.beginStage();
        }
        break;
    }
  }

  /** The rows of a menu that apply on this device. */
  private items(k: 'title' | 'options' | 'pause'): Item[] { return this.menus[k].filter((it) => !it.when || it.when()); }

  /** How a finger steers right now: AUTO means drag when upright and a thumb stick when sideways. */
  get steer(): 'drag' | 'stick' {
    const s = this.saved.settings.steer;
    return s === 'auto' ? (this.layout.sw > this.layout.sh ? 'stick' : 'drag') : s;
  }

  /** Menu rows a thumb can hit: as tall as a fingertip where there is room, never shorter than the keyboard layout. */
  private rowH(base: number, n: number, room: number): number {
    const f = this.layout.finger;
    return f > base ? clamp(Math.floor(room / n), base, f) : base;
  }

  /** A tap target that is never smaller than a fingertip, whatever is drawn inside it. */
  private zone(r: Rect, act: () => void): void {
    const L = this.layout, f = L.finger, w = Math.max(r.w, f), h = Math.max(r.h, f);
    // all of it on the glass: a target hanging off the edge is smaller than it claims
    this.hot.push({ x: clamp(r.x - (w - r.w) / 2, 0, Math.max(0, L.sw - w)), y: clamp(r.y - (h - r.h) / 2, 0, Math.max(0, L.sh - h)), w, h, act });
  }

  private stepMenu(items: Item[], inp: Input): void {
    const n = items.length;
    if (this.sel >= n) this.sel = n - 1;
    if (inp.up) { this.sel = (this.sel + n - 1) % n; this.sfx('tick'); }
    if (inp.down) { this.sel = (this.sel + 1) % n; this.sfx('tick'); }
    const it = items[this.sel]!;
    if (inp.left) it.left?.();
    if (inp.right) it.right?.();
    if (inp.ok) (it.ok ?? it.right)?.();
  }

  // ------------------------------------------------------------------ drawing helpers
  private tx(str: string, x: number, y: number, key = '6', align = 0, scale = 1): void {
    text(this.screen, str, x, y, this.c(key), { align, scale, shadow: this.c('0') });
  }

  /** Centred, wrapped paragraph; returns the y after the last line. */
  private para(str: string, cx: number, y: number, maxW: number, key = '7', lineH = 10): number {
    for (const line of wrap(str, maxW)) { this.tx(line, cx, y, key, 0.5); y += lineH; }
    return y;
  }

  private sp(name: string, frame: number, x: number, y: number): void {
    const g = spr(this.bank, name, frame);
    this.screen.blit(g, x - (g.w >> 1), y - (g.h >> 1));
  }

  private get blink(): boolean { return ((this.t * 3) | 0) % 2 === 0; }

  private drawWorld(w: World | null, dim: number): void {
    const L = this.layout, s = this.screen;
    if (!w) { s.rect(L.px, L.py, L.pw, L.ph, this.c('1')); return; }
    w.draw(this.field);
    let ox = 0, oy = 0;
    if (w.shake > 0 && this.saved.settings.shake && this.scene === 'play') {
      const k = Math.min(5, w.shake * 0.5);
      ox = Math.round(Math.sin(this.t * 91) * k); oy = Math.round(Math.cos(this.t * 77) * k);
    }
    const flip = w.chapter.flipped;
    s.copy(this.field, L.px + ox, L.py + oy, flip);
    for (const f of w.floats) {
      const half = textW(f.text) / 2 + 2;
      text(s, f.text, L.px + clamp(f.x, half, Math.max(half, L.pw - half)), L.py + (flip ? L.ph - f.y - 7 : f.y), f.c, { align: 0.5, shadow: this.c('0') });
    }
    // the era's glass sits over the world but under the HUD and menus, which have to stay readable
    if (this.saved.settings.filter) this.fx.apply(s, ERA[this.era], this.t);
    if (dim > 0) s.shade(L.px, L.py, L.pw, L.ph, this.c('0'), dim);
  }

  private drawMenu(items: Item[], cx: number, y: number, rowH: number, w: number): number {
    const s = this.screen, x = Math.round(cx - w / 2);
    s.shade(x - 4, y - 3, w + 8, items.length * rowH + 6, this.c('0'), 0.62);
    items.forEach((it, i) => {
      const ry = y + i * rowH, on = i === this.sel;
      const label = it.value ? `${it.label}  { ${it.value()} }` : it.label;
      if (on) s.shade(x - 2, ry, w + 4, rowH - 1, this.c('l'), 0.6);
      this.tx(label, cx, ry + ((rowH - 7) >> 1), on ? 'q' : '7', 0.5);
      if (it.left && it.right) {
        this.hot.push({ x: x - 4, y: ry, w: w / 2 + 4, h: rowH, act: () => { this.sel = i; it.left!(); } });
        this.hot.push({ x: cx, y: ry, w: w / 2 + 4, h: rowH, act: () => { this.sel = i; it.right!(); } });
      } else this.hot.push({ x: x - 4, y: ry, w: w + 8, h: rowH, act: () => { this.sel = i; (it.ok ?? it.right)?.(); } });
    });
    return y + items.length * rowH;
  }

  /** The logo: red and green letters with snow settled on top. Returns the y below it. */
  private logo(cx: number, y: number, stacked: boolean): number {
    const s = this.screen, k = stacked ? 3 : 2, c = (key: string): Color => this.c(key);
    const red = [c('6'), c('6'), c('m'), c('l'), c('l'), c('l'), c('k')], green = [c('6'), c('6'), c('i'), c('h'), c('h'), c('h'), c('g')];
    const put = (str: string, x: number, yy: number, rows: Color[], align: number): void => {
      text(s, str, x, yy + k, c('0'), { scale: k, align, outline: c('0') });
      text(s, str, x, yy, c('0'), { scale: k, align, outline: c('0') });
      textRows(s, str, x, yy, rows, k, align);
    };
    if (stacked) {
      put("SANTA'S", cx, y, red, 0.5); put('HOLLOW', cx, y + 7 * k + 6, green, 0.5);
      const hw = textW("SANTA'S", k) / 2;
      this.sp('orn', 3, cx - hw - 10, y + 12); this.sp('orn', 1, cx + hw + 10, y + 12);
      return y + 14 * k + 6;
    }
    const total = textW("SANTA'S HOLLOW", k), x0 = Math.round(cx - total / 2);
    put("SANTA'S", x0, y, red, 0); put('HOLLOW', x0 + textW("SANTA'S ", k) + k, y, green, 0);
    this.sp('orn', 3, x0 - 10, y + 7); this.sp('orn', 1, x0 + total + 10, y + 7);
    return y + 7 * k;
  }

  // ------------------------------------------------------------------ draw
  draw(): Surface {
    const s = this.screen;
    this.hot = [];
    s.clear(this.c('0'));
    switch (this.scene) {
      case 'title': this.drawTitle(); break;
      case 'options': this.drawOptions(); break;
      case 'help': this.drawHelp(); break;
      case 'scores': this.drawScores(); break;
      case 'card': this.drawCard(); break;
      case 'play': this.drawWorld(this.world, 0); this.drawHud(this.world!); this.drawMessages(this.world!); break;
      case 'pause': this.drawPause(); break;
      case 'tally': this.drawTally(); break;
      case 'over': this.drawOver(); break;
      case 'entry': this.drawEntry(); break;
      case 'ending': this.drawEnding(); break;
    }
    this.drawCabinet();
    return s;
  }

  private drawTitle(): void {
    const L = this.layout, cx = L.px + (L.pw >> 1), tall = L.ph >= 300, items = this.items('title');
    this.drawWorld(this.demo, 0.5);
    let y = this.logo(cx, L.py + (tall ? Math.round(L.ph * 0.07) : 8), tall);
    this.tx('THE TREE HAS BEEN ROBBED. AGAIN.', cx, y + (tall ? 8 : 5), 'p', 0.5);
    y = tall ? Math.max(y + 30, L.py + Math.round(L.ph * (L.finger ? 0.3 : 0.36))) : y + 19;
    const rowH = this.rowH(tall ? 17 : 14, items.length, L.py + L.ph - y - 46);
    y = this.drawMenu(items, cx, y, rowH, Math.min(L.pw - 24, 176));
    const hint = items[this.sel]!.hint?.() ?? (this.layout.touch ? 'TAP TO OPEN.' : 'ENTER TO OPEN.');
    const hw = Math.min(L.pw - 20, 300), lines = wrap(hint, hw).length;
    this.screen.shade(Math.round(cx - hw / 2) - 4, y + 5, hw + 8, lines * 10 + 6, this.c('0'), 0.5);
    this.para(hint, cx, y + 9, hw, '5');
    const top = this.saved.scores[0];
    if (top) this.tx(`HI ${top.score} ${top.name}`, cx, L.py + L.ph - 12, '8', 0.5);
  }

  private drawOptions(): void {
    const L = this.layout, cx = L.px + (L.pw >> 1), items = this.items('options');
    this.drawWorld(this.world ?? this.demo, 0.68);
    const rowH = this.rowH(L.ph >= 300 ? 17 : 15, items.length, L.ph - 62);
    let y = L.py + Math.max(6, Math.round((L.ph - items.length * rowH - 56) * 0.4));
    this.tx('OPTIONS', cx, y, 'q', 0.5, 2);
    y = this.drawMenu(items, cx, y + 24, rowH, Math.min(L.pw - 24, 170));
    const hint = items[Math.min(this.sel, items.length - 1)]!.hint?.();
    if (hint) this.para(hint, cx, y + 7, Math.min(L.pw - 20, 300), '5');
  }

  private drawPause(): void {
    const L = this.layout, cx = L.px + (L.pw >> 1), items = this.items('pause');
    this.drawWorld(this.world, 0.6);
    const rowH = this.rowH(17, items.length, L.ph - 70);
    const y = L.py + Math.max(8, Math.round((L.ph - items.length * rowH - 28) * 0.4));
    this.tx('PAUSED', cx, y, 'q', 0.5, 2);
    this.drawMenu(items, cx, y + 28, rowH, Math.min(L.pw - 24, 150));
  }

  private drawHelp(): void {
    const L = this.layout, s = this.screen, cx = L.px + (L.pw >> 1);
    this.drawWorld(this.demo, 0.78);
    const w = Math.min(L.pw - 16, 300), x = Math.round(cx - w / 2);
    let y = L.py + (L.ph >= 300 ? 26 : 8);
    this.tx(this.helpPage === 0 ? 'HOW TO PLAY' : 'GOODIES', cx, y, 'q', 0.5, 2);
    y += 24;
    const ix = x + 13;
    const row = (icon: (iy: number) => void, str: string): void => {
      const lines = wrap(str, w - 30), h = Math.max(18, lines.length * 10 + 6), top = y;
      s.shade(x, top, 26, h - 1, this.c('0'), 0.4);
      y += (h - lines.length * 10) >> 1;
      for (const ln of lines) { this.tx(ln, x + 30, y + 1, '7'); y += 10; }
      icon(top + (h >> 1));
      y = top + h;
    };
    if (this.helpPage === 0) {
      row((iy) => { this.sp('ginger', 0, ix, iy - 3); this.sp('orn', 0, ix, iy + 6); }, 'THIEVES CARRY ORNAMENTS. SHOOT THEM.');
      row((iy) => this.sp('orn', 1, ix, iy), 'CATCH WHAT FALLS. A SMASH BREAKS YOUR STREAK.');
      row((iy) => this.sp('star', 0, ix, iy), 'FILL THE TREE TO LIGHT THE STAR AND CALL THE BOSS.');
      row((iy) => this.sp('humbug', 0, ix, iy), 'HUMBUGS STEAL ORNAMENTS BACK. BAH.');
      row((iy) => this.sp('pw_jingle', 0, ix, iy), 'JINGLE CLEARS THE SKY. DO NOT DIE WITH ONE IN YOUR POCKET.');
    } else {
      row((iy) => this.sp('pw_power', 0, ix, iy), 'A BIGGER ' + ERA[this.era].weapon.name + '.');
      row((iy) => this.sp('pw_shield', 0, ix, iy), 'SNOW GLOBE. TAKES ONE HIT FOR YOU.');
      row((iy) => this.sp('pw_deer', 0, ix, iy), 'A HELPER WHO SHOOTS WHEN YOU DO.');
      row((iy) => this.sp('pw_life', 0, ix, iy), 'AN EXTRA SLEIGH. ALSO EVERY SO MANY POINTS.');
      row((iy) => this.sp('pw_cookie', 0, ix, iy), 'A COOKIE. POINTS, AND YOU EARNED IT.');
      y += 6;
      y = this.para(L.touch ? (this.steer === 'stick' ? 'HOLD A THUMB DOWN AND SLIDE IT TO STEER.' : 'DRAG ANYWHERE TO STEER.') + ' TAP THE BELL TO JINGLE. FIRE IS AUTOMATIC UNLESS YOU SWITCH IT OFF.'
        : 'ARROWS OR A D TO STEER. SPACE FIRES. X OR SHIFT JINGLES. P PAUSES. GAMEPADS WORK TOO.', cx, y, w, '5');
    }
    if (this.blink) this.tx(L.touch ? 'TAP' : 'ENTER', cx, L.py + L.ph - 12, '6', 0.5);
  }

  private drawScores(): void {
    const L = this.layout, cx = L.px + (L.pw >> 1), rows = this.saved.scores;
    this.drawWorld(this.world ?? this.demo, 0.74);
    const rowH = L.ph >= 300 ? 15 : 12;
    let y = L.py + Math.max(8, Math.round((L.ph - rows.length * rowH - 60) * 0.4));
    if (this.outcome === 'gameover') { this.tx('GAME OVER', cx, y, 'm', 0.5, 2); y += 22; }
    this.tx('BEST SLEIGHS', cx, y, 'q', 0.5, 2);
    y += 24;
    rows.forEach((r, i) => {
      const me = i === this.lastRank, line = `${i + 1} ${r.name} ${String(r.score).padStart(6, '0')} ${ERA[r.era].name.slice(0, 3)}/${CLIME[r.clime].name.slice(0, 3)}`;
      if (!me || this.blink) this.tx(line, cx, y, me ? 'q' : i === 0 ? 'p' : '7', 0.5);
      y += rowH;
    });
    if (this.outcome === 'gameover') this.tx(`YOU ${this.run.score}`, cx, y + 4, '5', 0.5);
  }

  private drawCard(): void {
    const w = this.world!, L = this.layout, cx = L.px + (L.pw >> 1), st = w.stage;
    this.drawWorld(w, 0.64);
    let y = L.py + Math.round(L.ph * (L.ph >= 300 ? 0.22 : 0.12));
    this.tx(this.bossOverride ? 'BOSS REHEARSAL' : this.loop > 0 ? `LOOP ${this.loop + 1}  STAGE ${this.stageIndex + 1}` : `STAGE ${this.stageIndex + 1} OF ${this.stages.length}`, cx, y, '8', 0.5);
    y += 14;
    const k = textW(st.title, 2) <= L.pw - 12 ? 2 : 1;
    this.tx(st.title, cx, y, 'q', 0.5, k);
    y += 7 * k + 8;
    this.tx(`${ERA[this.era].name} ~ ${CLIME[this.clime].name}`, cx, y, 'p', 0.5);
    y += 20;
    const body = this.bossOverride ? BOSS[st.boss].tag : !st.bossOnly ? w.chapter.card
      : this.stageIndex === 2 ? `YOU WERE NOT EXPECTING THIS. NEITHER WAS ${ERA[this.era].year}.` : 'THE WEATHER HAS A COMPLAINT, AND IT HAS COME IN PERSON.';
    this.para(body, cx, y, Math.min(L.pw - 28, 250), '7', 11);
    if (this.blink && this.sceneT > 0.6) this.tx(L.touch ? 'TAP TO FLY' : 'PRESS FIRE', cx, L.py + L.ph - 30, '6', 0.5);
  }

  private drawHud(w: World): void {
    const L = this.layout, s = this.screen, r = w.run, flip = w.chapter.flipped;
    const x0 = L.px + 3, x1 = L.px + L.pw - 3, cx = L.px + (L.pw >> 1);
    const d = flip ? -1 : 1, yA = flip ? L.py + L.ph - 10 : L.py + 3, yB = yA + d * 10, yC = yB + d * 11;
    this.tx(String(r.score).padStart(6, '0'), x0, yA, '6');
    if (L.pw >= 200) this.tx(`HI ${Math.max(this.saved.scores[0]?.score ?? 0, r.score)}`, cx, yA, 'p', 0.5);
    const g = spr(this.bank, 'life', 0);
    if (r.lives <= 5) for (let i = 0; i < r.lives; i++) s.blit(g, x1 - (i + 1) * (g.w + 1), yA - 1);
    else { s.blit(g, x1 - g.w - 15, yA - 1); this.tx('X' + r.lives, x1, yA, '6', 1); }
    // tree progress as pips
    if (!w.stage.bossOnly) {
      const T = w.tree;
      this.tx('`', x0, yB, T.count >= T.quota ? 'q' : 'p');
      for (let i = 0; i < T.quota; i++) {
        const px = x0 + 9 + i * 5;
        s.rect(px, yB + 1, 4, 5, this.c('0'));
        s.rect(px, yB + 2, 3, 3, this.c(i < T.count ? (T.count >= T.quota && this.blink ? 'q' : 'p') : '9'));
      }
    }
    if (r.jingles > 0) this.tx('|'.repeat(r.jingles), x1, yB, 'p', 1);
    if (w.clime.wind && Math.abs(w.wind) > 10) {
      const n = 1 + Math.min(2, Math.floor(Math.abs(w.wind) / (w.clime.wind * w.sx * 0.3)));
      this.tx('@' + (w.wind < 0 ? '{' : '}').repeat(n), cx, yB, '5', 0.5);
    }
    const b = w.boss;
    if (b && w.phase === 'boss') {
      const bw = L.pw - 8, bx = L.px + 4, by = flip ? yC - 2 : yC;
      s.rect(bx - 1, by - 1, bw + 2, 11, this.c('0'));
      s.rect(bx, by, bw, 9, this.c('k'));
      s.rect(bx, by, Math.round(bw * b.frac), 9, this.c(b.flash > 0 ? '6' : 'l'));
      this.tx(b.meta.name, cx, by + 1, '6', 0.5);
    }
  }

  private drawMessages(w: World): void {
    const L = this.layout, s = this.screen, cx = L.px + (L.pw >> 1), my = L.py + Math.round(L.ph * 0.4);
    const big = (str: string, y: number, key: string): void => this.tx(str, cx, y, key, 0.5, textW(str, 2) <= L.pw - 12 ? 2 : 1);
    switch (w.phase) {
      case 'intro':
        big(w.stage.title, my - 18, 'q');
        if (this.blink) this.tx('GET READY', cx, my + 6, '6', 0.5);
        break;
      case 'warn': {
        const t = w.phaseT, m = BOSS[w.stage.boss];
        s.shade(L.px, my - 30, L.pw, 80, this.c('0'), 0.5);
        for (const by of [my - 30, my + 46]) for (let x = 0; x < L.pw; x++) for (let j = 0; j < 4; j++)
          s.pset(L.px + x, by + j, this.c((((x + j + ((this.t * 40) | 0)) >> 3) & 1) ? 'p' : '0'));
        if (((t * 5) | 0) % 2 === 0) big('WARNING', my - 18, 'm');
        if (t > 0.9) this.tx(m.name, cx, my + 6, 'q', 0.5);
        if (t > 1.6) this.para(m.tag, cx, my + 20, L.pw - 24, '7');
        break;
      }
      case 'trim':
        if (this.stageIndex === 0 && this.loop === 0 && w.t < 11 && !this.bot) {
          const i = Math.floor((w.t - 2) / 3);
          const hint = ['SHOOT THE THIEVES', 'CATCH WHAT FALLS `', 'TRIM THE TREE'][i];
          if (hint) this.tx(hint, cx, L.py + Math.round(L.ph * 0.62), '5', 0.5);
          // nobody reads a manual on a phone: say how to steer while the first wave is still far away
          if (L.touch && w.t < 8) this.tx(this.steer === 'stick' ? 'HOLD AND SLIDE A THUMB TO STEER' : 'DRAG ANYWHERE TO STEER', cx, L.py + Math.round(L.ph * 0.62) + 13, 'p', 0.5);
        }
        break;
      case 'clear':
        big(w.stage.bossOnly ? 'AND STAY OUT' : 'TREE DEFENDED', my - 8, 'q');
        break;
      default: break;
    }
  }

  private drawTally(): void {
    const w = this.world!, L = this.layout, s = this.screen, cx = L.px + (L.pw >> 1);
    this.drawWorld(w, 0.64);
    const colW = Math.min(L.pw - 24, 210), xl = Math.round(cx - colW / 2), xr = xl + colW;
    let y = L.py + Math.round(L.ph * (L.ph >= 300 ? 0.2 : 0.06));
    this.tx(w.stage.title, cx, y, 'p', 0.5);
    y += 12;
    this.tx(w.stage.bossOnly ? 'DEALT WITH' : 'CLEARED', cx, y, 'q', 0.5, 2);
    y += 26;
    const shown = Math.floor(this.sceneT / 0.45), n = this.tally.length;
    this.tally.forEach((ln, i) => {
      if (i < shown) {
        this.tx(ln.label, xl, y, '7');
        if (ln.value) this.tx(ln.value, xr - 40, y, '6', 1);
        if (ln.pts) this.tx(String(ln.pts), xr, y, 'q', 1);
      }
      y += 12;
    });
    s.rect(xl, y, colW, 1, this.c('9'));
    y += 5;
    if (shown > n) { this.tx('BONUS', xl, y, '6'); this.tx(String(this.tallyTotal), xr, y, 'q', 1); }
    y += 18;
    if (shown > n + 1 && this.tallyAfter) this.para(`"${this.tallyAfter}"`, cx, y, colW, 'j', 11);
    if (shown > n + 2 && this.blink) this.tx(L.touch ? 'TAP' : 'PRESS FIRE', cx, L.py + L.ph - 30, '6', 0.5);
  }

  private drawOver(): void {
    const L = this.layout, s = this.screen, cx = L.px + (L.pw >> 1);
    this.drawWorld(this.world, 0.66);
    let y = L.py + Math.round(L.ph * 0.26);
    this.tx('GAME OVER', cx, y, 'm', 0.5, textW('GAME OVER', 3) <= L.pw - 12 ? 3 : 2);
    y += 34;
    if (this.bot) return;
    const left = clamp(9 - Math.floor(this.sceneT - 1), 0, 9);
    this.tx('CONTINUE?', cx, y, '6', 0.5);
    this.tx(String(left), cx, y + 14, 'q', 0.5, 3);
    y += 46;
    this.tx('YOUR SCORE STARTS OVER', cx, y, '8', 0.5);
    y += 16;
    const bw = 52, bh = 20;
    const button = (label: string, x: number, key: string, act: () => void): void => {
      s.rect(x, y, bw, bh, this.c('0')); s.rectO(x, y, bw, bh, this.c(key));
      this.tx(label, x + bw / 2, y + 7, key, 0.5);
      this.zone({ x: x - 4, y: y - 6, w: bw + 8, h: bh + 12 }, act);
    };
    button('YES', cx - bw - 8, 'i', () => this.continueRun());
    button('NO', cx + 8, 'm', () => this.finish());
  }

  private drawEntry(): void {
    const L = this.layout, s = this.screen, cx = L.px + (L.pw >> 1), e = this.entry;
    this.drawWorld(this.world, 0.76);
    let y = L.py + Math.round(L.ph * (L.ph >= 300 ? 0.2 : 0.06));
    this.tx('A NEW BEST', cx, y, 'q', 0.5, 2);
    y += 22;
    this.tx(`RANK ${e.rank + 1}   ${this.run.score}`, cx, y, 'p', 0.5);
    y += 24;
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * 30, on = i === e.pos;
      this.tx('[', x, y, on ? '6' : '9', 0.5);
      text(s, ALPHA.charAt(e.name[i]!), x, y + 12, this.c(on ? 'q' : '7'), { scale: 3, align: 0.5, shadow: this.c('0') });
      if (on && this.blink) s.rect(x - 9, y + 35, 18, 2, this.c('q'));
      this.tx(']', x, y + 42, on ? '6' : '9', 0.5);
      this.hot.push({ x: x - 15, y: y - 8, w: 30, h: 32, act: () => { e.pos = i; e.name[i] = (e.name[i]! + 1) % ALPHA.length; this.sfx('tick'); } });
      this.hot.push({ x: x - 15, y: y + 24, w: 30, h: 32, act: () => { e.pos = i; e.name[i] = (e.name[i]! + ALPHA.length - 1) % ALPHA.length; this.sfx('tick'); } });
    }
    y += 62;
    s.rect(cx - 26, y, 52, 20, this.c('0')); s.rectO(cx - 26, y, 52, 20, this.c('i'));
    this.tx('OK', cx, y + 7, 'i', 0.5);
    this.zone({ x: cx - 34, y: y - 4, w: 68, h: 30 }, () => this.commitEntry());
  }

  private drawEnding(): void {
    const L = this.layout, cx = L.px + (L.pw >> 1);
    this.drawWorld(this.world, 0.8);
    let y = L.py + Math.round(L.ph * (L.ph >= 300 ? 0.16 : 0.05));
    this.tx('SILENT NIGHT', cx, y, 'q', 0.5, 2);
    y += 28;
    const w = Math.min(L.pw - 28, 270);
    ENDING.forEach((p, i) => { if (this.sceneT > 0.8 + i * 1.6) y = this.para(p, cx, y, w, i === 2 ? 'm' : '7', 11) + 8; });
    if (this.sceneT > 6) {
      const r = this.run, acc = r.fired ? Math.min(100, Math.round((r.hits / r.fired) * 100)) : 0;
      this.tx(`SCORE ${r.score}`, cx, y + 4, 'p', 0.5);
      this.tx(`CAUGHT ${r.caught}   SMASHED ${r.smashed}   AIM ${acc}%`, cx, y + 16, '8', 0.5);
      if (this.blink) this.tx(`LOOP ${this.loop + 2} AWAITS`, cx, L.py + L.ph - 30, '6', 0.5);
    }
  }

  // ------------------------------------------------------------------ cabinet
  private drawCabinet(): void {
    const L = this.layout, s = this.screen;
    const bottom = L.py + L.ph, right = L.px + L.pw;
    const body = this.c('a'), dark = this.c('z');
    const stripe = (x: number, y: number, w: number, h: number): void => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s.pset(x + i, y + j, this.c((((x + i + y + j) >> 2) & 1) ? 'l' : '7'));
    };
    if (L.py > 0) s.rect(0, 0, L.sw, L.py, dark);
    if (bottom < L.sh) { s.rect(0, bottom, L.sw, L.sh - bottom, body); stripe(0, bottom, L.sw, 3); s.rect(0, bottom + 3, L.sw, 1, dark); }
    if (L.px > 0) { s.rect(0, 0, L.px, L.sh, body); stripe(L.px - 3, 0, 3, L.sh); s.rect(L.px - 4, 0, 1, L.sh, dark); }
    if (right < L.sw) { s.rect(right, 0, L.sw - right, L.sh, body); stripe(right, 0, 3, L.sh); s.rect(right + 3, 0, 1, L.sh, dark); }
    // a garland of baubles down wide gutters
    for (const [gx, gw] of [[0, L.px - 4], [right + 4, L.sw - right - 4]] as const) {
      if (gw < 26) continue;
      const mx = gx + (gw >> 1);
      for (let y = 18, i = 0; y < L.sh - 16; y += 34, i++) {
        const keep = this.btnJingle.w && Math.abs(y - (this.btnJingle.y + this.btnJingle.h / 2)) < 44 && gx > 0;
        const top = this.btnPause.w && y < this.btnPause.y + this.btnPause.h + 14 && gx > 0;
        if (keep || top || (gx === 0 && L.touch && Math.abs(y - L.sh * 0.62) < 44)) continue;
        s.rect(mx, y - 12, 1, 8, dark);
        this.sp('orn', (i + (gx ? 3 : 0)) % 6, mx, y + Math.round(Math.sin(this.t * 1.5 + i) * 1));
      }
    }
    const play = this.scene === 'play' && this.world;
    if (L.touch && play) {
      this.drawButtons(this.world!);
      const stick = this.steer === 'stick';
      if (L.deck === 'sides' && L.px >= 34) {
        const mx = (L.px - 4) >> 1, my = Math.round(L.sh * 0.62);
        if (stick) {
          // the stick: which way your thumb is pushing
          s.circ(mx, my, 15, dark); s.circO(mx, my, 15, this.c('9'));
          s.circ(mx + Math.round(clamp(this.stickX, -1, 1) * 8), my, 7, this.c('l'));
          s.circ(mx + Math.round(clamp(this.stickX, -1, 1) * 8) - 1, my - 2, 3, this.c('m'));
          this.tx('{ }', mx, my + 21, '9', 0.5);
        } else { this.tx('{ }', mx, my - 6, '8', 0.5); this.tx('DRAG', mx, my + 5, '9', 0.5); }
      } else if (L.deck === 'bottom' && L.sh - L.safe.b - bottom >= 34) {
        const my = bottom + ((L.sh - L.safe.b - bottom) >> 1) - 3;
        this.tx(stick ? '{ SLIDE }' : '{ DRAG }', L.sw >> 1, my - 5, '8', 0.5);
        this.tx(this.saved.settings.autofire ? 'AUTO FIRE' : 'HOLD TO FIRE', L.sw >> 1, my + 6, '9', 0.5);
      }
      // a thumb stick floats: it is wherever the thumb came down, and it shows on the glass under it
      if (stick && this.thumb) {
        const tx = Math.round(this.thumb.x), ty = Math.round(this.thumb.y), r = clamp(Math.round(L.finger * 0.6), 9, 18);
        const kx = tx + Math.round(clamp(this.stickX, -1, 1) * r * 0.8);
        s.circO(tx, ty, r, this.c('9')); s.circO(tx, ty, r + 1, this.c('0'));
        s.circO(kx, ty, Math.max(3, r >> 1), this.c('q')); s.circO(kx, ty, Math.max(2, (r >> 1) - 1), this.c('l'));
      }
    } else if (bottom < L.sh && L.sh - L.safe.b - bottom >= 24) {
      const my = bottom + ((L.sh - L.safe.b - bottom) >> 1) - 2;
      const label = `${ERA[this.era].name} ~ ${CLIME[this.clime].name}`;
      this.tx(label, L.sw >> 1, my, 'p', 0.5);
      for (let i = 0; i < 3; i++) for (const d of [-1, 1]) this.sp('orn', (i * 2 + (d > 0 ? 1 : 0)) % 6, (L.sw >> 1) + d * (textW(label) / 2 + 14 + i * 16), my + 3);
    }
  }

  private drawButtons(w: World): void {
    const s = this.screen, j = this.btnJingle, p = this.btnPause;
    if (j.w) {
      const cx = j.x + (j.w >> 1), cy = j.y + (j.h >> 1), r = (j.w >> 1) - 1, has = w.run.jingles > 0;
      if (this.overlayBtns) { s.circO(cx, cy, r, this.c(has ? 'p' : '9')); s.circO(cx, cy, r - 1, this.c('0')); }
      else { s.circ(cx, cy + 1, r, this.c('z')); s.circ(cx, cy - 1, r - 2, this.c(has ? 'l' : '9')); s.circ(cx - 2, cy - 4, Math.max(2, r - 9), this.c(has ? 'm' : '8')); }
      text(s, '|', cx, cy - 8, this.c(has ? 'q' : 'a'), { scale: 2, align: 0.5, shadow: this.c('0') });
      this.tx(String(w.run.jingles), cx + r - 2, cy + r - 8, '6', 0.5);
      this.zone({ x: j.x - 8, y: j.y - 8, w: j.w + 16, h: j.h + 16 }, () => { this.tapJingle = true; });
    }
    if (p.w) {
      if (!this.overlayBtns) s.rect(p.x, p.y, p.w, p.h, this.c('z'));
      s.rectO(p.x, p.y, p.w, p.h, this.c('9'));
      this.tx('$', p.x + p.w / 2, p.y + ((p.h - 7) >> 1), '7', 0.5);
      this.zone({ x: p.x - 6, y: p.y - 6, w: p.w + 12, h: p.h + 12 }, () => this.pause());
    }
  }
}
