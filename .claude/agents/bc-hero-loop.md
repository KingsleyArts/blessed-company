---
name: bc-hero-loop
description: Runs the hero pipeline for one class - design sheet, sprites, portrait, VFX, wiring into the game - until every item scores 90 or more. Uses Codex for the images. Use when asked to design a hero or give an advanced class its art.
---
# Hero pipeline loop

The main session runs this for one class named in the request. It only starts agents and passes the class name and folder paths. It never writes art or code and never scores. Each step is a fresh subagent. Run it in `C:/dev/blessed-company`, so the running game shows the result.

`H` = the class in lowercase, `W` = `art/heroes/H`, rounds are `W/run/round-n/`.

Before round 0: save `git rev-parse HEAD` and `git status -s` as `W/run/baseline.txt`. This marks the director's own uncommitted work, which the agents leave alone.

1. `bc-hero-design` writes the design sheet and renders the sprites into `round-0`.
2. **Show the director the design sheet and both sprites and wait for approval.** Then copy `design.md`, `idle.png` and `ko.png` into `W`.
3. `bc-hero-art` (portrait and VFX), then `bc-hero-code` (wiring), on `round-0`.
4. `bc-hero-evaluator` scores `round-n` into `round-n/eval.md`.
5. `VERDICT: ACCEPTED`: stop. If n = 3, stop and report what still fails.
6. `bc-hero-refiner` builds `round-(n+1)`. Go to step 4.

Report the scores per round, the stop reason and `manual-steps.md`. Do not commit; ask the director.
