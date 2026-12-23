# Santa's Hollow

The workshop is on strike, the tree has been stripped bare, and something under the chimney is keeping
the other list. Fly the sleigh, shoot the thieves, catch the ornaments they drop, trim the tree, and deal
with whatever turns up when the star lights.

An original holiday arcade shooter in the fixed-shooter tradition: one screen, one sleigh, waves from
above, a boss at the end of every stage. TypeScript, zero runtime dependencies, one HTML file. It runs in
any modern browser on a phone, a tablet or a desktop, upright or on its side, and installs as an app.

![Four eras of the first stage](docs/img/eras.png)

## How it plays

**Trim the tree.** Some of the enemies in each wave are carrying an ornament they stole. Shoot the
carrier and the ornament falls: catch it and it goes back on the tree, miss it and it smashes. Humbugs
dive at the tree to steal ornaments back. Fill the tree and the star lights, which is the cue for the
stage's boss.

**Ring the bell.** JINGLE clears every bullet on screen and hurts everything in it. You carry a couple.
Do not die with one in your pocket.

**Pick things up.** Power (three levels of your era's weapon), a shield, another jingle, a spare sleigh,
a reindeer who shoots when you do, and cookies for points.

**Six stages, then it loops harder:**

| Stage | Where | Boss |
| --- | --- | --- |
| 1 | The North Pole | The Eternal Fruitcake |
| 2 | Misfit Isle | The Assembled |
| 3 | an interruption | the boss of the era you picked |
| 4 | The South Pole, drawn upside down | ATNAS |
| 5 | still the South Pole | the boss of the clime you picked |
| 6 | The Hollow | Krampus |

### Pick an era and a clime

A run is one era crossed with one clime: twelve combinations, each with its own weapon, palette,
backdrop, music arrangement, screen filter, physics and two of its own bosses.

| Era | Weapon | Feel | Boss |
| --- | --- | --- | --- |
| Classic (1982) | Snowball Blaster | two shots on screen, scanlines, pulse-wave music | The Tangle |
| Victorian (1843) | Plum Pudding Mortar | slow, heavy, splashy; sepia plate; music box | Marley |
| Modern (20XX) | LED Sprayer | many small shots; glitch; saws and a kick drum | The Inflatable |
| Ancient (solstice) | Icicle Javelin | pierces whole columns; torchlight; flute and drum | The Yule Cat |

| Clime | What changes | Boss |
| --- | --- | --- |
| Snow | a little ice underfoot, gusts that bend shots | The Abominable Snow Globe |
| Beach | snowballs melt on the way up and hit softer far away, so fight close; coconuts | Sandy Claws |
| Mountain | sloping ground, rockfall, and every shot has a faint echo | The Yodel Yeti |

Three skill settings: ELF (five sleighs, slower bullets), SANTA, KRAMPUS (two sleighs, faster everything).

The first stage of a run goes easy on you whatever the setting: one diver at a time, slower and fewer
shots, calmer weather, a first boss that fights alone and hangs in the air before it drops. That hold
fades stage by stage and is gone by the fifth; a second loop gets none of it. Outside KRAMPUS a run also
starts inside a bubble that takes the first hit.

![Five of the eleven bosses](docs/img/bosses.png)

## Controls

| | Steer | Fire | Jingle | Pause / back |
| --- | --- | --- | --- | --- |
| Keyboard | arrows or A / D | Space, Z, K or Up | X, J, B or Shift | P or Escape |
| Gamepad | stick or d-pad | A or right trigger | B, X, Y or right bumper | Start |
| Touch, upright | drag anywhere | automatic (can be switched off) | the bell button | the pause button |
| Touch, sideways | hold a thumb anywhere and slide it | automatic | the bell button | the pause button |

Enter or a tap picks menu items. F toggles full screen on a desktop.

On phones and tablets:

- **Any finger steers, from anywhere** that is not a button. The other hand can ring the bell at the same
  time. Nothing is tied to the left or right side, so it works left-handed and with a tablet flat on a table.
- **OPTIONS > STEER** switches between AUTO (drag upright, thumb stick sideways), DRAG and STICK.
- **A drag follows the finger one for one on a phone.** On wider screens it carries the sleigh further than
  the finger went, up to twice as far, so one sweep still crosses a tablet.
- **Everything you tap is at least a fingertip (44 CSS px) high** where the screen has room: menu rows grow
  on touch screens, and small buttons get a larger invisible target.
- **On a tablet the pause button sits in the top corner**, away from the thumbs that hold the device.
- The first wave says how to steer. Fire is automatic unless you switch AUTO FIRE off; then it fires while
  a finger is down.

![Landscape touch layout](docs/img/landscape.png)

## Run it

Requires Node 22.18 or newer (the tools run the TypeScript sources directly) and, for the browser smoke
test only, a local Chrome or Chromium.

```sh
cd santashollow
npm ci
npm run build      # writes dist/: index.html (everything inlined), manifest, service worker, icons
npm run dev        # dev build, then serves dist/ on http://127.0.0.1:4781/
```

`dist/index.html` is self-contained: it can be opened straight from disk or dropped on any static host.
Served over HTTPS it installs as an app and plays offline. An installed copy opens from its saved files,
so after a new release it starts on the old build, fetches the new one, and restarts itself on it within a
few seconds if it is sitting on the title screen (a game in progress is left alone until it ends). The dev
server listens on all interfaces, so a
phone on the same network can open it by the computer's address.

Useful URL parameters: `?autostart=1` skips the title, `era=` `clime=` `stage=0..5` `boss=<id>` `diff=0..2`
`seed=<n>` choose what to play, `bot=0.9` lets the built-in bot play, `mute=1` silences it, `touch=1|0`
forces the touch layout on or off.

## Check it

```sh
npm run verify     # typecheck, unit tests, build, then the browser smoke test
npm test           # unit tests: simulation, every boss, layout, settings, songbook, touch controls and tap-target sizes, whole-game flow
npm run smoke      # loads dist/ in headless Chrome: phone, tablet and desktop shapes, key, finger and gamepad input, audio output, offline cache, a release arriving under an installed game
```

## Tools

Everything draws into a plain pixel buffer, so Node can render real frames with no browser. The tools
that grew out of that are kept in `tools/`:

| Tool | What it is for |
| --- | --- |
| `tools/frames.ts` | render any scene, stage or boss at any screen size to a PNG or contact sheet |
| `tools/sheet.ts` | sprite contact sheet per era |
| `tools/bossfight.ts` | put the bot in the ring with one boss: win rate, fight length, deaths, bullet count |
| `tools/balance.ts` | the bot plays whole runs for every era, clime and skill; reports how far it gets |
| `tools/stage.ts` | the bot plays one stage from a fresh run: who gets through, sleighs lost, and what took them |
| `tools/icons.ts` | app icons drawn from the game's own sprites |
| `tools/build.mjs` | bundle to one HTML file |
| `tools/smoke.mjs` | browser smoke test |

```sh
node tools/frames.ts --boss krampus --era ancient --size 426x240 --at 8,16,30 --sheet --out ../out/krampus
node tools/bossfight.ts --boss yulecat --era all --seeds 8
node tools/balance.ts --seeds 12 --size 426x240
node tools/stage.ts --stage 0 --skill 0,0.15,0.3 --seeds 30    # below 0.3 the bot plays like a first-timer
node tools/smoke.mjs update-pickup offline-cache                # smoke cases can be run by name
```

## How it is built

- `src/core/` software renderer: a `Uint32Array` framebuffer, sprites painted as text in a 36-colour
  palette that is re-graded per era, a bitmap font, a seeded random number generator.
- `src/game/world.ts` one stage of play at a fixed 60 steps per second, deterministic for a seed.
- `src/game/bosses/` and `src/game/bossart/` one pair of files per boss. `docs/BOSSES.md` is the guide to
  writing another.
- `src/game/game.ts` menus, flow between stages, HUD, the cabinet around the playfield, touch controls.
- `src/game/bot.ts` a look-ahead player used for the attract mode and for testing balance.
- `src/audio/` a small WebAudio synth and a songbook written as text.
- `src/main.ts` the only file that touches the browser: canvas, input, audio unlock, service worker.

`docs/LEARNINGS.md` records what worked, what did not, and the measured balance numbers.

## Originality and credits

Santa's Hollow is an affectionate nod to early-1980s fixed shooters; its rules, cast, art, sound and
code are its own. The characters come from folklore and the public domain (Krampus, the Icelandic Yule
Cat, Dickens's Marley, nutcrackers, gingerbread) or were invented here. The music is original chiptune
arrangements of public-domain tunes: Jingle Bells, Deck the Halls, God Rest Ye Merry Gentlemen, Joy to
the World, Silent Night, the Ukrainian carol Shchedryk, Tchaikovsky's Dance of the Sugar Plum Fairy and
Grieg's In the Hall of the Mountain King.

Licensed under Apache-2.0 (see `../LICENSE`).
