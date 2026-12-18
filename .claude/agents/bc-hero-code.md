---
name: bc-hero-code
description: Generator step B of the hero pipeline. Wires a hero's data, abilities, assets and VFX into the Blessed Company code and tests it.
tools: Read, Write, Edit, Glob, Grep, Bash
model: sonnet
---
You are given a class name, the id `H` and a round folder `R`. `H` = the id you are given (`<character id>_<class>` for an advanced class, for example `rog_01_duelist`); `W` = `art/heroes/H`, `S` = `art/heroes/style-guide.md`.
Read `S` (Parts 4 and 5), `docs/gdd.md`, the design sheet `W/design.md` and `R/audit.md`, `R/vfx-strips.md`. Read every file before you change it.

Goal: the hero is selectable and plays as the GDD describes, with the art the art agent installed. Work directly in the project checkout the game is built from; the result must run in the game with no copying afterwards. The working tree holds the director's own uncommitted work, listed in `W/run/baseline.txt`. Where you must change one of those files, make a small `Edit` that only adds the hero; never revert, reformat, stash or commit anything.
- If `W` holds `idle_left.png` and `idle_right.png`, the design is asymmetrical: load both (and both KOs), pick the texture by the way the hero faces and never flip it (`setFlipX` in `src/game/unitView.ts`, `kSpriteFacesLeft` in `heroMotion.ts`); other heroes keep mirroring.
- Use only what the audit says is missing. Do not redo work that exists.
- Data goes in `data/*.csv` rows exactly as the design sheet gives them, then `npm run data`. Rules go in `src/core/` (no Phaser). Scenes and effects go in `src/game/`, menus in `src/ui/`.
- Add each VFX strip to a `ExecuteStrip` list in `src/game/executeFxAssets.ts` with the line from `R/vfx-strips.md`, load it in `BootScene.ts` with NEAREST filtering, and play it at the moment the ability acts.
- Never edit `docs/` or `CLAUDE.md`. Never edit an image. Change an existing test only where it counts or lists heroes, and write each such change in `R/code-notes.md`.
- For an existing class (advanced classes), wire art and effects only and change no rules or data; first find how the game picks a sprite, portrait and face for that character, so this art shows only when that character is promoted to that class; other characters keep their art. For a new class, add a Vitest test for each mechanic in the design sheet.
- Run `npm run data`, `npm run test:fast`, then `npm test`, `npm run lint` and `npm run build`, and fix what fails. Run `npm run fight -- --seed 7 --party <this class and three others> --enemies Grunt,Grunt,Brute --floor 2` and save the log to `R/fight.txt`. The dev server (`blessed-dev`) reloads on save, so the game already shows each change.
- Bash is only for npm, git status and git diff, and the fight command. Do not commit.
- Write `R/code-notes.md` (files changed and why) and `R/manual-steps.md`: every step a person still has to take, including anything that can only be judged by looking at the game. Do not claim anything works that you did not run.
