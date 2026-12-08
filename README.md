# Striker Cup — make.fun "Make the best soccer game"

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ccc2710/makefun-soccer-game-entry/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ccc2710/makefun-soccer-game-entry/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entry for the [make.fun bounty: Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100, free, deadline 2026-12-09 00:00 CST).

## The game

**Striker Cup** is an original 5-a-side arcade soccer game that runs in a desktop browser from static files, no network request. Azure FC (you, blue) takes on Crimson FC (red, AI) in a two-minute match on a striped pitch with a live crowd.

- **Play it:** open `game/index.html` in desktop Chrome, or serve the folder (`python3 -m http.server` inside `game/`) and open http://localhost:8000.
- **Move:** WASD or arrow keys steer the highlighted player (auto-switches to whoever is nearest the ball).
- **Shoot:** SPACE shoots at goal, or click the pitch to shoot towards that spot — shots rise off the ground.
- **Pass:** X passes to the best-placed teammate; a pass travels with a visible trail.
- **Match:** a 2:00 clock counts down on the scoreboard; goals bring a GOAL! banner, a cheering crowd and confetti, then a kick-off. At 0:00 the full-time result shows and R (or a click) starts a rematch. P pauses, M mutes.
- **Sound:** every effect (kick, whistle, crowd cheer) is synthesised with WebAudio — no audio files.

## Files

- `game/index.html` — the page; loads the scripts below with plain `<script>` tags.
- `game/src/config.js` — pitch, teams, formation and tuning in one place.
- `game/src/world.js` — match state, ball physics, dribbling, tackling, shooting, passing, AI and the match clock.
- `game/src/render.js` — stands and crowd, pitch markings, goals, players, ball, scoreboard, clock and overlays.
- `game/src/input.js` — keyboard and mouse input.
- `game/src/audio.js` — synthesised sound effects.
- `game/src/shots.js` — staged screenshot scenes (`?shot=kickoff|play|goal|end`), deterministic per seed.
- `game/src/main.js` — the animation loop, title / pause / restart controls and staged mode.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.
- `screenshots/` — 4 screenshots, real renders of the game's own code (goal celebration cover, open play, kick-off, full time).

## Screenshots

The cover (`1-goal.jpg`) is the goal celebration: the shot rising into the net, the crowd on its feet and the scoreboard reading 2-1 with 00:47 left.
