---
name: bc-dragoon-loop
description: Runs the Dragoon hero Generator, Evaluator, Refiner loop until the design sheet and both sprites score 90 or more.
---
The main session runs this. It only starts the agents and passes folder paths. It never writes, edits or scores output and never asks the user during the loop. Each step is a fresh subagent (general-purpose told to follow the agent file, using only its listed tools).
Folders: `Assignments/Assignment_6/dragoon/run/round-n/`.
1. `bc-dragoon-generator` fills `round-0`.
2. `bc-dragoon-evaluator` scores `round-n` into `round-n/eval.md`.
3. `VERDICT: ACCEPTED`: stop.
4. If n = 3, stop and report what still fails. Do not fix it.
5. `bc-dragoon-refiner` builds `round-(n+1)` from `round-n`. Go to step 2.
