// Runs every era, piece and effect once and reports how many sources were started.
import { createAudio } from '../../src/audio/audio.ts';
import type { AudioDebug } from '../../src/audio/audio.ts';
import { badBars } from '../../src/audio/songs.ts';
import type { EraId, MusicId, SfxId } from '../../src/core/types.ts';

const ERAS: EraId[] = ['classic', 'victorian', 'modern', 'ancient'];
const TRACKS: MusicId[] = ['title', 'trail', 'town', 'boss', 'dirge', 'victory', 'dark'];
const EFFECTS: SfxId[] = ['select', 'confirm', 'deny', 'step', 'coin', 'spend', 'hurt', 'sick', 'cure', 'death',
  'arrive', 'book', 'boss', 'hit', 'miss', 'win', 'lose', 'type', 'alert'];

const audio = createAudio();
const debug = (audio as unknown as { debug: AudioDebug }).debug;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

audio.music('title'); // remembered until unlock
audio.sfx('select'); // no-op until unlock
const before = debug.starts;
audio.unlock();

const silent: string[] = [];
for (const era of ERAS) {
  audio.setEra(era);
  for (const id of TRACKS) {
    const n = debug.starts;
    audio.music(null);
    audio.music(id);
    await pause(60);
    if (debug.starts === n && era === 'classic' && id !== 'dark') silent.push('music:' + id);
  }
}
audio.music(null);
await pause(200);
for (const id of EFFECTS) {
  debug.reset();
  const n = debug.starts;
  audio.sfx(id);
  if (debug.starts === n) silent.push('sfx:' + id);
}
debug.reset();
const n = debug.starts;
for (let i = 0; i < 200; i++) audio.sfx('type');
const burst = debug.starts - n;
audio.setMuted(true);
const muted = audio.muted;
audio.setMuted(false);

const problems = [...debug.errors, ...badBars, ...silent];
if (before !== 0) problems.push('started before unlock');
if (burst > 1) problems.push('type not rate limited: ' + burst);
if (!muted || audio.muted) problems.push('muted flag wrong');
const report = `audio starts=${debug.starts} state=${debug.state()} problems=${problems.length}`;
console.log(report, problems.join('; '));
if (problems.length) console.error(problems.join('; '));
document.title = report;
document.getElementById('app')!.textContent = report;
document.getElementById('app')!.style.color = '#fff';
