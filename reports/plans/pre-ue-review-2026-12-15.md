# Before the UE build: open decisions and testing (Dec 15, 2026)

Status: for the director. Built from `reports/plans/revamp-phases.md`, the gear draft, the economy review, the GDD update draft (Dec 14) and the test suite as of commit `5fe2b77` on `beta`. Nothing in `docs/` was edited.

## 1. Decisions only the director can make

### Design (blocks a port: the UE build would have to guess)
Options for D1 to D3 (Dec 16): `reports/plans/promotion-options.md`.

| # | Decision | Where it is open |
|---|---|---|
| D1 | Phase 7: how basic classes promote into the advanced heroes, and how the old class branches (level 10, 800 Faith) fit it | revamp-phases Phase 7; GDD draft "Still OPEN" |
| D2 | Do advanced classes share their basic class's gear? (proposed yes) | gear draft Section 1 |
| D3 | Advanced class list (the old six are not pickable today; the Dragoon was removed on Dec 16) | revamp memory "Open" |
| D4 | Which milestones grant permits | Phase 6 |
| D5 | Room types offered per door choice | Phase 1 |
| D6 | Strip the dormant code (chest sequence, post-fight revive, FragileFaith, Treasure room, threat/Taunt leftovers, `shopEssencePrice`) or keep it | Phase 2 |
| D7 | Crushing Blow: floor growth for the health share; the Champion's flat Crushing Strike | Phase 9 |
| D8 | Phase 9 leftovers: event re-targeting, role-based target priority | Phase 9 "Still to do" |
| D9 | More dungeons and difficulty settings; rest of meta progression; whether the goddess theme stays | Not scheduled |
| D10 | Engine checkpoint (3D chibi art course releases Dec 22) | Not scheduled |

### Economy (report `reports/balance/economy-review-2026-12-15.md`)
| # | Decision | Recommended |
|---|---|---|
| E1 | Faith piles up after run 30 (12,210 by run 60) | Trialled Dec 16: mostly caused by the Epic unlock bug, now fixed (about 1,700-2,900 left at run 60). No fees for now; a 300 socket fee is safe (`reports/balance/economy-trials-2026-12-16.md`) |
| E2 | Shop prices grow 10%/floor, income is flat | Trialled Dec 16: 5% has no clear effect. Leave 10% |
| E3 | Renown once the roster is full | Leave until Phase 7 |
| E4 | Shop gear made sure again today (`5fe2b77`); the spending bot still wins fewer runs (38 vs 47 saving) because it skips sigils | Accept, or lower the gear price |

### Values still DRAFT or PLACEHOLDER (need a playtest, then sign-off)
- Sigils: drop rates (elite ~3%), rank 10 threshold, Lifeward 3 s, sigil move fee, every sigil's rank-1 numbers.
- Rooms: reward weights 35/25/20/20, `goldRoomMult` 1.5, recovery heal/revive 0.5, Gear room strength (one piece).
- Buffs: the whole pool in `BuffData.csv` (tiers, rooms, costs).
- Shop: perk sizes, potion belt (35% trigger, 40% heal, 6 gems / 2 charges, belt 6).
- Combat: hex size, wall margins, one-third zone, Archer reach 3, Crushing Blow 25%, live `mult` 1.1, hero health spread, Priest heal threshold 60% / Group Heal 18 s.
- Roster workbook: recruit prices, offer sizes, Training rooms.
- Gear: 5% a level, 20 levels a band, sure to 2 x floor, enemy floor growth 1.17.

### Sign-offs still outstanding
Phases 1 to 6 and Phase 9 steps 1 to 3 are all marked "BUILT, awaiting director review". Phase 8 (gear, sockets, sigils) has no review entry yet. The GDD update draft (Dec 14) is still waiting to go into `docs/gdd.md`, and it predates Phase 8 and today's economy changes.

## 2. Testing still to do

### Never checked in a browser
- Phase 3 group buffs (noted in the phase plan).
- Today's gear panel text for bought pieces ("Bought a ...", 100%).
- Sigil shop slot, socket and sigil screens end to end (unit tested only).

### Gaps in automated tests
- `src/game/hud.ts` and `RunScene.ts` have no tests (since Dec 16 the gear panel text and the HUD layout are under test in `src/ui/`). Only `combatText`, `heroMotion`, `params` and three `src/ui` files do.
- ~~Shop gear with gear choice off (`applyGear(..., true)`); a run save round-trip of `sure`.~~ Added Dec 16.
- Two Archer rules kept as `it.skip` (keeps lower band edge, spawns behind melee).
- ~~The soak bot does not use the live percentage Crushing Blow.~~ Checked Dec 16: the live bot does (now under test). Only the `--legacy` bot keeps the flat one, for its old pins.

### Playtest questions the bots cannot answer
- Is the opening fair at `mult` 1.1 with placement? Does Training teach placement?
- Do players find and buy shop sigils (the bot needed saving logic to buy any)?
- Is gems lost at run end (~23) felt as a loss?
- Pace: Phase 6 estimates slot 4 at about expedition 14 from a bot that never spends.

### Before a port
- A rules spec the UE build can follow: every formula and table in `src/core`, with the CSV that drives it. Today that knowledge is spread over code comments and dated reports.
- Values still in code instead of CSV: hex tunables, Essence per kill/room, potion trigger and heal, gear bonus per level, some `CombatConfig` defaults.

## 3. Fable work list before the weekly reset (Dec 17, 01:00 UTC)

**Status Dec 16: all seven are done.** 1: `reports/handoff/rules-spec/`. 2: `reports/qa/browser-pass-2026-12-16.md`, bugs fixed. 3: commit `16ebda1`. 4: tests for all four gaps. 5: `reports/balance/economy-trials-2026-12-16.md`. 6: `reports/gdd-update-draft-dec16.md`. 7: `reports/code-review/p8-sigils-sockets.md`, findings fixed.

Usage at 18:00 on Dec 15: weekly all models 24%, Fable 0%, 5-hour 18%. Each item below is a separate session, needs no director answer first, and ends in a commit or a report.

1. **Rules spec for the port** (largest; report only). Walk `src/core` and `data/*.csv` and write `reports/handoff/rules-spec.md`: every system, formula, order of operations, and the CSV key behind each number.
2. **Browser pass with screenshots.** Phase 3 buffs, the shop (gear and sigil), sockets and sigils, the gear panel, Training 1 and 2. Bugs listed in `reports/qa/`.
3. **Move the remaining in-code tunables to CSV**, with no value changes and a test like `economyData.test.ts`.
4. **Test gaps**: shop gear with choice off, `sure` save round-trip, the soak bot's Crushing Blow, and a first HUD test harness for the gear panel text.
5. **Trial soaks for E1 and E2** on scratch CSVs (Faith fees; 5% price growth), added to the economy report. No values change.
6. **Refresh the GDD update draft** to cover Phase 8 and the Dec 15 economy changes (a report; `docs/` stays the director's).
7. **Code-reviewer sweep of Phase 8** (`sigils.ts`, sockets in `runManager.ts`), the way Phases 1 to 9 each had one in `reports/code-review/`.

Waiting on a director answer: stripping dormant code (D6), Phase 7 work (D1 to D3).
