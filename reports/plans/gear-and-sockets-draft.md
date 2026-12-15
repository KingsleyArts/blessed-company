# Gear, dungeon caps and socket stones (DRAFT for the director, Dec 14, 2026)

Revamp Phase 8. Plans for a full release of 4 to 6 dungeons. Decided by the director on Dec 14: gear belongs to the class, 20 levels per dungeon at 5% each, a socket costs levels but raises that piece's cap by the same amount, one socket per piece with a second from dungeon 3, an earlier dungeon only fills its own band, and the stones are called Sigils. Everything else here is a proposal; all numbers are DRAFT and get checked with the live soak before anything is built.

Background: `reports/balance/live-soak-balance-dec14.md`. Today gear belongs to each hero, adds 10% per level and has no cap; by run 40 weapons reach level 40 (+400% damage), which is why the soak reaches floor 10.

## 1. Gear belongs to the class
- Two pieces per class: a weapon (Damage) and armor (Health). Five basic classes, so ten gear tracks for the company.
- Every hero of a class uses that class's gear. A benched or newly recruited hero is never behind, so recruiting and swapping heroes stays worth it.
- When the advanced classes arrive (Phase 7 promotion), a promoted hero keeps using its basic class's gear: no new tracks. Proposed (Dec 14, awaiting the director):
  - Promotion is a reward; separate tracks would start an advanced class behind, so promoting would make the hero weaker for a while.
  - Two or more advanced classes per basic class would mean 20+ tracks, most of them always behind: the benched-hero problem again.
  - Advanced classes already differ by kit and passives. If they need more identity, give them sigils only they can use (or one extra socket), not their own gear.
- Save migration: each class track starts at the highest level any hero of that class reached, capped at the dungeon 1 cap.

## 2. Levels and dungeon caps
- Each level adds **5%** of the class's base stat. Each dungeon adds **20 levels** to the cap.

| Dungeon | Level cap | Bonus at cap |
|---|---|---|
| 1 | 20 | +100% |
| 2 | 40 | +200% |
| 3 | 60 | +300% |
| 4 | 80 | +400% |
| 5 | 100 | +500% |
| 6 | 120 | +600% |

- The cap is set by the deepest dungeon the company has unlocked. An earlier dungeon only fills its own band of 20 (director Dec 14): once a piece is past that band, the earlier dungeon pays no more levels for it.
- Enemy strength per dungeon is tuned to a party at about the middle of that dungeon's band ("ready for the next dungeon" at half, about level 10 of the band).
- Pace at today's drop rate (about 6 levels a run for a party of four, so about 0.75 per gear piece per run): about 13 runs to be ready for the next dungeon, about 27 runs to fill a band. The drop rate is a separate lever if that is too slow or too fast.

## 3. How a level is gained
- **Found gear** (Gear rooms, Elites, bosses): the upgrade lands for sure while the piece is at or below `band start + floor number`, so a floor-10 run reaches the middle of the band on sure levels. Past that the chance falls by 0.6 per level over, never below 5% (today's curve, moved into the band).
- **Shop gear** follows the same chance (today it always lands). The price rises with the piece's level. OPEN: price curve.
- An upgrade the player assigns goes to a class, not a hero: the choice is which class's weapon or armor.

## 4. Sockets
- A socket can be opened on a piece at its dungeon cap.
- **Cost:** the piece loses 4 levels (20% of a band), and its cap rises by 4. A weapon at +100% (2.0x base damage) drops to +80% (1.8x), a 10% real loss, and climbs back in about 5 runs. A full, socketed piece ends with the band's stats plus its stone.
- **Number:** one socket per piece; a second socket per piece from dungeon 3 (same cost, the cap rises again). So two stones per hero class early, four from dungeon 3.
- A stone can be taken out and moved to another piece at no cost; the socket stays open. OPEN: a small Faith fee to move.

## 5. The stones
The stones are called **Sigils** (director Dec 14; the in-run currency keeps the name Gems).

What they are:
- Permanent, found rarely, a collection that grows across dungeons.
- Separate from Essences: Essences last one run and change how abilities work; a sigil is a lasting passive effect on a class's weapon or armor.
- Weapon sigils are offensive, armor sigils defensive or supportive. Several depend on position, to fit the hex game.
- Each sigil has **ranks**. It gains rank experience from rooms cleared while socketed (a sigil in use grows). Rank 1 is worth about the 10% stat dip of its socket; each rank adds a little; at rank 10 (OPEN: threshold) it gains a second effect.

**Weapon sigils (examples, values are rank 1 and DRAFT):**

| Sigil | Effect | Rank 10 adds |
|---|---|---|
| Severing Edge | Every 4th hit on the same target opens a wound: 3% of its max health per second for 4 s | Wounds stack up to 3 |
| Vanguard's Call | +10% damage while no ally stands between this hero and the nearest enemy | Also +10% attack speed |
| Chain Spark | A kill arcs to the nearest enemy within 2 hexes for 50% of the killing blow | The arc can jump twice |
| Hunter's Mark | The hero's first target each fight takes +8% damage from everyone | The mark moves to a new target on its death |
| Opening Strike | The first hit of each fight deals +60% damage | Also stuns for 1 s |

**Armor sigils (examples):**

| Sigil | Effect | Rank 10 adds |
|---|---|---|
| Bulwark Stone | Takes 8% less damage; allies on adjacent hexes take 4% less | Allies' share doubles |
| Second Wind | Once a fight, at 25% health, heals 30% of max health over 3 s | Also a short shield |
| Rooted | After 2 s without moving, +12% defense; immune to slows while standing | Knockbacks too |
| Lifeward | Heals this hero receives also shield the nearest ally for 25% of the heal | The shield lasts twice as long |
| Last Rally | When an adjacent ally falls, gain +15% damage and attack speed for 6 s | Also heals 10% |

Each dungeon adds its own set of about 6 to 10 sigils (theme by dungeon), which is a reason to go back to earlier dungeons.

**Where sigils come from:**
- Each dungeon boss: one guaranteed sigil from that dungeon's set on the first clear, then a chance on later clears.
- Elite rooms: a small chance (OPEN: about 3%).
- The Shop: rarely, one sigil for Faith.
- Every sigil found is its own item (director Dec 14-15): several heroes can carry the same type, and unsocketed copies stack like inventory items (no numbers shown). A spare can be merged into another copy of its type for its progress plus a rank (two taps).

## 6. What changes in the build
- `gearLevels` keyed by class instead of hero; save migration (Section 1).
- `gearUpgrade.ts`: bands per dungeon, 5% per level, shop gear rolls the chance.
- New `data/GearData.csv` rows or a `data/DungeonData.csv` for caps per dungeon; `data/SigilData.csv` for sigils (id, slot, dungeon, effect, values per rank).
- Combat effects for the sigils in the sim (most fit the existing passive engine: triggers, selectors such as AdjacentAllies, auras).
- UI: sockets on the gear sheet, a sigil collection page in the Company Office, a socket and move flow.
- Live soak: the bot opens sockets at the cap and slots its best sigil; soak reports runs to "ready" and runs to cap per dungeon.

## 7. Checking it before building the rest
1. Build the class gear, bands and the new upgrade rule first (no sockets).
2. Live soak, 60 runs: runs to reach the middle and the top of the dungeon 1 band, and whether floor 10 is reached around the middle of the band.
3. Then sockets and 6 to 8 sigils, soak again: a socketed party at cap should be a little stronger than an unsocketed one, never weaker after the climb back.

## Step 1 built (Dec 14): class gear, dungeon bands, the new upgrade rule
Values in `data/GearProgressionData.csv`. Live soak, 60 runs, fresh company:

| Upgrade rule | Avg floor, runs 31-60 | Fighter gear reaches 10 | Reaches 20 | Victories |
|---|---|---|---|---|
| As built: sure up to band start + floor | 6.1 | run 44 | never | 0 |
| Sure up to 2 x floor (SureLevelsPerFloor 2) | 6.5 | run 22 | never | 0 |
| Sure up to floor + 3 | 6.2 | run 26 | never | 0 |

Gear grows far slower than Section 2 estimated (that used the old rate, when every hero had their own gear and shop gear always landed), and it is self-limiting: a level is sure only up to the floor reached, and the floor reached depends on gear. Even at +50% gear, runs stall around floor 6: enemy health and damage grow 1.25x per floor (floor 10 is about 7.5x floor 1), which only the old runaway gear (+400%) could outpace. Next: tune enemy floor scaling to a party in the middle of the band (Section 2), and pick the sure-level rule.

## Enemy floor scaling (Dec 14 probe)
Enemies gain Health and Damage x1.25 per floor (`floorScaling`, set in `combatSim.ts` defaults, not yet in a CSV). Live soak, fresh company.

Gear held fixed every run (runs 11-30 of 30; average floor, then runs that cleared floor 10):

| Per floor (F10 vs F1) | Gear 0 | Gear 10 (mid band) | Gear 20 (full band) |
|---|---|---|---|
| 1.25 (7.5x), shipped | F3.9, 0/20 | F5.7, 0/20 | F7.0, 0/20 |
| 1.20 (5.2x) | F4.3, 0/20 | F6.8, 0/20 | F8.7, 5/20 |
| 1.17 (4.1x) | F5.4, 0/20 | F8.1, 4/20 | F9.6, 13/20 |
| 1.15 (3.5x) | F5.3, 0/20 | F9.0, 5/20 | F9.9, 19/20 |
| 1.12 (2.8x) | F7.7, 6/20 | F9.7, 16/20 | F10, 20/20 |

Gear earned normally, 60 runs:

| Per floor, sure rule | Avg floor runs 1-10 / 11-30 / 31-60 | First clear | Clears | Fighter gear 10 / 20 |
|---|---|---|---|---|
| 1.15, sure to floor | 7.2 / 9.0 / 9.6 | run 8 | 34/60 | run 15 / never |
| 1.15, sure to 2 x floor | 7.7 / 9.9 / 9.8 | run 7 | 47/60 | run 8 / run 18 |
| 1.17, sure to floor | 3.5 / 7.5 / 8.5 | run 14 | 13/60 | run 29 / never |
| 1.17, sure to 2 x floor | 4.1 / 8.7 / 9.5 | run 14 | 26/60 | run 14 / run 29 |

Recommendation: 1.17 per floor with sure to 2 x floor. A clean climb (floor 4, then 9, then 9.5), first clear around run 14, about half the late runs clear, and the band fills by run 29, which is the point a second dungeon would open. 1.15 is clearing by run 7 and the band is done by run 18: quick one-and-done. With sure to floor only, the band never fills in 60 runs. For comparison the old gear system's first clear was run 28. Shipping it means moving floorScaling into a CSV.

## Open questions
Answered Dec 14: an earlier dungeon fills only its own band; the stones are Sigils. Proposed, awaiting the director: advanced classes share their basic class's gear (Section 1).

1. The rank needed for the second effect, and how fast ranks come.
2. A fee to move a sigil, or free.
3. Shop gear price curve.
4. Elite sigil chance.
