# Blessed Company rules spec (for the UE port)

Written Dec 16, 2026 from `beta` at `16ebda1`. It describes the game as the code runs it today (the live configuration), so a port can be built without reading the TypeScript. Where the code and the intended design differ, the spec follows the code and says so; the known cases are listed below.

| Part | Covers |
|---|---|
| [01-run.md](01-run.md) | The expedition: floor and route generation, doors and rewards, elites, recovery rooms, the shop, the Miracle Gauge and group buffs, Essence offers, gold/Faith/gems, run end, run saves, every random stream |
| [02-combat.md](02-combat.md) | Combat: update order, stats and modifiers, the hex grid and placement, targeting and movement, damage steps, abilities and passives, enemies and floor scaling, the Champion, Essence and Sigil effects in a fight |
| [03-meta.md](03-meta.md) | The company: roster, party slots, Training, permits and Renown, hero XP, Faith and the Sanctum, Vows, class gear, sockets and Sigils, promotion (on hold), the meta save |
| [04-data.md](04-data.md) | Every `data/*.csv`: columns, keys and values, who reads it, the workbook-owned tables, and tunables still in code |

Words: the player-facing term is **Essence**; the code says "card" for the same thing. Faith is banked run gold.

## Known differences between code and intent

The spec documents these as built. Each needs a fix or a director decision before (or during) the port.

| # | Issue | Spec says | Source |
|---|---|---|---|
| K1 | Buying a shop Sigil also grants a free Essence pick (`runFlow.ts:725-737`). | 01 section 8 lists the Sigil buy without the extra pick | QA B1 |
| K2 | Training door rewards are read one room late (`runFlow.ts:590`); the tips describe the intended doors. | 04 describes `DoorRewards` as "doors into this room" (the code's reading) | QA B2 |
| K3 | Sigil rank-10 text is shown with raw `{v3}`. | 03 section 10 | QA B3 |
| K4 | Class Epic Essences can never unlock in the live game (owner class id vs hero id, `runManager.ts:2048-2050`). | 03 section 7 | spec 03 |
| K5 | Promotion is unreachable: branches exist only for the hidden old heroes, so the level cap is 10. | 03 section 11 | spec 03 |
| K6 | Training gauge top-up sets the gauge to the difference, not the target (`runManager.ts:1727`). | 01 section 16 | spec 01 |
| K7 | The forced Elite is not guaranteed on every route, and an Elite plus a Recovery room can be the only two doors. | 01 section 4 | spec 01 |
| K8 | Shop spends come out of Faith at face value while gains are multiplied by the Vow multiplier. | 01 section 11, 03 section 7 | specs 01, 03 |
| K9 | Floor hashes multiply the seed without a 64-bit mask; a port needs big-integer maths there to match. | 01 section 14 | spec 01 |
| K10 | Stun, slow and hide timers only count down while the party owns an Essence (`cardsOn`, `combatSim.ts:1784`, `:2692`), but slows always apply (`:1888`). Before the first Essence pick, a Mana Burst or Pinning Shot slow never wears off. | 02 section 18, OPEN-1 | spec 02, checked in code |
| K11 | No enemy in `EnemyData.csv` is marked IsElite, so the Elite Hunters Essence and elite-only rules reach only the boss. | 02 section 18, OPEN-4 | spec 02 |
| K12 | The enemy multiplier is 1.1 in the game (`src/game/params.ts:42`) but 1.3 in `makeRunManagerOptions`, which calls itself "shipped". | 02 section 18, OPEN-3 | spec 02 |

Each part ends with its own list of OPEN, DRAFT and PLACEHOLDER items. The browser pass is `reports/qa/browser-pass-2026-12-16.md`.
