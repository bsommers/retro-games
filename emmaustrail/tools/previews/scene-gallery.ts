// Gallery of the scene renderer. Hash picks the page: #terrains #kinds #eras #weather #landmarks #narrow #wide #tall
import type { BossId, LandmarkId, MapPoint, PartySprite, PropId, SceneSpec, Sprite, SpriteBank, Terrain } from '../../src/core/types.ts';
import { createSceneRenderer } from '../../src/gfx/scene.ts';

function blockSprite(size: number, colour: string): Sprite {
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = '';
    for (let x = 0; x < size; x++) {
      const inset = y < size / 4 ? Math.round(size / 4) : 3;
      if (x < inset || x >= size - inset) row += '.';
      else if (y > size / 3 && y < size / 2 && (Math.abs(x - size * 0.35) < 2 || Math.abs(x - size * 0.65) < 2)) row += 'e';
      else row += x < inset + 2 ? 'b' : 'a';
    }
    rows.push(row);
  }
  return { w: size, h: size, rows, pal: { a: colour, b: '#201828', e: '#fff4a0' } };
}
const sprites = {
  bosses: { frontdesk: blockSprite(48, '#8a5ac0'), krampus: blockSprite(48, '#a04040') },
  props: { gpu: blockSprite(20, '#40a070') },
} as unknown as SpriteBank;

const ok: PartySprite = { alive: true, ill: false, misfit: false };
const five: PartySprite[] = [ok, ok, { ...ok, ill: true }, { ...ok, misfit: true }, ok];
const base: SceneSpec = {
  kind: 'trail', era: 'classic', route: 'snow', terrain: 'plains', weather: 'clear', time: 'day', moving: true,
  party: five, mood: 'normal', progress: 0.4, seed: 1234,
};
const map: MapPoint[] = ([
  ['Gateway', 0, 'start'], ['Port Latency', 0.14, 'town'], ['Old Mast', 0.27, 'landmark'], ['The Ford', 0.38, 'obstacle'],
  ['Cold Cache', 0.52, 'town'], ['Deprecation Pass', 0.68, 'boss'], ['Last Inn', 0.83, 'town'], ['Polar Sanctuary', 1, 'destination'],
] as const).map(([name, t, kind]) => ({ name, t, kind, passed: t <= 0.4 }));

type Shot = [string, Partial<SceneSpec>];
const terrains: Terrain[] = ['plains', 'forest', 'city', 'desert', 'beach', 'sea', 'mountain', 'snow', 'ice', 'swamp'];
const marks: LandmarkId[] = ['town', 'hotel', 'store', 'datacenter', 'shrine', 'bridge', 'firewall', 'tollbooth', 'lighthouse', 'igloo',
  'cabin', 'cave', 'dock', 'island', 'tower', 'ruins', 'conference', 'monolith', 'station', 'memorial'];
const bosses: BossId[] = ['frontdesk', 'krampus'];
const prop: PropId = 'gpu';

const pages: Record<string, Shot[]> = {
  terrains: terrains.map((terrain): Shot => [terrain, { terrain, caption: terrain }]).concat([
    ['forest night', { terrain: 'forest', time: 'night' }], ['city dusk', { terrain: 'city', time: 'dusk' }],
  ]),
  kinds: [
    ['title', { kind: 'title', time: 'dusk', moving: false }],
    ['place hotel', { kind: 'place', landmark: 'hotel', terrain: 'city', time: 'dusk', caption: 'Port Latency' }],
    ['boss', { kind: 'boss', boss: bosses[0]!, terrain: 'city', time: 'night', caption: 'Front Desk' }],
    ['prop', { kind: 'prop', prop, terrain: 'desert' }],
    ['map', { kind: 'map', map, caption: 'The north road' }],
    ['memorial', { kind: 'memorial', terrain: 'mountain', caption: 'Here lies Softmax' }],
    ['ending festive', { kind: 'ending', mood: 'festive' }],
    ['ending grim', { kind: 'ending', mood: 'grim', terrain: 'desert' }],
    ['ending dark', { kind: 'ending', mood: 'dark', terrain: 'ice' }],
    ['ending normal', { kind: 'ending', terrain: 'snow' }],
    ['trail dark', { mood: 'dark', terrain: 'ice', time: 'night', landmark: 'monolith' }],
    ['trail festive', { mood: 'festive', time: 'dusk', landmark: 'conference' }],
  ],
  eras: (['classic', 'victorian', 'modern', 'ancient'] as const).flatMap((era): Shot[] => [
    [`${era} day`, { era, landmark: 'town', terrain: 'plains' }],
    [`${era} dusk`, { era, landmark: 'hotel', terrain: 'city', time: 'dusk' }],
    [`${era} night`, { era, landmark: 'cabin', terrain: 'forest', time: 'night' }],
  ]),
  weather: (['clear', 'rain', 'fog', 'heat', 'snow', 'storm', 'aurora'] as const).map((weather): Shot => [weather, { weather, terrain: weather === 'heat' ? 'desert' : weather === 'aurora' || weather === 'snow' ? 'snow' : 'plains' }])
    .concat([['dawn', { time: 'dawn', terrain: 'mountain' }], ['night', { time: 'night', terrain: 'desert' }], ['grim', { mood: 'grim' }]]),
  landmarks: marks.map((landmark): Shot => [landmark, {
    landmark, party: five.slice(0, 3), terrain: landmark === 'igloo' || landmark === 'station' ? 'snow' : 'plains',
    time: landmark === 'lighthouse' ? 'night' : landmark === 'tower' ? 'dusk' : 'day',
  }]),
};
pages['narrow'] = [...pages['kinds']!.slice(0, 7), pages['kinds']![8]!, ['hotel', { landmark: 'hotel', caption: 'A very long waypoint name indeed' }], ['place small', { kind: 'place', landmark: 'datacenter' }]];

const app = document.getElementById('app')!;
const name = location.hash.slice(1) || 'terrains';
const single = name === 'wide' || name === 'tall';

function add(label: string, over: Partial<SceneSpec>, cssW: string, cssH: string, host: HTMLElement): void {
  const cell = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `display:block;width:${cssW};height:${cssH}`;
  const tag = document.createElement('div');
  tag.textContent = label;
  tag.style.cssText = 'color:#ccc;font:10px monospace;line-height:12px';
  cell.append(canvas, tag);
  host.append(cell);
  const r = createSceneRenderer(canvas, sprites);
  r.setScene({ ...base, ...over });
  r.start();
}

app.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-content:flex-start;overflow:hidden';
if (single) {
  add('wide-short', { landmark: 'hotel', time: 'dusk', caption: 'Port Latency' }, '390px', name === 'wide' ? '162px' : '390px', app);
} else {
  const shots = pages[name] ?? pages['terrains']!;
  const cols = name === 'narrow' ? 5 : name === 'landmarks' ? 4 : 3;
  const cellW = Math.floor((innerWidth - (cols - 1) * 4) / cols);
  const rows = Math.ceil(shots.length / cols);
  const cellH = name === 'narrow' ? cellW : Math.floor(innerHeight / rows) - 16;
  for (const [label, over] of shots) add(label, over, `${cellW}px`, `${cellH}px`, app);
}
// #wide also shows the title silhouette and the map at phone width, below the wide-short box.
if (name === 'wide') {
  add('title', { kind: 'title', time: 'dusk', moving: false }, '390px', '162px', app);
  add('map', { kind: 'map', map, caption: 'The north road' }, '390px', '162px', app);
}
