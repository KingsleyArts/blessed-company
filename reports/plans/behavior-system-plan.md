# Gameplay Lab behavior system: implementation plan

Dec 19, 2026. Branch `experiment/gameplay-laboratory` at 3769675. **Plan only: no game code changed.**

Tags: **[Required]** from the brief, **[Proposal]** provisional design, **[Technical]** my recommendation.

## 0. Where the brief and the game differ

| Brief | What the game does now | What it means |
|---|---|---|
| Enemies lock the closest unit until death | True on hexes. Exceptions: Cutthroats pass over frontline heroes; a unit boxed out of its target for 1 s gives it up | Keep both as part of the default |
| Lab baseline has four adventurers | The lab defaults to three, with an "Add fourth hero" button | Stays at three (decision 3) |
| Health bars hidden in preparation, shown in combat | A bar shows only on a damaged unit, in either phase | Decision 1 |
| Cooldown indicators hidden in preparation | Cooldowns are on the portraits at the bottom, not overhead | Leave the portraits alone |
| Interrupt enemy casting; Disruptor | No basic class or enemy can interrupt. Only some Essences cancel a cast | Decision 2 |
| Follow up on crowd control | Basic kits only slow (Mana Burst, Pinning Shot) | "Attack slowed enemies" is possible; anything more needs new control effects |
| Maintain attack distance; Skirmisher | Retreating is switched off on hexes: a ranged unit stands its ground (Dec 8) | Decision 4 |
| Protective behaviors | Threat and Taunt were removed for good | Protect by choosing targets and hexes only |
| Ranks give slots (1 to 5) and available behaviors (2 to 18) at different rates | The brief lists 21 candidates | Slots stay far below what is available, so there is always a choice to make (director, Dec 20) |

## 1. Current architecture

| Concern | Where | How it works |
|---|---|---|
| Fight loop | `CombatSim.step`, `src/core/combatSim.ts:1020` | Each tick, per unit: phase, `updateTarget`, swing redirect, movement, cast, ability, basic attack. Pure TypeScript, deterministic |
| Targeting | `updateTarget` (:2939), `bestPull`, `targetPull` | Enemies: nearest by weight. Heroes: an ordered list `targetTypes` (Closest, Weakest, Strongest, HealerFirst, ArcherFirst). Both stick to a target until it dies |
| Intent lines | `enemyIntents`, `heroIntents` (:2914), `RunManager.placementIntents`, `hud.ts` about :1470 | Preparation only. The hero preview runs `updateTarget`; the enemy preview calls `bestPull` directly |
| Movement | `computeGoal` (:3004), `hexNextStep` (:3128), `settleOnHexes`, `separate` | A goal rule per role, then a breadth-first walk to the first hex where the unit would stay |
| Abilities | `tryAbility`, `castAbility`, `triggerAllows` (:3756) | Automatic. `TriggerMode` already has OnCooldown, SaveForBossOrElite, PackIsLarge, AllyIsLow |
| Healing choice | `healPriority`, `smiteThreshold` | Frontline ally in danger first, else most hurt below the threshold |
| Events | `src/core/eventBus.ts` | No "target changed" event |
| Unit display | `src/game/unitView.ts`; `barVisible` in `combatText.ts` | Sprites, health and cast bars, ground telegraphs |
| Hero panel | `drawHeroPanel`, `hud.ts:1079` | Canvas, fed by the run's sidebar snapshot. Heroes only; enemies cannot be selected |
| Lab | `labConfig.ts`, `labView.ts`, `labNumbers.ts`, `RunManager.startLab` | Settings reach the fight only through `CombatConfig`; memory-only save |

Useful head start: hero target priorities and ability timing already exist with unit tests, but no screen sets them.

## 2. Proposed architecture [Technical]

**Name in code: "tactics".** `Behavior` (Frontline, Melee, Caster, Backline) and `unit.behavior` already exist and mean the unit's role. The screen still says "Behaviors".

**Data:** `data/TacticData.csv`, one row per behavior: Id, Name, Text, Icon, Category, Side (hero, enemy, both), Classes, MinRank, Trigger, TriggerValue, Selector, Reassess, Notes. Enemy profiles are lists of those ids in `data/EnemyProfileData.csv`.

**Code:** `src/core/tactics/`, no Phaser.
- `conditions.ts`: a small fixed set (ally below X%, enemy casting, enemy alone, current target dead).
- `selectors.ts`: ranks candidate targets or hexes.
- `resolve.ts`: applies the equipped list and returns a decision **and the id that caused it**.

A new behavior built from existing conditions and selectors is a data row. A new kind of condition is a small function. Both carry over to Unreal.

**Entry point:** `CombatConfig.tactics`, keyed by unit, filled only by the lab (as lab numbers are now). Empty means every call returns at once, so combat is unchanged.

**Priority and conflicts.** Each behavior writes to one or more channels: target, position, ability, healing.
- Priority decides only between behaviors on the **same** channel. A targeting rule and an ability rule both apply.
- A behavior that needs two channels (Retreat: position and target) claims both at its own priority.
- Nothing applicable on a channel means the default AI runs.

**One function for preview and combat.** Move the choice in `updateTarget` and `bestPull` into a side-effect-free `pickTarget` that both intent previews and the fight call. This is what keeps the lines honest.

**Reassessment safeguards.** Only behaviors marked to reassess may break the lock, and:
- on the moment a condition **becomes** true, never every tick;
- not within a minimum commit time (draft 2 s);
- only if the new target is clearly better (a margin, ties to the lower id);
- never during a cast or partway through a hex step;
- never onto a target just given up as unreachable.

| Risk case | Prevention | Test |
|---|---|---|
| Rapid or tied switching | Commit time, margin, id tie-break | Switches per unit stay under a cap on 200 seeds |
| Melee chasing | Skip targets more than N hexes' walk away | Share of time moving |
| Oscillation | Commit to a destination hex | No return to the previous hex within 1 s |
| Conflicting positions | One winner per channel | Pair tests |
| Casts interrupted | Retargeting never cancels a cast | Cast completion count unchanged |
| Shared hex | Existing `hexTaken` | No two units on a hex, every tick |
| Protection loops | A protector picks the attacker, never another protector's choice | Two protectors guarding each other |

**Presentation.** The sim raises `TargetChanged {unit, from, to, cause}` and `TacticFired {unit, tactic}`. Lines, icon highlights and metrics only listen. Nothing reads them back into the rules.

## 3. Dependencies

| Toggle | Needs | Note |
|---|---|---|
| Enemy behaviors | Foundation | Includes alternative initial targeting |
| Adventurer behaviors | Foundation | |
| Conditional reassessment | Either side's behaviors | Off: behaviors act only on a new pick |
| Positioning behaviors | Adventurer or enemy behaviors | Separate from the existing `positioning` switch, which is the placement pause: name it `movementTactics` |
| Protective, coordination, ability | Behaviors; protective movement needs positioning | |
| Priority resolution | Two or more slots | Off: only slot 1 applies |
| Overhead icons | Behaviors | Display only |
| Enemy inspection | Nothing | Useful with everything off |
| Combat intent lines (hero, enemy) | `TargetChanged` | Two switches; preparation lines stay under the existing `intents` |
| Activation feedback | `TacticFired`, icons | |
| Rank simulation | Adventurer behaviors | Limits slots and the pick list |

All off by default. With all off, the fight must match the baseline event for event.

## 4. Affected files

| File | Change |
|---|---|
| new `src/core/tactics/*` | Types, loader, conditions, selectors, resolver |
| `src/core/combatSim.ts` | `pickTarget`, the two intent previews, hooks in `computeGoal`, `triggerAllows`, `healPriority`; two events; `tactics` in `CombatConfig` and its clone |
| `src/core/eventBus.ts` | `TargetChanged`, `TacticFired` |
| `src/core/labConfig.ts` | New switches, chosen behaviors per class, profile per enemy slot, rank, thresholds, line duration |
| `src/core/runManager.ts` | Pass lab tactics into `combatConfig` |
| new `src/core/labMetrics.ts`, `unitSheet.ts` | Metrics from events; one panel model for hero or enemy |
| `src/ui/labView.ts` | Behavior pickers, order buttons, enemy profiles, rank selector |
| `src/game/unitView.ts` | Overhead icons, highlight, bar rule in the lab |
| `src/game/hud.ts` | Select enemies; adapt the hero panel; fading intent lines |
| `data/TacticData.csv`, `EnemyProfileData.csv`, `LabData.csv` | New rows; test encounters |
| `scripts` data sync | Register the new tables |

## 5. Roadmap

Each step ends playable, tested, reviewed if it touches `src/core/`, committed, and waits for your approval.

| Step | Build | Accept when |
|---|---|---|
| 0 Control | Three-hero baseline; event-log fingerprint for a fixed set of seeds; lab metrics panel (time, result, damage, healing, survivors, target switches, time moving) | Baseline numbers recorded; fingerprint test passes |
| 1 Foundation | Tactic data and code, switches, `pickTarget`, the two events. No new behaviors | Fingerprint identical with switches off **and** on with nothing equipped |
| 2a Enemy targeting | Hunter, Executioner, Opportunist; profile per enemy; overhead icons | Preview matches the first real target on 200 seeds; placement choices change between profiles |
| 2b Inspection | Select any unit; shared panel with stats and behavior text | Every icon has a readable entry; hero panel unchanged outside the lab |
| 3 One behavior per hero | Focus ranged, Focus healers, Finish the wounded, Guard an ally | No option wins every test encounter |
| 4 Reassessment | Condition triggers, safeguards, fading lines, icon highlight | Switch cap holds; you can say why a unit switched |
| 5 Protect by targeting | Intercept attackers of a hurt ally, without new movement rules | Backline survival improves in the Cutthroat test, at a visible cost |
| 6 Positioning | Hold the front, Stay near allies; then Guardian. Keep distance and Skirmisher later | No oscillation; time moving rises less than an agreed share |
| 7 Slots and priority | Up to five slots, ordering | Reordering changes outcomes in the conflict tests |
| 8 Abilities and teamwork | Save for clusters, Emergency healing, Focus an ally's target, Commander | Ability rules change results without idle abilities |
| 9 Ranks | F to S presets | High rank wins more on choice alone, with equal stats |
| 10 Combined | Survivors of the earlier steps | Keep, revise or remove each one |

**Changes to your order [Technical]:** metrics come first, so every later step has a comparison; inspection is split from targeting; protection by targeting comes before positioning, because it is much cheaper and tests whether guarding is fun before any movement work.

## 6. First library [Proposal]

| Id | Side | Rule | Reassesses |
|---|---|---|---|
| hunter | Enemy | Ranged heroes first, nearest of them | No |
| executioner | Enemy | Lowest health percentage first | When a hero drops below 35% |
| opportunist | Enemy | A hero with no ally adjacent first | No |
| focus_ranged | Hero | Archers first (exists) | No |
| focus_healers | Hero | Healers first (exists) | No |
| finish_wounded | Hero | Lowest health percentage first (the existing "Weakest" uses health points, not percentage) | When an enemy drops below 35% |
| guard_ally | Hero | Attack whoever targets the most hurt ally | When an ally drops below 50% |

Grunts keep the default and show no icon. Icons: distinct silhouettes (bow, skull, lone figure, crosshair, cross, shield), placeholder shapes drawn in code.

## 7. Lab screen changes

- A **Behaviors** section: the switches above, and per class a pick list with up and down buttons.
- Per enemy in the encounter, a profile picker. Per enemy, not per type, so one Grunt can hunt while another does not.
- Simulated rank (fills slot and available counts), thresholds, commit time, margin, line duration (draft 2 s).
- Seed and retry exist already.
- Overhead: icons sit above the space reserved for the health bar, so they do not jump when combat starts.

## 8. Test encounters

| Encounter | Tests |
|---|---|
| Two Archers behind two Grunts | Focus ranged against Hunter |
| Shaman escort (exists) | Focus healers |
| Cutthroat ambush (exists) | Guard an ally, protection |
| One Executioner among Grunts | Finish wounded, emergency healing |
| Spread flanks (pincer) | Opportunist, grouping |
| Six Grunts (exists) | Movement and hex crowding |
| Brute pair (exists) | Casts survive retargeting |

## 9. Regression and rollback

- Fingerprint test with all switches off, every step.
- The existing unit tests and the whole-run pin in `liveSoak.test.ts` must not move. If the pin moves, the step is wrong: these mechanics are lab-only.
- Lab settings are not a save slot; old lab settings load with the new switches off.
- Rollback: switch it off. To remove it, revert that step's commits, or delete its data rows.

## 10. Risks

| Risk | Mitigation |
|---|---|
| `combatSim.ts` is 4,500 lines and targeting is central | Step 1 moves the choice with no behavior change, proven by the fingerprint |
| Behaviors become a solved build | Track which are never or always picked; counters cost something |
| Guarding just drags melee around | Step 5 before 6; walk limit |
| Too many icons and lines | Default has no icon; one line per unit; fade; separate switches |
| Performance | Evaluate on triggers; the fight has few units |
| Content cost: 18 behaviors a class | Keep most universal; add only what a test justifies |

## 11. Deferred

Guild ranks, promotion, training and their saves; the guild theme; class-specific and advanced-class behaviors; Berserker, Supporter, Disruptor profiles; interrupts; enemy complexity tiers; boss behavior; behaviors in normal runs; new assets and effects.

## 12. Decisions

Director, Dec 19:

1. **Health bars:** none in preparation; in combat only on damaged units. Today a damaged hero's bar shows in preparation, so that changes in step 2b (lab only).
2. **Interrupts:** left out for now.
3. **Party:** the baseline stays at three heroes, adding a fourth with the existing button.
4. **Keeping distance:** nobody does. Keep distance and Skirmisher are tested later.
5. **Intent lines** are curved arcs (built; preparation only so far). Combat lines in step 4 use the same arcs.

Still open, not needed until step 9: does the player pick which behaviors an adventurer has learned, up to the rank's count, or does each rank unlock a fixed list per class?
