# Code review: formation-memory (correctness lens)

Scope: uncommitted diff on `formation-memory`: src/core/runManager.ts, src/core/runSave.ts, src/core/runManager.test.ts.

**Verdict: merge** (no BLOCKING or MAJOR findings).

## Findings

### MINOR: a revived hero's old hex can beat the hero who took it later
src/core/runManager.ts:1056-1057 (confirmPlacement) with :1015-1021 (beginPlacement).
`kept` keeps a dead hero's old hex and never removes it when another hero takes that hex. Example: A is placed on hex X and falls. In a later room on the same side, B is placed on X and the fight starts. The saved formation is now {A→X, B→X}. A is revived. At the next placement both heroes have a saved hex, so the sort leaves them in party order. If A comes first, A gets X and B goes to the nearest free hex. That undoes the player's most recent choice for B.
Fix: when a living hero is saved onto a hex, delete any other entry for that same hex. Or let the heroes placed in the latest confirm go first.

### MINOR: with Auto and placement both on, an Embers shift carries into later rooms
src/core/runManager.ts:1524 + 1053-1058.
`setAuto(true)` while placing calls confirmPlacement, which now records the snapped positions. If a hero's default hex was under Embers in the first room from a side, the hex they were moved to is saved. Every later Auto room from that side then uses that hex, even where there are no Embers. The cause is only the first room's terrain. This matters only for bots and liveSoak (the HUD has no Auto control). Soak runs with placement on will now place heroes differently than before.

## Checked and fine
- Side mapping: formationSide() maps -1 to 3, which matches partyZone's default branch (West). The run start, a floor's first fight (startPendingFight sets -1) and resume (sets -1) all use West, consistently.
- Clearing on a new run: the reset is in flowStart, which startRunWithFights, Training and the debug and shop starts all go through. resumeRun replaces the map. Training, debug and shop runs are never saved (takeRunSave guard), so their formations cannot leak.
- Determinism: Map insertion order, a stable Array.sort, and nearestFreeHex's tie-break (first by zone order) are all deterministic. Embers and enemies claim hexes first, so a saved hex can never put a hero in Embers. A saved hex outside the zone (arena size changed, stale data) falls back to the nearest zone hex.
- Heroes with no saved hex (new recruits) are sorted last, so they cannot take a hex someone else saved. Dead and despawned heroes are skipped (alive filter).
- Save compatibility: kRunSaveVersion is unchanged and the field is optional. Older saves load with no formations. A newer save loaded by an older build loses only this field (parseRunSave builds its result field by field). A malformed `formations` value is dropped and the rest of the save loads. The field is written only when it is non-empty, so a save taken before the first confirm is byte-identical to before.
- Validation: isFormations does not range-check the side (0-3) or q/r. That is harmless: an unknown side is never looked up, and out-of-zone hexes fall back to the nearest one.
- Save timing: takeRunSave runs at room entry and when a fight is won. A quit during a fight loses that fight's confirm. The resumed room uses West plus the last saved formation, which follows the "safe moments" rule. Not a bug.
- Test: covers recording, the start room counting as West, save and resume, and clearing on a new run. Its last assertion depends on seed 7's default layout not landing on `target`. Seeds are fixed, so the result is deterministic, but the assertion is weak.
- No Phaser import in src/core. No per-tick work: the new code runs once per placement or confirm.

## Tests
`npm run test:fast` was not run (the caller asked not to run the suite here; it is run separately).

## Doc questions
None for this lens.
