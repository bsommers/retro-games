// Build the game into dist/: one self-contained index.html (script inlined), the manifest, the service
// worker and the icons. Nothing is fetched at run time, so the file also works opened straight from disk.
//   node tools/build.mjs [--dev]     --dev: readable bundle, no service worker registration
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { renderIcons } from './icons.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist'), STATIC = path.join(ROOT, 'static');
const dev = process.argv.includes('--dev');
const t0 = Date.now();

const bundle = async (define) => (await build({
  entryPoints: [path.join(ROOT, 'src/main.ts')], bundle: true, write: false, format: 'iife', target: ['es2020', 'safari14'],
  minify: !dev, legalComments: 'none', charset: 'utf8', define, logLevel: 'warning',
})).outputFiles[0].text;

// The build id is a hash of everything that ships, so the same sources always give the same cache name.
const icons = renderIcons();
const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
const manifest = fs.readFileSync(path.join(STATIC, 'manifest.webmanifest'), 'utf8');
const swSrc = fs.readFileSync(path.join(STATIC, 'sw.js'), 'utf8');
if (!html.includes('/*__BUNDLE__*/')) throw new Error('static/index.html has lost its /*__BUNDLE__*/ marker');
JSON.parse(manifest);

const probe = await bundle({ __DEV__: String(dev), __BUILD__: '"0"' });
const hash = crypto.createHash('sha256');
for (const part of [probe, html, manifest, swSrc, ...icons.map((i) => i.png)]) hash.update(part);
const id = hash.digest('hex').slice(0, 10);
const js = await bundle({ __DEV__: String(dev), __BUILD__: JSON.stringify(id) });

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
// a function replacement: `$&` and friends in minified code must not be read as patterns
const page = html.replace('/*__BUNDLE__*/', () => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'));
fs.writeFileSync(path.join(DIST, 'index.html'), page);
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), manifest);
fs.writeFileSync(path.join(DIST, 'sw.js'), swSrc.replaceAll('__BUILD__', id));
for (const i of icons) fs.writeFileSync(path.join(DIST, i.name), i.png);
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

const kb = (n) => (n / 1024).toFixed(1) + ' kB';
const files = fs.readdirSync(DIST).filter((f) => !f.startsWith('.'));
const total = files.reduce((a, f) => a + fs.statSync(path.join(DIST, f)).size, 0);
console.log(`built dist/ (${dev ? 'dev' : 'release'}) build ${id}: index.html ${kb(page.length)}, ${files.length} files, ${kb(total)} total, ${Date.now() - t0} ms`);
