# Advanced classes: build and balance pass, for the director's review (Dec 16)

All ten advanced classes can now be taken by a roster hero at level 10. This page lists what was built, what the balance pass changed, the numbers behind it, and the points that need a decision.

Earlier pages: the promotion rules are in [promotion-options.md](promotion-options.md); the designs of the four new classes are in [new-advanced-classes.md](new-advanced-classes.md).

## What to review

1. The four new classes in play (Stormcaller, Sharpshooter, Duelist, and the Trapper with the testing switch).
2. The Summoner, back to the original: the hero attacks, the spirits heal.
3. The values the balance pass changed (table below). Every one is a draft for you to accept or change.
4. The open points at the end.

## The class list

| Basic class | First path | Second path |
|---|---|---|
| Fighter | Warrior | Barbarian |
| Healer | Priestess | Summoner |
| Caster | Mage | Stormcaller (new) |
| Archer | Sharpshooter (new) | Trapper (new, provisional) |
| Rogue | Assassin | Duelist (new) |

The Trapper is offered only in a testing build (the `test` switch, on by default in the dev build, never on in the public build). A hero promoted to Trapper while testing keeps the class.

## The new classes as built

Numbers are after the balance pass. Where they differ from the draft you accepted, the draft value is in brackets.

### Stormcaller (Caster)
- **Stats:** Health 125, Damage 14, 0.8 attacks per second.
- **Arc Lightning** (9 s): 180% to the target, then up to 3 jumps to the nearest enemy within 2 hexes not yet hit, each for 75% of the hit before.
- **Shock:** an enemy hit by Arc Lightning or an Overcharge burst takes 10% more damage from every hero for 4 s. The hit that applies Shock is not raised by it.
- Unchanged from the draft.

### Sharpshooter (Archer)
- **Stats:** Health 130 [120], Damage 13 [12], 1.0 attacks per second [0.9].
- **Aimed Shot** (10 s): aims for 1 s [1.5 s], then 400% [320%] that ignores Defense. Picks the enemy healer, then an archer, then the enemy with the most health, anywhere in the room.
- **Long Sight:** reach 4 hexes; Arrow Shot deals 8% more for each hex to the target beyond the first.
- Why it changed: as drafted it won no more fights than a plain Archer. It gave up Pinning Shot's slow and stood still to aim for too little.

### Duelist (Rogue)
- **Stats:** Health 160 [170], Damage 13, 1.3 attacks per second, Defense 10%.
- **Challenge** (10 s): steps to the enemy with the most health within 3 hexes and strikes for 180% [200%]. For 4 s that enemy deals 25% less and the Duelist takes 30% less.
- **Parry:** once every 4 s a hit on the Duelist is cut by 50% [60%], and the Duelist's next hit deals 40% more [60%].
- Why it changed: as drafted it dealt as much damage as the Assassin and was far sturdier.

### Trapper (Archer, provisional)
- **Stats:** Health 140, Damage 11, 1.0 attacks per second.
- **Snare Trap** (9 s): a trap on a free hex next to the hero with the least health. The first enemy to step on it takes 150% and is held for 1.5 s [2 s]; enemies next to it are slowed by 40% for 3 s. Up to 2 traps.
- **Cornered:** 25% more damage to slowed or held enemies.
- **One rule added in the balance pass:** if an enemy already stands next to that hero, the trap goes off under it at once. As drafted, a trap laid after the enemies had arrived almost never sprang (in 40 trial fights 44 traps were laid and at most 13 sprang), so the class did close to nothing. This is a design change, not only a number: please confirm it.

## The Summoner

A Healer promoted to Summoner now takes **Spirit Bolt** in place of Mend. The hero attacks; the standing spirit heals the most hurt ally; Greater Spirit is called when someone is hurt. This is the original Summoner.

- This is the one class that does not keep the basic attack. The table marks it (`SwapsAttack` in `data/AdvancedClassData.csv`), so the rule "keeps the basic attack" still holds for the other nine.
- Mend Essences, and party Essences that need Mend (Spotter, Remedy Touch), are no longer offered when the party's only Healer is a Summoner.
- The hero keeps Lingering Remedy (the Healer's class passive), which now fires on Greater Spirit.

## The balance pass

### How it was measured

A new tool, `scripts/classTrial.ts`, fights the same battles with one hero unpromoted, on its first path and on its second.

- Party of four: Fighter, Healer, Caster, plus an Archer or a Rogue. All at level 10. No gear, Essences, buffs or sigils, so only the class differs.
- Five enemy packs (mixed, flankers, heavy, swarm, the Goblin Champion), each at the hardest floor the unpromoted party still wins more than half the time, and again one floor harder.
- 40 seeds per cell: 400 fights for each class. The game's own fight rules and enemy multiplier (1.1).

The goal was that both paths of a class help about equally, and that no path is far above or below the others.

### Result: fights won

| Class | Unpromoted | First path | Second path |
|---|---|---|---|
| Fighter | 53% | Warrior 81% | Barbarian 78% |
| Healer | 53% | Priestess 65% | Summoner 65% |
| Caster | 52% | Mage 76% | Stormcaller 74% |
| Archer | 51% | Sharpshooter 66% | Trapper 71% |
| Rogue | 62% | Assassin 75% | Duelist 79% |

For comparison, the first trial with the draft numbers (one floor per pack, so an easier trial with less room at the top):

| Class | Unpromoted | First path | Second path |
|---|---|---|---|
| Fighter | 83% | Warrior 97% | Barbarian 92% |
| Healer | 83% | Priestess 84% | Summoner 95% |
| Caster | 82% | Mage 100% | Stormcaller 97% |
| Archer | 79% | Sharpshooter 77% | Trapper 84% |
| Rogue | 75% | Assassin 82% | Duelist 91% |

The Priestess and the Sharpshooter gave no gain at all, and the Mage won every fight.

### Values changed

**Older classes.** These apply only to a roster hero promoted to the class. The six older heroes of the earlier game mode keep their rows exactly as they were, because many tests of that mode pin them. The promoted values are in `data/AdvancedClassData.csv`.

| Class | Value | Was | Now | Why |
|---|---|---|---|---|
| Warrior | Health | 300 | 290 | Was the strongest path by a wide margin |
| Warrior | Defense | 40% | 35% | Same |
| Barbarian | Health | 270 | 285 | Fell far more often than the Warrior |
| Barbarian | Defense | 25% | 30% | Promotion lowered Defense below the Fighter's own 30% |
| Priestess | Healing Chorus heal (floor 1) | 13.6 per ally | 25.6 per ally | Promotion added almost nothing: the heal was cut on Dec 7 for the older mode |
| Priestess | Healing Chorus cooldown | 18 s | 14 s | Same |
| Mage | Damage | 16 | 15 | Strongest path after the Warrior |
| Mage | Arcane Bloom | 300% | 261% | Same |
| Assassin | Health | 140 | 150 | Fell in more than half its fights; was behind the Duelist |

The Summoner needed no number change after the swap to Spirit Bolt: it lands level with the Priestess.

**New classes.** See the brackets in the class sections above.

### What the trial does not show

- No gear and no Essences. Classes with higher base Damage gain more from gear than the trial shows. The advanced classes have no Essences of their own yet.
- The Fighter paths show the largest gain (about +27 points) because the party falls when its tank falls. I narrowed the gap between Warrior and Barbarian but did not push both down further.
- The Healer paths show the smallest gain (+12). Raising it more would mean stronger healing overall, which you weakened on purpose in December.
- A trial fight is one room. Cooldowns that carry between rooms (the trap, Greater Spirit) do better in a real run.

### Whole runs (soak)

The live soak bot played 60 runs on each of three seeds (1 / 101 / 201) with the Sanctum on. It promotes every hero as soon as it can; the second-path bot had the testing switch on, so its Archers became Trappers.

| Bot | Victories of 60 | First victory (run) | Heroes promoted | Level 20 reached (runs) |
|---|---|---|---|---|
| Never promotes | 44 / 45 / 45 | 14 / 15 / 15 | none | never |
| First paths | 46 / 46 / 45 | 11 / 14 / 15 | all 20, runs 9 to 41 | 25 to 31 |
| Second paths | 46 / 46 / 46 | 14 / 15 / 15 | all 20, runs 9 to 41 | 25 to 32 |

No run got stuck. As in phase 1, promotion barely moves the bot's win rate over whole runs: by the time heroes reach level 10 the bot already wins most runs, and its losses are early ones. The soak shows the classes are safe to play through, not how strong they are; the trial above is the measure of strength.

## Advanced class Essences (built Dec 16, after the classes)

A hero promoted to an advanced class is now offered that class's Essences during a run, on top of the basic class's.

**Who is offered what**
- A class's Essences are offered only when a party hero is promoted to it. Two heroes promoted to the same class share them, as characters of one basic class already do.
- Offered: the Essences for the class's active and for its passive. One Epic per class, as for every hero.
- Not offered: the older heroes' basic attack Essences (a promoted hero keeps the basic class's attack, which has its own), and the older synergy Essences. The Summoner is the exception: it took Spirit Bolt, so it is offered the two Spirit Bolt Essences.
- Epic Essences are unlocked in the Sanctum as before. An advanced class's Epic appears in that list once a company hero is promoted to the class.

**The older six classes** already had Essences from the earlier game mode; promoted heroes now get them. Counts: Warrior 3 (it has no active), Priestess 6, Mage 6, Assassin 6, Barbarian 6, Summoner 8. Their text and numbers are unchanged except that five texts lost "he" or "her", because a promoted hero can be either.

**The four new classes** have the six Essences each from the accepted draft in [new-advanced-classes.md](new-advanced-classes.md), 24 in all. Changes from the draft:

| Essence | Draft | Built | Why |
|---|---|---|---|
| Steady Breath (Sharpshooter) | aims 0.25 / 0.4 / 0.5 s faster | 0.2 / 0.3 / 0.4 s | The balance pass cut the aim from 1.5 s to 1 s |
| Storm Front (Stormcaller) | "casts faster" | Arc Lightning comes back 15 / 22.5 / 30% faster | Arc Lightning has no cast time to shorten |
| Unbroken (Duelist) | heals "while fighting the challenged enemy" | heals on each Parry while Challenge's effects last | A rule the game can state exactly |
| Silencing Shot (Sharpshooter) | stops the cast and abilities | the cast stops and the main ability does not come ready for the time; half as long on a boss | As drafted, with the boss rule other holds use |

The texts that say "instead of" now quote the tuned base numbers (Clean Current 75%, Deep Shock 10%, Farther Still 8%, No Way Out 25%, Disarm 25%, Quick Wrist 4 s).

**Checked.** A new audit tool, `scripts/essenceAudit.ts`, runs the same fights with and without each Essence on a promoted hero. All 61 Essences a promoted hero can be offered changed at least one fight. Each of the 24 new ones also has a unit test of its rule.

**Code review.** An independent review found one major fault, fixed before the commit: Silencing Shot stopped only an enemy's main ability, so a silenced Brute could still start Crushing Blow. Smaller fixes from it: Live Wire now needs the enemy to have been Shocked before the blow that killed it; Second Arrow counts only the Aimed Shot's own kill; Unbroken heals after the parried hit lands, so it is not wasted at full health. Full suite after the fixes: 1,180 passed, 2 skipped; lint clean.

**Points for you**
- **One Epic per hero.** The rule is kept per class, so a promoted hero can hold one Epic of the basic class and one of the advanced class. Say if it should be one in all.
- **Silencing Shot on a boss.** It can cancel the Champion's call for reinforcements at that health mark, as a stun already can.
- **Bait (Trapper) is weak.** Traps now go off at once under an enemy beside the hero, so a trap is seldom lying there for enemies to walk to. Bait only changed about one fight in thirty in the audit. I suggest replacing it if the Trapper stays.
- **Essence strength is not balanced yet.** The numbers are the draft's. The trial tool measures classes without Essences.
- **"Shadowstep" is the name of two things:** the Rogue's basic active and an older Assassin Essence that changes Execute.
- **Offers get more crowded.** A fully promoted party of four draws from about 24 more Essences, so a given Essence shows up less often.

**Whole runs with the Essences** (the same nine soaks as above, 60 runs on seeds 1 / 101 / 201; the bot takes the first Essence offered):

| Bot | Victories of 60 | Before the Essences |
|---|---|---|
| Never promotes | 44 / 45 / 45 | 44 / 45 / 45 |
| First paths | 47 / 46 / 46 | 46 / 46 / 45 |
| Second paths | 46 / 45 / 44 | 46 / 46 / 46 |

No run got stuck. The bot that never promotes plays exactly as before, which shows unpromoted parties are untouched. The promoted bots move by one or two runs either way, which is within the noise of 60 runs.

## Essence balance pass (Dec 17)

This covers the 24 new Essences only. The older classes' Essences were measured for comparison and not changed.

### How it was measured

`npx tsx scripts/essenceTrial.ts` runs the same 240 seeded fights (four enemy packs, floor 2, level 10 party) with and without one Essence on the promoted hero, at Rank I and Rank III. It shows the change in fight length, party health lost and the hero's own damage and healing. It measures one Essence alone, not combinations, and one room, not a whole run.

As a yardstick, the older classes' Essences at Rank III shorten a fight by about 1 to 4% (Common) and 5 to 13% (the stronger Rares). Several of the new ones did almost nothing.

### Values changed

| Essence | Was (Rank I / II / III) | Now | Fight length at Rank III, before and after |
|---|---|---|---|
| Clean Current (Stormcaller) | 80 / 85 / 90% kept per jump | 85 / 92 / 100% | -2.5% to -4.2% |
| Thunderclap | holds 0.5 / 0.75 / 1 s | 1 / 1.5 / 2 s | -1.4% to -2.2% |
| Deep Shock | 12.5 / 14 / 15% | 15 / 17.5 / 20% | -1.2% to -2.6% |
| Live Wire | 30 / 45 / 60% damage | 50 / 75 / 100% | -1.5% to -2.5% |
| Storm Front (Epic) | 3 Shocked, 15 / 22.5 / 30% faster | 2 Shocked, 40 / 60 / 80% faster | -0.2% to -6.0% |
| Heartseeker (Sharpshooter) | 10 / 20 / 30% extra crit damage | 5 / 12.5 / 20% | -12.0% to -8.5% (it was the strongest Rare) |
| Second Arrow | back 3 / 4 / 5 s sooner | 5 / 6.5 / 8 s | -0.5% to -0.8% |
| Silencing Shot (Epic) | 1 / 1.5 / 2 s | 2 / 3 / 4 s, and the text now says half as long on a boss | no change in these fights |
| Farther Still | 10 / 11 / 12% a hex | 11 / 13 / 15% | -0.9% to -1.4% |
| Barbed (Trapper) | 10 / 15 / 20% a second | 15 / 22.5 / 30% | -1.1% to -1.7% |
| Trap Line | back 1 / 1.5 / 1.5 s sooner | 1.5 / 2.25 / 3 s | health lost -0.9 to -1.7 points |
| No Way Out | 30 / 35 / 40% | 40 / 50 / 60% | -0.8% to -2.0% |
| Disarm (Duelist) | 30 / 35 / 40% less | 35 / 42.5 / 50% | health lost -0.9 to -1.8 points |
| Quick Wrist | every 3.5 / 3.25 / 3 s | 3.5 / 3 / 2.5 s | health lost -0.8 to -1.8 points |
| Unbroken (Epic) | 3 / 4.5 / 6% | 4 / 6 / 8% | health lost -3.3 to -3.8 points |

Not changed: Long Arc, Steady Breath, High Ground, Iron Jaws, Bait, Spring-Loaded, Called Out, To the Last, Counter.

### Still weak, and why numbers will not fix them

- **Second Arrow.** Aimed Shot goes for the enemy healer, an archer, then the enemy with the most health, so it seldom kills. The Essence needs a different trigger, not a bigger number.
- **Silencing Shot.** It only matters against enemies with a cast or a swing ability. The trial packs have few, so the tool cannot judge it. It needs a look in play against the Shaman, the Brute and the bosses.
- **Bait.** Unchanged; see the note above. Replace it if the Trapper stays.
- **Long Arc.** Rank III is barely better than Rank I (the extra jump seldom finds an enemy), so ranking it up is a poor pick.

### A fault found in the running game, fixed

A Barbarian was offered Second Breath, which needs Shield Brace, the active a promoted Fighter no longer has. Six basic class Essences name the basic active while filed under the attack or the passive: Second Breath, Feedback, Spellweave, Near Miss, Killing Spree, Shadow Dance. They are no longer offered once no hero of that class in the party still has the active.

Left as it is: a run saved before this change that already holds one of the six can still be offered its rank-up.

### Older Essences that look off (measured, not changed)

- No ranks: Shadowstep, Ghost (Assassin), Twin Greaters, Eternal Guardian, Legion (Summoner) do the same at Rank I and Rank III.
- Worse than nothing at Rank I: Blade Dance (Assassin), Rampage (Barbarian). Blood Price (Barbarian) loses more fights at every rank.
- Almost no effect: Overcharged Momentum (Mage), Radiant Ward (Priestess), Chain Rush (Barbarian), Spirit Burst and Soul Siphon (Summoner), Coup de Grace (Assassin).
- Very strong: Ghost (Assassin, -13.8% fight length), Martyr's Mercy (Priestess), Lingering Bloom (Mage), Glass Cannon (Mage, +12 points of fights won).

### Older Essences fixed (Dec 17, second pass)

These Essences are shared with the older six-hero mode, so the changes apply there too.

| Essence | What was wrong | Now | Fight length at Rank I / III, before and after |
|---|---|---|---|
| Rampage (Barbarian) | A fault: its three hits ignored Bloodrush's own strength, so at Rank I it dealt less than no Essence | Each hit is 40 / 50 / 60% of the usual Bloodrush hit (120 / 150 / 180% in all) | +2.4% / -2.1% to -1.1% / -4.6% |
| Blade Dance (Assassin) | Three hits of 60 / 90 / 120% damage: less than a normal Execute (300%) at Ranks I and II | 110 / 115 / 120% | +7.3% / -2.5% to -1.9% / -2.5% |
| Overcharged Momentum (Mage) | It reset the stacks on every Arcane Bloom cast, which cost more than it gave | No reset on Bloom; still 6 / 7 / 8 stacks. Stacks still clear between rooms | +0.1% / +0.1% to -1.9% / -2.1% |
| Blood Price (Barbarian) | The health drain lost fights at every rank | Drain 0.5% a second instead of 1% | fights won -5.4 / -3.8 points to -3.3 / -1.7 |
| Radiant Ward (Priestess) | No effect at Rank I | Shield 6 / 9 / 12% instead of 4 / 6 / 8% | health lost 0.0 / -0.7 to -0.1 / -1.3 points |
| Martyr's Mercy (Priestess) | Far too strong for a Rare | 50 / 75 / 100% instead of 100 / 150 / 200% | -6.3% / -10.9% to -3.0% / -6.3% |
| Lingering Bloom (Mage) | The strongest Rare | 15 / 22.5 / 30% a second instead of 20 / 30 / 40% | -8.9% / -12.9% to -7.3% / -11.2% |

Left alone, because a number will not fix them and they need the director's decision:

- **Ghost (Assassin, Epic).** Very strong, and its rank does nothing: enemies drop the Assassin the moment it hides and do not come back, so 1 s and 2 s play the same.
- **Glass Cannon (Mage, Epic).** The party wins more because enemies chase the Mage; the "draws more attention" drawback works as a benefit.
- **Twin Greaters (Summoner).** Strong at every rank: the second spirit is worth as much as an extra body at 30% strength as at 60%.
- **Shadowstep (Assassin).** Its rank changed little. Since rebuilt as Unseen Strike, one rank (see below).
- **Blood Price.** Still loses a few more fights than it wins even with the smaller drain.
- **Chain Rush, Coup de Grace.** They need a kill from the active, which is rare. **Spirit Burst, Soul Siphon.** Their trigger seldom matters (the spirit fades after the fight; the Summoner is seldom hurt).
- Eternal Guardian and Legion have one rank by design; they are not faults.

### Checks for this pass

- Seen in the running game: Essence offers for a promoted party (Summoner Essences offered, one picked), and the Sanctum list showing the Epics for Barbarian, Summoner and Sharpshooter. A Sharpshooter Essence offer was not seen on screen.
- Lint clean. Full test suite: 1,181 passed, 2 skipped.
- Six soaks of 60 runs (both class paths, three seeds): first paths 46 / 46 / 46 wins, second paths 46 / 47 / 45, no stuck run.
- Code review: nothing blocking or major. Two small points fixed (Silencing Shot's text, a Rank III test for Clean Current).
- After the second pass: lint clean; the full suite passed (1,181) before two small review fixes and the fast suite after them (1,166 passed, 2 skipped); nine soaks of 60 runs: never promote 44 / 45 / 45, first paths 47 / 46 / 46, second paths 46 / 47 / 45, no stuck run; code review found nothing blocking or major.
- The numbers in `reports/plans/new-advanced-classes.md` are the draft's; this page has the current ones.

## Checks

- Full test suite: 1,127 passed, 2 skipped (before the last small fixes; the fast suite, 1,110 tests, passes after them). Lint and typecheck clean.
- Independent code review of the whole change: no blocking or major findings. Its small points were fixed, except these, left for you:
  - **Trap with no free hex.** As in the draft, when no hex next to the hero is free the trap goes off under the closest enemy, however far away. That is rare (a hero in a corner with allies around). The reviewer suggests it should do nothing instead.
  - **The Summoner still moves like a healer.** A promoted Summoner walks toward a hurt ally as a Healer does, although the healing now comes from the spirit. The older Summoner hero did the same.
  - **Run report label.** The end-of-run damage list names a promoted Summoner's attack "Mend" instead of "Spirit Bolt".

## Not built yet

- **Synergy Essences for advanced classes.** None exist. The older heroes' synergy Essences (Pull and Bloom and the like) name the older heroes and are not offered to promoted heroes.
- **Passives and Essences that name a replaced active.** Lingering Remedy fires on whatever active the hero has. Momentum makes Challenge or Execute ready on a kill. A few Essences that name Mana Burst, Pinning Shot or Shadowstep are still offered to a promoted hero and do nothing for it.
- **Art.** Lightning, traps and the parry are drawn as plain shapes. The new actives have no icon or effect strip of their own.
- **Rules spec for the port.** `reports/handoff/rules-spec/` does not describe promotion or the advanced classes yet.

## Open points for the director

1. **Trapper: the instant trap.** Keep the rule that a trap goes off at once under an enemy already beside the hero? Without it the class does very little.
2. **Trapper: keep or drop.** It now tests slightly above the Sharpshooter. Try it with the testing switch.
3. **Older classes tuned only when promoted.** The Warrior, Barbarian, Priestess, Mage and Assassin numbers above apply to promoted roster heroes; the older six-hero mode is untouched. If that mode is no longer needed, the two sets of numbers can become one.
4. **Size of the promotion step.** Promotion now adds 12 to 28 points of fights won in the trial. Say if it should be a smaller or larger step overall.
5. **Duelist and the Fighter.** The draft asked whether a second sturdy melee hero makes a party without a Fighter work. Not tested yet.

## Threat removed; eight older Essences rebuilt (Dec 17, third pass)

Director: the threat mechanic is dropped completely; remove every reference.

- **Removed from the rules:** the threat table each enemy kept, the Threat stat and its upgrade, the class and ability threat multipliers, healing threat, the Add Threat and Threat Burst effects, the tank "lowest threat" target rule and its switch, and the threat tie-breaks. An enemy now breaks a tie by the lower unit id; the Crushing Blow bodyguard is the frontline hero closest to the marked hero.
- **Removed from the data:** `ClassData` BaseThreat and ThreatMultiplier, `AbilityData` ThreatMultiplier, the `StatDef` Threat row, effect rows Taunt_1, Rage_3, Rage_4 and Cleave_2. The roster tool and `art/roster/roster.xlsx` lost the same columns.
- **Removed from the texts:** Essence and skill texts no longer mention threat or enemy attention. The testing menu lost its two threat rows.
- **Left alone:** Taunt as a forced target (the Brute's taunt on the party is live; the Warrior Taunt data is unused). Not threat, so not removed without a decision.
- **Not edited:** `docs/` and `.claude/agents/` (the director's) still describe threat, as do old review and assignment records.
- **Old saves:** a save holding bought Threat ranks loads; the ranks are dropped.

The eight Essences and their measurements are in `essence-options.md`.

Checks: lint and typecheck clean; full suite 1,161 passed, 2 skipped; soaks of 60 runs at seeds 1 / 101 / 201 with no stuck runs: never promote 46 / 46 / 45, first classes 45 / 46 / 44, second classes 46 / 46 / 48 victories. Code review: no blocking findings; the three major ones (skill texts that still said "draws attention", Soul Siphon healing more than its text with Heal Power, a lost test) are fixed.
