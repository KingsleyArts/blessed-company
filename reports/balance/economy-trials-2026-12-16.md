# Economy trials for E1 and E2 (Dec 16, 2026)

Status: for the director. **No shipped value changed.** The trials ran on scratch copies of the game with their own CSVs. They answer E1 (Faith piles up) and E2 (shop price growth) from `reports/plans/pre-ue-review-2026-12-15.md`.

## Summary

1. **Most of the Faith pile came from a bug, now fixed.** Class Epic Essences could not be unlocked, which hid 10 items worth 6,000 Faith. With them on sale, Faith left after 60 runs falls from 7,763-9,790 to 1,735-2,872, and the bot keeps buying until run 53-54 instead of 35-37.
2. **A 300 Faith socket fee does no harm and does little.** Victories are the same within one run. The last of the party's 8 sockets opens 1 to 5 runs later.
3. **The 100 Faith move fee was not tested.** The bot never had a reason to move a Sigil, so it never paid it.
4. **5% price growth changes almost nothing** for a player who saves for Sigils, and gives 1 to 2 more victories in 60 to one who spends freely. That is within the spread between seeds.
5. **The slow fix did not make early runs harder on average** (floor 3.18 against 3.17 over 100 runs), but very early wipes rose from 2 to 7 in 100.

## Method

- Live soak, 60 runs, Office on (`npm run soak -- --runs 60 --quiet --temple`), seeds 1 / 101 / 201, fresh company after Training. Same method as `economy-review-2026-12-15.md`.
- "Before" is commit `9254e90`. "Now" has the Dec 16 fixes.
- Fees are trial-only soak options (`--socket-fee 300 --move-fee 100`), off in the game. A control with fees of 1 gave the same runs as no fee, so the differences below come from the amounts.

## Results (seeds 1 / 101 / 201)

| Setup | Victories of 60 | Faith left at run 60 | Last Faith purchase (run) | 8 sockets open by run |
|---|---|---|---|---|
| Before the fixes | 47 / 47 / 46 | 9,093 / 9,790 / 7,763 | 35 / 35 / 37 | 25 / 25 / 29 |
| **Now** | 44 / 45 / 45 | 2,530 / 2,872 / 1,735 | 54 / 53 / 53 | 28 / 27 / 31 |
| Now + fees 300/100 | 44 / 45 / 44 | 130 / 612 / 1,598* | 60 / 60 / 54 | 29 / 32 / 33 |
| Now + 5% growth | 45 / 45 / 45 | 2,379 / 3,036 / 1,539 | 54 / 53 / 54 | 28 / 29 / 31 |
| Now + both | 45 / 45 / 45 | 2,433* / 692 / 1,539* | 54 / 60 / 54 | 30 / 30 / 31 |
| Now, spends freely | 39 / 44 / 39 | 439 / 2,395 / 1,345 | 60 / 54 / 56 | 26 / 23 / 28 |
| Now + 5%, spends freely | 41 / 45 / 41 | 978 / 570 / 393 | 58 / 60 / 60 | 24 / 21 / 25 |

\* The last Deeper Gauge rank (2,400) was still unbought, so this Faith was being saved, not piling up. The same is true of five of the six "spends freely" runs (one of them also lacks the second Opening Blessing).

Everything that takes Faith now costs 15,050 in all (9,050 before). Eight socket fees add 2,400. A late run pays about 400, so once everything is bought the pile starts growing again, about run 54 without fees and about run 60 with them.

## Early runs after the slow fix

Slows and stuns now wear off before the first Essence pick. Before, a slow from Mana Burst or Pinning Shot lasted the whole fight in those rooms. Twenty fresh companies, first five runs each (100 runs per build):

| | Before | Now |
|---|---|---|
| Average floor | 3.17 | 3.18 |
| By run 1 / 2 / 3 / 4 / 5 | 2.35 / 2.6 / 2.85 / 3.85 / 4.2 | 2.45 / 2.35 / 2.95 / 3.9 / 4.25 |
| Wiped on floor 1 | 19 | 24 |
| Ended with 0 or 1 room cleared | 2 | 7 |

The very early wipes are small numbers, and the bot places heroes simply. They are still worth watching in a playtest, because losing in the first or second room is a poor start. The 60-run soaks lost 1 to 3 victories; that comparison also includes the bot spending on Epics, so the slow fix is not the only cause.

## Recommendations

| # | Question | Recommended | Alternatives |
|---|---|---|---|
| E1 | Faith fees | **No fees for now.** The Epic unlocks fixed most of it, and promotion (Phase 7) will add a bigger use | 300 to open a socket: safe, adds about 6 runs of use. A move fee needs a playtest, not the bot |
| E2 | Shop price growth | **Leave 10%.** 5% has no clear effect | 5%: also safe, slightly kinder to players who buy gear |
| New | First-room wipes | **Watch in the next playtest** | Soften the first two rooms of floor 1 |

## Limits

The bot walks doors in order, buys the cheapest Office item first, and buys few Essences or Rank Ups. Three seeds per setup cannot show differences of one or two victories.
