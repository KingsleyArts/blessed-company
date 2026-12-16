# Rules spec 04: the data tables

Scope: every file in `data/*.csv` on branch `beta`, how it reaches the game, who reads it, and the tunable numbers that are still in code. Values are the ones in the repository on the day this was written (Dec 16).

Conventions used by every table:

- A list inside one cell is separated by `|` (for example `Grunt|Grunt|Archer`).
- `-1` in a number column means "to be decided" (TBD). The game treats it as "no value".
- `Notes` columns are for people. No game code reads them.
- Ids (`Name`, `Id`, `Key`) are stable. Saves store them, so do not rename one.

---

## 1. How a CSV reaches the game

### 1.1 The build step (`npm run data`)

`npm run data` runs `scripts/csv-to-ts.ts`. Every other npm script (`dev`, `test`, `build`) runs it first.

For each `data/<Name>.csv` it writes `src/data/generated/<Name>.ts` with two exports:

| Export | What it is | Who uses it |
|---|---|---|
| `<Name>` | The rows as an array of records, one per CSV row, keyed by the header. Parsed with a proper CSV parser (`src/core/csv.ts`: quotes, escaped quotes, CRLF). Each cell is typed by its look: `true`/`false` become booleans, plain decimal numbers become numbers, everything else stays text. `|` lists stay as one text cell; the reader splits them. | Key/value sheets and the roster tables |
| `<Name>Csv` | The raw file text, unchanged. | The four combat tables, which have their own reader (below) |

It also writes `src/data/generated/index.ts`, which re-exports everything. The folder is gitignored; it is never edited by hand.

There is no other step. Nothing in `scripts/` validates the tables; a wrong id fails silently at run time (a missing ability is simply never cast). The other scripts (`fight.ts`, `soak.ts`, `abCasters.ts`, `brute-blow.ts`, `gear-sheet.ts`) are tools that read the generated modules; `copy-assets.ts` is unrelated to data.

### 1.2 Two readers, with different rules

| Reader | Tables | Rules a port must copy |
|---|---|---|
| Combat reader (`src/core/combatData.ts`, `src/core/classData.ts`) | `ClassData`, `EnemyData`, `AbilityData`, `AbilityEffectData` (raw text) | Splits each line on every comma with **no quote handling**. So no cell may contain a comma except the last column (`Notes`), where the extra cells are ignored. Lines that are empty or start with `#` are skipped. Columns are found by header name, so order does not matter. A number cell is read as a 32-bit float from its numeric prefix; a row with a number cell that has no numeric prefix is **dropped whole**. A missing column keeps its default. Unknown enum text falls back to the first value (role `Tank`/`Melee`, trigger `OnCooldown`, target `Closest`, effect type `Damage`). Booleans are true for `true`, `True` or `1`. All four tables must be non-empty or the load fails. |
| Record reader (the generated `<Name>` arrays) | All other tables | Proper CSV, so quoted cells with commas are fine. Each reader looks a value up by `Key` (or maps rows) and uses a **fallback value in code** when the row is missing or not a number. |

Loading the combat tables: `loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv)` in `src/core/combatData.ts`, called from `src/game/RunScene.ts` and the scripts. It gives a `CombatData` object with `findClassRow`, `findEnemy`, `findAbility`, `findEffect`.

### 1.3 Fallbacks that differ from the sheet

When the sheet has the row, the sheet wins. These two code fallbacks are stale, so a port should take the sheet value, not the fallback:

| Key | Sheet | Code fallback | Where |
|---|---|---|---|
| `PlacementData.TerrainRoomChance` | 0 | 0.6 | `src/core/placement.ts:28` |
| `GearProgressionData.SigilRoomsPerRank` | 40 | 20 | `src/core/sigils.ts:47` |

### 1.4 The roster workbook

`art/roster/roster.xlsx` is the source of truth for the 20 characters and the five basic class kits. `tools/roster/roster_workbook.py import` validates the workbook and rewrites the CSV rows it owns (all files or none; running it twice gives identical files). **Edit the workbook, then import, then `npm run data`. Do not edit these rows in the CSV.**

| CSV | What the workbook owns | Workbook sheet(s) |
|---|---|---|
| `CharacterData.csv` | The whole file | Roster + Recruitment |
| `BasicClassData.csv` | The whole file | Basic Classes |
| `PassiveData.csv` | The whole file | Class Passives + Personal Passives |
| `SkillText.csv` | The whole file | Basic Attacks + Active Abilities |
| `ProgressionData.csv` | The whole file | Progression |
| `TutorialData.csv` | The whole file | Tutorial |
| `ClassData.csv` | Only rows whose `Name` starts with `Basic` (5 rows). The 7 older hero rows are kept as they are. | Basic Classes |
| `AbilityData.csv` | Only the 5 active abilities of the basic classes (`ShieldBrace`, `SoothingWave`, `ManaBurst`, `PinningShot`, `Backstab`) | Active Abilities |
| `AbilityEffectData.csv` | Every effect row whose `AbilityId` is a basic attack, an active ability, or a passive from the workbook (35 rows, `Notes` = "roster workbook") | Basic Attacks, Active Abilities, Class Passives, Personal Passives |

Details of the import that matter for a port:

- An effect row is named `<OwnerId>_<n>` with `Order` = n - 1. Abilities and passives have up to two effects; basic attacks have one.
- A basic class row always gets `AllowedTriggerModes` = `OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow` and an empty `ExtraAbilityIds`.
- The workbook also holds columns that never reach a CSV (Age, Personality, DesignSheet, Asset Registry).

Hand-edited CSVs (not from the workbook): `BuffData`, `EconomyData`, `EnemyData`, `EnemyScalingData`, `GearData`, `GearProgressionData`, `PlacementData`, `SigilData`, `StatDef`, and the non-basic rows of `ClassData`, `AbilityData`, `AbilityEffectData`.

### 1.5 `data/narrative/`

Meant for text lines and prompts. It is **empty** (only a `.gitkeep`). All player-facing text is either in the CSVs above (`Text`, `Name`, tutorial tips) or in code (`src/core/cards.ts`, `src/core/uiText.ts`, `src/core/helpTips.ts`, `src/core/heroSheet.ts`, `src/core/vows.ts`, `src/core/promotion.ts`).

---

## 2. Summary of the 18 tables

| File | Rows | Shape | Read by (`src/core`) | From workbook |
|---|---|---|---|---|
| `AbilityData.csv` | 22 | one row per ability | `combatData.ts` `parseAbilityDataCsv` | 5 rows |
| `AbilityEffectData.csv` | 61 | one row per effect | `combatData.ts` `parseAbilityEffectCsv` | 35 rows |
| `BasicClassData.csv` | 5 | one row per basic class | `characters.ts` `kBasicClasses` | all |
| `BuffData.csv` | 12 | one row per group buff | `buffs.ts` `kBuffPool` | no |
| `CharacterData.csv` | 20 | one row per character | `characters.ts` `kCharacters` | all |
| `ClassData.csv` | 12 | one row per class | `combatData.ts` `parseClassRowsFull` (numbers via `classData.ts` `parseClassDataCsv`) | 5 rows |
| `EconomyData.csv` | 30 | key/value | `economyData.ts` `econNum` / `econList` | no |
| `EnemyData.csv` | 7 | one row per enemy type | `combatData.ts` `parseEnemyDataCsv` | no |
| `EnemyScalingData.csv` | 1 | key/value | `combatSim.ts` `kEnemyFloorGrowth` | no |
| `GearData.csv` | 12 | one row per gear piece | **nothing** (see 3.10) | no |
| `GearProgressionData.csv` | 18 | key/value | `gearUpgrade.ts` `val`, `sigils.ts` `val` | no |
| `PassiveData.csv` | 25 | one row per passive | `characters.ts` `kPassives` | all |
| `PlacementData.csv` | 26 | key/value | `placement.ts` `kPlacement`, `hexGrid.ts` `hexVal` | no |
| `ProgressionData.csv` | 17 | key/value | `progression.ts` `loadProgression` | all |
| `SigilData.csv` | 10 | one row per sigil | `sigils.ts` `kSigils` | no |
| `SkillText.csv` | 10 | one row per skill text | `characters.ts` `kSkillTexts` | all |
| `StatDef.csv` | 31 | one row per stat | **tests only** (see 3.17) | no |
| `TutorialData.csv` | 8 | one row per Training room | `progression.ts` `kTutorialRooms`, `kTraining2Rooms` | all |

### Rows flagged DRAFT / PLACEHOLDER / OPEN

Counted by the word appearing anywhere in the row. A row with both words is counted in both columns; "Any" counts it once.

| File | Rows | DRAFT | PLACEHOLDER | OPEN | Any | Other flags |
|---|---|---|---|---|---|---|
| `AbilityData.csv` | 22 | 3 | 13 | 0 | 15 | 3 rows marked UNUSED (`Rage`, `SummonSpirit`, `Fireball`) |
| `AbilityEffectData.csv` | 61 | 4 | 12 | 0 | 16 | 1 row UNUSED (`SummonSpirit_1`); the 35 workbook rows carry no flag but the workbook says all its combat numbers are draft |
| `BasicClassData.csv` | 5 | 0 | 0 | 0 | 0 | no Notes column |
| `BuffData.csv` | 12 | 0 | 1 | 0 | 1 | the one note says all the numbers are placeholders |
| `CharacterData.csv` | 20 | 0 | 0 | 0 | 0 | no Notes column |
| `ClassData.csv` | 12 | 0 | 0 | 0 | 0 | no Notes column |
| `EconomyData.csv` | 30 | 11 | 7 | 0 | 18 | |
| `EnemyData.csv` | 7 | 1 | 6 (7 counting the `PLACEHOLDER_...` ids) | 0 | 7 | 6 rows say numbers are INVENTED |
| `EnemyScalingData.csv` | 1 | 0 | 0 | 0 | 0 | |
| `GearData.csv` | 12 | 0 | 12 | 0 | 12 | all 12 are stubs |
| `GearProgressionData.csv` | 18 | 6 | 0 | 1 | 6 | OPEN: `SigilEliteChance` ("draft open question") |
| `PassiveData.csv` | 25 | 0 | 0 | 0 | 0 | no Notes column |
| `PlacementData.csv` | 26 | 15 | 5 | 0 | 20 | |
| `ProgressionData.csv` | 17 | 1 | 0 | 0 | 1 | `FourthSlotFloor` |
| `SigilData.csv` | 10 | 10 | 0 | 0 | 10 | |
| `SkillText.csv` | 10 | 0 | 0 | 0 | 0 | no Notes column |
| `StatDef.csv` | 31 | 0 | 12 | 0 | 12 | 14 more rows are "Stretch; all numbers TBD" |
| `TutorialData.csv` | 8 | 0 | 0 | 0 | 0 | |
| **Total** | **327** | **51** | **68** | **1** | **118** | |

---

## 3. The tables one by one

### 3.1 `ClassData.csv`: hero classes

Purpose: the base stats, movement and kit ids of every class a party unit can be. A roster character ("ftr_01") has no row of its own: `CombatData.findClassRow(id)` copies the row of its basic class, renames it to the character id and adds the character's personal passive.

Row ids (12): `Warrior`, `Priest`, `Assassin`, `Barbarian`, `Summoner`, `Mage`, `Dragoon` (the older heroes), `BasicFighter`, `BasicHealer`, `BasicCaster`, `BasicArcher`, `BasicRogue` (the live roster's classes, from the workbook).

| Column | Type | Meaning |
|---|---|---|
| `Name` | text id | Class id. |
| `RoleTag` | enum | `Tank`, `Healer`, `MeleeDPS`, `RangedDPS`, `Support`. Drives targeting and behaviour (who is frontline, who is the healer). |
| `BaseHP` | number | Base max health. |
| `BaseDamage` | number | Base damage per hit. |
| `BaseAttackPerSec` | number | Base attacks per second. |
| `BaseDefensePct` | number | Base defense, in percent of damage removed. |
| `BaseThreat` | number | Starting value of the Threat stat (all rows 1). |
| `AutoActionId` | text id | The basic attack's id. Used to find a `Heal` effect row with the same `AbilityId` (the healer's heal scale: `HealOrSmite`, `HealerMend`), to detect the Summoner's `SpiritBolt`, and as the `SkillText` id for display. |
| `AbilityId` | text id | The active ability (an `AbilityData` row). Empty for the Warrior. |
| `AllowedStats` | list | Stats this class may gain from Essence stat ranks and hero levels (names from `StatDef`). |
| `AllowedTargetTypes` | list of enum | Target rules the player may choose: `Closest`, `Weakest`, `Strongest`, `HealerFirst`, `ArcherFirst`. Empty for the tanks (they follow threat). A unit starts on `Closest`. |
| `AllowedTriggerModes` | list of enum | Ability trigger modes the player may choose: `OnCooldown`, `SaveForBossOrElite`, `PackIsLarge`, `AllyIsLow`. Same list on every row. |
| `ThreatMultiplier` | number | Hidden factor on threat from damage (threat = damage x Threat stat x this). All rows 1. |
| `MoveSpeed` | number | World units per second. |
| `AttackRange` | number | Reach in world units. In the live game (hex movement on) reach is in whole hexes from `BasicClassData.HexReach` / `PlacementData.HexReach*` instead. |
| `PreferredDistMin`, `PreferredDistMax` | number | The distance band a ranged unit tries to keep from its target (world units; free-movement mode). |
| `RetreatDistance` | number | A ranged unit backs away when an enemy is closer than this (0 = never). |
| `SmiteThreshold` | number | Healers only: the healer attacks instead of healing when every ally is above this share of health. `-1` = not a healer. Priest and BasicHealer 0.6. |
| `ExtraAbilityIds` | list | Further abilities. Empty on every row today. |
| `PassiveId` | text id | The class passive. For the older heroes it names a rule in code (`Cleave`, `Mercy`, `Flanker`, `PrimalFury`, `StandingSpirit`, `ArcaneMomentum`, `PiercingReach`); for basic classes it is a `PassiveData` row. |

No `Notes` column. The file must not gain a quoted cell with a comma (combat reader).

### 3.2 `BasicClassData.csv`: extra facts for the five basic classes

Purpose: display name, hex reach and attack timing of the basic classes. `src/core/castTimes.ts` copies the timings into the combat config; `characters.ts` exposes `basicClassById`, `basicClassLabel`, `kBasicClassIds`.

Row ids (5): `BasicFighter`, `BasicHealer`, `BasicCaster`, `BasicArcher`, `BasicRogue`.

| Column | Type | Meaning | Values (Fighter / Healer / Caster / Archer / Rogue) |
|---|---|---|---|
| `Class` | text id | A `ClassData` row. | |
| `DisplayName` | text | Name shown to the player. | Fighter / Healer / Caster / Archer / Rogue |
| `HexReach` | whole number | Attack reach in hexes. | 1 / 3 / 3 / 3 / 1 |
| `AutoCastTime` | seconds | Cast time of a caster's basic attack (0 = it swings on the attack timer instead). | 0 / 1.5 / 2 / 0 / 0 |
| `AutoWindup` | seconds | Windup of a swing before it lands (0 = none). | 0.3 / 0 / 0 / 0.3 / 0.15 |
| `Projectile` | boolean | The basic attack flies to the target and lands on arrival. | false / true / true / true / false |

### 3.3 `CharacterData.csv`: the 20 characters

Purpose: who the characters are, their class, personal passive and recruitment facts. Helpers: `kCharacters`, `characterById`, `kStarterIds`, `kDefaultCompanyParty`, `characterClass`, `pronounOf` (`characters.ts`); recruitment in `roster.ts`.

Row ids (20), in `Order`: `ftr_01` Bram, `ftr_02` Kestra, `ftr_03` Maren, `ftr_04` Tamsin, `hlr_01` Elowen, `hlr_02` Nerys, `hlr_03` Solenne, `hlr_04` Oren, `cst_01` Liriel, `cst_02` Wren, `cst_03` Zahra, `cst_04` Ilan, `arc_01` Fenna, `arc_02` Celeste, `arc_03` Kaya, `arc_04` Rook, `rog_01` Nadira, `rog_02` Lark, `rog_03` Vesper, `rog_04` Jory.

| Column | Type | Meaning |
|---|---|---|
| `Id` | text id | Character id; also the unit name in combat and the key in saves. |
| `Name` | text | Display name. |
| `Gender` | `Female` / `Male` | Hidden tag used only to pick pronouns in skill text. |
| `Class` | text id | A basic class (`ClassData` row). |
| `Starter` | boolean | One of the five the company owns without recruiting (`_01` of each class). |
| `PersonalPassiveId` | text id | A `PassiveData` row with `Kind` = Personal. |
| `UnlockFloor` | whole number | The recruit can be offered once the company's best floor is past this (0 = from the start). All rows 0 today. |
| `Weight` | number | Relative chance in a standard recruitment offer. All rows 1 today. |
| `DefaultParty` | boolean | In the party on a new save (`ftr_01`, `hlr_01`, `cst_01`). |
| `Order` | whole number | Display and sort order. |

### 3.4 `PassiveData.csv`: passives of the roster

Purpose: WHEN a passive fires. WHAT it does is in `AbilityEffectData` rows whose `AbilityId` equals the passive `Id`, in `Order`. Helper: `passiveById` (`characters.ts`); the sim collects the effect rows itself.

Row ids (25). Class passives (5): `ShieldWall`, `LingeringRemedy`, `Overcharge`, `SteadyAim`, `Momentum`. Personal passives (20): `ShieldForTheCompany`, `Riposte`, `BrawlersBlood`, `BarFight`, `GentleTonic`, `Triage`, `LastPrayer`, `PreciseIncision`, `EagerSpark`, `ProdigysProof`, `Foretold`, `LeastEffort`, `HuntersRush`, `RallyingPresence`, `PatientShot`, `Ricochet`, `Ambush`, `SnackBreak`, `DisarmingSmile`, `RooftopRoll`.

| Column | Type | Meaning |
|---|---|---|
| `Id` | text id | Passive id. |
| `Name` | text | Display name. |
| `Kind` | `Class` / `Personal` | Whose it is. |
| `Owner` | text id | A basic class id (Class) or a character id (Personal). |
| `Trigger` | enum | See below. Unknown text falls back to `FightStart`. |
| `TriggerValue` | number | Meaning depends on the trigger. |
| `InternalCooldown` | seconds | Least time between two firings (0 = none; 999 = once per fight). |
| `Text` | text | Player-facing description. The numbers in it are written by hand and must be kept in step with the effect rows. |

Triggers (from the workbook's own documentation):

| Trigger | Fires | `TriggerValue` |
|---|---|---|
| `FightStart` | When a fight starts, after placement. | unused |
| `EveryNthAttack` | Every Nth basic attack that lands on an enemy. | N |
| `OnHitTaken` | When an enemy damages this hero. The trigger unit is the attacker (a Damage effect needs it within reach). | unused |
| `OnceBelowHealth` | Once per fight, when this hero drops below a share of max health. (No row uses it today.) | the share |
| `WhileBelowHealth` | Kept applied while below a share of max health. Its effects have a short duration and refresh; they never stack. | the share |
| `AllyBelowHealth` | When another hero drops below a share of max health. The trigger unit is that ally. | the share |
| `OnKill` | When this hero lands the killing blow. | unused |
| `OnAbilityCast` | When this hero casts its active ability. | unused |
| `OnAllyFall` | When another hero falls. | unused |
| `OnHealGiven` | When this hero heals an ally. The trigger unit is the healed ally. | unused |
| `Periodic` | Every N seconds of fight time. | N |
| `Aura` | Kept applied while its first effect finds a target; checked every N seconds (0.25 when 0). Effects have a short duration (0.5 s) so they lapse soon after the condition ends. | check interval |

### 3.5 `SkillText.csv`: names and descriptions of basic-class attacks and abilities

Purpose: display only. Helper: `skillTextById` (`characters.ts`). The older heroes' skill text is in code (`src/core/heroSheet.ts`).

Row ids (10): attacks `FighterSlash`, `HealerMend`, `SparkBolt`, `ArrowShot`, `TwinDaggers`; abilities `ShieldBrace`, `SoothingWave`, `ManaBurst`, `PinningShot`, `Backstab` (shown as "Shadowstep").

| Column | Type | Meaning |
|---|---|---|
| `Id` | text id | Matches `ClassData.AutoActionId` or `AbilityId`. |
| `Name` | text | Display name. |
| `Text` | text | Description. Numbers are hand-written. |
| `Kind` | `attack` / `ability` | Which slot it describes. |
| `Owner` | text id | The basic class. |

### 3.6 `AbilityData.csv`: abilities

Purpose: cooldown and effect list of every ability (hero actives, enemy abilities, and a few passives of the older heroes that reuse the effect system).

Row ids (22): `Taunt`, `GroupHeal`, `Execute`, `Rage` (unused), `PrimalFury` (passive), `ArcaneBloom`, `SummonSpirit` (unused), `Fireball` (unused), `Cleave` (Warrior passive Steel Arc), `GreaterSpirit`, `Bloodrush`, `BruteTaunt`, `ShamanHeal`, `CrushingBlow`, `CrushingStrike`, `SweepingCleave`, `DragonDive`, `ShieldBrace`, `SoothingWave`, `ManaBurst`, `PinningShot`, `Backstab`.

| Column | Type | Meaning |
|---|---|---|
| `Name` | text id | Ability id. |
| `Cooldown` | seconds | Time between casts. 0 for rows that are never cast on a cooldown (`PrimalFury`, `ShamanHeal`). |
| `EffectIds` | list | `AbilityEffectData` row names, applied in this order. |
| `AllowedTriggerModes` | list of enum | Trigger modes the ability accepts. Hero abilities list all four; enemy abilities only `OnCooldown`. The notes call this list a placeholder. |
| `ThreatMultiplier` | number | Multiplies the damage-based threat of this ability's Damage effects. 1 everywhere except `Bloodrush` (3). A missing column means 1. |
| `Notes` | text | Not read. |

Cooldowns today: Taunt 8, GroupHeal 18, Execute 10, Rage 16, ArcaneBloom 9, SummonSpirit 15, Fireball 9, Cleave 3, GreaterSpirit 30, Bloodrush 8, BruteTaunt 12, CrushingBlow 12, CrushingStrike 14, SweepingCleave 11, DragonDive 10, ShieldBrace 12, SoothingWave 12, ManaBurst 10, PinningShot 9, Backstab 8.

Cast times, windups and recovery are **not** in this table; they are in code (section 4.3).

### 3.7 `AbilityEffectData.csv`: effects

Purpose: what an ability, basic attack or passive does, one row per effect. Found two ways: by name through `AbilityData.EffectIds` (abilities), or by `AbilityId` sorted by `Order` (passives, and the healers' basic-attack heal).

Row ids (61):

- Older heroes and enemies (26): `Taunt_3`, `Taunt_1`, `Taunt_2`, `GroupHeal_1`, `Execute_1`, `Rage_1`..`Rage_4`, `PrimalFury_1`, `PrimalFury_2`, `ArcaneBloom_1`, `SummonSpirit_1`, `Fireball_1`, `GreaterSpirit_1`, `Cleave_1`, `Cleave_2`, `BruteTaunt_1`, `ShamanHeal_1`, `Bloodrush_1`, `CrushingBlow_1`, `CrushingStrike_1`, `SweepingCleave_1`, `HealOrSmite_1`, `DragonDive_1`, `DragonDive_2`.
- Basic attacks (1): `HealerMend_1`.
- Basic class actives (8): `ShieldBrace_1`, `SoothingWave_1`, `ManaBurst_1`, `ManaBurst_2`, `PinningShot_1`, `PinningShot_2`, `Backstab_1`, `Backstab_2`.
- Class passives (5): `ShieldWall_1`, `LingeringRemedy_1`, `Overcharge_1`, `SteadyAim_1`, `Momentum_1`.
- Personal passives (21): `ShieldForTheCompany_1`, `Riposte_1`, `BrawlersBlood_1`, `BrawlersBlood_2`, `BarFight_1`, `GentleTonic_1`, `Triage_1`, `LastPrayer_1`, `PreciseIncision_1`, `EagerSpark_1`, `ProdigysProof_1`, `Foretold_1`, `LeastEffort_1`, `HuntersRush_1`, `RallyingPresence_1`, `PatientShot_1`, `Ricochet_1`, `Ambush_1`, `SnackBreak_1`, `DisarmingSmile_1`, `RooftopRoll_1`.

| Column | Type | Meaning |
|---|---|---|
| `Name` | text id | Effect id, `<AbilityId>_<n>`. |
| `AbilityId` | text id | The ability, basic attack or passive it belongs to. |
| `Order` | whole number | Order inside a passive (0 first). For abilities the order is the `EffectIds` list, not this column (see `Taunt`: listed `Taunt_3|Taunt_1|Taunt_2`). |
| `EffectType` | enum | See below. |
| `TargetSelector` | text | See below. Free text to the reader; the sim knows the listed names. |
| `Stat` | text | For `ApplyModifier`: the stat changed. For `SpawnSummon`: `Greater` for the greater spirit. Otherwise empty. |
| `Value` | number | Strength; meaning depends on the type. `-1` = TBD. |
| `Duration` | number | **Overloaded.** Seconds for timed effects; the area **radius in world units** for area selectors and `ThreatBurst`; a **health share** for `AllAlliesIfOneLow` (0.7 = wait until an ally is below 70%); a **reach in hexes** for `LeapTarget`. |
| `Notes` | text | Not read. |

Effect types:

| `EffectType` | What `Value` means |
|---|---|
| `Damage` | x the caster's Damage to each target. |
| `Heal` | x the base heal (8, in code) to each target. |
| `AddThreat` | Raise the caster on each target's threat table to that enemy's current highest threat plus `Value`. |
| `ApplyModifier` | `Stat` + `Value` as a fraction (0.2 = +20%, negative lowers) for `Duration` seconds. A new cast replaces the same source's buff on that stat. `DamageTakenReduction` and `Lifesteal` are flat fractions. `Taunt` forces targets to attack the caster (`Value` unused). `ThreatMult` multiplies damage threat by `Value`. |
| `SpawnSummon` | Summon a spirit for `Duration` seconds. |
| `Rush` | Charge the rush target and hit for x Damage. |
| `ThreatBurst` | Each enemy in the radius gains `Value` x Damage x Threat stat as threat; no damage. |
| `Shield` | A shield worth `Value` x the target's max health for `Duration` seconds. Does not stack with a bigger one. |
| `ReduceCooldown` | The active ability comes `Value` seconds closer (99 = ready now). |
| `Slow` | Targets move and attack `Value` slower for `Duration` seconds (half on a boss; the stronger slow is kept). |
| `Leap` | The hero steps at once to a free hex beside the first target and makes it the attack target. |

Target selectors in use: `Self`, `SelfIfEnemyInRange`, `SelfIfNoEnemyAdjacent`, `SelfIfNoAllyAdjacent`, `AllAllies`, `AllAlliesIfOneLow`, `AdjacentAllies`, `AllEnemies`, `CurrentTarget`, `AttackTarget`, `TriggerUnit`, `WeakestEnemy`, `FarthestEnemy`, `AreaAroundSelf`, `AreaAroundTarget`, `AreaAtPoint`, `AreaAroundDiveTarget`, `RushTarget`, `LeapTarget`. The workbook also allows `LowestAlly` and `ClosestEnemy` (no row uses them). In the live game (hex movement) an area is one hex ring around the centre regardless of the radius number, except where `PlacementData.AbilityHexRadius*` says otherwise.

Stats used in the `Stat` column: `Taunt`, `DamageTakenReduction`, `AttackSpeed`, `Lifesteal`, `ThreatMult`, `Damage`, `Greater`.

### 3.8 `EnemyData.csv`: enemy types

Purpose: base stats and kit of each enemy. Health and Damage are multiplied by `FloorGrowth` per floor (3.9) and by the run's enemy multiplier.

Row ids (7): `Grunt`, `Brute`, `Archer`, `Shaman`, `Champion` (floor 10 boss), `WarBanner` (the Champion's phase 3 banner; never moves or attacks), `Cutthroat` (flanker).

| Column | Type | Meaning |
|---|---|---|
| `Name` | text id | Enemy id. |
| `RoleTag` | enum | `Melee`, `Tank`, `Ranged`, `Healer`. |
| `BaseHP`, `BaseDamage`, `BaseAttackPerSec`, `BaseDefensePct` | number | Floor 1 base stats. |
| `AutoActionId` | text id | Basic attack id. `ShamanHeal` points at a Heal effect (the Shaman heals instead of attacking). The `PLACEHOLDER_...` ids are labels only. |
| `AbilityId` | text id | A cooldown ability (`BruteTaunt` on the Brute). |
| `Taunts` | boolean | The enemy forces the party to target it (Brute). |
| `IsBoss` | boolean | Boss rules apply (Champion): longer windups, half slows and stuns, boss multipliers, vow health. |
| `IsElite` | boolean | Elite flag. False on every row today (an Elite room is a bigger pack, not a special enemy). |
| `MoveSpeed`, `AttackRange`, `PreferredDistMin`, `PreferredDistMax`, `RetreatDistance` | number | As in `ClassData`. `PreferredDistMax` -1 = no upper bound (Shaman). |
| `ExtraAbilityIds` | list | Abilities that replace the enemy's next swing: `CrushingBlow` (Brute), `CrushingStrike|SweepingCleave` (Champion). Used only when the combat config lists them as swing abilities (the live game does). |
| `TargetRule` | text | Empty, or `Backline`: frontline heroes pull this enemy far less (`PlacementData.FlankerFrontlinePull`), so it walks past the tank (Cutthroat). |
| `Notes` | text | Not read. Only the Cutthroat's note is quoted; it works because Notes is last. |

Values today:

| Name | Role | HP | Damage | Attacks/s | Defense % | Move | Range | Ability | Extra |
|---|---|---|---|---|---|---|---|---|---|
| Grunt | Melee | 110 | 8 | 1.0 | 0 | 280 | 150 | | |
| Brute | Tank | 320 | 6 | 0.6 | 10 | 220 | 150 | BruteTaunt | CrushingBlow |
| Archer | Ranged | 100 | 3 | 0.6 | 0 | 240 | 800 | | |
| Shaman | Healer | 180 | 4 | 0.8 | 0 | 240 | 600 | | |
| Champion | Tank, boss | 190 | 2.7 | 0.5 | 10 | 200 | 200 | | CrushingStrike, SweepingCleave |
| WarBanner | Melee | 300 | 0 | 0.1 | 0 | 0 | 0 | | |
| Cutthroat | Melee, Backline | 80 | 9 | 1.2 | 0 | 380 | 150 | | |

### 3.9 `EnemyScalingData.csv` (key/value)

Read by `src/core/combatSim.ts:26` (`kEnemyFloorGrowth`); fallback 1.17.

| Key | Value | Meaning |
|---|---|---|
| `FloorGrowth` | 1.17 | Enemy Health and Damage multiply by this for each floor past the first (floor 10 = 1.17^9, about 4.1x). |

### 3.10 `GearData.csv`: gear pieces (stub, unread)

Purpose: meant to hold gear pieces. **No game code reads it.** A row type and converter exist (`GearDataRow`, `gearDataFromRecord` in `src/core/dataTypes.ts`) but nothing calls them. Live gear is a level per class and slot, driven by `GearProgressionData`.

Row ids (12): `<Class>_Weapon` and `<Class>_Armor` for Warrior, Priest, Assassin, Barbarian, Summoner, Mage. No rows for the Dragoon or the basic classes.

| Column | Type | Meaning | Value on every row |
|---|---|---|---|
| `Name` | text id | Piece id. | |
| `Slot` | `Weapon` / `Armor` | | |
| `Class` | text id | | |
| `Level` | whole number | | 1 |
| `GoldCost` | number | | 50 |
| `StatModifiers` | text | | `PLACEHOLDER` |
| `Notes` | text | | Stub |

### 3.11 `GearProgressionData.csv` (key/value)

Permanent gear levels, sockets and sigils. Read by `src/core/gearUpgrade.ts` (`kDefaultGearUpgrade`, `kDungeonsOpen`) and `src/core/sigils.ts` (`kSocket`), each through a local `val(key, fallback)`.

| Key | Value | Read in | Meaning |
|---|---|---|---|
| `BonusPerLevel` | 0.05 | `gearUpgrade.ts` | Damage (weapon) or Health (armor) added per gear level, as a share of the class base. |
| `LevelsPerDungeon` | 20 | `gearUpgrade.ts` | Each dungeon adds this many levels to the cap; a dungeon only fills its own band. |
| `DungeonsOpen` | 1 | `gearUpgrade.ts` | Dungeons in the build. Gear cap = this x `LevelsPerDungeon`. |
| `SureLevelsPerFloor` | 2 | `gearUpgrade.ts` | An upgrade is sure while the piece is at or below band start + this x floor number. |
| `ChanceDecay` | 0.6 | `gearUpgrade.ts` | Past the sure range, each level over multiplies the chance by this. |
| `MinChance` | 0.05 | `gearUpgrade.ts` | The chance never falls below this until the cap (then 0). |
| `SocketLevelCost` | 4 | `sigils.ts` | Opening a socket takes this many levels off the piece; its cap rises by the same. |
| `SocketsPerPiece` | 1 | `sigils.ts` | Sockets a piece can open before `SecondSocketDungeon`. |
| `SecondSocketDungeon` | 3 | `sigils.ts` | From this dungeon a piece can open a second socket. |
| `SigilRoomsPerRank` | 40 | `sigils.ts` | Rooms cleared while socketed for a sigil to gain a rank. |
| `SigilMaxRank` | 10 | `sigils.ts` | Highest rank; the second effect opens here. |
| `SigilRankGrowth` | 0.05 | `sigils.ts` | Each rank past 1 adds this share of the rank 1 value (rank 10 = +45%). |
| `SigilBossFirstClear` | 1 | `sigils.ts` | Above 0: a sigil is sure on the company's first boss clear. |
| `SigilBossChance` | 0.25 | `sigils.ts` | Chance of a sigil on each later boss clear. |
| `SigilEliteChance` | 0.03 | `sigils.ts` | Chance of a sigil from an Elite room. OPEN. |
| `ShopSigilChance` | 0.1 | `sigils.ts` | Chance a floor's gold goblin also sells a sigil. |
| `ShopSigilPrice` | 250 | `sigils.ts` | Gold for the shop sigil on floor 1. |
| `ShopSigilPriceGrowth` | 0 | `sigils.ts` | Share of the floor 1 price added per later floor (0 = flat). |

All 18 keys are read. The code has one related value with no key: the sure range's fixed part (`freeBase` 0, `gearUpgrade.ts:31`).

### 3.12 `SigilData.csv`: sigils

Purpose: the socketable sigils. Read by `src/core/sigils.ts` (`kSigils`).

Row ids (10). Weapon: `SeveringEdge`, `ChainSpark`, `HuntersMark`, `OpeningStrike`, `VanguardsCall`. Armor: `BulwarkStone`, `SecondWind`, `Rooted`, `LastRally`, `Lifeward`.

| Column | Type | Meaning |
|---|---|---|
| `Id` | text id | Sigil id (saves store `Id#copy`). |
| `Name` | text | Display name. |
| `Slot` | `Weapon` / `Armor` | Which piece it fits. Anything but `Armor` reads as Weapon. |
| `Dungeon` | whole number | The dungeon that drops it. All 1. |
| `Value` | number | Main number. **It grows with rank** (x (1 + `SigilRankGrowth` x (rank - 1))). |
| `Value2` | number | Second number; fixed unless the note says it grows (only `BulwarkStone`). |
| `Value3` | number | Third number; fixed. |
| `Rank10Value`, `Rank10Value2` | number | The rank-10 effect's own numbers; fixed. |
| `Text` | text | Description with `{v}`, `{v2}`, `{v3}`, `{t}`, `{t2}` placeholders (the last two are the rank-10 columns). A value below 1 is shown as a percent. |
| `Rank10Text` | text | The second effect that opens at max rank. |
| `Notes` | text | Not read. Says what each value is. |

| Id | Value | Value2 | Value3 | What the values are |
|---|---|---|---|---|
| SeveringEdge | 0.03 | 4 | 4 | max health share per second / hits needed / seconds |
| ChainSpark | 0.5 | 2 | 0 | share of the killing blow / hexes |
| HuntersMark | 0.08 | 0 | 0 | extra damage the marked enemy takes |
| OpeningStrike | 0.6 | 1 | 0 | extra damage on the first hit / stun seconds at rank 10 |
| VanguardsCall | 0.1 | 0 | 0.1 | extra damage / attack speed at rank 10 |
| BulwarkStone | 0.08 | 0.04 | 0 | own damage reduction / adjacent allies' reduction |
| SecondWind | 0.3 | 3 | 0.25 | heal share / seconds / health threshold |
| Rooted | 12 | 2 | 0 | defense points / seconds standing still |
| LastRally | 0.15 | 6 | 0.1 | damage and attack speed / seconds / heal share at rank 10 |
| Lifeward | 0.25 | 3 | 0 | share of the heal turned into a shield / shield seconds |

Rank 10 columns (added Dec 16; the numbers were in code before; 0 on the other rows):

| Id | Rank10Value | Rank10Value2 |
|---|---|---|
| SeveringEdge | 3: most wounds at once | 0 |
| ChainSpark | 2: arcs per kill | 0 |
| BulwarkStone | 2: multiplier on the allies' share | 0 |
| SecondWind | 0.15: shield share of max health | 3: shield seconds |
| Lifeward | 2: multiplier on the shield seconds | 0 |

Chain Spark, Bulwark Stone and Lifeward say "twice" or "doubles" in words, so change the text with the value.

### 3.13 `BuffData.csv`: group buffs (blessings)

Purpose: the pool of group buffs the blessing gauge is spent on. Read by `src/core/buffs.ts` (`kBuffPool`, `buffDef`, `buffCost`, `buffAmount`).

| Column | Type | Meaning |
|---|---|---|
| `Id` | text id | Buff id. |
| `Name` | text | Display name. |
| `Group` | `Offense` / `Defense` / `Sustain` | Category. |
| `Kind` | enum | What it does: `Damage`, `AttackSpeed`, `Crit`, `Cooldown`, `Smite`, `Defense`, `Shield`, `Guard`, `Regen`, `GroupHeal`, `KillHeal`, `Lifesteal`. |
| `Amount` | number | The effect at Standard strength. A share, except `Defense` (defense points). |
| `CostPerBenefit` | number | Gauge cost = `Amount` x strength x rooms (timed only) x this, rounded, at least 5, at most the gauge capacity. |
| `Timed` | boolean | True: lasts a number of rooms. False: acts once. |
| `Text` | text | Description. |
| `Notes` | text | Not read. |

| Id | Name | Group | Kind | Amount | CostPerBenefit | Timed |
|---|---|---|---|---|---|---|
| damage | Battle Fury | Offense | Damage | 0.20 | 90 | yes |
| attackspeed | Quickened Blades | Offense | AttackSpeed | 0.20 | 90 | yes |
| crit | Keen Edge | Offense | Crit | 0.15 | 110 | yes |
| cooldown | Hastened Spirits | Offense | Cooldown | 0.30 | 70 | yes |
| smite | Divine Smite | Offense | Smite | 0.20 | 160 | no |
| defense | Stone Skin | Defense | Defense | 20 | 1.1 | yes |
| shield | Divine Shield | Defense | Shield | 0.30 | 90 | no |
| guard | Warding Light | Defense | Guard | 0.15 | 130 | yes |
| regen | Gentle Mending | Sustain | Regen | 0.015 | 1300 | yes |
| healburst | Divine Healing | Sustain | GroupHeal | 0.35 | 70 | no |
| killheal | Spoils of War | Sustain | KillHeal | 0.15 | 150 | yes |
| lifesteal | Vampiric Edge | Sustain | Lifesteal | 0.10 | 200 | yes |

The strength tiers, room counts, slot counts and the shield's 20 s are in code (section 4.6).

### 3.14 `EconomyData.csv` (key/value)

Gold, gems, shop prices and Faith costs. Read through `econNum(key, fallback)` and `econList(key, fallback, sameLength?)` in `src/core/economyData.ts`. Gold earned in a run is banked as Faith.

| Key | Value | Read in | Meaning |
|---|---|---|---|
| `GoldCombat` | 10 | `runConfig.ts:53` | Gold for a won combat room. |
| `GoldElite` | 25 | `runConfig.ts:54` | Gold for a won Elite room. |
| `GoldRoomMult` | 1.5 | `runConfig.ts:55` | A Gold-reward room pays `GoldCombat` x this (other reward rooms pay no gold). |
| `GoldBoss` | 50 | `runConfig.ts:56` | Gold for the boss room. |
| `GoldTreasure` | 15 | `runConfig.ts:57` | Gold from a treasure chest. |
| `GemsCombat` | 2 | `runConfig.ts:61` | Gems (in-run currency, lost at run end) for a won combat room. |
| `GemsElite` | 5 | `runConfig.ts:62` | Gems for a won Elite room. |
| `GemsBoss` | 10 | `runConfig.ts:63` | Gems for the boss room. |
| `GemsChest` | 4 | `runConfig.ts:64` | Gems from a treasure chest. |
| `ShopGearPrice` | 40 | `runConfig.ts:58` | Gold for a shop weapon or armor upgrade on floor 1. |
| `ShopPriceGrowth` | 0.1 | `runConfig.ts:60` | Share of the floor 1 price each later floor adds (gear, gem Essence, Rank Up). |
| `ShopGemEssence` | 12 | `runConfig.ts:65` | Gems for a shop Essence pick. |
| `ShopGemRareEssence` | 20 | `runConfig.ts:66` | Gems for a shop Rank Up. |
| `ShopGemBuff` | 8 | `runConfig.ts:67` | Gems for a run-long shop perk with no stacks owned. |
| `PerkPriceStep` | 0.25 | `runConfig.ts:68` | Each perk stack owned adds this share of `ShopGemBuff` to its price. |
| `PerkMaxStacks` | 5 | `runConfig.ts:69` | Most stacks of one shop perk. |
| `ShopGemPotion` | 6 | `runConfig.ts:70` | Gems for a potion purchase. |
| `PotionsPerBuy` | 2 | `runConfig.ts:71` | Potion charges one purchase adds. |
| `PotionMax` | 6 | `runConfig.ts:72` | Potion charges the party belt holds. |
| `PotionBelow` | 0.35 | `runConfig.ts:73`, `combatSim.ts:1230` | A potion charge fires when a hero falls below this share of max health. |
| `PotionHeal` | 0.4 | `runConfig.ts:74`, `combatSim.ts:1231` | Share of max health a potion charge heals. |
| `TempleGearCosts` | 150\|300\|600\|1200\|2400 | `temple.ts:42` | Faith for Temple gear levels 1-5. Old Temple gear mode only; the live game earns gear in the dungeon. Must have exactly 5 entries or the fallback is used. |
| `TempleGearBonusPerLevel` | 0.1 | `temple.ts:43` | Old Temple gear mode only: Damage/Health per gear level. |
| `StatUnlockCost` | 300 | `temple.ts:44` | Faith to unlock a stat that then grows with hero level. |
| `SanctumGaugeCosts` | 150\|300\|600\|1200\|2400 | `sanctum.ts:10` | Faith for Deeper Gauge ranks 1-5. The list length is the rank count. |
| `SanctumOpeningCosts` | 500\|1500 | `sanctum.ts:10` | Faith for Opening Blessing ranks 1-2 (a free Essence pick at run start per rank). |
| `EpicEssenceUnlockCost` | 600 | `sanctum.ts:17` | Faith to let an Epic Essence appear in offers. |
| `PromotionFee` | 800 | `promotion.ts:9` | Faith for a hero to take a class branch at level 10. |
| `EssencePerKill` | 5 | `runConfig.ts:50` | Essence points per kill (the old run currency). |
| `EssencePerRoom` | 10 | `runConfig.ts:51` | Essence points per room cleared (the old run currency). |

All 30 keys are read. Every code fallback equals the sheet value.

### 3.15 `PlacementData.csv` (key/value)

Placement, hex grid, spawn patterns, terrain and hex reach. Read by `src/core/placement.ts` (`kPlacement`, through `val` and `pos`; `pos` also rejects values that are not above 0) and `src/core/hexGrid.ts` (`hexVal`).

| Key | Value | Read in | Meaning |
|---|---|---|---|
| `FlankerFromFloor` | 2 | `placement.ts:22` | Grunts may become Cutthroats from this floor. Training never has them. |
| `FlankerChance` | 0.35 | `placement.ts:23` | Chance each Grunt in a room is a Cutthroat instead. |
| `FlankerMaxPerRoom` | 2 | `placement.ts:24` | Most Cutthroats in one room's opening pack (waves keep their Grunts). |
| `FlankerFrontlinePull` | 0.25 | `placement.ts:25` | A Cutthroat's pull toward a frontline hero is multiplied by this. |
| `SpawnFrontWeight` | 50 | `placement.ts:26` | Weight of the Front pattern (the pack across the room from the party). |
| `SpawnPincerWeight` | 30 | `placement.ts:26` | Weight of the Pincer pattern (two groups on the flanks). |
| `SpawnScatterWeight` | 20 | `placement.ts:26` | Weight of the Scattered pattern. |
| `PincerFromFloor` | 1 | `placement.ts:27` | Pincer can roll from this floor (Training and boss rooms keep the old spread). |
| `TerrainRoomChance` | 0 | `placement.ts:28` | Chance a combat room has terrain hexes. **Off.** Was 0.6. |
| `CoverHexes` | 2 | `placement.ts:29` | Cover hexes in a terrain room (party's third). |
| `HighGroundHexes` | 1 | `placement.ts:30` | High Ground hexes in a terrain room (party's third). |
| `EmberHexes` | 2 | `placement.ts:31` | Ember hexes in a terrain room (middle of the room). |
| `CoverRangedReduction` | 0.3 | `placement.ts:32` | A unit on Cover takes this much less damage from ranged attackers. |
| `HighGroundRangeBonus` | 1 | `placement.ts:33` | A ranged unit (reach 2+) on High Ground reaches this many hexes further. |
| `EmberDamagePerSecond` | 0.03 | `placement.ts:34` | Share of max health lost each second on Embers (heroes and enemies). |
| `HexSize` | 110 | `hexGrid.ts:13` | Hex size, centre to corner, in world units. Neighbour spacing = this x sqrt(3). |
| `WallRowGap` | 30 | `hexGrid.ts:14` | An extra party row against the top or bottom wall sits this far inside it. |
| `EnemyEdgeMargin` | 150 | `placement.ts:36` | How far inside the walls enemies stand and the hex grid ends. |
| `CrushingBlowHealthShare` | 0.25 | `placement.ts:38` | The Brute's Crushing Blow hits for this share of the target's max health, then defense applies. |
| `HexReachMage` | 3 | `placement.ts:41` | Reach in hexes. Units not listed (and not a basic class) reach 1. |
| `HexReachPriest` | 3 | `placement.ts:41` | Reach in hexes. |
| `HexReachSummoner` | 3 | `placement.ts:41` | Reach in hexes. |
| `HexReachArcher` | 3 | `placement.ts:42` | The goblin Archer's reach in hexes. |
| `HexReachShaman` | 2 | `placement.ts:42` | Reach in hexes. |
| `AbilityHexRadiusSweepingCleave` | 2 | `placement.ts:45` | The Champion's Sweeping Cleave covers this many hex rings (other area abilities 1). |
| `AbilityHexReachExecute` | 1 | `placement.ts:47` | Execute casts from this many hexes. |

All 26 keys are read. While `TerrainRoomChance` is 0, the six terrain keys below it have no effect in play.

### 3.16 `ProgressionData.csv` (key/value)

Party slots, recruitment permits, Renown and Training. Read by `loadProgression()` in `src/core/progression.ts` (`kProgression`). Whole-number keys are rounded and clamped.

| Key | Value | Meaning |
|---|---|---|
| `StartingPartySlots` | 3 | Heroes per expedition on a new save. |
| `MaxPartySlots` | 4 | Heroes per expedition once the fourth slot is unlocked (clamped to 1-4). |
| `FourthSlotFloor` | 3 | Clear this floor (Ascend from it) to unlock the fourth slot for good. DRAFT. |
| `PermitCostStandard` | 1 | Permits for a standard recruitment (candidates shown, pick one). |
| `PermitCostDirect` | 3 | Permits to hire one chosen character directly. |
| `OfferSize` | 3 | Candidates in a standard offer (fewer when fewer are eligible). |
| `TutorialPermits` | 1 | Permits for finishing or skipping Training, paid once per save. |
| `RenownPerRoom` | 1 | Renown for each fight room cleared. |
| `RenownPerElite` | 2 | Extra Renown for an Elite room. |
| `RenownPerFloor` | 5 | Renown for each floor cleared (Ascend). |
| `RenownNewBestFloor` | 5 | Extra Renown the first time the company reaches a floor. |
| `RenownPerBoss` | 10 | Extra Renown for a boss room. |
| `RenownPerVictory` | 10 | Extra Renown for a victory. |
| `RenownBase` | 20 | Renown for the first earned permit. |
| `RenownStep` | 8 | Each permit earned needs this much more Renown than the last (n-th permit, n from 0: base + n x step). |
| `TutorialParty` | ftr_01\|hlr_01\|cst_01 | The Training party (a text list of character ids). |
| `TutorialEnemyMult` | 0.8 | Enemy health and damage in Training, against the normal game (at least 0.1). |

All 17 keys are read.

### 3.17 `StatDef.csv`: stat definitions (design reference; not read by the game)

Purpose: the stat list with tiers, allowed classes and Essence rank costs. **Only tests read it** (`applyStatDefCsv` in `src/core/essenceConfig.ts:138`, called from `essence.test.ts`). The shipped game builds its stat list in code (`shippedEssenceConfig`, section 4.5) with different numbers, and takes allowed stats per class from `ClassData.AllowedStats`. A port should treat the code as the truth for numbers and this table as the list of stat names and intended tiers.

Row ids (31). Tier 0: `Damage`, `AttackSpeed`, `Health`, `Threat`. Tier 1: `DefensePct`, `CritChance`, `CritFactor`, `HealthRegen`, `CooldownReduction`, `Range`, `HealPower`, `SpiritDamage`, `SpiritDuration`, `EssencePerKill`, `EssencePerRoom`, `GoldPerKill`, `GoldPerRoom`. Tier 2 (stretch): `Fortitude`, `Lifesteal`, `MultiShotChance`, `MultiShotTargets`, `RapidFireChance`, `RapidFireDuration`, `RendArmorChance`, `RendArmorFactor`, `Thorns`, `DamagePerMeter`, `HealingEcho`. Tier 3 (stretch): `BounceShotChance`, `BounceShotTargets`, `DeathDefy`.

| Column | Type | Meaning |
|---|---|---|
| `Name` | text id | Stat name. |
| `Tier` | 0-3 | 0 = always open; 1 = unlocked with Faith; 2 and 3 = stretch. |
| `AllowedClasses` | list | Classes that can have it; `All` or `PartyWide` as special values. |
| `EssenceBaseCost` | number | Essence cost of the first rank (20 on tiers 0-1; -1 on stretch rows). |
| `EssenceCostGrowth` | number | Cost growth per rank (0.15 on tiers 0-1). |
| `GoldUnlockCost` | number | Faith to unlock (0 tier 0, 100 tier 1). The game uses `EconomyData.StatUnlockCost` (300) instead. |
| `MaxRank` | whole number | Highest rank. -1 on most rows. |
| `BonusPerRank` | number | Bonus per rank, in percent points (or units for `Range`). -1 on most rows. |
| `Cap` | number | Upper limit of the bonus. -1 on most rows. |
| `IsStretch` | boolean | Not planned for the first release. |
| `Notes` | text | Not read. |

Only 5 rows have real `MaxRank`/`BonusPerRank`/`Cap`: `Range` (12, 25, 300) and the four party-wide income stats (10, 10, 100). `HealingEcho` has only a cap (30).

### 3.18 `TutorialData.csv`: Training rooms

Purpose: the fixed rooms of Training 1 (the fixed party) and Training 2 (after the player changes the party). Read by `src/core/progression.ts` (`kTutorialRooms`, `kTraining2Rooms`, `trainingRooms(stage)`), sorted by `Room`.

| Column | Type | Meaning |
|---|---|---|
| `Stage` | 1 or 2 | Which Training. |
| `Room` | whole number | Order. Room 1 is the start room; the last room holds the crystal. |
| `Title` | text | Room title. |
| `Enemies` | list | Enemy type names in the room (`Grunt`, `Brute`, `Archer`, `Shaman`). |
| `DoorRewards` | list | Rewards shown on the doors out of this room, in door order: `gold`, `essence`, `gear`. Empty = gold. Other words are dropped. |
| `PlaceTip` | text | Tip shown during placement. Empty = none. |
| `FightTip` | text | Tip shown during the fight. |
| `AfterTip` | text | Tip shown after the room is won. |
| `FailHint` | text | Hint shown after a loss. |
| `GaugeAfter` | 0..1 | After this room is won, the blessing gauge is filled to at least this share. |
| `Notes` | text | Not read. |

| Stage | Room | Title | Enemies | Door rewards | GaugeAfter |
|---|---|---|---|---|---|
| 1 | 1 | First Steps | Grunt, Grunt | | 0 |
| 1 | 2 | Guard the Caster | Grunt x3 | gold, essence | 0 |
| 1 | 3 | Shield Wall | Brute, Grunt, Grunt | essence, gear | 1 |
| 1 | 4 | Pick Your Targets | Shaman, Archer, Grunt, Grunt | gold, essence | 0 |
| 1 | 5 | Final Test | Brute, Archer, Grunt, Grunt | | 0 |
| 2 | 1 | New Faces | Grunt, Grunt, Archer | | 0 |
| 2 | 2 | New Angles | Brute, Grunt, Grunt | gold, essence | 0 |
| 2 | 3 | Ready | Shaman, Archer, Grunt, Grunt | | 0 |

The tip texts name characters (Bram, Liriel, Elowen, Fenna, Nadira), so they depend on `TutorialParty` and the starter list.

---

## 4. Tunable values still in code

CLAUDE.md says every tunable lives in `data/*.csv`. These do not. Each is a number a designer would want to change, with where it is and its value. Paths are under `src/core/`. "Live" means the value the shipped game uses.

### 4.1 Run and economy

| Value | Where | Value | Note |
|---|---|---|---|
| `shopEssencePrice` | `runConfig.ts:59` | 70 | **Dead.** Nothing reads it; the shop sells Essence for gems. Do not port. |
| `startParty` | `runConfig.ts:75` | Warrior, Mage | Old shipped-heroes mode; the live game uses the company roster. |
| `rescueClass` | `runConfig.ts:76` | Priest | Old mode. |
| `waveMinSeconds`, `waveMaxSeconds` | `runConfig.ts:77-78` | 6, 12 | A reinforcement wave arrives at a random whole second in this range. |
| `endRunAfterBossFloor` | `runConfig.ts:79` | true | |
| Enemy multiplier default | `runManager.ts:265` (options default), `src/game/params.ts:42` (live) | 1.3 in core, 1.1 in the game | Multiplies all enemy Health and Damage. The live value comes from the game layer, not `src/core`. |
| Shop perks | `runFlow.ts:187-191` | Might +5% damage, Ward -5% damage taken, Vigor +8% healing, per stack | |
| Shop size | `runFlow.ts:198` | 8 items | |
| Reward-room weights with recovery | `runFlow.ts:613` | 35, 25, 20, then 20 or 0 | |
| Revive on leaving a room | `runSim.ts:58-59` | 1 HP floor; 20% of max health | |
| Recovery room | `runSim.ts:74-75` | revive at 50%; or heal 50% | PLACEHOLDER in code. |
| Gauge gained per Sanctum rank | `sanctum.ts:15` | 10 | |
| Temple gear max level | `temple.ts:9` | 5 | Old Temple mode. |
| Stats that can be unlocked | `temple.ts:45` | DefensePct, CritChance, CritFactor, HealthRegen, CooldownReduction, Range, HealPower, SpiritDamage, SpiritDuration | |
| Gear sure-range fixed part | `gearUpgrade.ts:31` | 0 | |
| Legacy Party Luck refund | `legacyBlessings.ts:11` | base 40, growth 0.4, max rank 10 | Only for refunding old saves. |
| Faith ceiling | `metaSave.ts:134` | 2,000,000,000 | |

### 4.2 Floor generator defaults (`floorGenerator.ts:150-182`, `:369`)

| Value | Line | Value |
|---|---|---|
| `kRoomsPerFloor` | 150 | 8 |
| `bossInterval` | 154 | 10 |
| `scalePerFloor` | 155 | 0.08 (the generator's own scaling figure; enemy stats use `FloorGrowth` 1.17) |
| `bossSpike` | 156 | 1.5 |
| `layoutAttempts` | 159 | 200 |
| `eliteMaxFraction` | 160 | 0.2 |
| `eliteMinFloor` | 161 | 3 |
| `weightTiers` (Combat, Elite, Treasure) | 163-166 | floors 1-2: 55, 10, 15; later: 45, 20, 10 |
| `rewardWeights` | 167 | 35, 25, 20, 0 |
| `packSizeMin` / `packSizeMax` by room type | 168-169 | min 2, 4, 0, 0, 5, 0, 0; max 4, 5, 0, 0, 5, 0, 0 |
| `enemyWeights` (4 enemy types) | 170 | 40, 20, 25, 15 |
| `tutorialFloor` | 171 | 1 |
| `tutorialCrystalMaxDistance` | 172 | 2 |
| `tutorialPackMin` / `tutorialPackMax` | 175-176 | 1, 2 |
| `combatReinforcementChance` | 177 | 0.3 |
| `reinforcementSize` | 178 | 2 |
| `shopEvery`, `silverShare`, `copperShare`, `chestSchedule` | 179-182 | 0, 0, 0, false (the run flow turns shops and the chest schedule on) |
| Floor size limits | 191-192 | 1 to 10 main rooms |
| `kThreeDoorChance` | 369 | 0.15 |

### 4.3 Cast times and windups (`castTimes.ts`, all PLACEHOLDER)

| Value | Line | Value |
|---|---|---|
| Swing windups by unit | 9-10 | Warrior 0.3, Barbarian 0.3, Assassin 0.15, Dragoon 0.2, Grunt 0.3, Cutthroat 0.3, Brute 0.5, Archer 0.5, Shaman 0.6, Champion 0.4 |
| Basic attack cast times | 16 | Mage 2.0, Priest 1.5, Summoner 1.5 |
| Units whose basic attack is a projectile | 20 | Mage, Priest, Summoner (plus basic classes from `BasicClassData`) |
| `projectileSpeed` | 21 | 1400 world units per second |
| Ability cast times | 25-28 | Fireball 1.2, Execute 0.4, GreaterSpirit 2.0, CrushingBlow 1.8, CrushingStrike 1.2, SweepingCleave 1.0 |
| Recovery after a Champion swing ability | 37 | CrushingStrike 1.0, SweepingCleave 0.8 |

Basic-class windups, cast times and projectile flags are the only timings that come from data (`BasicClassData`). A second table, `installLegacyCastTimes` (`castTimes.ts:42-49`), exists only for old test fixtures.

### 4.4 Combat config (`combatSim.ts`)

Constants:

| Value | Line | Value |
|---|---|---|
| `kHealBase` (unit of every Heal effect) | 34 | 8 |
| `kStuckGiveUpSeconds` | 41 | 1.0 |

`defaultCombatConfig()` (`combatSim.ts:252-364`):

| Value | Line | Value |
|---|---|---|
| `dt` (simulation step) | 254 | 1/30 s |
| `enrageStart`, `enrageStep`, `enrageBonusPerStep` | 255-257 | 45 s, every 5 s, +0.1 |
| `runawayGuardSeconds` (fight times out) | 258 | 1800 |
| `arenaW`, `arenaH` | 266-267 | 2400, 1400 |
| `separation` | 268 | 100 |
| `goalInterval`, `goalHysteresis` | 269-270 | 0.25 s, 50 |
| `healThreatFactor` | 271 | 0.25 |
| `summonThreatShare` | 272 | 0.5 |
| `smiteThreshold` | 273 | 0.85 |
| `allyLowThreshold` | 274 | 0.4 |
| `restHealPct` | 275 | 0.3 |
| `defenseCap` | 276 | 90 |
| `damageReductionCap` | 277 | 0.95 |
| `standoffFactor`, `boundFactor`, `retreatHoldFactor` | 278-280 | 0.8, 0.9, 1.25 |
| `spiritSpawnOffset` | 281 | 120 |
| `baseCritFactor` | 282 | 1.5 |
| `partySpawnX`, `enemySpawnX`, `reinforcementSpawnX`, `spawnSpacing` | 283-286 | -800, 800, 1100, 250 |
| `eliteWindupFactor` | 301 | 1.5 |
| `tankMeleeFirstRange` | 302 | 300 |
| `rangedBacklinePull` | 303 | 1.0 |
| `retargetMargin` | 304 | 1.15 |
| `rallyInsetX`, `rallyInsetY` | 314-315 | 300, 250 |
| `enemyMinRallyDistance`, `enemyMinSpacing` | 316-317 | 900, 170 |
| `areaRadius` | 319 | 300 |
| Spirit: hp, damage, attacks/s, move, range | 321-325 | 40, 5, 1.0, 300, 150 |
| Greater spirit: hp, damage, attacks/s, move, range | 326-330 | 100, 10, 1.0, 300, 150 |
| `spiritHealScale`, `greaterSpiritHealScale` | 331, 336 | 0.5, 1.5 |
| `spiritHealIdleRadius` | 335 | 80 |
| `bloodrushSpeedMult`, `bloodrushRange`, `bloodrushMaxSeconds` | 332-334 | 2.5, 900, 3.0 |
| `piercing` (Dragoon) | 351 | fraction 0.35, length 250, width 100 |
| `diveSeconds` | 352 | 1.0 |
| `enemyOpenerSeconds`, `enemyOpenerStagger` | 353-354 | 5.0, 2.0 |
| `readyAtStartAbilities` | 361 | Taunt |

What the live game sets on top (`runManager.ts:775-808`):

| Value | Line | Value |
|---|---|---|
| Miracle gauge capacity | 778 | 100 + 10 per Sanctum Gauge rank |
| `randomEnemySpawn`, `hexMovement`, `executeSequence` | 786-788 | all on |
| `swingAbilities` | 789 | CrushingBlow (the Champion adds its two) |
| `swingRedirect` | 790 | CrushingBlow 0.6 (a Taunt in the first 60% of the telegraph pulls the blow onto the tank) |
| `passiveSwingEvery` | 793 | Cleave every 3rd swing (Warrior, Steel Arc) |
| `abilityReachMult` | 794 | Execute 1.6 |
| `lowHealthPassives` | 796 | PrimalFury below 0.5 health |
| `tauntCastRange` | 797 | 450 |
| `holdCooldowns` | 798 | on |
| `flankerBonus` (Assassin) | 799 | 0.3 |
| `momentum` (Mage) | 800 | 0.05 per stack, max 5 |
| `mercy` (Priest) | 801 | fraction 1.0, cap 0.15 of max health, 10 s |
| `lastHealerAttacks`, `healerSmitesWhenIdle`, `greaterSpiritPersists` | 805-807 | all on |

Miracle gauge (`miracleGauge.ts:14-17`): capacity 100, fill per party hit 0.3, fill per heal 0, cost multiplier 1.0.

Execute sequence (`executeSeq.ts:40-53`): base 0.8 s with one strike (starts 0.2, lands 0.4); Blade Dance 1.2 s with three strikes (start/land 0.15/0.35, 0.4/0.6, 0.65/0.85), up to 3 targets.

Vows (`vows.ts:8-14`, `:35`): Hasted Foes heat 1 from floor 2 (enemies attack x1.25); Iron Hide heat 1 from floor 3 (elite and boss health x1.3); No Shop heat 1 from floor 2; Heavy Blows heat 2 from floor 4 (x1.3). Faith and XP bonus 0.15 per heat, capped at x2.0.

### 4.5 Goblin Champion (`championConfig.ts`, all DRAFT)

| Value | Line | Value |
|---|---|---|
| Reinforcement health thresholds | 11 | 0.7, 0.4 (each once) |
| `intervalSeconds` | 12 | 0 (thresholds only) |
| Reinforcement group | 13 | Grunt, Grunt, Archer |
| `maxActive` | 14 | 4 |
| `castSeconds` | 15 | 1.5 |
| `floorsBelow` | 16 | 4 (called goblins are built 4 floors lower) |
| Phases | 23 | phase 2 at 0.7, phase 3 at 0.4, cooldowns x0.7, marked strike on, banner enemy WarBanner, banner damage reduction 0.6, enrage +0.1 every 8 s |

### 4.6 Buffs, Essences and hero growth

| Value | Where | Value |
|---|---|---|
| Buff strength tiers | `buffs.ts:24` | Small x0.6, Standard x1.0, Great x1.5 |
| Rooms a timed buff can roll | `buffs.ts:26` | 1, 2 or 3 |
| Buffs on offer; timed buffs running at once | `buffs.ts:27-28` | 3; 3 |
| Shield buff seconds | `buffs.ts:30` | 20 |
| Least gauge cost of a buff | `buffs.ts:47` | 5 |
| Essence (card) numbers, older heroes: `CARD_NUM` | `cards.ts:32-48` | about 100 named numbers; the code comment says `CardData.csv` is the intended home |
| Essence numbers, basic classes: `ESS` | `cards.ts:52-82` | about 150 named numbers (full Rank III values) |
| The Essence pool itself: `kCardPool` | `cards.ts:84-251` | 152 Essences with id, name, owner, kind, rarity, skill, text, exclusions and needs, all in code |
| Essence max rank and rank factors | `cards.ts:258-259` | 3 ranks: 50%, 75%, 100% |
| Offer rarity weights | `cards.ts:297` | common 70, rare 25, epic 5 |
| `kEssenceRankScale` | `essenceConfig.ts:10` | 10 fine ranks per old rank |
| Stat-rank defaults | `essenceConfig.ts:31-32` | base cost 20, growth 0.15, max rank 10, bonus 0.1, temple cost x3.0 |
| Tier 1 per-rank bonuses | `essenceConfig.ts:75-78` | DefensePct 0.2, CritChance 0.005, CritFactor 0.01, HealthRegen 0.1, CooldownReduction 0.005, Range 2.5, HealPower 0.01, SpiritDamage 0.2, SpiritDuration 0.1 |
| Tier 1 max ranks | `essenceConfig.ts:84-92`, `:124` | 100 each; Range 120 |
| Rank rework: Damage and Health | `essenceConfig.ts:108-111` | max rank 5000, bonus 0.004, base cost 3, growth 0.0008 |
| Rank rework: other stats | `essenceConfig.ts:114-119` | max rank 100, base cost 10, growth 0.03; tier 0 bonus 0.01; temple cost x1.0 (tier 0) or x2.0 (tier 1) |
| Hero level caps | `heroLevel.ts:10-11` | 10; 20 once promoted |
| XP awards | `heroLevel.ts:13` | 1 per kill, 6 per room, 25 per boss floor, 20 for a new best floor; benched heroes get 0.25 |
| Growth per level above 1 | `heroLevel.ts:15` | Damage +0.02, Health +0.03, AttackSpeed +0.005 of base |
| Unlocked stat ranks per level | `heroLevel.ts:17` | 3 |
| XP curve | `heroLevel.ts:20` | total XP for level L = round(60 x L^1.35) |
| Promotion level | `promotion.ts:8` | 10 |
| Promotion branches | `promotion.ts:18` onward | two branches per older hero class, each three stat mods (for example Warrior Bulwark: Health +20%, Threat +25%, Defense +5) |
| Party size, old mode | `roster.ts:10` | 4 |
| Locked heroes | `roster.ts:24` | Barbarian, Summoner |

---

## 5. Things a port should know (oddities)

| # | Finding |
|---|---|
| 1 | `GearData.csv` is read by nothing. All 12 rows are stubs. |
| 2 | `StatDef.csv` is read only by tests. The live stat ladder is in `essenceConfig.ts` and its numbers differ from the sheet (for example Damage base cost 3 in code against 20 in the sheet). `GoldUnlockCost` (100) is not used; `EconomyData.StatUnlockCost` (300) is. |
| 3 | `shopEssencePrice` 70 (`runConfig.ts:59`) is dead. |
| 4 | Effect row `Cleave_2` (AddThreat 30) is not in `Cleave`'s `EffectIds` (`Cleave_1` only), so it appears never to be applied. |
| 5 | `Taunt_1` has `Value` 5 while its own note says "Value 1". The sheet value (5) is what runs. |
| 6 | Unused rows kept on purpose: abilities `Rage`, `SummonSpirit`, `Fireball` and their effects. No class points at them. |
| 7 | `HealOrSmite_1` and `HealerMend_1` have no `AbilityData` row. That is by design: they are found through `ClassData.AutoActionId` and give the healer's heal scale. |
| 8 | Passive and Essence text carries hand-written numbers that are not linked to the effect rows. Example: `ShieldWall` text says 15% (matches `ShieldWall_1` Value 0.15), while its `TriggerValue` 0.25 is the aura check interval, not the strength. |
| 9 | Stale notes: `CrushingBlow` says "1.5 s cast", code has 1.8 s. `SweepingCleave` says "1.4 s windup", code gives 1.0 x 1.5 (boss factor) = 1.5 s. `ShamanHeal_1` says enemy stats scale by 1.08 per floor; the live figure is `FloorGrowth` 1.17. `Fireball_1` and the Execute note mention world-unit reach that hex mode replaces. |
| 10 | `AbilityEffectData.Duration` means four different things (seconds, radius, health share, hex reach) depending on the selector. A port should split it into separate fields. |
| 11 | In the live game (hex movement) `ClassData`/`EnemyData` `AttackRange`, `PreferredDistMin/Max`, `RetreatDistance` and the world-unit area radii are mostly replaced by whole-hex reach (`BasicClassData.HexReach`, `PlacementData.HexReach*`, `AbilityHexRadius*`, `AbilityHexReach*`). They still matter in the free-movement mode used by tests. |
| 12 | Columns that are the same on every row today, so carry no information yet: `ClassData.BaseThreat` (1), `ClassData.ThreatMultiplier` (1), `ClassData.AllowedTriggerModes`, `ClassData.ExtraAbilityIds` (empty), `EnemyData.IsElite` (false), `CharacterData.UnlockFloor` (0), `CharacterData.Weight` (1), `SigilData.Dungeon` (1). All are read by code. |
| 13 | `EnemyData.AutoActionId` values starting `PLACEHOLDER_` are labels; only `ShamanHeal` changes behaviour. |
| 14 | `PassiveData` trigger `OnceBelowHealth` is supported but no row uses it. Selectors `LowestAlly` and `ClosestEnemy` are allowed by the workbook but unused. |
| 15 | `TerrainRoomChance` is 0, so terrain (six more keys) is switched off. Two code fallbacks are stale (section 1.3). |
| 16 | The old Temple gear keys (`TempleGearCosts`, `TempleGearBonusPerLevel`) and the old Essence-points keys (`EssencePerKill`, `EssencePerRoom`) are read, but only by modes the live game has moved away from (permanent gear and gem/Essence picks replaced them). |
| 17 | The combat tables are split on raw commas. A comma in any cell other than the last column breaks the row without an error. The workbook import refuses such cells; hand edits are not checked. |
| 18 | `data/narrative/` is empty. There is no `CardData.csv`: the 152 Essences and about 250 Essence numbers are in `src/core/cards.ts`. Vows, promotion branches, shop perks, the Champion's phases and all cast times are also code-only. |
| 19 | No key in any key/value sheet is unread, and no key the code asks for is missing from its sheet. |
