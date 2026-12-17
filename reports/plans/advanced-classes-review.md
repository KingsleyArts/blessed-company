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

## Checks

- Full test suite: 1,127 passed, 2 skipped (before the last small fixes; the fast suite, 1,110 tests, passes after them). Lint and typecheck clean.
- Independent code review of the whole change: no blocking or major findings. Its small points were fixed, except these, left for you:
  - **Trap with no free hex.** As in the draft, when no hex next to the hero is free the trap goes off under the closest enemy, however far away. That is rare (a hero in a corner with allies around). The reviewer suggests it should do nothing instead.
  - **The Summoner still moves like a healer.** A promoted Summoner walks toward a hurt ally as a Healer does, although the healing now comes from the spirit. The older Summoner hero did the same.
  - **Run report label.** The end-of-run damage list names a promoted Summoner's attack "Mend" instead of "Spirit Bolt".

## Not built yet

- **Advanced class Essences.** None of the ten classes offers Essences for its new active or passive. The six draft Essences per new class are in [new-advanced-classes.md](new-advanced-classes.md); the older classes' Essences were written for their old kits and need your pass.
- **Passives and Essences that name a replaced active.** Lingering Remedy fires on whatever active the hero has. Momentum makes Challenge or Execute ready on a kill. A few Essences that name Mana Burst, Pinning Shot or Shadowstep are still offered to a promoted hero and do nothing for it.
- **Art.** Lightning, traps and the parry are drawn as plain shapes. The new actives have no icon or effect strip of their own.
- **Rules spec for the port.** `reports/handoff/rules-spec/` does not describe promotion or the advanced classes yet.

## Open points for the director

1. **Trapper: the instant trap.** Keep the rule that a trap goes off at once under an enemy already beside the hero? Without it the class does very little.
2. **Trapper: keep or drop.** It now tests slightly above the Sharpshooter. Try it with the testing switch.
3. **Older classes tuned only when promoted.** The Warrior, Barbarian, Priestess, Mage and Assassin numbers above apply to promoted roster heroes; the older six-hero mode is untouched. If that mode is no longer needed, the two sets of numbers can become one.
4. **Size of the promotion step.** Promotion now adds 12 to 28 points of fights won in the trial. Say if it should be a smaller or larger step overall.
5. **Duelist and the Fighter.** The draft asked whether a second sturdy melee hero makes a party without a Fighter work. Not tested yet.
