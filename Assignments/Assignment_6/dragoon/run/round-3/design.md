# Dragoon hero design sheet (round 3)

All numbers are DRAFT. Nothing here is built yet.

## Identity (from `docs/gdd.md`)
- **Name:** Dragoon
- **Role:** Melee DPS. A female melee damage hero in light plate armor who fights with a lance. She reaches the back row.
- **Passive, Piercing Reach:** each lance thrust also hits one enemy directly behind the target for 35% damage.
- **Active, Dragon Dive:** leaps to the farthest enemy, landing for 250% damage on it and 100% on enemies close by; cannot be targeted while in the air (10 s cooldown). The leap takes 1 s. It generates threat as normal damage does. With no enemy to reach it is not cast.
- **Basic attack, Lance Thrust:** a single melee strike with slightly longer reach than the other melee heroes. Piercing Reach adds the second hit.
- **Look:** steel-blue light plate, a deep blue accent, a long lance; not heavy full armour.

## `data/ClassData.csv` row (new, DRAFT)
New ids: `Dragoon`, `LanceThrust`, `DragonDive`, `PiercingReach`.

```
Name,RoleTag,BaseHP,BaseDamage,BaseAttackPerSec,BaseDefensePct,BaseThreat,AutoActionId,AbilityId,AllowedStats,AllowedTargetTypes,AllowedTriggerModes,ThreatMultiplier,MoveSpeed,AttackRange,PreferredDistMin,PreferredDistMax,RetreatDistance,SmiteThreshold,ExtraAbilityIds,PassiveId
Dragoon,MeleeDPS,130,15,1.0,15,1.0,LanceThrust,DragonDive,Damage|AttackSpeed|Health|DefensePct|HealthRegen|CooldownReduction|CritChance|CritFactor|Lifesteal,Closest|Weakest|Strongest|HealerFirst|ArcherFirst,OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow,1.0,340,180,0,180,0,-1,,PiercingReach
```

| Value | Dragoon (DRAFT) | Compared with |
|---|---|---|
| BaseHP | 130 | Assassin 80; Barbarian 220, Warrior 250 |
| BaseDefensePct | 15 | Assassin 0; Barbarian 25, Warrior 40 |
| BaseDamage x BaseAttackPerSec | 15 x 1.0 = 15 per second, before Piercing Reach | Warrior 6, Barbarian 9, Assassin 19.6 |
| MoveSpeed | 340 | Barbarian 300, Assassin 380 |
| AttackRange | 180 | other melee heroes 150 |

## `data/AbilityData.csv` row (new, DRAFT)
```
Name,Cooldown,EffectIds,AllowedTriggerModes,ThreatMultiplier,Notes
DragonDive,10,DragonDive_1|DragonDive_2,OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow,1,DRAFT: Dragoon active (docs/gdd.md); 1 s leap; untargetable in the air; not cast with no enemy to reach
```
`LanceThrust` is an auto action and `PiercingReach` a passive set in the combat config, like `FastMelee` and `Flanker`; neither gets an AbilityData row.

## `data/AbilityEffectData.csv` rows (new, DRAFT)
```
Name,AbilityId,Order,EffectType,TargetSelector,Stat,Value,Duration,Notes
DragonDive_1,DragonDive,0,Damage,FarthestEnemy,,2.5,0,DRAFT: 250% of Damage on the farthest enemy; FarthestEnemy is a new selector
DragonDive_2,DragonDive,1,Damage,AreaAroundDiveTarget,,1.0,200,DRAFT: 100% of Damage on the other enemies close by the dive target; AreaAroundDiveTarget is a new selector; Duration column = radius
```
The radius of 200 is not in the GDD and is a draft. The enemy hit by `DragonDive_1` is not hit again by `DragonDive_2`.

## Player-facing skill text (DRAFT)
- **Lance Thrust:** She thrusts her lance, reaching slightly farther than the other melee heroes.
- **Piercing Reach:** Each lance thrust also hits one enemy directly behind the target for 35% damage.
- **Dragon Dive:** She leaps to the farthest enemy and lands for 250% damage on it and 100% on enemies close by. She cannot be targeted while in the air. The dive draws enemy attention as her other damage does.

## Code to add
None of these mechanics is claimed to work today.

1. **Piercing Reach** (`src/core/combatSim.ts`, `src/core/runManager.ts`): on each Lance Thrust, find one enemy directly behind the target along the line from her to it, and deal 35% damage. Add config values for the fraction and for the length and width of that line (both DRAFT, not in the GDD). The `piercing_bolt` card code picks a nearby enemy and does not check direction.
2. **Dragon Dive** (`src/core/combatSim.ts`): the two new selectors below; a 1 s leap that moves her to the target and applies both hits on landing; excluding the primary enemy from the area hit; no cast when there is no enemy; handling a target that dies during the leap (draft: land where it fell); she does not auto attack in the air.
   - Both selectors go in `effectTargets` before the generic reach filter (`Range` x `abilityReachMult`), so neither is limited by `AttackRange`: the dive can reach any living enemy on the field.
   - `FarthestEnemy` (new): the living enemy farthest from her. She keeps it as the dive target for both effect rows.
   - `AreaAroundDiveTarget` (new): centred on that stored dive target (or where it fell), not on her auto attack target (`u.target`) and not recomputed after she moves. It reads the radius from the row's `Duration` column (200; `areaRadius` if 0 or less) and leaves out the dive target itself.
   - `AreaAroundTarget` is not changed, so `Fireball_1` behaves as before.
3. **Untargetable in the air** (`src/core/combatSim.ts`): enemies drop her as a target for the leap and attacks cannot land on her.
4. **Auto use and tuning** (`src/core/combatSim.ts`, `src/core/runManager.ts`, `src/core/castTimes.ts`): default trigger when ready, a `LanceThrust` swing time, and a `DragonDive` entry in `kTuneAbilityOwners`.
5. **Roster and sheet** (`src/core/roster.ts`, `src/core/heroSheet.ts`): add Dragoon to `kAllHeroes` and `kHeroOrder`, and names and text for the three skills.
6. **Growth** (`src/core/essenceConfig.ts`, `data/StatDef.csv`, `src/core/promotion.ts`, `src/core/cards.ts`, `data/GearData.csv`): crit and Lifesteal eligibility; promotions, cards and gear are not designed yet.
7. **Scenes and menus** (`src/game/BootScene.ts`, `src/game/heroMotion.ts`, `src/game/hud.ts`, `src/ui/temple.ts`): load the sprite and KO pose (`kHeroSpriteClasses`, `kHeroKoClasses`), add the leap motion, the debug tuning entries, sprite height and class colour.
8. **Assets** (`public/assets/heroes/`): `dragoon_sprite.png`, `dragoon_ko.png`, portrait and large illustration.
9. **Tests** (`src/core/*.test.ts`): Piercing Reach geometry, dive targeting, untargetable window, no cast without an enemy.
