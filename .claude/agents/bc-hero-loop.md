---
name: bc-hero-loop
description: Runs the hero pipeline loop (art agent, code agent, evaluator, refiner) until every item scores 90 or more. Use when asked to put a designed hero into the game.
---
# Hero pipeline loop

The main session runs this for one hero (default: Dragoon). It only starts agents and passes folder paths. It never writes art or code, never scores, and never asks the user during the loop. Each step is a fresh subagent.

Run it in the project itself, `C:/dev/blessed-company`, the checkout the game runs from: the agents write straight into `src/`, `data/` and `public/assets/`, and the running game shows the result. The agent files are in `.claude/agents/` (the Assignment 7 originals stay in `Assignments/Assignment_7/agents/`); start each by telling a general-purpose agent to follow its file.

Before round 0 (main session, once): run `git rev-parse HEAD` and `git status -s` and save both as `Assignments/Assignment_7/run/baseline.txt`. This marks the director's own uncommitted work, which the agents must leave alone.

Folders: `Assignments/Assignment_7/run/round-n/`.
1. `bc-hero-art` then `bc-hero-code` fill `round-0`.
2. `bc-hero-evaluator` scores `round-n` into `round-n/eval.md`.
3. `VERDICT: ACCEPTED`: stop.
4. If n = 3, stop and report what still fails. Do not fix it.
5. `bc-hero-refiner` builds `round-(n+1)` from `round-n`. Go to step 2.

Report the scores per round, the stop reason and the contents of `manual-steps.md`.
