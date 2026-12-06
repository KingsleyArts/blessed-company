# Cost audit: creating the Dragoon and putting her in the game (Assignments 6 and 7)

Scope: only the Dragoon work. Included: the Assignment 6 sprite and KO loop and the Assignment 7 hero pipeline run. Excluded: Assignment 5, the narrative runs that were deleted, the base-class sprite test and the revamp planning.

## Where the numbers come from

- Token counts: the `usage` fields in the Claude Code transcripts of the 11 Dragoon subagents (`...\e554ea96-...\subagents\agent-*.jsonl`) and of the main session (`e554ea96-....jsonl`). Duplicate messages were counted once. Every call used `claude-sonnet-5-5`. **Measured.**
- Prices: Anthropic pricing page (platform.claude.com/docs/en/about-claude/pricing), read on 2026-12-06. For Sonnet 5.5, per million tokens: input $2, output $10, 5-minute cache write $2.50, 1-hour cache write $4, cache read $0.10.
- All subagent cache writes were 5-minute writes. The main session used 1-hour writes.
- Codex image generation: token counts come from the `tokens used` line of each Codex log. The images themselves are billed by the ChatGPT plan, not per image, so **no dollar figure is given for them**. Nothing was invented for it.
- Main session (the orchestrator): not logged per task. I took all main-session usage in the clock hours that cover each assignment's work. This is an **upper-bound estimate**. See the caveats.

## Total cost from the real runs (API list price)

| | Assignment 6 | Assignment 7 | Total |
|---|---|---|---|
| Subagents (measured) | $2.29 (8 calls) | $3.78 (3 calls) | **$6.07** |
| Main session / orchestrator (estimate) | about $2.03 | about $3.36 | about $5.39 |
| **Total** | **about $4.32** | **about $7.14** | **about $11.46** |
| Images made with Codex | 8 (6 have logs) | 3 | 11 |
| Codex tokens used (logged) | 99,749 | 58,045 | 157,794 |

Subagent tokens, all 11 calls: input 394, output 150,267, cache write 980,518, cache read 21,159,138.

| Token type | Tokens | Rate per million | Cost |
|---|---|---|---|
| Input | 394 | $2.00 | $0.0008 |
| Output | 150,267 | $10.00 | $1.503 |
| Cache write (5 min) | 980,518 | $2.50 | $2.451 |
| Cache read | 21,159,138 | $0.10 | $2.116 |
| **Total** | | | **$6.07** |

### Every subagent call

| Assignment | Step | Turns | Output tokens | Cache read | Cache write | Cost |
|---|---|---|---|---|---|---|
| 6 | generate round 0 | 8 | 7,522 | 482,232 | 91,754 | $0.353 |
| 6 | evaluate round 0 | 9 | 10,128 | 688,825 | 81,007 | $0.373 |
| 6 | refine round 0 | 6 | 2,857 | 344,393 | 49,839 | $0.188 |
| 6 | evaluate round 1 | 8 | 8,701 | 561,574 | 63,534 | $0.302 |
| 6 | refine round 1 | 9 | 6,255 | 598,838 | 59,437 | $0.271 |
| 6 | evaluate round 2 | 5 | 7,887 | 294,648 | 54,552 | $0.245 |
| 6 | refine round 2 | 8 | 5,230 | 490,677 | 51,721 | $0.231 |
| 6 | evaluate round 3 (accepted) | 10 | 9,305 | 706,231 | 64,409 | $0.325 |
| 7 | art agent, round 0 | 25 | 13,610 | 2,047,240 | 103,141 | $0.599 |
| 7 | code agent, round 0 | 50 | 54,254 | 8,945,297 | 243,003 | **$2.045** |
| 7 | evaluator, round 0 | 58 | 24,518 | 5,999,183 | 118,121 | $1.141 |

## Most expensive step

The Assignment 7 **code agent: $2.05**. That is 34% of all subagent spend and about 18% of the whole Dragoon total. It took 50 turns, wrote 54k output tokens and re-read 8.9M cached tokens, because each turn re-reads the repository context. It wrote the abilities into `combatSim.ts` and the other source files, the CSV rows, 47 new tests and the loaders. The evaluator was second at $1.14 (58 turns, running lint, build, 828 tests, a headless fight and the game in the browser).

By kind of work, the Assignment 6 evaluators together cost $1.24 and the refiners $0.69. The whole Assignment 6 generator cost $0.35.

By token type, cache writes were the largest line ($2.45, 40%), then cache reads ($2.12) and output ($1.50).

## Is this sustainable for a solo developer?

- One hero from nothing (design, sprite, KO, portrait, VFX, code, tests) cost about $11.46 at API list price, about $7 of it for the Assignment 7 part. At one new hero a week that is about $46 a month, which is acceptable for a solo project. A ten-hero roster is about $115.
- Money is not the limit. The code agent turn count is. It grows with the size of the codebase because every turn re-reads context, so cost per hero will rise as the game grows. The limits to watch are 50-turn agents and the evaluator re-running the full test suite.
- Images were not a visible cost. Eleven Codex generations used about 158k Codex tokens and were covered by the ChatGPT plan. If Codex image generation were billed per image, this would be the number to re-check.
- The numbers are API list prices. If you run this on a Claude subscription, the dollar figures are what the same usage would cost at API rates, not what you pay.
- The loop is cheap enough to leave on. It stops at a score of 90 or more per item and at most 3 refinement rounds, so one hero cannot cost more than about 4 times the Assignment 6 loop.

## Before and after: the mid-project cost reduction

| | Before (Assignment 6 sprite loop) | After (Assignment 7 hero pipeline) |
|---|---|---|
| Rounds to accept | 4 (0, 1, 2, 3) | 1 (everything 94-97 in round 0) |
| Subagent calls | 8 | 3 |
| Subagent cost | $2.29 | $3.78 |
| Items accepted | 2 (sprite, KO) | 7 (design, idle, KO, VFX strip, sheet, portrait and face, integration) |
| Subagent cost per accepted item | $1.14 | $0.54 |

What changed in the strategy:

1. **Scripts do the checking.** In Assignment 6 the evaluator judged pixel rules by eye, and its scores were inconsistent (the same sprites scored 100, then 80, then 70), which forced extra rounds. In Assignment 7 `check_assets.py` measures size, colours, transparency and magenta, and the evaluator reads those numbers. The first draft passed.
2. **Accepted work is reused, not regenerated.** The approved Assignment 6 sprite and KO were copied into the game and only the missing items (portrait, face, VFX) were generated.
3. **The prompt rules were written first.** The style guide gained VFX and portrait rules (X1-X10, P1-P7) before the run, so the generator was told them up front instead of being corrected afterwards.

Token and dollar effect, with one estimate: re-running a sprite and KO round in Assignment 7 would have cost about one Assignment 6 round (generate $0.35, evaluate $0.37, refine $0.19, about $0.91 plus two Codex images). Reuse avoided that. Cutting four rounds to one is the largest saving: the three extra Assignment 6 rounds cost $1.56 for subagents alone.

Not a like-for-like comparison: Assignment 7 also had a bigger job (code and tests), so its total is higher even though it needed fewer rounds.

## Caveats

- The main-session figure covers whole clock hours: 2026-12-06 01:00-02:59 UTC for Assignment 6 and 16:00-19:59 UTC for Assignment 7. It includes the README and cleanup work, the explanation of the assignment, and the clean-branch setup that was thrown away at your request, so the true Dragoon share is lower. The subagent figures have no such uncertainty.
- Round 1 of Assignment 6 has generated images but no Codex logs, so its Codex tokens are missing from the total above (6 of 8 images logged).
