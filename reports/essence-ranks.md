# Essence ranks: sorting for review (draft, Nov 29)

Director direction: every essence is tuned at full power and split into 3 ranks. **Rank I = 50%, Rank II = 75%, Rank III = 100%** of today's value ("today" = the numbers in `CARD_NUM`, which become Rank III). A new essence arrives at Rank I; rank-up windows (combat rhythm, copper chest, shop) offer owned essences below Rank III. Nothing in this list is built yet.

## Summary

| Type | Meaning | Count |
|---|---|---|
| N | a plain number scales with rank | 49 |
| B | the behaviour works from Rank I; a secondary number scales (or the full behaviour unlocks at Rank III) | 11 |
| U | a pure behaviour with no number worth splitting: one rank, never offered in rank-up windows | 3 |
| | Total | 63 |

Rank II numbers are rounded to keep them readable; the exact values come from 75% of the Rank III number.

## Needs your eye

- **U essences (3):** Gravity Well, Eternal Guardian, Legion. They never rank up. Gravity Well is now an Epic synergy (Warrior + Mage); say if you want a number for it to rank up, for example the pull strength or how long enemies stay packed.
- **Epic clash:** Gravity Well is owned by the Warrior, who also has Bloodied Banner, and a hero may hold only one Epic. Say if Gravity Well should belong to the Mage instead (she has Glass Cannon, so the same clash applies).
- **Trade-off essences:** Wide Bloom, Glass Cannon and Blood Price carry a drawback. I scaled the drawback with the benefit so Rank I is a small trade, not a free hit.
- **Epics (8):** Bloodied Banner, Gravity Well, Last Rites, Glass Cannon, Ghost, Undying Fury, Legion and Overtime. All rank up except Gravity Well and Legion. Say if Epics should skip ranks. By rarity the pool is 25 Common, 30 Rare and 8 Epic.
- **Rank-up windows** only offer N and B essences below Rank III; with nothing left to rank up, the window turns into a new-essence pick.


## Warrior

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Rallying Cry | Common | N | allies take 10% less damage during Taunt | 5% / 7.5% / 10% |
| Iron Reprisal | Rare | N | shockwave deals 100% of the damage stored during Taunt | 50% / 75% / 100% of stored damage |
| Steel Storm | Rare | B | Steel Arc every 2nd swing, circle 50% wider (was 25%) | circle +25% / +37.5% / +50%; the "every 2nd swing" (instead of every 3rd) unlocks at Rank III |
| Bulwark Stance | Common | N | above 70% health: 10% less damage taken, 20% more threat | 5% / 7.5% / 10% less damage; threat +10% / +15% / +20% |
| Bloodied Banner | Epic | B | stays up at 1 health for 5 s, Taunt ready again, once per fight (was 3 s) | duration 2.5 s / 3.75 s / 5 s; the Taunt reset unlocks at Rank II |
| Shield Bash | Common | B | every 4th strike stuns for 1 s | stun 0.5 s / 0.75 s / 1 s |
| Sundering Blows | Rare | N | 5% more damage taken per strike, up to 5 stacks, 6 s | 2.5% / 3.75% / 5% per stack (cap and time fixed) |

## Priestess

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Echoing Chorus | Common | N | Healing Chorus repeats 2 s later for 50% | 25% / 37.5% / 50% |
| Radiant Ward | Rare | N | Chorus gives every ally a shield of 8% of their health | 4% / 6% / 8% |
| Litany | Rare | N | Chorus comes back 3 s sooner per ally under half health (was 1 s) | 1.5 s / 2.25 s / 3 s |
| Overflowing Grace | Rare | N | Mercy turns 150% of overheal into shield, cap 25% health | 75% / 112% / 150% of overheal; cap 12.5% / 19% / 25% |
| Martyr's Mercy | Rare | N | a spent shield explodes for twice what was left in it (was 100%) | 100% / 150% / 200% of what was left |
| Last Rites | Epic | N | first fallen hero each floor revived at 30% health | 15% / 22.5% / 30% health |
| Searing Chain | Common | N | Searing Light jumps to a second enemy for 50% | 25% / 37.5% / 50% |
| Gentle Hands | Common | N | each heal gives 10% less damage taken for 3 s | 5% / 7.5% / 10% |

## Mage

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Lingering Bloom | Rare | N | field for 4 s hurting for 40% of Bloom damage per second | 20% / 30% / 40% per second |
| Twin Bloom | Rare | N | Bloom strikes again 1.5 s later at full strength | second strike 50% / 75% / 100% |
| Wide Bloom | Common | N | area 30% wider, +1 s cooldown | area +15% / +22.5% / +30%; cooldown cost +0.5 s / +0.75 s / +1 s (the trade scales with it) |
| Overcharged Momentum | Rare | B | up to 8 stacks; resets only when Bloom is cast | max stacks 4 / 6 / 8; the "no reset on target change" part works from Rank I |
| Mana Surge | Common | N | next 3 shots 40% faster after Bloom | 20% / 30% / 40% (3 shots fixed) |
| Glass Cannon | Epic | N | +40% damage, 2.5x threat | +20% / +30% / +40% damage; threat x1.75 / x2.1 / x2.5 (the trade scales with it) |
| Piercing Bolt | Common | N | second enemy behind the target hit for 60% | 30% / 45% / 60% |
| Chain Lightning | Rare | B | every 4th shot bounces to 3 more enemies for 50% | bounce damage 25% / 37.5% / 50%; targets 1 / 2 / 3 |

## Assassin

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Coup de Grace | Rare | N | Execute deals x2 under 30% health; resets on a kill | x1.5 / x1.75 / x2 (the reset on a kill works from Rank I) |
| Shadowstep | Common | B | Execute teleports behind the target and drops threat for 2 s | threat drop 1 s / 1.5 s / 2 s; the teleport works from Rank I |
| Blade Dance | Rare | B | Execute becomes three hits on the three weakest enemies, 120% each | per hit 60% / 90% / 120% |
| Backstab | Common | N | Flanker bonus +30% becomes +60% | +45% / +52.5% / +60% |
| Opportunist | Rare | B | Flanker also hits stunned, slowed or casting enemies | bonus on those targets 50% / 75% / 100% of the normal Flanker bonus |
| Ghost | Epic | N | cannot be targeted for 2 s after a kill | 1 s / 1.5 s / 2 s |
| Quick Hands | Common | N | 15% chance of a free extra attack | 7.5% / 11% / 15% |
| Poisoned Edges | Common | N | poison 15% of the hit per second, 4 s, 3 stacks | 7.5% / 11% / 15% per second |

## Barbarian

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Chain Rush | Rare | N | a Bloodrush kill leaves it 2 s from ready | refunds 50% / 75% / all but 2 s of the remaining cooldown |
| Rampage | Rare | B | Bloodrush lands as three hits at 80% each | per hit 40% / 60% / 80% |
| Dragged Under | Common | N | target held in place for 1.5 s | 0.75 s / 1.1 s / 1.5 s |
| Blood Price | Rare | B | Fury starts below 75% instead of 50%, costs 1% health per second | start below 62% / 69% / 75%; the drain stays 1% |
| Undying Fury | Epic | B | below 25% Fury doubles; survives one fatal blow per floor at 1 health | Fury x1.5 / x1.75 / x2; the fatal-blow survival unlocks at Rank III |
| Thick Skin | Common | N | Fury also gives 20% less damage taken | 10% / 15% / 20% |
| Cleaving Swings | Common | N | swings hit the neighbour for 50% | 25% / 37.5% / 50% |
| Frenzied Grip | Common | N | +4% attack speed per swing at the same target, up to 5 | 2% / 3% / 4% per swing (cap 5 fixed) |

## Summoner

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Twin Greaters | Rare | N | second Greater Spirit at 60% strength | 30% / 45% / 60% |
| Eternal Guardian | Rare | U | Greater Spirit stays until destroyed; cooldown runs after it is gone | single rank (a behaviour) |
| Spirit Burst | Common | N | the spirit explodes when it fades for 150% damage | 75% / 112% / 150% |
| Bonded Spirit | Common | N | standing spirit takes 30% of her attack speed | 15% / 22.5% / 30% |
| Healing Wisp | Rare | N | pulses hurt the closest enemy for 25% of the heal | 12.5% / 19% / 25% |
| Legion | Epic | U | a second standing spirit follows the party | single rank (adds a unit) |
| Piercing Spirit Bolt | Common | N | second enemy hit for 60% | 30% / 45% / 60% |
| Soul Siphon | Common | N | kills restore 5% of her health | 2.5% / 3.75% / 5% |

## Synergy (need a partner in the party)

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Gravity Well | Epic | U | Taunt drags and packs enemies tight for Arcane Bloom; forced aggro 3 s instead of 4 (Warrior + Mage) | single rank for now (a behaviour); needs a number if you want it to rank up |
| Pull and Bloom | Rare | N | taunted enemies take 25% more Bloom damage | 12.5% / 19% / 25% |
| Frozen Fury | Rare | N | Bloom slows taunted enemies by 30% for 3 s | 15% / 22.5% / 30% |
| Shield Wall | Rare | N | Taunt gives the Warrior a shield of 30% health | 15% / 22.5% / 30% |
| Sanctified Steel | Common | N | Chorus gives melee allies 20% attack speed for 5 s | 10% / 15% / 20% |
| Mending Bloom | Rare | N | allies in Bloom healed 3% health per second for 3 s | 1.5% / 2.25% / 3% |
| Pack Hunters | Rare | N | Bloodrushed enemy takes 40% more damage from the Assassin for 5 s | 20% / 30% / 40% |
| Bonded Fury | Rare | N | healing him under half health extends Fury 5 s | 2.5 s / 3.75 s / 5 s |
| Spirit Link | Rare | N | Greater Spirit takes 25% of the Warrior's incoming damage | 12.5% / 19% / 25% |

## Party

| Essence | Rarity | Type | Today (Rank III) | Rank I / II / III |
|---|---|---|---|---|
| Second Wind | Common | N | 8% health back after each room | 4% / 6% / 8% |
| Veteran Tactics | Common | N | cooldowns start 25% charged | 12.5% / 19% / 25% |
| Fortune's Edge | Common | N | miracles cost 20% less gauge | 10% / 15% / 20% |
| Gauge Surge | Rare | N | gauge fills 15% faster | 7.5% / 11% / 15% |
| Mender's Instinct | Rare | N | healing abilities ready at fight start | start 50% / 75% / 100% charged |
| Boss Slayer | Rare | N | 25% more damage to bosses | 12.5% / 19% / 25% |
| Overtime | Epic | N | cooldowns recover 35% faster | 17.5% / 26% / 35% |
