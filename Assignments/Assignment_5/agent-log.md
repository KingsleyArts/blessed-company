# GDD gap builder log

- max_features: none (no cap).
- Source of requirements: `docs/gdd.md` only (updated Dec 5).
- Tools: Read, Glob, Grep, Write, Edit. Nothing was run, built, typechecked, linted or tested.
- Depth of scan: the help, screen, pause, speed, vows and save items were read in code. Combat, floor and content rules marked `implemented` rest on search hits (some in tuning or config code); their run-time behaviour was not traced end to end.
- There is no must-have or stretch list in the GDD, so gaps are tiered `rule` or `scope`.

## Requirements (first scan)

| id | GDD source | Tier | Status | Evidence |
|---|---|---|---|---|
| R1 | "Title -> Load Save Data -> Company Office" | scope | implemented | `src/game/RunScene.ts` showTitle, showSaves, showTemple |
| R2 | "A run ends on a party wipe, on giving up, or by clearing floor 10" | scope | implemented | `src/ui/pauseMenu.ts:13`; `runManager.ts:946`; `runConfig.ts:71` |
| R3 | "Auto can walk the floor, pick rooms (Safe, Balanced or Greedy)" | scope | implemented | `runAuto.ts:23-24,125-153`; `hud.ts:664-670` |
| R4 | "It stops for Essence picks and the shop" | scope | implemented | `runManager.ts:991` |
| R5 | "Barbarian and Summoner are locked" | scope | implemented | `roster.ts:11-14` |
| R6 | "A new game starts with the Priestess" | scope | implemented | `RunScene.ts` showTemple: grantStartingPriest |
| R7 | Heroes screen: sheet, party bar, illustrations | scope | implemented | `src/ui/temple.ts` heroesBody, partyBar |
| R8 | Passives and actives per class | scope | implemented | `combatSim.ts:1133,1188,2457`; `data/ClassData.csv`, `AbilityData.csv` |
| R9 | Tap-to-cast, ground aim, cooldowns hold between rooms | scope | implemented | `hud.ts:427-441,761`; `runManager.ts:496-499,1361` |
| R10 | "benched heroes earn 25%" | scope | implemented | `heroLevel.ts:13,57` |
| R11 | Level cap 10, 800 Faith branch, cap 20 | scope | implemented | `heroLevel.ts:10-11`; `promotion.ts:7-8`; `temple.ts` Class upgrade |
| R12 | Revive at 30% with a living Priestess | scope | implemented | `combatSim.ts:532,869-877` |
| R13 | Enrage after 45 s, every 5 s | scope | implemented | `combatSim.ts:197-199,1495` |
| R14 | Miracles: three, gauge, targeting, between fights | scope | implemented (two values differ, see R31, R32) | `hud.ts:690-697`; `combatSim.ts:1071-1073` |
| R15 | 1x / 2x / 4x speed, pause menu | scope | implemented | `hudLayout.ts:117,128`; `hud.ts:672`; `pauseMenu.ts` |
| R16 | Essences: 1 of 3, rarity, ranks, Epic unlocks | scope | implemented | `hud.ts:1125-1167`; `cards.ts:128`; `temple.ts` Sanctum section |
| R17 | Floors of 10 to 20 rooms, map | scope | implemented | `floorGenerator.ts:137-138`; `hud.ts:838-873` |
| R18 | Elites from floor 3, shop every other floor, scheduled chests | scope | implemented | `floorGenerator.ts:141,618`; `runFlow.ts:296,523` |
| R19 | Shop stock; buffs last 5 rooms | scope | implemented | `runFlow.ts:173,550-581`; `runConfig.ts:61` |
| R20 | "teleporting up needs the crystal found and the kill quota met" | rule | implemented | `hud.ts:534-536,888-897` |
| R21 | Goblin Champion phases and War Banner | scope | implemented | `championConfig.ts:20-23`; `combatSim.ts:2816-2848` |
| R22 | Gear: permanent, upgrade chance, boss upgrades all | scope | implemented | `gearUpgrade.ts:18-34`; `runFlow.ts:771-781` |
| R23 | Five Vows, heat, capped at double | scope | implemented | `vows.ts:7-22` |
| R24 | Sanctum: Deeper Gauge, Opening Blessing | scope | implemented | `sanctum.ts:9-10` |
| R25 | Company Office tabs | scope | implemented | `temple.ts` kTabs |
| R26 | Save slots, autosaved run, two-tap reset | scope | implemented | `saveSlots.ts`; `RunScene.ts` RunSaved; `overlay.ts` reset |
| R27 | Run results card fields and buttons | scope | implemented | `uiText.ts:129-140`; `RunScene.ts` showResults |
| R28 | "The run's seed is not shown to players" | rule | implemented | Grep `seed` in `src/ui`, `src/game`: no display text found |
| R29 | "Company Office must show a short how-to-play panel, 4 lines at most" | rule | **missing** | Grep `how.?to.?play\|howto\|tutorial\|tips` in `src`: nothing in UI |
| R30a | First-run tip: choosing the party | rule | **missing** | same search; only a static "Select up to 4 heroes" line in the party bar, not dismissible |
| R30b | First-run tip: an Essence pick | rule | **missing** | same search; `drawCardPick` has no tip |
| R30c | First-run tip: miracles | rule | **missing** | same search; only the aim banner after arming |
| R30d | First-run tip: crystal and kill quota | rule | **missing** | same search; only two unlabelled icons by the map |
| R31 | Gauge fills "0.2 per hit, DRAFT" | scope | blocked | `miracleGauge.ts:27` is 0.3; `combatMiracles.test.ts:80` states 0.3 |
| R32 | Divine Smite "radius 300" | scope | blocked | `miracleGauge.ts:35` is 500; `AbilityData`/`AbilityEffectData.csv:13` note says 300 |
| R33 | Touch devices: 30 fps, 1.5x pixel ratio | scope | implemented | `main.ts:12-14` |
| R34 | Music with volume settings | scope | implemented | `temple.ts` Settings; `RunScene.ts` Music |

R31 and R32 are blocked because the code may hold values chosen on purpose in playtests (the tuning menu exists to lock values in), so which side is right is the director's call.

Not requirements: the GDD's Cut and Ideas lists and the debugging tools.

## Scores

score = tier + visibility + unblocks + reuse - effort - risk

| id | tier | visibility | unblocks | reuse | effort | risk | score |
|---|---|---|---|---|---|---|---|
| R29 panel | 80 | 20 | 0 | 5 (some) | 0 (S) | 0 (ui_only) | **105** |
| R30a party tip | 80 | 10 | 15 (b, c, d use its mechanism) | 5 | 15 (M) | 0 | **95** |
| R30b Essence tip | 80 | 10 | 0 | 5 | 15 | 0 | 80 |
| R30c miracle tip | 80 | 10 | 0 | 5 | 15 | 0 | 80 |
| R30d crystal tip | 80 | 10 | 0 | 5 | 15 | 0 | 80 |

Ties (b, c, d): equal effort, GDD order.

## Iteration 1: R29 how-to-play panel (105)

- Chosen: highest score.
- Files: `src/core/helpTips.ts` (new, text), `src/core/helpTips.test.ts` (new), `src/ui/temple.ts` (panel in the page header on every tab; under 900 px wide the header subtitle is hidden and the title is smaller to make room).
- Re-scan: implemented. `temple.ts` imports `kHowToPlayLines` and appends the list to the header; 4 lines, `white-space: nowrap`.

## Iteration 2: R30a party tip (95)

- Files: `src/core/helpTips.ts` (TipTracker), `src/core/helpTips.test.ts`, `src/ui/helpTipView.ts` (new), `src/ui/overlay.ts` (onHeroesTab), `src/game/localStore.ts` (dismissed tips), `src/game/RunScene.ts` (tip context each frame).
- Re-scan: implemented (traced in code, not run).

## Iterations 3 to 5: R30b, R30c, R30d (80 each)

- Same mechanism; the text and trigger for each are in `helpTips.ts` and `RunScene.tipContext`, written together with iteration 2.
- Re-scan: R30b implemented (Essence offer waiting), R30c implemented (first time any miracle is ready), R30d implemented (first unpaused expedition view with no higher-priority tip).

## Choices made where the GDD is silent (director may change)

- Dismissed tips are stored once per browser, shared by all save slots; Reset progress does not bring them back.
- "Reaching" miracles means the first time one can be paid for.
- Tips do not pause the game.
- All wording is draft.

## Stop reason

No eligible gap remains. R31 and R32 are blocked.

## Still to be run and checked

1. `npm test`, `npm run build`, `npm run lint`.
2. In the browser at desktop size and phone landscape (about 667x375): the header with the how-to-play panel (no overlap or clipping, all tabs including Heroes).
3. Each tip appears at its moment, "Got it" removes it, and it stays gone after a reload.
4. Tip boxes do not block needed controls (party screen: top of the hero tiles; run: bottom of the right column), and taps on "Got it" do not reach the canvas.
