# Live soak balance pass (Dec 14, 2026): why runs reach floor 10

Measured with the new live soak (`npm run soak`, commit `1446d9d`): the game's own RunManager and options, enemy multiplier 1.1, a simple player bot. 40 runs per variant on one fresh company each, seeds 1 to 40. The probe that produced these numbers is `live-soak-probe-dec14.test.ts.txt` (copy it into `src/core/` as a `.test.ts` to rerun). Nothing in the game was changed.

## The curve today

| Runs | Average floor reached |
|---|---|
| 1-6 | 2.5 |
| 7-20 | 6.6 |
| 21-40 | 8.7 |

5 victories in 40 runs; the first floor 10 on run 28. The jump at run 7 is the run that opens the fourth party slot, by which time the starters are level 10.

## What carries the company

Each row turns one thing off and leaves the rest as shipped.

| Variant | Runs 1-6 | Runs 7-20 | Runs 21-40 | Victories |
|---|---|---|---|---|
| Baseline | 2.5 | 6.6 | 8.7 | 5 |
| No hero levels | 2.5 | 5.1 | 7.5 | 1 |
| No fourth slot | 2.5 | 5.0 | 7.0 | 0 |
| No levels and no fourth slot | 2.5 | 4.1 | 5.8 | 0 |
| **No permanent gear kept between runs** | 2.5 | 3.3 | 4.2 | 0 |
| No shop gear bought | 2.5 | 5.6 | 6.7 | 0 |
| Nothing kept (gear, levels, fourth slot) | 2.5 | 1.9 | 2.2 | 0 |
| No buffs or shop at all | 2.3 | 3.4 | 4.5 | 0 |
| Enemy multiplier 1.3 | 2.2 | 4.6 | 6.8 | 0 |

**Permanent gear is the biggest lever.** It never stops growing:

| After run | Weapon levels (party) | Armor levels (party) | Hero levels |
|---|---|---|---|
| 1 | 1 | 0-1 | 2 |
| 7 | 4-5 | 3-4 | 10 (cap) |
| 20 | 16 | 8-9 | 10 |
| 40 | 40-41 | 13-14 | 10 |

At 10% of the class's base stat per level, a level-40 weapon is +400% damage. Hero levels stop at 10 (+18% damage, +27% health); gear has no cap.

Two sources feed it:
- **Shop gear:** every Shop sells a weapon and an armor upgrade for 40 Faith (+10% per floor). They always succeed (the falling chance does not apply) and the bot meets about 5 shops a run. Faith piles up (2,500 by run 40), so money never limits it.
- **Found gear:** a level is guaranteed while the slot is at or below the floor number. Deep runs therefore hand out many sure levels, and past that the chance never drops below 5%.

**Without anything kept between runs the game is flat at floor 2.** A fresh party of three dies on floor 2 or 3 whatever the run number. All of the climb comes from progression, and most of that from gear.

## Gear caps tried (clamped between runs, so a run can still pass the cap inside itself)

| Cap per slot | Runs 7-20 | Runs 21-40 | Victories |
|---|---|---|---|
| None (today) | 6.6 | 8.7 | 5 |
| 15 | 6.6 | 7.9 | 1 |
| 10 | 6.5 | 7.2 | 0 |
| 5 | 5.6 | 5.5 | 0 |
| 10, and no shop gear | 5.6 | 6.7 | 0 |

## Options for the director (recommended first)

1. **Cap gear at 10 levels per slot (+100%) and make shop gear follow the same upgrade chance as found gear.** Keeps gear as the main long-term goal but bounded; with the cap alone the late runs settle around floor 7 with no victories in 40 runs, so a later lever (Phase 7 promotion, more Essences) decides the last floors. Needs a code change in `gearUpgrade.ts` / `runFlow.ts` and a value in `data/`.
2. **Cap gear at 15.** Smaller change; still one victory in 40 runs, first floor 10 on run 28.
3. **Shop gear only (follows the chance, no cap).** Slows the climb but does not stop it; found gear still grows without limit.
4. **Leave gear and raise the enemy multiplier.** 1.3 removes victories but makes the first runs harder too (2.2 on runs 1-6), which hurts new players, and the late game still grows without limit.

## Other things the pass showed
- **The first runs are hard.** A new company's first six runs end on floor 2 or 3, with deaths split between Brutes, Cutthroats and Grunts. That is the new-player experience; worth watching once gear is capped, since a cap does not change it.
- **Buffs and the shop matter a lot.** Without them the late runs average floor 4.5 instead of 8.7, so the buff gauge and gem economy are doing real work.
- **Bot limits.** The bot takes the first Essence offered and does not seek Shop or Recovery doors, so a player does somewhat better. Its placement puts the Fighter in front with the others behind him and does not react to Pincer packs.
