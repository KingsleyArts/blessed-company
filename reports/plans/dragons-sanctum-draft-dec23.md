# Dragon's Sanctum draft (Dec 23)

The last dungeon, written out so it can go to the Unreal port beside the Goblin Cave. **Built in the current game (Dec 23)** as written, with these choices: whole-room Breath (changed from half the room, so that who is caught is not luck), these names, built here before the port. Dungeon strength is now 3.6x. All numbers are first guesses.

## The idea

The final exam. There is no healer on the other side, so every fight is a race: the party has to survive bursts of damage while killing fast. It should reward the things a company has had five dungeons to build: advanced classes, signatures and a behavior list that fits.

Ten floors, boss on floor 10. No flankers. Room rules, rewards and Essences are the same as everywhere else.

## Enemies

Stats are the base row before floor growth and the dungeon's strength multiplier.

| Enemy | Slot | Health | Damage | Attacks per second | Defense | Speed | Role in the fight |
|---|---|---|---|---|---|---|---|
| Kobold Warrior | melee | 22 | 8 | 1.2 | 0 | 320 | Comes in numbers, quick to die |
| Kobold Sorcerer | ranged | 21 | 4 | 0.6 | 0 | 240 | Punishes heroes standing together |
| Dragonkin Knight | heavy | 73 | 6 | 0.6 | 20 | 220 | Holds the front |
| Drake | support | 37 | 8 | 1.0 | 0 | 340 | Fast, tougher, breathes fire |

## Special attacks

Cost: **A** = uses something the game already has. **B** = small new rule. **C** = new system.

| Enemy | Special | Cooldown | Windup | Effect | How the party answers | Cost |
|---|---|---|---|---|---|---|
| Kobold Warrior | **Pack Fury** | passive | none | Attacks 30% faster once another kobold has fallen; does not stack | Kill the pack together | B |
| Kobold Sorcerer | **Fire Burst** | 12 s | 1.2 s | 2x damage to one hero and everyone next to them | Spread out at placement | A |
| Dragonkin Knight | **Tail Sweep** | 11 s | 1.5 s | 2x damage to every hero next to it (replaces a swing, warning circle) | Ranged heroes stay back | A |
| Drake | **Fire Breath** | 14 s | 1.5 s | 2.5x damage to every hero in a line | Do not line up at placement | B |

## Boss: Ancient Dragon

Stats before multipliers: health 420, damage 5.4, 0.5 attacks per second, Defense 15 (raised Dec 23 from 140 and 2.7, so the Dragon stops a party about half the time).

### Its attacks

| Attack | Cooldown | Windup | Effect | Cost |
|---|---|---|---|---|
| **Bite** | 14 s | 1.8 s | 7x damage to one hero (the Champion's Crushing Strike) | A |
| **Claw Swipe** | 11 s | 1.5 s | 2.5x damage to every hero within 2 hexes (the Champion's Sweeping Cleave) | A |
| **Dragon's Breath** | at 75%, 50% and 25% health | 2.5 s | Fire over the whole room: 25% of each hero's maximum health | C |

The Breath takes a share of maximum health so that it stays dangerous whatever the party's level and gear. It is the moment to have shields, damage reduction and Divine Sanctuary ready. Shield Breaker cannot cancel it.

### Phases

| Health | What changes |
|---|---|
| 100% to 70% | Bite and Claw Swipe |
| 70% | Calls two Kobold Warriors and a Kobold Sorcerer. Cooldowns drop to 70% |
| 40% | Calls them again. A **Hoard Brazier** appears: while it stands the Dragon takes 60% less damage. Its damage rises 10% every 8 s |

These phases are the Goblin Champion's, with its own minions and the War Banner reskinned as the brazier. One thing is left out: at 70% the Champion's big strike starts picking the hero in reach with the least maximum health. That singles out the weakest hero, which you ruled out for the Dire Wolf.

## What the port needs for this dungeon

**A way to start here.** This matters most. With only the first and last dungeon there is no way to grow from one to the other: the Goblin Cave stops giving XP at level 7 and its gear limit is 20. Ten test companies reaching this dungeon had:

| | Typical | Range |
|---|---|---|
| Hero level | 17 | 15 to 17 |
| Gear level | 65 | 46 to 88 |

So the Unreal build needs a test start: a party at level 17 with advanced classes, signatures and gear at about 60. That also means ranks, promotion, behaviors and signatures are all part of the first Unreal milestone, not later additions.

**Art.** Sprites exist for all five enemies. Still missing: the room (it is a flat colour now), the Hoard Brazier, and every effect (fire, breath, sweep).

**Balance.** Retuned here to 3.6x (was 4.9x) for about seven to eight tries by the test bot, which beats the Dragon a little under half the times it reaches it. It has to be checked again in Unreal.

## Decisions

1. **The test start:** a preset party as above (recommended), or also bring a middle dungeon across.
2. **Breath:** decided Dec 23: the whole room for 25%.
3. **Build it where:** in Phaser first so it can be tuned with the test bot, then port (recommended), or straight into Unreal.
4. **Names:** keep Bite, Claw Swipe, Dragon's Breath and Hoard Brazier (recommended), or change them.
