# Guidelines for Junie on Cloud Nine Flight

Cloud Nine Flight is a hands-free booth mini game for Cloud9 events (Cloud9 x JetBrains
"Sky's The Limit" hackathon, Category 3). Players flap their arms in front of a camera to fly
a paper bird up through nine cloud layers in 60 seconds.

## How the code is laid out
- `js/sim.js`: pure, deterministic game simulation (no DOM). All gameplay rules live here.
- `js/config.js`: every tuning number. Change numbers here, not inside the simulation.
- `js/gesture.js`: turns MediaPipe pose landmarks into lean, flaps and the "wings up" start pose. Pure and testable.
- `js/input.js`: camera input (MediaPipe, bundled in `vendor/`) and keyboard/touch fallback, same interface.
- `js/render.js`: canvas drawing only. No gameplay rules.
- `js/main.js`: booth state machine (setup, attract, countdown, play, result).
- `js/leaderboard.js`: today's top 10, stored in localStorage on the booth device.
- `tests/`: Node built-in test runner (`node --test tests/*.test.mjs`). No npm dependencies.

## Rules
- Plain ES modules, no build step, no npm runtime dependencies. The site is served as static files.
- Keep the simulation pure and deterministic for a given seed; add or update tests for every rule change.
- Run `node --test tests/*.test.mjs` before finishing; all tests must pass.
- Booth requirements: a full loop (start, play, score screen), clean reset between players, no crashes during hours of play.
- Original names and art only. Do not use Riot Games names, characters, maps or assets, or any copyrighted music.
- Privacy: camera frames must stay on the device. Never upload, save or log video or landmarks.
- Keep `README.md` accurate when behaviour changes.
