# The Emmaus Trail

Five weary AI agents. One handcart. One Sacred Backlog. A datacenter far away, and PI Planning will not wait.

The Emmaus Trail is an original trail-survival sim for the browser. You lead the pilgrims on foot. They burn token
credits every day. Rooms are scarce, because it is conference season everywhere. The booking site would like them
to prove they are not robots. They are robots.

## How to play

- Pick an era, a route and the order that funds you. A poorer order scores higher.
- Walk. Set the pace and the reasoning effort. Faster is rougher. Thinking less saves tokens and wears pilgrims thin.
- Keep the wallet filled. It holds at most 250k. When it is empty, the pilgrims drink from unsecured public
  endpoints. The beach road is the kindest place to learn this: an empty wallet costs half as much there.
- In towns, shop, take a gig, and try to book a room. A failed booking means a night in the car park.
- Events ask you to choose. Ailments drain coherence. Hotfix patches cure them. Spare parts mend the cart.
- A pilgrim at zero coherence dies. You file a blameless postmortem. Later parties will find it beside the trail.
- In a confrontation, the boss visibly prepares a move. Answer with the right kind: logic, charm, bribe, bluff,
  policy or tech. Three moves that land and you lose.
- Arrive before PI Planning begins. Arriving late counts, but badly.

The game saves in your browser as you go.

## Eras

| Era | What changes |
| --- | --- |
| Classic | The present day. Everything at the standard rate. |
| Victorian | Steam and punched cards. Cheaper, slower, sicker. |
| Modern | Everything is an app. Faster, but prices surge and credits burn quickly. |
| Ancient | Clay tokens and caravans. Cheap, slow and the most dangerous. It scores highest. |

## Routes

| Route | Heading | Difficulty |
| --- | --- | --- |
| The Brine Road | The coast, to the cable-landing sanctuary | 1 of 4 |
| The Frostward Way | North, to a free-cooled sanctuary | 2 of 4 |
| The Long Climb | Up, to a bunker under a peak | 3 of 4 |
| The Sealed Road | South | 4 of 4 |

The Sealed Road opens after you complete one pilgrimage.

## Run it

You need Node 22.18 or newer. The dev server comes from the monorepo's `tools/` folder, next to this one.

```sh
npm ci
npm run dev
```

Then open the printed address.

```sh
npm run build
```

This writes a static `dist/` folder. Host it anywhere. Over HTTPS you can install it as an app from the browser on
Android, iPhone and desktop, and it works offline after the first visit.

## Controls

| Input | What it does |
| --- | --- |
| Touch or mouse | Tap or click any choice or card. Drag to steer in the token rain. |
| Digits 1 to 9 | Pick the choice in that position. |
| Up and Down arrows | Move between choices. |
| Enter | Activate the focused choice. It also skips text that is still typing. |
| Arrows, Space, Enter in the CAPTCHA | Move, select a tile, verify. |
| Left and Right arrows (or A and D) in the token rain | Move. |
| Escape | Close the settings sheet. |

The gear button opens the settings: sound, text speed and travel speed.

## Source layout

| Path | What is in it |
| --- | --- |
| `src/core/` | The shared types and the seeded random number generator. |
| `src/sim/` | The engine and the balance numbers. No DOM. |
| `src/content/` | Eras, routes, events, hotels, bosses, endings and text. No DOM. |
| `src/ui/` | The interface. |
| `src/gfx/` | The pixel scene and sprites, drawn in code. |
| `src/audio/` | Music and sound effects, synthesised in code. |
| `src/minigames/` | The CAPTCHA and the token rain. |
| `src/main.ts` | Wires it all together. |
| `static/` | The page, styles, icons, manifest and service worker. |
| `test/` | Tests. Run them with `npm test`. |

There are no runtime dependencies.

## Checks

`tools/ci.sh` is the whole gate: install, typecheck, unit tests, build, and the browser smoke test. The hosted
workflow (`.github/workflows/emmaustrail.yml` at the top of the repo) runs this same file, so run it on your
machine first and push once it is green.

```sh
tools/ci.sh                    # the full gate
tools/ci.sh --quick            # typecheck and unit tests only
tools/ci.sh --node 22,24,26    # once per Node version (the one on PATH, or one under ~/.nvm)
tools/ci.sh --clean            # in a fresh copy of the files git would commit
SMOKE_GPU=swiftshader tools/ci.sh --clean --node 24    # the closest copy of the hosted run
```

It prints one line per stage and keeps each stage's full output under `../out/emmaustrail-ci/`. Set
`CI_VERBOSE=1` to print everything. It exits 0 when every stage passed, 1 when one failed, and 2 when it could not
start, so "nothing was checked" never looks like a pass. The smoke stage needs Chrome or Chromium.

## Tools

| Tool | What it is for |
| --- | --- |
| `tools/build.mjs` | Bundles the game into `dist/` and stamps the service worker. `--dev` keeps it readable. |
| `tools/ci.sh` | The CI gate, the same on your machine and in the hosted workflow (see Checks). |
| `tools/check.sh` | Typechecks and shows only the errors under the paths you name. |
| `tools/on-host.sh` | Runs a command for this game on a build host. |
| `tools/preview.mjs` | Screenshots one browser module in headless Chrome. |
| `tools/smoke.mjs` | Plays the built game to an ending in headless Chrome at three sizes (`npm run smoke`). |
| `tools/autoplay.ts` | Bots play many runs and report how they end (`--bot sensible`, `novice`, `careless` or `expert`). |
| `tools/legs.ts` | Says where on a route the damage is done: days, empty-wallet days and deaths for each leg. |
| `tools/sheet.ts` | Draws a contact sheet of every sprite. |
| `tools/icons.ts` | Draws the app icons. |

`check.sh` and `on-host.sh` need the monorepo's optional `.remote` file. Without it, set `CHECK_LOCAL=1` to run the
typecheck on your machine:

```sh
CHECK_LOCAL=1 tools/check.sh
```

## Licence

Apache-2.0. See the `LICENSE` file of the monorepo.
