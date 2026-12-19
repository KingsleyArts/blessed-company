# Gameplay Laboratory: audit and implementation proposal

Branch: `experiment/gameplay-laboratory`, taken from `room-wagers` (beta plus room wagers). Nothing is built yet. Dec 18, 2026.

## Short version

- Build the lab as a developer-only screen that runs the real game on a throwaway save. No architecture rewrite.
- Most feature switches already exist inside the code. A few need adding.
- Hero gambits (the first experiment) have a starting point in the engine, with no screen to set them.
- The lab needs editable numbers as well as on/off switches, or balance changes still have to come through me.

## Where the Codex plan does not match the game

| Plan says | Actual |
|---|---|
| No manual ability activation | Now true on this branch: tapping, keys 1-4 and Arcane Bloom aiming are removed (director, Dec 18). The buttons remain as cooldown displays |
| Behaviour presets are new | Target priority (Closest, Weakest, Strongest, Healer first, Archer first) and ability timing (On cooldown, Save for boss or elite, Pack is large, Ally is low) exist and have unit tests. No screen uses them. Not tried in a live fight |
| Healer thresholds are new | Each healer already has a "heals below this health" value, editable in the tuning menu |
| Feature flags need inventing | Several exist: Essences, shop, chests, permanent gear, roster, placement, wagers, recovery |
| Preserve `main` | `main` is older than what you play. The baseline to preserve is this branch's starting commit |

## A. What is implemented

| Layer | Systems | Main code |
|---|---|---|
| Combat | Hex movement, targeting, automatic abilities, passives, damage, shields, statuses, waves | `src/core/combatSim.ts` |
| Preparation | Placement, intent lines, adjacency auras, wagers, saved formations | `runManager.ts`, `placement.ts`, `wagers.ts` |
| Build | Essences and rank-ups, buffs (Miracles), potions, shop | `cards.ts`, `runFlow.ts`, `buffs.ts` |
| Expedition | Floors, rooms, rewards, recovery, scaling, held cooldowns | `floorGenerator.ts`, `runFlow.ts` |
| Progression | Levels, promotion, recruits, gear, Sigils, Sanctum, Vows, saves | `metaSave.ts`, `heroLevel.ts`, `sigils.ts` |

## B. Dependencies and risks

- **Combat stands alone.** A fight can be built from a party, enemy names, floor and seed (`npm run fight`).
- **Progression is added on top** of a fight in one place (Essences, gear, Sigils, levels), so it can be switched off there.
- **Randomness is already split** into separate streams (map, rewards, spawn layout, combat, gear, Essence offers, buffs, wagers). The same seed and settings replay the same fight.
- **Save risk:** test runs today block many payouts, but not every write. The lab will use a memory-only save, so it cannot touch your save slots.
- **High-risk coupling:** `runManager.ts` (about 2,450 lines) holds run flow, rewards and fight setup together. The lab should feed it settings, not copy it or split it.

## C. Feasibility

| Switch | State | Work needed |
|---|---|---|
| Positioning, wagers, shop, Essences, permanent gear, recovery | Switch exists | Connect to the lab |
| Intent lines, buffs, potions, Sigils, Sanctum, Vows, levels, enemy scaling, held cooldowns | Applied in one or two places | Add a switch |
| Persistent health | Built into moving between fights | Small change: restore before each fight |
| Branching rooms | Training already plays a fixed room list | Reuse it for gauntlets |
| Hero gambits (behaviour rules) | Engine has single settings, not rule lists | Small rule system and a screen (see below) |
| Temporary equipment, reserve heroes, encounter objectives, Essence loadouts, formation relationships | Do not exist | Each is a new feature |
| Recurring shop | Shop exists, every other floor | Change how often, and what it stocks |

## D. Approach

Feature switches and a lab on one experiment branch. Each larger experiment can get its own branch off this one and merge back when you approve it. Refactor only where a switch cannot be added cleanly.

Separate branches per idea alone would not let you compare or combine them. A full modular rewrite would delay testing and risk breaking what works.

## E. Phases

Each ends with a playable build and your approval.

| Phase | Contents | Code areas | Main risk | Checks |
|---|---|---|---|---|
| 1 | Minimum lab (section G) | New `src/ui/lab.ts`, `src/core/labConfig.ts`; small additions to `runManager.ts` | A switch hides a feature but it still applies | A test per switch; code review |
| 2 | Encounter list and editable numbers (health, damage, cooldowns, hero and enemy stats), saved configurations | Lab, reusing the tuning menu's values | Lab values leaking into the normal game | Test that normal runs ignore lab settings |
| 3 | Hero gambits (experiment A) | Lab and placement screen | No preset changes anything noticeable | Headless comparison, then your playtest |
| 4 | Temporary equipment, then recurring shop | New rules in `src/core/` | Management becomes busywork | Tests, review, playtest |
| 5 | The other experiments you pick | | | |
| 6 | Combine approved ones, add back expedition then progression systems | | Features that work alone clash together | Full test suite, short expeditions |

The lab stays out of the public web build (developer builds only).

## F. Lab layout

Your mockup works as drawn: presets across the top, switches in layer groups on the left, scenario on the right. Changes to suggest:

- Add a **Numbers** section (the edits you would otherwise ask me for).
- Add **Retry same seed** and **New seed** to the result screen.
- Add the 0-5 playtest scores and a notes box after a test, with an export button so you can paste the results to me.
- Show switches that are not built yet as greyed out.
- Use the game's own class names (Fighter, Healer, Caster, Archer, Rogue).

## G. Phase 1 acceptance criteria

1. Opens from a developer-only button on the title screen.
2. Presets: **Combat Only** and **Tactical Sandbox** (the others greyed out until their switches exist).
3. Pick one of at least six fixed encounters: melee, many melee, ranged, mixed, Shaman, Cutthroat.
4. Pick 3 or 4 heroes with standard stats at a chosen level.
5. Set a seed; the same seed and settings replay the same fight.
6. Switches: positioning, intent lines, wagers, buffs.
7. Restart the encounter, or return to the lab, at any time.
8. No Essences, gear, Sigils, Sanctum, Vows or rewards unless a later phase switches them on.
9. Your save slots are byte-for-byte unchanged after a lab session (tested).
10. The normal game plays as before and the test suite passes.

## Experiment A as hero gambits (director, Dec 18)

A simplified version of the Final Fantasy XII gambit system. Enemies keep choosing targets by proximity; only heroes get rules.

Each hero has a short ordered list of rules, "if this, then do that". The first rule whose condition is true wins. Examples:

- If an ally is under half health, use the ability.
- If an enemy healer is alive, target it.
- If three or more enemies are alive, use the ability; otherwise hold it.

What the combat code already supports, and what it lacks:

| Need | Today |
|---|---|
| Hold an ability until a condition is true | Yes: one condition per hero (boss or elite alive, 3+ enemies, ally low) |
| Target preference | Yes: an ordered list (closest, weakest, strongest, healer, archer) |
| Several rules per hero, in order | No |
| A separate condition for each ability (some heroes have two) | No |
| Conditions on self or on a specific ally | No |

So the experiment needs a small rule list in `src/core/` that replaces the single setting, with today's behaviour as the default when a hero has no rules. Removing manual casting left the hold-until-true check in place. Phases 1 and 2 should keep hero settings as a list in the lab's configuration, so rules can be added without changing saved configurations.

## Decisions for later

- Which of your own planned changes go in, and where they fall in the phase order.
