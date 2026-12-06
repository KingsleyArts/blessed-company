# Assignment 5: GDD gap builder

**Capstone game:** Blessed Company (Phaser 3, TypeScript, Vite).

## Source

[`gdd-gap-builder.md`](gdd-gap-builder.md) is a Claude Code agent file. In the game repository it lives at `.claude/agents/gdd-gap-builder.md`. It was written without the course starter code, needs no API key, and uses only Read, Glob, Grep, Write and Edit.

| Required piece | Where |
|---|---|
| `priority_score()` | Step 4. Written in Python; the agent applies it by hand and shows every term. It is not run as a script. |
| Gap detection | Steps 1 to 3 |
| Code writing | Step 5 |
| Iteration loop | Step 6: re-scan after each build; stop when no eligible gap remains |

To run it, open Claude Code in the repository and ask: "Use the gdd-gap-builder agent."

## What it built

How-to-play help:

1. A 4-line how-to-play panel in the Company Office.
2. First-run tips, dismissed with "Got it", for choosing the party, Essence picks, miracles, and the crystal and kill quota.

New files: `src/core/helpTips.ts`, `src/core/helpTips.test.ts`, `src/ui/helpTipView.ts`.
Changed: `src/ui/temple.ts`, `src/ui/overlay.ts`, `src/game/localStore.ts`, `src/game/RunScene.ts`.
The code is on the `assignment-5` branch.

## Why it chose that feature

The GDD marks this help as required, and the scan found none of it. I chose which unbuilt idea became a requirement; the agent chose the order.

| Order | Gap | Score |
|---|---|---|
| 1 | How-to-play panel | 105 |
| 2 | Party tip (the other tips reuse its mechanism) | 95 |
| 3 to 5 | Essence, miracle, and crystal and quota tips | 80 each |

The full requirement table and evidence are in [`agent-log.md`](agent-log.md).

## Manual changes before accepting the code

**To the generated code:** none.

**To what the agent reads:**
- A first run built a "show the run seed" feature from an out-of-date GDD. I rejected it because the seed is only for debugging, and the code was removed.
- The GDD was then updated (with Claude Code) to match the game, and the how-to-play requirements were added.
- The agent's Step 1 was changed to take requirements only from the GDD and never show debugging aids to players.
- The agent found two GDD values that did not match the game (miracle gauge fill and Smite radius). The GDD was corrected to match the code.

## Checks

- `npm test`: 814 passed, 2 skipped. `npm run build` and `npm run lint` passed.
- Seen in the browser: the panel (desktop and phone landscape size), the party tip, the crystal tip, and that a dismissed party tip stays gone after a reload.
- Not seen in the browser: the Essence and miracle tips. Their ordering logic has unit tests, but their on-screen triggers are untested.

## Known issues

- On the desktop-size party screen, the party tip covers part of the hero tiles until it is dismissed.
- Tips were not checked during a run at phone size.
- Dismissed tips are shared by all save slots and are not brought back by Reset progress.

## To see it

Run `npm install` and `npm run dev`, then choose New Game. In a browser that has already dismissed the tips, use a private window.
