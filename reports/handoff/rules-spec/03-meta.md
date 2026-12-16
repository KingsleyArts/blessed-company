# Rules spec 03: the company and meta progression

Scope: everything that lasts between expeditions. The company and its heroes, the party, Training, recruitment, hero levels, Faith and what it buys, Vows, class gear, sockets and Sigils, promotion, and the save file.

This describes the LIVE game only: the options in `liveRunManagerOptions` (in code: `src/core/runManager.ts:269-271`), which turn on the company roster, permanent gear, gear choice, chests, Essences and the shop. The older heroes (Warrior, Mage, Priest, Assassin, Barbarian, Summoner, Dragoon) are hidden in this mode and are not part of the port.

Related sections: `01-run.md` (the expedition: rooms, rewards, shop, gold amounts), `02-combat.md` (stats, abilities, passives, how each Sigil works in a fight), `04-data.md` (data tables and class stats).

Labels used below:

- **DRAFT**: a value the director has set but expects to tune.
- **PLACEHOLDER**: a stand-in value or table.
- **OPEN**: undecided, unfinished, or contradictory. Needs a director decision before the port copies it.

Where a number comes from is given as `File.csv Key` (all CSVs are in `data/`) or `in code: file:line` (all code files are in `src/core/` unless a folder is given).

The roster CSVs (`CharacterData.csv`, `BasicClassData.csv`, `PassiveData.csv`, `SkillText.csv`, `ProgressionData.csv`, `TutorialData.csv`) are written by `tools/roster/roster_workbook.py` from **`art/roster/roster.xlsx`, which is the source of truth**. Change the workbook, not the CSVs.

---

## 1. Terms

| Player-facing word | Meaning | Name in the code and save |
|---|---|---|
| Company | Everything the player owns: heroes, gear, Sigils, Faith | the meta save |
| Company Office | The between-expeditions menu. Tabs: Heroes, Recruit, Equipment, Sanctum, Vows (in code: `src/ui/temple.ts:407-411`) | "Temple" |
| Expedition | One run of the dungeon | run |
| Faith | Permanent currency | `gold` in code, `faith=` in the save |
| Gold | Money carried during one expedition | `run.gold` |
| Essence | An in-run upgrade, pick 1 of 3 | "card" in code, `cardUnlocks=` in the save |
| Permit | Recruitment currency | `permits` |
| Renown | Progress toward the next permit | `renown` |
| Sigil | A permanent passive item placed in a gear socket | `sigils` |

Nothing in the Office can be changed while an expedition is in progress (in code: `runManager.ts:2070`, `:2181`, `:551`).

---

## 2. The company

### 2.1 Heroes and classes

There are 20 heroes, 4 in each of 5 basic classes. A hero is a class kit plus one personal passive. Kits, stats and passives are in `02-combat.md` and `04-data.md`.

Classes (`BasicClassData.csv`):

| Class id | Shown as | Reach (hexes) | Attack |
|---|---|---|---|
| BasicFighter | Fighter | 1 | melee swing, 0.3 s windup |
| BasicHealer | Healer | 3 | 1.5 s cast, projectile |
| BasicCaster | Caster | 3 | 2 s cast, projectile |
| BasicArcher | Archer | 3 | 0.3 s windup, projectile |
| BasicRogue | Rogue | 1 | melee swing, 0.15 s windup |

Heroes (`CharacterData.csv`), in display order:

| Id | Name | Class | Starter | In the default party | Personal passive id |
|---|---|---|---|---|---|
| ftr_01 | Bram | Fighter | yes | yes | ShieldForTheCompany |
| ftr_02 | Kestra | Fighter | | | Riposte |
| ftr_03 | Maren | Fighter | | | BrawlersBlood |
| ftr_04 | Tamsin | Fighter | | | BarFight |
| hlr_01 | Elowen | Healer | yes | yes | GentleTonic |
| hlr_02 | Nerys | Healer | | | Triage |
| hlr_03 | Solenne | Healer | | | LastPrayer |
| hlr_04 | Oren | Healer | | | PreciseIncision |
| cst_01 | Liriel | Caster | yes | yes | EagerSpark |
| cst_02 | Wren | Caster | | | ProdigysProof |
| cst_03 | Zahra | Caster | | | Foretold |
| cst_04 | Ilan | Caster | | | LeastEffort |
| arc_01 | Fenna | Archer | yes | | HuntersRush |
| arc_02 | Celeste | Archer | | | RallyingPresence |
| arc_03 | Kaya | Archer | | | PatientShot |
| arc_04 | Rook | Archer | | | Ricochet |
| rog_01 | Nadira | Rogue | yes | | Ambush |
| rog_02 | Lark | Rogue | | | SnackBreak |
| rog_03 | Vesper | Rogue | | | DisarmingSmile |
| rog_04 | Jory | Rogue | | | RooftopRoll |

Bram, Oren, Ilan and Jory are male; the rest are female (`CharacterData.csv Gender`, used only for pronouns in text).

Every row has `UnlockFloor` 0 and `Weight` 1. The rules for both exist (section 5) but no hero uses them yet. **OPEN**: whether any recruit should be gated by floor or made rarer.

### 2.2 Who is owned

(in code: `roster.ts:26-32`)

- A new save owns only the Training party: Bram, Elowen, Liriel (`ProgressionData.csv TutorialParty`).
- When Training 1 is finished or skipped, the other two starters (Fenna, Nadira) join.
- The other 15 heroes are recruits. Each joins when recruited with permits (section 5).
- A hero is never lost.

### 2.3 What is shared and what is personal

| Thing | Belongs to |
|---|---|
| XP and level | each hero |
| Weapon and armor level | the class (all four Fighters share one Fighter weapon level and one Fighter armor level) |
| Sockets and the Sigils in them | each hero |
| Sigil collection, Faith, permits, Renown, Sanctum, stat unlocks | the company |

---

## 3. The party

(in code: `roster.ts:12`, `:173-209`; `runManager.ts:2180-2212`)

- Party size is 3 on a new save (`ProgressionData.csv StartingPartySlots`) and 4 once the fourth slot is unlocked (`MaxPartySlots`, hard limit 4 in code: `progression.ts:37`).
- **Fourth slot**: unlocked for good the moment the company's best floor is greater than 3 (`FourthSlotFloor` = 3, **DRAFT**), that is, when the party first arrives on Floor 4. It is saved at once and announced, but the expedition in progress keeps its party; the slot is used from the next expedition (in code: `roster.ts:163-168`, `runManager.ts:622-631`).
- A party has at least 1 hero, no repeats, only owned heroes. Two heroes of the same class are allowed.
- The saved party is cleaned on every read: unowned heroes and repeats are dropped and it is cut to the slot count. If nothing is left, the default party is used: the owned heroes flagged `DefaultParty` (Bram, Elowen, Liriel).
- During Training 1 the party is fixed to the Training party and cannot be edited.
- Removing the last hero is refused; adding to a full party is refused.
- **Auto Party** button: sort owned heroes by role (Tank, Healer, Ranged damage, Melee damage, Support; ties by roster order), take the first hero of each role, then the rest in the same order, and cut to the slot count (in code: `runManager.ts:2199-2212`, `heroSheet.ts:80-89`). Roles come from the class row (`04-data.md`).

"Best floor" is the highest floor number the company has stood on in a paying expedition. So "clear Floor N" in this document means best floor > N.

---

## 4. Training

A new save plays two short teaching expeditions before the normal game. Stage is read from two saved flags (in code: `roster.ts:17`): Training 1 not done = stage 1; done but Training 2 not done = stage 2; both done = normal game.

Rules common to both (in code: `runManager.ts:391`, `:702-716`, `:777`, `:1315`, `:1718-1728`, `:1781-1788`; `runFlow.ts:288-290`, `:581-600`, `:906-909`):

- One floor with exactly as many rooms as the stage has rows in `TutorialData.csv`. Every room is a plain fight with the listed enemies. No Elites, reinforcements, shop, chests or recovery rooms. The doors into a room show the listed rewards.
- Enemy health and damage are multiplied by 0.8 on top of the normal enemy multiplier (`ProgressionData.csv TutorialEnemyMult`).
- **Nothing is paid into the save**: no Faith, no best floor, no XP, no Renown, no permanent gear (gear found lasts for that expedition only), no Sigils, no Sigil rank progress.
- A lost fight does not end the expedition. The room shows advice (who fell first and why, then the room's `FailHint`) and waits for Retry, which restarts the room from placement with the party at full health and the gauge it had.
- Training is never saved mid-run; quitting starts it over.
- Training ends when the player presses Ascend on the crystal in the last room. That counts as a victory. Abandoning it completes nothing.
- A coach panel shows the room's `PlaceTip` while placing, `FightTip` while fighting, `AfterTip` afterwards.
- `GaugeAfter`: after the room is won, the gauge is filled up to at least this share of its capacity (room 3 of Training 1 fills it, to teach buffs).

Training 1 (5 rooms, fixed party Bram, Elowen, Liriel):

| Room | Title | Enemies | Door rewards | Gauge after |
|---|---|---|---|---|
| 1 | First Steps | Grunt x2 | none (start room) | 0 |
| 2 | Guard the Caster | Grunt x3 | gold, essence | 0 |
| 3 | Shield Wall | Brute, Grunt x2 | essence, gear | 1 |
| 4 | Pick Your Targets | Shaman, Archer, Grunt x2 | gold, essence | 0 |
| 5 | Final Test | Brute, Archer, Grunt x2 | none | 0 |

Finishing it: the other starters join, the party stays as it was, party editing opens, stage becomes 2 (in code: `roster.ts:138-143`).

Training 2 (3 rooms, the player's own party):

| Room | Title | Enemies | Door rewards |
|---|---|---|---|
| 1 | New Faces | Grunt x2, Archer | none |
| 2 | New Angles | Brute, Grunt x2 | gold, essence |
| 3 | Ready | Shaman, Archer, Grunt x2 | none |

- The Office only lets Training 2 begin once the party holds at least one hero who was not in Training 1 (in code: `roster.ts:160`; the button is disabled in `src/ui/temple.ts:639`). The rules layer itself does not refuse the run. The port should enforce it in one place.
- Finishing it: the normal game and recruitment open and the company gets 1 permit (`ProgressionData.csv TutorialPermits`), paid once per save (in code: `roster.ts:147-157`).

**Skip Training** (Office button): finishes whatever Training is left in one step, with the same results (starters join, 1 permit, recruitment opens) (in code: `runManager.ts:2088-2089`).

The full tip texts are in `TutorialData.csv`; copy them from there.

---

## 5. Recruitment: permits and Renown

(in code: `roster.ts:36-135`, `runManager.ts:1748-1766`)

Recruitment opens when both Trainings are over.

### 5.1 Earning permits

- 1 permit for finishing or skipping Training, once.
- After that, from Renown. Every normal expedition pays Renown when it ends, however it ends (victory, defeat or abandon):

| For | Renown | Key in `ProgressionData.csv` |
|---|---|---|
| each fight room cleared | 1 | RenownPerRoom |
| each Elite room cleared (on top of the room) | 2 | RenownPerElite |
| each floor cleared | 5 | RenownPerFloor |
| each floor reached that is deeper than the best floor when the expedition began | 5 | RenownNewBestFloor |
| each boss room cleared (on top of the room) | 10 | RenownPerBoss |
| victory | 10 | RenownPerVictory |

  - Floors cleared = floor reached − 1, plus 1 on a victory.
  - New deepest floors = max(0, floor reached − max(1, best floor at start)). Floor 1 never counts as new.
  - The total is rounded to a whole number.
  - Test starts past Floor 1 and debug runs pay no Renown.
- Renown fills a bar. The n-th permit earned from Renown (n counted from 0) needs `RenownBase + n x RenownStep` = 20 + 8n Renown: 20, 28, 36, 44, ... When the bar reaches the need, the need is subtracted, a permit is added, and the check repeats (one expedition can earn several). Leftover Renown carries over.

### 5.2 Spending permits

A hero is eligible when they are not a starter, not already in the company, and their `UnlockFloor` is 0 or has been cleared (best floor > UnlockFloor).

**Standard offer** (1 permit, `PermitCostStandard`):

1. Refused when: Training is not over; an earlier offer has not been chosen from; nobody is eligible; not enough permits.
2. The game draws up to 3 candidates (`OfferSize`; fewer if fewer are eligible). Each pick is weighted by `Weight` and taken from heroes whose class is not already in the offer; if no such hero is left, from any remaining eligible hero. So the first offers show three different classes.
3. The offer is saved. Reloading cannot reroll it: the random stream is seeded from the save's own seed and the count of offers drawn so far (in code: `roster.ts:70`).
4. The player picks one. That hero joins; the others go back to the pool. The offer must be resolved before another draw or a direct hire.

**Direct hire** (3 permits, `PermitCostDirect`): choose any eligible hero and they join. Refused during Training, while an offer is waiting, or without enough permits.

### 5.3 Office notices

The Office shows a one-time notice for each of: Training finished (`tutorial`), fourth slot unlocked (`slot4`), a permit earned (`permit`). Each is saved until the player dismisses it.

---

## 6. Hero levels and XP

(in code: `heroLevel.ts`; all numbers here are in code, not CSV, and are **DRAFT**)

### 6.1 Earning XP

XP is paid when a normal expedition ends, however it ends. Not in Training or debug runs.

```
base XP = kills x 1
        + rooms cleared x 6
        + boss floors x 25        (boss floors = floor reached − 1, or floor reached on a victory)
        + 20 if the floor reached is deeper than the best floor when the expedition began
XP = base XP x Vow multiplier (section 8)
```

(in code: `heroLevel.ts:13`, `:44-47`; `runManager.ts:1769-1775`)

- Each hero who was in the party gets round(XP).
- Every other owned hero gets round(XP x 0.25) (`benchedShare`).
- XP is stored per hero and keeps accumulating at the level cap.

Note: "boss floors" counts every floor finished, not only floors with a boss. The name in the code is misleading; the formula above is what runs.

### 6.2 Levels

Total XP needed to be level L: `round(60 x L^1.35)`, and 0 for level 1 (in code: `heroLevel.ts:20`).

| Level | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|
| Total XP | 153 | 264 | 390 | 527 | 674 | 830 | 994 | 1165 | 1343 |

Level cap is 10 (in code: `heroLevel.ts:10`). A promoted hero's cap would be 20 (`heroLevel.ts:11`; levels 11 to 20 need 1528, 1718, 1914, 2116, 2322, 2533, 2750, 2970, 3195, 3424), but no live hero can be promoted (section 11), so the cap is 10 in practice.

### 6.3 What a level gives

For each level above 1, as a percent modifier on the hero's base stat (in code: `heroLevel.ts:15`, `:69-72`):

| Stat | Per level above 1 | At level 10 |
|---|---|---|
| Damage | +2% | +18% |
| Health | +3% | +27% |
| Attack speed | +0.5% | +4.5% |

Plus the stat unlocks of section 7.2. How percent and flat modifiers combine is in `02-combat.md`. When a bonus raises max health, a living hero's current health rises by the same amount.

---

## 7. Faith and the Sanctum

### 7.1 Faith

(in code: `runManager.ts:615-621`; `runFlow.ts:723`, `:993-997`)

- Faith is the gold an expedition earns, banked as it is earned. Each time the run's gold changes, the change is applied to Faith and saved at once. Dying or abandoning loses nothing already banked.
- A gain is multiplied by the Vow multiplier and rounded: `Faith += round(gain x Vow multiplier)`.
- Gold spent at the shop goblin is taken out of Faith too, at face value (not multiplied). Faith never goes below 0.
- Faith is capped at 2,000,000,000 (in code: `metaSave.ts:134`).
- Training and debug runs bank nothing.
- Gold amounts per room, chest and boss are in `01-run.md` (`EconomyData.csv GoldCombat`, `GoldElite`, `GoldRoomMult`, `GoldBoss`, `GoldTreasure`; all **PLACEHOLDER**).

**OPEN**: gains and spending that happen between two bank steps are netted first and the multiplier is applied to the net. With a Vow active this makes the result depend on timing. The port should pick one rule (recommended: multiply each gain, subtract each spend).

### 7.2 Stat unlocks (Sanctum tab)

(in code: `temple.ts:44-45`, `:71-78`; `heroLevel.ts:17`, `:75-85`; `essenceConfig.ts:75-78`, `:82-92`)

Each costs 300 Faith (`EconomyData.csv StatUnlockCost`), is bought once, and applies to the whole company for good. An unlocked stat gives every hero of a class that can use it a flat bonus:

```
bonus = per-rank value x 3 x (hero level − 1)
```

(3 = `kStatRanksPerLevel`, **DRAFT**.)

| Stat | Classes | Per-rank value | Per level above 1 | At level 10 |
|---|---|---|---|---|
| Defense | all | 0.2 points | +0.6 | +5.4 |
| Crit Chance | Fighter, Caster, Archer, Rogue | 0.005 | +1.5% | +13.5% |
| Crit Factor | Fighter, Caster, Archer, Rogue | 0.01 | +3% | +27% |
| Health Regen | all | 0.1 HP/s | +0.3 HP/s | +2.7 HP/s |
| Cooldown Reduction | all | 0.005 | +1.5% | +13.5% |
| Heal Power | Healer | 0.01 | +3% | +27% |

- A level 1 hero gets nothing from an unlock.
- Until Crit Chance or Crit Factor is unlocked, the hero sheet shows that line as "Locked" (in code: `heroSheet.ts:165-167`).
- Three more unlockable stats exist in the code but are hidden in the live game and cannot be bought: Range (reach is whole hexes, which this stat does not change), Spirit Damage and Spirit Duration (only a hidden hero uses them) (in code: `runManager.ts:814-820`, `:2107-2108`). Do not port them.

### 7.3 Sanctum upgrades

(in code: `sanctum.ts:10-30`; `runManager.ts:778`, `:1277`)

| Upgrade | Effect per rank | Ranks | Faith cost per rank | Key in `EconomyData.csv` |
|---|---|---|---|---|
| Deeper Gauge | The gauge that pays for group buffs holds 10 more (base 100, in code: `miracleGauge.ts:14`; +10 in code: `sanctum.ts:15`) | 5 | 150, 300, 600, 1200, 2400 | SanctumGaugeCosts (**DRAFT**) |
| Opening Blessing | Each expedition starts with one free Essence pick (normal rarity odds) | 2 | 500, 1500 | SanctumOpeningCosts (**DRAFT**) |

The number of ranks is the length of the cost list. The gauge and buffs are in `02-combat.md`; Essence picks in `01-run.md`.

### 7.4 Epic Essence unlocks

(in code: `sanctum.ts:17`, `:32-46`; `runManager.ts:657`, `:2048-2056`)

- Common and Rare Essences can always be offered. An Epic Essence is never offered as a new pick until it has been unlocked.
- Each unlock costs 600 Faith (`EconomyData.csv EpicEssenceUnlockCost`, **DRAFT**), once, for good.
- **OPEN (bug)**: the Sanctum is meant to list the Epic Essences of heroes the company owns plus the party-wide ones. In the live game it lists only the party-wide Epic (Overtime). The list compares an Essence's owner, which is a class id such as BasicFighter, with owned hero ids such as ftr_01, so no class Epic ever matches. The 10 class Epics (Fighter 3, Healer 2, Caster 2, Archer 1, Rogue 2) therefore stay locked for ever and never appear. The intended rule for the port is almost certainly: list an Epic when the company owns a hero of that class.

---

## 8. Vows

(in code: `vows.ts`, all numbers in code, **DRAFT**; applied at `runManager.ts:697`, `:779-784`)

Optional difficulty switches set in the Office for the next expedition. Each has a heat value.

| Vow | Effect | Heat | Appears when best floor is at least |
|---|---|---|---|
| Hasted Foes | Enemies attack 25% faster | 1 | 2 |
| Iron Hide | Elites and bosses have 30% more health | 1 | 3 |
| No Shop | Shop rooms are closed | 1 | 2 |
| Heavy Blows | Brutes and Champions hit 30% harder | 2 | 4 |

```
Vow multiplier = min(2.0, 1 + 0.15 x total heat of active Vows)
```

All four on is heat 5, x1.75. The multiplier applies to Faith gained (section 7.1) and XP (section 6.1). It does not apply to Renown, gems, gear or Sigils.

- A Vow counts only if selected and unlocked.
- Vows stay selected between expeditions until switched off.
- Vows do not apply in debug runs. They cannot be active in Training, because none is unlocked before best floor 2 and Training does not raise best floor.
- Note the unlock test is "best floor at least N" (the floor has been reached), unlike recruits and the fourth slot, which need the floor cleared.

---

## 9. Class gear

(in code: `gearUpgrade.ts`, `gearApply.ts`, `temple.ts:11-14`; `runFlow.ts:779-800`, `:953-992`; values in `GearProgressionData.csv`, all **DRAFT**)

### 9.1 What gear is

- Each class has two pieces: a weapon and an armor. Each piece has a level, starting at 0, that only goes up and is kept for ever. 10 tracks in all.
- **Weapon**: +5% Damage per level. **Armor**: +5% Health per level (`BonusPerLevel` = 0.05). Both are percent modifiers on the hero's base stat.
- Levels are only earned inside the dungeon. Faith cannot buy them. The Equipment tab shows each track as "Damage +X% from L of CAP levels".
- A level gained is saved at once and takes effect at once, including in a running fight.

### 9.2 Dungeon bands and the cap

- Each dungeon adds 20 levels (`LevelsPerDungeon`) to the cap and can only fill its own band: dungeon d covers levels 20(d−1) to 20d.
- The build has 1 dungeon (`DungeonsOpen` = 1), so the cap is 20 (+100%).
- Sockets raise a class's cap (section 10).

### 9.3 Upgrade chance

When an upgrade is applied to a class's piece at level L, on floor f of dungeon d, where E is the class's socket bonus for that slot (section 10.2, 0 without sockets):

```
cap  = 20 x d + E
sure = 20 x (d − 1) + E + 2 x f          (SureLevelsPerFloor = 2)

if L >= cap:            chance = 0
else over = L + 1 − sure
     if over <= 0:      chance = 1        (a sure upgrade)
     else:              chance = max(0.05, 0.6 ^ over)     (ChanceDecay = 0.6, MinChance = 0.05)
```

In words: on floor f an upgrade is sure until the piece reaches 2 x f levels. Each level past that multiplies the chance by 0.6, never below 5%, until the cap, where it is 0. Example on Floor 3 with no sockets: levels 0 to 5 upgrade for sure; from level 6 the chance is 60%, from 7 it is 36%, from 8 it is 21.6%.

One more check comes first, per hero: if the hero's own piece (section 10.2) is already at the dungeon cap of 20, the chance for that hero is 0, even if the class track could still climb (in code: `runFlow.ts:782`, `runManager.ts:655`).

### 9.4 How gear arrives

Which rooms pay gear is in `01-run.md`. In short: a room whose door showed the gear reward pays one piece (two if it is an Elite room); a gold chest pays one; the boss room pays the boss reward; the shop sells one weapon and one armor upgrade per shop.

**A found piece** (room or chest):

1. The slot is random, 50/50 weapon or armor.
2. If no hero in the party can gain in that slot (every chance is 0), nothing drops.
3. Otherwise the piece waits for the player to choose which hero's class receives it. The game suggests the party hero with the best chance, ties going to the lower level.
4. The player cannot give it to a hero whose chance is 0 while another party hero could gain.
5. The piece is rolled against the chance in 9.3. On success the class's level goes up by 1. On failure the piece is lost and the player is told "The upgrade did not take".

**The boss reward**: one random slot. Every class in the party gets an upgrade to that slot, each rolled on its own chance. If two party heroes share a class, the class rolls once, using the hero with the better chance. Fallen heroes count. The player makes no choice of hero: the reward shows as one pending piece that the player confirms.

**Shop gear** (director Dec 15): a sure upgrade, up to the cap. The player picks the hero as for a found piece. It lands whenever the chance is above 0 and never when it is 0. The shop marks a gear item as sold out when nobody in the party can gain in that slot. Price: 40 gold on Floor 1 plus 10% of that per floor after (`EconomyData.csv ShopGearPrice`, `ShopPriceGrowth`; details in `01-run.md`).

### 9.5 Files that are not the live rules

- `GearData.csv` is a **PLACEHOLDER** stub (per-hero items at 50 gold for the hidden heroes). No code reads it. Ignore it.
- `EconomyData.csv TempleGearCosts` and `TempleGearBonusPerLevel` belong to an old mode where Faith bought 5 gear levels at 10% each. Not in the live game. Ignore them.

---

## 10. Sockets and Sigils

(in code: `sigils.ts`; `runManager.ts:446-475`; values in `GearProgressionData.csv` and `SigilData.csv`)

### 10.1 Summary

A hero's own weapon or armor can open a socket once it is at the cap. A socket holds one Sigil: a permanent passive effect for that hero. Sigils are found in the dungeon, gain ranks by being carried through rooms, and spare copies can be merged.

### 10.2 Sockets

- Sockets belong to a hero and a slot. Each piece can have 1 socket (`SocketsPerPiece`); a second becomes possible once the build has 3 dungeons (`SecondSocketDungeon`). With 1 dungeon: at most one weapon socket and one armor socket per hero.
- **A hero's own piece level** = min(20 x DungeonsOpen, class level − 4 x that hero's sockets in that slot), never below 0 (`SocketLevelCost` = 4). This is the level used for the hero's stat bonus.
- **Opening a socket** is allowed when the hero has fewer sockets in that slot than the maximum and the hero's own piece level is at the dungeon cap. It costs no Faith. It cannot be undone.
- The cost is levels: after opening, that hero's piece counts 4 levels lower (20 becomes 16, so +80% instead of +100%). The class level itself does not change, so classmates without a socket are unaffected.
- **Cap raise**: the class's cap for that slot rises by 4 for each socket of its most-socketed hero in that slot (`E` in 9.3; with one dungeon, 20 becomes 24). The socketed hero can then earn the 4 levels back in the dungeon. Classmates without a socket stay at 20, because a hero's own piece never counts above the dungeon cap.
- E is also added to the sure range in 9.3, so the regained levels follow the same floor rule shifted up by 4.

### 10.3 Owning Sigils

- The collection belongs to the company. Every Sigil found is a separate copy with its own rank progress. The player sees only the Sigil's name; unsocketed copies of the same type and rank stack as "Name x2".
- A Sigil is a weapon Sigil or an armor Sigil and only fits a socket of that kind.
- A copy sits in at most one socket. A hero cannot carry two copies of the same type.
- Placing, moving and removing a Sigil is free and unlimited, in the Office only.

### 10.4 Finding Sigils

Only normal expeditions (not Training or debug). A found Sigil is saved at once.

| Source | Chance | Key in `GearProgressionData.csv` |
|---|---|---|
| The company's first ever win over the dungeon boss | sure | SigilBossFirstClear = 1 |
| Each later boss win | 25% | SigilBossChance (**DRAFT**) |
| Each Elite room cleared | 3% | SigilEliteChance (**DRAFT**, marked as an open question in the data) |
| Shop | Each floor's shop has a 10% chance to also sell one Sigil, for 250 gold on any floor | ShopSigilChance, ShopSigilPrice, ShopSigilPriceGrowth = 0 |

Which type: from the current dungeon's set, one the company owns no copy of if there is any (picked uniformly), otherwise any of the set (uniformly). All 10 Sigils are in dungeon 1's set. The shop's roll is fixed per floor by the run seed, so re-entering does not reroll it.

### 10.5 Ranks

- A copy counts the rooms cleared while it is socketed on a hero who is in the expedition's party. Every cleared room counts, saved as it happens.
- `rank = min(10, 1 + floor(rooms / 40))` (`SigilMaxRank` = 10, **DRAFT**; `SigilRoomsPerRank` = 40). Rank 10 needs 360 rooms.
- Each rank above 1 adds 5% of the rank-1 value to the Sigil's main value: `value x (1 + 0.05 x (rank − 1))` (`SigilRankGrowth`, **DRAFT**). Rank 10 is +45%.
- At rank 10 the Sigil's second effect switches on.

### 10.6 Merging

- A spare copy can be merged into another copy of the same type. The spare must be unsocketed, and the target must be below rank 10.
- Result: `target rooms = target rooms + spare rooms + 40`. So a merge is worth one rank plus whatever the spare had earned. The spare is destroyed.
- The Merge button takes the unsocketed copy with the least progress. It needs two taps: the first shows the resulting rank and warns about any rooms wasted past rank 10.

### 10.7 The Sigils

(`SigilData.csv`; all **DRAFT**. "Main value" grows with rank as in 10.5. How each one works in a fight is in `02-combat.md`.)

| Sigil | Slot | Effect | Main value at rank 1 | Fixed values | Rank 10 adds |
|---|---|---|---|---|---|
| Severing Edge | Weapon | Every 4th hit on the same enemy opens a wound that deals a share of its max health per second for 4 s | 3% per second | 4 hits, 4 s | Wounds stack up to 3 |
| Chain Spark | Weapon | A kill arcs to the nearest enemy within 2 hexes for a share of the killing blow | 50% | 2 hexes | The arc can jump twice |
| Hunter's Mark | Weapon | The hero's first target each fight takes extra damage from the whole party | +8% | | The mark moves to a new target when the marked enemy dies |
| Opening Strike | Weapon | The hero's first hit of each fight deals extra damage | +60% | | It also stuns for 1 s |
| Vanguard's Call | Weapon | Extra damage while no ally stands between this hero and the nearest enemy | +10% | | Also +10% attack speed while it holds |
| Bulwark Stone | Armor | The hero takes less damage; allies on adjacent hexes take less too | 8% self | 4% for allies, and this one also grows with rank | The allies' share doubles |
| Second Wind | Armor | Once a fight, at 25% health, heals a share of max health over 3 s | 30% | 25% threshold, 3 s | Also shields 15% of max health for 3 s |
| Rooted | Armor | After 2 s without moving, gains defense | +12 defense | 2 s | Immune to slows while rooted |
| Last Rally | Armor | When an adjacent ally falls, gains damage and attack speed for 6 s | +15% | 6 s | Also heals 10% of max health |
| Lifeward | Armor | Heals this hero receives also shield the nearest ally for a share of the heal, for 3 s | 25% | 3 s | The shield lasts twice as long |

Bulwark Stone is the only Sigil whose second value also scales with rank (in code: `sigils.ts:63`, `:226`). Second Wind's rank-10 shield numbers (15%, 3 s) exist only in its text, not in a data column.

---

## 11. Promotion and class branches (on hold)

(in code: `promotion.ts`; `EconomyData.csv PromotionFee`)

What exists in the code:

- A hero at level 10 may pay 800 Faith (`PromotionFee`, **DRAFT**) to take one of two branches of their class. The choice is permanent. It raises the hero's level cap from 10 to 20 and adds a fixed set of stat modifiers.
- Branches are defined only for four of the hidden heroes (Warrior: Bulwark or Vanguard; Mage: Arcanist or Stormcaller; Priest: Cleric or Inquisitor; Assassin: Duelist or Shade).

What that means for the live game:

- **No roster hero or basic class has branches**, so nobody can be promoted, the fee is never charged, and every hero stops at level 10. XP earned past level 10 is kept and would count if the cap were lifted later.
- **OPEN**: the whole feature for the 5 basic classes: branch names, what a branch changes (stats, abilities, the Essence pool), whether the choice is per hero or per class, the fee, and the level 11 to 20 curve and growth. Do not port the hidden heroes' branches. Keep room in the save for "hero id -> branch id".

---

## 12. The hero sheet and help text

Hero sheet (Heroes tab) (in code: `heroSheet.ts`, `runManager.ts:2143-2177`): for each of the 20 heroes it shows name, class role, owned or not, in the party or not, level and XP into the level, six stat lines, and the skills (attack, ability, class passive, personal passive) with their text from `SkillText.csv` and `PassiveData.csv`.

- The stats are what the hero would start a fight with: class base + level growth + stat unlocks + the hero's own gear level. No in-run Essences or buffs. The game builds a real combat unit to read them, so the screen cannot disagree with combat. The port should do the same.
- Stat lines: Health (whole number), Damage (one decimal), Attack Speed ("1.00/s"), Defense ("30%"), Crit Chance (one decimal %, or "Locked"), Crit Factor (whole %, or "Locked").
- A hero not yet owned shows one of: "Joins the company after Training" (a starter), "Clear Floor N to meet them" (unlock floor not met), "Recruit with permits (Recruit tab)".

Help text (in code: `helpTips.ts`):

- The Office's how-to-play panel has 4 short lines (`helpTips.ts:174-179`).
- Four first-time tips, each shown until dismissed: `party` (on the Heroes tab), then during an expedition `essence` (while an Essence pick is open), `miracles` (once a buff has become affordable; titled "Buffs"), `crystal` (otherwise). One at a time, in that priority. No tips during Training; the coach replaces them.
- Dismissed tips are stored outside the meta save, per browser (`src/game/localStore.ts:95`).
- The wording is **DRAFT**.

---

## 13. The meta save

(in code: `metaSave.ts`; storage in `src/game/saveSlots.ts`)

### 13.1 Format

Plain text, one `key=value` per line. The first real line must be `TolMeta=<version>` or the file is rejected (kept aside as corrupt, and the game starts fresh). Blank lines and lines starting with `#` are skipped. Unknown keys are ignored. A value that cannot be read keeps its default. Lists are joined with `|`; maps are `key:value` pairs joined with `|`.

The current version is 5 (in code: `metaSave.ts:133`). The game keeps 9 save slots; each slot holds this meta text, the run save (`01-run.md`) and a small info card.

The meta is saved after every Office action and, during an expedition, whenever Faith, best floor, gear, Sigils or Sigil rooms change.

### 13.2 Fields

| Save key | Holds | Default | Limits on load | Used in the live game |
|---|---|---|---|---|
| `TolMeta` | version | | at least 1 | yes |
| `faith` (v1 name: `gold`) | Faith | 0 | 0 to 2,000,000,000 | yes |
| `partyGold` | old party wallet | 0 | 0 to 2,000,000,000 | no (saved, never used) |
| `priestUnlocked` | old flag | 0 | 0 or 1 | no |
| `bestFloor` | deepest floor reached | 0 | 0 to 100,000 | yes |
| `activeParty` | party, hero ids | empty | 8 entries | yes |
| `recruits` | recruited hero ids | empty | no repeats | yes |
| `tutorial` | Training 1 done | 0 | 0 or 1 | yes |
| `training2` | Training 2 done | 0 | 0 or 1 | yes |
| `tutorialReward` | Training permit paid | 0 | 0 or 1 | yes |
| `slot4` | fourth slot unlocked | 0 | 0 or 1 | yes |
| `permits` | permits held | 0 | 0 to 1,000,000 | yes |
| `renown` | Renown toward the next permit | 0 | 0 to 1,000,000 | yes |
| `permitsEarned` | permits earned from Renown so far | 0 | 0 to 1,000,000 | yes |
| `recruitOffer` | the offer waiting for a choice | empty | 8 entries; only real, unhired recruits kept | yes |
| `recruitRolls` | offers drawn so far | 0 | 0 to 1,000,000 | yes |
| `saveSeed` | this save's random seed (1 to 2,147,483,647, set once) | 0 | 0 to 2,147,483,647 | yes |
| `notices` | pending Office notices | empty | no repeats | yes |
| `gearLevels` | `Class.Slot:level`, e.g. `BasicFighter.Weapon:12` | empty | 0 to 1000 | yes |
| `heroXp` | `heroId:xp` | empty | 0 to 100,000 on load (2,000,000,000 when earned) | yes |
| `sanctum` | `Gauge:rank`, `Opening:rank` | empty | 0 to 1000; read as no more than the rank count | yes |
| `sigils` | `Type#copy:rooms`, e.g. `SeveringEdge#2:85` | empty | 0 to 100,000 | yes |
| `sockets` | `heroId.Slot.n:copy`, `-` for an empty socket, e.g. `ftr_01.Weapon.1:SeveringEdge#1` | empty | | yes |
| `bossKills` | dungeon boss wins | 0 | 0 to 1,000,000 | yes |
| `cardUnlocks` | unlocked Epic Essence ids | empty | no repeats | yes |
| `vows` | selected Vow ids | empty | no repeats | yes |
| `heroPath` | `heroId:branchId` | empty | | no (promotion on hold) |
| `unlockedStats` | unlocked stat names | empty | no repeats | yes |
| `masterVolume` | 0 to 1, four decimals | 1.0 | clamped | setting |
| `defaultSpeed` | 1, 2 or 4 | 1 | | setting |

Keys from `recruits` to `notices`, and `sigils`, `sockets`, `bossKills`, are written only when not at their default. "Reset progress" clears everything except the two settings; a new save seed should then be drawn (one of the two reset paths in the code forgets to, see `runManager.ts:2124-2130` against `:2309-2315`; testing builds only).

### 13.3 Version history and migrations

| Version | What changed | On loading an older file |
|---|---|---|
| 1 | First format. Faith was saved as `gold`. | `gold` is still read as Faith. |
| 2 | Added `partyGold`. | Nothing. |
| 3 (Nov 30) | Hero XP, stat unlocks, Sanctum, Essence unlocks, Vows, promotion path. The old Faith-bought stat blessings and Party Luck were removed. | A file below v3 that has `statLevels` or `partyLuck` gets every Faith point they cost refunded, once (in code: `legacyBlessings.ts`, `metaSave.ts:331-334`). |
| 4 (Dec 9) | New-player keys: Training, fourth slot, permits, Renown, offers, save seed, notices. | A file below v4 that has played (best floor above 0, or any XP, or any recruit) is marked past both Trainings and given the Training permit. If its best floor is above 3 the fourth slot is unlocked. A file that never played starts with Training. (in code: `metaSave.ts:185-197`) |
| 5 (Dec 9) | Training 2. | A file below v5 with Training 1 done is marked past Training 2 as well. |

Changes made since v5 without a new version number, each repaired on load:

- **Any file**: if Training 2 is marked done, Training 1 is marked done.
- **Gear per class (Dec 14)**: gear was keyed by hero id. Each such entry moves to the hero's class at the highest level any hero of that class had, no higher than the dungeon cap (in code: `temple.ts:18-31`).
- **Sigil copies (Dec 14)**: a Sigil saved by bare type id becomes copy `#1`, and sockets that held it follow. Unknown Sigil ids are dropped.
- **Sockets per hero (Dec 14)**: the first layout keyed sockets by class and removed 4 class levels. Such sockets are closed and the 4 levels are given back, up to the cap.
- **Socket repair**: a socket is closed if its number is not 1 to the allowed maximum or has a gap below it. A socket is emptied if it holds a Sigil that is unowned, of the wrong kind, or already in another socket. (in code: `sigils.ts:145-176`)

For the port: a fresh Unreal save needs none of these migrations. Only the field list in 13.2 and the two rules "an offer on file keeps only heroes still recruitable" and "Training 2 done implies Training 1 done" matter.

---

## 14. Open items in one place

| # | Item | Status |
|---|---|---|
| 1 | Class Epic Essences cannot be unlocked in the live game (7.4) | OPEN, bug |
| 2 | Promotion and branches for the basic classes; level cap 20 (11) | OPEN, on hold |
| 3 | Faith with a Vow active: gains and shop spending are netted before the multiplier (7.1) | OPEN |
| 4 | Recruit unlock floors and offer weights: rules exist, data is all 0 and 1 (2.1) | OPEN |
| 5 | Training 2's "change the party first" is enforced only by the Office screen (4) | port should enforce in rules |
| 6 | XP, level growth, Vows and stat-unlock scaling live in code, not in CSV (6, 7.2, 8) | DRAFT values; move to data in the port |
| 7 | Gear and Sigil numbers (9, 10) | DRAFT |
| 8 | Sanctum costs, Epic unlock cost, promotion fee (7, 11) | DRAFT |
| 9 | Fourth slot floor (3) | DRAFT |
| 10 | `GearData.csv`; gold amounts in `EconomyData.csv` | PLACEHOLDER |
| 11 | Second socket per piece from dungeon 3; dungeons 2+ and their Sigil sets | not built (only dungeon 1 exists) |
| 12 | Gauge naming: "Miracle Gauge" (Sanctum), "blessing gauge" (Training), "Buffs" (tip) | OPEN, pick one player-facing word |
