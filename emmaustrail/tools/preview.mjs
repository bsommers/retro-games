#!/usr/bin/env node
// Screenshot one browser module on its own, without the rest of the game.
// Bundles a small entry file with esbuild, serves it from a scratch folder, and drives headless Chrome through the
// repo's shared ../tools/shot.mjs.
//
//   node tools/preview.mjs tools/previews/scene.ts --name scene-trail [--size 844x390] [--wait 600]
//        [--touch] [--dpr 2] [--keys "Enter:200"] [--click 100,200] [--eval "<js>"] [--wait-for "<js>"] [--hash "#x"]
//
// The entry gets a page with <div id="app"> filling the viewport and static/style.css loaded (when it exists).
// It can read `location.hash` to pick a variant (set it with --hash). Output: <repo>/out/emmaus/<name>.png, plus a
// one-line JSON summary on stdout: { ok, png, errors, eval }. Exit code 1 when the page logged an error.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(here, '..');
const argv = process.argv.slice(2);
const entry = argv.find((a) => !a.startsWith('--') && /\.(ts|js|mjs)$/.test(a));
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
if (!entry) { console.error('usage: node tools/preview.mjs <entry.ts> --name <name> [--size WxH] [--wait ms] [--touch] ...'); process.exit(2); }
const name = opt('name', path.basename(entry).replace(/\.\w+$/, ''));
const dir = path.join(repo, 'out', 'emmaus', 'preview', name);
const png = path.join(repo, 'out', 'emmaus', name + '.png');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

await build({
  entryPoints: [path.resolve(here, entry)], outfile: path.join(dir, 'game.js'),
  bundle: true, format: 'esm', target: ['es2022'], sourcemap: 'inline', logLevel: 'warning',
});
const css = path.join(here, 'static', 'style.css');
if (fs.existsSync(css)) fs.copyFileSync(css, path.join(dir, 'style.css'));
fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>preview: ${name}</title>${fs.existsSync(css) ? '<link rel="stylesheet" href="./style.css">' : ''}
<style>html,body{margin:0;height:100%;background:#111}#app{position:fixed;inset:0}</style></head>
<body><div id="app"></div><script type="module" src="./game.js"></script></body></html>`);

const args = [path.join(repo, 'tools', 'shot.mjs'), '--root', dir, '--url', '/index.html' + opt('hash', ''), '--out', png,
  '--size', opt('size', '844x390'), '--wait', opt('wait', '500'), '--strict'];
for (const k of ['dpr', 'keys', 'click', 'eval', 'wait-for', 'timeout', 'gpu']) { const v = opt(k); if (v !== undefined) args.push('--' + k, v); }
if (argv.includes('--touch')) args.push('--touch');
const run = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: repo });
let result = {};
try { result = JSON.parse(run.stdout.slice(run.stdout.indexOf('{'))); } catch { result = { ok: false, errors: [run.stderr || run.stdout] }; }
console.log(JSON.stringify({ ok: !!result.ok && !(result.errors ?? []).length, png, errors: result.errors ?? [], eval: result.eval }));
process.exit(result.ok && !(result.errors ?? []).length ? 0 : 1);
