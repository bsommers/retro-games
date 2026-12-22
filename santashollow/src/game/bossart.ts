// Boss art is painted with integer primitives (ellipses, polygons, lines) into indexed buffers, then
// outlined. Painting is deterministic and palette-indexed, so bosses regrade with the era like everything else.
import { PixBuf } from '../core/pix.ts';

type P = PixBuf;
const fin = (b: P, k = '0'): P => b.outline(k);

/** A loaf with a bite-proof crust, icing, candied fruit and a face that has seen things. `stage` 0..2 = slices lost. */
function fruitcake(stage: number, blink: boolean): P {
  const w = 66 - stage * 14, b = new PixBuf(70, 46), x0 = 2 + stage * 7;
  b.rect(x0 + 2, 12, w - 4, 28, 'c').rect(x0, 16, w, 22, 'c');
  b.rect(x0 + 2, 38, w - 4, 3, 'b');
  // icing cap with drips
  b.rect(x0 + 1, 9, w - 2, 7, '6').rect(x0 + 3, 7, w - 6, 3, '6');
  for (let i = 0; i < w - 6; i += 7) b.rect(x0 + 3 + i, 16, 3, 2 + ((i * 5) % 4), '6');
  b.rect(x0 + 4, 8, w - 12, 1, '7');
  // candied fruit, deterministic scatter
  for (let i = 0; i < 16; i++) {
    const fx = x0 + 4 + ((i * 37) % (w - 9)), fy = 21 + ((i * 23) % 15);
    b.rect(fx, fy, 2, 2, i % 3 === 0 ? 'l' : i % 3 === 1 ? 'h' : 'p');
  }
  // cut face where slices are gone
  if (stage > 0) { b.rect(x0, 16, 3, 22, 'e'); b.rect(x0 + 1, 22, 1, 2, 'l').rect(x0 + 1, 30, 1, 2, 'h'); }
  // face
  const cx = x0 + (w >> 1);
  for (const s of [-1, 1]) {
    const ex = cx + s * 11;
    b.rect(ex - 3, 22, 7, blink ? 1 : 6, '6');
    if (!blink) b.rect(ex - 1 + s, 24, 3, 3, '0');
    b.line(ex - 4 * s - 1, 18, ex + 4 * s, 20, '0', 2);
  }
  b.rect(cx - 7, 33, 15, 3, '0').rect(cx - 5, 33, 2, 2, '6').rect(cx + 4, 33, 2, 2, '6');
  // holly sprig on top
  b.ellipse(cx - 4, 5, 3, 2, 'h').ellipse(cx + 4, 5, 3, 2, 'h').rect(cx - 1, 4, 3, 3, 'l');
  return fin(b);
}

function slice(): P {
  const b = new PixBuf(18, 22);
  b.poly([[2, 4], [15, 8], [15, 19], [2, 19]], 'e');
  b.poly([[2, 2], [15, 6], [15, 9], [2, 5]], '6');
  b.rect(5, 10, 2, 2, 'l').rect(10, 13, 2, 2, 'h').rect(6, 15, 2, 2, 'p').rect(11, 10, 2, 1, 'l');
  b.rect(2, 18, 14, 2, 'c');
  return fin(b);
}

/** name -> frames. Called once; results are cached by the sprite bank. */
export function paintBosses(): Map<string, PixBuf[]> {
  const m = new Map<string, PixBuf[]>();
  m.set('b_fruitcake', [fruitcake(0, false), fruitcake(0, true), fruitcake(1, false), fruitcake(1, true), fruitcake(2, false), fruitcake(2, true)]);
  m.set('b_slice', [slice()]);
  return m;
}
