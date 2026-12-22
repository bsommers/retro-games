# retro-games

Small original games in the spirit of old arcade and home-computer titles. Each game lives in its own
folder with its own `package.json`, has no runtime dependencies, is written in TypeScript, and builds to
a self-contained web app that works on phones, tablets and desktops in either orientation.

**Play them in a browser: <https://bsommers.github.io/retro-games/>** (phones, tablets and desktops).

| Game | Folder | What it is |
| --- | --- | --- |
| Santa's Hollow | [`santashollow/`](santashollow/) | A holiday fixed shooter: trim the tree, defend it from humbugs, settle things with Krampus. Four eras, three climes, eleven bosses. |
| The Emmaus Trail | [`emmaustrail/`](emmaustrail/) | A trail-survival sim about weary AI pilgrims walking to a sacred datacenter. |

## Layout

- `<game>/` one game: `src/`, `test/`, `tools/`, `static/`, `docs/`. Start with its README.
- `tools/` helpers shared by every game, all zero-dependency Node scripts:
  - `serve.mjs` static dev server
  - `shot.mjs` headless-Chrome screenshot and scripting driver (used by the smoke tests)
  - `find-chrome.mjs` locates a Chrome or Chromium binary
  - `png.mjs` PNG encoder and decoder
  - `site.mjs` assembles the web site: every built game under its folder name plus a front page that lists
    them, read from the games' own web manifests (a new game appears without editing anything)
  - `remote.sh` and `run.sh` run a command on a separate build machine when one is configured, and on
    this machine when it is not (see the comments at the top of each)
- `site/` the front page template of the web site.
- `out/` scratch output from the tools (ignored by git).
- `.github/workflows/` one workflow of checks per game, and `pages.yml`, which builds every game and
  publishes the site on each push to `main`.

## Working on a game

```sh
cd santashollow
npm ci
npm run verify
```

Node 22.18 or newer is required: the tools and tests run the TypeScript sources directly.

Licensed under Apache-2.0; see `LICENSE`.
