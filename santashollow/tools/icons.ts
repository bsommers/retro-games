// App icons, drawn with the game's own sprites so the home-screen tile matches what is inside.
//   node tools/icons.ts [outdir]     (the build calls renderIcons() directly)
import { Surface, hex } from '../src/core/surface.ts';
import { makePalette } from '../src/game/palette.ts';
import { bakeSprites, spr } from '../src/game/sprites.ts';
import { encodePNG } from '../../tools/png.mjs';

/** The tile: a night sky, the tree with its star, and the sleigh. Art sits in a 32 px box centred in N. */
export function iconScene(N: number): Surface {
  const s = new Surface(N, N), o = (N - 32) >> 1, bank = bakeSprites(makePalette('classic'));
  s.gradient(0, 0, N, N, [[0, hex('070b24')], [0.55, hex('2b1b52')], [1, hex('8a4a63')]], 6);
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;
  for (let i = 0; i < N * 0.9; i++) s.pset((rnd() * N) | 0, (rnd() * N * 0.7) | 0, rnd() < 0.3 ? hex('ffffff') : hex('9fb4e8'));
  s.circ(o + 6, o + 7, 3, hex('f4e9b0')); s.circ(o + 7, o + 6, 3, hex('121539'));        // a thin moon
  s.circ(N >> 1, o + 32 + N, N + 6, hex('dfeaff'));                                         // the snowy hill
  s.circ((N >> 1) - 9, o + 33 + N, N + 6, hex('ffffff'));
  // the tree: three tiers, a trunk, baubles, and the star that says the job is done
  const tx = o + 11, base = o + 27;
  s.rect(tx - 1, base, 3, 2, hex('6b4226'));
  const tiers: Array<[top: number, rows: number, grow: number]> = [[base - 7, 7, 0], [base - 12, 7, 0], [base - 17, 7, 0]];
  tiers.forEach(([top, rows], i) => {
    for (let r = 0; r < rows; r++) {
      const half = Math.min(7 - i * 1.6, 1 + r * (1.15 - i * 0.12)) | 0;
      s.rect(tx - half, top + r, half * 2 + 1, 1, r === rows - 1 ? hex('0e5a2c') : hex('1f8a43'));
      s.pset(tx - half, top + r, hex('2fb35a'));
    }
  });
  const baubles: Array<[number, number, string]> = [[-2, -4, 'ff4d5e'], [3, -3, 'ffd23a'], [-4, -1, '4cc3ff'], [1, -8, 'ff8ad0'], [4, 0, 'ff4d5e'], [-1, -12, '4cc3ff'], [2, -13, 'ffd23a']];
  for (const [dx, dy, c] of baubles) s.pset(tx + dx, base + dy, hex(c));
  const star = spr(bank, 'star'); s.blit(star, tx - (star.w >> 1), base - 17 - star.h + 3);
  const sleigh = spr(bank, 'p_classic'); s.blit(sleigh, o + 14, o + 13);
  return s;
}

/** Nearest-neighbour resize to an exact size (the maskable and touch icons are not whole multiples). */
function resize(s: Surface, size: number): Uint32Array {
  const out = new Uint32Array(size * size);
  for (let y = 0; y < size; y++) { const sy = ((y * s.h) / size) | 0; for (let x = 0; x < size; x++) out[y * size + x] = s.px[sy * s.w + (((x * s.w) / size) | 0)]!; }
  return out;
}

export interface IconFile { name: string; size: number; png: Uint8Array }
/** `logical` is the scene size: bigger than 32 leaves a margin for platforms that crop (maskable, iOS). */
export const ICONS: ReadonlyArray<{ name: string; size: number; logical: number }> = [
  { name: 'favicon.png', size: 64, logical: 32 },
  { name: 'icon-192.png', size: 192, logical: 32 },
  { name: 'icon-512.png', size: 512, logical: 32 },
  { name: 'icon-maskable-512.png', size: 512, logical: 44 },
  { name: 'apple-touch-icon.png', size: 180, logical: 36 },
];
export function renderIcons(): IconFile[] {
  return ICONS.map(({ name, size, logical }) => ({ name, size, png: encodePNG(size, size, resize(iconScene(logical), size)) as Uint8Array }));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) {
  const fs = await import('node:fs'), path = await import('node:path');
  const dir = process.argv[2] ?? '../out/icons';
  fs.mkdirSync(dir, { recursive: true });
  for (const f of renderIcons()) { fs.writeFileSync(path.join(dir, f.name), f.png); console.log(`${path.join(dir, f.name)} ${f.size}x${f.size}`); }
}
