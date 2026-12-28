# AGENTS.md

Static vanilla-JS Pac-Man (HTML/CSS/JS, no build, no dependencies, no test/lint tooling). Also the practice project for spec-driven development.

## Run / verify

- Open `src/index.html` directly in a browser. `file://` works — no modules, no fetch, no dev server needed.
- There is no automated test or lint command. Verification is manual play in the browser.

## Architecture (load order matters)

- `src/index.html` loads scripts in strict order: `maze.js` → `game.js` → `render.js` → `main.js`. They are classic scripts sharing globals; each file exports via `window.X = ...` at the bottom. Do not convert to ES modules without reworking this wiring.
- `maze.js`: pristine `MAZE` (28×31) plus `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`. Never mutate `MAZE` — `createGame()` deep-copies it into `game.grid`.
- Tile encoding (see `parseTile` in `maze.js`): `1` wall, `2` dot, `0` empty, `3` pen door (blocks pacman only, not ghosts).
- `game.js`: state and rules (`createGame`, `update`). `game.state` is one of `start` / `playing` / `won` / `lost`.
- `render.js`: draws from `game.grid`, not `MAZE`, so eaten dots disappear.
- `main.js`: RAF loop, keyboard input, start/win/lose overlay.
- Movement is frame-based (`PACMAN_SPEED = 1/8`, `GHOST_SPEED = 1/10` cell/frame). Turning/eating logic only runs when coordinates are "aligned"; changing speeds affects that behavior.

## Spec-driven workflow

- Specs live in `specs/NN-slug.md` (the `specs/` folder may not exist yet). Flow: `/spec <feature>` writes a Draft spec → **a human** flips the state to `Approved` → `/spec-impl NN-slug` implements it.
- `/spec-impl` refuses any spec whose state does not mean "Approved" (in any language) and creates branch `spec-NN-slug`. It pauses for review after each plan step.
- Commits are controlled by `specs/.spec-config.yml`: `AutoCommitSteps` defaults to `false` — do **not** commit steps unless it is `true` or the user explicitly asks. Never push.
- Skills are pinned in `skills-lock.json`; sources live in `.agents/skills/`.
- The `/spec` skill requires replying in the language of the user's prompt.

## Conventions

- Comments, UI strings, and README are in Spanish — write new ones in Spanish too.
- Code style: 2-space indent, spaces inside parens/brackets: `map( ( row ) => ... )`, `if ( !dir ) return;`, `ctx.arc( cx, cy, ... )`. Match it.
