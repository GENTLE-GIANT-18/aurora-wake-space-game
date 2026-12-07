# aurora-wake-space-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/GENTLE-GIANT-18/aurora-wake-space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/GENTLE-GIANT-18/aurora-wake-space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**AURORA WAKE — a survey of the Veil Reach.** You are Captain Ilya Voss of the survey
ship AURORA WAKE, last ship of the lost Meridian convoy. Chart five worlds, recover their
Beacon Shards, and return to the Waystation to reignite the Veil Gate and bring the
convoy home.

## How it plays

- **Two scales in one game**: orbital flight across a painted nebula sector — thrust
  with inertia, dodge the asteroid belt, shelter from solar flares — and a surface
  rover mode on every planet: drive, jump, collect samples, avoid crater pits.
- **A real story arc with a win**: five named worlds (Keth, Vire, Sable, Iona, Thren),
  one Beacon Shard each, and a final docking at the Waystation to light the Veil Gate.
  Win screen shows score, time and grade.
- **Resource tension with real choices**: fuel burns on thrust, hull takes hits from
  asteroids and flares, samples earn credits, and the Waystation sells fuel and
  repairs. Running dry or flying reckless can end the survey.
- **A discovery log that proves progress**: every find is logged with a name and a
  line of flavour ("Glass Desert of Keth", "The Singing Caves of Iona"); the log panel
  is always visible, next to a live sector minimap and click-to-navigate markers.
- **Living art, no files**: canvas nebula with parallax starfield, five planets with
  distinct palettes and atmospheres, drifting asteroids, a comet, an animated
  Waystation beacon — plus synthesized WebAudio (thrust hum, pickup chimes, landing
  thuds). Fully offline; no network request, no library.

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

**Controls — orbit:** W A S D / arrows to thrust · E near a planet to land · E near the
Waystation to dock · click a planet to set a nav marker.
**Controls — surface:** A / D to drive the rover · W / Space to jump · collect 3 samples
per world to recover its Beacon Shard · E to return to orbit.
