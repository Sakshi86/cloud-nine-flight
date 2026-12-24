# Cloud Nine Flight

**Flap your arms. Climb nine cloud layers in 60 seconds.**

A hands-free booth mini game for Cloud9 events, built for the Cloud9 x JetBrains
*Sky's The Limit* hackathon (Category 3: Event Mini Game).

A visitor steps in front of the booth screen and raises both arms to start. The camera tracks
their body: **flapping** makes the paper bird climb, **stepping or leaning** left and right steers it.
They fly through gold rings for combo points, dodge storm clouds, and race the 60-second clock
from a sunrise sky up through nine cloud layers into space. The crowd watching sees a person
flapping like a bird, which is exactly what pulls the next player in.

## Why it works at a booth
- **Nothing to touch.** No controller to hand over, clean or lose. The camera does the work.
- **One-minute rounds** with a clear end and score screen, so the queue keeps moving.
- **Hands-free start and restart.** "Wings up" for one second starts a round. The game returns to its
  attract screen by itself after 20 seconds, and ends a round early if the player walks away.
- **Everyone takes off.** Gentle lift near the ground means kids and casual players climb, while
  only fast, well-steered flappers reach Cloud Nine (layer 9).
- **Today's top 10** with fun generated call signs (no names or photos collected).
- **Private by design.** Body tracking (MediaPipe Pose, bundled in `vendor/`) runs on the device.
  Video is never uploaded, saved or logged.
- **Works offline at the event.** No CDN calls: the tracking library and model ship with the site.

## Play
- **Booth mode:** open the site on a laptop or PC with a webcam (connect it to a big screen), choose
  *Booth mode*, stand 2 to 3 metres back so your upper body is in view, and raise both arms.
- **Keyboard:** Space to flap, arrow keys or A/D to steer. Hold Space for a second to start.
- **Phone:** tap to flap, drag sideways to steer. Touch and hold for a second to start.
- Add `?input=keys` to the URL to skip the setup screen in keyboard/touch mode.

### Staff shortcuts
| Key | Action |
| --- | --- |
| F | Full screen |
| R | Back to the attract screen |
| M | Mute or unmute |
| Shift + L | Clear today's leaderboard |

## How it's built
Plain HTML, CSS and JavaScript modules. No build step and no runtime npm dependencies.

| File | What it does |
| --- | --- |
| `js/sim.js` | Deterministic game simulation (physics, rings, stars, storms, scoring, cloud layers) |
| `js/config.js` | Every tuning number in one place |
| `js/gesture.js` | Turns pose landmarks into lean, flaps and the "wings up" start pose |
| `js/input.js` | Camera input (MediaPipe Pose Landmarker) and keyboard/touch fallback |
| `js/render.js` | Canvas drawing: sky that darkens into space, clouds, bird, particles, HUD |
| `js/main.js` | Booth state machine: setup, attract, countdown, play, result |
| `js/leaderboard.js` | Today's top 10, kept on the booth device |
| `js/audio.js` | All sounds synthesised in the browser (no music licensing) |

Run the tests (Node 20+): `npm test`. Run locally: `npm start` and open the address it prints.

## Built with JetBrains
The game is developed with **Junie**, JetBrains' AI coding agent, running on GitHub Actions
(`.github/workflows/junie.yml`), so it can be built and changed entirely from a phone:
open an issue or comment `@junie-agent` with a task, and Junie opens a pull request.
Project rules for Junie are in `.junie/guidelines.md`.

## Credits and licences
- Game code: MIT (see `LICENSE`).
- MediaPipe Tasks Vision and the Pose Landmarker lite model: Apache 2.0, Google (see `vendor/mediapipe/NOTICE.md`).
- Not affiliated with or endorsed by Riot Games. All names and art are original.
