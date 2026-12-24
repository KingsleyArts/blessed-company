# Design doc update: draft for the director (Dec 23)

Proposed replacement text for `docs/gdd.md`, which was last updated Dec 5. Nothing in `docs/` has been changed. The text below describes the build as of Dec 23, with the gear limit change. Tables are copied from `data/*.csv`; where a number here and a CSV disagree, the CSV is right. Numbers are still DRAFT.

**How to use it:** sections A to H replace or add to the GDD. Section I lists old passages that are now wrong. Section J lists decisions the text cannot settle.

## A. Overview and core loop (replaces "Overview" and "Core loop")

Blessed Company is a party-building auto-battler roguelite for phones and desktop browsers, built in Phaser 3 and TypeScript, with an Unreal Engine port planned. The player runs an adventurers' guild: recruits adventurers, trains them, sends a party of three or four into a dungeon, and decides where it goes. Combat runs on its own; the player's say is in who goes, where they stand, how they behave and what they take. The game's final name is undecided.

Loop: Title, then save slot, then Guild Hall (party, hero choices, requests, next dungeon), then expedition (room to room, placement before a fight, Essence and gear picks), then boss on floor 10, then results, then the Guild Hall again.

There is no rarity, no star rating and no random-pull banner for heroes.

## B. Adventurers (replaces "Heroes")

Twenty adventurers, four in each of five basic classes. Each has a personal passive on top of the class kit. A company starts with three party slots; the fourth opens for good after clearing floor 3. Heroes are keyed individually: level, rank, advanced class, behaviors and signature belong to the hero, not the class.

### Basic classes
| Basic class | Attack | Ability | Class passive |
|---|---|---|---|
| Fighter | Sword Slash | Shield Brace: Braces behind the shield when an enemy is close, taking 30% less damage for 4 s. | Shield Wall: Heroes standing next to the Fighter take 15% less damage. |
| Healer | Mend | Soothing Wave: Once an ally is below 70% health, a wave of green light heals every ally. | Lingering Remedy: Soothing Wave also leaves every ally a shield worth 5% of max health for 4 s. |
| Caster | Spark Bolt | Mana Burst: Bursts arcane force on the target: it and every enemy next to it take 160% damage and are slowed by 30% for 2 s. | Overcharge: Every fourth Spark Bolt that lands bursts on the target and every enemy next to it for 60% damage. |
| Archer | Arrow Shot | Pinning Shot: Pins the weakest enemy in reach with an arrow for 220% damage, slowing it by 50% for 2 s. | Steady Aim: Deals 20% more damage while no enemy stands next to the Archer. |
| Rogue | Twin Daggers | Shadowstep: Slips to the weakest enemy within 3 hexes and drives both daggers in for 250% damage. That enemy becomes the target. | Momentum: A kill brings Shadowstep 3 s closer. |

### Roster
| Name | Class | Starter | Personal passive |
|---|---|---|---|
| Bram | Fighter | Yes | Shield for the Company: When an ally drops below 40% health, he throws a shield over them worth 15% of their max health for 5 s. Once every 10 s. |
| Kestra | Fighter |  | Riposte: When an enemy in reach hits her, she strikes back for 80% damage. Once every 3 s. |
| Maren | Fighter |  | Brawler's Blood: Below half health she attacks 35% faster and heals for 15% of the damage she deals. |
| Tamsin | Fighter |  | Bar Fight: Shield Brace also bashes every enemy next to her for 80% damage. |
| Elowen | Healer | Yes | Gentle Tonic: Her heals also give the healed ally a shield worth 6% of max health for 4 s. Once every 4 s. |
| Nerys | Healer |  | Triage: When an ally drops below 30% health, she patches them up at once for a large heal. Once every 10 s. |
| Solenne | Healer |  | Last Prayer: The first time an ally falls in a fight, she heals every other ally. |
| Oren | Healer |  | Precise Incision: Every third strike he lands on an enemy cuts again for 120% damage. |
| Liriel | Caster | Yes | Eager Spark: Mana Burst is ready at the start of every fight. |
| Wren | Caster |  | Prodigy's Proof: Each kill brings Mana Burst 3 s closer. |
| Zahra | Caster |  | Foretold: Every 10 s she reads the fight, and every ally attacks 10% faster for 4 s. |
| Ilan | Caster |  | Least Effort: He does his best work with room to breathe: while no other hero stands next to him, he deals 35% more damage. |
| Fenna | Archer | Yes | Hunter's Rush: Each kill makes her attack 40% faster for 4 s. |
| Celeste | Archer |  | Rallying Presence: At the start of every fight, every ally deals 10% more damage for 8 s. |
| Kaya | Archer |  | Patient Shot: Every fourth arrow she lands, she looses another at the weakest enemy in reach. |
| Rook | Archer |  | Ricochet: Every fifth arrow she lands splinters, hitting the target and every enemy next to it for 80% damage. |
| Nadira | Rogue | Yes | Ambush: For the first 4 s of every fight she deals 50% more damage. |
| Lark | Rogue |  | Snack Break: Each kill, she snacks on something she stole and heals. |
| Vesper | Rogue |  | Disarming Smile: Every fourth strike charms her target: it deals 25% less damage for 3 s. |
| Jory | Rogue |  | Rooftop Roll: When hit, he rolls with it and takes 50% less damage for 1.5 s. Once every 8 s. |

### Recruitment
The first expedition is Training, with a fixed party of three; finishing or skipping it brings in the other starters and one recruitment letter. More letters come from Renown, earned by expeditions and guild requests. One letter shows three candidates to pick one from; three letters hire a chosen adventurer. Values: `data/ProgressionData.csv`.

## C. Levels, guild rank and promotion (replaces "Levels and class upgrades")

- Every adventurer on an expedition earns XP, win or lose; benched ones earn 25%.
- Each level adds 2% damage, 3% health and 0.5% attack speed.
- Level 10 is the limit until the hero is promoted, then 20. Levels 11 to 20 cost six times the curve. No XP is saved up while a hero waits at level 10.
- Guild rank is read from level.

| Rank | From level | Behavior slots | Behaviors known at most | Brings |
|---|---|---|---|---|
| F | 1 | 1 | 2 |  |
| E | 3 | 2 | 4 |  |
| D | 5 | 2 | 6 |  |
| C | 7 | 3 | 9 |  |
| B | 10 | 3 | 12 | Advanced class |
| A | 14 | 4 | 15 | Signature |
| S | 18 | 5 | 18 | Signature mastery (not built) |

### Promotion
At rank B (level 10) an adventurer takes one of the two advanced classes of its basic class. It costs nothing, is chosen in the Guild Hall and is permanent. The hero keeps its name, personal passive and every behavior the new class still allows.

| Basic class | Advanced class | What it does |
|---|---|---|
| Fighter | Warrior | Holds the line. Every third swing sweeps every enemy next to the Warrior. |
| Fighter | Barbarian | Fights harder when hurt and charges to the aid of an ally in trouble. |
| Healer | Priestess | One great heal for the whole party. Healing an ally past full health becomes a shield. |
| Healer | Summoner | Attacks with Spirit Bolt while a spirit heals the party. Calls a greater spirit when the party is hurt. |
| Caster | Mage | Area damage where it is aimed. Shots at the same target grow stronger. |
| Caster | Stormcaller | Lightning that jumps between enemies and leaves them taking more damage from everyone. |
| Archer | Sharpshooter | Reaches a hex farther and takes aim at the enemy healer or archer with one heavy shot. |
| Archer | Ranger | Runs down the enemy healer or archer at the back, then keeps shooting the same target, and each shot in a row hits harder. |
| Rogue | Assassin | Finishes weak enemies and punishes those busy with another hero. |
| Rogue | Duelist | Steps to the strongest enemy and ties it up. Parries a hit every few seconds. |

A promoted hero keeps its attack, class passive and personal passive, gains the advanced class's passive and takes its ability in place of the basic one. Two exceptions: the Warrior keeps Shield Brace, and the Summoner attacks with Spirit Bolt in place of Mend.

| Advanced class | Ability | Added passive |
|---|---|---|
| Warrior | Shield Brace: Braces behind the shield when an enemy is close, taking 30% less damage for 4 s. | Steel Arc: Every third swing also strikes every enemy close by. |
| Barbarian | Bloodrush: Rushes an enemy, preferring one attacking a vulnerable ally, and lands a powerful blow. | Primal Fury: Below half health the Barbarian attacks faster and heals from the damage he deals. |
| Priestess | Healing Chorus: Heals the whole party. | Mercy: Healing that goes beyond what an ally is missing becomes a shield that soaks damage for a few seconds. |
| Summoner | Greater Spirit: Calls a powerful healing spirit for a while, beside the spirit that always heals alongside. | Standing Spirit: A small spirit is always at her side, healing the most hurt ally. |
| Mage | Arcane Bloom: A bloom of arcane force strikes the thickest cluster of enemies in range. | Arcane Momentum: Each Arcane Shot at the same target as the last deals more damage, up to a limit; a new target starts over. |
| Stormcaller | Arc Lightning: Lightning strikes the target for 180% damage, then jumps to up to 3 more enemies within 2 hexes of the last one hit. Each jump deals 75% of the hit before it. | Shock: An enemy hit by Arc Lightning or an Overcharge burst is Shocked for 4 s: it takes 10% more damage from every hero. |
| Sharpshooter | Aimed Shot: Takes aim for 1 s, then looses one arrow for 300% damage that ignores Defense. It picks the enemy healer first, then an archer, then the enemy with the most health, anywhere in the room. | Long Sight: Reaches 1 hex farther. Arrow Shot deals 8% more damage for each hex between the Sharpshooter and the target beyond the first. |
| Ranger | Run Down: Steps up to 3 hexes toward the enemy healer, then an archer, then the enemy farthest away, to a spot where it can shoot, and looses 3 arrows at it for 75% damage each. The target is then fully Quarried: Relentless starts at its most stacks. | Relentless: Each Arrow Shot in a row at the same enemy makes the next deal 6% more, up to 5 times. Changing target starts over. |
| Assassin | Execute: A heavy strike on the weakest enemy. | Flanker: Deals extra damage to an enemy that is attacking a different hero. |
| Duelist | Challenge: Steps to the strongest enemy within 3 hexes and strikes it for 180% damage. For 4 s that enemy deals 25% less damage and the Duelist takes 30% less. That enemy becomes the target. | Parry: Once every 4 s, a hit on the Duelist is cut by 50% and the Duelist's next hit deals 40% more. |

## D. Behaviors (new)

A behavior is a rule that changes what an adventurer does in a fight: whom it goes for, where it stands, when it uses an ability, whom it heals.

- Each hero has its own ordered list, with a **Default** tile. The first behaviors above Default, up to the hero's slot count, are in use; the first that applies wins. With none that applies, the class acts as normal.
- A hero starts with two behaviors fixed by its class. At higher ranks the player picks which further ones it learns, up to the rank's limit.
- Lists can be changed between fights and at the placement pause, never mid-fight. Changing and forgetting cost nothing.
- There is no threat or aggro system and no taunt.
- The library is still too small to fill the higher ranks, the Healer's most of all.

| Basic class | Two starter behaviors |
|---|---|
| Fighter | Bodyguard, Stay near allies |
| Caster | Finish the wounded, Save for clusters |
| Archer | Finish the wounded, Stay near allies |
| Rogue | Finish the wounded, Focus healers |
| Healer | Stay near allies, Emergency healing |

### Adventurer behaviors
| Behavior | Open to | What it does |
|---|---|---|
| Focus ranged | Caster, Archer, Rogue | Goes for archers first. |
| Focus healers | Caster, Archer, Rogue | Goes for healers first. |
| Finish the wounded | Caster, Archer, Rogue | Goes for the enemy with the lowest share of health; if equal the one with the least health. |
| Rescue | Fighter | Goes for whoever is attacking an ally below half health. |
| Bodyguard | Fighter, Caster, Archer, Rogue | Goes for whoever is attacking an ally. |
| Hold the front | Fighter | Waits for enemies who are coming to fight and goes after those who hang back. |
| Stay near allies | Fighter, Healer, Caster, Archer, Rogue | Never moves to where no ally is within 2 hexes. |
| Focus an ally's target | Fighter, Caster, Archer, Rogue | Goes for the enemy the nearest ally is attacking. |
| Save for clusters | Caster, Archer | Holds its attack ability until enough enemies stand close together, and fires it anyway after waiting a while. |
| Emergency healing | Healer | Heals whoever is below 35% health first, ahead of everyone else. |
| Finish the weak | Caster, Archer, Rogue, Barbarian | Goes for the nearest enemy below 30% health; it switches to one as soon as an enemy drops that low, and with none it leaves the choice to the next behavior. |
| Pick off the straggler | Archer, Rogue | Goes for the nearest enemy with no ally within 2 hexes; it switches when one is cut off, and with none apart it leaves the choice to the next behavior. |
| Guard the back line | Fighter, Rogue | Goes for whoever is attacking the healer or an archer; it switches when that starts, and with nobody doing it it leaves the choice to the next behavior. |
| Break up the pack | Caster, Archer | Goes for the enemy with the most enemies around it, once 3 or more stand within 2 hexes of each other; it switches when a pack forms, and with none it leaves the choice to the next behavior. |
| Take on the toughest | Duelist, Barbarian, Mage | Goes for the enemy with the most health, the nearest if equal. |
| Strike the distracted | Assassin | Goes for the nearest enemy that is busy fighting an ally; with none it leaves the choice to the next behavior. |
| Cleave into the crowd | Warrior | Goes for the enemy with the most enemies standing next to it; it switches when a crowd of 2 forms, and with none it leaves the choice to the next behavior. |
| Shoot the farthest | Sharpshooter, Ranger | Goes for the enemy farthest away. |
| Mend the front line | Priestess | Heals the most hurt ally in the front line below 80% health first. |
| Mend the back line | Priestess, Summoner | Heals the most hurt archer, caster or healer in the back below 70% health first. |
| Mend the weakest | Summoner | Heals whoever has the least health below 90% first. |

### Enemy behaviors
| Behavior | What the enemy does |
|---|---|
| Hunter | Goes for heroes who fight from range first. |
| Executioner | Goes for the hero with the lowest share of health; if equal the one with the least health. |
| Opportunist | Goes for a hero with no ally within 2 hexes first. |
| Guardian | Stays beside the healer or an archer and attacks whoever comes for them. |

## E. Signature abilities (new)

At rank A (level 14) a promoted adventurer picks one of its class's three signatures. It fires by its own condition, takes no behavior slot and can be changed between fights at no cost. The conditions are in `data/SignatureData.csv`.

| Class | Signature | Cooldown (s) | Effect |
|---|---|---|---|
| Warrior | Last Bastion | 30 | The most hurt ally gets a barrier worth 40% of its health and takes 30% less damage, for 6 s. |
| Warrior | Aegis Domain | 28 | For 8 s the Warrior and its allies within 2 hexes take 25% less damage. |
| Warrior | Shield Breaker | 22 | A shield strike on the sturdiest enemy in reach: 150% damage, its abilities stopped for 2 s, and it takes 15% more damage for 6 s. |
| Barbarian | Blood Frenzy | 24 | For 7 s the Barbarian attacks 35% faster and deals 25% more. |
| Barbarian | Titan Cleave | 20 | One huge swing: 200% damage to every enemy within 2 hexes. |
| Barbarian | Death Defiance | 999 | Once per fight, the blow that would kill the Barbarian leaves it at 1 health, and for 5 s nothing gets through. |
| Priestess | Divine Sanctuary | 20 | Holy ground under the most hurt front-line ally for 8 s: allies standing in it heal 8% of their health a second. |
| Priestess | Second Dawn | 26 | An instant heal of 60% of max health and a 5 s shield of 15% for every ally under 35% health. |
| Priestess | Astral Convergence | 30 | For 8 s every ally within 3 hexes deals 20% more damage and heals 20% more. |
| Summoner | Grand Familiar | 32 | Calls a great spirit for 12 s: three times a Greater Spirit's health and twice its damage. It heals the weakest ally. |
| Summoner | Spirit Legion | 26 | Calls four small spirits for 8 s that attack the nearest enemy. |
| Summoner | Soul Convergence | 24 | For 8 s every spirit deals and heals twice as much, and each is healed a quarter of its health. |
| Mage | Meteorfall | 26 | A meteor lands 1 s after it is called: 350% damage to every enemy within 2 hexes of the thickest cluster. |
| Mage | Arcane Overload | 28 | For 7 s the Mage attacks 40% faster and its abilities recharge 40% faster. |
| Mage | Mana Singularity | 28 | Deals 120% damage to every enemy within 3 hexes of the thickest group, then pulls them 2 hexes toward it. |
| Stormcaller | Thunderhead | 28 | A storm over the room for 6 s: every 0.75 s a bolt hits a random enemy for 60% damage and Shocks it. |
| Stormcaller | Chain Storm | 25 | One lightning chain hits every enemy for 120% damage and Shocks them all. |
| Stormcaller | Stormbind | 26 | Every Shocked enemy is held for 1.5 s and takes 100% damage. |
| Sharpshooter | Suppressing Volley | 28 | Arrows rain on a cluster for 4 s: 40% of damage a second, and the enemies inside deal 20% less damage. |
| Sharpshooter | Piercing Horizon | 24 | One arrow through a whole line of enemies: 220% damage to each, ignoring defense. |
| Sharpshooter | Deadeye | 26 | Readies Aimed Shot, which is a sure critical hit that deals 150% more. |
| Ranger | Arrow Tempest | 25 | Rains arrows on the area around the enemy with the most enemies near it: 150% damage to every enemy there. |
| Ranger | Hunter's Mark | 20 | Marks the most dangerous enemy (a boss, else an elite, else the one with the most health): the whole party deals 40% more damage to it for 8 s. |
| Ranger | Wild Pursuit | 22 | For 6 s the Ranger moves 40% faster and attacks 25% faster. |
| Assassin | Phantom Assault | 22 | Steps to the weakest enemy and strikes it for 150% damage, then to the next, up to three. |
| Assassin | Death Sentence | 24 | Marks an enemy under 35% health; 3 s later it takes 400% damage. |
| Assassin | Shadow Dance | 26 | For 6 s the Assassin takes 40% less damage, and moves and attacks 30% faster. |
| Duelist | Perfect Counter | 24 | Blocks the next heavy blow (a tenth of the Duelist's health or more, before defense) and strikes the attacker for 250%. |
| Duelist | Blade Storm | 20 | Eight quick strikes at the Duelist's target over 2 s, each for 45% damage. |
| Duelist | Champion's Challenge | 28 | Duels the strongest enemy for 8 s: the Duelist deals 30% more to it and takes 30% less from it, and allies deal 10% more to it. |

### Signature behaviors
Some signatures bring a behavior that changes when or on whom they are used. It is offered with the signature and takes an ordinary slot.

| Behavior | Signature | What it does |
|---|---|---|
| Bastion for the back | Last Bastion | Last Bastion goes to an ally fighting from range who is under 70% health; the front line is left to itself. |
| Save the frenzy | Blood Frenzy | Blood Frenzy waits for a boss or elite, or until the Barbarian is under 60% health; it fires anyway after 8 s. |
| Wait for the crowd | Meteorfall | Meteorfall waits for 5 enemies close together, or all of them if fewer are left. |
| Bind the casters | Stormbind | Stormbind fires when an enemy healer or archer is Shocked. |
| Mark the healer | Hunter's Mark | Hunter's Mark goes on an enemy healer, else an archer; with neither alive it is aimed as usual. |
| Wait for the swing | Perfect Counter | Perfect Counter arms only when a boss, elite or outstanding enemy is next to the Duelist. |

Switched off because they never helped: Shelter the back line, Legion for the swarm, Keep it for the big one, Sentence the back line.

### Mastery
Planned for rank S (level 18): an improvement to the chosen signature. **Not built.**

## F. Dungeons (replaces "floors 1 to 10 of the tower"; new)

Six dungeons, each of ten floors with its boss on the last. The first is always open; each later one opens when the one before it has been won. The player picks the destination in the Guild Hall. Training is always in the first.

| # | Dungeon | Enemy health and damage | XP paid | No XP past level | Boss |
|---|---|---|---|---|---|
| 1 | Goblin Cave | 0.61x | 1.5x | 7 | Champion |
| 2 | Infested Forest | 0.85x | 1.5x | 9 | AncientTreant |
| 3 | Forgotten Crypt | 1.85x | 1.2x | 10 | Lich |
| 4 | Sunken Temple | 2.81x | 1.5x | 14 | Hydra |
| 5 | Arcane Ruins | 4.32x | 1.5x | 17 | ArcaneGuardian |
| 6 | Dragon's Sanctum | 3.85x | 1.5x | 20 | AncientDragon |

Values were tuned so the test player needs about ten tries for the Goblin Cave and about seven for each later dungeon. The enemies of dungeons 2 to 6 are stand-ins, so these values need redoing when real enemies arrive.

## G. Guild Hall (replaces "Company Office" and "Screens")

Tabs: Guild Hall (what is waiting for the player, the Quest Board summary, the party, the next dungeon, the last expedition), Quest Board, Roster, Recruitment, Training Yard (gear and sockets, Sanctum, stat and Essence unlocks, Vows), Archive and Settings. A hero's page has Overview, Skills, Behaviors, Equipment and Profile.

### Quest Board
Three requests are offered after each expedition and up to three may be held. They pay Guild Marks and Renown, not XP; a request done before pays half. Which requests appear depends on the party's rank. List: `data/QuestData.csv`.

## H. Currencies (replaces "Economy" table)

| Currency | Earned from | Spent on |
|---|---|---|
| Guild Marks | Rooms that pay gold, Elite and boss rooms, treasure chests; guild requests | Sanctum, stat and Essence unlocks |
| Renown | Rooms, floors, bosses, victories, requests | Turns into recruitment letters |
| Recruitment letters | Training and Renown | New adventurers |

Gold and gems belong to the Shop room, which is hidden in the game for now. Gear is earned in the dungeons and kept. A company's gear limit is 20 levels for each dungeon it has opened, up to 120. A dungeon only fills its own limit: the second takes gear to 40, but the first never past 20. A piece can open a second socket from the third dungeon.

## I. Old passages that are now wrong

| GDD section | What to change |
|---|---|
| Overview, Narrative | The goddess and staffing-agency theme is replaced by an adventurers' guild |
| Heroes | Six fixed classes, the locked Barbarian and Summoner and the Dragoon design are replaced by B and C above |
| Combat: Threat | Remove. Enemy targeting is set by enemy behaviors |
| Combat: Scaling | The game's enemy multiplier is 1.1, not 1.3; each dungeon adds its own |
| Combat: Miracles | Group buffs are switched off and not shown (`data/LiveRulesData.csv`) |
| Floors and rooms, Economy | The Shop room is hidden; some doors lead to a recovery room that revives a fallen hero or heals the party |
| Screens, Company Office | Replaced by G |
| Scope | "Ability changes per class branch" and "target-priority lists" are now built |

**Not checked for this draft:** the wording of the current sections on using abilities, readability tools, Essences, chests, enemies and the Goblin Champion, gear rules, persistence, help tips, art and audio, and testing tools. I would not rely on them without a check.

## J. Decisions the text cannot settle

1. **Enemy roster for dungeons 2 to 6:** design real enemies before the port (recommended, since they change the balance), or port with stand-ins.
2. **Dragoon:** drop it from the GDD (recommended), or keep it listed as an idea.
3. **Mastery:** list it as planned (recommended), or remove it until it is designed.
