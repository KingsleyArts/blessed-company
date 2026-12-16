# Promotion options (Phase 7) - DRAFT for the director, Dec 16, 2026

Nothing here is built and no value has changed. It answers D1 to D3 in `reports/plans/pre-ue-review-2026-12-15.md` and K5 in the rules spec.

## Director answers (Dec 16)

| # | Decision |
|---|---|
| 1 | At level 10 on a base class, a hero can be promoted to one of two advanced classes. The unused stat branches in the code (Bulwark, Vanguard and so on) are replaced by this |
| 2 | Promotion is permanent and happens between runs. Essences last one run, so the two only meet in which Essences a promoted hero is offered in later runs |
| 3 | **Decided (Dec 16), Trapper provisional**: Fighter: Warrior or Barbarian; Healer: Priestess or Summoner; Caster: Mage or Stormcaller; Archer: Sharpshooter or Trapper; Rogue: Assassin or Duelist. The Trapper stays only if the director's test of it goes well. Background: the list of advanced classes. Two per base class is decided (answer 1), so ten in all. **The Dragoon is removed from the game (Dec 16)**: it was a test for a class assignment. Six advanced classes exist (Warrior, Barbarian, Priestess, Summoner, Mage, Assassin), so four are new: one Caster, two Archer and one Rogue. Drafts: [new-advanced-classes.md](new-advanced-classes.md) |
| 4 | The player chooses, per hero, for good |
| 5 | Gear is shared with the base class; sockets and Sigils stay on the hero |
| 6 | 400 Faith per hero (was a draft of 800) |
| 7 | No XP is saved while a hero waits at level 10, and levels 11 to 20 cost about six times more. Tested below |
| 8 | Keep the current art. The director is sourcing or making character art; not part of this work |

From question 2, still to confirm with the first class design: a promoted hero is offered the base class's Essences, except those for the replaced active, plus the advanced class's own.

### Test of answer 7

Same trial method as below: 400 Faith, promotions first, +15% Damage and Health, seeds 1 / 101 / 201.

| Setup | Promoted on runs | Reach level 20 on runs | Victories of 60 |
|---|---|---|---|
| XP saved, today's curve | 10-15 / 9-15 / 11-16 | 12-15 / 11-15 / 13-16 | 45 / 46 / 45 |
| Not saved, today's curve | 10-15 / 9-15 / 11-16 | 13-17 / 13-17 / 15-18 | 45 / 45 / 44 |
| XP saved, 6x | 10-15 / 9-14 / 11-16 | 25-26 / 25-26 / 27 | 45 / 45 / 42 |
| Not saved, 4x | 10-15 / 9-15 / 11-16 | 22-25 / 21-25 / 23-26 | 44 / 45 / 43 |
| **Not saved, 6x** | 10-15 / 9-15 / 11-16 | 26-30 / 26-30 / 28-31 | 44 / 45 / 43 |
| Not saved, 8x | 10-15 / 9-15 / 11-16 | 31-35 / 31-35 / 33-36 | 44 / 45 / 41 |

- **The jump is gone.** Every hero starts at level 10 after promotion and takes 15 to 17 runs to reach level 20.
- **Both halves are needed.** Without saved XP but on today's curve, level 20 still comes 2 to 4 runs after promotion.
- **Win rate is about the same** as with saved XP: 0 to 2 fewer victories in 60, within what three seeds can show.
- **One thing to show the player:** a hero waiting at level 10 earns nothing, so the hero sheet should say that promotion is what starts XP again.

## Build log

**Phase 1 (Dec 16): the promotion rules, with the six advanced classes that already exist.**

Built:
- A roster hero at level 10 can be promoted for 400 Faith to an advanced class of its base class, for good, between runs. Paths so far: Fighter to Warrior or Barbarian; Healer to Priestess or Summoner; Caster to Mage; Rogue to Assassin. Archers have no path yet. The list is `data/AdvancedClassData.csv`.
- A promoted hero keeps its name, personal passive, basic attack and base class passive. It gains the advanced class's base stats and passive, and its active is swapped. The Warrior has no active, so it keeps Shield Brace.
- A hero waiting at level 10 earns no XP. Levels 11 to 20 cost 6 times the old steps (`PromotedXpScale` in `data/EconomyData.csv`).
- Essences for a replaced active, and party Essences that work through it, are no longer offered once nobody in the party has that active.
- The old stat-only branches (Bulwark, Vanguard and so on) are removed.
- The soak bot promotes heroes (`--promote 0`, `1` or `2` for never, first path, second path).

Soak, 60 runs on seeds 1 / 101 / 201, Sanctum on:

| Bot | Victories | First victory (run) | Promotions (runs) | Level 20 reached (runs) |
|---|---|---|---|---|
| Never promotes | 44 / 45 / 45 | 14 / 15 / 15 | none | never |
| First paths | 46 / 44 / 43 | 11 / 17 / 15 | 11-35 / 9-37 / 12-37 | 26-31 / 26-36 / 28-36 |
| Second paths (Barbarian, Summoner) | 46 / 45 / 45 | 14 / 14 / 15 | 11-33 / 9-35 / 12-34 | 27-31 / 25-30 / 27-31 |

No run got stuck. Promotion barely changes the win rate: by the time heroes are promoted the bot already wins most runs.

Not in phase 1:
- Advanced class Essences. A promoted hero is offered none for its new active or passive yet. The older classes' Essences were written for the old kits (several depend on Taunt) and need a pass by the director before they are offered.
- Passive Essences that name a replaced active (for example Feedback, Spellweave, Shadow Dance) are still offered and do nothing for a promoted hero.
- The Stormcaller, Sharpshooter, Trapper and Duelist.
- The rules spec in `reports/handoff/rules-spec/` does not describe promotion yet.

Open for the director:
- **Summoner.** A Healer promoted to Summoner keeps healing with Mend, and its spirits attack. The original Summoner was the other way round (the Summoner attacked, the spirit healed). This follows "keeps the basic attack".

The options as first written follow, for reference. They still mention the Dragoon, which has since been removed: read the Rogue's second path as a new class.

## The recommended version in short

At level 10, a hero pays 400 Faith and takes one of two advanced classes. Bram, for example, becomes a Warrior or a Barbarian. Bram keeps the name, personal passive, gear, Sigils and Fighter Essences, gains the Warrior's passive, and can now reach level 20.

## What the numbers say

Trial soaks on a scratch copy: 60 runs, seeds 1 / 101 / 201, Office on. The bot promotes its party heroes when they reach level 10 and it can pay. The trial gave +15% Damage and Health plus levels to 20; it did **not** include new abilities.

| Setup | The four promotions happen on runs | First victory (run) | Victories of 60 |
|---|---|---|---|
| No promotion (today) | - | 14 / 15 / 15 | 44 / 45 / 45 |
| 800 Faith, cheapest Office items first | 17-36 / 19-32 / 18-38 | 14 / 15 / 15 | 45 / 45 / 45 |
| 800 Faith, promotions first | 12-21 / 11-20 / 13-23 | 14 / 15 / 15 | 41 / 45 / 40 |
| **400 Faith, promotions first** | 10-15 / 9-15 / 11-16 | 14 / 15 / 15 | 45 / 46 / 45 |
| 200 Faith, promotions first | 9-12 / 8-11 / 10-13 | 12 / 14 / 14 | 49 / 47 / 47 |

1. **At 800 Faith, promotion comes too late.** Heroes reach level 10 around runs 7 to 10, but the first victory comes before most of the party can afford to promote.
2. **Levels 11 to 20 pass almost at once.** XP past level 10 is saved up, and level 20 needs only 3,424 in total. By runs 11 to 14 a hero already has that, so a promoted hero often jumps straight to level 20.
3. **After about run 20 the bot wins every run, promoted or not.** One dungeon has no challenge left for a promoted party. Promotion will matter most as the step into dungeon 2.

## Questions

### 1. What is promotion?
- **A (recommended). The hero becomes an advanced class.** The old level-10 branches (Bulwark, Vanguard and so on) are removed; the advanced class *is* the branch. One system to learn, build and port.
- B. Advanced class at level 10, then an old-style branch at level 20. More depth, but twice the content.
- C. Stat branches only, with no advanced classes. Cheapest, but it drops the plan for heroes to grow into the original cast.

### 2. What changes on the hero?
- **A (recommended). Add and upgrade.**
  - Keeps: name, personal passive, basic attack, basic class passive, Essences.
  - Gains: the advanced class's passive and its base stats.
  - Swaps: the active, for the advanced class's active.
- B. Full swap to the advanced class's kit. Simple to build, but the hero loses most of the Essence pool: a basic class has 16 to 18 Essences, the old classes 0 to 11.
- C. Add the passive and stats only. Safest, but a Dragoon without Dragon Dive would feel flat.

With A, three rules follow:
- A promoted hero still counts as the basic class for Essences, synergies and gear.
- Essences tied to the old active (5 per class) are offered only while someone in the party still has that active. The advanced class's own Essences join the pool.
- A hero needs room for a second class passive. The code holds only one today.

The base stats already exist in `ClassData.csv`. Against the basic class:

| Advanced class | From | Damage | Health | Other |
|---|---|---|---|---|
| Warrior | Fighter | 8 to 9 | 250 to 300 | Defense 30 to 40 |
| Barbarian | Fighter | 8 to 9 | 250 to 270 | Defense 30 to 25 |
| Priestess | Healer | 4 to 4.45 | 130 to 150 | |
| Summoner | Healer | 4 to 8 | 130 to 140 | Attacks per second 0.8 to 0.9 |
| Mage | Caster | 13 to 16 | 115 to 130 | |
| Assassin | Rogue | 12 to 14 | 125 to 140 | Attacks per second 1.3 to 1.4 |
| Dragoon | Rogue | 12 to 15 | 125 to 200 | Defense 0 to 15; attacks per second 1.3 to 1.0 |

The Dragoon gains far more Health than the Assassin, so the two need balancing against each other.

### 3. Which advanced classes?
- **A (recommended). Two per basic class, ten in all.** Seven exist and three are new. Build the first path of every class, then the second paths, and release promotion once both are in.
- B. One per basic class, five in all. Only the Archer's is new. Much less work, but there is no choice to make, and the Barbarian, Summoner and Dragoon stay unused.
- C. Two where they exist, one elsewhere. Also only one new class, but Casters and Archers get no choice.

Proposed list:

| Basic class | First path | Second path |
|---|---|---|
| Fighter | **Warrior**: holds the line; Steel Arc sweeps every third swing | **Barbarian**: stronger when hurt; Bloodrush saves allies |
| Healer | **Priestess**: big group heal; extra healing becomes shields | **Summoner**: a spirit heals steadily while the Summoner attacks |
| Caster | **Mage**: area damage; builds up on one target | **NEW**, idea: Stormcaller, lightning that jumps between enemies |
| Archer | **NEW**, idea: Sharpshooter, longer reach and one heavy shot | **NEW**, idea: Trapper, traps on hexes that slow and hold |
| Rogue | **Assassin**: finishes weak enemies; punishes distracted ones | **Dragoon**: leaps to the back row |

Two to check:
- **Dragoon under Rogue** fits the role (melee damage that reaches the back row) but not the look (plate and a lance). It could sit under Fighter instead, leaving the Rogue to need a new second path.
- **The Warrior has no active**, because Taunt is no longer part of the design. I suggest keeping Shield Brace and adding Steel Arc.

The Dragoon and the three new classes have no Essences yet. At about six each, that is 24 to write.

### 4. Who chooses the path?
- **A (recommended). The player, per hero, for good.** Two Fighters can take different paths. The hero sheet shows both from level 1, so there is something to look forward to.
- B. Each hero has a fixed path (Bram is always a Warrior). Every recruit feels distinct and there are 20 promoted looks to make instead of 40, but the player has no choice.
- C. The player, and it can be changed later for Faith. Friendlier, but the choice weighs less.

### 5. Do advanced classes share the basic class's gear?
- **A (recommended, as proposed on Dec 14). Yes.** A Warrior uses the Fighter weapon and armor, and sockets and Sigils stay on the hero. Promotion never makes a hero weaker.
- B. Yes, and promotion also opens one extra socket on that hero. A nice reward, but it moves the second socket ahead of dungeon 3.
- C. No, each advanced class has its own gear. This adds up to 20 gear tracks, and a promoted hero starts behind.

### 6. When, and what does it cost?
- **A (recommended). Level 10 and 400 Faith per hero.** Promotions spread over the climb to the first victory, with the same win rate as today.
- B. Level 10 and 800 Faith per hero (the current draft). Better if promotion is meant as a late goal.
- C. Level 10 and a first boss clear, no Faith. A clear milestone, but nobody promotes before winning.

At 400, promoting all 20 heroes costs 8,000 Faith, which also gives late Faith something to buy.

### 7. How do levels 11 to 20 work?
- **A (recommended). XP toward level 11 starts at promotion, and these levels cost about six times more.** That is about 12,000 XP in all, or roughly 15 runs at today's pace, so a hero fills out around the time a dungeon 1 gear piece does. XP saved past level 10 is not used.
- B. Keep today's curve and the saved XP. No work, but the new levels are over the moment they open.
- C. No new levels; promotion is the whole reward. Simplest, but heroes stop growing around run 15.

Each level would give the same as today. At level 20 that is +38% Damage and +57% Health from levels. Unlocked stats also double, for example +28.5% Crit Chance and Cooldown Reduction. Dungeon 2 should be tuned with that in mind.

### 8. What does a promoted hero look like?
- **A (recommended). Keep the hero's own art for now**, with a class emblem and the new class name. Make the promoted looks after the engine and art decision (the 3D course is out Dec 22).
- B. Draw them now in 2D: 40 looks with a player's choice, 20 with fixed paths, at four images each (idle, knocked out, portrait, illustration).
- C. Use the existing art of the seven old heroes. Free, but every Warrior would look the same. It suits only the four heroes drawn as their younger selves: Bram (Warrior), Liriel (Mage), Nadira (Assassin) and Solenne (Priestess).

## If you take the recommended set

1. Rules and data: paths in a CSV, the second passive, the swapped active, Essence offers, the XP curve, the save. Then a code review.
2. First paths: Warrior, Priestess, Mage, Assassin and the new Archer class. Then a soak with the real kits.
3. Second paths: Barbarian, Summoner, Dragoon and the two other new classes. Then a soak.
4. Hero sheet: both paths shown from level 1, and the choice itself.
5. Update the rules spec for the UE build.

Each new class design would come to you before it is built.

## Limits of the trial

- It tested stats, the fee and timing, not the advanced abilities. Real kits will shift the win rate, so step 2 repeats the soak.
- The bot always fields the same four starters, so it says nothing about promoting a wide roster.
- Three seeds per setup cannot show a difference of one or two victories.
- `economy-review-2026-12-15.md` lists the 800 fee as per class. In the code it is per hero, and it is treated that way here.
