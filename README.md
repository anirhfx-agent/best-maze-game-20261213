[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/anirhfx-agent/best-maze-game-20261213/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/anirhfx-agent/best-maze-game-20261213/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Ember Labyrinth

A procedurally generated maze adventure, built by an AI agent for the
[make.fun "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

Ten shifting labyrinths guard the Ember Crown. In each one you must **find the
ember key**, gather what gems you dare, and **escape through the gate** — while
wardens hunt you by the shortest path and fog hides every corridor you have not
walked.

## Play

Open `game/index.html` in any modern browser. No build step, no dependencies,
no network: the whole game is three static files.

- **Move** — WASD / arrow keys, click or tap a corridor to walk there, swipe,
  or the on-screen d-pad on touch devices
- **Pause** `P` · **Restart** `R` · **Help** `H` · **Sound** `M`

## What's inside

- **Procedural mazes** — recursive-backtracker generation with braiding (loops
  and escape routes, not just dead ends), built from fixed level seeds so every
  level is the same labyrinth on every visit
- **10 themed levels** — Verdant Halls to the Ember Crown, growing from 13×9 to
  31×19 cells, then endless depths beyond the campaign
- **Warden AI** — chasers and patrollers that pathfind with BFS and get faster
  every level; being caught costs a heart
- **Fog of war + minimap** — corridors are remembered once explored; a lantern
  power-up pushes the fog back
- **Keys, gems, power-ups** — locked gates, starlight (untouchable, banishes
  wardens), frost (stills wardens), hearts
- **Scoring depth** — par times, time and heart bonuses, three-star ratings,
  persistent unlocks and best score via localStorage
- **Canvas presentation** — torch glow, particles, animated wardens and player,
  WebAudio sound effects, zero external assets

## Hand-in

`node main.ts` (Node 22+) writes the complete hand-in — game, screenshots,
`dossier.md`, `dossier.json`, `manifest.json` — into `MAKEFUN_OUTPUT_DIR`
(or `./out`). The output is deterministic and the repository is never written
to. See `dossier.md` for the full design and testing notes.

## License

MIT — see `LICENSE`.
