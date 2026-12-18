---
name: bc-style-loop
description: Runs the Generator, Evaluator, Refiner loop for Blessed Company text until every entry scores 90 or more. Use when asked to run the content loop.
---
# Blessed Company style loop

The main session runs this file. It only passes file paths between the three agents. It never writes, edits or scores an entry, and never asks the user during the loop.
Each step is a separate, fresh subagent so the writer never grades itself. If the named agent types are not available, use a general-purpose subagent told to follow `.claude/agents/<name>.md` and use only the tools listed there.

All files are in `Assignments/Assignment_6/run/`.
1. `bc-generator` writes `draft-0.md`.
2. Set n = 0. `bc-evaluator` scores `draft-n.md` into `eval-n.md`.
3. If `eval-n.md` says `VERDICT: ACCEPTED`, copy `draft-n.md` to `final.md` and stop.
4. If n = 3, stop without accepting and report the entries still failing. Do not fix them yourself.
5. `bc-refiner` reads `draft-n.md` and `eval-n.md` and writes `draft-(n+1).md`. Add 1 to n and go to step 2.

Report the average score per round and the stop reason.
