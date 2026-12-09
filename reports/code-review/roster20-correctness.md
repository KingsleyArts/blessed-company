# Code review: roster20 (20-character company roster), CORRECTNESS lens

Change: uncommitted edits under `src/core/` (castTimes, combatData, combatSim, dataTypes, heroSheet, metaSave, roster, runManager, statResolver.test) plus new `src/core/characters.ts` and `src/core/roster20.test.ts`.

## Verdict: send back

There are 2 MAJOR findings and no BLOCKING ones.

## Test results
- `npx tsc --noEmit`: clean (exit 0).
- `npx vitest run src/core/roster20.test.ts`: 14/14 passed.
- I did not run the full suite, as instructed (it is running elsewhere).
- Coverage gap: every roster20 fight test uses `defaultCombatConfig()`, so none has cast times, hex movement or cards on. The live game (RunScene) runs with all of them on.

## Findings (most severe first)

### 1. MAJOR: passives fire before the killing blow is resolved, so a hero who has just died still acts
`src/core/combatSim.ts:2688` (`eachPassive`), `:2703` (OnHitTaken) and `:2701` (EveryNthAttack).

- **What happens:** `dealDamage` lowers HP, then raises `DamageDealt`. The bus delivers that event at once, because the raise does not come from inside a listener. Only after delivery does `dealDamage` call `kill()` (lines 1220-1222). The new passive listener is subscribed first, so it runs while the victim still has `alive === true` and `hp === 0`.
- **Effect:**
  - Neither `eachPassive` nor `firePassive` notices that the owner is already dead. Effect selectors such as `WeakestEnemy` (via `foes()`) still see the dying enemy as a valid target.
- **Failure scenario 1 (Riposte):**
  - Kestra (ftr_02) is at 5 HP. A Grunt's auto hits her for 10.
  - Her HP drops to 0, and OnHitTaken fires Riposte from a dead hero: 80% damage on the Grunt.
  - Then `kill(Kestra)` runs. If the Grunt was the last enemy and Kestra the last hero, both die on the same tick.
  - The Grunt also takes damage it should never have taken.
- **Failure scenario 2 (Patient Shot):**
  - Kaya (arc_03) lands her 4th arrow and it kills its target.
  - Patient Shot's `WeakestEnemy` picks that dying enemy (HP 0 is always the lowest), so `applied = 0` and the bonus arrow is wasted.
  - This happens on every proc that coincides with a killing blow.
- Rooftop Roll also fires on a lethal hit. That one is harmless.
- **Fix direction:** in `eachPassive` and `firePassive`, treat `hp <= 0` as dead. Make the passive's enemy selectors skip `hp <= 0` units.

### 2. MAJOR: Essence and level stat rules still check shipped class names, so characters never get class stats
`src/core/essenceConfig.ts:67, 78, 85, 86`, read by `src/core/essenceSidebar.ts:133` (availability) and `src/core/heroLevel.ts:81` (`unlockedStatBonuses`).

- **The cause:**
  - These checks compare the stat's `classes` list against the unit name.
  - Those lists name only shipped heroes: Threat = Warrior/Barbarian; Crit = Warrior/Assassin/...; Range = Priest/Summoner/Mage; HealPower = Priest/Summoner.
  - The unit name is `ftr_01` and friends. Neither the character id nor its kit (`BasicFighter`) is in any list.
- **Failure scenario (live game, `companyRoster: true`):**
  - The player unlocks HealPower in the Temple. Elowen (hlr_01) gets no HealPower row in the Essence sidebar (`NotAllowedForClass`) and no level bonus.
  - Bram (ftr_01) can never raise Threat.
  - Casters, archers and rogues never get CritChance or CritFactor, although `BasicCaster`/`BasicArcher`/`BasicRogue` list them in ClassData AllowedStats.
  - Faith spent on those unlocks does nothing for the roster.
- Default mode is not affected.

### 3. MINOR: a passive's internal cooldown is spent even when its effect finds no target
`src/core/combatSim.ts:2675`, with the `TriggerUnit` reach check around `:2919`.

- `firePassive` sets `p.icd` before any effect has looked for targets.
- The `TriggerUnit` selector returns nothing for an attacker beyond 1.5x reach.
- **Scenario:** an enemy Archer hits Kestra from range at t=0. Riposte does nothing but goes on cooldown until t=3. A Grunt then hits her in melee at t=1 and she does not strike back.
- The passive text says "When an enemy in reach hits her".

### 4. MINOR: a passive's damage inside an enemy's multi-target ability breaks that ability's report labels
`src/core/combatSim.ts:3374-3385`.

- The `Damage` branch of `applyEffect` sets the shared fields `damageAbility` and `threatNow`, then resets them to `''` and `1.0`.
- Riposte can deal damage from inside another unit's `Damage` loop. That happens while the enemy's ability is still applying.
- **Scenario:** a Goblin Champion's Sweeping Cleave hits Kestra first, then two more heroes. Riposte resets `damageAbility` to `''`. The other two hits raise `DamageDealt` with no `ability`, so the Expedition Report (`runStats.ts:55`) files them as plain hits, not "Sweeping Cleave".
- **Fix direction:** save and restore both fields around the passive's effects.

### 5. MINOR: new per-tick and per-event allocation in the passive engine
- **Per tick:** `tickPassives` (`combatSim.ts:2744`) calls `this.allies(u)`, a `filter` that builds a new array, on every tick for each AllyBelowHealth owner. Bram (ftr_01) is a starter in the default party, so the live game pays this every tick of every fight.
- **About once a second while below the line:** WhileBelowHealth (`:2740`) runs `passiveEffects` (filter + sort), then `map` and a spread.
- **On every proc:** `firePassive` runs `passiveEffects` over all effect rows (filter + sort, `:2686`).
- **On every `DamageDealt`:** `eachPassive` allocates two closures before it knows whether the unit has any passives. That includes every enemy hit.
- **Fix direction:**
  - Look up each passive's effect rows once, when the unit is created, and keep them on `PassiveState`.
  - Loop over `this.units` directly in the AllyBelowHealth case.

### 6. MINOR: the testing-menu tune bases still list only the shipped heroes
`src/core/runManager.ts:531`.

- `tuneBases()` loops over `kHeroOrder` and reads `cfg.autoCastTimes.get(cls)` by hero name.
- Character units read their tuning maps by kit key (`BasicFighter`...).
- **Scenario:** in company mode the testing menu has no base rows for the five basic classes. A row written for "Warrior" does not change Bram.
- This is testing-build only.

### 7. MINOR: the "next run with the Priest" test setup adds the shipped Priest to a company party
`src/core/runManager.ts` (`startRunWithFights`, the `testSetup && this.nextRun.priest` path) into `runFlow.ts:259`.

- `flow.start(seed, priest=true)` pushes `rescueClass` ('Priest') into the run party, and `grantStartingPriest` is skipped in company mode.
- **Scenario:** a testing build sets "next run: Priest" with the company roster on. The run starts with ftr_01, hlr_01, cst_01, arc_01 and the shipped Priest, a fifth unit that is not a roster character.
- Debug only.

## Checked and found correct
- **Once-per-fight state resets:** `resetTransientState` rebuilds every `PassiveState` (counters, cooldowns, `spent`, `below`, `left`). `prepareNextFight` calls it for every kept party unit, the dead included, and `reviveUnit` calls it too. So Second Wind, Last Prayer (cooldown 999) and the AllyBelowHealth memory reset each fight. Shields (`mercyShield`) are cleared at fight end. Buff modifiers (`ModSource.Buff`) are removed by the reset.
- **FightStart passives:** they fire after the reset and after held cooldowns are restored, because `startFight` raises `FightStarted` after `prepareNextFight`. So Eager Spark is not overwritten. `beginFight` does nothing afterwards that strips Buff modifiers.
- **Momentum / Prodigy's Proof:** `castAbility` sets the timer to 0 before it applies effects, so a kill from Backstab readies Backstab again as intended.
- **Event wiring:** OnAbilityCast ignores `passiveSwing`'s synthetic `AbilityCast` because the ability id is compared. EveryNthAttack counts only Auto, non-Summon hits on enemies; passive damage is tagged Ability, so passives cannot trigger each other in a loop.
- **WhileBelowHealth (Brawler's Blood):** it re-applies 2 ticks before the buff lapses. The refresh-by-source rule replaces the old buff, so it does not stack and does not drop out.
- **Default mode unchanged:**
  - No PassiveData id matches a shipped ClassData PassiveId, so shipped heroes get no passives.
  - `resolveValue` gives the same result for rows that are not passives.
  - `kitKey` is the unit name for shipped units.
  - The new cast-time and projectile keys (`Basic*`) match no enemy name.
  - `passiveSwing` and `updateLowHealthPassive` do nothing for the new passive ids.
  - `grantStartingPriest` is unchanged when the flag is off.
- **Determinism:** the engine has no random source and only iterates ordered arrays. The determinism test passes.
- **Save compatibility:**
  - `recruits=` is written only when the list is non-empty.
  - Unknown keys are ignored on purpose (`metaSave.ts`), so older builds read the new save and older saves load with no recruits.
  - `companyRoster` is never saved.
  - An old `activeParty` of shipped heroes loads in company mode, is filtered out, and falls back to the default company party.
- **Recruiting:** `templeBuy('Recruit:..')` refuses during a run, refuses with the flag off, and saves the meta on success.
- **Purity:** `characters.ts` imports only `../data/generated`. Nothing under `src/core` imports Phaser.

## Doc questions (not findings)
1. **Hunter's Rush and First Volley:** both put an AttackSpeed buff on Fenna (arc_01) from the same source. The rule "a recast replaces the caster's live buff on that stat" makes a kill in the first 5 s replace First Volley instead of adding to it (+40%, not +80%). Is replacing intended?
2. **Essence cards:** card owners in `cards.ts` are shipped classes only, and the live game runs with `cards: true`. In company mode only the 11 party (`*`) cards can be offered, and the class and synergy cards never appear. Is that accepted for this phase, or should roster cards come first?
3. **Promotion branches:** `kBranches` in `promotion.ts` exist only for shipped classes, so roster characters can never be promoted. Is that intended for this phase?
