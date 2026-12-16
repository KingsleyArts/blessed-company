# Four new advanced classes: draft for the director (Dec 16)

Status: DRAFT. Nothing here is built or tested. Every number is a first guess that a soak must check.

**Director's answer (Dec 16):** Stormcaller, Sharpshooter and Duelist are accepted. The Trapper is provisional: the director is undecided on keeping it and will test it before deciding.

This fills the four empty places in the advanced class list from [promotion-options.md](promotion-options.md): the Caster's second path, both Archer paths and the Rogue's second path.

## How to answer

For each class: accept it, change it, or pick one of the alternatives listed under it. Names are free to change.

## What every design follows

These come from the promotion decisions already made:

- A promoted hero **keeps** the name, the personal passive, the basic attack, the base class passive and the base class gear.
- A promoted hero **gains** the advanced class's passive and base stats.
- A promoted hero **swaps** the active ability for the advanced class's active.
- Each advanced class brings about six Essences of its own. Essences for the replaced active are no longer offered to that hero.

The two paths of a base class should ask for different party play, so the choice is more than "which does more damage".

## Summary

| Base class | Existing path | New path | The difference |
|---|---|---|---|
| Caster | Mage: area damage on a clump, builds up on one target | **Stormcaller** | Lightning jumps between spread-out enemies and makes them take more damage from everyone |
| Archer | none | **Sharpshooter** | One heavy shot at the enemy back row, from farther away |
| Archer | none | **Trapper** | Traps that hold enemies before they reach the back row |
| Rogue | Assassin: finishes weak enemies | **Duelist** | Ties up the strongest enemy and survives it |

---

## 1. Caster: Stormcaller

**Role.** Damage that spreads. The Mage wants enemies standing together; the Stormcaller is best when they are scattered, and sets the rest of the party up.

| | Caster | Mage | Stormcaller |
|---|---|---|---|
| Health | 115 | 130 | 125 |
| Damage | 13 | 16 | 14 |
| Attacks per second | 0.7 | 0.7 | 0.8 |

**Active: Arc Lightning** (replaces Mana Burst; cooldown 9 s). Lightning strikes the target for 180% damage, then jumps to up to 3 more enemies. Each jump reaches an enemy within 2 hexes of the last one hit and deals 75% of the hit before it (180, 135, 101, 76). No enemy is hit twice.

**Passive: Shock.** An enemy hit by Arc Lightning or by an Overcharge burst is Shocked for 4 s: it takes 10% more damage from every hero.

**Kept from the Caster.** Spark Bolt, and Overcharge (every fourth Spark Bolt bursts on the target and the enemies next to it). The faster attacks mean Overcharge, and so Shock, comes up more often.

**Given up.** Mana Burst's slow. The Mage path gives that up too.

**Essences (six, DRAFT):**

| Essence | Kind | Rarity | Text |
|---|---|---|---|
| Long Arc | active | common | Arc Lightning jumps {1\|1\|2} more times and each jump reaches 1 hex farther. |
| Clean Current | active | rare | Each jump deals {80%\|85%\|90%} of the hit before it instead of 75%. |
| Thunderclap | active | rare | The last enemy Arc Lightning hits is held in place for {0.5 s\|0.75 s\|1 s}. |
| Deep Shock | passive | common | Shocked enemies take {12.5%\|14%\|15%} more damage instead of 10%. |
| Live Wire | passive | rare | When a Shocked enemy dies, the nearest enemy within 2 hexes is Shocked and takes {30%\|45%\|60%} damage. |
| Storm Front | passive | epic | While 3 or more enemies are Shocked, the Stormcaller casts {15%\|22.5%\|30%} faster. |

**New to build.** A jump from enemy to enemy (the code has nothing that hops between targets with a distance limit); a lightning effect between two units. Shock can reuse how the Archer's Marked Prey Essence already makes an enemy take more damage.

**Alternatives.**
- *Frostbinder*: control instead of damage. The active freezes the target's hex and the hexes around it, holding enemies for 1.5 s; the passive makes held or slowed enemies take more damage from the Frostbinder.
- *Hexer*: curses. The active weakens the strongest enemy (it deals less damage and takes more) for 6 s; the passive spreads the curse to a nearby enemy when the cursed one dies.

---

## 2. Archer: Sharpshooter

**Role.** Removes the enemy that the front line cannot reach: the Shaman who heals, then the enemy Archers.

| | Archer | Sharpshooter |
|---|---|---|
| Health | 120 | 120 |
| Damage | 10 | 12 |
| Attacks per second | 1.0 | 0.9 |
| Reach | 3 hexes | 4 hexes |

**Active: Aimed Shot** (replaces Pinning Shot; cooldown 10 s; 1.5 s to aim). One arrow for 320% damage that ignores the target's Defense. It picks a Shaman first, then an enemy Archer, then the enemy with the most health. It reaches any enemy in the room.

**Passive: Long Sight.** Reach is 4 hexes instead of 3. Arrow Shot deals 8% more damage for each hex between the Sharpshooter and the target beyond the first (24% at 4 hexes).

**Kept from the Archer.** Arrow Shot, and Steady Aim (20% more damage while no enemy stands next to the Archer). Both passives reward staying far back, so a Sharpshooter who is reached loses a lot.

**Given up.** Pinning Shot's slow, which protected the back row. The party needs another way to stop enemies that slip past.

**Essences (six, DRAFT):**

| Essence | Kind | Rarity | Text |
|---|---|---|---|
| Steady Breath | active | common | Aimed Shot takes {0.25 s\|0.4 s\|0.5 s} less time to aim. |
| Heartseeker | active | rare | Aimed Shot is always a critical hit with {10%\|20%\|30%} extra crit damage. |
| Second Arrow | active | rare | If Aimed Shot kills, it comes back {3 s\|4 s\|5 s} sooner. |
| Silencing Shot | active | epic | Aimed Shot stops the target's cast and its abilities for {1 s\|1.5 s\|2 s}. |
| Farther Still | passive | common | Long Sight gives {10%\|11%\|12%} per hex instead of 8%. |
| High Ground | passive | rare | The first Arrow Shot at each new target deals {30%\|45%\|60%} more. |

**New to build.** A cast time on an Archer ability (the code has cast times for other abilities); a target order of Shaman, Archer, most health; damage that ignores Defense; a reach change from a passive.

**Check in the soak.** Long Sight and Steady Aim multiply together. With gear this may be too much single-target damage against bosses.

**Alternatives.** See after the Trapper: three ideas are listed for the two Archer places.

---

## 3. Archer: Trapper

**Role.** Protects the back row. The Sharpshooter kills what is far away; the Trapper stops what is coming.

| | Archer | Trapper |
|---|---|---|
| Health | 120 | 140 |
| Damage | 10 | 11 |
| Attacks per second | 1.0 | 1.0 |

**Active: Snare Trap** (replaces Pinning Shot; cooldown 9 s). Sets a trap on a free hex next to the hero with the least health. The first enemy to step onto it is held in place for 2 s and takes 150% damage, and enemies next to it are slowed by 40% for 3 s. Up to 2 traps lie at once; a trap lasts until it is sprung or the fight ends. If every hex is taken, the trap goes off under the closest enemy at once.

**Passive: Cornered.** The Trapper deals 25% more damage to enemies that are slowed or held.

**Kept from the Archer.** Arrow Shot and Steady Aim.

**Given up.** Pinning Shot's damage on demand. A trap nobody walks into does nothing, so the Trapper is weak against enemies that stay at range.

**Essences (six, DRAFT):**

| Essence | Kind | Rarity | Text |
|---|---|---|---|
| Iron Jaws | active | common | Snare Trap holds for {0.5 s\|0.75 s\|1 s} longer. |
| Barbed | active | common | A trapped enemy bleeds for {10%\|15%\|20%} damage each second for 4 s. |
| Trap Line | active | rare | Up to {3\|3\|4} traps lie at once and Snare Trap comes back {1 s\|1.5 s\|1.5 s} sooner. |
| Bait | active | rare | Enemies within 2 hexes of a trap walk toward it for {1 s\|1.5 s\|2 s} after it is set. |
| No Way Out | passive | rare | Cornered gives {30%\|35%\|40%} instead of 25%. |
| Spring-Loaded | passive | epic | When a trap is sprung, the Trapper's next {2\|3\|4} Arrow Shots are critical hits. |

**New to build.** This is the largest of the four: a trap is a new kind of thing that sits on a hex, needs to be drawn, and has to react when a unit walks in. Holding an enemy in place already exists (the Archer's Nailed Down Essence).

**Alternatives for the two Archer places.**
- *Skirmisher*: short reach, high speed. Steps back a hex after every third shot and deals more damage up close. It plays against Steady Aim instead of with it.
- *Beastmaster*: a hawk that harries one enemy. It needs new art and a new unit, which is against keeping art work small for now.
- *Warden*: support. Arrows mark enemies for the party and the active gives nearby allies attack speed.

---

## 4. Rogue: Duelist

**Role.** A second front-line body who fights one enemy. The Assassin picks the weakest enemy and finishes it; the Duelist picks the strongest and keeps it busy.

| | Rogue | Assassin | Duelist |
|---|---|---|---|
| Health | 125 | 140 | 170 |
| Damage | 12 | 14 | 13 |
| Attacks per second | 1.3 | 1.4 | 1.3 |
| Defense | 0 | 0 | 10 |

**Active: Challenge** (replaces Shadowstep; cooldown 10 s). Steps to the strongest enemy within 3 hexes and strikes it for 200% damage. For 4 s that enemy deals 25% less damage and the Duelist takes 30% less damage. That enemy becomes the target.

**Passive: Parry.** Once every 4 s, a hit on the Duelist is cut by 60%, and the Duelist's next hit deals 60% more.

**Kept from the Rogue.** Twin Daggers, and Momentum (a kill makes the active ready again at once). Against a strong target kills come later, so Momentum matters less on this path than on the Assassin's.

**Given up.** Shadowstep's reach to the weakest enemy, so the Duelist does not clear the back row.

**Essences (six, DRAFT):**

| Essence | Kind | Rarity | Text |
|---|---|---|---|
| Called Out | active | common | Challenge's effects last {1 s\|1.5 s\|2 s} longer. |
| Disarm | active | rare | The challenged enemy deals {30%\|35%\|40%} less damage instead of 25%. |
| To the Last | active | rare | Challenge deals {25%\|37.5%\|50%} more to an enemy above 60% health. |
| Quick Wrist | passive | common | Parry is ready every {3.5 s\|3.25 s\|3 s} instead of every 4 s. |
| Counter | passive | rare | When Parry cuts a hit, the attacker takes {40%\|60%\|80%} damage at once. |
| Unbroken | passive | epic | While fighting the challenged enemy, each Parry heals the Duelist for {3%\|4.5%\|6%} of max health. |

**New to build.** A step to the strongest enemy (Shadowstep's step exists but picks the weakest); Parry. Making an enemy deal less damage and a hero take less both exist already.

**Check in the soak.** A second sturdy melee hero may make parties without a Fighter work. That could be good or bad for the design: it is a question for the director once numbers exist.

**Alternatives.**
- *Trickster*: disruption. The active throws a smoke bomb on the target's hex: enemies in and next to it deal less damage and cannot use abilities for 3 s. The passive makes the Trickster untargetable for a moment after each active.
- *Venomer*: damage over time. Every hit poisons; the active spreads all poison on the target to the enemies next to it.

---

## Points that apply to all four

1. **Momentum and Essences that name the old active.** Momentum says "Shadowstep", and several Rogue, Archer and Caster Essences name the replaced active. I suggest the rule "a passive or Essence that names the base active applies to the advanced active where it still makes sense, and is not offered where it does not". This needs a pass through the lists when each class is built. The same question exists for the six older classes.
2. **Synergy Essences.** Four party Essences depend on Mana Burst's slow and one on Pinning Shot's pin. A party of promoted heroes would stop being offered them. New synergies for advanced classes can come later.
3. **Art.** No new character art is needed, as decided. Each class needs one or two small effects: a lightning arc, an aim line, a trap, a parry flash.
4. **Order of work.** Smallest first: Duelist, Sharpshooter, Stormcaller, Trapper.
5. **Not tested.** No trial was run for these designs. The earlier promotion trials used a plain +15% Damage and Health stand-in.
