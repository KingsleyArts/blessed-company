# Assignment 7: hero pipeline, straight into the game

A pipeline that takes a hero already written into the GDD (the Dragoon) and puts her into Blessed Company: data rows, rules code, tests, sprite, KO sprite, menu portrait and face, and ability effects. Output lands in the game's own folders and runs in the game with no copying.

Run (in `C:/dev/blessed-company`, with the game open from `blessed-dev`): tell a Claude Code session to follow `Assignments/Assignment_7/agents/bc-hero-loop.md` for the Dragoon.

- `agents/`: loop, art agent, code agent, evaluator, refiner
- `style-guide.md`: the rules every item is scored against (sprites, effects, portraits, design, integration)
- `tools/`: scripts that finish generated images and install them at game size
- `refs/`: reference images
- `run/`: every round's audit, prompts, scores and notes (created by the run)

Inputs from earlier work: the Dragoon's design sheet and approved sprites in `Assignments/Assignment_6/dragoon/final/`.
