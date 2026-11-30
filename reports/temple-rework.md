# Temple rework: hero training, class upgrades, Sanctum and Vows (draft, Nov 30)

Status: proposal for director review. Nothing here is built except the Barbarian and Summoner lock (see "Done"). Numbers are drafts to be measured with the soak and `scripts/brute-blow.ts` before they ship.

## Decisions from the director (Nov 30)

- Hero unlocks are revisited after the course. **Barbarian and Summoner are locked** (not tuned). More heroes arrive at beta, so the Heroes tab stays and grows.
- **XP and hero levels** give the small stat increases and **replace the Blessings stat ranks**.
- **Fire Emblem style class upgrade:** at some point a hero chooses one of two classes to become. A second hero of the same class can evolve differently.
- **Vows are a difficulty trade-off** (harder run, bigger reward).
- **Promotion rule (Nov 30): option C.** Promote at level 10, cap 20 after, with a Faith promotion fee (amount a draft, below).

## The new Temple

| Tab | Purpose | Replaces |
|---|---|---|
| Heroes | Party picker, hero sheet, XP and level, gear levels, class upgrade (promotion) | Heroes + Equipment tabs |
| Sanctum | Faith unlocks: Essences in the pool, starting boons, miracle capacity, later heroes | Stat unlocks, Party Luck |
| Vows | Pre-expedition difficulty modifiers with a Faith multiplier | (new) |
| Report | Last expedition | unchanged |
| Settings | Settings | unchanged |

Begin Expedition stays visible on every tab. The Blessings tab is removed once its refund runs (see Migration).

## XP and levels

**Where XP comes from (draft).** Awarded to every hero that went on the expedition, win or lose, so a wipe still progresses the party:
- per kill: 1 XP; per room cleared: 6 (Combat), 12 (Elite), 25 (Boss), 8 (chest rooms);
- floor milestone: +20 on the first clear of a new best floor.
- Not tied to damage dealt or healing done, so a healer or tank is never behind a damage dealer.
- **Benched heroes get 25%** so a newly added or unused hero is not stranded far behind the party.

**What levels give.** Small flat growth per level (Damage, Health, a little Attack Speed), per class from `ClassData`, tuned so a level-capped hero without a promotion is roughly what Health +10 ranks give today. Class-specific stats from the old tier 1 list (Crit, Range, Heal Power, Spirit Damage and so on) arrive as part of the class upgrade, not as a shop.

**XP curve (draft).** XP to reach level L: `30 x L^1.35`, rounded. Measure with the soak: a mid-run party should reach the promotion level (10) in about 15 to 20 expeditions.

## Class upgrade (promotion)

**Decided: option C. Promotion is available at hero level 10 and the level cap is 20.** Faith pays a one-time promotion fee (draft 800, higher than the earlier 400 because the promotion now comes later in a hero's life; tune against the Faith a run earns). Until promoted a hero keeps levelling to 10 and then holds there with XP banked, so nothing is lost by waiting. Levels keep counting after promotion (not reset to 1, unlike Fire Emblem). Promotion gives a flat stat jump, one new passive and one rebalanced ability, and tilts which Essences the hero is offered.

Consequences to watch, since the choice now arrives late:
- Levels 1 to 10 carry the whole early game, so the per-level growth must be a bit larger than the A plan, or the first hours feel flat. Measure with the soak.
- Each hero needs a visible reason to look forward to level 10: show the two branches (names and one line each) on the Heroes tab from level 1, locked, so the choice is a goal.
- Retune the XP curve so a mid-run party reaches level 10 in roughly 15 to 20 expeditions (draft; with the `30 x L^1.35` curve, level 10 needs about 670 XP total).

**Branch examples (draft names, built on each hero's current kit):**

| Hero | Branch 1 | Branch 2 |
|---|---|---|
| Warrior | Bulwark: Taunt, threat and shields | Vanguard: damage, Steel Arc, offence |
| Mage | Arcanist: Arcane Bloom area focus | Stormcaller: single target, bolt chains |
| Priestess | Cleric: Chorus, wards, Mercy | Inquisitor: Searing Light offence |
| Assassin | Duelist: Execute and single targets | Shade: Blade Dance and multi-target |

Each branch should (1) change one ability's behaviour, (2) add one passive, and (3) bias the Essence pool toward that branch's Essences. The Essence bias is cheap and makes two heroes of the same class feel different without new content.

**Beta heroes** (Barbarian, Summoner and new ones) get branches when they unlock; the system is data-driven (a branch is a row with a stat block, an ability patch and a pool bias).

## Sanctum (Faith sinks)

Faith stops buying raw stats. It buys:
- promotion fees (above, draft 800);
- unlocking Essences into the drop pool and into rank-up windows;
- starting boons (pick 1 of 3 Essences at the start of a run);
- miracle gauge capacity;
- later: hero unlocks, once the director decides how heroes are earned.

**Faith sources:** room payouts as today, plus milestones (first boss kill, new best floor, a hero's first clear) and the Vow multiplier. Party Luck is removed; Faith should not buy more Faith.

## Vows

Optional modifiers chosen before an expedition. Each has a heat value; total heat sets a Faith (and XP) multiplier.

| Vow (draft) | Effect | Heat |
|---|---|---|
| Hasted foes | enemies move and attack faster | 1 |
| Iron Hide | elites take less damage | 1 |
| No Shop | the shop floors are skipped | 1 |
| Heavy Blows | Brute and Champion telegraphed attacks hit harder | 2 |
| Fragile Faith | no revive at the end of fights | 2 |

Multiplier draft: `1 + 0.15 x heat`, capped at 2.0 so Vows pay more without making a hard run the only efficient one. Vows unlock by best floor reached. The Brute-blow measurement (`scripts/brute-blow.ts`) is the tool to check that a Vow that touches it pays its heat honestly.

## Migration

1. Save version 3: add `heroXp` (class -> XP), `heroClassPath` (class -> branch), `vows` (selected).
2. Blessings refund: a v2 save's spent stat Faith (stat unlocks and ranks, Party Luck) is recomputed and returned as Faith once, then `statLevels`, `unlockedStats` and `partyLuck` are dropped. No real players exist yet, so a simple refund is enough.
3. Gear levels already come from the dungeon; the Equipment tab folds into each hero sheet.

## Build order (each a branch of its own)

1. **XP and levels:** `heroXp`, award on expedition end, level stats replace stat ranks, Heroes tab shows XP bar. Remove the Blessings stat shop and Party Luck, with the refund.
2. **Promotion:** branch data, the choice UI on the Heroes tab, branch effects for the four heroes.
3. **Sanctum:** Essence pool unlocks and starting boons.
4. **Vows:** selection UI, modifiers, multiplier, tests with `brute-blow.ts`.

## Open decisions for the director

1. ~~Cap and timing~~ decided: option C, promote at 10, cap 20.
2. The promotion fee amount (a fee is decided; draft 800).
3. Benched XP share (draft 25%).
4. Whether Vow heat also multiplies XP (draft: yes).

## Done

- Barbarian and Summoner locked (`kLockedHeroes` in `src/core/roster.ts`): not owned, not pickable, skipped by Auto Party; their tiles show "Locked: still being tuned". Their data, tuning rows and sim tests are untouched.
- XP and levels, stat unlocks that grow with level, Company Office naming, office background and Astra layer (merged).
- Promotion (`src/core/promotion.ts`): level 10, 800 Faith, two branches per playable hero, cap 20. Branch bonuses are stat blocks only; ability patches and Essence-pool bias are not built.
- Sanctum (`src/core/sanctum.ts`): Deeper Gauge (+10 per rank, 5 ranks), Opening Blessing (free Essence picks, 2 ranks), Epic Essence unlock (600 Faith; Commons and Rares are free). Draft costs.
- Vows (`src/core/vows.ts`): Hasted Foes, Iron Hide, No Shop, Heavy Blows, Fragile Faith; multiplier 1 + 0.15 x heat, cap 2.0, applies to Faith and XP; unlocked by best floor.

