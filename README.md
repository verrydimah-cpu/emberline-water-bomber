# Emberline — Water Bomber over Pine Valley

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/verrydimah-cpu/emberline-water-bomber/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/verrydimah-cpu/emberline-water-bomber/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

You are the pilot of a red-and-white water bomber over Pine Valley. Forest-fire
fronts are creeping downwind toward the village and its runway. Scoop water low
over the lake, climb to the flame line, and drop it dead-centre — before the
fire reaches the houses or the daylight runs out.

![Emberline cover](screenshots/1-cover.jpg)

## How to play

1. **Scoop** — fly low and level over the lake (under ~85 ft AGL, under 115 kt).
   The tank fills in about three seconds; spray streams off the pontoons.
2. **Climb and line up** — follow the red FIRE marker and the minimap. A full
   tank drags, so mind your speed on the climb.
3. **Drop** — press SPACE over the flame line. The water keeps your forward
   speed, falls, and drifts with the wind, so lead the fire and aim upwind.
   Coverage is scored: dead-centre drops douse far more than edge grazes, and
   chained hits build a combo multiplier.
4. **Repeat** until every front is out. You lose if the hull fails (terrain,
   pines, heat over the flames), the village burns, or daylight ends.

Three missions: **Pine Creek Calm** (2 fronts, light wind), **Ridge Wind**
(3 fronts, crosswind), **Ember Storm** (4 fronts, gusts and violent thermals).
Fires grow and creep downwind the whole sortie, thermals over the flames lift
and shake the airframe, and flying slow with the nose up stalls the wing.

## Controls

| Input | Action |
|---|---|
| ↑ / ↓ or W / S | pitch (climb / descend) |
| ← / → or A / D | bank and turn |
| Shift / Ctrl (or E / Q) | throttle up / down |
| SPACE or mouse click | drop water |
| Mouse move | steer |
| 1 / 2 / 3 | choose mission |
| Enter | start / next mission |
| P | pause |
| R | restart |
| M | mute |

The HUD shows altitude AGL, speed, heading, vertical speed, a compass strip,
water tank and hull bars, wind, score, daylight left, and a live minimap of
the lake, river, runway, village and fire fronts.

## Run it

Static files, no build step, no network requests, no external assets — all art
is drawn in code and all sound is WebAudio synthesis.

```sh
node serve.ts            # serves game/ on http://localhost:8080
node smoke.mjs           # headless logic tests (flight, fire, scoring)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the make.fun dossier
```

Add `?seed=N` for a different valley, and `?shot=cover|scoop|briefing|drop`
for the deterministic screenshot poses.

## Layout

- `game/src/flight-model.js` — pure flight physics (stall, scoop, drop ballistics)
- `game/src/fire-model.js` — fire growth, downwind creep, drop coverage, scoring
- `game/src/terrain.js` — seeded Pine Valley heightfield, lake, river, village, runway
- `game/src/missions.js` — the three sorties
- `game/src/main.js` — chase-view pseudo-3D renderer and game loop
- `game/src/aircraft.js`, `hud.js`, `input.js`, `audio.js`, `shots.js` — plane, instruments, controls, synth, screenshot poses

MIT licensed. An original game built for make.fun.
