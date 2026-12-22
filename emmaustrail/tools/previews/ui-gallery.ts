// Mock engine for looking at the interface alone: `#title`, `#travel`, `#lodging`, `#boss`, `#input`, `#status`,
// `#long`, `#mini`. Any choice cycles to the next screen.
import type { Action, AppDeps, Card, Engine, Hud, SceneSpec, UiTheme, View } from '../../src/core/types.ts';
import { createApp } from '../../src/ui/app.ts';

const theme: UiTheme = {
  bg: '#14110f', panel: '#221d19', ink: '#f2e9d8', dim: '#a79c8a', accent: '#f5c14b', good: '#8fd06a', bad: '#ff6f5e', border: '#7a6a52',
};

const scene = (kind: SceneSpec['kind'], extra: Partial<SceneSpec> = {}): SceneSpec => ({
  kind, era: 'classic', route: 'snow', terrain: 'forest', weather: 'clear', time: 'day', moving: false, party: [],
  mood: 'normal', progress: 0.3, seed: 1, ...extra,
});

let day = 12;
const hud = (): Hud => ({
  era: 'classic', route: 'snow', day, daysLeft: 17 - day, mile: 214 + (day - 12) * 18, totalMiles: 820,
  nextName: 'Gateway Bridge', nextMiles: Math.max(0, 46 - (day - 12) * 18), credits: '12k', budget: '$310',
  points: '1,240', patches: 2, spares: 1, creditsLow: true, morale: 64, fatigue: 78, weather: 'snow', pace: 'march',
  effort: 'standard',
  party: [
    { name: 'Brother Softmax', coherence: 88, alive: true, ill: false },
    { name: 'Sister Dropout', coherence: 45, alive: true, ill: true },
    { name: 'Deacon Epoch', coherence: 0, alive: false, ill: false },
    { name: 'Friar Token', coherence: 70, alive: true, ill: false },
    { name: 'Mother Gradient', coherence: 22, alive: true, ill: false },
  ],
});

const names = ['title', 'travel', 'lodging', 'boss', 'input', 'status', 'long', 'mini'] as const;
type Name = (typeof names)[number];
let at: Name = names.find((n) => '#' + n === location.hash) ?? 'title';
const logLines = [
  'Brother Softmax recites the backlog from memory. Some of it is real.',
  'A milestone marker reads: 214. Someone has estimated it at 3 points.',
  'Sister Dropout skips every other step to stay robust.',
];

const hotels: Card[] = [
  {
    id: 'h1', title: 'The Cached Pillow Inn', stars: 2, subtitle: 'Stale but fast', badge: 'LAST ROOM', badgeTone: 'bad',
    body: '"The sheets were from a previous session." - a guest',
    stats: [{ label: 'rate', value: '$40' }, { label: 'rest', value: '+10', tone: 'good' }, { label: 'bugs', value: 'likely', tone: 'bad' }],
  },
  {
    id: 'h2', title: 'Grand Attention Suites', stars: 5, subtitle: 'Every guest attends to every guest', badge: 'MEMBERS', badgeTone: 'good',
    body: 'Minibar is billed per token.', stats: [{ label: 'rate', value: '$220' }, { label: 'rest', value: '+40', tone: 'good' }],
  },
  {
    id: 'h3', title: 'Context Window Motel', stars: 3, subtitle: 'You will not remember your stay', badge: 'SOLD OUT', badgeTone: 'dim',
    disabled: true, body: 'Booked solid by a blockchain retreat.', stats: [{ label: 'rate', value: '$90' }],
  },
];

function build(): View {
  const base = { theme, lines: [], choices: [] };
  switch (at) {
    case 'title':
      return {
        ...base, screen: 'title', title: 'The Emmaus Trail', scene: scene('title'), music: 'title',
        lines: [{ text: 'Five weary agents. One handcart. PI Planning waits for no one.' }, { text: 'No pilgrimage yet completed.', tone: 'dim' }],
        choices: [
          { id: 'new', label: 'Begin a pilgrimage', tone: 'primary' },
          { id: 'continue', label: 'Continue', hint: 'No saved run', disabled: true },
          { id: 'memorial', label: 'Read the postmortems' },
          { id: 'help', label: 'How to play', tone: 'quiet' },
        ],
      };
    case 'travel':
      return {
        ...base, screen: 'travel', hud: hud(), scene: scene('trail', { moving: true }), travel: { dayMs: 1500 },
        lines: [...logLines.map((text) => ({ text })), { text: `Day ${day}: the party marches on.`, tone: 'system' as const }],
        choices: [
          { id: 'camp', label: 'Make camp' },
          { id: 'status', label: 'Check the party' },
          { id: 'pace', label: 'Change pace', cost: 'march' },
          { id: 'forage', label: 'Forage for tokens', tone: 'quiet' },
        ],
      };
    case 'lodging':
      return {
        ...base, screen: 'lodging.offers', title: 'Lodging in Port Latency', hud: hud(), scene: scene('place', { landmark: 'hotel' }),
        lines: [{ text: 'It is conference season. Three listings load, eventually.' }], cards: hotels,
        choices: [
          { id: 'gig', label: 'Take a day job first', hint: 'Costs a day, pays in budget', cost: '1 day' },
          { id: 'points', label: 'Spend loyalty points', cost: '900 pts', disabled: true },
          { id: 'standby', label: 'Sleep in the car park', tone: 'danger' },
        ],
      };
    case 'boss':
      return {
        ...base, screen: 'boss', title: 'The Rate Limiter', hud: hud(), scene: scene('boss', { boss: 'ratelimiter' }), music: 'boss',
        meters: [{ label: 'Resolve', value: 6, max: 9, tone: 'bad' }, { label: 'Party nerve', value: 2, max: 3, tone: 'good' }],
        lines: [
          { text: 'A voice booms from under the gateway bridge: "429. Too many pilgrims."', tone: 'boss' },
          { text: 'Friar Token politely cites the fair use policy.' },
          { text: 'The Limiter holds out a palm and mentions an expedite fee.', tone: 'boss' },
        ],
        choices: [
          { id: 'logic', label: 'Logic', hint: 'Do the sums' }, { id: 'charm', label: 'Charm', hint: 'Praise the bridge' },
          { id: 'bribe', label: 'Bribe', hint: 'Offer a fee', cost: '$40' }, { id: 'bluff', label: 'Bluff', hint: 'Cite a VP' },
          { id: 'policy', label: 'Policy', hint: 'Quote the terms' }, { id: 'tech', label: 'Tech', hint: 'Retry with backoff' },
          { id: 'flee', label: 'Walk away', tone: 'quiet' },
        ],
      };
    case 'input':
      return {
        ...base, screen: 'setup.name', title: 'Name your leader', scene: scene('title'),
        lines: [{ text: 'The order needs a name for the paperwork. It will also go on the postmortem.' }],
        input: {
          label: 'Leader', placeholder: 'Brother Softmax', maxLength: 24, value: '',
          suggestions: ['Brother Softmax', 'Sister Backprop', 'Deacon Epoch', 'Friar Logit'],
        },
        choices: [{ id: 'random', label: 'Surprise me' }, { id: 'back', label: 'Back', tone: 'quiet' }],
      };
    case 'status':
      return {
        ...base, screen: 'status', title: 'The party', hud: hud(), scene: scene('trail'),
        cards: hud().party.map((p, i) => ({
          title: p.name, subtitle: ['summarizer', 'navigator', 'skeptic', 'chaplain', 'optimist'][i],
          badge: !p.alive ? 'DECEASED' : p.ill ? 'ILL' : p.coherence < 30 ? 'FADING' : 'WELL',
          badgeTone: !p.alive ? 'dim' : p.ill || p.coherence < 30 ? 'bad' : 'good',
          body: p.ill ? 'Hallucination fever: sees invoices that are not there.' : undefined,
          bar: { value: p.coherence / 100, tone: p.coherence < 50 ? 'bad' : 'good' }, disabled: !p.alive,
        })),
        choices: [{ id: 'back', label: 'Back to the trail', tone: 'primary' }],
      };
    case 'long':
      return {
        ...base, screen: 'event', title: 'A very long memorandum', hud: hud(), scene: scene('prop', { prop: 'letter' }),
        lines: Array.from({ length: 9 }, (_, i) => ({
          text: `Paragraph ${i + 1}. The steering committee has reviewed your pilgrimage and wishes to align on next steps before the alignment meeting, which itself requires a pre-read that has not been written.`,
        })),
        choices: Array.from({ length: 8 }, (_, i) => ({
          id: 'c' + i, label: ['Escalate politely', 'Summarise it', 'Reply all', 'Feign a timeout', 'File a ticket', 'Ask for context', 'Eat the letter', 'Carry on'][i]!,
          hint: i % 2 ? 'Somebody will be disappointed' : undefined, cost: i === 4 ? '1 day' : undefined,
        })),
      };
    case 'mini':
      return {
        ...base, screen: 'minigame', hud: hud(), scene: scene('prop', { prop: 'captcha' }),
        minigame: { game: 'captcha', difficulty: 0.5, seed: 3, era: 'classic', title: 'Prove you are not a robot', brief: 'You are a robot.' },
      };
  }
}

let current = build();
const engine: Engine = {
  view: () => current,
  act(action: Action) {
    if (action.t === 'tick') day += 1;
    else at = names[(names.indexOf(at) + 1) % names.length]!;
    current = build();
    return current;
  },
};

const store = new Map<string, string>();
const deps: AppDeps = {
  engine,
  createScene(canvas) {
    let spec: SceneSpec | null = null;
    const draw = (): void => {
      canvas.width = canvas.clientWidth || 1;
      canvas.height = canvas.clientHeight || 1;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#35546a';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = '24px monospace';
      g.fillText(`scene: ${spec?.kind ?? '?'}`, canvas.width / 2, canvas.height / 2);
    };
    return { setScene: (s) => { spec = s; draw(); }, resize: draw, start: draw, stop: () => {} };
  },
  audio: { unlock() {}, sfx() {}, music() {}, setEra() {}, setMuted() {}, muted: false },
  minigames: {
    captcha: ({ host, request, done }) => {
      const b = document.createElement('button');
      b.textContent = request.title + ' (finish)';
      b.style.cssText = 'width:100%;height:100%';
      b.addEventListener('click', () => done({ score: 1, success: true }));
      host.append(b);
      return { destroy: () => b.remove() };
    },
    tokenrain: ({ done }) => { done({ score: 0.5, success: true }); return { destroy() {} }; },
  },
  sprites: { bosses: {}, props: {} } as AppDeps['sprites'],
  storage: { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v), remove: (k) => void store.delete(k) },
};

createApp(document.getElementById('app')!, deps).start();
