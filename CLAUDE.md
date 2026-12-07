# Blessed Company - Repository Rules

This folder is the repository root. The main session is the ORCHESTRATOR; the director (the user) has final say.

Blessed Company is a Phaser 3 + TypeScript + Vite web game. Rules live in `src/core/` (no Phaser imports, lint-enforced), scenes in `src/game/`, DOM menus in `src/ui/`.

## Sources of truth
- The GDD is `docs/gdd.md`, one file edited in place.
- Every tunable value lives in `data/*.csv`. Lists inside a cell are `|` separated; `-1` means TBD.

## Repository layout

| Path | Contents | Owner |
|---|---|---|
| `docs/` | GDD, design decisions, plans, `reviews/` | director |
| `data/*.csv` | Tunable values | data-designer |
| `src/core/` | Pure TS rules (stat resolver, event bus, floor generator, combat sim) | programmer |
| `src/data/generated/` | Generated from `data/*.csv` by `npm run data`; gitignored | tools-programmer |
| `src/game/`, `src/ui/` | Phaser scenes (canvas) and DOM overlays (Temple, menus) | ui-programmer |
| `src/**/*.test.ts` | Vitest tests next to the rules they cover | programmer |
| `data/narrative/` | Text lines and prompts | narrative-writer |
| `scripts/` | Data sync and check scripts | tools-programmer |
| `reports/` | Sim, perf, QA and code-review reports | the agent that writes each report |
| `.claude/agents/` | Agent definitions | director |

## How work runs: goals, not task lists
- The orchestrator plans the work to reach a goal: which agents, in what order, how many copies. It keeps going until the goal is met or the work is blocked.
- Each agent has a goal. Its definition says what success looks like, what it may decide, and when it must stop and ask. A task prompt names the module or goal plus context the agent cannot find in the repo.
- Agents verify their own work before reporting. A report that says "done" with failing tests is not done.
- Big changes go in phases. Each phase is built, tested, committed and shown to the director before the next starts.

## When to stop and ask the director
- **Design gap:** the docs are unclear or contradict each other, or code and docs disagree. Do not pick one silently.
- **Values:** a defined value would change, or a needed value is missing and nothing in the docs supports a draft.
- **Design results:** a sim or playtest result suggests a design change, not just tuning.
- **Toolchain:** the engine, a plugin, or a major dependency would change.
- **Ownership:** the work needs files another agent owns and that owner cannot make the change.
- **Outward-facing or irreversible:** publishing, uploading, deleting history, or editing `docs/`.
- **Stuck:** the same failure persists after two serious fix attempts.

Questions to the director are multiple choice, recommended option first.

## Review gate
- Changes to `src/core/` get a code-reviewer pass for rules and correctness. Data-only, art and UI-layout changes skip review.
- No BLOCKING or MAJOR findings: the orchestrator merges. BLOCKING or MAJOR: back to the builder; after two failed rounds, escalate.
- After each merge run the tests. If they fail, revert that merge and send the change back.
- Commit after each working system so a bad change can be rolled back.

## Build and test commands
Run from the repo root (Node 20+).
```
npm install
npm run dev        # CSV -> TS, then Vite dev server (http://localhost:5173)
npm test           # CSV -> TS, then the full Vitest suite (about 2 min)
npm run test:fast  # everything except the floor-rule sweeps (seconds)
npm run build      # CSV -> TS, typecheck, static bundle in dist/
npm run lint
npm run soak -- --runs 40 --mult 1.3   # headless auto-run soak (fresh save); add --nobuy, --temple, --cast-times 0, --seed N, --quiet, --json <file>
npm run fight -- --seed 7 --party Warrior,Priest,Mage --enemies Grunt,Grunt,Brute --floor 2 --cast-times   # one headless fight, prints the log
```

## Conventions
- English only; teen-appropriate content; no trademarks or third-party names in the game or its text.
- Third-party assets are recorded in `reports/assets/register.md`; AI tools used for assets are listed there too.
