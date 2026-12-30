# Draft Duel

**Out-draft an AI that explains every move. Then watch the fight and get coached.**

A three-minute booth game for Cloud9 events, built for the Cloud9 x JetBrains
*Sky's The Limit* hackathon (Category 3: Event Mini Game).

Esports fans love the draft: the bans, the counter-picks, the moment a caster says "that pick
loses to what's left". Draft Duel puts a visitor in that seat. They ban one fighter and pick three,
taking turns with an AI that says out loud why it made each move ("I picked Keelward: it beats your
Nightpin, it works well with my Quillfire"). Both teams then fight on their own for about 20 seconds,
and a coach card shows the moment the fight turned, the best fighter, and the one swap that would
have changed the result, tested by replaying the real battle.

It teaches the thing that makes Cloud9's players good, thinking ahead, in a form anyone can try
in one turn at a booth.

## How a round goes
1. **Choose the AI's level.** Rookie makes mistakes, Pro plays well, Cloud9 thinks three moves ahead.
2. **Draft.** The AI bans, you ban, then picks go AI, you, you, AI, AI, you. You always get the last
   pick, so you can answer the AI's final choice. Each turn has a 20-second clock, so the queue moves.
   Green tags on each card show which of the AI's fighters it beats or which of yours it pairs with.
   A bar shows the live win chance as the teams fill up.
3. **Fight.** The AI predicts your chance of winning, then the teams battle. Tap Speed or Skip.
4. **Coach card.** The turning point, the best fighter, how the result compared with the prediction,
   and the best single swap for your team. Winning when the AI expected you to lose earns an upset bonus,
   and harder levels multiply your points. Today's top 10 is kept on the booth device.

The game goes back to the start by itself 30 seconds after a result, so the next visitor can walk up.

## The AI, and how it learned
Nothing about who counters whom is written by hand. It comes out of the fight rules:

- `src/battle.js` is a deterministic battle engine. Sixteen original fighters in five roles
  (Vanguard, Striker, Ranger, Mystic, Shade) each have one clear strength and one clear weakness:
  Keelward stuns Shades that dive its backline, Quillfire's burn halves healing, Longwatch sees
  through Duskmoth's stealth, Hushveil silences healers, and so on.
- `scripts/build-model.mjs` plays **30,000 random 3v3 fights** with that engine and fits a small
  model with three kinds of numbers: each fighter's own strength, how well each pair works together,
  and how much each fighter beats each other one. On fights it never saw it predicts the winner
  **76% of the time** from the draft alone (the fights themselves have some luck). The result ships
  as `src/model.js`.
- `src/ai.js` searches ahead through the rest of the draft with minimax and alpha-beta pruning,
  scoring each possible ending with the model. Rookie looks one move ahead with a lot of noise,
  Pro two moves, Cloud9 three moves and then replays the real battle for its last pick.
  Every move comes with a plain-English reason built from the same numbers.
- `src/coach.js` replays the finished draft with every legal single swap to find the one that
  would have won most often.

Measured with `scripts/eval-ai.mjs` against a simulated player who always takes the pick the model
rates best: Rookie wins about 22% of games, Pro about 61%, Cloud9 about 89%.

## Play
Open the site on any phone, tablet, laptop or booth screen. Tap, click or use the keyboard
(Tab and Enter). No camera, no sign-in, no account.

Our first entry idea, **Cloud Nine Flight** (a hands-free arm-flapping game), is still playable at
`/flight/` from the start screen.

## How it's built
Plain HTML, CSS and JavaScript modules. No build step and no runtime npm dependencies.

| File | What it does |
| --- | --- |
| `src/heroes.js` | The 16 fighters, their roles, stats and abilities |
| `src/battle.js` | Deterministic, seeded battle engine (same teams and seed, same fight) |
| `src/model.js` | Win model learned from 30,000 simulated fights (generated) |
| `src/evaluate.js` | Win chance for a full or partial draft, and Monte Carlo replays |
| `src/ai.js` | The AI drafter: look-ahead search, three levels, plain-English reasons, card hints |
| `src/draft.js` | Draft order and rules |
| `src/coach.js` | Turning point, best fighter, best swap and points |
| `src/render.js` | Canvas battle view (turns sideways on tall phone screens) |
| `src/main.js` | Screens: start, draft, battle, coach card |
| `scripts/build-model.mjs` | Simulates fights and fits `src/model.js` (`node scripts/build-model.mjs 30000`) |
| `scripts/measure.mjs` | Prints head-to-head balance for every pair of fighters |
| `scripts/eval-ai.mjs` | Measures how often each AI level really wins |

Run the tests (Node 20+): `npm test`. Run locally: `npm start` and open the address it prints.

## Built with JetBrains
- **Junie**, JetBrains' AI coding agent, runs on GitHub Actions (`.github/workflows/junie.yml`):
  comment `@junie-agent` on an issue with a task and Junie opens a pull request.
  Project rules for Junie are in `.junie/guidelines.md`.
- **JetBrains Air** is connected to this repository for automated code review of pull requests.

## Credits and licences
- Game code: MIT (see `LICENSE`).
- Cloud Nine Flight uses MediaPipe Tasks Vision and the Pose Landmarker lite model: Apache 2.0, Google
  (see `flight/vendor/mediapipe/NOTICE.md`).
- Not affiliated with or endorsed by Riot Games. All fighter names, abilities and art are original.
