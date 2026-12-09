# Code review: 4eff6bc New-player core (correctness lens)

Scope: `git show 4eff6bc -- src/core` (combatSim, roster, metaSave, progression, runFlow, runManager, characters, combatData, dataTypes).
Line numbers refer to the files as committed in 4eff6bc. (The working tree has uncommitted edits to runManager.ts and UI files; those were not reviewed.)

Tests: `npx vitest run src/core/newPlayer.test.ts src/core/roster20.test.ts` 41/41 pass; `npm run test:fast` 826 pass, 2 skipped, 0 fail (golden fixtures unchanged).

## Verdict: send back (2 MAJOR)

## MAJOR

1. **Training pays permanent gear, and can be repeated without limit.** `src/core/runManager.ts:359` (`noPayout`) only gates Faith and best floor in `syncMeta`. `applyMetaToFlow` (`runManager.ts:440`) still hands the flow `this.meta.gearLevels` during Training, and `RunFlow.applyGear` (`runFlow.ts:907`) writes the level straight into that map; `runManager.ts:433` then saves the meta. Training's room 3 has a `gear` door (TutorialData). Training stays open until it is won, so it can be abandoned and started again.
   Scenario: in the live game (RunScene: `permanentGear: true`), a new save starts Training, takes the gear door, gets the upgrade, abandons, and starts Training again. Each loop adds permanent gear levels. These are floor-1 upgrade chances with no Training cost, so the only limit is the falling upgrade chance. Fix: pass `undefined` to `setPermanentGear` while `this.tutorial` is true, as the debug run already does (`runManager.ts:497`), or gate drops in `syncMeta` with `noPayout()`.

2. **A resumed run pays "new deepest floor" Renown for floors already reached.** `bestAtStart` is set only in `flowStart` (`runManager.ts:490`). `resumeRun` (`runManager.ts:1042`) never sets it, and a fresh `RunManager` after an app reload has `bestAtStart = 0`. `awardRenown` (`runManager.ts:1454`) computes `newBest = floorReached - max(1, bestAtStart)`.
   Scenario: bestFloor is 8 and a run is saved on floor 7. Close the app, Continue, then wipe or abandon on floor 7. newBest = 6, so the run pays an extra +30 Renown (6 x RenownNewBestFloor 5). This repeats every run when the player quits and continues once. (Hero XP's new-best bonus has the same root cause; that predates this change.) Fix: save `bestAtStart` (and `runParty`) in the run checkpoint, or at least set `bestAtStart = meta.bestFloor` in `resumeRun` before `syncMeta`.

## MINOR

3. **Elite and boss counters are not checkpointed.** `runFlow.ts:379` and `runFlow.ts:431` save and restore `roomsCleared` but not `elitesCleared` or `bossesCleared`. Scenario: clear 2 Elites, quit, Continue, then finish the run. Renown under-pays by 2 x RenownPerElite, and by RenownPerBoss for a boss beaten before the save.
4. **A legacy run save restores a 4-hero party past 3 slots.** `runManager.ts:1075` adds every hero in `cp.flow.party` without checking `partySlots`. Scenario: a v3 save with bestFloor 2 and an active 4-hero run is migrated (slot4 stays false). Continue plays that run with 4 heroes. This happens once per migrated save and only for a run that was already in progress, but it is the one path that goes past the slot cap. `migrateV3` also drops the 4th hero from `activeParty` without a note. setParty, autoParty, toggleActiveHero and activeParty all respect `partySlots`.
5. **Renown from testing starts.** `finishRun` (`runManager.ts:1490-1494`) excludes only `debugRun`. The shop debug run (`shopDebugRun`) and `?floor=N` (`armNextRun`, not a debug run) both pay Renown. With `?floor=10`, floors cleared plus new-best pay about 90 Renown at once. Faith, best floor and XP from these starts were already paid before this change, so this only widens an existing gap.
6. **A Training retry resets the blessing gauge.** `tutorialRetry` (`runManager.ts:1971`) builds a new sim (`inFirstFight = true`), so the gauge carried over and the previous room's `GaugeAfter` fill are lost. Scenario: room 3 fills the gauge to its GaugeAfter share, room 4 is lost, and the retry starts with an empty gauge, so room 4's tip about the blessing cannot be followed.
7. **A stale recruitOffer id breaks recruitment.** `metaSave.ts:244` accepts any id. `recruitCard` (`runManager.ts:1908`) uses `characterById(id)!`, so `getRecruitView` throws on an id that is not in CharacterData. `pickFromOffer` cannot clear an offer whose ids are all invalid or already recruited, and while the offer is pending both draw and direct hire refuse with "choose from your offer first". Scenario: a later data pass renames a character while a save holds an unchosen offer. Fix: drop unknown or already-recruited ids on load.
8. **resetProgress keeps saveSeed** (`metaSave.ts:72`). After a reset, recruitRolls returns to 0 and the same seed replays the same offer sequence. This is only reachable from testing builds.
9. **Free-movement Slow radius differs from the damage radius** (`combatSim.ts:3055`). With `hexMovement` off, Mana Burst's Slow row uses `cfg.areaRadius` while its Damage row uses 200. In hex mode both use the ability's hex radius, so the live game is not affected. This only affects tests and the non-hex sim.
10. **The shipped heroes mode shows a permit price** (`runManager.ts:1850`). `recruitCost` is now `permitCostDirect` for every unowned hero, including the locked Barbarian and Summoner when `companyRoster` is false. As a result, the Temple (`temple.ts:726`) would show "Hire: 3 permits". This is not visible in the live game, which always uses the company roster.

## Checked and found sound
- The Training reward pays once. `completeTutorial` is guarded by `tutorialRewarded`, SkipTraining requires `!tutorialDone`, Training defeat or abandon pays nothing, and `migrateV3` sets both flags.
- Offers cannot be rerolled. `drawOffer` saves at once through `templeBuy`, the offer persists in the save, direct hire and drawing are blocked while an offer is pending, and the seed is (saveSeed, recruitRolls). An unsaved first seed is harmless because nothing is drawn before a save.
- Training payouts: no Faith, best floor, XP, Renown or run save; enemy multiplier 0.8; the party is locked (toggle, setParty).
- Combat determinism: Leap and Slow use no RNG, and the foe order is the array order with ties going to the first. `Math.random` appears only in `ensureSaveSeed`, which is meta, not combat.
- Leap occupancy: it lands only on a free in-room hex, using `hexTaken`, which includes units' step destinations. It clears the step and the goal. Summons and airborne units are not counted, as in normal movement.
- Aura buffs (0.5 s duration, reapplied every 0.25 s) are replaced by tag and do not stack. The DamageTakenReduction "keep stronger" rule is correct for the data rows (Taunt, Shield Brace, Rooftop Roll, Shield Wall). `allies()` filters dead units, so AllAlliesIfOneLow does not fire on the dead.
- Shipped mode (companyRoster false): 4 slots, no Training, no Renown or seed. The `speedOf` Slow change only matters when `slowLeft` is set, which before this change happened only through a card. The golden fixtures pass.

## Doc questions
- Should an abandoned expedition earn Renown for the rooms and floors it cleared? The code pays it; the comment says "never for failing".
