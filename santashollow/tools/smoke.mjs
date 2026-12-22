// Smoke test of the built game in a real browser: load dist/ in headless Chrome, let the bot play, and
// prove the simulation actually ran. A page that loads but never steps its world is a failure here.
//   node tools/smoke.mjs      (run `node tools/build.mjs` first; screenshots land in ../out/smoke/)
//   SMOKE_GPU=swiftshader|gl|none picks the browser's GPU mode (default: the screenshot tool's own)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');
const DIST = path.join(ROOT, 'dist'), OUT = path.join(REPO, 'out', 'smoke');
if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('smoke: dist/index.html is missing; run `node tools/build.mjs` first'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

/** Each case: a viewport, a query, how long to let it run, and what must be true of the snapshot afterwards. */
const CASES = [
  { name: 'title-desktop', size: '1280x720', query: 'mute=1&nosw=1', wait: '__game.frames > 30',
    check: (s) => s.scene === 'title' && s.outcome === 'menu' && s.touch === false && s.deck === 'none' },
  { name: 'play-desktop', size: '1280x720', query: 'autostart=1&seed=7&bot=0.9&mute=1&nosw=1', wait: '__game.snapshot().worldT > 6',
    check: (s) => s.scene === 'play' && s.outcome === 'playing' && s.worldT > 6 && s.kills > 0 && s.screen[0] > s.screen[1] },
  { name: 'play-phone-portrait', size: '412x915', touch: true, query: 'autostart=1&seed=11&bot=0.9&era=victorian&clime=beach&mute=1&nosw=1', wait: '__game.snapshot().worldT > 6',
    check: (s) => s.scene === 'play' && s.worldT > 6 && s.touch === true && s.deck === 'bottom' && s.screen[1] > s.screen[0] && s.era === 'victorian' && s.clime === 'beach' },
  { name: 'play-phone-landscape', size: '915x412', touch: true, query: 'autostart=1&seed=13&bot=0.9&era=modern&clime=mountain&mute=1&nosw=1', wait: '__game.snapshot().worldT > 6',
    check: (s) => s.scene === 'play' && s.worldT > 6 && s.touch === true && s.deck === 'sides' && s.era === 'modern' },
  { name: 'boss-tablet', size: '1024x768', touch: true, query: 'autostart=1&seed=5&bot=0.9&era=ancient&boss=krampus&mute=1&nosw=1', wait: '(function (s) { return s.boss && s.boss.hp < s.boss.max; })(__game.snapshot())',
    check: (s) => s.boss && s.boss.id === 'krampus' && s.boss.hp < s.boss.max },
  // real input: Enter leaves the title; holding Right and Space steers and fires; the first key unlocks audio
  { name: 'keyboard', size: '1280x720', query: 'seed=7&nosw=1', wait: '__game.frames > 40', keys: 'Enter:120,Enter:6500,ArrowRight:900,Space:500',
    // then listen for a second: with the context running, music and shots must put a signal on the output
    eval: `(async () => { let peak = 0; for (let i = 0; i < 40; i++) { peak = Math.max(peak, __game.audioLevel); await new Promise((ok) => setTimeout(ok, 25)); } return JSON.stringify(Object.assign(__game.snapshot(), { audio: __game.audio, peak: Math.round(peak * 1000) / 1000 })); })()`,
    note: (s) => `audio ${s.audio}, output peak ${s.peak}`,
    check: (s) => s.scene === 'play' && s.player && s.player[0] > s.field[2] / 2 + 40 && s.fired > 0 && s.audio === 'running' && s.peak > 0.01 && s.peak <= 1 },
  // each era has its own band: start it with a key and listen
  ...['victorian', 'modern', 'ancient'].map((era) => ({ name: 'audio-' + era, size: '960x540', query: `autostart=1&seed=7&bot=0.9&era=${era}&nosw=1`, wait: '__game.snapshot().phase === "trim"', keys: 'Space:200',
    eval: `(async () => { let peak = 0; for (let i = 0; i < 60; i++) { peak = Math.max(peak, __game.audioLevel); await new Promise((ok) => setTimeout(ok, 25)); } return JSON.stringify(Object.assign(__game.snapshot(), { audio: __game.audio, peak: Math.round(peak * 1000) / 1000 })); })()`,
    note: (s) => `audio ${s.audio}, output peak ${s.peak}`,
    check: (s) => s.era === era && s.audio === 'running' && s.peak > 0.01 && s.peak <= 1 })),
  // a finger on the title starts the game, and the layout switches to touch
  { name: 'tap-to-start', size: '412x915', touch: true, query: 'seed=7&mute=1&nosw=1', wait: '__game.frames > 40', click: '206,268',
    check: (s) => s.scene !== 'title' && s.touch === true },
  // a finger dragged across the playfield moves the sleigh with it (events are synthesised: no touchscreen here)
  { name: 'touch-drag', size: '412x915', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().phase === "trim" && __game.snapshot().worldT > 4',
    eval: `(async () => { const c = document.getElementById('screen'), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); const x0 = __game.snapshot().player[0]; ev('pointerdown', 150, 450); for (let i = 1; i <= 12; i++) { ev('pointermove', 150 + i * 8, 450); await nap(34); } await nap(120); const s = __game.snapshot(); ev('pointerup', 246, 450); return JSON.stringify(Object.assign(s, { moved: s.player[0] - x0 })); })()`,
    // 96 CSS px of finger is 64 game px on this screen; the sleigh should follow it, plus a little slide on snow
    check: (s) => s.scene === 'play' && s.moved >= 60 && s.moved <= 80 && s.fired > 0 },
  // sideways, the left thumb is a stick: push right and the sleigh keeps going right
  { name: 'touch-stick', size: '915x412', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().scene === "play" && __game.snapshot().worldT > 1',
    eval: `(async () => { const c = document.getElementById('screen'), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); const x0 = __game.snapshot().player[0]; ev('pointerdown', 250, 250); ev('pointermove', 300, 250); await nap(700); const s = __game.snapshot(); ev('pointerup', 300, 250); await nap(200); const rest = __game.snapshot().player[0]; await nap(300); return JSON.stringify(Object.assign(s, { moved: s.player[0] - x0, drift: __game.snapshot().player[0] - rest })); })()`,
    check: (s) => s.scene === 'play' && s.moved > 40 && Math.abs(s.drift) < 12 },
  // the service worker installs, and the game is in its cache under the build id (so it will start offline)
  { name: 'offline-cache', size: '412x915', touch: true, query: 'autostart=1&seed=3&bot=0.9&mute=1', wait: '__game.frames > 30',
    eval: `navigator.serviceWorker.ready.then(async (r) => { await new Promise((ok) => setTimeout(ok, 800)); const keys = await caches.keys(); const c = await caches.open(keys[0]); const hit = await caches.match(new URL('./', location.href).href); return JSON.stringify(Object.assign(__game.snapshot(), { sw: r.active && r.active.state, cache: keys.join(','), files: (await c.keys()).length, rootHit: !!hit, build: __game.build })); })`,
    check: (s) => s.sw === 'activated' && s.rootHit && s.files >= 7 && s.cache === 'santashollow-' + s.build },
  { name: 'south-pole', size: '540x960', query: 'autostart=1&seed=3&bot=0.9&stage=3&mute=1&nosw=1', wait: '__game.snapshot().worldT > 5',
    check: (s) => s.stage === 3 && s.worldT > 5 },
];

let failed = 0;
for (const c of CASES) {
  const png = path.join(OUT, c.name + '.png');
  const args = [path.join(REPO, 'tools', 'shot.mjs'), '--root', DIST, '--url', 'index.html?' + c.query, '--size', c.size, '--out', png,
    '--wait-for', `window.__game && (${c.wait})`, '--eval', c.eval ?? 'JSON.stringify(__game.snapshot())', '--timeout', '45000', '--strict'];
  if (c.keys) args.push('--keys', c.keys);
  if (c.click) args.push('--click', c.click);
  if (c.touch) args.push('--touch');
  if (process.env.SMOKE_GPU) args.push('--gpu', process.env.SMOKE_GPU); // e.g. swiftshader on a machine with no GPU
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 });
  let res = null, snap = null, why = '';
  try { res = JSON.parse(r.stdout); } catch { why = 'the screenshot tool printed no result: ' + (r.stderr || r.stdout).slice(-300); }
  if (res) {
    if (res.fatal) why = res.fatal;
    else if (res.errors.length) why = 'page errors: ' + res.errors.join(' | ').slice(0, 400);
    else {
      try { snap = JSON.parse(res.eval); } catch { why = 'no snapshot came back'; }
      if (snap && !c.check(snap)) why = 'check failed: ' + JSON.stringify(snap);
    }
  }
  if (why) { failed++; console.log(`FAIL ${c.name} (${c.size}): ${why}`); }
  else console.log(`ok   ${c.name} (${c.size}${c.touch ? ' touch' : ''}): scene ${snap.scene}/${snap.phase ?? '-'}, screen ${snap.screen.join('x')}, deck ${snap.deck}, world ${snap.worldT}s, score ${snap.score}, kills ${snap.kills}${c.note ? ', ' + c.note(snap) : ''}`);
}
console.log(failed ? `smoke: ${failed} of ${CASES.length} failed` : `smoke: all ${CASES.length} passed (screenshots in out/smoke/)`);
process.exit(failed ? 1 : 0);
