#!/usr/bin/env node
// Build the game into dist/: bundle src/main.ts with esbuild, copy static/, stamp the service worker.
//   node tools/build.mjs          minified, no source map
//   node tools/build.mjs --dev    readable, inline source map
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const dev = process.argv.includes('--dev');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/main.ts')],
  outfile: path.join(dist, 'game.js'),
  bundle: true,
  format: 'esm',
  target: ['es2022'],
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'none',
  logLevel: 'warning',
});

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name), b = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}
copyDir(path.join(root, 'static'), dist);

// The service worker caches by build id, so a new build replaces the old cache.
const files = [];
(function walk(dir, rel) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) walk(path.join(dir, entry.name), r); else if (entry.name !== 'sw.js') files.push(r);
  }
})(dist, '');
files.sort();
const hash = crypto.createHash('sha256');
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(dist, f)));
const buildId = hash.digest('hex').slice(0, 12);
const swPath = path.join(dist, 'sw.js');
if (fs.existsSync(swPath)) {
  const sw = fs.readFileSync(swPath, 'utf8')
    .replaceAll('__BUILD_ID__', buildId)
    .replaceAll('"__ASSETS__"', JSON.stringify(['./', ...files.map((f) => './' + f)]));
  fs.writeFileSync(swPath, sw);
}
const size = fs.statSync(path.join(dist, 'game.js')).size;
console.log(`build ${buildId}: dist/game.js ${(size / 1024).toFixed(1)} kB, ${files.length} files`);
