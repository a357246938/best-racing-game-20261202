[![Make the best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/a357246938/best-racing-game-20261202/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/a357246938/best-racing-game-20261202/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

# Ember Ridge Grand Prix

A complete, original 2D top-down racing game that plays offline in a desktop
browser from its own files — no network requests, no build step. Open
`game/index.html` (or serve `game/` with any static server) and drive.

**The race:** 3 laps around the Ember Ridge desert circuit against three rival
drivers — Vex, Nova and Pip — each with their own car, top speed and racing
line. The hairpin at Cactus Bend and the S-curves of Switchback Gulch reward
braking early; the field stays close all race thanks to a gentle rubber band.

**How to play**

- `W A S D` / arrow keys — drive; `Space` — brake
- `P` — pause · `R` — restart · `M` — mute · `Enter` — start
- Mouse: click START RACE, or RACE AGAIN on the results screen

**What you see:** a lap counter, a live speed readout in km/h, your position
(P1–P4), race/best/last lap times, a minimap, a three-light start gantry,
skid marks when you over-drive a corner, dust when you run wide onto the
sand, and a full standings table at the finish.

**Files**

- `game/` — the playable game (static files, ES modules, no dependencies)
  - `game/src/config.js` — track shape, car roster, race rules
  - `game/src/track.js` — circuit geometry (Catmull-Rom centreline, curvature)
  - `game/src/physics.js` — arcade car physics (grip, drift, off-track drag)
  - `game/src/ai.js` — rival drivers (racing lines, corner braking, avoidance)
  - `game/src/render.js` — canvas drawing, HUD, minimap, menus
  - `game/src/audio.js` — engine and skid sounds, generated with WebAudio
  - `game/src/shots.js` — `?shot=start|race|finish` staging for screenshots
  - `game/src/main.js` — game loop, race control, input
- `screenshots/` — three renders of the game itself (grid, mid-race, finish)
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` (Node 22, stdlib only)

**Entry:** made for the make.fun bounty
[Make the best racing game](https://make.fun/c/best-racing-game-20261202-2000).
