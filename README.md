# best-flight-game-20261126-0057-v1

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/alwanali22/best-flight-game-20261126-0057-v1/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/alwanali22/best-flight-game-20261126-0057-v1/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

RIDGE RUNNER — fly a Kestrel-7 bush plane through a mountain valley: thread the ring course, land on the valley strip, or dash to the far beacon before the fuel runs out. A complete flight game in the browser: 3D terrain with a river, runway, trees and houses, a working cockpit (altimeter, airspeed, vertical speed, heading, artificial horizon, throttle and fuel), stall and crash physics, engine hum and warning chimes, and three missions with scoring.

## Run it

```sh
python3 -m http.server 8000 --directory game
```

Then open http://localhost:8000 — no build step, no network requests, everything runs from local files.

## Play

- W/S or Up/Down — pitch, A/D or Left/Right — bank and turn
- Shift/E — throttle up, Ctrl/Q — throttle down
- C — switch chase / cockpit camera, P — pause, R — restart mission, M — menu
- Click a mission on the title screen, or press 1 / 2 / 3

Missions: RING RUN (6 rings in order, +500 each), STRIP LANDING (land soft, slow and straight on the strip), VALLEY DASH (reach the far beacon on one tank). Low passes under 18 m at speed pay +25. Watch the stall warning — below 19 m/s the wing quits.

## Layout

- `game/` — the game itself: `index.html`, `styles.css`, `src/` (one module per job: input, audio, terrain, aircraft, hud, missions, shots, main), `vendor/three.module.min.js` (Three.js 0.160.0, vendored)
- `screenshots/` — the four entry screenshots, taken from the game's own `?shot=` poses
- `shots.json` — the screenshot poses
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — make.fun's game library, copied unchanged from the kit

---

<sub>Entered on [make.fun](https://make.fun/?ref=96scxnkd&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
