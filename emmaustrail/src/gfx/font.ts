// A 3x5 pixel font: uppercase, digits, basic punctuation. Each glyph is five rows of three bits, top row first.
import type { Ctx } from './draw.ts';

const GLYPHS: Record<string, string> = {
  A: '75755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227',
  J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25573', R: '65655',
  S: '34216', T: '72222', U: '55557', V: '55522', W: '55775', X: '55255', Y: '55222', Z: '71247',
  '0': '75557', '1': '26227', '2': '61247', '3': '61216', '4': '55711', '5': '74616', '6': '34652', '7': '71222',
  '8': '25252', '9': '25316', '.': '00002', ',': '00024', "'": '22000', '"': '55000', '-': '00700', ':': '02020',
  ';': '02024', '!': '22202', '?': '61202', '/': '11244', '(': '12221', ')': '42224', '+': '02720', '&': '25253',
  '#': '57575', '%': '51245', '$': '36263', '*': '05250', '=': '07070', '_': '00007',
};

export const textWidth = (text: string): number => (text.length ? text.length * 4 - 1 : 0);

export function drawText(ctx: Ctx, text: string, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  let px = Math.round(x);
  const py = Math.round(y);
  for (let i = 0; i < text.length; i++, px += 4) {
    const glyph = GLYPHS[text.charAt(i).toUpperCase()];
    if (!glyph) continue;
    for (let row = 0; row < 5; row++) {
      const bits = glyph.charCodeAt(row) - 48;
      for (let col = 0; col < 3; col++) if (bits & (4 >> col)) ctx.fillRect(px + col, py + row, 1, 1);
    }
  }
}
