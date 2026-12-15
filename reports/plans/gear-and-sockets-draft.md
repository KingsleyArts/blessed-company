# Gear, dungeon caps and socket stones (DRAFT for the director, Dec 14, 2026)

Revamp Phase 8. Plans for a full release of 4 to 6 dungeons. Decided by the director on Dec 14: gear belongs to the class, 20 levels per dungeon at 5% each, a socket costs levels but raises that piece's cap by the same amount, one socket per piece with a second from dungeon 3. Everything else here is a proposal; all numbers are DRAFT and get checked with the live soak before anything is built.

Background: `reports/balance/live-soak-balance-dec14.md`. Today gear belongs to each hero, adds 10% per level and has no cap; by run 40 weapons reach level 40 (+400% damage), which is why the soak reaches floor 10.

## 1. Gear belongs to the class
- Two pieces per class: a weapon (Damage) and armor (Health). Five basic classes, so ten gear tracks for the company.
- Every hero of a class uses that class's gear. A benched or newly recruited hero is never behind, so recruiting and swapping heroes stays worth it.
- When the advanced classes arrive (Phase 7 promotion), a promoted hero keeps using its basic class's gear. OPEN: or advanced classes get their own tracks.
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

- The cap is set by the deepest dungeon the company has unlocked, so returning to an earlier dungeon still pays levels until that dungeon's band is full. OPEN: whether an earlier dungeon can level gear past its own cap (proposal: no; each dungeon only fills its own band of 20).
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
Naming: the in-run currency is already called Gems, so the stones need another name. Working name **Sigils** (OPEN: Sigils, Relics, or another word).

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
- A duplicate turns into rank experience for the copy you own.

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

## Open questions
1. Can an earlier dungeon fill gear past its own band?
2. Do advanced classes (Phase 7) get their own gear tracks?
3. The stones' name.
4. The rank needed for the second effect, and how fast ranks come.
5. A fee to move a sigil, or free.
6. Shop gear price curve.
7. Elite sigil chance.
