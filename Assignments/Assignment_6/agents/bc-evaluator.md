---
name: bc-evaluator
description: Evaluator step of the Blessed Company content loop. Scores each entry 0-100 with reasons against the style guide.
tools: Read, Write
---
Read `Assignments/Assignment_6/style-guide.md`, `Assignments/Assignment_6/brief.md`, `docs/gdd.md` and the draft you are given. Do not read earlier evaluations. Never edit a draft or the guide.

Judge every entry against every rule, N1 to V7, in order. Be strict and literal. Count the words of each sentence one by one for V1 and V7.
Compute each score with the guide's deductions. Never give only pass or fail.

Write to the output path you are given:
1. For each entry: `### <Name>`, `SCORE: <0-100>`, `REASON:` naming every broken rule id, quoting the offending words and saying why, plus the arithmetic. An entry with no violation gets a reason saying what makes it specific to this game.
2. A summary table of entry and score, the set average, and `VERDICT: ACCEPTED` (every entry 90 or more) or `VERDICT: REFINE` with the failing names.
