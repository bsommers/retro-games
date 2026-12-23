#!/usr/bin/env node
// Smoke test of the built game: headless Chrome plays it from the title to an ending at three screen sizes.
//   node tools/smoke.mjs                      needs dist/ (npm run build)
//   node tools/smoke.mjs --size 844x390       one size only
//   node tools/smoke.mjs --only town,boss     only these screenshots (the full run always happens)
//   node tools/smoke.mjs --minigames          also screenshot the CAPTCHA and the token rain, played by hand
//   node tools/smoke.mjs --era ancient        another era's colours and words
//   SMOKE_GPU=swiftshader|gl|none             the browser's GPU mode (default: the screenshot tool's own)
// Screenshots go to <repo>/out/emmaus/smoke-<size>-<screen>.png. Exits 1 on a console error, an uncaught
// exception, a View with no way forward, more than 3000 actions or a page that scrolls.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(here, '..');
const dist = path.join(here, 'dist');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const SEED = Number(opt('seed', 11));
const ERA = opt('era', 'classic');
const SIZES = [
  { size: '390x844', touch: true },
  { size: '844x390', touch: true },
  { size: '1280x720', touch: false },
].filter((s) => !opt('size') || s.size === opt('size'));
/** Name of the screenshot and the screens that satisfy it. */
const SHOTS = [
  ['title', '^title$'], ['travel', '^travel$'], ['town', '^town$'], ['lodging', '^lodging\\.offers$'],
  ['boss', '^boss$'], ['event', '^event$'], ['memorial', '^(death|memorial)$'], ['ending', '^ending\\.(?!score)'],
];
const MINIGAMES = [['captcha', '^lodging\\.captcha$'], ['tokenrain', '^forage$']];

// ---- runs in the page -------------------------------------------------------------------------------------------
/** What a sensible player presses next. `memo` carries what this player remembers. */
function decide(view, memo, era) {
  const open = [...view.choices, ...(view.cards ?? []).filter((c) => c.id)].filter((c) => !c.disabled);
  const has = (id) => open.some((c) => c.id === id);
  const choose = (id) => ({ t: 'choose', id });
  const first = (...ids) => ids.find(has);
  if (view.input) return { t: 'input', value: view.screen === 'leader' ? 'Sister Gradient' : 'Shipped what they could.' };
  if (view.travel) {
    if (view.hud?.creditsLow && view.hud.day >= (memo.forageDay ?? 0)) { memo.forageDay = view.hud.day + 4; return choose('camp'); }
    return { t: 'tick' };
  }
  const buy = () => {
    const credits = parseInt(view.hud?.credits ?? '0', 10);
    if (has('buy.credits') && credits < 180) return choose('buy.credits');
    if (has('buy.patches') && view.hud.patches < 3) return choose('buy.patches');
    return null;
  };
  let id;
  switch (view.screen) {
    case 'title': id = 'new'; break;
    case 'era': id = `era.${era}`; break;
    case 'route': id = 'route.beach'; break;
    case 'order': id = 'order.unicorn'; break;
    case 'shop': { const b = buy(); if (b) return b; id = first('leave', 'back'); break; }
    case 'camp': id = first('forage') && view.hud?.creditsLow ? 'forage' : 'leave'; break;
    case 'town': {
      const town = `town:${view.title}`;
      if (has('lodging') && !memo[town]) { memo[town] = true; id = 'lodging'; break; }
      if (has('store') && !memo[`${town}:store`]) { memo[`${town}:store`] = true; id = 'store'; break; }
      id = 'leave';
      break;
    }
    case 'lodging.offers': id = (view.cards ?? []).filter((c) => !c.disabled).at(-1)?.id ?? 'rough'; break;
    case 'lodging.terms': id = first('stay.1.budget', 'stay.1.points', 'back'); break;
    case 'boss': {
      const moves = open.filter((c) => c.id.startsWith('move.'));
      memo.move = (memo.move ?? 0) + 1;
      id = moves[memo.move % moves.length]?.id;
      break;
    }
    default: break;
  }
  id ??= (open.find((c) => c.tone === 'primary') ?? open.find((c) => !['quit', 'abandon', 'walk', 'back'].includes(c.id)) ?? open[0])?.id;
  return id && has(id) ? choose(id) : null;
}

async function play({ stopAt, era, manual }) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; !window.__emmausApp && i < 100; i++) await sleep(50);
  const app = window.__emmausApp;
  if (!app) throw new Error('the game did not start');
  for (const file of ['./sw.js', './manifest.webmanifest']) {
    const res = await fetch(file, { cache: 'no-store' });
    if (!res.ok || !(await res.text()).length) throw new Error(`${file} is not served`);
  }
  const want = stopAt ? new RegExp(stopAt) : null;
  const memo = {};
  const screens = new Set();
  const layout = new Set();
  let actions = 0;
  let waits = 0;
  let ending = null;
  const check = (screen) => {
    const doc = document.documentElement;
    if (doc.scrollHeight > innerHeight + 1 || doc.scrollWidth > innerWidth + 1) layout.add(`${screen}: the page scrolls`);
    for (const sel of ['.scene', '.hud', '.panel', '.foot', '.choices > button:first-child', '.entry']) {
      const node = document.querySelector(sel);
      if (!node || node.hidden || !node.getClientRects().length) continue;
      const r = node.getBoundingClientRect();
      if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1) layout.add(`${screen}: ${sel} is off screen`);
    }
    // Everything in the status strip stays inside it; only the next waypoint's name may be cut short.
    const hud = document.querySelector('.hud:not([hidden])')?.getBoundingClientRect();
    for (const item of hud ? document.querySelectorAll('.hud-row > *') : []) {
      const r = item.getBoundingClientRect();
      if (r.width && r.right > hud.right + 1) layout.add(`${screen}: the status strip cuts off "${item.textContent || item.className}"`);
    }
  };
  // The settings sheet opens inside the screen and closes again.
  const sheet = document.querySelector('.sheet-back');
  document.querySelector('.gear').click();
  const box = sheet.querySelector('.sheet').getBoundingClientRect();
  if (sheet.hidden || box.top < 0 || box.bottom > innerHeight || box.right > innerWidth) layout.add('the settings sheet does not fit');
  sheet.querySelector('.close').click();
  if (!sheet.hidden) layout.add('the settings sheet does not close');
  for (;;) {
    const view = app.view();
    if (!screens.has(view.screen)) { screens.add(view.screen); check(view.screen); }
    if (want?.test(view.screen)) break;
    if (view.screen.startsWith('ending.') && view.screen !== 'ending.score') ending = view.screen.slice(7);
    if (!want && view.screen === 'ending.score') break;
    if (view.minigame) {
      // Auto mode: the interface answers. Played by hand: this script does.
      if (manual) app.act({ t: 'minigame', result: { score: 0.8, success: true } });
      else { if (++waits > 200) throw new Error(`minigame never finished on ${view.screen}`); await sleep(20); }
      continue;
    }
    waits = 0;
    const action = decide(view, memo, era);
    if (!action) throw new Error(`no way forward on ${view.screen}: ${JSON.stringify(view.choices)}`);
    app.act(action);
    if (++actions > 3000) throw new Error('more than 3000 actions');
    if (app.view() === view) throw new Error(`the game refused ${JSON.stringify(action)} on ${view.screen}`);
    if (actions % 50 === 0) await sleep(0);
  }
  // Finish the typing, then let the scene (and a minigame) draw.
  window.dispatchEvent(new PointerEvent('pointerdown'));
  // The CAPTCHA opens on its checkbox; the picture grid is behind it.
  if (app.view().minigame) document.querySelector('.mg-check')?.click();
  await sleep(app.view().minigame ? 2500 : 500);
  return { screen: app.view().screen, screens: [...screens], ending, actions, layout: [...layout] };
}

// ---- runs here --------------------------------------------------------------------------------------------------
function fail(message) {
  console.error(`smoke: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(path.join(dist, 'index.html'))) fail('no dist/; run npm run build first');
const page = fs.readFileSync(path.join(here, 'static', 'index.html'), 'utf8');
for (const [, ref] of page.matchAll(/(?:src|href)="\.?\/?([^"#?]+)"/g)) {
  if (!fs.existsSync(path.join(dist, ref))) fail(`dist/ lacks ${ref}, which static/index.html references`);
}

const outDir = path.join(repo, 'out', 'emmaus');
fs.mkdirSync(outDir, { recursive: true });

function shoot({ size, touch }, name, stopAt, manual) {
  const png = path.join(outDir, `smoke-${size}-${ERA === 'classic' ? '' : ERA + '-'}${name}.png`);
  const script = `(() => { ${decide.toString()}\n return (${play.toString()})(${JSON.stringify({ stopAt, era: ERA, manual })}); })()`;
  const args = [path.join(repo, 'tools', 'shot.mjs'), '--root', dist,
    '--url', `/index.html?${manual ? '' : 'auto=1&'}nosw=1&seed=${SEED}`, '--out', png, '--size', size,
    '--eval', script, '--timeout', '90000', '--strict'];
  if (touch) args.push('--touch');
  if (process.env.SMOKE_GPU) args.push('--gpu', process.env.SMOKE_GPU); // e.g. swiftshader on a machine with no GPU
  const run = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: repo, maxBuffer: 32 * 1024 * 1024 });
  let result;
  try { result = JSON.parse(run.stdout.slice(run.stdout.indexOf('{'))); } catch { fail(`${size} ${name}: ${run.stderr || run.stdout}`); }
  const problems = [...(result.errors ?? []), ...(result.fatal ? [result.fatal] : []), ...(result.eval?.layout ?? [])];
  if (!result.ok || run.status !== 0 || problems.length) fail(`${size} ${name}: ${problems.join('\n  ') || 'failed'}`);
  return result.eval;
}

const only = opt('only')?.split(',');
for (const screen of SIZES) {
  const full = shoot(screen, 'score', null, false);
  if (!full.ending) fail(`${screen.size}: the run reached no ending`);
  // A screen this seed never visits gets no screenshot; the line below says which.
  const visited = (re) => full.screens.some((s) => new RegExp(re).test(s));
  const wanted = SHOTS.filter(([name]) => !only || only.includes(name));
  const missed = wanted.filter(([, re]) => !visited(re)).map(([name]) => name);
  for (const [name, re] of wanted) if (visited(re)) shoot(screen, name, re, false);
  if (argv.includes('--minigames')) {
    for (const [name, re] of MINIGAMES) if (!only || only.includes(name)) shoot(screen, name, re, true);
  }
  console.log(`${screen.size.padEnd(9)} screens ${full.screens.length} (${full.screens.join(' ')}) | ending ${full.ending}`
    + ` | actions ${full.actions}${missed.length ? ` | no shot: ${missed.join(' ')}` : ''}`);
}
console.log('smoke: ok');
