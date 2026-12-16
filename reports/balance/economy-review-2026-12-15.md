# Economy review (Dec 15, 2026)

Status: DRAFT for the director. No balance values have changed. The trial below ran on a scratch copy of `data/GearProgressionData.csv`, and the file was put back afterwards.

**Update Dec 16:** items 3 and 4 were trialled in `economy-trials-2026-12-16.md`. Finding 4 below was mostly a bug: class Epic Essences could not be unlocked.

## Summary

1. **Gold and Faith are one pool.** Gold earned in a run is banked as Faith as soon as it is earned, and shop gold buys take it back out (`RunFlow.pay`, `buyShopItem`; this matches the GDD Economy table). So every shop gold purchase competes with the Office (Sanctum, stat unlocks, Epic Essences).
2. **Shop gear is a trap for the bot.** A bot that buys no shop gear wins more runs on all three seeds tested: 45 to 47 victories out of 60, against 38 to 41 for one that buys gear. Unspent gold reaches the Sanctum about 20 runs sooner, and since Dec 14 shop gear only rolls the normal upgrade chance. The GDD still says shop gear always succeeds.
3. **Shop sigils cannot be bought at the current price.** Gold comes in at a flat ~40 per floor, while the sigil price rises 25 per floor from 250. In 3 × 60 runs no bot ever held enough gold when a goblin had one.
4. **Faith runs out of uses around run 30.** Every Faith item the roster can use costs about 9,000 in total. A full clear pays ~400, so the bot owns everything by run 31, and Faith then piles up (12,210 after 60 runs). Promotion (800 per class) would add a sink, but its branches still use the old class names, so the roster cannot use it yet (Phase 7).
5. **Renown also stops mattering.** The 20-hero roster is complete by run 16, and permits have no other use.
6. **Most economy values live in code, not in `data/*.csv`** (`runConfig.ts`, `temple.ts`, `sanctum.ts`, `promotion.ts`). CLAUDE.md puts every tunable in a CSV.

## How this was measured

- **Bot:** the live soak (`npm run soak -- --runs 60 --quiet --temple`). This is the game's own RunManager with a simple player bot, starting from a fresh company after Training. `--temple` makes the bot spend Faith in the Office between runs, cheapest item first.
- **Tracking:** new per-run tallies (`LiveSoakRecord.econ`): gold and gems earned per floor, shop spending by item, gems lost at the end of the run, Faith spent per Office tab, permits earned, and class gear level. The soak now prints these as `economy:` lines.
- **Seeds:** 1, 101 and 201, each run with saving for shop sigils on (the default) and off (`--nosave`).
- **Limits:** the bot walks rooms in door order and buys the cheapest items first. So it rarely buys Essences or Rank Ups and never promotes, and the gem figures say little about what a player would choose.

## Income

| Per floor | Gold (= Faith) | Gems |
|---|---|---|
| Floors 1–9 | 36–41, flat | 11–12, flat |
| Floor 10 (boss) | ~50 | ~10 |
| Full clear | ~405 | ~117 |

- Income does not grow with depth, but every shop price grows by 10% per floor (`shopPriceGrowth`).
- Gems: a full clear spends about 93 in the shop (mostly perks and potions) and loses about 24 when the run ends.
- Renown: 0.6 to 0.7 permits per run, and the roster is full at run 16.

## Prices

| Item | Currency | Price | Cost in income |
|---|---|---|---|
| Shop weapon or armor upgrade | gold | 40 on floor 1, rising to 76 on floor 10 | 1 to 2 floors of gold |
| Shop sigil (10% of floors) | gold | 250 on floor 1, rising to 475 on floor 10 | more gold than a run earns before the floor it appears on |
| Shop Essence / Rank Up / perk / potion | gems | 12 / 20 / 8 (+25% per stack) / 6 | about 1 to 2 floors of gems |
| Sanctum: Deeper Gauge, 5 ranks | Faith | 150 / 300 / 600 / 1200 / 2400 (4,650 in all) | about 11 full clears |
| Sanctum: Opening Blessing, 2 ranks | Faith | 500 / 1,500 | about 5 full clears |
| Stat unlocks (6 the roster can use) | Faith | 300 each | about 0.75 full clears each |
| Epic Essence unlock (1 the roster can use) | Faith | 600 | about 1.5 full clears |
| Promotion | Faith | 800 per class | the roster cannot use it yet |
| Open a socket | gear levels | 4 levels | no Faith |

## Pacing (seed 1, saving on, Office on)

| Goal | Run reached |
|---|---|
| First floor-10 clear | 11 |
| Roster complete (20 heroes) | 16 |
| Every Faith item bought | 31 (51 when the bot buys shop gear) |
| Class gear average 19 of 20 | 34 |
| Sockets open (8, the party's) | 23 to 30 |
| Sigils owned at run 60 | 10 (bosses and Elites only) |

After about run 35 the dungeon has nothing left to give except sigil ranks: gear is capped, the roster is full and Faith has no use.

## Trial: flat shop sigil price (scratch data)

New tunable `ShopSigilPriceGrowth` (default 0.1, the same growth as before; 0 keeps the price flat). Sixty runs per cell, with the Office on:

| Sigil price | Bot | Victories (seeds 1 / 101 / 201) | Sigils bought | Sigils found in all |
|---|---|---|---|---|
| 250, +10%/floor (now) | saves | 46 / 45 / 45 | 0 / 0 / 0 | 10 / – / – |
| 250, +10%/floor (now) | spends | 38 / 40 / 39 | 0 / 0 / 0 | 7 / – / – |
| **250 flat** | saves | 47 / 47 / 46 | 11 / 9 / 15 | 24 / 16 / 26 |
| 250 flat | spends | 38 / 41 / 39 | 6 / 4 / 10 | 17 / 9 / 19 |
| 200 flat | saves | 49 / 45 / 43 | 15 / 12 / 19 | 31 / 21 / 30 |
| 200 flat | spends | 38 / 41 / 39 | 8 / 6 / 11 | 21 / 12 / 20 |

- **At a flat 250,** a player who saves buys a sigil about once every 4 to 6 runs, and the shop roughly doubles the sigils a company owns by run 60.
- **At 200,** it is about once every 3 to 5 runs.
- Saving still costs the bot its shop gear. That trade is intended: it is the choice the sigil should offer.

## Draft values and decisions for the director

| # | Topic | Draft (recommended first) | Alternatives |
|---|---|---|---|
| 1 | Shop sigil price | `ShopSigilPriceGrowth` 0 (flat 250) | flat 200; keep growth and lower the base |
| 2 | Shop gear | Make it a sure upgrade again (GDD), price unchanged | keep the chance roll and cut the price to 25 |
| 3 | Faith after run 30 | Add Faith fees to existing actions: opening a socket (e.g. 300) and moving a sigil (Phase 8 open item, e.g. 100) | a repeatable sink (e.g. a Faith reroll of the recruitment offer); or accept the pile until later dungeons add sinks |
| 4 | Income vs depth | Leave income flat and slow price growth to 5% per floor | grow income 10% per floor to match prices |
| 5 | Renown after the roster is full | Leave it until Phase 7 (promotion) | let spare permits convert to Faith |
| 6 | Values in code | Move the economy values in `runConfig.ts`, `temple.ts`, `sanctum.ts` and `promotion.ts` into a new `data/EconomyData.csv`, with today's values | leave them in code |

Only item 1 was trialled; items 2 to 5 change behaviour or add systems and need a decision first. Item 6 changes no values.

## Files

- `src/core/liveSoak.ts`: economy tallies (`LiveSoakEcon`).
- `scripts/soak.ts`: `economy:` summary lines.
- `src/core/sigils.ts`, `src/core/runFlow.ts`, `data/GearProgressionData.csv`: the `ShopSigilPriceGrowth` tunable (0.1, so no change).
