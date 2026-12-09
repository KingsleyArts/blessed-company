# New-player experience, basic kits, party capacity and recruitment (Dec 9 session)

Autonomous session on branch `beta`. This file is the persistent checklist: tick items as they land so work can resume after a context reset.
The final report is `reports/plans/new-player-experience-report.md`.

## Decisions (made in this session; values DRAFT, all in data)

### Kits (shared per class; personal passive per character)
| Class | Basic attack | Active (auto) | Class passive |
|---|---|---|---|
| Fighter | Sword Slash (melee) | Shield Brace: with an enemy in reach, 30% less damage taken 4 s | **Shield Wall** (new, positional): allies next to him take 15% less damage |
| Healer | Mend (heal most hurt ally in 3 hexes, else attack) | Soothing Wave: heals every ally; now cast only when an ally is below 70% health | Lingering Remedy: Soothing Wave also shields everyone |
| Caster | Spark Bolt (3 hexes) | Mana Burst: aimed at the thickest cluster in reach, damage + 30% slow 2 s | Overcharge: every 4th bolt bursts on the target AND enemies next to it |
| Archer | Arrow Shot (3 hexes) | Pinning Shot: weakest enemy in reach, pinned (50% slow 2 s) + 220% | **Steady Aim** (new, positional): +20% damage while no enemy stands next to her |
| Rogue | Twin Daggers (melee) | **Shadowstep** (was Backstab): leaps to the weakest enemy within 3 hexes, 250% and makes it her target | Momentum: a kill makes Shadowstep ready |

Engine additions (reusable): `Aura` passive trigger (kept applied while its condition holds), selectors `AdjacentAllies`, `SelfIfNoEnemyAdjacent`, `SelfIfNoAllyAdjacent`, `AllAlliesIfOneLow`, `LeapTarget`; effect types `Slow`, `Leap`.

Personal passive changes: Ilan's Least Effort becomes conditional and positional (no ally next to him: +35% bolt damage); Rook's text pronoun fixed. Fenna's Hunter's Rush no longer overlaps an Archer class buff. Others kept (reviewed).

### Starting roster and capacity
- Starters stay as designated in data (Bram, Elowen, Liriel, Fenna, Nadira). NOTE: the brief lists a male Rogue starter; the data (director, Phase One) has Nadira (female). Swap = one Starter cell in the workbook.
- Party capacity 3 at start; 4th slot unlocks permanently when Floor 3 is cleared (ascended from), DRAFT, `ProgressionData.csv`.

### Recruitment
- Recruitment Permits, earned from Renown (rooms, elites, floor clears, new best floors, boss, victory). Each permit needs more Renown than the last.
- Standard: 1 permit, 3 candidates from different classes, pick one; the offer is saved (no reroll by reload).
- Direct: 3 permits, any eligible character (deterministic).
- Class-targeted dropped: with 3 recruits per class, a class offer would show the whole class and make Direct pointless.
- Tutorial (or skip) grants one permit once.
- All 15 recruits eligible from the start (pool staging supported by data, unused).

### Tutorial
- Short Training expedition: one floor of 5 rooms, curated packs, contextual tips, retry on wipe, skip from the Office.
- Party Bram, Elowen, Liriel. Completion -> permit + recruitment intro + slot 4 notice; saved, once only.

## Checklist
- [x] Engine: Aura trigger, new selectors, Slow, Leap; tests
- [x] Kit data in workbook + import; descriptions; sim check every ability fires sensibly
- [x] Placement-phase indicator for positional passives
- [x] Meta save v4: tutorial, permits, renown, offer, slots, notices; migration of v3 saves
- [x] Party slots 3/4 respected everywhere (roster, setParty, autoParty, run start, UI)
- [x] Renown/permit earning in run end; slot-4 unlock at the milestone
- [x] Recruitment core: offer roll (seeded, saved), pick, direct hire, empty/low pool
- [x] Tutorial core: floor, packs, tips per room, retry, completion, skip, no reward exploit
- [x] UI: Recruit tab, party bar locked slot, tutorial tips/retry panel, Office welcome, notices
- [x] ProgressionData.csv + TutorialData.csv in the data pipeline; workbook sheets
- [x] Tests (unit + flow), lint, build, full suite
- [x] Soak/sim pacing check (company-aware bot)
- [x] Browser playtest: fresh save -> tutorial -> recruit -> run (Training, retry, recruit and the Office checked in the browser; normal-expedition play checked headless only)
- [x] Code review pass (src/core)
- [x] Report + cost audit
