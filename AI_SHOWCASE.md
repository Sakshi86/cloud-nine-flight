# How AI built Draft Duel

Draft Duel is a two-minute booth game: you draft three fighters against an AI that explains every pick, watch the fight play out, and a coach card shows the one swap that would have won. It was built in one week by one person working mostly from an Android phone, with AI agents doing the coding.

This page is the honest version of how that worked: what the AI did, what I did, the bugs it caught and the ideas we threw away.

## Who did what

- **Me (Sakshi):** picked the hackathon, rejected the first game, chose Draft Duel, tested every build on my phone, decided what to keep, and merged every change. I don't write code day to day.
- **Claude (Anthropic's assistant, in the Claude Duet app):** wrote most of the code, the tests and the balance tools, and checked each build on a phone-size browser before I saw it.
- **Junie (JetBrains):** runs on this repo as a GitHub Action, so I can start it from my phone by commenting on an issue. Its work is in the section below.
- **JetBrains Air:** connected to this repo for code review.

## The prompts that mattered

The build turned on three short messages, typed on a phone:

1. *"Choose any award winning out of the world idea."* The first answer was Cloud Nine Flight, a game where you flap your arms in front of the camera to fly. It worked, and it is still playable at `/flight`.
2. *"This seems very easy game … can you suggest something more intelligent."* This is the change I rejected. A flapping game is fun for ten seconds, but nobody learns anything. I wanted a game where the AI is the opponent and the teacher.
3. *"Is it like a Chess with AI but wrestling format?"* That was my test for Draft Duel. The answer was yes: a short draft where every move has a counter, then a fight you can't control, so the draft is the whole skill.

## Real moments from the build

**The AI that couldn't lose to itself.** The first balance run showed a team of three Shades (the backline assassins) won 100% of simulated fights. Claude added more spread to how divers pick targets and made guards protect allies more. Then Keelward, the guard built to stop Shades, became too strong and had to be toned down. The balance script (`scripts/measure.mjs`) re-runs thousands of fights after every change, so these swings showed up as numbers before anyone played.

**The hardest level was the easiest.** In testing, the top AI level, "Cloud9", lost more than the middle level. The cause was one flipped sign in the last-pick simulation: the AI was choosing the fighter that helped *me* most. After the fix, the levels line up: against a simple greedy player, Rookie wins about 22% of games, Pro 61% and Cloud9 89% (`scripts/eval-ai.mjs`).

**A test caught a deleted line.** A scripted edit removed an import while changing a nearby line. The page would have crashed on load. The test suite failed straight away, and the fix went in before the change was ever pushed. There are 34 tests now, and they run on every pull request.

**Too strong for a booth.** A perfect AI is no fun for someone with two minutes at an event. We changed the draft order so the player always picks last, which gives a newcomer a real chance. The AI still explains every pick ("I picked Mossback: it beats your Keelward"), so you learn even when you lose.

**Six fixes from a phone check.** Before I saw the game, Claude played four full rounds in a phone-size browser and found six layout problems: fighter names cut off, cards squeezed three to a row, the battle screen too short and then too tall, dead fighters' names covering living ones, an awkward line ("Time ran out, so you got X for you"), and green "good pick" tags on almost every card. Now only the three strongest picks get a green tag, which makes the hint mean something.

## How the AI opponent works

- **16 original fighters** in five roles, each with one ability (`src/heroes.js`).
- **A fixed-seed battle engine**, so the same draft always gives the same fight (`src/battle.js`). That makes the coach's "what would have won" claim checkable.
- **A win model** fitted on 30,000 simulated fights. It predicts the winner of fights it never saw 76% of the time (`src/model.js`).
- **A drafting AI** that searches the rest of the draft with minimax and alpha-beta pruning, with three levels (`src/ai.js`).
- **A coach** that replays the fight with each possible swap and shows the best one (`src/coach.js`).

## Built with JetBrains tools

<!-- Fill this in from real runs before submitting: what Junie was asked, what its pull request changed, what Claude or I changed in review, and anything we rejected. Link the issue and the pull request. Mention Air only for review comments it actually left. -->

_To be filled in after Junie's first pull request._

## What I'd tell another builder

- Ask for the thing you actually want, not the thing that sounds easy to build. My best prompt was a complaint.
- Make the AI prove its claims with numbers. Every balance and difficulty claim on this page comes from a script you can run.
- Test on the device people will use. Most of my bugs only showed up on a phone.
