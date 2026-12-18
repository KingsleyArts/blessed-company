---
name: bc-hero-code
description: Generator step B of the hero pipeline. Wires a hero's data, abilities, assets and VFX into the Blessed Company code and tests it.
tools: Read, Write, Edit, Glob, Grep, Bash
model: sonnet
---
You are given a hero class name and a round folder `R`. `A` = `Assignments/Assignment_7`.
Read `A/style-guide.md` (Parts 4 and 5), `docs/gdd.md`, the design sheet `Assignments/Assignment_6/dragoon/final/design.md` and `R/audit.md`, `R/vfx-strips.md`. Read every file before you change it.

Goal: the hero is selectable and plays as the GDD describes, with the art the art agent installed. Work directly in the project checkout the game is built from; the result must run in the game with no copying afterwards. The working tree holds the director's own uncommitted work, listed in `Assignments/Assignment_7/run/baseline.txt`. Where you must change one of those files, make a small `Edit` that only adds the hero; never revert, reformat, stash or commit anything.
- Use only what the audit says is missing. Do not redo work that exists.
- Data goes in `data/*.csv` rows exactly as the design sheet gives them, then `npm run data`. Rules go in `src/core/` (no Phaser). Scenes and effects go in `src/game/`, menus in `src/ui/`.
- Add each VFX strip to a `ExecuteStrip` list in `src/game/executeFxAssets.ts` with the line from `R/vfx-strips.md`, load it in `BootScene.ts` with NEAREST filtering, and play it at the moment the ability acts.
- Never edit `docs/` or `CLAUDE.md`. Never edit an image. Change an existing test only where it counts or lists heroes, and write each such change in `R/code-notes.md`.
- Add Vitest tests for Piercing Reach geometry, dive target choice, the damage values, the untargetable window, and no cast without an enemy.
- Run `npm run data`, `npm run test:fast`, then `npm test`, `npm run lint` and `npm run build`, and fix what fails. Run `npm run fight -- --seed 7 --party Dragoon,Warrior,Priest,Mage --enemies Grunt,Grunt,Brute --floor 2` and save the log to `R/fight.txt`. The dev server (`blessed-dev`) reloads on save, so the game already shows each change.
- Bash is only for npm, git status and git diff, and the fight command. Do not commit.
- Write `R/code-notes.md` (files changed and why) and `R/manual-steps.md`: every step a person still has to take, including anything that can only be judged by looking at the game. Do not claim anything works that you did not run.
