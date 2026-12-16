# 01 - The expedition (run) layer

Rules spec for the Unreal port. This file covers one expedition from start to end: floors, doors, rooms, rewards, the shop, the Miracle Gauge and group buffs, Essence offers, run end, run saves and the random streams.

Companion files in this folder: `02-combat.md` (the fight itself), `03-meta.md` (Faith, Office, Sanctum, Vows, roster, Renown, hero XP, gear and sigil ownership), `04-data.md` (CSV tables).

Source files: `src/core/runFlow.ts`, `floorGenerator.ts`, `runConfig.ts`, `runState.ts`, `runSave.ts`, `rng.ts`, `buffs.ts`, `miracleGauge.ts`, `runStats.ts`, `expeditionReport.ts`, `economyData.ts`, `runManager.ts`. Line numbers are from branch `beta` on Dec 16.

Status words used below:

- **DRAFT**: the director set it, tuning expected.
- **PLACEHOLDER**: a programmer's stand-in, not a design decision.
- **OPEN**: the code and the notes disagree, or the rule looks unintended. See section 16.

---

## 1. Words

| Player sees | Code says | Meaning |
|---|---|---|
| Expedition | run | One trip into the dungeon. |
| Essence | card (`cards.ts`, `CardDeck`, `grantPick`, `cardRng`) | An ability-changing upgrade picked 1 of 3. Lasts one expedition. |
| Rank Up | rank pick (`kind: 'rank'`) | Raises an owned Essence one rank (I, II, III). |
| Faith | `meta.gold` | The permanent currency. |
| Gold | `run.gold` | Gold earned this expedition. It is banked as Faith the moment it is earned (section 11). |
| Gems | `gems` | In-run currency. Lost at run end. |
| Blessing / group buff | `BuffOffer`, `buffs.ts` | A party buff paid for with the Miracle Gauge. |
| Perk | shop "buff" (`kShopBuffs`) | A run-long stacking bonus bought with gems. Not the same thing as a group buff. |
| Recovery room | `RoomType.Rest` | A room with no fight: revive one hero or heal the party. |
| Ascend | `teleport()` | Use the crystal to go to the next floor. |
| Goblin / shop | `RoomType.Shop` | The gold goblin's shop room. |

Warning: the code also has a number called `essence` (`run.essence`, `essencePerKill`). That is an old currency. It is dormant (section 15). When this spec says Essence it means the pick-1-of-3 upgrade.

---

## 2. Live configuration

The game runs `liveRunManagerOptions` (in code: `runManager.ts:269`) plus `setPlacementMode(true)` (`RunScene.ts:76`).

| Option | Live | What it does at the run level |
|---|---|---|
| `enemyMult` | 1.1 by default (URL parameter `mult`, in code: `src/game/params.ts:42`) | Passed to combat. See `02-combat.md`. |
| `castTimes` | on | Combat. |
| `companyRoster` | on | The party is roster characters. See `03-meta.md`. |
| `priestFromStart` | on | No effect on floors in the live game (the small first floor is off, see below). |
| `gearChoice` | on | Found gear waits for the player to pick a hero. |
| `permanentGear` | on | Gear upgrades are permanent levels with a chance to land. |
| `treasureChest` | on | No visible effect: no chest room survives generation (section 15). |
| `cards` | on | Essence picks are on. This also changes floor generation (next table). |
| `shop` | on | A Shop door on floors 1 to 9. Gems are earned. Off when the No Shop vow is active. |
| placement | on | Every fight room pauses before the fight so the party can be placed. |

Also always set for a live run (in code: `runManager.ts:684-719`, `runManager.ts:394`):

| Setting | Value | Source |
|---|---|---|
| Recovery rooms | on | `setRecoveryMode(true)`, `runManager.ts:693` |
| Boss room | the Goblin Champion alone | `championBoss = true`, `runManager.ts:394` |
| Rooms per floor (depth) | 8 | in code: `floorGenerator.ts:150` |
| Shop frequency | every floor (`shopEvery = 1`) | in code: `runFlow.ts:608` |
| Reward weights | gold 35, Essence 25, gear 20, recovery 20 | in code: `runFlow.ts:613` |
| Chest schedule | on | `setCardMode`, `runFlow.ts:331` |
| Small first floor ("tutorial floor") | off (`tutorialFloor = 0`) | `runFlow.ts:333` |
| Room type weights | one tier for all floors: Combat 45, Elite 20, Treasure 10 | `runFlow.ts:334`, `floorGenerator.ts:165` |
| Party Luck | all zero | never set in the live game |

### Where tests and soaks differ

- `makeRunManagerOptions()` defaults: every option above is off and `enemyMult` is 1.3. Most unit tests use this.
- A bare `RunFlow` (flow tests): no shop, no Recovery rooms (weights 35/25/20/0), no Essence picks, no chest schedule, the small Grunt-only first floor is on, two room-weight tiers, gear goes to a random hero and always lands, rooms pay the old flat gold.
- `npm run soak` (default) runs the live options through a player bot (`liveSoak.ts`), so it matches the game. `--legacy` runs the old non-live path (`autoRun.ts`).
- Headless runs have `teleportDelay = 0`. The HUD sets 1.5 s (in code: `hud.ts:1714`, tunable).
- Auto (a bot that walks the rooms) is a test tool. No HUD control starts it.

### Special runs

| Run | Differences |
|---|---|
| **Training** (stages 1 and 2) | One floor. Rooms, packs and door rewards come from `data/TutorialData.csv` by depth. No Elites, shop, Recovery rooms, waves, flankers or spawn patterns. Gear found is temporary (run only) and always lands. A lost fight does not end the run; the room is retried. Never saved. Pays nothing into the save except its own completion reward. Enemy stats times `ProgressionData.csv: TutorialEnemyMult` (0.8). Ascend from the last room is Victory. See `03-meta.md`. |
| **Debug runs** (floor 10 start, shop test room) | Testing builds only. No payout, never saved. Not specified here. |

---

## 3. Run start

Order of operations (in code: `runManager.ts:1264-1307`, `runFlow.ts:283-324`):

1. Pick the run seed. If none is given: a random positive integer below 2^53 (section 14).
2. Build a fresh run flow. Apply the live settings from section 2.
3. Shop mode is on unless the No Shop vow is active.
4. The party is the save's active party, in order (3 heroes, 4 once the fourth slot is unlocked; `ProgressionData.csv: StartingPartySlots`, `MaxPartySlots`).
5. Generate floor 1 from the seed (section 4). The party stands in the start room.
6. Reset run counters: gold 0, gems 0, potions 0, perks none, Essences none, kills 0, rooms cleared 0.
7. Seed the gear, sigil and Essence-offer streams (section 14).
8. Enter the start room. It is a fight room, so its fight becomes pending.
9. Seed the group-buff stream and roll the first three buff offers (section 9).
10. Opening Blessing: one free new-Essence pick per Sanctum rank, rare bonus 0 (in code: `runManager.ts:1277`; ranks and costs in `03-meta.md`).
11. Bank any gold change, then start the pending fight (placement pause first).
12. Take the first run save (no unit health stored; a resume starts this room at full health).

The Miracle Gauge starts at 0.

---

## 4. Floor generation

A run has 10 floors. Floors 1 to 9 are route floors. Floor 10 is the boss floor. The run ends in Victory when the party Ascends from floor 10 (`endRunAfterBossFloor`, in code: `runConfig.ts:79`).

A floor is generated from `(runSeed, floorNumber, config)` alone. It is never stored. The same inputs must give the same floor.

Boss floor rule: `floorNumber % 10 == 0` (`bossInterval = 10`, in code: `floorGenerator.ts:154`).

### 4.1 Shape of a route floor

The floor is a tree of rooms. Depth 1 is the start room. Every door leads to a different room one step deeper. There is no way back: the door a party came in by is a wall once inside. The floor is 8 rooms deep (`kRoomsPerFloor`). Every room at depth 8 is a last room and holds the crystal.

Rooms get ids in creation order (breadth first: the start is 0, then its children in door order, and so on). All later passes walk rooms in id order. The grid position of a room is only for drawing the room next door; rooms may share a grid cell.

Build order (map stream, in code: `floorGenerator.ts:376-428`):

1. Room count: `nextInt(8, 8)`. No random draw happens when min equals max.
2. Start room shape: `nextInt(0, 7)` picks one of 8 shapes in this order: 4 corners (2 doors), then 4 three-ways (3 doors). Bit masks N=1, E=2, S=4, W=8: `1001, 0011, 1100, 0110, 1011, 1110, 1101, 0111` (binary, bit 0 = North). So the start has 2 or 3 doors, 50/50.
3. Take rooms from a queue, start first. For each room with depth below 8:
   - Start room: its doors are the set bits of its shape, in N, E, S, W order.
   - Other rooms: list the three directions that are not the entry door, in N, E, S, W order. Shuffle (Fisher-Yates from the end: `j = nextInt(0, 2)` swap with index 2, then `j = nextInt(0, 1)` swap with index 1). Then roll `chance(0.15)` (in code: `floorGenerator.ts:369`): true keeps 3 doors, false keeps the first 2. Sort the kept doors N, E, S, W.
   - Create one child per door, in that order, and add it to the queue.
4. Mark every depth-8 room as a last room with the crystal.

A floor has roughly 2^7 or more last rooms. Only the route the party takes is ever entered. When the party enters a room, every room it can no longer reach is dropped (`pruneFloor`); ids never change.

Door directions use screen axes: North is y-1, South is y+1, East is x+1, West is x-1.

### 4.2 Room types (first pass)

Rolled on the map stream, in id order, start room excluded (the start is always Combat). In code: `floorGenerator.ts:487-504`.

Weights: Combat 45, Elite 20, Treasure 10 (normalised to 60% / 26.7% / 13.3%). One `pickWeighted` draw per room.

Then the roll is corrected, in this order:

- An Elite becomes Combat if any of these is true:
  - Elites are not allowed on this floor. They are allowed from floor 3 (`eliteMinFloor = 3`, in code: `floorGenerator.ts:161`).
  - The route down to the parent already holds the cap of Elites. Cap = `max(1, floor(0.2 x 8)) = 1` per route (`eliteMaxFraction = 0.2`, in code: `floorGenerator.ts:160`).
  - The parent is an Elite.
  - It is the last door of its group and every door before it is an Elite.
- A Treasure becomes Combat if the parent is a Treasure, or it is the last door of its group and every door before it is a Treasure.

"Group" means the doors of one parent room.

Treasure is only a marker during generation. No Treasure room survives (step 4.6).

### 4.3 Helper: offer at a depth

Shops, scheduled chests and the forced Elite all use the same helper (`offerAtDepth`, in code: `floorGenerator.ts:508-522`):

- Input: a wanted depth, an action, and an optional list of depths to stay away from.
- Try up to 8 depths: `d = 2 + ((depth - 2 + step) mod 6)` for step 0, 1, 2... So it walks depths 2 to 7 and wraps.
- Skip a depth that is within 1 of a depth in the stay-away list.
- At depth `d`, look at every parent room (depth `d - 1`) that has 2 or more doors and has no Treasure or Shop child yet. In that group pick the first child, in door order, that is Combat and not a last room. Apply the action to it.
- If at least one group had such a child, stop and return `d`. Otherwise try the next depth.

So the thing is offered in every door group at one depth, never behind a lone door, and never in a last room.

### 4.4 The shop

Live rule: every route floor has a shop depth (in code: `floorGenerator.ts:525-528`).

`depth = 2 + ((floorSeed x 2654435761) >> 7) mod 6`

The product is NOT cut to 64 bits before the shift (the code uses unbounded integers). Use 128-bit maths in the port. The same applies to every hash formula in 4.5 and 4.7.

Call the helper with that depth. The action turns the room into a Shop.

A door group that holds a rolled Treasure room gets no Shop (the helper skips it), so a few routes can miss the shop on a floor.

No shop when the No Shop vow is on, in Training, or on the boss floor.

### 4.5 Scheduled chests

Live rule (`chestSchedule`, in code: `floorGenerator.ts:544-562`):

1. Every rolled Treasure room becomes Combat.
2. Pick the chest list:
   - Floor with a Shop: metals `[copper, gold]`, bands `[0.35, 0.75]`.
   - Floor without a Shop (No Shop vow): metals `[silver, copper, gold]`, bands `[0.25, 0.55, 0.80]`.
3. Shuffle the metals with a hash, not a stream. `hh(k) = (((floorSeed + (k + 1) x 7919) x 2654435761) >> 7) mod 1000003`. For `i` from the last index down to 1: `j = hh(i) mod (i + 1)`, swap `i` and `j`.
4. For each band in order: `depth = min(7, max(2, round(1 + 7 x band)))`. Round is half-up. For depth 8 floors that gives depths 3 and 6 (shop floor) or 3, 5 and 7 (no shop).
5. Call the helper with that depth and the depths already used as the stay-away list. The action marks the room Treasure with the band's metal. Remember the depth that was used.

Meaning of the metals (applied in 4.7): gold = a gear reward, silver = a new Essence, copper = a Rank Up.

All bands and constants here are in code and DRAFT.

### 4.6 Keep an ordinary fight in every group

For every room with doors: if none of its children is Combat, turn one into Combat. Preference: the first Elite, else the first Treasure, else the first child. Clear its chest metal. In code: `floorGenerator.ts:566-571`.

### 4.7 Rewards behind doors

In code: `floorGenerator.ts:576-612`. Order matters.

1. Every Treasure room becomes a Combat room with a reward: silver or copper gives `essence` (copper keeps its copper flag), otherwise `gear`.
2. Every Shop room gets the reward `shop`.
3. **The forced Elite.** Only on floors 3 and up:
   - `h = (((floorSeed x 40503 + 977) x 2654435761) >> 9) mod 1000003`
   - `lo = max(2, ceil(8 x 0.3)) = 3`, `hi = min(7, max(lo, floor(8 x 0.7))) = 5`
   - `depth = lo + (h mod (hi - lo + 1))`, so depth 3, 4 or 5.
   - Call the helper. The action turns the picked room into an Elite only if all of these hold: no parent is an Elite; the Elite count on the route down to it, plus it, plus the most Elites on any route below it, is within the cap (1); and its group has another Combat room.
   - The picked room can be a former chest room. It keeps its reward and becomes an Elite paying that reward at Elite rates.
   - The helper counts a group as served even when the check fails, so a route can have no forced Elite.
4. **Random rewards.** A separate reward stream (section 14). For every fight room (Combat or Elite) without a reward, in id order:
   - The start room pays `gold`. No draw.
   - Otherwise try up to 4 times: `pickWeighted([35, 25, 20, 20])` over gold, essence, gear, recovery.
     - If it is recovery and recovery is not allowed here, try again.
     - If no sibling door already shows this reward, accept it and stop.
     - Otherwise try again. After the 4th try the last pick stands, even if a sibling shows the same.
   - If the final pick is recovery and it is not allowed, it becomes gold.
   - Recovery is allowed when: the room is Combat (not Elite), depth 3 or more, not a last room, its parent is not a Recovery room, and a sibling is a fight room.
   - A recovery pick turns the room into a Recovery room (no enemies).
   - An essence pick draws one more number (`chance(copperShare)`). `copperShare` is 0 in the live game, so the draw happens and is always false. Keep the draw or the stream shifts.

Siblings here are the other doors of the same parent. Their rewards count only if already set (lower ids, shops, former chests).

### 4.8 Enemy packs and reinforcement waves

Map stream again, continuing after step 4.2. Every room in id order (in code: `floorGenerator.ts:615-634`):

| Room type | Pack size | Source |
|---|---|---|
| Combat | 2 to 4 | in code: `floorGenerator.ts:168-169` |
| Elite | 4 to 5 | same |
| Recovery, Shop | 0 (no draws at all) | same |

1. Size: `nextInt(min, max)`.
2. For each enemy: `pickWeighted` over Grunt 40, Brute 20, Archer 25, Shaman 15 (in code: `floorGenerator.ts:170`). The pack is stored as a count per type. In a fight the enemies are listed type by type: Grunts, Brutes, Archers, Shamans.
3. Reinforcements: an Elite always has a wave. A Combat room that is not the start room rolls `chance(0.3)` (in code: `floorGenerator.ts:177`).
4. If it has a wave: 2 enemies, each `pickWeighted` with the same weights (in code: `floorGenerator.ts:178`).

The room type used here is the final one, after sections 4.4 to 4.7.

### 4.9 The boss floor

Two rooms (in code: `floorGenerator.ts:440-472`):

- Room 0: the Boss arena. It is the start room. One door East.
- Room 1: the Exit room. It holds the crystal. No enemies.

The map stream still rolls a 5-enemy pack for the arena (size `nextInt(5, 5)`, no draw; then 5 `pickWeighted` draws). The live game ignores that pack: the fight is the Goblin Champion alone (`kChampionName`, see `02-combat.md`). It calls its own reinforcements. No wave, no flankers, spawn pattern Scattered.

No shop, no rewards behind doors, no Recovery room.

### 4.10 What a floor looks like in the live game

Per route on floors 1 to 9, as a rule of thumb:

- 8 rooms deep; every room offers 2 doors (15% of rooms: 3).
- Depth 1: a Combat room paying gold.
- One depth (2 to 7): a Shop door.
- Depth 3 and depth 6 (or the next free depth): a Rank Up door and a gear door, in either order.
- Floors 3+: one Elite door at depth 3, 4 or 5, plus rolled Elites elsewhere, at most 1 Elite on any route.
- Every other door: gold, Essence, gear or Recovery by weight, different from its siblings when possible.
- Depth 8: a fight room with the crystal.

---

## 5. Moving through a floor

Rules (in code: `runFlow.ts:810-817`, `1015-1070`):

- Doors open only when the current room is cleared and no fight is pending.
- The party can only go to a child of the current room.
- Entering a room marks it visited, marks its children as known, and prunes unreachable rooms.
- A door shows what is behind it before the party goes in: the reward (gold, Essence, Rank Up when copper, gear, Recovery, shop) and whether it is an Elite.
- Entering a room with the crystal sets "crystal found".

What entering does, by type:

| Room | On entry |
|---|---|
| Combat, Elite, Boss | A fight becomes pending (section 6). If the room has no enemies and no wave it is cleared at once. |
| Recovery | Nothing moves until the player takes the recovery (section 7.3). |
| Shop | The Shop button appears. The panel opens when the player taps it (section 8). |
| Exit | Cleared at once. Every fallen hero is revived at 20% of max health (in code: `runSim.ts:59`). |

The game holds still (no timers, no fight steps) while an Essence pick is on screen, while the shop panel is open, and while a Recovery choice is waiting (in code: `runManager.ts:1120-1121`).

### Ascend

Allowed when: the run is active, no fight is pending, the crystal is found, the party is in a crystal room, and on the boss floor the boss is dead (in code: `runFlow.ts:553-562`). There is no kill quota.

Pressing Ascend charges the crystal for the teleport delay (1.5 s on the HUD), then:

- On the boss floor: the run ends in Victory.
- Otherwise, in this order (in code: `runFlow.ts:916-921`, `runManager.ts:1681-1697`):
  1. Generate the next floor. Floor number +1.
  2. Reset per-floor state: cleared rooms, crystal found, boss killed, floor kills, shop stock sold.
  3. Grant one new-Essence pick, rare bonus 0 (the floor-clear pick).
  4. Enter the new start room (fight pending).
  5. Bank gold, reset once-per-floor Essence effects in combat, take a run save.
  6. Start the fight (placement pause first).

Nothing is healed or revived on Ascend. Health, fallen heroes, the gauge, buffs, potions, perks, gems and Essences carry over.

---

## 6. Fights at the run level

### 6.1 Fight spec

When a fight room is entered the run builds a fight spec (in code: `runFlow.ts:1071-1091`):

| Field | Value |
|---|---|
| enemies | The room's pack, type by type. The Boss room: the Goblin Champion alone. |
| seed | The fight seed (section 14). |
| flankers | Some Grunts of the opening pack become Cutthroats. From floor 2 (`PlacementData.csv: FlankerFromFloor`), each Grunt in order has a 35% chance (`FlankerChance`), at most 2 per room (`FlankerMaxPerRoom`). Not in Training or the Boss room. Waves keep their Grunts. All DRAFT. |
| spawn pattern | Front 50, Pincer 30, Scattered 20 (`PlacementData.csv: SpawnFrontWeight`, `SpawnPincerWeight`, `SpawnScatterWeight`; Pincer from floor `PincerFromFloor` = 1). Training and Boss rooms: Scattered. DRAFT. |
| wave | If the room has reinforcements: they arrive at a whole number of seconds, `nextInt(6, 12)` (in code: `runConfig.ts:77-78`). |

Terrain hexes are rolled too but `PlacementData.csv: TerrainRoomChance` is 0, so no room has any.

### 6.2 Fight start

Order (in code: `runManager.ts:1582-1630`, `1015-1029`):

1. First fight of the run: create the combat sim with the fight seed and add the party. Later fights reuse the same sim: health, deaths, cooldown state and the gauge carry over (`02-combat.md`).
2. While the party walks to the next room, that room's enemies already stand in it.
3. Set the spawn pattern, add the enemies, schedule the wave.
4. **Placement pause.** Enemies are snapped to hexes outside the party zone. Living heroes are snapped to hexes in the party zone, next to the door they came in by. The player drags heroes inside the zone (a hero dropped on another swaps places). The fight starts when the player presses Start Fight. Every fight room pauses, the first room and the boss included. Hex and zone details: `02-combat.md`.
5. On start: load the perk totals, the potion belt (`charges`, `PotionBelow`, `PotionHeal`), then the running group buffs, then Essences, gear, sigils and hero levels.

### 6.3 Each kill

Counts toward floor kills and run kills. (It also adds old Essence points; dormant.)

### 6.4 Fight end

Order (in code: `runManager.ts:1699-1744`, `runFlow.ts:855-902`):

1. Won, not the Boss room: fallen heroes stay fallen. There is no free revive after a fight.
2. Lost (party wiped, or the fight timed out): the run ends as Wiped. The cause is the first hero death and its killer. Stop here.
3. Write the potion charges left back to the belt.
4. Every running group buff loses one room; buffs at 0 end; empty offer slots refill (section 9).
5. Mark the room cleared. Rooms cleared +1. Elite: Elites cleared +1. Boss: bosses cleared +1.
6. Elite or Boss: draw two numbers from the sigil stream (a drop roll and a pick roll). Always drawn.
7. Boss: grant one new-Essence pick with rare bonus 0.3.
8. Pay the room (section 7).
9. Bank gold. Count rooms toward sigil ranks. Resolve sigil drops. (`03-meta.md`.)
10. Take a run save.

---

## 7. What each room pays

### 7.1 Table

Gold formula: `gold = round(base x (1 + goldPerRoomLuck))`. Luck is 0 in the live game, so gold = base. Gems are paid only when the shop is on (not under the No Shop vow, not in Training).

| Room won | Gold | Gems | Other |
|---|---|---|---|
| Combat, reward **gold** | `GoldCombat x GoldRoomMult` = 10 x 1.5 = **15** | `GemsCombat` = 2 | - |
| Combat, reward **Essence** | 0 | 2 | One new-Essence pick, rare bonus 0.15 |
| Combat, reward **Essence (copper)** | 0 | 2 | One Rank Up pick |
| Combat, reward **gear** | 0 | 2 | One gear piece |
| Elite, reward gold | 15 x 2 = **30** | `GemsElite` = 5 | Sigil roll |
| Elite, reward Essence | 0 | 5 | One new-Essence pick, rare bonus 0.45. Sigil roll |
| Elite, reward Essence (copper) | 0 | 5 | One Rank Up pick (no Elite bonus). Sigil roll |
| Elite, reward gear | 0 | 5 | Two gear pieces. Sigil roll |
| Boss | `GoldBoss` = **50** | `GemsBoss` = 10 | One new-Essence pick (rare bonus 0.3). One party gear piece. Sigil roll |
| Recovery | 0 | 0 | Revive one or heal all. Counts as a room cleared |
| Shop | 0 | 0 | Does not count as a room cleared |
| Exit | 0 | 0 | Revives the fallen at 20% |
| Floor cleared (Ascend, floors 1-9) | 0 | 0 | One new-Essence pick, rare bonus 0 |

Sources: all gold and gem numbers are `data/EconomyData.csv` keys as named (PLACEHOLDER for gold, DRAFT for gems). The Elite "x 2" and the rare bonuses 0.15 / 0.45 / 0.3 / 0 are in code: `runFlow.ts:888`, `runFlow.ts:897`, `runFlow.ts:377`, `runFlow.ts:919` (DRAFT).

`EconomyData.csv: GoldElite` (25) is not paid by any room the live generator makes. It is only the fallback for a room with no reward set.

### 7.2 Gear pieces

Gear levels are permanent and belong to a class and slot (Weapon, Armor). Ownership, sockets and stat effect are in `03-meta.md`. The run-level rules (in code: `runFlow.ts:953-992`, `gearUpgrade.ts:51-57`):

**Finding a piece** (gear stream):

1. Draw a hero: `nextInt(0, partySize - 1)`. Draw a slot: `nextInt(0, 1)`, 0 = Weapon, 1 = Armor.
2. Suggested hero: start from the drawn hero; any hero with a better chance for that slot replaces it; on equal chance the lower gear level wins.
3. If every hero's chance for that slot is 0 (all at the cap), nothing is found.
4. The piece waits for the player to give it to a hero. The suggested hero is the default.

**Giving a piece:** the hero must be in the party. A hero whose chance is 0 cannot take it while another hero can gain. If nobody can gain, the player may spend it for nothing.

**Chance to land** (dungeon 1, floor `f`, piece at level `L`, socket cap bonus `S`):

- `cap = LevelsPerDungeon + S` = 20 + S. At or above the cap: 0.
- `sure = S + SureLevelsPerFloor x f` = S + 2f.
- `over = L + 1 - sure`. If `over <= 0`: chance 1.
- Otherwise `chance = max(MinChance, ChanceDecay ^ over)` = `max(0.05, 0.6 ^ over)`.
- A hero whose own piece (class level minus its sockets' cost) is at the band cap has chance 0.

Keys in `data/GearProgressionData.csv` (DRAFT).

**The roll:** draw one number from the gear stream; the piece lands if it is below the chance. Landed: level +1, saved to the meta at once. Failed: the level stays; the piece is gone.

**Boss party piece:** one slot is drawn as above. When given, every class in the party rolls once on its own chance, in party order (two heroes of one class share one roll; the hero with the better chance stands for the class). Fallen heroes count.

**Shop gear:** a sure upgrade. It lands whenever the chance is above 0, which means until the cap. The gear stream still draws one number. See section 8.

### 7.3 Recovery rooms

The player picks one (in code: `runSim.ts:74-91`, PLACEHOLDER numbers):

- Revive one fallen hero at 50% of max health, or
- Heal every living hero by 50% of max health (not above max).

Then the room is cleared and rooms cleared +1. No gold, no gems. Running group buffs do not lose a room here.

### 7.4 Sigils from rooms

For each Elite or Boss won the run hands two numbers to the meta layer (`roll`, `pick`). The meta layer decides (keys in `data/GearProgressionData.csv`, DRAFT):

- Boss: sure on the company's first boss kill (`SigilBossFirstClear`); later `roll < SigilBossChance` (0.25).
- Elite: `roll < SigilEliteChance` (0.03).
- Which sigil: from the dungeon's set, the ones the company has no copy of if any, else the whole set; index `floor(pick x poolSize)`.

Details in `03-meta.md`.

---

## 8. The shop

One Shop room can be visited per floor per route. The goblin is always there. Entering shows a Shop button. Closing the panel marks the room cleared. The party may reopen it while it stands there.

### 8.1 Stock

Fixed slots, in this order (in code: `runFlow.ts:640-664`):

| # | Item | Currency | Price on floor `f` | Gives |
|---|---|---|---|---|
| 0 | Weapon upgrade | gold | `round(ShopGearPrice x grow)` | A sure Weapon piece; the player picks the hero |
| 1 | Armor upgrade | gold | same | A sure Armor piece |
| 2 | Essence | gems | `round(ShopGemEssence x grow)` | One new-Essence pick, rare bonus 0.1 |
| 3 | Rank Up | gems | `round(ShopGemRareEssence x grow)` | One Rank Up pick |
| 4 | Perk A | gems | perk price | +1 stack |
| 5 | Perk B | gems | perk price | +1 stack |
| 6 | Healing potions | gems | `ShopGemPotion` = 6, flat | +`PotionsPerBuy` (2) charges |
| 7 | Sigil (only when rolled) | gold | sigil price | One sigil for the company |

`grow = 1 + ShopPriceGrowth x (f - 1)` = `1 + 0.1 x (f - 1)`. Every price is at least 1. Round is half-up.

| Floor | Gear (gold) | Essence (gems) | Rank Up (gems) |
|---|---|---|---|
| 1 | 40 | 12 | 20 |
| 2 | 44 | 13 | 22 |
| 3 | 48 | 14 | 24 |
| 4 | 52 | 16 | 26 |
| 5 | 56 | 17 | 28 |
| 6 | 60 | 18 | 30 |
| 7 | 64 | 19 | 32 |
| 8 | 68 | 20 | 34 |
| 9 | 72 | 22 | 36 |

All keys are in `data/EconomyData.csv` (DRAFT). The rare bonus 0.1 is in code: `runFlow.ts:737`.

### 8.2 Buying

- Each slot can be bought once per floor.
- Gold items check the gold earned this run (`run.gold`), not the Faith total. Buying takes the price from both (section 11).
- A slot shows as sold when: already bought; Weapon or Armor and every hero's chance for that slot is 0; potions and the belt is full; a perk at its stack cap.
- Bought gear: the suggested hero is the first hero in party order who can still gain. The piece waits for the player's choice like found gear, flagged sure.

### 8.3 Perks

Three perks (in code: `runFlow.ts:187-191`, strengths DRAFT):

| Id | Name | Per stack |
|---|---|---|
| might | Might | Party deals 5% more damage |
| ward | Ward | Party takes 5% less damage (total capped at 75%) |
| vigor | Vigor | Healing is 8% stronger |

- Two are on sale per floor: `perks[(f - 1) mod 3]` and `perks[f mod 3]`. Floor 1: Might and Ward. Floor 2: Ward and Vigor. Floor 3: Vigor and Might. Then it repeats.
- Price: `round(ShopGemBuff x (1 + PerkPriceStep x stacksOwned))` = 8, 10, 12, 14, 16. It does not grow with the floor.
- At most `PerkMaxStacks` = 5 stacks each.
- Stacks add up (`stacks x per`). They last the whole run. How the totals enter combat: `02-combat.md`.

### 8.4 Potion belt

- One belt for the party. It holds at most `PotionMax` = 6 charges.
- In a running fight, when a living hero is below `PotionBelow` = 35% of max health, one charge heals that hero by `PotionHeal` = 40% of max health (not above max). In code: `combatSim.ts:1728`; exact timing in `02-combat.md`.
- Charges left are written back after each fight. Charges are lost at run end.
- `PotionBelow` and `PotionHeal` are PLACEHOLDER.

### 8.5 The Sigil slot

- Chance the floor's goblin has one: `ShopSigilChance` = 0.1. One roll per floor from its own seed (section 14), so reopening the shop never changes it. All routes on a floor agree.
- Price: `round(ShopSigilPrice x (1 + ShopSigilPriceGrowth x (f - 1)))` = 250 gold on every floor (growth is 0).
- Only in a run that pays into the save with permanent gear (not Training, not debug).
- Buying draws one number from the sigil stream to pick which sigil (same pick rule as 7.4). It always arrives.
- Keys in `data/GearProgressionData.csv` (director Dec 15).

---

## 9. The Miracle Gauge and group buffs

### 9.1 The gauge

In code: `miracleGauge.ts:13-18`, all PLACEHOLDER.

| Value | Number | Source |
|---|---|---|
| Capacity | 100, plus 10 per Deeper Gauge rank (up to 5 ranks) | in code: `miracleGauge.ts:14`, `sanctum.ts:15`; rank costs `EconomyData.csv: SanctumGaugeCosts` |
| Fill per party hit | 0.3 | in code: `miracleGauge.ts:15` |
| Fill per party heal | 0 | in code: `miracleGauge.ts:16` |
| Cost multiplier | 1.0 | in code: `miracleGauge.ts:17` |

- A "hit" is one damage event whose source is a party unit (summons count). It is per event, not per point of damage. Damage with no unit as its source (Divine Smite) does not fill.
- The gauge never goes above capacity or below 0.
- It starts at 0 and carries across rooms and floors for the whole run. It is saved.
- It is not a currency and is gone at run end.
- Two party Essences change it (`cards.ts:47`; rank factor is 0.5 / 0.75 / 1 for rank I / II / III): Gauge Surge multiplies both fills by `1 + 0.15 x rankFactor`; Fortune's Edge multiplies the cost multiplier by `1 - 0.2 x rankFactor`.

### 9.2 The pool

`data/BuffData.csv` (all numbers PLACEHOLDER, director Dec 8). `Amount` is the effect at Standard strength.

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

### 9.3 Offers

- Three offer slots (in code: `buffs.ts:27`).
- An offer is a buff id, a strength tier and a number of rooms.
- Tiers (in code: `buffs.ts:24`): Small x0.6, Standard x1.0, Great x1.5. Equal odds.
- Rooms (in code: `buffs.ts:26`): 1, 2 or 3, equal odds, for timed buffs. Instant buffs have none.
- Rolling one offer (buff stream, in this order): pick uniformly among the pool rows (CSV order) not in the skip list; draw the tier `nextInt(0, 2)`; if timed, draw the rooms `nextInt(0, 2)` as an index into `[1, 2, 3]`.
- Run start: fill slots 0, 1, 2 in order. Skip list = ids already on offer.
- Later refills: fill each empty slot in order. Skip list = ids on offer plus ids running.

### 9.4 Cost

```
benefit = Amount x tierMult x (rooms if timed, else 1)
cost    = clamp(round(benefit x CostPerBenefit), 5, capacity)
price   = min(capacity, cost x costMult)
```

In code: `buffs.ts:43-48`, `miracleGauge.ts` `priced`. The buff can be used when `gauge + 1e-9 >= price`.

Costs before the cost multiplier, capacity 100:

| Buff | Small 1 / 2 / 3 rooms | Standard 1 / 2 / 3 | Great 1 / 2 / 3 |
|---|---|---|---|
| Battle Fury, Quickened Blades | 11 / 22 / 32 | 18 / 36 / 54 | 27 / 54 / 81 |
| Keen Edge | 10 / 20 / 30 | 17 / 33 / 49 | 25 / 49 / 74 |
| Hastened Spirits | 13 / 25 / 38 | 21 / 42 / 63 | 31 / 63 / 94 |
| Stone Skin | 13 / 26 / 40 | 22 / 44 / 66 | 33 / 66 / 99 |
| Warding Light | 12 / 23 / 35 | 20 / 39 / 58 | 29 / 58 / 88 |
| Gentle Mending | 12 / 23 / 35 | 20 / 39 / 59 | 29 / 59 / 88 |
| Spoils of War | 14 / 27 / 41 | 23 / 45 / 68 | 34 / 68 / 100 |
| Vampiric Edge | 12 / 24 / 36 | 20 / 40 / 60 | 30 / 60 / 90 |
| Divine Smite (instant) | 19 | 32 | 48 |
| Divine Shield (instant) | 16 | 27 | 40 |
| Divine Healing (instant) | 15 | 25 | 37 |

These were computed with double-precision maths and half-up rounding. A port must match that or use this table.

### 9.5 Using a buff

Checks, in order (in code: `runManager.ts:1949-1973`):

1. A run is active and a combat sim exists.
2. The gauge covers the price.
3. Timed: fewer than 3 timed buffs are running (in code: `buffs.ts:28`).
4. The same buff id is not already running.
5. Divine Smite and Divine Shield: only while a fight is running.
6. Divine Healing: during a fight or between fights, and only if a living hero is below max health.

Then:

- Timed: it starts running with `left = rooms`.
- Instant: it acts once. If it has nothing to act on, nothing is spent.
- Spend the price. Empty the slot. Refill empty slots. Push the new totals to combat.

Timed buffs can be started between fights as well as in a fight.

### 9.6 Duration

After every fight ends, each running buff loses one room. A buff at 0 ends. Then empty slots refill. A buff started during a fight spends its first room on that fight. Recovery, Shop and Exit rooms do not count.

### 9.7 Effects

Running timed buffs of different kinds add up into one set of totals: damage, attack speed, crit, cooldown, defense, guard (capped at 0.75), lifesteal, regen, kill-heal. Effect strength = `Amount x tierMult`. Instant effects: Smite removes that share of each living enemy's max health; Shield gives each living hero an absorb of that share of max health for 20 s (in code: `buffs.ts:30`); Divine Healing heals each living hero by that share of max health. How the totals change a fight: `02-combat.md`.

---

## 10. Essence offers and ranks

Individual Essences and their numbers are in `02-combat.md` / `04-data.md`. This section is the run-level flow (in code: `runFlow.ts:340-369`, `cards.ts:296-380`).

### 10.1 Where picks come from

| Source | Kind | Rare bonus |
|---|---|---|
| Opening Blessing (per Sanctum rank, at run start) | new | 0 |
| Room with Essence reward | new | 0.15 |
| Elite room with Essence reward | new | 0.45 |
| Room with copper Essence reward (Elite or not) | Rank Up | - |
| Boss room | new | 0.3 |
| Floor cleared (Ascend to the next floor) | new | 0 |
| Shop: Essence | new | 0.1 |
| Shop: Rank Up | Rank Up | - |

### 10.2 The queue

- Picks wait in a first-in, first-out queue. Each entry is a kind and a rare bonus.
- The offer for the front pick is rolled when it is first shown, not when the pick is earned.
- The game holds still while an offer is on screen. The player must take one of the offered Essences; there is no skip.
- Taking one removes the front pick. The next pick's offer is then rolled.

### 10.3 A new-Essence offer

1. Pool: every Essence that is eligible now. Eligible means: its owner class is in the party (or it is a party Essence, owner `*`); every class it needs is in the party; it is not retired; it is not already owned; the Sanctum has not locked it (Epics need an unlock, `03-meta.md`); the owner does not hold an Essence it excludes; and if it is Epic, the owner holds no Epic yet (one Epic per owner).
2. Weight per Essence in the pool (in code: `cards.ts:297`, DRAFT): Common `70 x (1 - bonus)`, Rare `25 x (1 + 2 x bonus)`, Epic `5 x (1 + 2 x bonus)`. The weight is per Essence, not per rarity, so the odds also depend on how many of each rarity are in the pool.
3. Draw up to 3, without repeats: one number from the Essence stream per draw, `r = nextDouble x totalWeight`, walk the pool in table order subtracting weights, take the first where `r` drops below 0 (the last one if none does). Remove it and recompute the total.
4. If the pool is empty the offer is empty and the pick is lost.

### 10.4 A Rank Up offer

1. Candidates: owned Essences whose owner is in the party, that have ranks, are not retired and are below rank III.
2. Draw up to 3 without repeats, equal odds: `index = floor(nextDouble x poolSize)`.
3. No candidates: the pick turns into a new-Essence pick with its stored rare bonus (0) and is rolled as in 10.3.

### 10.5 Ranks

- A new Essence starts at rank I. A Rank Up adds one rank. The top is rank III (in code: `cards.ts:258`).
- Rank factor: I = 0.5, II = 0.75, III = 1.0 of the Essence's tuned strength (in code: `cards.ts:259`). Most Essences list their three values in their text.
- Four Essences have a single rank and never appear in Rank Up offers: `gravity_well`, `eternal_guardian`, `legion`, `c_quick_charge`.
- A class Essence is shared by every hero of that class in the party.
- Essences apply to the sim as soon as they are picked. All Essences are lost at run end.

---

## 11. Gold, Faith and gems

### 11.1 Banking

Gold is not held until the end. It becomes Faith as it is earned (in code: `runManager.ts:615-621`).

After every event that can change gold (room entry, fight end, shop purchase, recovery, Ascend, gear given) the run reports its gold change since the last report, `delta`:

- `delta > 0`: `Faith += round(delta x vowMultiplier)`.
- `delta < 0` (a shop purchase): `Faith += delta`. No multiplier.
- Faith is kept within 0 to 2,000,000,000 (in code: `metaSave.ts:134`).
- Training and debug runs bank nothing.

`vowMultiplier = min(2.0, 1 + 0.15 x heat)` (in code: `vows.ts:14`, DRAFT). Heat is the sum over active Vows. Vows are in `03-meta.md`.

Two counters exist:

- **Run gold** (`run.gold`): what rooms paid minus what the shop took, with no multiplier. The shop checks this number. It is also the "gold earned" line on the results card.
- **Faith** (`meta.gold`): the permanent total, with the Vow multiplier on gains.

So gold spent in the shop comes out of Faith at face value. With a Vow multiplier above 1, a spent coin still leaves the bonus part behind.

### 11.2 Gems

- Earned per won fight room (2 / 5 / 10), only when the shop is on.
- Spent in the shop on Essence, Rank Up, perks and potions.
- Start at 0 each run. Whatever is left at run end is lost. Never banked.

---

## 12. Run end

Three outcomes (in code: `runFlow.ts:998-1011`, `runManager.ts:1777-1804`):

| Outcome | When |
|---|---|
| Victory | Ascend from the boss floor's Exit room |
| Wiped | A fight is lost, or times out (a safety guard) |
| Abandoned | The player abandons the run |

"Quit" on the pause menu is not an end: the run save stays and Continue resumes it.

The results record: outcome, floor reached, run gold, seed, cause of death and killer, kills, rooms cleared, Elites cleared, bosses cleared.

What happens at the end of a normal run, in order:

1. Best floor is raised if the floor reached is higher. The fourth party slot may unlock.
2. Hero XP is awarded, times the Vow multiplier.
3. Renown is awarded (if the run started on floor 1).
4. The meta save is written. The run save is deleted.

Items 1 to 3 are specified in `03-meta.md`.

| Kept | Lost |
|---|---|
| Faith banked during the run | Gems |
| Gear levels that landed (saved the moment they land) | Essences and their ranks |
| Sigils found or bought, and sigil rank progress | Perks and potion charges |
| Best floor, XP, Renown | The Miracle Gauge and running group buffs |
| The Expedition Report (until the next run ends) | Gear pieces not yet given to a hero |

There is no extra payout at the end and nothing is taken back on a wipe.

### Expedition Report

Built from combat events during the run and shown on the results screen (in code: `runStats.ts`, `expeditionReport.ts`):

- Damage dealt per hero, split by source (attack name, ability name, Thorns, Spirit, Spirit bolt, Greater Spirit). A summon's damage counts for its owner. Percent of party total and percent of the hero's total.
- Damage taken per room (`floor:room`), per hero, per enemy. Percent of the room and percent of the hero's total. Summons are not counted.
- The result lines and a victory flag.

It is stored as JSON with the save slot and replaced when the next run ends. A damaged report is dropped, never an error. A resumed run starts its report empty.

---

## 13. Run saves

### 13.1 When

A save is taken only at safe moments (in code: `runManager.ts:1314-1323`):

- Run start (before the first fight; unit list empty, gauge 0).
- A new floor's start (before its fight).
- A room entered without a fight (Shop, Recovery, Exit).
- A fight won.
- An Essence picked, a shop item bought, the shop closed, a Recovery taken.

Never mid-fight. Closing the game during a fight resumes at the last save, so the party walks back into that fight. Training and debug runs are never saved.

### 13.2 Format

JSON text. Version field `v = 1` (in code: `runSave.ts:8`). A save with another version, a missing required field or a wrong type is rejected whole. 64-bit values are written as decimal strings.

Top level:

| Field | Type | Notes |
|---|---|---|
| `v` | int | 1 |
| `flow` | object | below |
| `units` | list of `{name, hp, alive}` | Party heroes. Empty means full health (run start). |
| `gauge` | number | Miracle Gauge value |
| `groupBuffs` | `{offers, active, rng}` | `offers`: 3 entries, each `{id, power, rooms}` or null. `active`: `{id, power, rooms, left}`. `rng`: buff stream state (string). |
| `bestAtStart` | int | Best floor when the run began (for new-best bonuses) |
| `renownOk` | bool | Whether this run pays Renown |

`flow`:

| Field | Type | Notes |
|---|---|---|
| `seed` | u64 string | Run seed |
| `floorNumber` | int | |
| `currentNode` | int | Room id |
| `floorSize` | `{min, max, tutorialMin, tutorialMax}` | The depth settings the floor was built with (all 8 live) |
| `priestStartTutorial` | bool | Old flag; no effect on live floors |
| `party` | string list | Hero ids in order |
| `gold` | number | Run gold |
| `essence`, `essenceEarned`, `essenceSpent` | number | Old Essence points (dormant) |
| `revealed`, `known`, `cleared` | int lists | Room ids: visited, shown on the map, cleared |
| `crystalFound`, `bossKilled` | bool | |
| `floorKills`, `runKills`, `roomsCleared` | int | |
| `elitesCleared`, `bossesCleared` | int | Left out when 0 |
| `sidebar` | list | Old Essence stat ranks (dormant) |
| `dungeonGear` | list of `[key, level]` | Temporary gear levels (empty in a live run) |
| `gearRng`, `sigilRng` | u64 string | Stream states |
| `pendingGear` | list of `{slot, suggested, party?, sure?}` | Gear waiting for a hero |
| `cards` | object | Essences: `taken` (`[owner, [ids]]`), `ranks` (`[id, rank]`), `bonus` (rare bonus per waiting pick), `kinds` (`new` / `rank` per waiting pick), `offer` (ids on screen), `offerKind`, `rng` (Essence stream state) |
| `shopSold` | int list | Stock slots bought on this floor |
| `gems` | int | Left out when 0 |
| `buffs` | list of `[perkId, stacks]` | Shop perks |
| `potions` | int | Left out when 0 |

### 13.3 Resume

Order (in code: `runManager.ts:1327-1394`, `runFlow.ts:422-480`):

1. Parse. Reject on any fault.
2. Rebuild the flow with the live settings and the current meta.
3. Generate the floor again from `seed`, `floorNumber` and `floorSize`. Reject the save if `currentNode` or any listed room id is out of range.
4. Put back the fog, the cleared rooms and all counters. Prune rooms that can no longer be reached. Gems are floored at 0. Potions are clamped to the belt size. Perks with unknown ids are dropped.
5. Restore the three streams from their saved states.
6. Restore group buffs; drop unknown ids; refill empty slots.
7. Make a new combat sim and add the party. Living heroes get their saved health (at least 1). Fallen heroes stay fallen.
8. Restore the gauge, clamped to 0..capacity.
9. If the current room is not cleared it is entered again, so its fight is pending and starts (placement first).

Not saved: anything inside a fight, ability cooldowns, summons, shields, whether the shop panel was open, and the Expedition Report's running totals.

---

## 14. Random streams

### 14.1 The generator

splitmix64 (in code: `rng.ts`). All maths is on unsigned 64-bit values.

```
next():
  state = state + 0x9E3779B97F4A7C15
  z = state
  z = (z xor (z >> 30)) * 0xBF58476D1CE4E5B9
  z = (z xor (z >> 27)) * 0x94D049BB133111EB
  return z xor (z >> 31)
```

| Call | Rule |
|---|---|
| `nextInt(lo, hi)` | Inclusive. If `hi <= lo`: return `lo` and draw nothing. Else `lo + next() mod (hi - lo + 1)`. |
| `nextDouble()` | `(next() >> 11) / 2^53`, in [0, 1). |
| `chance(p)` | `nextDouble() < p`. Always draws, even for `p = 0`. |
| `pickWeighted(w)` | Total the weights above 0. If the total is 0: return 0 and draw nothing. Else `r = nextDouble() x total`; walk the list adding positive weights; return the first index where `r < running sum`. |

A stream's state is one 64-bit number. Saving the state and making a new generator from it continues the stream.

### 14.2 Seeds

The run seed is the only non-deterministic input. A new run picks `floor(random x 2^31) x 2654435761 mod (2^53 - 1) + 1` (in code: `runManager.ts:2338`). Any positive integer below 2^53 is a valid seed; the port need not copy that formula.

`floorSeed(runSeed, floor)`: make a generator with state `runSeed + floor x 0xD1B54A32D192ED03` (mod 2^64); discard one output; the second output is the floor seed.

### 14.3 The streams

| # | Stream | Seed | Lifetime | Saved |
|---|---|---|---|---|
| 1 | Map | `floorSeed` | One floor's generation | No (regenerated) |
| 2 | Reward | `floorSeed xor 0x2545F4914F6CDD1D` | One floor's generation | No |
| 3 | Floor hashes | Formulas on `floorSeed` (sections 4.4, 4.5, 4.7). Not a stream. Products are not cut to 64 bits. | - | No |
| 4 | Fight | `floorSeed xor ((0xA24BAED4963EE407 x (roomId + 1)) mod 2^64)` | One room | No |
| 5 | Flankers | `fightSeed xor 0x5F1A2C3B4D5E6F70` | One room | No |
| 6 | Spawn pattern | `fightSeed xor 0x2B7E151628AED2A6` | One room | No |
| 7 | Terrain | `fightSeed xor 0x6A09E667F3BCC908` | One room | No |
| 8 | Shop sigil | `floorSeed xor 0x51A1C0DE5EED7777` | One draw per floor | No |
| 9 | Gear | `runSeed xor 0x6EA2D40F5EEDC0DE` | Whole run | Yes |
| 10 | Sigil | `runSeed xor 0x00051A11C0DE5EED` | Whole run | Yes |
| 11 | Essence offers | `runSeed xor 0xC0DE5EED1234ABCD` | Whole run | Yes |
| 12 | Group buffs | `runSeed xor 0x5BD1E9955BD1E995` | Whole run | Yes |
| 13 | Combat | The first fight's `fightSeed` | Whole run | No (see below) |

Constants are in code: `runFlow.ts:194-202`, `floorGenerator.ts:591`, `placement.ts:72` and following, `runManager.ts:1911`.

### 14.4 Draw order per stream

**1. Map** (one generator per floor, in this exact order):

1. Room count `nextInt(8, 8)`: no draw.
2. Start shape: `nextInt(0, 7)`.
3. For each room below depth 8 except the start, in id order: `nextInt(0, 2)`, `nextInt(0, 1)`, `chance(0.15)`.
4. For each room except the start, in id order: one `pickWeighted` for the room type.
5. For each room in id order (types now final): `nextInt(min, max)` for pack size if the type's max is above 0; one `pickWeighted` per enemy; if Combat and not the start, `chance(0.3)`; if it has a wave, two `pickWeighted`.

Boss floor: five `pickWeighted` for the unused pack. Nothing else.

**2. Reward:** for each fight room without a reward, in id order, start excluded: 1 to 4 `pickWeighted`; then one `chance(0)` if the result is Essence.

**4. Fight:** first output is `fightSeed`. If the room has a wave, `nextInt(6, 12)` is the wave time. The generator is rebuilt each time the room is entered, so a resume gives the same values.

**5. Flankers:** one `nextDouble` per Grunt in pack order, until the room's limit is reached. No draws below floor 2, in Training or in the Boss room.

**6. Spawn pattern:** one `nextDouble`. None in Training or the Boss room.

**7. Terrain:** one `nextDouble` against the room chance (0 live), then nothing.

**8. Shop sigil:** one `nextDouble() < 0.1`.

**9. Gear:** per piece found: hero `nextInt(0, partySize - 1)`, slot `nextInt(0, 1)`. Per piece resolved: one `nextDouble` per rolling class (one for a normal or shop piece; one per class for the boss piece). In the live game the resolve draws happen when the player gives the piece away, so the order of draws follows the player's actions.

**10. Sigil:** two `nextDouble` (roll, pick) per Elite or Boss room won. One `nextDouble` (pick) per sigil bought.

**11. Essence offers:** one `nextDouble` per Essence drawn into an offer (up to 3 per offer). Offers are rolled in queue order, each when it first reaches the front.

**12. Group buffs:** per offer rolled: pool index, tier, then rooms if timed. Three offers at run start, then one per refill.

**13. Combat:** the sim is created once with the first fight's seed and keeps one stream for the whole run. Later rooms' fight seeds feed only streams 5 to 7. After a resume the new sim is seeded with `runSeed xor 0x9E3779B97F4A7C15` instead (in code: `runManager.ts:1365`). So map, rewards, placement, gear, sigils, Essence offers and buff offers replay exactly from a save; fight outcomes after a resume do not match an unbroken run. See OPEN item 6.

Not part of the game: the Auto bot's stream (test tool), and the save's own seed for recruitment (`03-meta.md`).

---

## 15. Dormant, not in the live game

Code that exists but that the live configuration never reaches. Do not port unless asked.

- **Chest rooms and the chest sequence.** No Treasure room survives generation. Dead with it: walking to a chest, chest guards, `openChest`, `GoldTreasure`, `GemsChest`, the chest-guard seed. The `treasureChest` option is on but has nothing to act on.
- **Silver chests by share** (`silverShare`, `copperShare` both 0). Copper comes only from the chest schedule. Silver appears only on floors without a shop (No Shop vow).
- **Old Essence points** (`EssencePerKill`, `EssencePerRoom`, `run.essence`) and the **Essence stat sidebar** (stat ranks bought with points). Points still add up and are saved, but nothing spends them and the HUD hides them.
- **Party Luck** (bonus gold and Essence points per kill or room). Never set; always 0.
- **Post-fight revive.** Fallen heroes stay down until a Recovery room or the boss Exit room.
- **The small first floor** (`tutorialFloor`, Grunt-only packs of 1 to 2), the **Priest rescue** flags (`rescueClass`, `hasPriest`, `priestOwned`, `priestStart`) and the gentler floor 1-2 room weights (55 / 10 / 15).
- **Flat room gold** (`GoldCombat` 10 on every Combat room, `GoldElite` 25, gear from every Elite). Only for rooms with no reward set.
- **Temporary dungeon gear and Temple gear purchases.** Temporary levels are still used inside Training and debug runs only.
- **Kill quota, single crystal room** (`killQuota`, `crystalNode`, `quotaMet`). A floor ends by reaching any last room.
- **`Floor.scaling`** (1.08 per floor, x1.5 on the boss floor). Computed, never read. Enemy scaling is `EnemyScalingData.csv`; see `02-combat.md`.
- **The boss floor's rolled pack** (5 enemies). The Champion fights alone.
- **Terrain hexes** (Cover, High Ground, Embers). Chance is 0.
- **`shopEssencePrice` (70 gold)**, in code: `runConfig.ts:59`. Never read.
- **Auto and its bot.** Test and soak tool only.
- **The three manual miracles.** Replaced by group buffs. Divine Smite, Divine Shield and Divine Healing live on as instant buffs.
- **Click-to-travel across several rooms** and walking back through visited rooms. The route is one-way, one room at a time.
- **Older-save fallbacks** in the run save reader (missing `floorSize`, `sigilRng`, `cards.kinds`, and so on).

Not found in the code at all: "FragileFaith".

---

## 16. OPEN items

Things that look unintended or disagree with their notes. Each needs a director or programmer decision before the port copies it.

1. **An Elite and a Recovery room can be the only two doors.** Step 4.6 promises an ordinary fight in every door group. The forced Elite (4.7 step 3) and Recovery conversion (4.7 step 4) run afterwards. A group of [Elite, Combat] can become [Elite, Recovery], because Recovery only needs a sibling that fights and an Elite counts.
2. **`EconomyData.csv` notes are stale.** `GoldCombat` says "gold for a won combat room"; a live Combat room pays gold only behind a gold door (15), otherwise 0. `GoldElite` is never paid.
3. **Hash formulas use unbounded integers.** Shop depth, chest metal shuffle and forced Elite depth multiply the floor seed without cutting to 64 bits. Everything else is cut. It is deterministic but easy to port wrong.
4. **Shop spending and the Vow multiplier.** Gains are multiplied into Faith; shop spending is taken at face value. If a gain and a purchase fall in the same report, the multiplier applies to the net. In practice each is reported alone.
5. **The shop checks run gold, not Faith.** A player with a large Faith total cannot spend it at the goblin. This looks intended but is not written down anywhere.
6. **Combat randomness is not replayable across a resume** (section 14.4, stream 13). Per-room fight seeds exist but only the first one seeds combat.
7. **Training gauge top-up bug.** After a Training room with `GaugeAfter > 0` the code calls `restore(capacity x GaugeAfter - value)`, which sets the gauge to the difference, not to the target (in code: `runManager.ts:1727`). With a gauge at 30 and a target of 100 the gauge becomes 70. The intent is clearly "fill to the target".
8. **Run save reader can throw.** `groupBuffs.rng` is only checked to be a string before it is converted to a number; a non-numeric string raises an error instead of rejecting the save (in code: `runSave.ts:143`).
9. **Forced Elite is not guaranteed.** The helper stops at the first depth where a group had a candidate, even if the Elite check then failed for every one. Some routes get no forced Elite. The code comment says "one pre-marked Elite door on every route".
10. **Some routes get no Shop** when a rolled Treasure room sits in the door group at the shop depth (4.4).
11. **`copperShare` draw.** Every random Essence reward draws a number that can never succeed (share 0). Harmless, but the port must keep the draw to match floors.
12. **Recovery numbers, potion numbers, gauge numbers, all of `BuffData.csv`, room gold** are PLACEHOLDER. Gems, shop prices, rare bonuses, rarity weights, chest bands and gear chances are DRAFT.
13. **Stale comments.** `Floor.nodes` says ids are "row-major"; they are creation order. `getShopStock` says "7 slots"; there are up to 8. `kShopSlots` sits under a comment about card picks. `RunManagerOptions.shop` says "every other floor"; it is every floor.
14. **The first save of a run stores gauge 0 and no units**, which is right at run start. The same call is not used later, so this is only a note for the port: an empty unit list means full health.
