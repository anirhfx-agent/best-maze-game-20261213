# Ember Labyrinth — dossier

## What it is

**Ember Labyrinth** is a single-player maze adventure that runs entirely in
the browser (`game/index.html`, no build step, no dependencies, no network).
Ten procedurally generated labyrinths guard the Ember Crown. In each one the
player must find the ember key, gather what gems they dare, and escape through
the gate — while wardens hunt them and fog hides every corridor not yet
walked. Clearing the tenth level wins the crown and unlocks endless depths.

## How it plays

- **Move** with WASD / arrow keys (smooth, collision-aware), click or tap a
  corridor to walk there by shortest path, swipe on touch, or use the
  on-screen d-pad. Click-to-walk automatically dodges wardens it is about to
  meet head-on.
- **Goal per level:** claim the ember key to unlock the green gate, then reach
  the gate. Reaching the gate without the key rattles the lock and tells you
  so.
- **Scoring:** gems 100, key 250, escaping 500, plus a time bonus against the
  level's par and 150 per remaining heart. Banishing a warden under starlight
  scores 200.
- **Stars:** one for escaping, one for gathering at least 60% of the gems, one
  for finishing under par. Par is derived from the true shortest
  start → key → gate route length.
- **Hearts:** three to start. Being caught costs one and returns you to the
  entrance (the warden that caught you returns home and rests, so the retry
  is a fresh run). Zero hearts ends the run.
- **Controls:** `P`/`Esc` pause, `R` restart level, `H` help, `M` sound.

## Systems

- **Maze generation.** Recursive backtracker over a cell grid, then
  *braiding*: a level-scaled share of interior walls is knocked out so the
  maze has loops and escape routes instead of being a pure tree of dead ends.
  Each level is built from a fixed seed (mulberry32), so a level is the same
  labyrinth on every visit and every machine.
- **Placement by BFS.** The gate sits at the cell farthest from the entrance;
  the key maximises its distance from both entrance and gate, so the route
  always bends. Gems and power-ups scatter away from the entrance; warden
  homes keep clear of entrance, key, and gate.
- **Warden AI.** Chasers and patrollers pathfind with breadth-first search.
  Chasers hunt the player's cell by shortest path, but only while they can
  sense the player nearby (radius grows with level); beyond that they patrol,
  so the fog is a genuine hiding place. Wardens get faster and more numerous
  each level (1 on level 1, up to 6).
- **Fog of war + minimap.** Corridors within torch radius are lit; explored
  cells stay dimly remembered on both the board and the minimap, which also
  marks the key, gate, and wardens once seen.
- **Power-ups.** ★ Starlight — untouchable for 8s, banishes wardens on
  contact. ❄ Frost — stills every warden for 6s. Lantern — pushes the fog
  back for 14s. ♥ Heart — restores health (or +300 at full hearts).
- **Progression.** Ten themed levels (Verdant Halls → The Ember Crown) growing
  from 13×9 to 31×19 cells, then endless levels beyond. Unlocks, per-level
  stars, and best score persist in `localStorage`; level select replays any
  unlocked labyrinth.
- **Presentation.** Canvas rendering with themed palettes, lit wall tops,
  torch glow, player trail, particles, animated wardens, HUD with score /
  time / gems / key / hearts, quest tracker, toasts, and WebAudio sound
  effects. Zero external assets — everything is drawn or synthesised.

## Files

- `game/index.html` — page shell, HUD, overlays, minimap, touch d-pad
- `game/style.css` — layout and theme
- `game/game.js` — generation, AI, rendering, input, sound (single file)
- `main.ts` — hand-in builder (see below)
- `screenshots/` — captures of the game running in headless Chromium
- `dossier.md` / `dossier.json` — this dossier and its machine-readable twin

## Hand-in

`node main.ts` (Node 22+, stdlib only) copies `game/`, `screenshots/`, and
`dossier.md` into `MAKEFUN_OUTPUT_DIR` (fallback `./out`) and writes
`dossier.json` and `manifest.json` there. It never writes into the repository
(the grader mounts it read-only), fails loudly if a required file is missing,
and is deterministic: the same repository produces byte-identical output.

## How it was tested

All testing was done headlessly with Chromium driven over the DevTools
protocol, playing the real game (a small `window.__maze` handle exposes state
and the same `startLevel` / `walkTo` functions the UI uses):

- **Solvability sweep:** for levels 1–12, an independent BFS in the test
  harness confirmed every cell is reachable from the entrance and both the
  key and the gate are reachable (117 to 735 cells per level).
- **Keyboard play:** arrow-key input moved the player through corridors with
  wall collision, no errors.
- **Full level completion:** click-to-walk routing claimed the key and
  escaped through the gate, reaching the level-complete screen with stars and
  stats. This playtest caught a real balance problem — a chaser reliably
  intercepted the key → gate route — which was fixed with warden sense
  radius, spawn spacing away from key/gate, a resting period after a catch,
  and click-to-walk dodging.
- **Console:** zero console errors or exceptions across title, gameplay,
  deep-level, and level-complete captures.
- **Screenshots** (`screenshots/1-title.jpg` … `4-level-complete.jpg`) are
  1440×1000 JPEG captures from those same headless sessions: title, level-2
  gameplay under fog, a deep level (6) with four wardens, and the
  level-complete screen.
- **Hand-in:** `main.ts` was run into fresh empty output directories from a
  different working directory; output contained the game, screenshots,
  dossier, and manifest, and two runs were byte-identical.
