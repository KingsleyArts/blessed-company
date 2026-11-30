# Temple rework: hero training, class upgrades, Sanctum and Vows (draft, Nov 30)

Status: proposal for director review. Nothing here is built except the Barbarian and Summoner lock (see "Done"). Numbers are drafts to be measured with the soak and `scripts/brute-blow.ts` before they ship.

## Decisions from the director (Nov 30)

- Hero unlocks are revisited after the course. **Barbarian and Summoner are locked** (not tuned). More heroes arrive at beta, so the Heroes tab stays and grows.
- **XP and hero levels** give the small stat increases and **replace the Blessings stat ranks**.
- **Fire Emblem style class upgrade:** at some point a hero chooses one of two classes to become. A second hero of the same class can evolve differently.
- **Vows are a difficulty trade-off** (harder run, bigger reward).
- Still open: level caps, and when the class upgrade becomes available.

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

**XP curve (draft).** XP to reach level L: `30 x L^1.35`, rounded. Measure with the soak: a mid-run party should reach the promotion level in about 6 to 10 expeditions.

## Class upgrade (promotion)

Open questions are the cap and the timing. Three options:

| Option | Rule | For | Against |
|---|---|---|---|
| A. Hard cap until promoted (Fire Emblem) | Level cap 5 until promoted; after promotion the cap is 15 | The choice cannot be skipped; early game stays tight; every hero meets the choice in the first session | Players can feel stalled at the cap if they delay the choice |
| B. Soft gate | No cap, promotion offered at level 5, XP slows after 5 until promoted | No wall | The choice is easy to ignore, which weakens the "evolve differently" idea |
| C. Late promotion | Promotion at level 10, cap 20 | More time with the base class | The first hours have no class decision; unlocks the main hook too late |

**Recommendation: A, promote at level 5, cap 15 after.** Faith pays a promotion fee (draft 400) so Faith keeps a meaningful, one-time hero sink. Levels keep counting after promotion (not reset to 1, unlike Fire Emblem) so XP is never wasted. Promotion gives a flat stat jump, one new passive and one rebalanced ability, and tilts which Essences the hero is offered.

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
- promotion fees (above);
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

1. Option A, B or C for the cap and timing (recommended: A, promote at 5, cap 15).
2. Promotion fee in Faith (draft 400) or free.
3. Benched XP share (draft 25%).
4. Whether Vow heat also multiplies XP (draft: yes).

## Done

- Barbarian and Summoner locked (`kLockedHeroes` in `src/core/roster.ts`): not owned, not pickable, skipped by Auto Party; their tiles show "Locked: still being tuned". Their data, tuning rows and sim tests are untouched.
