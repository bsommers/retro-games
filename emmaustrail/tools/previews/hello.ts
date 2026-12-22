// Smallest possible preview entry: proves the preview tool works. `node tools/preview.mjs tools/previews/hello.ts`
const app = document.getElementById('app')!;
app.style.cssText = 'display:grid;place-items:center;color:#f5c14b;font:24px monospace';
app.textContent = 'The Emmaus Trail preview harness ' + location.hash;
