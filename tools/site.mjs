#!/usr/bin/env node
// Assemble the web site for the whole collection: every built game under its own folder name, and a front
// page that lists them. The list is read from the games themselves (folder, web manifest), so a new game
// shows up without editing anything here. Used by .github/workflows/pages.yml.
//   node tools/site.mjs [outDir]      default outDir: _site     (build each game first: npm run build)
//   SITE_URL=https://host/path/       makes the social-preview links absolute
// A game is a top-level folder whose package.json has a "build" script and whose build lands in dist/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, '_site'));
const MARK = '.nojekyll'; // also tells GitHub Pages to serve the files as they are
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fail = (msg) => { console.error('site: ' + msg); process.exit(1); };

const games = [];
for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (!d.isDirectory() || /^[._]/.test(d.name) || d.name === 'node_modules') continue;
  const pkgFile = path.join(ROOT, d.name, 'package.json');
  if (!fs.existsSync(pkgFile)) continue;
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  if (!pkg.scripts?.build) continue;
  const dist = path.join(ROOT, d.name, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) fail(`${d.name}/dist/index.html is missing: run "npm run build" in ${d.name}/ first`);
  let man = {};
  try { man = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8')); } catch { /* package.json will do */ }
  games.push({
    dir: d.name, dist, name: String(man.name ?? pkg.name), blurb: String(man.description ?? pkg.description ?? ''),
    icon: ['icon-192.png', 'apple-touch-icon.png', 'favicon.png'].find((f) => fs.existsSync(path.join(dist, f))) ?? null,
    big: ['icon-512.png', 'icon-192.png'].find((f) => fs.existsSync(path.join(dist, f))) ?? null,
  });
}
if (!games.length) fail('no built games found under ' + ROOT);
games.sort((a, b) => a.name.localeCompare(b.name));

// Only ever empty a folder this tool made: a wrong argument must not delete somebody's files.
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length && !fs.existsSync(path.join(OUT, MARK))) fail(`${OUT} exists and was not made by this tool; choose another folder or remove it yourself`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, MARK), '');
for (const g of games) fs.cpSync(g.dist, path.join(OUT, g.dir), { recursive: true });

const base = (process.env.SITE_URL ?? '').replace(/\/*$/, '/').replace(/^\/$/, '');
const cards = games.map((g) => `    <li><a class="game" href="${esc(g.dir)}/">
      ${g.icon ? `<img src="${esc(g.dir)}/${esc(g.icon)}" width="96" height="96" alt="">` : '<div></div>'}
      <div><h2>${esc(g.name)}</h2><p>${esc(g.blurb)}</p><span class="play">PLAY</span></div>
    </a></li>`).join('\n');
const first = games.find((g) => g.big);
const social = [
  `<meta property="og:type" content="website">`,
  `<meta property="og:title" content="retro-games">`,
  `<meta property="og:description" content="${esc(games.map((g) => g.name).join(', '))}: small original games that run in the browser.">`,
  base ? `<meta property="og:url" content="${esc(base)}">` : '',
  first ? `<meta property="og:image" content="${esc(base + first.dir + '/' + first.big)}">` : '',
  first ? `<link rel="icon" type="image/png" href="${esc(first.dir)}/favicon.png">` : '',
].filter(Boolean).join('\n');
// GITHUB_REPOSITORY is set by the workflow; nothing about where the site lives is written into the sources
const repo = process.env.GITHUB_REPOSITORY, server = process.env.GITHUB_SERVER_URL ?? 'https://github.com';
const source = repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? `Source, tests and tools: <a href="${esc(server)}/${esc(repo)}">${esc(repo)}</a>. Licensed under Apache-2.0.` : 'Licensed under Apache-2.0.';

const parts = { GAMES: cards, SOCIAL: social, SOURCE: source };
const template = fs.readFileSync(path.join(ROOT, 'site', 'index.html'), 'utf8');
// a function, not a string: replacement strings give $ a meaning
const html = template.replace(/<!--(GAMES|SOCIAL|SOURCE)-->/g, (_, k) => parts[k]);
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// every local link on the front page must lead somewhere
const missing = [];
for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  const ref = m[1].replace(/&amp;/g, '&');
  if (/^(?:[a-z]+:|\/\/|#)/i.test(ref)) continue;
  const file = path.join(OUT, ref.split(/[?#]/)[0]);
  if (!file.startsWith(OUT + path.sep)) { missing.push(ref + ' (leaves the site)'); continue; }
  const target = fs.existsSync(file) && fs.statSync(file).isDirectory() ? path.join(file, 'index.html') : file;
  if (!fs.existsSync(target)) missing.push(ref);
}
if (missing.length) fail('the front page links to files that are not in the site: ' + missing.join(', '));

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`site: ${games.length} games (${games.map((g) => g.dir).join(', ')}) in ${path.relative(process.cwd(), OUT) || '.'}, ${(size(OUT) / 1024).toFixed(0)} kB`);
