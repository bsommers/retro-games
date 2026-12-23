# Learnings from building Santa's Hollow

Notes for whoever builds the next game in this collection. Each one cost something to find out.

## What worked

**Draw into your own framebuffer.** Everything renders into a `Uint32Array`; the browser only ever sees
`putImageData`. Node can therefore render real frames to PNG with no browser, which made it possible to
look at every screen, at every size, from the command line (`tools/frames.ts`). Most layout and art bugs
were found by rendering a contact sheet and reading it, not by playing.

**Whole logical pixels.** The canvas is sized in logical pixels (`device pixels / k`, `k` a whole
number), then scaled by CSS with `image-rendering: pixelated`. The art is never resampled, and the same
code gives 234 x 506 on a phone and 480 x 270 on a 1080p monitor. The layout function takes that size and
decides where the playfield, the HUD and the touch controls go; nothing else knows about orientation.

**A fixed-step, seeded simulation with one random stream.** It makes tests exact (`same seed, same run`),
lets the bot replay a failure, and gave a cheap, strong test: draw every frame in one run and none in
another and compare the final state. Drawing code that touched the simulation's random stream would fail
it at once.

**A bot as the first player.** `src/game/bot.ts` is about 130 lines of look-ahead dodging. It drives the
attract mode, the smoke test, the per-boss tuning tool and the balance report. It plays a whole six-stage
run in about a fifth of a second, so a 432-run balance matrix takes under a minute.

**Text for everything that is authored.** Sprites are strings of palette keys, songs are strings of note
names, waves are tables. Four eras come from one set of sprites and one songbook by re-grading the
palette and swapping the instruments.

**One file pair per boss, stubbed and wired first.** Ten bosses were written in parallel by separate
agents. What made that safe: the registry and placeholder files existed before anyone started, each
agent owned exactly two files, and `docs/BOSSES.md` plus `tools/bossfight.ts` gave them the contract and
a way to measure their own work.

## What the balance tool found that play-testing would not have

Run `node tools/balance.ts` before believing any tuning number. The first run of it found:

- **A soft lock.** On the beach, shots vanished at 60% of the screen height. Nutcrackers sit in the
  formation and never dive, so they could not be hit and the wave never ended: 33 of 288 runs stalled.
  The fix was to change the rule, not the enemy: shots now melt (down to about a third of their damage
  at the top) instead of vanishing, so nothing is ever out of reach.
- **A NaN that never crashed.** One of the two places that create a shot lacked a new field. Damage became
  NaN, enemy health became NaN, and `NaN <= 0` is false, so those enemies were immortal. The typecheck
  would have caught it; its output had been cut off by a `tail`. Read the typecheck result, every time.
- **The default mode was the hardest.** Wind bent shots by up to 40 pixels at the top of the screen and
  the ice took over half a second to reverse on. Snow is the mode most people play first.
- **One mode was a free win.** The mountain echo repeated every shot at half damage with no cost.
- **A weapon that was three times the others.** Shots per second times damage times shots per volley,
  written out per power level, would have shown it in a minute.
- **The bot, not the game, was bad on ice.** A proportional controller overshoots on a slippery floor; a
  controller that asks for "the fastest speed I can still brake from" does not. Until that was fixed the
  tool was measuring the bot.

## Measured balance (bot, whole runs, 12 seeds per cell, all 12 era and clime pairs)

Share of whole six-stage runs the bot finished, at skill 0.3, 0.6 and 0.9. Those three were first labelled
"a first evening", "average" and "good"; the first label was wrong (see the next section), so read them only
as three points on a scale. Measured 2026-12-22 after the opening stages were eased; the figure in brackets
is the same cell before. Regenerate with `node tools/balance.ts --seeds 12 [--size 426x240] [--diff 0|1|2]`.

| Setting, screen | skill 0.3 | skill 0.6 | skill 0.9 |
| --- | --- | --- | --- |
| SANTA, portrait 240 x 426 | 63% (39%) | 81% (61%) | 97% (81%) |
| SANTA, landscape 426 x 240 | 67% (28%) | 81% (44%) | 99% (65%) |
| SANTA, desktop 480 x 270 | 51% (24%) | 78% (38%) | 95% (80%) |
| ELF, portrait | 95% (85%) | 99% (97%) | 100% (99%) |
| KRAMPUS, portrait | 17% (10%) | 26% (15%) | 64% (33%) |

No run stalled in any of these (720 runs). What the table does not hide:

- **Easing the start eased everything.** The change was aimed at stage one, and the whole run got easier
  with it: a smaller hurt circle, a bubble at the start of a run and a slower ramp through stages two to
  four all carry forward as sleighs still in hand at the end. KRAMPUS keeps 40% of the ramp and no bubble,
  and still went from 33% to 64% for the strong bot. That jump was not broken down; the hurt circle is the
  likely cause, since it is the one change that applies in full there.
- **Short screens are no longer harder for the bot** (99% against 97% for the strong one). The first boss
  now thins its patterns on a short field, as the clime bosses already did.
- **Snow is still the hard clime at low skill** (skill 0.3: 18 of 48 runs upright, against 35 on the beach
  and 37 on the mountain), even with half the wind and firmer footing on stage one.

## The first stage was too hard, and the bot said it was fine

The first person to play the published game on a phone said the first level was too hard. The balance table
at the time had the weakest bot finishing stage one in 96% of runs. Both were true: the bot reacted within
a few frames, saw every bullet and never lost its place, so "skill 0.3" was nothing like a first evening.

What fixed the measurement, then the game:

- **A first-timer model.** Below skill 0.3 the bot now reacts up to a third of a second late, sometimes
  keeps doing what it was doing, lands its thumb a few pixels off, brakes late on ice and forgets the bell
  (`src/game/bot.ts`). `tools/stage.ts` plays one stage from a fresh run and reports who got through, how
  many sleighs went, and what took them. On the published build that player got through stage one in 9% of
  runs upright and 1% sideways (skill 0.15, SANTA, 360 runs each), and never at skill 0. Most were rammed
  by a diving gingerbread man aimed straight at where they stood.
- **`calm`, one number per stage** (`CALM` in `src/game/config.ts`: 1, 0.7, 0.45, 0.25, 0, 0). The world
  hands enemies and bosses a slowed copy of the difficulty and a milder copy of the clime, so every enemy
  and boss is eased without touching its code. On top of that the first stage sends one diver at a time,
  aims dives wider, starts specials later and keeps them out of the boss fight.
- **The first boss was unfair in one specific way.** The Fruitcake tracked the sleigh right up to the
  moment it dropped. It now stops and shakes in place first (longer on stage one), so the shadow on the
  ground means something. Its fan has an even count on stage one, which leaves a gap straight down.
- **A hurt circle well inside the drawing** (radius 3, was 4.5) and a bubble at the start of a run.
- **The bot reads telegraphs now.** `Boss.warned()` reports where a telegraphed attack will land and the bot
  treats it as a place not to stand. Without that, the slam was the top cause of lost sleighs for every bot
  and hid everything else.

Stage one after the change, skill 0.15 on SANTA: 96% get through upright (0.6 sleighs lost on average) and
76% sideways (1.4). At skill 0: 69% and 27%. On ELF both get through every time. A unit test holds the
default setting to at least 9 of 12 upright and 7 of 12 sideways.

Still true: stage two is the next wall for that player (42% get through from a fresh run at skill 0.15),
and sideways is harder than upright for them, almost all of it in the boss fight. The model is a guess at a
person, checked against one sentence of feedback. Treat its numbers as better than the old bot's, not as
measurements of people.

## Things to watch for

- **Absolute pixel sizes in a game that changes shape.** A 60-pixel claw reach is 14% of a tall field and
  25% of a short one. Landscape was much harder than portrait until bosses scaled their geometry.
- **Agents compensate locally.** Several boss authors found that shots could not reach their boss on the
  beach and each lowered their own boss; two added "wide screens get more bullets" multipliers to hit a
  target number. Each change was reasonable alone. The global cause was only visible from whole runs.
- **The bot only sees the telegraphs it is told about.** Ground markers and wind-up poses are drawn, not
  simulated. A boss can report one through `Boss.warned()`; so far only the Fruitcake's slam does. Every
  other marked attack (Sandy Claws' pinch, for one) the bot still walks into, so its loss rate to those
  overstates how hard they are for a person.
- **Browser smoke tests must prove the game is stepping.** A page that loads and shows a title is not a
  running game. `tools/smoke.mjs` waits on the world clock, sends real key and pointer events, and checks
  that the sleigh moved and shots were fired.
- **Service workers and query strings.** Play options live in the query string; the cache key drops it,
  or every `?seed=` would be a cache miss when offline.
- **`String.replace` with a bundle.** Minified JavaScript contains `$&` and `$1`. Inline it with a
  replacement function, never a replacement string.
- **Audio needs a gesture, and the request comes first.** The game asks for title music before any key is
  pressed. The synth remembers the request and starts it on unlock.

## Touch controls: what an audit by measurement found

The game drew its menus for a keyboard and then accepted taps on them. Measuring every tap target in CSS
pixels, per device shape, found what looking at frames had not:

- **Menu rows were 19 to 28 CSS px tall on phones.** The game works in logical pixels and had no idea how
  big a finger was. The shell now passes the size of a fingertip (44 CSS px) in game pixels with the
  layout, and rows and buttons are sized from it. On a tablet the same 44 px is only 15 game pixels, so
  nothing there had to change.
- **The tablet pause button sat where the left thumb holds the device.** With no gutters to put buttons
  in, they overlay the playfield, and the bottom corners are the grip. Pause moved to the top corner.
- **The thumb stick only listened on the left 55% of the screen and was invisible on tablets.** Now any
  finger steers from anywhere, a ring is drawn under the thumb, and the first wave says how to steer.
- **A one-for-one drag is right on a phone and tiring on a tablet.** Crossing a 10 inch screen took a
  whole-arm sweep. Past phone width the drag gains up to 2x.
- **Give the choice.** AUTO picks drag upright and stick sideways; OPTIONS > STEER overrides it.

The check that keeps this fixed is a unit test over eight device shapes that fails if any tap target is
smaller than a fingertip or hangs off the screen, plus browser cases that tap through the menus, drag on a
tablet, steer and ring the bell with two fingers at once, and drive a faked gamepad.

## Updates reach an installed game on the first launch after a release

The worker serves the saved copy first, so the first launch after a release used to show the old game and
only the second showed the new one. Now the page restarts itself: a new build is a new worker (its cache
name carries the build id), it takes over the open page, and on `controllerchange` the page reloads once
if it is on the title screen (`src/main.ts`). A run in progress or a name being entered waits for the
title. A sessionStorage note of the build it restarted from stops any loop. The worker fills its cache
with `cache: 'reload'` so a new build cannot be filled from the browser's HTTP cache.

The smoke case `update-pickup` serves the real build, swaps in a copy with another build id when the page
asks, reloads once and requires the builds seen by the three page loads to be old, old, new. With the
restart removed the case times out, so it does test the thing.

A copy installed before this change does not have the restart code yet: it needs the old two launches one
last time.

## Not done

- Not played by a person on a physical phone or tablet, or with a physical gamepad. Keys, fingers and a
  gamepad are all exercised in headless Chrome, but the fingers are synthesised pointer events and the
  gamepad is a fake object: how the controls feel in the hand, and how the music sounds, are unverified.
- iOS Safari has never run this build. The touch handling avoids the known traps (no scrolling, zooming,
  callouts or selection; audio starts inside the first gesture) but that is by construction, not by test.
- No screen-reader mode beyond the canvas label, and no colour-blind palette.
