# Writing a boss

A boss is two files and nothing else:

| File | Holds |
|---|---|
| `src/game/bosses/<id>.ts` | behaviour: a class extending `Boss` |
| `src/game/bossart/<id>.ts` | art: `paint()` returning the boss's sprites |

Both are already wired into `bosses/index.ts` and `bossart.ts`. `THE ETERNAL FRUITCAKE`
(`bosses/fruitcake.ts`, `bossart/fruitcake.ts`) is the reference implementation: read both first.
Names, taglines, hit points and score live in `BOSS` in `src/game/config.ts`.

## The contract

```ts
export class Thing extends Boss {
  constructor(w: World) { super(w, 'thing'); }
  step(w: World): void {}                 // one 60 Hz step of the fight (not called while entering or dead)
  draw(s: Surface, w: World): void {}     // every frame, including entering and dying
  circles(): HitCircle[] { return []; }   // what sleigh shots can strike
  hurt(): HitCircle[] { return this.circles(); }  // what kills the sleigh on contact (override if different)
}
```

- `HitCircle` is `{ x, y, r, k, tag? }`. `k` multiplies damage; `k: 0` deflects the shot with a clink;
  leave a circle out entirely to let shots pass through. The first circle a shot overlaps wins, so list
  weak points before armour. `tag` is yours, for routing.
- `damage(w, dmg, c)` applies a hit. The default subtracts from `this.hp` and flashes. Override it to route
  damage to parts by `c.tag`. A JINGLE calls it with a synthetic circle that has no tag: handle
  `c.tag === undefined`.
- `onDeflect(w, c, x, y)` is called when a shot bounces off a `k: 0` circle (reflect it, taunt, flinch).
- `this.hp`, `this.maxHp` and `this.frac` (1..0) drive the health bar. The fight ends when `hp <= 0`.
  Bosses with parts keep `hp` equal to everything that is still breakable, so the bar stays honest.
  Never leave the boss with nothing vulnerable for more than about four seconds.
- `this.t` is seconds of fight, `this.entering` is true while it descends to `homeY(w)`, `this.flash > 0`
  just after a hit, `this.dead` / `this.deadT` during the three second death. `whileDead(w)` is the death
  animation (default: sink, shake, burst); override it for something better, keep it under three seconds.
- `this.put(s, w, name, frame, x, y, flash?, flipX?)` blits a sprite centred on a point, white when hit.

## What the World gives you

| Call | Use |
|---|---|
| `w.W`, `w.H`, `w.t`, `w.player.x`, `w.player.y`, `w.groundAt(x)` | geometry and the sleigh |
| `w.sx`, `w.sy` | multiply horizontal and vertical speeds by these, so fights feel the same at every size |
| `w.bs(k)` | enemy bullet speed for this stage and skill; use `k` from about 0.8 to 1.4 |
| `w.diff.fire` | multiply fire timers by it (`this.fireT -= STEP * w.diff.fire`) |
| `w.fire(sprite, x, y, vx, vy, { ax, ay, r })` | one bullet; `r` is its radius (default 2) |
| `w.fireAimed(sprite, x, y, speed, n, arc)`, `w.fireRing(sprite, x, y, n, speed, phase)` | fans and rings |
| `w.spawn(kind, x, y)` | an enemy from `enemies.ts` (kinds below) |
| `w.burst(x, y, n, keys, speed, grav)` | particles in palette colours |
| `w.float(text, x, y, key)` | a bark in the playfield; never draw text yourself (one chapter is upside down) |
| `w.sfx(name)`, `w.shakeAdd(n)`, `w.flash = 0.2` | feedback |
| `w.rng` | the only source of randomness: `next()`, `range(a, b)`, `int(a, b)`, `chance(p)`, `pick(list)` |
| `w.c(key)` | a palette colour for `Surface` primitives |
| `w.run.lives`, `w.run.jingles`, `w.wind` | readable; change them only if that is the boss's whole joke |

Bullet sprites: `eb_candy`, `eb_coal`, `eb_nut`, `eb_shard`, `eb_snow`, `eb_fire`, `eb_bubble`, `eb_note`,
`eb_green`. A boss may add its own small sprites in its art file and fire them by name.

Enemy kinds for adds: `ginger`, `bat`, `humbug`, `nutcracker`, `cane`, `top`, `teeth`, `cube`, `spring`,
`penguin`, `skua`, `wisp`, `imp`, `mask`, `bell`, `drone`, `rock`, `coconut`, `slice`, `crab`. Anything else
a boss needs (tentacles, hands, orbiting parts) it owns itself: keep the state in the class, draw it in
`draw`, expose it through `circles()` and `hurt()`.

Sound names that exist: `shoot2 hit pop boom clink warn bosshit bah nut tick chomp boing growl bell wisp
whoosh slam thud power jingle`. Use only these.

## Art

Sprites are painted into a `PixBuf` in palette keys (`'0'`..`'9'`, `'a'`..`'z'`, see `BASE` in
`src/game/palette.ts`) and baked through the era palette, so every boss is automatically regraded for all
four eras. Primitives: `rect`, `ellipse`, `line(…, thick)`, `poly`, `set`, `paste`, `swap`, `flipX()`,
`rot90()`, `shiftRows`, then `outline('0')` last. Leave a one pixel transparent margin for the outline.

```ts
export function paint(): BossArt {
  return [['b_thing', [body(false), body(true)]], ['b_thing_hand', [hand()]]];
}
```

Every sprite name starts with `b_<id>`. Budget: the body at rest fits in about 80 x 60 pixels, because the
landscape playfield is only 240 pixels tall. Give it a face, an idle frame and a blink or wince frame, and a
visibly different look as it loses health. Shade with two or three tones per material; flat blobs read as
placeholders.

## Rules

1. Deterministic: `w.rng` only. No `Math.random`, no clocks, no state outside the class.
2. Size-independent: place things with `w.W`, `w.H` and `this.homeY(w)`; never assume 240 x 426. The fight
   has to work in portrait (240 x 426), landscape (426 x 240) and wide desktop (480 x 270). A reach, a
   radius or a safe gap written as a plain number of pixels is twice as large a share of a 240-pixel-tall
   field as of a 426-pixel one: scale it, and measure both shapes with `tools/bossfight.ts --size`.
   On the beach (`w.clime.range < 1`) shots melt on the way up and do as little as a third of their damage
   at the top of the sky, so the base `homeY` hangs the boss lower there; if you override `homeY`, keep the
   weak points below `w.player.y * (1 - w.clime.range)`.
3. Fair: telegraph anything fast or wide for at least half a second (a shadow, a wind-up pose, a flash on
   the part that is about to fire). Leave gaps a sleigh can sit in. No more than about 90 bullets alive.
4. Remember what the player is: a sleigh on the ground that only moves left and right (about 150 pixels a
   second), firing straight up. Nothing may cover the whole ground at once, weak points have to be reachable
   from below, and anything that lands on the ground needs a shadow or a marker first.
5. It escalates: at least three stages keyed to `this.frac`, and the last third should feel different, not
   just faster.
6. Original: folklore and public domain only. Nothing that reads as a character from a film, a TV special,
   a book still in copyright or another game.
7. Touch only your two files.

## Checking your work

```sh
cd santashollow
npx tsc --noEmit                                        # must be clean for your files
node tools/sheet.ts --only b_<id> --era all --out ../out/sheet-<id>.png      # the sprites, in all four eras
node tools/frames.ts --boss <id> --at 5,9,14,22 --sheet --cols 4 --out ../out/boss-<id>-p     # portrait fight
node tools/frames.ts --boss <id> --size 426x240 --at 6,12,20 --sheet --cols 1 --out ../out/boss-<id>-l
node tools/bossfight.ts --boss <id> --seeds 6           # the bot fights it: win rate, time, deaths
node tools/bossfight.ts --boss <id> --seeds 6 --skill 0.3 --size 426x240
```

Look at the PNGs. A boss is done when it reads at a glance, the fight is visibly its own, a skill 0.9 bot
on SANTA wins most fights in 30 to 90 seconds while losing a sleigh now and then, and a skill 0.3 bot
struggles.
