---
name: bc-hero-loop
description: Runs the hero pipeline for one class - design sheet, sprites, portrait, VFX, wiring into the game - until every item scores 90 or more. Uses Codex for the images. Use when asked to design a hero or give an advanced class its art.
---
# Hero pipeline loop

The main session runs this for one class named in the request. It only asks the director, starts agents and passes the class name, id and folder paths. It never writes art or code and never scores. Each step is a fresh subagent. Run it in `C:/dev/blessed-company`, so the running game shows the result.

**First, for an advanced class, ask the director which character it is for** (AskUserQuestion), offering the characters of its base class from `data/CharacterData.csv` by name, unless the request already names one. Subagents cannot ask, so this happens here.

`H` = `<character id>_<class>` in lowercase (for example `rog_01_duelist`), or the class name for a new hero; `W` = `art/heroes/H`; rounds are `W/run/round-n/`.

Before round 0: save `git rev-parse HEAD` and `git status -s` as `W/run/baseline.txt`. This marks the director's own uncommitted work, which the agents leave alone.

1. `bc-hero-design` in mode `sheet` makes the reference sheet in `round-0`. **Show it to the director and wait for approval.** Then copy it to `W/sheet.png` and `design.md` to `W/design.md`.
2. `bc-hero-design` in mode `sprites` makes the sprites in `round-0`. **Show them and wait for approval.** Then copy the approved sprites into `W` (`idle.png` and `ko.png`, or the four `_left` / `_right` files).
3. `bc-hero-art` (portrait and VFX), then `bc-hero-code` (wiring), on `round-0`.
4. `bc-hero-evaluator` scores `round-n` into `round-n/eval.md`.
5. `VERDICT: ACCEPTED`: stop. If n = 3, stop and report what still fails.
6. `bc-hero-refiner` builds `round-(n+1)`. Go to step 4.

Report the scores per round, the stop reason and `manual-steps.md`. Do not commit; ask the director.
