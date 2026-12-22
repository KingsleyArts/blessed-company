# Guild rank and adventurer progression: implementation plan (Dec 21)

Planning only. Nothing in this plan is built beyond what section 1 lists as already in place. Source: the director's brief "Guild Rank and Adventurer Progression" of Dec 21.
Tags used: **[REQ]** established by the brief, **[PROP]** proposed content from the brief (needs approval), **[REC]** my technical recommendation, **[CONFLICT]** the brief disagrees with something already approved or built.

Supersedes `reports/plans/rank-progression.md` (my earlier rank sketch): the level thresholds there were taken from the same table and match; its "player picks learned behaviors" idea is replaced by section 4 below.

## 1. Current leveling and progression architecture (assessment)

| Part | State today | File |
|---|---|---|
| Hero level | XP per hero id (`MetaSave.heroXp`); curve `60 x level^1.35`; cap 10 until promoted, then 20 with levels 11 to 20 costing 6x; XP is not saved while stuck at 10 | `heroLevel.ts`, `economyData` |
| Level growth | flat per-level growth in damage, health, attack speed; unlocked tier 1 stats scale per level | `heroLevel.ts` |
| Roster | 20 heroes, 4 per basic class (Fighter, Healer, Caster, Archer, Rogue), each with a personal passive | `data/CharacterData.csv`, `roster.ts` |
| Guild rank | **in code since Dec 21**: `data/RankData.csv` (rank, min level, slots, available), `rank.ts`; a class shows the highest rank among its heroes; slots feed the Party column | `rank.ts`, `runManager.ts` |
| Behaviors | `data/TacticData.csv` (14 rows: 10 hero, 4 enemy), channels target/position/ability/healing, priority order, fall back to default AI. Columns `Classes` and `MinRank` exist and are **read but never enforced** and empty in every row | `src/core/tactics/*` |
| Behavior storage | `MetaSave.heroTactics`, keyed by **basic class**, full ordered column including a `default` tile | `metaSave.ts`, `labConfig.ts` |
| Editing | party column is draggable between fights and in the placement pause, never mid-fight | `runManager.ts` `behaviorsEditable()` |
| Lab | free pick list, 5-slot cap, `slots` and `heroTactics` feature toggles; no rank, level, class or signature controls | `labConfig.ts`, `labView.ts` |

Assessment: the numbers (levels, slots) are already data-driven. What is missing is everything per-hero (behaviors, pools), any pool eligibility, and signatures.

## 2. Existing class promotion system (assessment)

Built (`promotion.ts`, `data/AdvancedClassData.csv`): at level 10 a hero may take 1 of 2 advanced classes of its basic class, permanent, between runs, **for 400 Faith** (`PromotionFee`). The hero keeps name, personal passive, basic attack and class passive; gains the advanced class stats and passive and swaps its active ability. Promotion lifts the level cap to 20. Saved as `heroPath` (hero id to advanced class id). Ten advanced classes are built; the Trapper is provisional.

What it already does that the brief wants: promotion outside expeditions, level and personal passive kept, per-hero choice.

### [CONFLICT] 1. The advanced class roster
Built and approved on Dec 16, against the brief's proposed table:

| Basic class | Built (approved Dec 16) | Brief (proposed) |
|---|---|---|
| Fighter | Warrior, Barbarian | Guardian, Berserker |
| Healer | Priestess, Summoner | Priest, Oracle |
| Caster | Mage, Stormcaller | Sorcerer, Summoner |
| Archer | Sharpshooter, Trapper (provisional) | Ranger, Marksman |
| Rogue | Assassin, Duelist | Assassin, Duelist |

Only Assassin and Duelist match. The Summoner is a Healer branch today (a spirit heals the party) and a Caster branch in the brief. The brief says "retain previously approved classes where applicable", so I did not rename anything; the signature library (section 9 of the brief) is written against the brief's names and would need mapping.

### [CONFLICT] 2. The 400 Faith promotion fee
The brief says no "additional promotion currencies or mandatory trials without approval". The 400 Faith fee and the "no XP saved at level 10" rule already exist and were approved. I keep both as built unless told otherwise.

### [CONFLICT] 3. "One promotion, then Signature instead of a second promotion"
Consistent with what is built (only one promotion exists), so nothing to remove. The previously considered second promotion was never built.

### Level cap interaction (new finding, no conflict)
Today a hero cannot pass level 10 without promoting. So "level 14 without choosing an advanced class" cannot happen: a Signature can only be chosen by a promoted hero. A never-promoted hero tops out at B rank. This answers two of the brief's edge cases for free; I recommend keeping it.

## 3. Guild rank data structure [REQ table, REC structure]

Already built as `RankData.csv` (Rank, MinLevel, Slots, Available). The brief's table matches it exactly (F1/E3/D5/C7/B10/A14/S18; slots 1,2,2,3,3,4,5; available 2,4,6,9,12,15,18). Additions:
- `Unlocks` column per rank: flags read by code, `AdvancedClass` at B, `Signature` at A, `Mastery` at S.
- Levels 19 and 20 carry no rank (already true: rank is the highest threshold at or under the level).
- A load-time check that every rank has Available greater than Slots (the brief's invariant) and that ranks are in order.
- [REC] Rank stays derived from level (nothing stored), so migration and the lab can simulate it by overriding the level.

## 4. Behavior unlock and eligibility architecture

### Pool generation [REQ]
A hero's pool = universal behaviors + behaviors for its basic class + behaviors for its advanced class (once promoted) + behaviors tied to its chosen Signature, each filtered by rank. Size per rank follows `Available`.

### [CONFLICT] 4. Fixed pools versus learning
On Dec 21 you chose "fixed starter, then the player picks" for rank unlocks. The brief says the pool is "generated from rank, class and signature" and the counts are cumulative, which reads as a fixed schedule, with the player only choosing which of the pool to equip. These differ: learning means the player also shapes the pool. Options in section 15.

### [REC] Data
One new table `BehaviorUnlockData.csv`: `Behavior, Scope (Universal|BasicClass|AdvancedClass|Signature), Scope Id, MinRank`. The `Classes` and `MinRank` columns already in `TacticData.csv` can carry this without a new table: enforce them (pool filter) and add `Scope`. A load-time check proves for each hero kind and each rank that pool size equals `Available` (never more slots than pool).

### Library size gap
Hero behaviors today: 10. The target pool at S is 18 for one hero, drawn from universal plus class plus advanced plus signature. Rough need: about 6 universal, 3 per basic class (15), 2 per advanced class (20), 3 per signature (90 if all 30 existed; a few for the lab). The 10 existing behaviors cover roughly the universal tier and a little of each class. Do not write the library before the framework is validated (brief phase 9); the lab test uses the existing 10 plus the 3 added in step 8.

### Storage per hero [CONFLICT] 5
The column is stored per basic class; four Fighters share one. The brief wants an individual pool and slots per adventurer, so the store must move to the hero id.
- [REC] `heroTactics` keyed by hero id. Migration: on load, each old class entry is copied to every owned hero of that class (hero ids from `CharacterData.csv`); the old keys are dropped. The Party column then shows the party's heroes, not classes. My Dec 21 "highest rank in the class" rule is removed (it was a stopgap).
- `heroSlots(heroId)`, `heroRank(heroId)` read that hero's level and path. Combat applies per hero (`combatConfig` currently applies per class).

### Equip rules [REQ]
Behaviors in slots only; order is priority; conflicts resolve in priority order, as built; different channels run together; fallback to default AI; core competence never needs a slot (already true: the `default` tile and class defaults).

### Editing restrictions (brief asks to evaluate)
Allowed today: the guild, the placement pause, between fights. Not mid-fight. [REC] keep exactly that. Rest points inside an expedition are the "between fights" window already; no extra rule is needed. Changing the configuration never costs rank or level (true: nothing stores spent progress).

### Class change and incompatible behaviors
On promotion, on Signature change: re-filter the hero's saved order against the new pool. Behaviors still in the pool stay; behaviors that are not are removed from the order and the hero is told in a notice listing what was removed ("Bram lost: Stay near allies"). The `default` tile and order of survivors are kept. Nothing is deleted from the save beyond the equipped list; the pool is recomputed each time.

## 5. Advanced class integration [REC]
Reuse `promotion.ts`. Changes: gate promotion on `rankOfLevel(level).unlocks` including `AdvancedClass`; keep the fee as built (conflict 2); add the advanced class's behavior scope (section 4); the promotion happens only in the guild screen (the current Heroes screen) and the lab. Promotion keeps level, rank (derived), personal passive and compatible behaviors. Initially test the Rogue (Assassin and Duelist: both built, Duelist has art in progress), as the brief asks for one basic class and its two advanced classes.

## 6. Signature Ability architecture [REC]
A Signature is an extra ability: the sim already supports `extraAbilities` on a unit besides its class ability, with a per-ability timer, and ability rows already carry a `TriggerModes` list.
- Data: `SignatureData.csv` (Id, AdvancedClass, Name, Text, AbilityId, TriggerCondition, TriggerValue, TriggerRadius, Cooldown, OncePerFight, Notes) plus rows in `AbilityData.csv` and `AbilityEffectData.csv` for the effects. Conditions reuse the behavior system's condition set (`FoesClustered`, ally below health, and so on) so an automatic trigger is data, not code.
- Save: `heroSignature: Map<heroId, signatureId>`, validated on load against the hero's advanced class (an invalid id is dropped).
- Sim: a hero with a signature gets it appended to `extraAbilities` at fight start; the existing cast pipeline, timers and the per-ability hold clock from step 8 apply. It never occupies a behavior slot.
- Default logic: every signature has a built-in trigger condition so it works with no behavior equipped [REQ]; signature behaviors (section 11 of the brief) only change the condition or the target selection through the existing target/ability/healing channels.
- Mechanics that need new sim support (to be confirmed per ability when built): barriers and damage redirection (Last Bastion, Threads of Fate), survive-a-fatal-hit (Death Defiance, Perfect Counter), pull (Mana Singularity), persistent areas (Meteorfall mastery), marks (Hunter's Mark), a temporary companion. About half of the 30 need a new effect kind; this is the main cost of the whole feature. That is why the brief's "start with three for one advanced class" is the right shape.

## 7. Mastery architecture [REC]
At S rank an ability gets its enhancement. Data: a `Mastery` ability-effect set per signature (`SignatureData.csv` column `MasteryEffectIds`), applied when rank is S or the lab's mastery toggle is on. Prefer "adds an effect" over "multiplies numbers" as the brief asks. Changing signature never loses anything because mastery is rank-derived and per signature, so the new signature is simply mastered if the hero is S (the brief asks how mastery transfers: it does not need to).

## 8. Character progression interface (guild screen) [REQ list, REC layout]
Per hero panel in the Heroes screen: level and XP, class, rank, next rank and its level, slots used of total, pool count, locked slots with the rank that opens them, promotion status and choices at level 10, signature choice at A, mastery status at S, and an "upcoming" list as in the brief's example. Changes live in `src/ui/` (DOM) and are UI-layout work (no review gate). The Party column in a run stays as built and gains the per-hero rank on each hero's behavior list.
The notice shown when a new rank, class or signature choice is waiting: a badge on the hero in the guild (section 13).

## 9. Gameplay Lab testing controls [REQ list]
Extend `LabConfig` (`labConfig.ts`, `labView.ts`):
- Per hero: level, rank (derived, with an override "simulated rank" that sets slots and pool without changing stats, as the brief wants to compare F and S with equal stats), advanced class, signature, mastery on or off.
- Behavior: slot count override, pool override (all or rank-filtered), the existing pick list.
- Signature: activation threshold and cooldown overrides (reading the same data keys).
- Feature toggles per system (`ranks`, `advancedClass`, `signatures`, `mastery`) next to the existing `slots` and `heroTactics`.
- Repeatable scenarios: the lab already has seeds and encounter reset; add "same party, flip one control, re-run N seeds" as the existing `matrix` tool does.
The lab must hold stats constant: its fights use fixed stats today, so the rank override only changes tactics.

## 10. Save data and migration
| Field | Change | Migration |
|---|---|---|
| `heroTactics` | key class to hero id | copy the class entry to each owned hero of that class; keep the column order |
| `heroPath` | unchanged | none |
| `heroSignature` | new | absent means none |
| `heroXp` | unchanged | none |
| rank | derived | none |
A hero already past a milestone (for example a level 14 promoted hero in an old save) has the choice pending, not lost: the guild shows "Signature available". Behaviors saved that fall outside the new pool are removed with a notice the first time the save loads. Bump the save format version and keep the old reader.

## 11. Affected files
`data/RankData.csv`, `TacticData.csv`, new `BehaviorUnlockData.csv`, new `SignatureData.csv`, `AbilityData.csv`, `AbilityEffectData.csv`; `src/core/rank.ts`, `promotion.ts`, `metaSave.ts`, `runManager.ts`, `labConfig.ts`, `combatSim.ts` (signature ability slot, new effect kinds), `tactics/*` (pool filter); `src/ui` (guild screen), `src/game/hud.ts` (per-hero column); tests next to each. `docs/` is the director's and is not touched.

## 12. Dependencies and risks
- Per-hero store (conflict 5) is the biggest refactor; do it first, in its own commit, with the migration test.
- New sim effect kinds are the biggest cost; each needs the review gate (`src/core/`).
- Balance: signatures on top of behaviors raise power; the dungeon multipliers just lowered (balance pass 1) will need a re-measure after Phase 5.
- Names: the brief's signature names are kept as written (director Dec 21). Names such as "Divine Sanctuary" and "Second Dawn" may still change with the guild theme rename list (`theme-references.md`), a separate question.
- Art: five signatures in the lab can use existing effect placeholders [REQ].
- Portability: all rank, pool and signature definitions are CSV; rules stay in `src/core`, free of Phaser, so the Unreal port reads the same tables.

## 13. Rank advancement and expedition handling
| Situation | Handling [REC] |
|---|---|
| Reaches a rank mid-expedition | Rank is derived, so slots and pool rise at once but the equipped column does not change; an unlocked slot appears empty (default) until the guild |
| Several levels at once | Same: rank is recomputed from the level; every milestone passed is a pending item |
| Level 10 without choosing an advanced class | Cannot pass 10 (cap); stays B rank with promotion pending |
| Level 14 without a signature | Pending; the signature slot is empty and the hero fights without one; no behavior needs it |
| Level 18 with a pending choice | Mastery applies only to a chosen signature; with none, S still gives the slot and pool |
| Changes advanced class | Not allowed (permanent, as built); if ever allowed, the section 4 re-filter runs |
| Changes signature | Allowed at the guild; re-filter signature behaviors; mastery carries |
| Old saves | Section 10 |
Choices are made only in the guild (outside an expedition); a "waiting" badge on the hero marks pending choices.

## 14. Respecialization [REC, not final]
Behaviors: free, any time between fights. Signature: free in the lab; in the game recommend a small Faith cost (value for the director to set; none drafted) or free at first. Advanced class: permanent as built. Mastery transfers (section 7). Removed behaviors are announced (section 4). The architecture does not lock choices: all of them are map entries re-validated on load.

## 15. Phased roadmap and acceptance criteria
Each phase ends playable in the lab or test build, tested, committed, shown to you.

| Phase | Work | Accept |
|---|---|---|
| 1 Rank architecture (partly built Dec 21) | add `Unlocks`, load checks, per-hero rank and slots; **per-hero behavior store and migration** | old save loads with each hero holding its class column; rank test over levels 1 to 20; Available > Slots check |
| 2 Behavior progression | enforce `Classes` and `MinRank`, `BehaviorUnlockData`, pool per hero, re-filter notices | pool size equals the table at every rank for every class; lab F vs S with equal stats shows a result gap (measured over 30 seeds); fingerprints unchanged with no behaviors |
| 3 Advanced class | rank-gated promotion, advanced behavior scope, Rogue first | promotion keeps level, passive, compatible behaviors; incompatible ones removed with a notice; Assassin and Duelist both testable |
| 4 Signature foundation | `SignatureData`, extra ability slot, conditions, three abilities for one advanced class | each fires by default, never when its condition is false, never takes a slot; combat tests per ability |
| 5 Signature selection | `heroSignature`, A-rank gate, guild and lab pick | three picks on identical heroes give different outcomes (win rate, health, time) in the lab; balance re-measure |
| 6 Signature behaviors | a few behaviors tied to a signature | they compete with others for slots; measured effect |
| 7 Mastery | S-rank effect per built signature | mastery changes results without invalidating encounters or beating lower ranks by more than an agreed margin |
| 8 Guild interface | the panel in section 8, notices, badges | screenshots reviewed by you; pending-choice states shown |
| 9 Content | more classes, behaviors, signatures | only after 1 to 8 are signed off |
Behavior step 9 (ranks) is Phase 1 to 2 here; step 10 (combined) is Phase 8.

## 16. Open design decisions (multiple choice, recommended first)
1. **Advanced class roster** (conflict 1): **DECIDED Dec 21 by the director: keep the ten built classes** (see section 16a). Options were: (a) keep the ten built classes and write the signatures against them, mapping the brief's identities to the nearest built class (recommended); (b) rename to the brief's roster, adding Guardian, Berserker, Oracle, Sorcerer, Ranger, Marksman and retiring the built ones; (c) a mix, class by class.
2. **Promotion fee** (conflict 2): (a) keep 400 Faith (recommended); (b) free; (c) lower fee.
3. **Pool rule** (conflict 4): (a) fixed schedule per class and rank, the player only chooses what to equip (recommended: matches the brief and keeps balance testable); (b) the player also picks what to learn (your Dec 21 answer, more guild activity, needs a learning screen and a pick budget); (c) fixed starters plus picks at C and above.
4. **Behavior store per hero** (conflict 5): (a) per hero (recommended); (b) keep per class and give all heroes of a class the same column.
5. **Signature respec cost**: (a) free (recommended for testing); (b) a Faith cost you set.
6. **Names**: DECIDED Dec 21: keep the brief's names as written.
7. **Plan B (7 to 10 dungeons)** from the earlier rank plan stays deferred; the ranks in this brief are final for 6 dungeons.

## 16a. Decision 1 applied: the brief's signatures against the ten built classes (Dec 21)
The brief's identities mapped to the nearest built class. The mapping is my draft; every row marked * needs your confirmation before any signature is written.

| Built class | Takes the brief's signatures of | Signatures | Note |
|---|---|---|---|
| Warrior (Fighter) | Guardian | Last Bastion, Aegis Domain, Shield Breaker | confirmed by the director Dec 21: Warrior is the defensive Fighter path |
| Barbarian (Fighter) | Berserker | Blood Frenzy, Titan Cleave, Death Defiance | |
| Priestess (Healer) | Priest, plus one from the Oracle | Divine Sanctuary, Second Dawn, **Astral Convergence** | decided Dec 21: Astral Convergence replaces Sacred Covenant (sustain, emergency, amplify); Sacred Covenant, Foresight and Threads of Fate are parked, no Oracle class |
| Summoner (Healer) | Summoner | Grand Familiar, Spirit Legion, Soul Convergence | stays under Healer; the brief put it under Caster |
| Mage (Caster) | Sorcerer | Meteorfall, Arcane Overload, Mana Singularity | |
| Stormcaller (Caster) | none in the brief | **approved Dec 21** (drafted in in `advanced-class-drafts-dec21.md` (Thunderhead, Chain Storm, Stormbind) | the brief's Caster slot went to Summoner, so Stormcaller has no signatures; needs a design (storm and chain themes) |
| Sharpshooter (Archer) | Marksman | Piercing Horizon, Deadeye, Suppressing Volley | |
| Trapper (Archer, provisional) | Ranger (partly) | Arrow Tempest, Hunter's Mark, Wild Pursuit | * Ranger is mobile pursuit, Trapper is traps; drafted Dec 21 (Web of Snares, Powder Keg, Safe Ground); a full Ranger build is drafted as the alternative; the Trapper is still provisional |
| Assassin (Rogue) | Assassin | Phantom Assault, Death Sentence, Shadow Dance | |
| Duelist (Rogue) | Duelist | Perfect Counter, Blade Storm, Champion's Challenge | |
Dropped for now: the Oracle's Foresight and Threads of Fate, and the Priest's Sacred Covenant, have no home (Astral Convergence went to the Priestess); they could return as ideas for a later Healer branch or support signatures. Signatures to draft: Stormcaller (3) and Trapper (3). Phase 3 and 4 (Rogue first) are unaffected.

## 16b. Decisions of Dec 21 (later), by the director

1. **Stormcaller signatures approved:** Thunderhead, Chain Storm, Stormbind (drafts in `advanced-class-drafts-dec21.md`).
2. **Archer second path: Ranger.** The Ranger build in the drafts file is the Archer's second advanced class. The Trapper is built today and stays in the game until the Ranger is built, then it is retired (its three drafted signatures are dropped). This is the Phase 3 work for Archer.
3. **No promotion fee.** The advanced class comes with the rank (B, level 10); no Faith. `PromotionFee` becomes 0 (or the fee check is removed) in Phase 3; the choice of which advanced class stays the player's, made in the guild. The "no XP stored while stuck at level 10" rule and the level cap of 10 until promoted stay as built.
4. **Behavior pools: fixed first two, then the player picks.** Each class has two fixed starter behaviors (its F-rank pool, Available 2). Every later unlock is a pick: reaching a rank that adds behaviors to the pool lets the player choose which behaviors from the class's list join the pool (the count is the table's Available), so two heroes of the same class can know different behaviors. This replaces the fixed schedule of conflict 4 (so `BehaviorUnlockData.csv` becomes a class's eligible list per rank, not a schedule).
5. **Settled together (director Dec 21: "settle all three", taking my recommended answers):**
   - **Behavior store per hero.** Each hero has its own column and pool, keyed by hero id; saved class columns are copied to every owned hero of that class on load. Phase 1 builds this first.
   - **Signature respec is free.** A hero may swap its signature at the guild any time outside a fight, at no cost; mastery applies to whichever signature is chosen at S rank.
   - **Signature names stay as written (director Dec 21, reversing the rename; the director then parked the naming decision for later, so names are provisional).** The ability names in the brief are kept, thematic to the advanced class: Hunter's Mark, Shadow Dance, Blade Storm, Death Defiance, Titan Cleave and the rest. The no-trademark line in CLAUDE.md (Conventions) was applied to these names by me; the director does not want it applied to signature names. CLAUDE.md is the director's file and I have not changed it.
6. **Pool rules from the director:**
   - **Bodyguard** is an option (in the eligible list) for every tank and every dps class: Fighter, Caster, Archer, Rogue.
   - **Finish the wounded** is an option for every dps class: Caster, Archer, Rogue.
   - **Default** is always present for every class.
   - The Healer gets starters proposed by me that do not push toward Priestess or Summoner (section 16c).

Assumption to confirm: *Default* is a tile that is always there and does not count toward the two fixed behaviors, the slots or the Available count (the Party column is built this way today: slots above the Default tile are the active ones).

## 16c. Starters (APPROVED Dec 21 by the director: all five pairs and the Default assumption)

Eligible behaviors in the library today, hero side (10): Focus ranged, Focus healers, Finish the wounded, Rescue, Bodyguard, Hold the front, Stay near allies, Focus an ally's target, Save for clusters, Emergency healing. (Guardian, Hunter, Executioner and Opportunist are enemy behaviors.)

| Class | Role | Fixed starters (F rank) | Always eligible (picked later) | Notes |
|---|---|---|---|---|
| Fighter | tank | Bodyguard, Stay near allies | Rescue, Hold the front (draft rule), Focus an ally's target | Bodyguard is the tank's first instinct; Stay near keeps it with the party |
| Caster | dps | Finish the wounded, Save for clusters | Bodyguard, Stay near allies, Focus an ally's target, Focus healers, Focus ranged | Save for clusters pairs with Mage's area active |
| Archer | dps | Finish the wounded, Stay near allies | Bodyguard, Focus healers, Focus ranged, Focus an ally's target | Stay near keeps the archer behind the party |
| Rogue | dps | Finish the wounded, Focus healers | Bodyguard, Focus ranged, Focus an ally's target, Stay near allies | Priority-target elimination |
| Healer | support | **Stay near allies, Emergency healing** | see below | |

### Healer: why these two, and how to avoid early specialization
- Between F and C rank a healer is the basic Healer, and both advanced paths are reached only at B (level 10): the Priestess heals the whole party and shields on overheal; the Summoner attacks with Spirit Bolt while a spirit heals. A starter that changes *who the healer hits* (Rescue, Finish the wounded, Focus ...) pushes toward the Summoner's damage style; a starter that changes *who the healer heals* pushes toward the Priestess's. Position and safety do neither.
- **Stay near allies** (position channel): keeps the healer within reach of the party. Neutral to both paths.
- **Emergency healing** (healing channel): the basic healing rule (heals the most hurt ally below 35% first). It is core competence for both paths, because the Summoner's spirit also heals the party and the basic Mend is the healer's own action until promotion; it does not reward damage or heal style. It also pairs with the one rule the healer already has (heal the most hurt ally).
- Neither starter touches the smite target, so the Healer is not nudged toward the Summoner style early.

**Healer picks after F (E to C, before promotion)** must also stay neutral. The library has only these healer-neutral behaviors today: Hold the front (position, but a healer holding the line is odd; I would not offer it), Focus an ally's target (smite follows allies; mild damage lean), Rescue (smite leans damage), Save for clusters (not applicable to Healer abilities: its heal is not a damage ability). So **the library is short for the Healer**: pools of 4, 6 and 9 by E, D and C need 7 more behaviors than the two starters. Proposal for new healer-neutral behaviors (names only, to be designed when approved):

| Behavior | Channel | What it would do | Leans |
|---|---|---|---|
| Heal the front line first | healing | Prefers the nearest hurt ally in the front | neither |
| Heal the weakest | healing | Prefers the ally with the lowest share of health | neither |
| Keep to the back | position | Stands behind the allies | neither |
| Keep out of reach | position | Steps away from enemies within 2 hexes | neither |
| Save the big heal | ability | Holds Soothing Wave until 2 or more allies are hurt (like Save for clusters, for heals) | neither |
At B, advanced-class behaviors arrive in pairs (Priestess-only: for example Overheal shield first; Summoner-only: for example Spirit follows the weakest), so specialization starts at promotion and not before.

These new behaviors are Phase 2 content (the library is built only after the framework is checked).

Approved Dec 21: the five starter pairs and the Default assumption. Trapper retirement: recorded in 16b item 2. Still open: the five new healer behaviors (names only, design when Phase 2 starts) and the plan's remaining decisions (behavior store per hero, signature respec cost, signature names).

## Phase 2 results (Dec 21)

Built: `data/BehaviorStarterData.csv` (the approved starters), `Classes` filled in `TacticData.csv` (MinRank is read and enforced, empty for every row), `src/core/behaviorPool.ts` (pool, eligibility, open picks, data checks), `heroKnown` in the save, `RunManager.heroPool / heroLearnable / learnBehavior / forgetBehavior / takeBehaviorNotices`, and in the Party column the pool tiles plus a "Learn a behavior" strip with one tile per behavior a hero may learn while a pick is open (tap to learn; press and hold to read it).

Library gap, as predicted: eligible behaviors per class today are Fighter 5, Caster 6, Archer 6, Rogue 6, Healer 2. A rank's pool is limited to what exists, so picks stop opening when a class runs out: Healer after its 2 starters; the others by D rank (6 available). The five new healer behaviors and the rest of the library are Phase 9 content; until then high ranks cannot fill their pool.

Measured (lab, 25 seeds per encounter, equal stats, enemy health x3): F rank = one behavior (the class starter), S rank = five behaviors.
| Encounter | F | S (focus-ally first) | S (finish-the-wounded first) |
|---|---|---|---|
| Melee swarm | win 100%, 81% health left | 100%, 85% | 100%, 82% |
| Ranged line | 100%, 86% | 100%, 88% | 100%, 86% |
| Mixed goblins | 100%, 78% | 100%, 86% | 100%, 75% |
| Shaman escort | 100%, 88% | 100%, 85% | 100%, 88% |
| Cutthroat ambush | **12%**, 3% | **100%**, 43% | 12%, 3% |
Reading: more slots help only if the extra behaviors apply. The first behavior that picks a target wins, so slots after a behavior that always picks (Finish the wounded, Focus ally) are never reached. S rank beat F rank clearly when the picks were well ordered and not at all when they were not. This is a design result for the director: the "ranks change results" goal holds only if behaviors are conditional (apply only some of the time) or if slots combine channels (target + position + ability), not several target rules. Phase 2 does not change any rule; options are listed in the report.

## Conditional behaviors (Dec 22, director's choice after the Phase 2 result)

Built: four hero target behaviors that apply only sometimes and otherwise leave the choice to the next one: **Finish the weak** (nearest enemy below 30% health; Caster, Archer, Rogue), **Pick off the straggler** (nearest enemy with no ally within 2 hexes; Archer, Rogue), **Break up the pack** (the enemy with the most enemies around it, once 3 or more stand within 2 hexes; Caster, Archer), **Guard the back line** (whoever is attacking the healer or an archer; Fighter, Rogue). Two new selectors (`NearestBelow`, `MostCrowded`); selectors now also receive the behavior's radius. Eligible counts now: Fighter 6, Caster 8, Archer 9, Rogue 9, Healer 2.

Measured (lab, 20 seeds, enemy health x3, equal stats):
| Setup (S rank, five behaviors) | Mixed goblins | Ranged line | Cutthroat ambush |
|---|---|---|---|
| F rank (one behavior) | 100%, 77% health left | 100%, 86% | 5%, 2% |
| Conditionals first (old ordering, finish-the-wounded) | 100%, 74% | 100%, 86% | 5%, 1% |
| Conditionals first, Focus an ally's target after | 100%, 77% | 100%, 85% | **35%**, 13% |
| Focus an ally's target first, conditionals after | 100%, 86% | 100%, 87% | **100%**, 45% |
| Focus an ally's target alone | 100%, 84% | 100%, 87% | **100%**, 45% |
Readings (a design result, for the director):
- Conditionals do not create a rank gap by themselves in these fights: placed below Focus an ally's target they add nothing measurable, and placed above it they hurt, because each hero then picks a different enemy and the party stops killing one target together (Cutthroat falls from 100% to 35%).
- What moved results was coordination (everyone on one enemy), not extra conditions. Most lab fights are won at F rank anyway, so only the Cutthroat ambush separates the setups.
- Order matters more than count: the value of a slot depends on what is above it. This is what the guild screen and the tooltips must teach.
Options for the next step are in the report to the director.

### Conditional behaviors now switch mid-fight (Dec 22, director: "let them switch")
Each of the four has a reassessment watch (Finish the weak: an enemy drops below 30%; Pick off the straggler: an enemy is cut off; Break up the pack: a pack of 3 forms; Guard the back line: the healer or an archer is attacked), commit time 2 s, no switch while casting, at most 5 hexes of walking. New watches `FoeAlone`, `FoeInPack`; new "better" rules so a hero leaves only a target that does not already fit. Watches and "better" rules now also receive the behavior's radius.

Re-measured with switching on (lab, 16 seeds, enemy health x3):
| Setup | Mixed goblins | Shaman escort | Cutthroat ambush |
|---|---|---|---|
| F rank (one behavior) | 100%, 86% health left | 100%, 76% | 6%, 2% |
| Focus an ally's target alone | 100%, 85% | 100%, 84% | 100%, 45% |
| Conditionals only | 100%, 85% | 100%, 75% | 6%, 3% |
| Conditionals above Focus an ally's target | 100%, 72% | 100%, 87% | 38%, 16% |
| Focus an ally's target above conditionals | 100%, 86% | 100%, 86% | 100%, 44% |
Same reading as before: letting the conditionals switch did not change the result. Alone they match F rank; above Focus an ally's target they still scatter the party; below it they add nothing measurable in these fights. Only one thing separates the lab fights, and it is party-wide target coordination.

## Phase 3 results (Dec 22): advanced class integration, Rogue first

Built: promotion is gated on the rank (`RankData.csv` Unlocks `AdvancedClass`, B rank, level 10; `kPromotionLevel` now reads it) and costs nothing (`PromotionFee` 0 in `EconomyData.csv`; the fee code stays so a price can be set again); the Heroes screen text drops the Faith cost when it is 0. A hero's behavior scope is its basic class plus its advanced class once promoted, so TacticData `Classes` may name either. Two Rogue-path behaviors (DRAFT): **Take on the toughest** (Duelist; the enemy with the most health) and **Strike the distracted** (Assassin; the nearest enemy fighting an ally), both from B rank. Promotion keeps level, rank, personal passive and every behavior the new scope still allows; behaviors that no longer fit are dropped from the column with a notice (`takeBehaviorNotices`). A promotion also syncs the pending fight.

Not in this phase (3b, needs combat work): the Ranger as the Archer's second path with the Trapper retired (new active Run Down, passive Relentless stacks), and the signature framework (Phase 4).

### Phase 3b results (Dec 22): the Ranger replaces the Trapper
Built: Ranger as the Archer's second path (HP 125, damage 10, 1.15 attacks a second, not provisional), active **Run Down** (8 s; steps up to 3 hexes to the enemy healer, else an archer, else the farthest enemy it can reach; 3 arrows at 75%; sets Relentless to its most stacks on the target), passive **Relentless** (+6% per Arrow Shot in a row on one enemy, up to 5; changing target starts over; values in `AdvancedTuneData.csv`), and six draft Essences (Long Chase, Hail of Arrows, Quick Draw, Deep Quarry, Second Wind, Hold the Line). The Trapper is gone: class row, Snare Trap, Cornered, its six Essences, trap objects, the trap view, and the `TrapFx` event. A saved Trapper (testing builds only) loads as a Ranger. The `advancedRanged` control record was re-recorded; the other 23 did not move.
Left as drafted, not built: "keeps its range" as a special movement (the Ranger's preferred distance and retreat in `ClassData.csv` carry it); the Ranger's signatures (Phase 4).
Quick check (fight tool, Warrior+Priest+class vs Grunt x2, Shaman, Archer, Brute x2, floor 4, 8 seeds): Ranger and Sharpshooter won 8 of 8; the Ranger took 29.1 s on average against the Sharpshooter's 22.7 s. The Ranger is the slower killer with these drafted numbers; its strength is meant to be the healer pick-off, which this fight only partly tests.

### Advanced class behaviors for the other paths (Dec 22 drafts)
Built from existing rules plus three small selectors (`Farthest`, `MostHurtFront`, `MostHurtBack`). All from B rank, open only to the named advanced class.
| Behavior | Open to | What it does |
|---|---|---|
| Cleave into the crowd | Warrior | goes for the enemy with the most enemies next to it (its third swing hits all of them); switches when a crowd of 2 forms |
| Take on the toughest | Duelist, Barbarian, Mage | the enemy with the most health (shared with the Duelist; the Mage's shots grow on one target) |
| Finish the weak | Barbarian (added to the Caster/Archer/Rogue list) | the nearest enemy below 30% |
| Shoot the farthest | Sharpshooter, Ranger | the enemy farthest away (Long Sight pays more per hex; the Ranger runs the back line down) |
| Mend the front line | Priestess | heals the most hurt front-line ally below 80% first |
| Mend the back line | Priestess, Summoner | heals the most hurt back-line ally below 70% first |
| Mend the weakest | Summoner | heals whoever has the least health below 90% first |
Not given a behavior of its own: the Stormcaller. Its job (jumping between a pack) is already Break up the pack and Save for clusters, which every Caster has; a Stormcaller-only behavior should wait for its signatures (Phase 4). The class ids in the data are `Priest` (shown as Priestess) and the rest as named.

## Phase 4 results (Dec 22): the signature foundation, with the Ranger's three
Built: `data/SignatureData.csv` (Id, AdvancedClass, Name, Text, AbilityId, Trigger, TriggerValue, TriggerRadius, HoldSeconds, Notes), `src/core/signature.ts` (table, `signatureFor`, `signaturesOf`), `CombatConfig.heroSignatures` (hero id to signature id; ignored unless it belongs to the hero's advanced class). A hero's signature is one more entry in its extra abilities, ready from the start of every fight, fired by its **own** condition (the behavior conditions: new `FoeNear`, `FoeStrong`, and the existing `FoesClustered`), or after waiting `HoldSeconds` ready with a target (0: never). It ignores the unit's trigger mode and any behavior's hold, never takes a behavior slot, and never fires with no enemy on the field. New effect pieces: `Mark` (every hero deals more to the target; also fixed so it works with Essences off), a `MoveSpeed` modifier (haste), selector `DangerousFoe` (boss, else elite, else most health).
Ranger signatures as drafted: **Arrow Tempest** (25 s; 150% to every enemy within 2 hexes of the enemy with most enemies around it, when 3 stand within 2 hexes, or after waiting 10 s), **Hunter's Mark** (20 s; +20% from every hero for 8 s on the most dangerous enemy, when an enemy has over 150% of the party's average health), **Wild Pursuit** (22 s; +40% move and +25% attack speed for 6 s when an enemy is within 2 hexes). The draft's "Relentless stacks never fall when she steps" is dropped (stacks only fall on a change of target); mastery effects wait for Phase 7.
Not wired yet (Phase 5): the A-rank gate, saving the choice (`heroSignature`), and the guild and lab picks. Tests configure `heroSignatures` directly. No control record moved.
Review fixes (Dec 22): Hunter's Mark now ends on time with Essences off (its countdown moved out of the Essence tick); Arrow Tempest covers 2 hex rings in hex mode (`AbilityHexRadiusArrowTempest` in `PlacementData.csv`); a hold release with nothing in reach is kept until a target appears; a signature is ready at the start of each room even with cooldowns held between rooms; `signatureOfAbility` is indexed. Left alone: the area strike counts summons and objectives when it picks its centre (the same shared selector as Arcane Bloom).
Signature drafts for the other eight advanced classes: `reports/plans/signature-drafts-dec22.md`.

## Phase 5 results (Dec 22): choosing a signature (Ranger)
Built: `MetaSave.heroSignature` (saved; an old save has none), `src/core/signatureChoice.ts` (open at A rank, level 14, and only for a promoted hero; choices are the hero's advanced class's three; a stored pick that no longer fits is not used), Temple action `Signature:<hero>:<id>` (empty id clears; free to change between fights), a Signature block on the Heroes card, `LabConfig.signatures` and a lab picker (shown at level 14 or more for a hero with an advanced class), `CombatConfig.heroSignatures` filled from the save. `scripts/signatureTrial.ts` compares the picks.
Changed: Hunter's Mark's trigger. "150% of the party's average health" never fired (enemies have 33 to 160 health, heroes 146 to 318). It now fires when a boss or elite is on the field, or an enemy has over 150% of the enemies' average health.
Trial (Ranger level 14, others level 10, floor 6, 40 seeds, enemy x1.1, no Essences): wins and hero health left, none / Arrow Tempest / Hunter's Mark / Wild Pursuit.
| Pack | None | Arrow Tempest | Hunter's Mark | Wild Pursuit |
|---|---|---|---|---|
| mixed | 100%, 76% | 100%, 83% | 100%, 78% | 100%, 80% |
| swarm | 60%, 39% | 98%, 55% | 60%, 39% | 88%, 44% |
| heavy | 100%, 79% | 100%, 84% | 100%, 79% | 100%, 82% |
| boss (lone Champion) | 100%, 88% | 100%, 88% | 100%, 86% | 100%, 88% |
The picks do play differently: Arrow Tempest is the best against groups (swarm 60% to 98%), Wild Pursuit helps next, Hunter's Mark does nothing until a boss or elite stands with others (the test packs have no elite besides the lone boss, which is won anyway). Hunter's Mark may need a bigger bonus or a place in harder fights; undecided.

## Fighter signatures built (Dec 22)
All six from `reports/plans/signature-drafts-dec22.md`, in `data/SignatureData.csv` (one condition each, optional hold):
| Path | Signature | Fires when | Does |
|---|---|---|---|
| Barbarian | Blood Frenzy (24 s) | under 70% health, or after waiting 12 s | +35% attack speed, +25% damage, 7 s |
| Barbarian | Titan Cleave (20 s) | 3 enemies within 2 hexes | 200% to every enemy within 2 hexes |
| Barbarian | Death Defiance | the fatal blow (damage code, also poison), once per fight | 1 health left, nothing gets through for 5 s |
| Warrior | Last Bastion (30 s) | an ally under 30% health | that ally gets a barrier of 40% of its health and takes 30% less, 6 s |
| Warrior | Aegis Domain (28 s) | 3 enemies within 2 hexes, or after waiting 12 s | the Warrior and allies within 2 hexes take 25% less, 8 s |
| Warrior | Shield Breaker (22 s) | a boss or elite or an outstanding enemy, or after waiting 10 s | 150% to the sturdiest enemy in reach, its abilities stopped 2 s, every hero deals 15% more to it for 6 s |
New pieces: conditions `SelfBelow`, `AllyBelow`, `FoesNearSelf`, `Never`; selectors `AlliesAroundSelf`, `StrongestEnemy`; effect `Silence` (Silencing Shot's stop now also ends with Essences off); ApplyModifier stat `Defiance`. Dropped from the drafts: Last Bastion's step beside the ally and damage redirection (no threat system); Aegis Domain's second trigger (one condition per signature). Mastery effects wait for Phase 7. Area radii: `AbilityHexRadiusTitanCleave` and `AbilityHexRadiusAegisDomain` in `PlacementData.csv` (hex mode only).
Trial (level 14 path hero, others level 10, floor 6, 30 seeds; wins, none / each): Warrior swarm 97% / Last Bastion 100% / Aegis Domain 100% / Shield Breaker 97%; Barbarian swarm 83% / Blood Frenzy 93% / Titan Cleave 100% / Death Defiance 100%. Other packs are won by all; hero health left rises 1 to 11 points. Last Bastion and Death Defiance fire rarely in these fights, which is expected for emergency abilities.

## Hunter's Mark strengthened (Dec 22): 20% to 40%
Measured on boss packs (Ranger level 14, floors 7 and 8, `scripts/signatureTrial.ts --packs boss+escort,treant`; the game has bosses but no elites, so the mark only fires for a boss, or an enemy far above its pack's health). At 20% the fights were about 2% shorter (80 seeds not needed: 0.1 to 0.6 s); at 50% about 9% shorter (1.2 to 2.3 s); at 40%, 80 seeds, fights were 4 to 8% shorter (0.7 to 1.8 s) and wins moved by -2 to +8 points (noise at this size). Set to 40%: a clear gain on bosses without making the Ranger's pick the best one against groups, where Arrow Tempest stays ahead. The text and the +20% test were updated. Win rates in these packs are noisy at 40 to 80 seeds; fight time is the steadier number.

## Ground zone built (Dec 22), with Divine Sanctuary, Suppressing Volley and Thunderhead
**The zone** (combatSim `placeZone`, `tickZones`): an effect row of type `Zone` whose Stat is `<mode>@<seconds between ticks>`, Value the amount, Duration its life. The centre is the point the row's selector chose (`AreaAtPoint`: the thickest cluster in reach; `SelfGround`: under the caster); the radius is the ability's hex rings (`PlacementData.csv`, `AbilityHexRadius<Ability>`; hex mode only). Modes: `Heal` (a share of max health a second to allies inside), `Damage` (a share of the owner's Damage a second to enemies inside), `Weaken` (enemies inside deal less damage), `Bolt` (every tick one random enemy anywhere is hit and Shocked). A zone ends when its time is up, when its owner falls, or with the fight. Fights with no zones draw no random numbers, so no control record moved.
| Signature | Class | Fires when | Does |
|---|---|---|---|
| Divine Sanctuary (30 s) | Priestess | 2 allies under 80% health | holy ground under her, 2 hex rings, 8 s: allies standing in it heal 4% of max health a second |
| Suppressing Volley (28 s) | Sharpshooter | 3 enemies within 2 hexes of one another | 4 s: enemies in the area take 40% of her Damage a second and deal 20% less |
| Thunderhead (28 s) | Stormcaller | 4 or more enemies on the field | 6 s: every 0.75 s a bolt hits a random enemy for 60% and Shocks it |
Changed from the drafts: Divine Sanctuary fires at 2 hurt allies (the draft said 3; a party has 3 or 4 heroes) and the "party under 65%" trigger is not used; Suppressing Volley's "boss with enemies near" and Thunderhead's "2 or more Shocked" fallbacks are not used (one condition per signature). Mastery effects wait for Phase 7.
Trial (level 14 path hero, others level 10, floor 6, 30 seeds; wins and hero health left, none / signature): Sharpshooter swarm 93%, 50% / 100%, 71%, mixed 80% to 89% health, fights 1.5 to 2.4 s shorter; Stormcaller swarm 83%, 49% / 100%, 60%, fights 1.7 to 3.6 s shorter; Priestess swarm 23%, 7% / 23%, 9%, mixed 51% to 55% health. **Divine Sanctuary is weak**: the ground stays where it was cast and melee allies walk out of it. Options for the director: a bigger heal or longer time, a zone that follows the Priestess, or a lower hurt threshold; undecided.

## Divine Sanctuary fixed (Dec 22)
The cause was timing, not placement or strength. A zone that follows the Priestess gave the same results as fixed ground, and 10% a second barely moved the result, but the signature cast only once a fight, late (5 to 10 s in, only after 2 allies were under 80%). Changed: fires when **1** ally is under 80% health, cooldown 30 s to 20 s, heal 4% to 8% of max health a second (8 s, 2 hex rings, fixed ground). Trial (Priestess level 14, floors 6 and 7, mixed and heavy packs, 40 seeds; none to Sanctuary): hero health left 55% to 67% and 59% to 71% at floor 6, 32% to 46% and 43% to 51% at floor 7; wins at floor 7 mixed 30% to 45%, heavy 45% to 60%; fights 1.2 to 3.9 s shorter. Follow-the-owner zones were tried and dropped (no gain).

## Caster signatures built (Dec 22): Second Dawn, Astral Convergence, Chain Storm, Stormbind, Meteorfall, Arcane Overload, Mana Singularity
New effect pieces: `HealPct`, `Shock`, `Stun`, `Strike` (a delayed area hit), `Pull` (moves enemies toward a point on the hex grid; a boss is not moved); selectors `AlliesBelow<N>` and `ShockedEnemies`; conditions `FoesScattered` and `FoesShocked`. Two fixes found on the way: ApplyModifier of `CooldownReduction` and `HealPower` did nothing (a percent of a base of 0), so they are now flat; zone and percent heals now read the caster's Heal Power.
| Signature | Fires when | Does |
|---|---|---|
| Second Dawn (26 s) | an ally under 25% | every ally under 35% gets a 15% shield (5 s), then is healed 60% of max health |
| Astral Convergence (30 s) | 2 or more enemies | allies within 3 hexes deal 20% more and heal 20% more, 8 s |
| Chain Storm (25 s) | 3 or more enemies, none with 2 others within 2 hexes | 120% to every enemy, all Shocked |
| Stormbind (26 s) | 3 or more Shocked enemies | every Shocked enemy takes 100% and is held 1.5 s |
| Meteorfall (26 s) | 3 enemies within 2 hexes | 1 s later 350% to every enemy within 2 hexes |
| Arcane Overload (28 s) | 2 or more enemies | +40% attack speed, abilities recharge 40% faster, 7 s |
| Mana Singularity (28 s) | 4 or more enemies, none with 2 others within 2 hexes | 120% within 3 hexes, then pulled 2 hexes toward the point (the draft pulled first; reversed so both rows find the same point) |
Trial (level 14 path hero, others 10, floor 6, 30 seeds; wins and hero health left, none / signature): Priestess swarm 23%, 7% / Second Dawn 53%, 21% / Astral 33%, 26%; Stormcaller swarm 83%, 49% / Chain Storm 87%, 52% / Stormbind 90%, 65% / Thunderhead 100%, 60%; Mage swarm 77%, 50% / Meteorfall 100%, 83% (fights 37% shorter) / Arcane Overload 100%, 60% / Mana Singularity 77%, 51%. **Meteorfall is far ahead** of every other pick; **Mana Singularity rarely fires** (4 scattered enemies are uncommon). Both undecided. Dropped from the drafts: Arcane Overload's "Momentum does not fall" and its same-target trigger; Astral Convergence's first-cast trigger; Chain Storm's 6-enemy cap.
Built so far: 19 of 30 (Ranger 3, Warrior 3, Barbarian 3, Priestess 3, Stormcaller 3, Mage 3, Sharpshooter 1). Not built: Summoner 3, Assassin 3, Duelist 3, Sharpshooter's Piercing Horizon and Deadeye.
