# Balance pass 1 (Phase 5), Dec 20

Draft numbers, measured with the soak bot. Not a playtest: the bot plays one fixed way, so read the results as pace and as comparisons between parties, not as how a person would do.

## What was added
- `data/DungeonData.csv`: `EnemyHealthMult`, `EnemyDamageMult` (on top of floor growth and the global enemy multiplier), `XpMult`, and `XpLevelLimit` (a dungeon pays no XP to a hero past that level; stops farming dungeon 1). Neutral values are 1, 1, 1, 10. `FaithMult` and `GemMult` from the plan are **not** added yet: nothing needed them.
- `scripts/campaign.ts` (`npm run campaign`): a fresh company plays the dungeons in order, each run in the first dungeon it has not yet won.
- `scripts/matrix.ts` (`npm run matrix`): party makeups x dungeons at a fixed hero level and gear level.
- `LiveSoakSession` takes `campaign`, `party`, `level` and `gear`.

## Draft values (second version, after the director's correction of Dec 20)
The Infested Forest's numbers are the intended base: the goblin rows went back to Grunt 26.56, Brute 66.41, Archer 23.24, Shaman 39.85, the same as the variants. Every dungeon is now one set of enemy numbers times its own multiplier, rising from dungeon 1 to 6. The lab's enemy rows are floor agnostic (read on floor 1; floor growth is applied in the fight).

| Dungeon | Enemy health and damage | XP | Pays up to hero level |
|---|---|---|---|
| Goblin Cave | 1.0 | 1.5x | 7 |
| Infested Forest | 1.15 | 1.5x | 9 |
| Forgotten Crypt | 1.3 | 1.2x | 10 |
| Sunken Temple | 1.45 | 1.5x | 14 |
| Arcane Ruins | 1.6 | 1.5x | 17 |
| Dragon's Sanctum | 1.8 | 1.5x | 20 |

## Pace (campaign, 4 chains x 40 runs, bot, temple on)
- First hero at level 10: run 17 to 30 (average 22). First advanced class: run 18 to 31 (average 23.5). In all 4 chains both happen in the Forgotten Crypt, so the advanced class arrives at the end of dungeon 3 as planned.
- Average runs to first clear: Goblin Cave 13, Forest 8 more, Crypt 4.5 more. Most of the time is the bot failing the Goblin Cave at low level; a person plays the first dungeon better than the bot, so read the run counts as an upper bound.
- The level limits are what gates progress: heroes sit at the limit until the dungeon is cleared. Raising the Cave limit from 6 to 7 and the Forest from 8 to 9 cut the average advanced class run from 27 to 23.5. XP multipliers barely moved the pace because the limit, not the XP, is the cap.
- Dungeons 4 to 6 fall in 1 to 3 attempts for a promoted party with gear: they need to be harder (first guess only).

## Where composition, not numbers, causes trouble
Party matrix (10 parties, 5 runs each, bot, hero and gear level set per dungeon, no Sanctum spending):
1. **A second healer does not help.** Fighter + two Healers is the worst or near-worst party in every dungeon (0/5 in Temple, Ruins and Sanctum; floors 7 to 8).
2. **A second front-liner helps as much as a Healer does.** Two Fighters + Healer: 2/5 Temple, 3/5 Ruins; Fighter + Healer + Caster: 1/5 and 2/5.
3. **No front line loses.** Healer + Caster + Archer: 0/5 in every dungeon from the Temple on (killed by the Spined Crab and the Arcane Guardian).
4. **The four-hero Fighter, Healer, Caster, Archer is the best everywhere** (4/5 Temple, 5/5 Ruins, 2/5 Sanctum). A fourth hero is worth more than any swap among three.
5. **The Rogue is the weakest third slot** (Fighter + Healer + Rogue is 0/5 from the Temple on). Earlier text said Animated Armor kills it: wrong, the killer column names whoever killed the first hero to fall, and Animated Armor is an ordinary melee enemy (Grunt numbers, 0 Defense, no ability). See the Rogue section below.
6. **Healing is not decisive**: the party without a Healer (Fighter + Caster + Archer) ties or beats the one with a Healer in the Temple and Ruins (2/5 and 3/5 against 1/5 and 2/5). Design question below.
7. **Killers:** Goblin Cave: Cutthroat (a flanker that gets past the front line); Forest: the Dire Wolf in every lost run (it now has the same health as a Grunt, so this is the wolf's damage and speed); Crypt: Skeleton Warriors and Revenants; Temple: Reef Raiders; Ruins: Animated Armor; Sanctum: Kobold Warriors and the Drake.

## Open questions for the director
- Is the Healer meant to be about as good as a second damage dealer or front-liner by dungeon 4 and later? Today it is not clearly better. If it should be, enemy damage in the later dungeons needs to come steadier (less burst) so healing can keep up.
- The Dire Wolf kills every party in the Forest at 1.15x. Tune the wolf down, or leave it as the Forest's wall?

## Not done
- No gear, no Sanctum spending, no sigils in these measurements (on hold).
- Dungeons 4 to 6 not tuned beyond the first guess; their enemy kinds are still stand-ins.
- Faith was not examined as a limit: the first promotion came within 1 to 2 runs of the first level-10 hero in every chain, so Faith did not visibly hold it back. `FaithMult` and `GemMult` stay out until needed.

## Trial: steadier enemy damage (Dec 20, director's choice for the Healer question)
New `EnemyHaste` column in `data/DungeonData.csv` (neutral 1): enemies of that dungeon attack that many times faster and each hit's damage is divided by it, so damage per second is the same and the hits are smaller. Tried in Temple, Ruins and Sanctum at 2, 3.5 and 7 (5 parties, 6 runs, bot):

| Party | Haste 1 | 2 | 3.5 | 7 (Temple / Ruins / Sanctum wins of 6) |
|---|---|---|---|---|
| Fighter, Healer, Caster | 1-2/5 | 0, 1, 0 | 2, 2, 1 | 5, 6, 6 |
| Fighter, Caster, Archer (no Healer) | 2-3/5 | 4, 6, 2 | 5, 6, 4 | 6, 6, 6 |
| Two Fighters, Healer | 2-3/5 | 0, 0, 0 | 3, 2, 2 | 3, 3, 6 |
| Fighter, two Healers | 0/5 | 0, 0, 0 | 0, 0, 0 | 0, 0, 2 |
| Fighter, Healer, Caster, Archer | 4-5/5 | 4, 6, 3 | 5, 6, 6 | 6, 6, 6 |

Result: smaller, steadier hits make every party win more, the Healer parties included, but the party without a Healer keeps its lead at every step. Steadier damage does not make a Healer worth more than a third damage dealer. Left at 1 everywhere; the column stays as a knob.

## Correction (Dec 20): four-hero parties
Most of the matrix above used three heroes, but only the start of the game has three. Re-run with four heroes (6 runs per cell, bot; wins in Temple / Ruins / Sanctum, hero level 11 / 13 / 16):

| Party | Temple | Ruins | Sanctum |
|---|---|---|---|
| Two Fighters, Caster, Archer (no Healer) | 6 | 6 | 6 |
| Two Fighters, Healer, Caster | 6 | 6 | 4 |
| Two Fighters, Healer, Archer | 6 | 6 | 4 |
| Fighter, Healer, Caster, Archer | 5 | 6 | 2 |
| Fighter, two Healers, Caster | 3 | 6 | 1 |
| Fighter, Caster, Archer, Rogue (no Healer) | 2 | 1 | 0 |
| Healer, Caster, Archer, Rogue (no front) | 1 | 1 | 1 |
| Fighter, Healer, Archer, Rogue | 0 | 0 | 0 |
| Fighter, Healer, Caster, Rogue | 1 | 2 | 0 |

With four heroes the second front-liner is what matters most: both Fighter-pair parties win everywhere; the Healer is a small plus or minus (the no-Healer Fighter pair wins the Sanctum 6/6 against 4/6 with a Healer). A Rogue in the party is the clearest problem: every party with the Rogue loses from the Temple on, with or without a Healer. A single Fighter is not enough from the Sanctum on. In dungeons 1 to 3 at these fixed levels almost nothing wins (the bot at low level), so no composition result is drawn from them.

## The Rogue (Dec 20, measured in the Sunken Temple, level 11, gear 15, 16 runs each)
Fighter, Healer, Caster + Rogue won 4/16; the same party with the Archer instead won 12/16.
- It is not damage: the Rogue deals as much per run as the Archer (about 9,300 against 9,400).
- It is where the hits land. Damage taken per run: with the Archer the Fighter takes 2,793 and the Archer 288 (as designed, the Fighter's 30% Defense and 250 health soak it). With the Rogue the Rogue takes 3,514 and the Fighter only 1,378. Backstab leaps the Rogue three hexes into the enemies; with 125 health and 0 Defense it becomes the target instead of the Fighter, the Healer cannot keep a 125 health unit up under that, and the Caster and Healer fall next.
- Enemies in this game pick close targets, so a melee hero without Defense draws fire away from the one built to take it.

## Retraction: the Rogue finding was the bot's placement, not the game (Dec 21)
The director asked why the leap would matter when targets are set in the pre-fight placement. Tested, and the leap is not the cause:
- With Backstab switched off (cooldown 9999) the Rogue party's numbers were identical to the run with it (damage taken per run Rogue 3,514, Fighter 1,378): the leap had no part in it.
- The soak bot's placement (`frontRank` in `liveSoak.ts`) puts a Rogue in the front line beside the Fighter, because it is melee. A 125 health, 0 Defense hero at the front takes the hits. Placed with the back line instead, the same party won 15 of 16 (against 4 of 16), the Fighter taking 2,448 and the Rogue 1,047.
- Rogue parties with the Rogue placed behind, 6 runs each, wins in Temple / Ruins / Sanctum: Fighter, Healer, Caster, Rogue 6, 6, 4; Fighter, Healer, Archer, Rogue 6, 6, 4; Fighter, Caster, Archer, Rogue (no Healer) 5, 6, 3; Healer, Caster, Archer, Rogue (no Fighter) 6, 5, 2. These are as good as the Archer versions.
So there is no Rogue problem in the game's numbers. The earlier "The Rogue is the weakest third slot" and the "no front line loses" results depend on where the bot stands its heroes, so they are not findings about the heroes. `LiveSoakParams.rogueBack` and `matrix.ts --rogue-back` make the bot place a Rogue behind. The bot is not a player: composition results are only as good as its placement.

## Measured with the director's formation (Dec 21)
The bot now has `placement: 'director'` (`LiveSoakSession.placeDirector`; `matrix.ts` and `campaign.ts` use it unless `--bot-placement`). Formation, from the director: the Fighter takes the front hex (a second Fighter beside it); the Caster and the Archer stand as far from the enemies as possible and apart from each other, so the others can damage enemies before an Executioner reaches them; the Rogue waits two hexes behind the Fighter, off the line to the enemies; a Healer stands half way back. Not included, because they exist only in the lab: behaviors (Bodyguard and Finish the wounded for the Rogue, hero and enemy targeting), and moving the Fighter aside or the party away to bait Opportunists, putting the Healer to hold a Hunter off the ranged, or the Rogue taking 1 or 2 enemies when they pile up on the Fighter. The formation is a guess at the director's description, not a copy of it.

Four-hero parties, 6 runs each, wins in Temple / Ruins / Sanctum:
| Party | Temple | Ruins | Sanctum |
|---|---|---|---|
| Two Fighters, Healer, Caster | 5 | 6 | 4 |
| Two Fighters, Healer, Archer | 4 | 6 | 1 |
| Two Fighters, Caster, Archer (no Healer) | 3 | 5 | 1 |
| Fighter, Healer, Caster, Rogue | 3 | 5 | 1 |
| Fighter, Healer, Archer, Rogue | 3 | 3 | 0 |
| Fighter, Caster, Archer, Rogue (no Healer) | 3 | 3 | 0 |
| Fighter, Healer, Caster, Archer | 2 | 4 | 0 |
| Healer, Caster, Archer, Rogue (no Fighter) | 2 | 2 | 1 |
| Fighter, two Healers, Caster | 1 | 2 | 0 |

Readings: the Healer is worth a slot (two Fighters with a Healer beat the same two Fighters with a second ranged hero in all three, 5/6/4 against 3/5/1); the second Fighter matters; a second Healer is the worst slot; the Rogue is as good as the Archer; the Sanctum is hard for every party at level 16 (0 to 4 of 6). The dungeons 1 to 3 columns are 0 or near 0 at these fixed levels for every party, so they say nothing about composition.
Pace with this formation (4 chains, 40 runs): first level-10 hero run 23 on average, first advanced class run 24, in the Forgotten Crypt in 3 of 4 chains and the Sunken Temple in 1; the Goblin Cave still takes the bot 17 runs to clear.

## With the laboratory's setup carried into runs (Dec 21)
The lab's setup (behaviors, switches, changed numbers, floor growth) now applies to every fight of a playtest run: `RunManager.setPlaytestRules`, loaded from the lab's saved setup when the playtest page opens (nothing saved: the game's own rules stand). The soak bot takes the same setup through `LiveSoakParams.rules`, and `campaign.ts` / `matrix.ts` through `--lab file.json` (the value of localStorage key `blessed-company.lab`).
These measurements used a setup assembled from the lab config in the browser pane plus the Rogue behaviors you described (Bodyguard then Finish the wounded) with Hero behaviors, Enemy behaviors and Slots on: enemy behaviors Grunt 1 Opportunist, Grunt 2 and Archer 1 Executioner, Brute 1 and Grunt 3 Hunter. It is my assembly, not your exact setup.
- Pace (4 chains, 40 runs): first level-10 hero at run 22, first advanced class at run 23, in the Forgotten Crypt in 3 of 4 chains.
- Four-hero parties, wins of 6 in Temple / Ruins / Sanctum: Two Fighters, Healer, Caster 6 / 6 / 3; Two Fighters, Caster, Archer (no Healer) 3 / 6 / 1; Two Fighters, Healer, Archer 4 / 4 / 1; Fighter, Healer, Caster, Rogue 1 / 4 / 1; Fighter, two Healers, Caster 1 / 1 / 0; Fighter, Caster, Archer, Rogue (no Healer) 0 / 1 / 0. The shape is the same as without behaviors: the second Fighter and the Healer carry the late dungeons, a second Healer is the worst slot. The Rogue does not do better with Bodyguard and Finish the wounded in this setup.

## With the lab's formations in live rooms and the game's own rules (Dec 21)
Live rooms now field the lab's formations by floor, the Shop is off, buffs are off, enemies roll random behaviors, and the party has no picked behaviors (the bot never picks). Bot (not a player), 4 chains x 24 runs, Goblin Cave > Forest > Crypt, director's placement, four-hero parties:

| Setup | Goblin Cave cleared | Avg floor reached there | First advanced class |
|---|---|---|---|
| Shop on, no formations, enemy behaviors rolled (the Dec 21 baseline) | 4/4 chains, run 12.8 | 7.7 | run 17.7 |
| Shop on, formations, no enemy behaviors | 1/4, run 20 | 7.4 | never in 24 runs |
| Shop on, formations and enemy behaviors | 0/4 | 7.4 | never in 24 runs |
| Shop off, no formations, no enemy behaviors | 0/4 | 7.1 | never in 24 runs |
| Shop off, formations and enemy behaviors (what the game is now) | 0/4 | 6.0 | never in 24 runs |
(Shop on, no formations, no enemy behaviors: 3/4 at run 12, first advanced class run 21.)

Readings:
- The formations are the largest single change (3 to 6 enemies per room against the old 2 to 4, with Brutes and Shamans from floor 3). Enemy behaviors cost little by themselves.
- Taking the Shop out costs almost as much: with no gold or gems spent the bot loses its potions and buys.
- Together the bot does not clear the Goblin Cave in 24 runs. Four-hero parties at the later dungeons' levels win 0 of 6 in every cell (Temple, Ruins, Sanctum, and the first three dungeons at their levels), so the dungeon multipliers on the curve (1.0 to 1.8) were set against the old packs and are now too high.
- These are bot numbers, with no picked behaviors and no gold spending, so they read worse than a player's results. They are the right direction, not the size, of the change.
Tools: `--no-formations` and `--shop` on `npm run campaign`, `--no-formations` on `npm run matrix`; `--lab file.json` for the enemy-behaviors-off runs.

## Dungeon multipliers lowered for the lab formations (Dec 21, director's decision)

Health and damage multipliers in `data/DungeonData.csv` (both columns, same value): Goblin Cave 1.0 -> 0.7, Infested Forest 1.15 -> 0.75, Forgotten Crypt 1.3 -> 0.8, Sunken Temple 1.45 -> 0.9, Arcane Ruins 1.6 -> 1.0, Dragon's Sanctum 1.8 -> 1.15. XP multipliers and level limits unchanged.

Campaign (bot, shop off, formations and enemy behaviors on, director's placement, 4 chains x 24 runs, Goblin Cave > Forest > Crypt):

| Curve (GC / Forest / Crypt / Temple / Ruins / Sanctum) | Goblin Cave cleared | Forest | Crypt | first level 10 | first advanced class |
|---|---|---|---|---|---|
| 1.0 / 1.15 / 1.3 / 1.45 / 1.6 / 1.8 (before) | 0/4 | - | - | - | - |
| 0.8 / 0.9 / 1.0 / 1.1 / 1.2 / 1.35 | 3/4 at run 19.7 | 0/4 | - | - | - |
| 0.7 / 0.8 / 0.9 / 1.0 / 1.1 / 1.25 | 4/4 at run 13.8 | 4/4 at 19.3 | 4/4 at 21.8 | run 20.3 | run 21.5 |
| **0.7 / 0.75 / 0.8 / 0.9 / 1.0 / 1.15 (chosen)** | 4/4 at run 13.8 | 4/4 at 17.5 | 4/4 at 19.0 | run 18.5 | run 19.5 |

The pre-formation baseline was Goblin Cave at run 12.8, Forest 15.3, Crypt 18.3, advanced class run 17.7, so the chosen curve lands about 1-2 runs later per dungeon. The Temple, Ruins and Sanctum values were scaled by the same ratio and are not measured (a bot without picked behaviors or gold spending reads low, so a player should find them easier). Control records re-recorded (12 of 24 changed, all dungeon fights).
