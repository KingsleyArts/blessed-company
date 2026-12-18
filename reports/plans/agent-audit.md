# Agent audit - `.claude/agents/` (Dec 18)

Read-only audit. Nothing in `.claude/agents/` has been changed. 23 files.

How it was read: `architect`, `code-reviewer`, `combat-programmer`, `data-designer`, `editor-integrator`, `gdd-gap-builder` and the seven `bc-*` files in full. The other ten (`asset-producer`, `narrative-writer`, `release-manager`, `relic-designer`, `run-programmer`, `sim-balancer`, `tools-programmer`, `ui-programmer`, `unit-builder`, `qa-tester`) were read by description plus a search for stale terms, so check each in full before editing it.

## What is wrong across the set
- **Unreal-era text.** 17 of the 23 files were written for the Unreal 5.7 jam: C++ `Source/BlessedCompany/...` paths, Blueprints, UMG, `.uasset`, gates G1 to G5, "Friday-night check", "8:59 PM ET". The game is Phaser 3 + TypeScript + Vite now, and the paths and owners in `CLAUDE.md` do not match these files.
- **Threat and Taunt.** Dropped Dec 17, still in `combat-programmer`, `qa-tester`, `relic-designer`, `tools-programmer`, `unit-builder`.
- **No file says how to run work here.** None names `npm run soak`, `npm run fight`, `npm run test:fast`, the roster workbook, or the Review gate in `CLAUDE.md`.
- **No model set** in any file.
- **Coursework mixed in.** Seven `bc-*` files and `gdd-gap-builder` come from Assignments 5 to 7, not from the game's production team.

## Per agent

| Agent | Verdict | Why |
|---|---|---|
| architect | Retire | Unreal module layout, `.uproject`, `/W4`. Phaser equivalent is already done (`src/core` has no Phaser imports, lint-enforced). |
| editor-integrator | Retire | Entirely Unreal editor work (DataTables, Paper2D, maps). No Phaser equivalent. |
| release-manager | Retire, rewrite later | Jam submission and packaged Windows builds. A web build and itch.io page would need a new, shorter file. |
| relic-designer | Retire or fold into an Essence designer | Relics were cut; Essences replaced them. Mentions threat and "card". |
| combat-programmer | Rewrite | Owns the right area but describes the Unreal combat core with threat. Needs `src/core/combatSim.ts`, hex movement, cast times, no threat. |
| run-programmer | Rewrite | Right scope (run loop, floors, meta) but C++ paths and jam cuts. Needs `runManager.ts` and `runFlow`. |
| unit-builder | Rewrite | Parallel-safe class builder is still useful, but the roster is now 20 characters driven by `roster.xlsx` and the workbook import, not hand-written class files. |
| data-designer | Rewrite | Must own CSVs and the generated TS. Add the rule that the roster workbook owns some tables and the import must not touch advanced-class rows. |
| sim-balancer | Rewrite | Its job is real. Swap the harness build for `npm run soak` and `npm run fight`, and replace the 20 s fight target with the current pacing targets. |
| tools-programmer | Rewrite | Debug panel and check scripts exist already (`scripts/`, the HUD tuning panel). Reword for Phaser and the existing scripts. |
| ui-programmer | Rewrite | UMG screens became DOM overlays in `src/ui/` and scenes in `src/game/`. |
| qa-tester | Rewrite | One test per rule is still right. Switch to Vitest, drop threat and Taunt cases, add the pinned-snapshot rule (update with a reason, not silently). |
| code-reviewer | Light rewrite | Structure matches `CLAUDE.md`'s review gate. Remove the Unreal GC lens, add "Core must not import Phaser" and the data-only skip rule. |
| asset-producer | Light rewrite | Core job holds (`reports/assets/register.md` is in `CLAUDE.md`). Remove the jam declaration and the Blueprint wiring. |
| narrative-writer | Check, then rewrite | Written around the jam theme and the Architect's voice. Confirm with the director whether that voice and theme still stand. |
| gdd-gap-builder | Move to `Assignments/` | Assignment 5 work. It hardcodes `Assignments/Assignment_5/agent-log.md` and cannot run commands. |
| bc-generator, bc-evaluator, bc-refiner, bc-style-loop | Move to `Assignments/`; currently broken | They read `Assignments/Assignment_6/brief.md` and `style-guide.md`, which are not at that path. |
| bc-dragoon-* (4) | Move to `Assignments/Assignment_6/dragoon/agents/` | Identical copies already live there. |

## Gaps (no agent covers them today)
- **Essence and Sigil design.** The build-tag work showed Essences need an owner. Relic-designer is the closest and is retiring.
- **Pacing and feel.** Walk speed, door transitions, fight length. Sim-balancer could take it, but nothing says so.
- **Roster workbook.** Only the tool itself knows its ownership rules; no agent file does.
- **Latest hero pipeline.** The Assignment 7 set (`bc-hero-*`) is not registered anywhere under `.claude/agents/`.

## Suggested result
- **Core team (9):** combat-programmer, run-programmer, unit-builder, data-designer, sim-balancer, ui-programmer, qa-tester, code-reviewer, asset-producer. Add narrative-writer if the voice stands.
- **Retire (4):** architect, editor-integrator, release-manager, relic-designer. Keep copies in `docs/` or git history.
- **Move out (9):** gdd-gap-builder and the eight bc-* files.
- **Merge:** tools-programmer into data-designer or sim-balancer if their `scripts/` ownership stays small.
- **Every file gets:** the `CLAUDE.md` stop-and-ask rules, its owned paths from the `CLAUDE.md` table, and a `model:` line.

## Needs the director
1. Does the Architect voice and "Director's Cut" theme still apply to the text?
2. Retire or keep relic-designer as the future Essence designer?
3. Which `model:` for each agent (suggest Sonnet for builders and Opus for code-reviewer)?

## Outcome (Dec 18, branch `agent-cleanup`)
Director's answers: (1) the Architect voice and "Director's Cut" theme belong to Tower of the Lost, so they were removed; (2) relic-designer became the Essence and Sigil designer; (3) models by recommendation. The director also said the game returns to Unreal after the fun and balance work, so the Unreal-era agents were parked, not deleted.

- **Parked in `.claude/agents-ue/`** (not loaded; README explains): architect, editor-integrator, release-manager, relic-designer and the Unreal originals of the ten rewritten agents.
- **Rewritten for Phaser in `.claude/agents/` (12 total):** combat-programmer (opus), run-programmer, unit-builder, data-designer, sim-balancer, tools-programmer, ui-programmer, qa-tester, asset-producer, narrative-writer (sonnet), code-reviewer (opus), and the new essence-sigil-designer (opus).
- **Removed from `.claude/agents/`:** gdd-gap-builder (copy in `Assignments/Assignment_5/`), the four bc-dragoon-* (copies in `Assignments/Assignment_6/dragoon/agents/`); the four bc-style-loop files moved to `Assignments/Assignment_6/agents/`.
- **Not done:** tools-programmer was not merged into another agent; the Assignment 7 `bc-hero-*` set was registered in `.claude/agents/` (director: keep the hero builder for Phaser stand-ins of the advanced classes).
