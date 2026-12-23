// Static game data: eras (weapon + look + sound), climes (physics twist), chapters (places) and bosses.
// A run is era x clime, played through four chapters with two interlude bosses.

export type EraId = 'classic' | 'victorian' | 'modern' | 'ancient';
export type ClimeId = 'snow' | 'beach' | 'mountain';
export type ChapterId = 'north' | 'misfit' | 'south' | 'hollow';
export type BossId = 'fruitcake' | 'assembled' | 'atnas' | 'krampus' | 'tangle' | 'marley' | 'inflatable' | 'yulecat'
  | 'snowglobe' | 'sandyclaws' | 'yeti';

export const ERAS: readonly EraId[] = ['classic', 'victorian', 'modern', 'ancient'];
export const CLIMES: readonly ClimeId[] = ['snow', 'beach', 'mountain'];

export interface WeaponDef {
  name: string;
  /** Seconds between shots, per power level 1..3. */
  cooldown: readonly [number, number, number];
  /** Max live shots per power level (the arcade restraint). */
  maxShots: readonly [number, number, number];
  /** Shots per trigger pull, per power level. */
  count: readonly [number, number, number];
  speed: number;
  damage: number;
  /** Half-angle of the fan in radians, per power level. */
  spread: readonly [number, number, number];
  /** Passes through enemies, hitting each once. */
  pierce: boolean;
  /** Blast radius on impact, per power level (0 = none). */
  splash: readonly [number, number, number];
  /** Sprite key of the projectile. */
  shot: string;
}

export interface EraDef {
  id: EraId;
  name: string;
  year: string;
  blurb: string;
  weapon: WeaponDef;
  boss: BossId;
  /** Post filter drawn over the frame. */
  filter: 'scanlines' | 'plate' | 'glitch' | 'torch';
}

export const ERA: Record<EraId, EraDef> = {
  classic: {
    id: 'classic', name: 'CLASSIC', year: '1982', blurb: 'TWO SHOTS ON SCREEN. NO EXCUSES.',
    weapon: { name: 'SNOWBALL BLASTER', cooldown: [0.13, 0.12, 0.11], maxShots: [2, 3, 4], count: [1, 1, 2], speed: 350, damage: 1,
      spread: [0, 0, 0], pierce: false, splash: [0, 0, 0], shot: 'shot_ball' },
    boss: 'tangle', filter: 'scanlines',
  },
  victorian: {
    id: 'victorian', name: 'VICTORIAN', year: '1843', blurb: 'STEAM MORTAR. SLOW, HEAVY, SPLASHY.',
    weapon: { name: 'PLUM PUDDING MORTAR', cooldown: [0.5, 0.44, 0.38], maxShots: [3, 3, 4], count: [1, 1, 1], speed: 250, damage: 2,
      spread: [0, 0, 0], pierce: false, splash: [20, 26, 32], shot: 'shot_pud' },
    boss: 'marley', filter: 'plate',
  },
  modern: {
    id: 'modern', name: 'MODERN', year: '20XX', blurb: 'LED SPRAYER. MANY SMALL REGRETS.',
    weapon: { name: 'LED SPRAYER', cooldown: [0.085, 0.075, 0.065], maxShots: [14, 18, 22], count: [1, 2, 2], speed: 390, damage: 0.3,
      spread: [0.05, 0.09, 0.13], pierce: false, splash: [0, 0, 0], shot: 'shot_led' },
    boss: 'inflatable', filter: 'glitch',
  },
  ancient: {
    id: 'ancient', name: 'ANCIENT', year: 'SOLSTICE', blurb: 'ICICLE JAVELIN. GOES THROUGH THINGS.',
    weapon: { name: 'ICICLE JAVELIN', cooldown: [0.4, 0.34, 0.3], maxShots: [3, 4, 6], count: [1, 1, 2], speed: 300, damage: 1.5,
      spread: [0, 0, 0], pierce: true, splash: [0, 0, 0], shot: 'shot_ice' },
    boss: 'yulecat', filter: 'torch',
  },
};

export interface ClimeDef {
  id: ClimeId;
  name: string;
  blurb: string;
  boss: BossId;
  /** Player horizontal acceleration in px/s^2; Infinity = instant (no sliding). */
  accel: number;
  /** Peak wind acceleration on shots and falling things, px/s^2. */
  wind: number;
  /** Shots melt after this fraction of the playfield height (1 = never). */
  range: number;
  /** Fire-rate multiplier on weapon cooldowns. */
  cooldownMul: number;
  /** Every shot repeats once after this many seconds, much weaker (0 = off). */
  echo: number;
  /** Ground relief in px (0 = flat). */
  relief: number;
}

export const CLIME: Record<ClimeId, ClimeDef> = {
  snow: { id: 'snow', name: 'SNOW', blurb: 'ICY FOOTING. GUSTS BEND YOUR SHOTS.', boss: 'snowglobe', accel: 1600, wind: 45, range: 1, cooldownMul: 1, echo: 0, relief: 0 },
  beach: { id: 'beach', name: 'BEACH', blurb: 'SNOWBALLS MELT ON THE WAY UP. SHOOT FAST, SHOOT CLOSE.', boss: 'sandyclaws', accel: Infinity, wind: 0, range: 0.6, cooldownMul: 0.9, echo: 0, relief: 0 },
  mountain: { id: 'mountain', name: 'MOUNTAIN', blurb: 'SLOPES, ROCKFALL, AND AN ECHO.', boss: 'yeti', accel: Infinity, wind: 0, range: 1, cooldownMul: 1.15, echo: 0.38, relief: 22 },
};

export interface ChapterDef {
  id: ChapterId;
  name: string;
  card: string;
  /** Ornaments needed to light the star and call the boss. */
  quota: number;
  boss: BossId;
  song: string;
  /** The world is drawn upside down. */
  flipped: boolean;
}

export const CHAPTER: Record<ChapterId, ChapterDef> = {
  north: { id: 'north', name: 'THE NORTH POLE', quota: 6, boss: 'fruitcake', song: 'jingle', flipped: false,
    card: 'THE WORKSHOP IS ON STRIKE AND THE TREE HAS BEEN STRIPPED BARE. SHOOT THE THIEVES. CATCH WHAT FALLS. TRIM IT BACK.' },
  misfit: { id: 'misfit', name: 'MISFIT ISLE', quota: 10, boss: 'assembled', song: 'sugarplum', flipped: false,
    card: 'WHERE REJECTED TOYS GO TO HOLD GRUDGES. NONE OF THEM WORK. ALL OF THEM BITE.' },
  south: { id: 'south', name: 'THE SOUTH POLE', quota: 10, boss: 'atnas', song: 'elgnij', flipped: true,
    card: 'NOBODY WRITES TO THE SOUTH POLE. SOMEBODY ANSWERS ANYWAY. EVERYTHING IS UPSIDE DOWN HERE. INCLUDING YOU.' },
  hollow: { id: 'hollow', name: 'THE HOLLOW', quota: 12, boss: 'krampus', song: 'godrest', flipped: false,
    card: 'UNDER EVERY CHIMNEY THERE IS A DEEPER ONE. HE HAS BEEN KEEPING THE OTHER LIST.' },
};

export interface BossMeta { name: string; tag: string; hp: number; score: number; song: string; after?: string }

export const BOSS: Record<BossId, BossMeta> = {
  fruitcake: { name: 'THE ETERNAL FRUITCAKE', tag: 'REGIFTED SINCE 1987. STILL MOIST.', hp: 70, score: 5000, song: 'mountainking',
    after: 'IT IS NOT DEAD. IT HAS SIMPLY BEEN REGIFTED.' },
  assembled: { name: 'THE ASSEMBLED', tag: 'SOME ASSEMBLY WAS REQUIRED. NOBODY ASKED.', hp: 90, score: 7000, song: 'mountainking',
    after: 'BATTERIES WERE NEVER INCLUDED.' },
  atnas: { name: 'ATNAS', tag: 'HE SEES YOU WHEN YOU ARE SLEEPING. THAT IS ALL HE DOES.', hp: 110, score: 10000, song: 'bells',
    after: 'HIS LIST HAD ONE NAME ON IT. IT WAS SPELLED BACKWARDS. IT WAS YOURS.' },
  krampus: { name: 'KRAMPUS', tag: 'YOU ARE ON THE LIST.', hp: 170, score: 25000, song: 'bells',
    after: 'HE WAS ONLY EVER COLLECTING OVERDUE COOKIES.' },
  tangle: { name: 'THE TANGLE', tag: 'IT WORKED WHEN YOU PUT IT AWAY.', hp: 60, score: 6000, song: 'mountainking' },
  marley: { name: 'MARLEY', tag: 'DEAD AS A DOOR-NAIL. BILLING DISPUTES PENDING.', hp: 70, score: 6000, song: 'mountainking' },
  inflatable: { name: 'THE INFLATABLE', tag: 'FOURTEEN FEET OF LAWN-BASED FESTIVITY.', hp: 80, score: 6000, song: 'mountainking' },
  yulecat: { name: 'THE YULE CAT', tag: 'NEW CLOTHES OR ELSE.', hp: 75, score: 6000, song: 'mountainking' },
  snowglobe: { name: 'THE ABOMINABLE SNOW GLOBE', tag: 'DO NOT SHAKE.', hp: 85, score: 8000, song: 'mountainking' },
  sandyclaws: { name: 'SANDY CLAWS', tag: 'MAKING A LIST. PINCHING IT TWICE.', hp: 85, score: 8000, song: 'mountainking' },
  yeti: { name: 'THE YODEL YETI', tag: 'YODEL-AY-HEE-WHO GOES THERE.', hp: 85, score: 8000, song: 'mountainking' },
};

export interface StageDef { chapter: ChapterId; boss: BossId; bossOnly: boolean; title: string }

/** The six stages of a run for an era and clime: four chapters and two interlude bosses. */
export function stagesFor(era: EraId, clime: ClimeId): StageDef[] {
  const ch = (id: ChapterId): StageDef => ({ chapter: id, boss: CHAPTER[id].boss, bossOnly: false, title: CHAPTER[id].name });
  return [
    ch('north'),
    ch('misfit'),
    { chapter: 'misfit', boss: ERA[era].boss, bossOnly: true, title: 'A ' + ERA[era].name + ' INTERRUPTION' },
    ch('south'),
    { chapter: 'south', boss: CLIME[clime].boss, bossOnly: true, title: 'SOMETHING IN THE ' + CLIME[clime].name },
    ch('hollow'),
  ];
}

export interface Difficulty {
  name: string; lives: number; speed: number; fire: number; hp: number;
  /** How much of the opening stages' gentleness (CALM) this setting keeps, 0..1. */
  ease: number;
}
export const DIFFICULTY: readonly Difficulty[] = [
  { name: 'ELF', lives: 5, speed: 0.82, fire: 0.65, hp: 0.8, ease: 1 },
  { name: 'SANTA', lives: 3, speed: 1, fire: 1, hp: 1, ease: 1 },
  { name: 'KRAMPUS', lives: 2, speed: 1.18, fire: 1.4, hp: 1.25, ease: 0.4 },
];

/** How much each stage of the first loop holds back, 1 = a lot, 0 = nothing. The first stage is where people
 *  learn the game with a thumb on glass, so it is slow, sparse and forgiving; the ramp is gone by the fifth. */
export const CALM: readonly number[] = [1, 0.7, 0.45, 0.25, 0, 0];

/** Reference playfield: sizes and speeds are authored against this and scaled to the real one. */
export const REF_W = 240;
export const REF_H = 340;
export const STEP = 1 / 60;
