# Stand-in dungeon expansion: implementation plan

Dec 20, 2026. Branch `experiment/gameplay-laboratory` at c658e4e. **Plan only: no game code changed.**
Brief: "Blessed Company: Stand-In Dungeon Progression" (director, Dec 20).

## 1. The short version

Keep one dungeon engine. A dungeon becomes a data row that says which enemy fills each of the five existing roles, how hard it is, what it pays and what it looks like. The floor generator, combat rules and expedition flow do not change.

## 2. What can be reused

| System | Where | Reuse |
|---|---|---|
| Floor and room layout | `floorGenerator.ts` | As it is: 8 rooms a floor, boss every 10th floor |
| Encounter mix | `floorGenerator.ts` `EnemyType` (melee, heavy, ranged, support) | These four slots plus the boss are the brief's five archetypes. Each dungeon only renames what fills them |
| Enemy stats and rules | `data/EnemyData.csv`, `CombatSim.addEnemy` | New rows copied from the goblin rows |
| Boss, phases, reinforcements | `championConfig.ts` | Same fight for every boss, with that dungeon's minions |
| Room colours | `ui/roomTheme.ts` | One colour set per dungeon |
| Lab tools | `labConfig.ts`, `labView.ts`, `labNumbers.ts` | Add a dungeon picker and higher levels |
| Headless runs | `scripts/soak.ts`, `liveSoak.ts` | Add a dungeon option for the balance pass |

## 3. Goblin Cave dependencies to remove

The main risk: combat finds tuning, sprites and rules by the enemy's **name**. A renamed copy would silently lose its swing time, reach, sprite and special rules.

**Fix:** give each enemy row a `Base` column (Grunt, Brute, Archer, Shaman, Champion, Cutthroat). Tuning and sprites are looked up by base, the way advanced classes already look up their basic class (`Unit.kit`). Stats and the shown name come from the row itself.

| Hardcoded today | Where |
|---|---|
| Enemy type to name | `runFlow.ts` `enemyTypeName`, and the count list near :593 |
| Swing and cast times by name | `castTimes.ts` |
| "Brute or Champion" for the Heavy Blows vow | `combatSim.ts:924`, `:4419` |
| Flankers: "Grunt" becomes "Cutthroat" | `placement.ts` |
| Boss name, its minions, the War Banner | `runFlow.ts:1091`, `championConfig.ts` |
| Elite reinforcement wave of "Grunt" | `runManager.ts:1223` |
| Sprites and sprite list by name | `unitView.ts`, `heroMotion.ts` |
| "Goblin Champion" and "Goblin Cave" text | `hud.ts:665`, `RunScene.ts:288`, save slot location |
| One room theme | `roomView.ts` `kThemeId` |
| One `bestFloor` for the whole save | `metaSave.ts` (unlocks, vows, fourth slot, new-best XP) |

## 4. Data

**`data/DungeonData.csv`** (new), one row per dungeon:
`Id, Name, ThemeId, Melee, Heavy, Ranged, Support, Flanker, Boss, BossMinions, Floors, EnemyHealthMult, EnemyDamageMult, XpMult, FaithMult, GemMult, UnlockAfter, Available, Notes`

**`data/EnemyData.csv`:** new columns `Base`, `DisplayName`, `Tint`. About 25 new rows plus flankers.

Room counts, elite share and encounter weights stay global until a playtest shows a dungeon needs its own.

**Saves:** the run save records the dungeon id, and an old save loads as Goblin Cave. The player save gains a best floor per dungeon, with today's value becoming Goblin Cave's.

## 5. Left alone

Floor generator rules, hex combat, targeting and intent lines, behaviors, Essences and Sigils, hero classes and abilities, Training (stays in Goblin Cave), Goblin Cave numbers.

## 6. Phases

Each ends playable, tested, reviewed where `src/core/` changes, committed and shown to you.

| Phase | Build | Accept when |
|---|---|---|
| 1 Framework | `DungeonData.csv` with only Goblin Cave; `Base` lookup; replace the names in section 3 | Goblin Cave fights match today's event for event |
| 2 Enemy variants | The new enemy rows, tints and names | Every variant has its base's swing time, reach and sprite |
| 3 Dungeons | Forest, Crypt, Stronghold, Ruins, Sanctum, one at a time | A headless expedition reaches and ends each boss floor |
| 4 Testing access | Development-only dungeon picker; playtest save (decision 1); lab: dungeon, levels to 20, advanced classes; a log of runs and time to each level | You can start any dungeon at a chosen level, and play 1 to 6 in order |
| 5 First balance pass | Draft multipliers and XP so the advanced class arrives at the end of dungeon 3; try several parties | Report of where composition, not numbers, causes trouble |

Phase 1 blocks everything. 2 blocks 3. Phase 4's picker could follow Phase 1 if you want it early. Ranks do not exist in code yet, so no rank testing until they are built (behavior step 9). Behavior steps 8 to 10 wait.

## 7. Testing

- A fingerprint of fixed Goblin Cave fights and one whole expedition, recorded before Phase 1; it must not move.
- Existing unit tests, parity fixtures and `liveSoak` pin unchanged.
- One test per dungeon: every named enemy exists, has a base, and the boss floor can be finished.
- Old saves and old run saves load.

## 8. Risks

| Risk | Mitigation |
|---|---|
| A renamed enemy loses tuning with no error | A test compares every variant with its base |
| Dungeons feel identical: same sprites, same fights | Vary composition, reach, speed and enemy behaviors, not only health and damage; judge pacing, not variety |
| Gear from earlier dungeons stops dropping | Decision 6 |
| Dungeon 1 is farmed for XP | A level limit on each dungeon's XP, set in Phase 5 |
| Six ten-floor dungeons make a very long playtest | `Floors` is per dungeon |
| `combatSim.ts` is large and central | Phase 1 changes lookups only, proven by the fingerprint |

## 9. Decisions to approve

Recommended answer first.

1. **How you playtest the leveling path.** (a) A separate development save that keeps progress between expeditions. (b) Lab fights only, with the level set by hand. The lab never saves, so (b) cannot show whether the wait gets boring.
2. **Suggested ranks against the dungeon 3 target.** The brief's table puts rank B at Arcane Ruins (dungeon 5); we set the advanced class (rank B) at the end of dungeon 3. (a) Keep dungeon 3 and read the brief's column as difficulty labels. (b) Follow the brief's column.
3. **Arcane Ruins has no standard or heavy melee pair.** (a) Animated Armor is the melee attacker, Arcane Sentinel ranged, Runic Construct support, and Flame Elemental takes the heavy slot while attacking from range. (b) Add a second melee enemy, such as a Rune Guard.
4. **Dragon's Sanctum has no support caster.** (a) Kobold Warrior melee, Kobold Sorcerer ranged, Dragonkin Knight heavy, and Drake takes the support slot as a second melee attacker, so this dungeon has no healer. (b) Add a healer, such as a Dragon Priest.
5. **Flankers** (Cutthroats today). (a) Only Goblin Cave and Infested Forest (Dire Wolf). (b) Every dungeon. (c) Goblin Cave only.
6. **Gear.** A gear level is only guaranteed while it is no higher than the floor number, so dungeon 2 would hand out almost nothing early. (a) Count floors across dungeons (dungeon 2 floor 1 counts as floor 11). (b) Reset gear in each dungeon. (c) Leave it and see.
7. **Floors per stand-in.** (a) Ten, as now, changeable in data. (b) Five, for a quicker playtest.
