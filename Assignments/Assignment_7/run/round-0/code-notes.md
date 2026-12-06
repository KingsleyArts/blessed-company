# Code notes (round 0, Dragoon)

Everything below was done in the project checkout; nothing is committed. Files from `run/baseline.txt` (the director's uncommitted work) that I touched got small additive edits only: `src/game/heroMotion.ts`, `src/game/unitView.ts`.

## Data (`data/*.csv`, then `npm run data`)
- `ClassData.csv`: `Dragoon` row exactly as the design sheet.
- `AbilityData.csv`: `DragonDive` row exactly as the design sheet.
- `AbilityEffectData.csv`: `DragonDive_1` (FarthestEnemy, 2.5) and `DragonDive_2` (AreaAroundDiveTarget, 1.0, radius 200 in Duration).
- `StatDef.csv`: added `Dragoon` to the allowed classes of CritChance, CritFactor and Lifesteal (design sheet "Growth" item; her AllowedStats list them).

## Rules (`src/core/`, no Phaser)
- `lance.ts` (new): pure geometry. `thrustFrame`, `pierceVictim` (nearest enemy past the target, within `length` along and `width/2` across the thrust line), `farthestFrom`.
- `combatSim.ts`:
  - Config: `piercing {fraction 0.35, length 250, width 100}` (fraction from the GDD; length and width are DRAFT, not in the GDD) and `diveSeconds 1.0`. They are in `defaultCombatConfig()` so `npm run fight` and tests see them (other passives are set in `runManager.combatConfig`; these only affect a Dragoon).
  - Piercing Reach: `launchAuto` calls `piercingHit` for passive `PiercingReach`; the second hit is tagged `DamageTag.Pierce` (also skips card on-hit effects) and is logged as a note line.
  - Dragon Dive: `castAbility` sees a first effect with selector `FarthestEnemy` and starts a leap (`startDive`, `advanceDive`, `landDive`). Cooldown starts at take-off; effects land after `diveSeconds`. She is `airborne` meanwhile: `foes()` drops her so enemies retarget, `dealDamage` returns 0 for her, `separate()` ignores her (otherwise she shoved enemies aside along her flight path), and `step()` skips her movement and attacks.
  - New selectors in `effectTargets`, placed before the `Range` x `abilityReachMult` filter: `FarthestEnemy` (landing re-reads the target stored at take-off) and `AreaAroundDiveTarget` (centred on the stored dive target or where it fell, radius from Duration, leaves out the dive target). `AreaAroundTarget` is unchanged.
  - No enemy: `castAbility` finds no target for the first effect and returns false, so there is no cast and the cooldown stays ready (auto, hand cast and force cast).
  - Target dies in the air: she still lands at where it fell; DragonDive_1 hits nothing, DragonDive_2 hits the others near that spot.
  - `resetTransientState` clears the dive state.
- `eventBus.ts`: `DamageTag.Pierce`, new `DiveFx` event (`leap`, `land`) for the view. `AbilityCast` for the dive is raised at landing without x/y/radius (they would make the view draw an Arcane Bloom).
- `castTimes.ts`: `Dragoon` Lance Thrust windup 0.2 s (DRAFT).
- `roster.ts`, `heroSheet.ts`: Dragoon in `kAllHeroes`, `kHeroOrder`; not in `kLockedHeroes`. Skill names and text for `LanceThrust`, `PiercingReach`, `DragonDive` are the design sheet's text (they contain the numbers 35%, 250%, 100%, which the file's own comment says to avoid; they match the GDD).
- `runManager.ts`: `['DragonDive', 'Dragoon']` in `kTuneAbilityOwners`.
- `essenceConfig.ts`: Dragoon in the crit stat class list.
- Not done (design sheet says not designed yet): promotion branches (`promotion.ts`), cards (`cards.ts`), gear rows (`GearData.csv`).

## Scenes and menus
- `src/game/heroMotion.ts`: Dragoon in `kHeroSpriteClasses` and `kHeroKoClasses`; `kHeroMotion.diveArcUu` (leap arc height).
- `src/game/BootScene.ts`: face list includes Dragoon; `kDiveStrips` loaded with the other strips and set to NEAREST filtering.
- `src/game/executeFxAssets.ts`: `kDiveStrips` with the line from `vfx-strips.md`: `s('dragoon_dive_impact', 106, 120, 6, 53.0, 60.0)`, and `kDiveStripByKey`.
- `src/game/unitView.ts`: the hero arcs over the field while `airborne`; `DiveFx` `land` plays the 6-frame impact burst at the dive target's spot over 0.5 s of sim time (`drawDive`). No strip for the Lance Thrust or Piercing Reach (audit: no need).
- `src/game/hud.ts` (testing menu rows, sizes), `src/game/draw.ts` (class colour), `src/ui/temple.ts` (sprite height 72, tint).

## Tests
- New `src/core/units/dragoon.test.ts`: data rows, Piercing Reach geometry and in a fight (hits the enemy behind for 35%, not beside, in front or behind her; nothing when none behind; still works when the thrust kills the target; only the Dragoon), dive target choice (farthest), damage values (250% / 100%, once each, nothing outside 200), 1 s leap, 10 s cooldown, untargetable window, no cast without an enemy, target dying mid-leap, threat from the dive.
- Existing tests changed, only where they count or list heroes:
  - `src/core/heroSheet.test.ts`: hero list now has Dragoon last; owned list gains Dragoon.
  - `src/core/run.test.ts` (`roster_defaults_and_ownership`): owned heroes gain Dragoon; count 4 to 5.
  - `src/core/runManager.test.ts` (temple roster line): `Dragoon:10` appended.
  - `src/core/statResolver.test.ts`: ClassData has 7 rows, not 6.

## Commands run (all passed)
`npm run data`, `npm run test:fast` (794 passed), `npm test` (828 passed, 2 skipped), `npm run lint`, `npm run build`, and the fight command; log in `fight.txt` (WIN, party alive 4; shows Lance Thrust, "Piercing Reach" lines and "leaps at Brute#6" at 10.00 s, "casts DragonDive" and the 33.8 ability hit at 11.00 s).
