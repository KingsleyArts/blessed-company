# Balance pass 1 (Phase 5), Dec 20

Draft numbers, measured with the soak bot. Not a playtest: the bot plays one fixed way, so read the results as pace and as comparisons between parties, not as how a person would do.

## What was added
- `data/DungeonData.csv`: `EnemyHealthMult`, `EnemyDamageMult` (on top of floor growth and the global enemy multiplier), `XpMult`, and `XpLevelLimit` (a dungeon pays no XP to a hero past that level; stops farming dungeon 1). Neutral values are 1, 1, 1, 10. `FaithMult` and `GemMult` from the plan are **not** added yet: nothing needed them.
- `scripts/campaign.ts` (`npm run campaign`): a fresh company plays the dungeons in order, each run in the first dungeon it has not yet won.
- `scripts/matrix.ts` (`npm run matrix`): party makeups x dungeons at a fixed hero level and gear level.
- `LiveSoakSession` takes `campaign`, `party`, `level` and `gear`.

## Draft values
| Dungeon | Enemy health and damage | XP | Pays up to hero level |
|---|---|---|---|
| Goblin Cave | 1.0 | 0.8x | 6 |
| Infested Forest | 1.0 | 0.5x | 8 |
| Forgotten Crypt | 1.15 | 0.5x | 10 |
| Sunken Temple | 1.3 | 2x | 14 |
| Arcane Ruins | 1.5 | 2x | 17 |
| Dragon's Sanctum | 1.7 | 2x | 20 |

## Pace (campaign, 6 chains x 24 runs, bot, temple on, on the director's Dec 20 baseline numbers)
- First hero at level 10: run 13 to 20 (average 16.8). First advanced class: run 15 to 22 (average 18.2). Both happen in the Forgotten Crypt in all 6 chains, so the advanced class arrives at the end of dungeon 3 as planned.
- Each dungeon takes about: Goblin Cave 8 runs, Infested Forest 7 more, Forgotten Crypt 3 more (to first clear).
- Without the XP limits (first measurement) heroes were level 10 by run 3 in the Goblin Cave itself; the limits are what holds them back.
- Dungeons 4 to 6: first clear in 1 to 2 attempts once the advanced class exists. They are too soft for a promoted party with this bot; the multipliers there are a first guess only.

## Where composition, not numbers, causes trouble
From the party matrix (10 parties, 5 runs each, bot, no Sanctum spending, hero level and gear set per dungeon):
1. **A second healer does not help; a second front-liner does.** Fighter + two Healers is the worst or near-worst party in every dungeon (Temple 0/5, Ruins 0/5, floor 7 to 8). Two Fighters + Healer wins 4/5 in Temple and Ruins. Healing past one healer has no value because the dungeons hurt through burst, not through a long grind.
2. **Healer-less parties do as well or better in the later dungeons.** Fighter + Caster + Archer won 5/5 in Temple and Ruins, the same as the best four-hero party and more than every three-hero party with a Healer (best: 4/5). Healing is not carrying its slot there. (Design question below.)
3. **No front line loses.** Healer + Caster + Archer: 0/5 in Temple and Ruins, killed by the Hydra and the Arcane Guardian.
4. **The four-hero party with Fighter, Healer, Caster, Archer is the best everywhere** (5/5 in Temple and Ruins, 3/5 in the Sanctum). A fourth slot is worth more than any swap among three.
5. **Rogue is the weakest third slot** (Fighter + Healer + Rogue: 0/5 in Temple and Ruins; Animated Armor kills it 4 of 5 runs). The Rogue has no answer to armored enemies.
6. **Killers by dungeon:** Goblin Cave: Cutthroat (it slips past the front line and hits the back line); Infested Forest: Dire Wolf in nearly every lost run, whatever the party; Crypt: Skeleton Warriors; Temple: Reef Raiders; Ruins: Animated Armor; Sanctum: Kobold Warriors. The Dire Wolf in the Forest kills every makeup, so that is a number problem (or the wolf pack's stalker), not a composition one.

## Open questions for the director
- Is the Healer meant to be optional by dungeon 4 and later? (Result 2.) If not, the later dungeons need damage that is spread out and long, not spiked, so healing matters.
- The Dire Wolf is the top killer of every party in the Infested Forest, even when the Forest has the same strength as the Goblin Cave. Tune it down, or keep it as the Forest's wall?

## Not done
- No gear, no Sanctum spending, no sigils in these measurements (on hold).
- Dungeons 4 to 6 not tuned beyond the first guess; their enemy kinds are still stand-ins.
- Faith was not examined as a limit: in every chain the first promotion came within 1 to 2 runs of the first level-10 hero, so Faith did not visibly hold it back. `FaithMult` stays out until it is needed.

## Found while testing: enemy variants did not follow the new baseline
The lab's "Set as baseline" (Dec 20, 18:31) halved only the four goblin base rows (Grunt, Brute, Archer, Shaman). The 26 variant rows of the other dungeons (Dire Wolf, Skeleton Warrior, Reef Raider, Animated Armor, Kobold Warrior and so on) keep their old health, about twice a goblin's. Two tests that say variants fight like their base (`baselineNumbers` health, `ui/dungeonArt` variants) now fail for that reason and are left failing until the director decides. The pace numbers above for dungeons 2 to 6 were measured with those variants at the old health; the Dire Wolf being the top killer in the Infested Forest is probably this.
