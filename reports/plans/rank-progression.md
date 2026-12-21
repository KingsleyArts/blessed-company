# Adventurer rank progression (Dec 21, director's decisions: ranks follow hero level; a fixed starter set, then the player picks)

Behavior step 9. Ranks F to S set how many behaviors a hero uses at once (slots) and how many it may know (available), from your Dec 20 table. This plan fits the six dungeons as built; section 3 is the deferred plan for 7 to 10 dungeons.

## 1. The rule

- Rank is read from the hero's level. The hero's level is the class's level already in the game (`heroLevel`), so there is no new progress to save.
- Each class starts with fixed starter behaviors. As rank rises the player picks which further behaviors the hero learns, up to the rank's available count. Learning and swapping is done at the guild (the Heroes screen), not in a fight.
- The Party column in a run shows the hero's rank and slots. Only the behaviors the hero knows appear in it.

## 2. Plan A: six dungeons, level 20 (built in phases)

| Rank | From level | Slots | Available | Reached in |
|---|---|---|---|---|
| F | 1 | 1 | 2 | Goblin Cave start |
| E | 3 | 2 | 4 | Goblin Cave |
| D | 5 | 2 | 6 | Goblin Cave (pays XP to level 7) |
| C | 7 | 3 | 9 | end of Goblin Cave / Infested Forest (to 9) |
| B | 10 | 3 | 12 | Forgotten Crypt: the promotion level, matching the advanced class at the end of dungeon 3 |
| A | 14 | 4 | 15 | Sunken Temple (pays to 14) |
| S | 18 | 5 | 18 | Arcane Ruins to Dragon's Sanctum (pay to 17 and 20) |

All thresholds are DRAFT values in `data/RankData.csv` (`MinLevel`). The levels between rank steps line up with each dungeon's XP limit in `data/DungeonData.csv`, so a dungeon's last levels are where the next rank arrives.

Built in phases:
1. **Ranks and slots (done Dec 21).** `RankData.csv` holds the table; the Party column uses the class's rank for its open slots and shows the rank.
2. **Known behaviors.** Starter behaviors per class (data), a "learned" list per class in the save, and the column showing only known behaviors. Needs your starter lists (I will draft two per class from the current library, F knows 2).
3. **The guild screen.** Learn and unlearn behaviors up to the rank's available count; the screen shows rank, next rank's level and what it adds.
4. **Lab.** A simulated rank selector fills slots and available as the plan says; the lab keeps its free pick list.
5. **Measure.** The plan's accept test: at equal stats a higher rank wins more on choice alone.

## 3. Plan B (deferred, nothing built): 7 to 10 dungeons

What would have to change if funding supports four more dungeons. Not for now; it is why Plan A keeps its numbers in data.

| Part | Plan A | Plan B (draft idea) | Where it lives |
|---|---|---|---|
| Level cap after promotion | 20 | 30 (up to 40 for 10 dungeons) | `kLevelCapPromoted` in `heroLevel.ts`: a constant today, would move to data |
| XP curve above 10 | 6x the base curve | A second scale for levels 21 and up, so the late levels are not out of reach | `EconomyData.csv` `PromotedXpScale`, plus one new row |
| Ranks | F to S over 20 levels | The same seven ranks stretched: keep F to B where they are (the early game and the promotion at 10 do not move), push A and S later (A about 18, S about 26), or add ranks above S | `RankData.csv` rows only |
| Dungeons 7 to 10 | not built | Each one a row in `DungeonData.csv` with its multiplier, XP limit and enemy kinds | data and art; the framework already takes any number of rows |
| Advanced class | end of dungeon 3 | unchanged | |

Why not build for it now: stretching ranks changes how fast the early game feels, and that part is the one players meet first. Keeping the early thresholds and moving only A and S later means Plan A's numbers are unchanged inside Plan B, so nothing built now has to be redone.

Open for Plan B only: whether ranks above S exist, and whether a hero past level 20 keeps gaining slots (the table stops at 5, which is also the lab's maximum).

## Review notes (Dec 21)

Phase 1 review found a blocker, fixed: XP and promotion are kept per hero (its id), while the behavior column is per class, so a class now shows the highest rank among the heroes of that class in the company. Rank slots are capped at the lab's five, and a missing rank table fails loudly. Still open for phase 2: a column per class means two heroes of one class share their behaviors and their slots; a per-hero column would be a larger change.
