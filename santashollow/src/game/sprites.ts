// Every small sprite in the game, authored as ASCII palette maps (see palette.ts for the keys).
// `m` rows are the left half and get mirrored. Sprites are outlined at bake time so they read on any backdrop.
import { PixBuf } from '../core/pix.ts';
import type { Surface } from '../core/surface.ts';
import { paintBosses } from './bossart.ts';

interface Def { f: string[]; m?: boolean | 'odd'; outline?: string | false }

const D: Record<string, Def> = {
  // ---------------------------------------------------------------- player, one per era
  p_classic: { m: true, f: [`
    .......6
    .......l
    ......ll
    .....lll
    ....llll
    ...66666
    ...x0xxx
    ...6xxnn
    ..666666
    .l666666
    pll66666
    plll6666
    pllllll6
    pppppppp
    .kkkkkkk
    p.pppppp`] },
  p_victorian: { m: true, f: [`
    .....aaa
    .....aaa
    .....aaa
    .....lll
    ...aaaaa
    ...x0xxx
    ...6xxnn
    ..666666
    .c666666
    pcc66666
    pccc6666
    pooooo66
    pppppppp
    .ccccccc
    .c9c9c9c
    p.pppppp`] },
  p_modern: { m: true, f: [`
    ......ll
    .....lll
    ....llll
    ...66666
    ..ux0000
    ..uxxxnn
    ...66666
    ..666666
    .a666666
    waa66666
    waaa6666
    waaaaaa6
    wwwwwwww
    .aaaaaaa
    .auauaua
    w.wwwwww`] },
  p_ancient: { m: true, f: [`
    ..f.....
    ..ff....
    ...ff999
    ...f9999
    ...99999
    ...x0xxx
    ...6xxnn
    ..666666
    .e666666
    cee66666
    ceee6666
    ceeeeee6
    cccccccc
    .bbbbbbb
    .bebebeb
    c.cccccc`] },

  // ---------------------------------------------------------------- player shots
  shot_ball: { f: [`
    .66.
    6666
    6556
    .55.`] },
  shot_pud: { f: [`
    ..hl..
    .6666.
    c6cc6c
    cccccc
    .cccc.
    ..bb..`] },
  shot_led: { f: [`
    qq
    66
    ww
    33`, `
    66
    ii
    hh
    gg`, `
    66
    nn
    uu
    ss`], outline: false },
  shot_ice: { f: [`
    .6.
    .6.
    565
    565
    565
    545
    545
    .4.
    .4.`] },

  // ---------------------------------------------------------------- enemy bullets
  eb_candy: { f: [`
    .lll.
    l66ml
    l6mml
    lmmml
    .lll.`] },
  eb_coal: { f: [`
    .zaz.
    za9az
    zaaaz
    zzazz
    .zzz.`], outline: '8' },
  eb_nut: { f: [`
    .cdc.
    cdedc
    cdddc
    cdcdc
    .ccc.`] },
  eb_shard: { f: [`
    .5.
    .5.
    565
    565
    .5.
    .4.`] },
  eb_snow: { f: [`
    .666.
    66666
    66667
    66677
    .777.`], outline: '3' },
  eb_fire: { f: [`
    ..w..
    .w5w.
    .w5w.
    w565w
    w565w
    .www.`] },
  eb_bubble: { f: [`
    .444.
    4...4
    4.6.4
    4...4
    .444.`], outline: false },
  eb_note: { f: [`
    ..qq.
    ..q.q
    ..q..
    ..q..
    qqq..
    qqq..`] },
  eb_green: { f: [`
    .hhh.
    h66ih
    h6iih
    hiiih
    .hhh.`] },

  // ---------------------------------------------------------------- pickups
  orn: { f: [`
    ...pp...
    ...pp...
    ..llll..
    .l6llll.
    l66lllll
    llllllll
    lllllllk
    .lllllk.
    ..lkkk..`] },
  pw_power: { f: [`
    ....pp....
    ....pp....
    ...pqqp...
    pppqqqqppp
    .pqqqqqqp.
    ..pqqqqp..
    ..pqqqqp..
    .pqqppqqp.
    .pqp..pqp.
    .pp....pp.`] },
  pw_shield: { f: [`
    ...4444...
    ..456654..
    .45665554.
    .45655554.
    .45555554.
    .45565554.
    ..455554..
    .cccccccc.
    .cddddddc.
    ..cccccc..`] },
  pw_jingle: { f: [`
    ....99....
    ....pp....
    ...pqpp...
    ..pqpppp..
    ..pqpppp..
    ..pqpppp..
    .pqpppppp.
    pppppppppp
    .oooooooo.
    ....aa....`] },
  pw_life: { f: [`
    ......66..
    .....l66..
    ....lll...
    ...llll...
    ...lllll..
    ..lllllll.
    ..lllllll.
    .666666666
    .666666666
    ..........`] },
  pw_deer: { f: [`
    c.c..c.c..
    .cc..cc...
    ..c..c....
    ..cccc....
    .ecccce...
    ..c0c0c...
    ..ccccc...
    ...caac...
    ...ccc....
    ..........`] },
  pw_cookie: { f: [`
    ...eeee...
    ..eedeee..
    .eeeebeee.
    .ebeeeeee.
    .eeeeedee.
    .eedeeeee.
    .eeeeebee.
    ..ebeeee..
    ...eeee...`] },

  // ---------------------------------------------------------------- helper (the little reindeer that fires with you)
  deer: { m: true, f: [`
    c.c..
    .cc..
    ..c.c
    ..ccc
    .eccc
    ..c0c
    ..ccc
    ...ca`] },

  // ---------------------------------------------------------------- enemies
  ginger: { m: true, f: [`
    .....ddd
    ....dddd
    ....d0dd
    ....dddd
    ....dd66
    .....ddd
    ddd.dddd
    d6dddddd
    dddddddl
    ....dddd
    ....dddh
    ....dddd
    ...dddd.
    ..dddd..
    ..d66d..
    ..ddd...`, `
    .....ddd
    ....dddd
    ....d0dd
    ....dddd
    d...dd66
    d6...ddd
    ddd.dddd
    .ddddddd
    ...ddddl
    ....dddd
    ....dddh
    ....dddd
    ...dddd.
    ...ddd..
    ...d66..
    ...ddd..`] },
  bat: { m: true, f: [`
    ........
    .......p
    ......pp
    .....lll
    a...llll
    aa..l6ll
    aaa.l6ll
    aaaalq0l
    9aaallll
    .9a.llll
    ..9.lllk
    .....lkk
    ......kk`, `
    ........
    .......p
    ......pp
    .....lll
    ....llll
    ....l6ll
    ..a.l6ll
    .aaalq0l
    aaaallll
    aa9.llll
    a9..lllk
    9....lkk
    ......kk`] },
  humbug: { m: true, f: [`
    .....aaa
    .....aaa
    .....lll
    ...aaaaa
    ....ssss
    9..sq0ss
    .9.sssss
    ..9sstss
    9.ssstss
    .9ssstss
    ..ssstss
    9.ssstss
    .9.sstss
    ....ssss
    .....sss`, `
    .....aaa
    .....aaa
    .....lll
    ...aaaaa
    ....ssss
    ...sq0ss
    99.sssss
    ..9sstss
    ..ssstss
    99ssstss
    ..ssstss
    ..ssstss
    99.sstss
    ....ssss
    .....sss`] },
  nutcracker: { m: true, f: [`
    ....aaaa
    ....aaaa
    ....aapp
    ....aaaa
    ...ppppp
    ..66xxxx
    ..66x0xx
    ..66xxxk
    ...x6666
    ...x6a6a
    ..llxxxx
    .6lllllp
    .xlllllp
    ...lllll
    ...aaa..
    ..aaaa..`, `
    ....aaaa
    ....aaaa
    ....aapp
    ....aaaa
    ...ppppp
    ..66xxxx
    ..66x0xx
    ..66xxxk
    ...x6666
    ...x0000
    ..llx6a6
    .6llxxxx
    .xlllllp
    ...lllll
    ...aaa..
    ..aaaa..`] },
  cane: { f: [`
    ...6ll66....
    ..66ll66l...
    .ll....6ll..
    .l6.....l6..
    ........66..
    ........ll..
    ........l6..
    ........66..
    ........ll..
    ........l6..
    ........66..
    ........ll..`] },
  top: { m: true, f: [`
    .......9
    .......9
    .......9
    .....ppp
    ...lllll
    ..l60lll
    .wwwwwww
    qqqqqqqq
    .wwwwwww
    ..llllll
    ...lllll
    ....hhhh
    .....hhh
    ......hh
    .......9
    .......9`, `
    .......9
    .......9
    .......9
    .....ppp
    ...lllll
    ..l60lll
    .qqqqqqq
    wwwwwwww
    .qqqqqqq
    ..llllll
    ...lllll
    ....hhhh
    .....hhh
    ......hh
    .......9
    .......9`] },
  teeth: { m: true, f: [`
    .c..c...
    .cc.c...
    ..ccc...
    ...cc...
    ..nn60nn
    .nnnnnnn
    .n666666
    .n6a6a6a
    ........
    ........
    .n6a6a6a
    .n666666
    .nnnnnnn
    ..nnnnnn
    ...a..a.
    ..aa.aa.`, `
    ........
    .c..c...
    .cc.c...
    ..ccc...
    ...cc...
    ..nn60nn
    .nnnnnnn
    .n666666
    .n6a6a6a
    .n6a6a6a
    .n666666
    .nnnnnnn
    ..nnnnnn
    ...a..a.
    ..aa.aa.
    ........`] },
  cube: { m: true, f: [`
    .6666666
    6llllqqq
    6llllqqq
    6l60lqqq
    6llllqqq
    6wwwwhhh
    6wwwwhh0
    6wwwwhhh
    6wwwwhhh
    6sssslll
    6sssslll
    6sssslll
    .6666666`] },
  spring: { m: true, f: [`
    l......p
    ll....pp
    .ll..hhh
    .lllhhhh
    ..llhhhh
    ..666666
    ..660666
    ..666666
    ..66l666
    ..660000
    ...66666
    ....6666`] },
  penguin: { m: true, f: [`
    .......l
    ......hh
    .....hhh
    ....6666
    ....0000
    ...00600
    ...0000o
    ..000666
    .0006666
    .0066666
    0.066666
    0.066666
    ..006666
    ...00666
    ....oo..
    ...ooo..`, `
    .......l
    ......hh
    .....hhh
    ....6666
    ....0000
    ...00600
    ...0000o
    ..000666
    00006666
    0.066666
    ..066666
    ..066666
    ..006666
    ...00666
    ...oo...
    ..ooo...`] },
  skua: { m: true, f: [`
    ........
    ........
    ........
    ......cc
    c....cc0
    cc...ccc
    bccc.cco
    .bccccee
    ..bcccee
    ...bccee
    .....cce
    ......cc
    ......bb
    .....b.b`, `
    ........
    ........
    ........
    ......cc
    .....cc0
    .....ccc
    ..cccco.
    .bccccee
    bbccccee
    b..bccee
    .....cce
    ......cc
    ......bb
    .....b.b`] },
  wisp: { m: true, outline: '3', f: [`
    .......z
    ......zz
    .....zza
    ....zzaa
    ....zaaa
    ...zzaaa
    ...za6wa
    ..zzaawa
    ..zaaaaa
    ..zaaa00
    ..zzaaaa
    ...zzaaa
    ....zzza
    ......zz`, `
    ......z.
    ......zz
    ....zzza
    ....zzaa
    ...zzaaa
    ...zaaaa
    ..zza6wa
    ..zaaawa
    ..zaaaaa
    ..zzaa00
    ...zaaaa
    ...zzaaa
    .....zza
    .......z`] },
  imp: { m: true, f: [`
    ..a.....
    ..aa....
    ...aa.bb
    ....bbbb
    ...bbq0b
    ...bbbbb
    ...bb6b6
    ....bbbm
    .cc.cccm
    c.cccccc
    c..ccccc
    ...ccccc
    ...cc.cc
    ..bb..b.
    ..aa....`, `
    ..a.....
    ..aa....
    ...aa.bb
    ....bbbb
    ...bbq0b
    ...bbbbb
    ...bb6b6
    c...bbbm
    cc..cccm
    .cc.cccc
    ...ccccc
    ...ccccc
    ...cc.cc
    ...bb.b.
    ...aa...`] },
  mask: { m: true, f: [`
    .b......
    .bb.....
    ..bb.999
    ..bbb999
    ...9cccc
    ..9ccccc
    ..9c66cc
    ..9c60cc
    ..9ccccc
    ...ccddd
    ...c6c6c
    ...cc666
    ....cccl
    .....ccl
    .......l`] },
  bell: { m: true, f: [`
    .......9
    .......9
    ......pp
    .....ppp
    ....pqpp
    ....pqpp
    ...ppqpp
    ...ppppp
    ..pppppp
    .ppppppp
    .ooooooo
    ......aa
    .......a`] },
  drone: { m: true, f: [`
    999..999
    .9....9.
    .aa..aaa
    ..aaaaaa
    ..aw0aaa
    ..aaaaaa
    ...aaaaa
    ....dddd
    ....dddd
    ....dd6d`, `
    .99..99.
    999..999
    .aa..aaa
    ..aaaaaa
    ..aw0aaa
    ..aaaaaa
    ...aaaaa
    ....dddd
    ....dddd
    ....dd6d`] },
  rock: { f: [`
    ...9999...
    ..988899..
    .98888899.
    9888889999
    9889999999
    999999999a
    .99999999a
    .9999999a.
    ..9999aa..
    ...aaaa...`] },
  coconut: { f: [`
    ..cccc..
    .cddddc.
    cdbddbdc
    cddddddc
    cdddbddc
    cddddddc
    .cddddc.
    ..cccc..`] },
  crab: { m: true, f: [`
    .......l
    ......ll
    m.m..666
    mmm..666
    .mm..oo0
    ..m.oooo
    ..moooom
    .o.ooooo
    o.oooooo
    ..o.oooo
    .o......`] },
  // ---------------------------------------------------------------- HUD bits
  life: { f: [`
    ....66.
    ...l66.
    ..lll..
    .lllll.
    6666666
    6666666`] },
  star: { m: 'odd', f: [`
    ....q
    ....q
    ...qq
    qqqqq
    .qqqq
    ..qqq
    ..qqq
    .qq.q
    .q...`] },
};

export type Bank = Map<string, Surface[]>;

/** Indexed frames for a sprite name (unbaked). Boss art is painted, not ASCII. */
export function buildFrames(): Map<string, PixBuf[]> {
  const out = new Map<string, PixBuf[]>();
  for (const [name, def] of Object.entries(D)) {
    const frames = def.f.map((art, i) => {
      let b = PixBuf.ascii(art, def.m ?? false, `${name}#${i}`);
      if (def.outline !== false) b = b.pad(1).outline(def.outline ?? '0');
      return b;
    });
    out.set(name, frames);
  }
  // Candy cane spins through four orientations.
  const cane = out.get('cane')![0]!;
  out.set('cane', [cane, cane.rot90(), cane.rot90().rot90(), cane.rot90().rot90().rot90()]);
  // Ornament colourways: frame index = colour.
  const orn = out.get('orn')![0]!;
  out.set('orn', [orn, orn.clone().swap('l', '3').swap('k', '2'), orn.clone().swap('l', 'h').swap('k', 'g'),
    orn.clone().swap('l', 'p').swap('k', 'o'), orn.clone().swap('l', 's').swap('k', 'r'), orn.clone().swap('l', 'v').swap('k', 'g')]);
  for (const [name, frames] of paintBosses()) out.set(name, frames);
  return out;
}

let cache: Map<string, PixBuf[]> | null = null;

/** Bake every sprite through an era palette. */
export function bakeSprites(pal: Uint32Array): Bank {
  cache ??= buildFrames();
  const bank: Bank = new Map();
  for (const [name, frames] of cache) bank.set(name, frames.map((f) => f.bake(pal)));
  return bank;
}

export function spr(bank: Bank, name: string, frame = 0): Surface {
  const f = bank.get(name);
  if (!f) throw new Error(`no sprite "${name}"`);
  return f[Math.abs(frame | 0) % f.length]!;
}
