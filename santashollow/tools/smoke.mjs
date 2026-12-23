// Smoke test of the built game in a real browser: load dist/ in headless Chrome, let the bot play, and
// prove the simulation actually ran. A page that loads but never steps its world is a failure here.
//   node tools/smoke.mjs [case ...]   (run `node tools/build.mjs` first; screenshots land in ../out/smoke/)
//   SMOKE_GPU=swiftshader|gl|none picks the browser's GPU mode (default: the screenshot tool's own)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MIME } from '../../tools/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');
const DIST = path.join(ROOT, 'dist'), OUT = path.join(REPO, 'out', 'smoke');
if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('smoke: dist/index.html is missing; run `node tools/build.mjs` first'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

/** For the cases that play with fingers. There is no touchscreen here, so pointer events are synthesised;
 *  where to press comes from the game's own list of tap targets, converted to CSS pixels. */
const FINGERS = `const c = document.getElementById('screen'), nap = (ms) => new Promise((ok) => setTimeout(ok, ms)), snap = () => __game.snapshot();
  const ev = (type, id, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 7, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const css = (t, fx) => { const r = c.getBoundingClientRect(), k = r.width / c.width; return [r.left + (t[0] + t[2] * (fx === undefined ? 0.5 : fx)) * k, r.top + (t[1] + t[3] / 2) * k]; };
  const tap = async (t, fx) => { const [x, y] = css(t, fx); ev('pointerdown', 9, x, y); await nap(40); ev('pointerup', 9, x, y); await nap(200); };`;
const fingers = (body) => `(async () => { ${FINGERS} ${body} })()`;

/** A release happening under an open game: one address that serves dist/ until the page asks for /__swap, and
 *  from then on a copy of it carrying a different build id. */
async function twoBuilds() {
  const next = path.join(OUT, '.next-build');
  fs.rmSync(next, { recursive: true, force: true });
  fs.cpSync(DIST, next, { recursive: true });
  const id = /santashollow-([0-9a-f]+)/.exec(fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8'))[1];
  const id2 = id.replace(/./g, (c) => (parseInt(c, 16) ^ 15).toString(16));
  for (const f of ['index.html', 'sw.js']) {
    const text = fs.readFileSync(path.join(next, f), 'utf8');
    if (!text.includes(id)) throw new Error(`smoke: ${f} does not carry the build id`);
    fs.writeFileSync(path.join(next, f), text.replaceAll(id, id2));
  }
  let root = DIST;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/__swap') { root = next; res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); res.end('ok'); return; }
    const file = path.join(root, path.normalize(u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname));
    fs.readFile(file.startsWith(root + path.sep) ? file : path.join(root, 'missing'), (err, buf) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(buf);
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${srv.address().port}/`, ids: [id, id2], close: () => new Promise((ok) => srv.close(ok)) };
}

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
  { name: 'tap-to-start', size: '412x915', touch: true, query: 'seed=7&mute=1&nosw=1', wait: '__game.frames > 40', click: '206,241',
    check: (s) => s.scene !== 'title' && s.touch === true },
  // the whole menu by thumb: tap the right half of the ERA row, then START; every row is at least a fingertip tall
  { name: 'touch-menu', size: '412x915', touch: true, query: 'seed=7&mute=1&nosw=1', wait: '__game.frames > 40',
    eval: fingers(`const t = snap().targets, k = c.getBoundingClientRect().width / c.width; const rowCss = Math.round(Math.min(...t.map((r) => r[3])) * k);
      await tap(t[2]); await tap(snap().targets[0]); await nap(300); return JSON.stringify(Object.assign(snap(), { rowCss }));`),
    note: (s) => `menu rows ${s.rowCss} CSS px tall`,
    check: (s) => s.scene !== 'title' && s.era === 'victorian' && s.rowCss >= 44 },
  // sideways on a phone the rows are shorter but still thumb sized
  { name: 'touch-menu-sideways', size: '915x412', touch: true, query: 'seed=7&mute=1&nosw=1', wait: '__game.frames > 40',
    eval: fingers(`const t = snap().targets, k = c.getBoundingClientRect().width / c.width; const rowCss = Math.round(Math.min(...t.map((r) => r[3])) * k);
      await tap(t[4]); await tap(snap().targets[0]); await nap(300); return JSON.stringify(Object.assign(snap(), { rowCss }));`),
    note: (s) => `menu rows ${s.rowCss} CSS px tall`,
    check: (s) => s.scene !== 'title' && s.clime === 'beach' && s.rowCss >= 36 },
  // a finger dragged across the playfield moves the sleigh with it (events are synthesised: no touchscreen here)
  { name: 'touch-drag', size: '412x915', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().phase === "trim" && __game.snapshot().worldT > 4',
    eval: `(async () => { const c = document.getElementById('screen'), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); const x0 = __game.snapshot().player[0]; ev('pointerdown', 150, 450); for (let i = 1; i <= 12; i++) { ev('pointermove', 150 + i * 8, 450); await nap(34); } await nap(120); const s = __game.snapshot(); ev('pointerup', 246, 450); return JSON.stringify(Object.assign(s, { moved: s.player[0] - x0 })); })()`,
    // 96 CSS px of finger is 64 game px on this screen; the sleigh should follow it, plus a little slide on snow
    check: (s) => s.scene === 'play' && s.moved >= 60 && s.moved <= 80 && s.fired > 0 },
  // sideways, the left thumb is a stick: push right and the sleigh keeps going right
  { name: 'touch-stick', size: '915x412', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().scene === "play" && __game.snapshot().worldT > 1',
    eval: `(async () => { const c = document.getElementById('screen'), ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); const x0 = __game.snapshot().player[0]; ev('pointerdown', 250, 250); ev('pointermove', 300, 250); await nap(700); const s = __game.snapshot(); ev('pointerup', 300, 250); await nap(200); const rest = __game.snapshot().player[0]; await nap(300); return JSON.stringify(Object.assign(s, { moved: s.player[0] - x0, drift: __game.snapshot().player[0] - rest })); })()`,
    check: (s) => s.scene === 'play' && s.moved > 40 && Math.abs(s.drift) < 12 },
  // a tablet is a long way across: past phone width a drag carries the sleigh further than the finger went
  { name: 'tablet-drag', size: '768x1024', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().phase === "trim" && __game.snapshot().worldT > 4',
    eval: fingers(`const x0 = snap().player[0]; ev('pointerdown', 7, 300, 600); for (let i = 1; i <= 15; i++) { ev('pointermove', 7, 300 + i * 10, 600); await nap(16); } await nap(250);
      const moved = snap().player[0] - x0; ev('pointerup', 7, 450, 600); return JSON.stringify(Object.assign(snap(), { moved, perCss: Math.round(moved / 150 * 300) / 100 }));`),
    // 150 CSS px of finger is 50 game px at one for one; at this width the gain is 768 / 420 = 1.83, so about 91
    note: (s) => `150 CSS px of finger moved the sleigh ${s.moved} game px`,
    check: (s) => s.scene === 'play' && s.steer === 'drag' && s.moved >= 84 && s.moved <= 108 },
  // two thumbs on a tablet held sideways: one steers from wherever it lands (here the right half), the other rings the bell
  { name: 'tablet-two-thumbs', size: '1024x768', touch: true, query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().phase === "trim" && __game.snapshot().worldT > 3',
    eval: fingers(`const s0 = snap(); ev('pointerdown', 7, 800, 500); ev('pointermove', 7, 760, 500); await nap(300); const s1 = snap();
      const bell = s1.targets.reduce((a, b) => (b[1] > a[1] ? b : a)), pause = s1.targets.reduce((a, b) => (b[1] < a[1] ? b : a)); await tap(bell); const s2 = snap(); await nap(150); const s3 = snap(); ev('pointerup', 7, 760, 500);
      return JSON.stringify(Object.assign(snap(), { moved: s0.player[0] - s1.player[0], kept: s2.player[0] - s3.player[0], rang: s0.jingles - s3.jingles, bellAt: [bell[0], bell[1]], pauseAt: [pause[0], pause[1]] }));`),
    note: (s) => `steered ${s.moved} px, kept steering ${s.kept} px through the bell tap, bell rang ${s.rang}`,
    check: (s) => s.scene === 'play' && s.steer === 'stick' && s.deck === 'none' && s.moved > 30 && s.kept > 5 && s.rang === 1 && s.pauseAt[1] < s.screen[1] * 0.4 && s.bellAt[1] > s.screen[1] * 0.6 },
  // a gamepad (faked: the page polls navigator.getGamepads): stick steers, A fires, Start pauses
  { name: 'gamepad', size: '1280x720', query: 'autostart=1&seed=7&mute=1&nosw=1', wait: '__game.snapshot().phase === "trim" && __game.snapshot().worldT > 3',
    eval: fingers(`const btn = (on) => ({ pressed: on, touched: on, value: on ? 1 : 0 });
      const pad = { connected: true, id: 'smoke pad', index: 0, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => btn(false)) };
      navigator.getGamepads = () => [pad];
      const s0 = snap(); pad.axes[0] = 1; pad.buttons[0] = btn(true); await nap(600); const s1 = snap();
      pad.axes[0] = 0; pad.buttons[0] = btn(false); pad.buttons[9] = btn(true); await nap(200);
      return JSON.stringify(Object.assign(snap(), { moved: s1.player[0] - s0.player[0], shots: s1.fired - s0.fired }));`),
    note: (s) => `stick moved the sleigh ${s.moved} px, A fired ${s.shots} shots, Start paused`,
    check: (s) => s.scene === 'pause' && s.moved > 40 && s.shots > 0 },
  // the service worker installs, and the game is in its cache under the build id (so it will start offline)
  { name: 'offline-cache', size: '412x915', touch: true, query: 'autostart=1&seed=3&bot=0.9&mute=1', wait: '__game.frames > 30',
    eval: `navigator.serviceWorker.ready.then(async (r) => { await new Promise((ok) => setTimeout(ok, 800)); const keys = await caches.keys(); const c = await caches.open(keys[0]); const hit = await caches.match(new URL('./', location.href).href); return JSON.stringify(Object.assign(__game.snapshot(), { sw: r.active && r.active.state, cache: keys.join(','), files: (await c.keys()).length, rootHit: !!hit, build: __game.build })); })`,
    check: (s) => s.sw === 'activated' && s.rootHit && s.files >= 7 && s.cache === 'santashollow-' + s.build },
  // a release lands while the game is installed: the next visit opens the saved build, the new worker takes over,
  // and the page restarts itself on the new build without being asked. Each page load writes its build id down.
  { name: 'update-pickup', size: '412x915', touch: true, twoBuilds: true, query: 'seed=7&mute=1',
    wait: `(function () { const ls = localStorage, b = __game.build;
      if (!window.__seen) { window.__seen = 1; ls.setItem('smoke.loads', (ls.getItem('smoke.loads') ? ls.getItem('smoke.loads') + ',' : '') + b); }
      if (!ls.getItem('smoke.swapped')) {
        if (navigator.serviceWorker.controller) { ls.setItem('smoke.swapped', b); fetch('/__swap').then(() => location.reload()); }
        return false;
      }
      return b !== ls.getItem('smoke.swapped') && __game.frames > 20; })()`,
    eval: `JSON.stringify(Object.assign(__game.snapshot(), { build: __game.build, loads: localStorage.getItem('smoke.loads') }))`,
    note: (s) => `builds seen by each page load: ${s.loads}`,
    check: (s, two) => s.scene === 'title' && s.build === two.ids[1] && s.loads === [two.ids[0], two.ids[0], two.ids[1]].join(',') },
  { name: 'south-pole', size: '540x960', query: 'autostart=1&seed=3&bot=0.9&stage=3&mute=1&nosw=1', wait: '__game.snapshot().worldT > 5',
    check: (s) => s.stage === 3 && s.worldT > 5 },
];

const run = (args) => new Promise((done) => {
  const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  p.stdout.on('data', (d) => { stdout += d; });
  p.stderr.on('data', (d) => { stderr += d; });
  p.on('close', () => done({ stdout, stderr }));
});

const only = process.argv.slice(2);
let failed = 0, ran = 0;
for (const c of CASES) {
  if (only.length && !only.includes(c.name)) continue;
  ran++;
  const png = path.join(OUT, c.name + '.png');
  const two = c.twoBuilds ? await twoBuilds() : null;
  const args = [path.join(REPO, 'tools', 'shot.mjs'), '--root', DIST, '--url', (two ? two.url : '') + 'index.html?' + c.query, '--size', c.size, '--out', png,
    '--wait-for', `window.__game && (${c.wait})`, '--eval', c.eval ?? 'JSON.stringify(__game.snapshot())', '--timeout', '45000', '--strict'];
  if (c.keys) args.push('--keys', c.keys);
  if (c.click) args.push('--click', c.click);
  if (c.touch) args.push('--touch');
  if (process.env.SMOKE_GPU) args.push('--gpu', process.env.SMOKE_GPU); // e.g. swiftshader on a machine with no GPU
  const r = await run(args);
  if (two) await two.close();
  let res = null, snap = null, why = '';
  try { res = JSON.parse(r.stdout); } catch { why = 'the screenshot tool printed no result: ' + (r.stderr || r.stdout).slice(-300); }
  if (res) {
    if (res.fatal) why = res.fatal;
    else if (res.errors.length) why = 'page errors: ' + res.errors.join(' | ').slice(0, 400);
    else {
      try { snap = JSON.parse(res.eval); } catch { why = 'no snapshot came back'; }
      if (snap && !c.check(snap, two)) why = 'check failed: ' + JSON.stringify(snap);
    }
  }
  if (why) { failed++; console.log(`FAIL ${c.name} (${c.size}): ${why}`); }
  else console.log(`ok   ${c.name} (${c.size}${c.touch ? ' touch' : ''}): scene ${snap.scene}/${snap.phase ?? '-'}, screen ${snap.screen.join('x')}, deck ${snap.deck}, world ${snap.worldT}s, score ${snap.score}, kills ${snap.kills}${c.note ? ', ' + c.note(snap) : ''}`);
}
console.log(failed ? `smoke: ${failed} of ${ran} failed` : `smoke: all ${ran} passed (screenshots in out/smoke/)`);
process.exit(failed ? 1 : 0);
