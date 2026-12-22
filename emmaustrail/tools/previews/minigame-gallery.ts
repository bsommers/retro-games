// One minigame, chosen by the hash: #captcha-easy, #captcha-hard, #tokenrain-easy, #tokenrain-hard.
// The result of done() lands in document.title and the console. Sprites here are stand-ins.
import type { AudioApi, MinigameId, PropId, Sprite, SpriteBank, UiTheme } from '../../src/core/types.ts';
import { MINIGAMES } from '../../src/minigames/index.ts';

const IDS: PropId[] = [
  'tokens', 'gpu', 'patch', 'keycard', 'captcha', 'postmortem', 'backlog', 'coffee', 'error', 'flame',
  'letter', 'cable', 'penguin', 'goat', 'drone', 'vacuum', 'bedbug', 'minibar', 'badge', 'map',
];

/** A distinct blob per id: a shape and a colour. 'map' is left out to show the missing-sprite tile. */
function standIn(i: number): Sprite {
  const rows = Array.from({ length: 20 }, (_, y) =>
    Array.from({ length: 20 }, (_, x) => {
      const dx = x - 9.5;
      const dy = y - 9.5;
      const shapes = [Math.hypot(dx, dy) < 8, Math.max(Math.abs(dx), Math.abs(dy)) < 7, Math.abs(dx) + Math.abs(dy) < 9,
        Math.abs(dx) < (y - 1) / 2 && y < 18, (Math.abs(dx) < 3 || Math.abs(dy) < 3) && Math.max(Math.abs(dx), Math.abs(dy)) < 9];
      if (!shapes[i % shapes.length]) return '.';
      return Math.hypot(dx, dy) < 3 ? 'b' : 'a';
    }).join(''));
  return { w: 20, h: 20, rows, pal: { a: `hsl(${(i * 67) % 360} 75% 60%)`, b: '#202028' } };
}

const sprites = {
  bosses: {},
  props: Object.fromEntries(IDS.map((id, i) => [id, standIn(i)]).filter(([id]) => id !== 'map')),
} as unknown as SpriteBank;
const theme: UiTheme = {
  bg: '#14121c', panel: '#221f30', ink: '#f1ead8', dim: '#a39cb5', accent: '#f5c14b', good: '#6fd08c', bad: '#e8645a', border: '#4a4461',
};
const audio: AudioApi = { unlock() {}, sfx() {}, music() {}, setEra() {}, setMuted() {}, muted: true };

const [name = 'captcha', level = 'easy'] = location.hash.slice(1).split('-');
const game: MinigameId = name === 'tokenrain' ? 'tokenrain' : 'captcha';
const host = document.getElementById('app')!;
const handle = MINIGAMES[game]({
  host, theme, audio, sprites,
  request: {
    game, era: 'classic', seed: 1234, difficulty: level === 'hard' ? 0.9 : 0.15,
    title: game === 'captcha' ? 'Prove you are not a robot' : 'Forage for free-tier tokens',
    brief: game === 'captcha'
      ? 'The booking site will not release the room until it is satisfied.'
      : 'Catch what falls from the promotional cloud. Not all of it is real.',
  },
  done(result) {
    document.title = `done ${JSON.stringify(result)}`;
    console.log(document.title);
  },
});
Object.assign(window, { handle });
