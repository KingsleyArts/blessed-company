# Signature drafts (Dec 22): the other eight advanced classes

Drafts for the 24 signatures still unwritten. Built already: the Ranger's three (Phase 4). Drafted and approved earlier: the Stormcaller's three (`advanced-class-drafts-dec21.md`). Names are the brief's (kept as written; the naming decision is parked). Every number is DRAFT. Each class offers three signatures, one chosen at A rank; none takes a behavior slot; each has its own default trigger so it works with no behavior equipped.

How to read the tables: the **trigger** is the condition that sets it off (a behavior-style condition). **New to build** says what the sim does not yet have. Conditions the sim has today: `Always`, `HasTarget`, `FoeNear`, `FoeStrong`, `FoesClustered`. Conditions this page adds (small, all of the same kind): `AllyBelow x%` (an ally under x% health with an enemy near), `FoeBelow x%` (an enemy under x%), `AllyHurtCount n` (n allies under 70%), `SelfBelow x%`, `FoesScattered` (no enemy has 2 others within 2 hexes), `Always` after an opening delay.

Reading each class against its identity (what it already does):

| Class | Identity in the build today |
|---|---|
| Warrior | 290 health, 35% defense; Cleave every third swing hits every adjacent enemy; the defensive Fighter path |
| Barbarian | 285 health; Bloodrush charges and hits for 180%; Primal Fury grows with missing health, with lifesteal |
| Priestess | 150 health; Healing Chorus (one great heal to the party every 7 s); overheal becomes a shield |
| Summoner | Spirit Bolt; a healing spirit; Greater Spirit when the party is hurt |
| Mage | 15 damage, 0.7 attacks a second; Arcane Bloom (area, 7.2 s); Momentum grows on the same target |
| Sharpshooter | Aimed Shot (300% ignoring defense, healer then archer then the toughest); Long Sight (+8% per hex) |
| Assassin | 14 damage, 1.4 attacks a second; Execute; Flanker (more against an enemy busy with someone else) |
| Duelist | Twin Daggers; Challenge (steps to the strongest, ties it up); Parry (one hit cut every 4 s) |

---

## Warrior (defensive Fighter): Guardian's three

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Last Bastion** (rescue) | The hurt ally gets a barrier worth 40% of its health for 6 s and takes 30% less damage while it lasts; the Warrior steps beside it | An ally under 30% health with an enemy near it | 30 s | The barrier also heals the ally for the share of the barrier it absorbs |
| **Aegis Domain** (zone) | For 8 s the allies within 2 hexes of the Warrior take 25% less damage | 3 or more enemies within 2 hexes of the party's front, or the party under 60% on average | 28 s | The area also gives allies inside it 10% of the Warrior's defense as a flat shield each second |
| **Shield Breaker** (control) | A shield strike on the enemy with the most health in reach: 150% damage, stops its cast and abilities for 2 s, and it takes 15% more damage for 6 s | An enemy is casting, or an elite or boss is in reach | 22 s | The strike also hits every enemy next to the target at half strength |

Strategies: save one hero, protect the line, break the big one. Last Bastion needs a real barrier and a damage reduction (both exist: Shield, DamageTakenReduction). Redirecting damage to the Warrior is dropped: with no threat system in the game it would be a new rule, and the barrier does the same job.
**New to build.** The "step beside the ally" (the Ranger's Run Down step covers it). A silence on enemies exists (Silencing Shot). A "takes more damage" mark exists (Mark). The trigger `AllyBelow`.

## Barbarian (Fighter): Berserker's three

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Blood Frenzy** (boost) | For 7 s the Barbarian attacks 35% faster and deals 25% more | The Barbarian is under 70% health with an enemy near, or a boss is in the room | 24 s | Each kill during the frenzy adds 1 s to it (up to 3 s) |
| **Titan Cleave** (sweep) | One huge swing that hits every enemy within 2 hexes for 200% damage | 3 or more enemies within 2 hexes of the Barbarian | 20 s | Enemies hit are slowed 30% for 3 s |
| **Death Defiance** (survival) | The first blow that would kill the Barbarian leaves it at 1 health instead, and for 5 s it cannot fall (damage taken is stored and then lost); once per fight | The Barbarian would drop to 0 health | once per fight | The Barbarian also heals 20% of its health when it ends |

Strategies: a damage window, a crowd answer, a second life. Blood Frenzy and Titan Cleave use existing modifiers and the area strike (the Warrior's Cleave shape).
**New to build.** Death Defiance: a "survive one fatal hit" rule (new, small: intercept in the damage code). The trigger `SelfBelow`.

## Priestess (Healer): Priest's two plus Astral Convergence (decided Dec 21)

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Divine Sanctuary** (sustain) | A holy ground under the Priestess for 8 s: allies standing in it heal 4% of their max health a second | 3 or more allies under 80% health, or the party under 65% on average | 30 s | Allies in it also take 10% less damage |
| **Second Dawn** (emergency) | An instant heal of 60% of its max health to every ally under 35%, and a shield of 15% for 5 s | An ally under 25% health | 26 s | Allies it heals are cleansed of slows and holds |
| **Astral Convergence** (amplify) | For 8 s every ally within 3 hexes deals 20% more damage and heals 20% more | The first time 3 or more enemies are in reach, then whenever off cooldown with 2 or more | 30 s | The bonus becomes 30% for the Priestess's own healing |

Strategies: heal over time, panic button, damage window. Sustain a zone under feet (a new "area that follows a point" effect) is the main cost; Second Dawn and Astral Convergence use Heal, Shield and ApplyModifier.
**New to build.** A ground zone that ticks healing on units standing in it (Divine Sanctuary; the Stormcaller's Thunderhead needs the same piece, so they share the work). Conditions `AllyBelow`, `AllyHurtCount`.

## Summoner (Healer): the brief's Summoner

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Grand Familiar** (companion) | Calls a large spirit for 12 s: 3 times a Greater Spirit's health, hits hard and heals the weakest ally | An elite or boss in the room, or the party under 55% on average | 32 s | The familiar stays 6 s longer and heals for the damage it deals |
| **Spirit Legion** (swarm) | Calls 4 small spirits for 8 s that each attack the nearest enemy | An enemy within 2 hexes of any ally, 3 or more enemies in the room | 26 s | A legion spirit that dies explodes for 60% damage around it |
| **Soul Convergence** (empower) | For 8 s every spirit the Summoner has deals double damage, heals double, and is healed 25% of its health | 2 or more spirits are standing | 24 s | Spirits that end the effect alive stay empowered 3 s longer |

Strategies: one big friend, a crowd, a force multiplier. The spirits already exist (spawn, retire, damage, heal); a larger or smaller spirit is a parameter on the same effect.
**New to build.** Spawn several spirits at once with their own stats; a temporary empower on summons (a modifier on units the Summoner owns). Conditions `FoeStrong`, `AllyHurtCount`.

## Mage (Caster): Sorcerer's three

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Meteorfall** (burst) | A meteor lands 1 s after it is called: 350% damage to every enemy within 2 hexes of the centre | 3 or more enemies within 2 hexes of one another (Save for clusters' condition) | 26 s | The impact leaves burning ground for 3 s |
| **Arcane Overload** (boost) | For 7 s the Mage attacks 40% faster, Arcane Bloom comes back 40% sooner, and Momentum's stacks do not fall | The Mage has been casting at the same target for 3 s, or a boss is in the room | 28 s | Arcane Bloom hits twice during the window |
| **Mana Singularity** (control) | Pulls every enemy within 3 hexes of the target 2 hexes toward it, then deals 120% damage to all of them | 4 or more enemies in the room that are not clustered | 28 s | Enemies pulled are held 1 s |

Strategies: the big crowd hit, a damage window, a way to make a scattered fight into a clustered one for the Mage's own Arcane Bloom. Meteorfall differs from the Bloom by its delay and size. Mana Singularity needs a pull (move enemies on the hex grid).
**New to build.** The delayed strike (the build has delayed events); a pull effect; burning ground is mastery only.

## Sharpshooter (Archer): Marksman's three

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Piercing Horizon** (line) | One arrow through the whole line to the farthest enemy: 220% damage to every enemy in a straight line, ignoring defense | 3 or more enemies in a line from the Sharpshooter, else after waiting 8 s with an enemy far away | 24 s | Each enemy pierced adds 15% to the next |
| **Deadeye** (precision) | The next Aimed Shot is a sure critical hit that deals 150% more and cannot be dodged or blocked | An elite or boss in the room, or an enemy healer alive when Aimed Shot is ready | 26 s | Deadeye also resets Aimed Shot's cooldown if it kills |
| **Suppressing Volley** (area control) | Rains arrows on an area for 4 s: 40% damage a second to enemies inside and they deal 20% less damage | 3 or more enemies within 2 hexes of one another, or a boss with enemies near | 28 s | Enemies inside are also slowed 30% |

Strategies: a straight-line hit, a boss killer, a zone that weakens the enemy damage. Distinct from the Ranger: the Sharpshooter stands still and chooses one far target; these three keep that shape.
**New to build.** A line effect (units along a ray from the caster); a damage-dealt-by-enemy reduction (modifier exists); a timed area with ticks (shared with Thunderhead and Divine Sanctuary).

## Assassin (Rogue): the brief's Assassin

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Phantom Assault** (chain) | Steps to the weakest enemy, strikes it for 150%, then to the next, up to 3 enemies | 3 or more enemies in the room and one below 60% health | 22 s | Every strike that kills lets the Assassin go on to a fourth |
| **Death Sentence** (finisher) | Marks an enemy under 35% health; after 3 s it takes 400% damage (it dies sooner if it is hit meanwhile) | An enemy under 35% health, a boss or elite first | 24 s | The mark spreads to the next weakest enemy when it dies |
| **Shadow Dance** (boost) | For 6 s the Assassin takes 40% less damage, moves 30% faster and attacks 30% faster | The Assassin is under 60% health, or an enemy is within 1 hex | 26 s | Dodges during the dance reset Execute's cooldown |

Strategies: clear the weak, delete one, survive and keep killing. Phantom Assault is Shadowstep's step repeated (the Leap effect exists).
**New to build.** A chained step-and-strike over several targets (Chain-like, with Leap); a delayed strike on a marked enemy. Condition `FoeBelow`, `SelfBelow`.

## Duelist (Rogue): the brief's Duelist

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Perfect Counter** (reprisal) | The next hit that would deal over 25% of the Duelist's health is blocked, and the Duelist strikes the attacker for 250% | An enemy elite or boss is within 1 hex, else an enemy with a heavy blow (a Brute) | 24 s | The counter also stuns the attacker for 1 s |
| **Blade Storm** (flurry) | 8 rapid strikes at the Duelist's target over 2 s, each for 45% | The Duelist has a target and the target is above 60% health | 20 s | Each strike after the fourth hits 10% harder |
| **Champion's Challenge** (duel) | Challenges the enemy with the most health: for 8 s the Duelist deals 30% more to it and takes 30% less from it, and the rest of the party deals 10% more | An elite or boss in reach, else the enemy with the most health | 28 s | A duel won (the enemy dies) heals the Duelist 25% |

Strategies: defensive counter, burst on one target, a duel with a bonus. These sit on Parry, Challenge and Twin Daggers.
**New to build.** A "block one big hit" rule (shared with Death Defiance's fatal-hit intercept); a multi-hit sequence on one target (the Execute sequence exists); a damage-taken reduction and bonus per target pair (modifier plus mark).

---

## What the whole set needs (the work behind the 24)

| New piece | Needed by | Cost |
|---|---|---|
| Ground zone that ticks on units standing in it (heal, damage, reduction) | Divine Sanctuary, Aegis Domain (an aura), Suppressing Volley, Stormcaller's Thunderhead | Medium, one piece serves four |
| Survive-a-fatal-hit and block-a-big-hit rules | Death Defiance, Perfect Counter | Small, the same intercept point |
| Spawn several spirits, empower owned spirits | Spirit Legion, Grand Familiar, Soul Convergence | Small to medium |
| Line effect along a ray | Piercing Horizon | Small |
| Pull effect | Mana Singularity | Small to medium (hex moves) |
| Delayed strike | Meteorfall, Death Sentence | Small (delayed events exist) |
| Chained step and strike | Phantom Assault | Small (Leap plus a loop) |
| New conditions | `AllyBelow`, `FoeBelow`, `AllyHurtCount`, `SelfBelow`, `FoesScattered` | Small each |

None of these touches the combat rules the behaviors use. Everything else is a combination of effects that exist (damage, area, heal, shield, modifiers, mark, leap, silence, summon).

## Suggested build order (for after you review the drafts)

1. The conditions and the "survive a fatal hit" intercept, then the four signatures that need nothing else: Blood Frenzy, Titan Cleave, Aegis Domain, Last Bastion (Fighter paths first, so a Fighter and a Ranger can be compared).
2. Ground zone, then Divine Sanctuary, Thunderhead, Suppressing Volley.
3. The rest by class.
Phase 5 (selection, the A-rank gate, the lab picker) can start as soon as two classes have three signatures each.
