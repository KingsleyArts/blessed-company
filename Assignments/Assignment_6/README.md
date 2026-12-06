# Assignment 6: self-correcting Generator, Evaluator, Refiner loop for Blessed Company

Blessed Company is a party-building, auto-combat tower climber in which the player is a goddess running a staffing agency for heroes. The loop enforces that game's look and hero design on a new hero from its GDD, the Dragoon. It runs in Claude Code from agent markdown files and produced a design sheet and idle and KO pixel sprites.

## How the requirements are met
| Requirement | Where |
|---|---|
| Generator, Evaluator, Refiner loop | `dragoon/agents/` |
| Rules taken from the existing game | `gdd.md`; `dragoon/style-guide.md` (built from the shipped sprites and GDD) |
| Specific to this game | Rules name its heroes, goblins, colours and sprite sizes |
| Score and reason, not pass/fail | `dragoon/run/round-*/eval.md`: 0-100 per item, accepted at 90 |
| No intervention in the loop | The run was started once; the main session only started agents and passed folder paths |
| Violations found and fixed by the agents | Accepted on round 3 |

See `dragoon/README.md` for the scores and known limits; the result is in `dragoon/final/`. The Dragoon's GDD entry was written before the run and was an input to it.

## Narrative
Beyond the premise of the game (the player is a goddess running a staffing agency for heroes), there is currently no narrative. A narrative portion of the style guide would be for creating content that has no use at the moment. The GDD's Narrative section says no further story text is planned for the current build.

## Notes
- `sprite-style-guide.md` is the earlier version of `dragoon/style-guide.md`, without the design sheet rules.
- The agents run from `.claude/agents/` in the game repository; the folder here holds copies.
- The Windows user name in file paths in the logs and one agent file was replaced with `<user>` for submission.
