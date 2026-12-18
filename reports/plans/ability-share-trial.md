# Ability hits against trial enemy health (Dec 17, 2026)

Trial branch `trial-half-enemy-hp`: enemy health is halved, so a hero ability takes twice the share of an enemy it did before. Goal set with the director: no ability above about 70% of a Grunt (55 HP x 1.1 = 60.5), with no Essences.

First-hit damage (promoted hero's stats, `data/AdvancedClassData.csv` and `ClassData.csv`):

| Hero | Ability | Hit | Grunt | Cutthroat | Archer | Brute |
|---|---|---|---|---|---|---|
| Sharpshooter | Aimed Shot (was 400%) | 52 | 86% | 118% | 95% | 30% |
| Sharpshooter | Aimed Shot (now 300%) | 39 | 64% | 89% | 71% | 22% |
| Assassin | Execute (300%) | 42 | 69% | 95% | 76% | 24% |
| Mage | Arcane Bloom, each target (300% x 0.87) | 39 | 64% | 89% | 71% | 22% |
| Rogue | Shadowstep (250%) | 30 | 50% | 68% | 55% | 17% |
| Duelist | Challenge (180%) | 23 | 39% | 53% | 43% | 13% |
| Barbarian | Bloodrush (180%) | 16 | 27% | 37% | 29% | 9% |

Only Aimed Shot broke the 70% line against a Grunt, so it is the only value changed (400% to 300%, text updated). Execute (69%) and Bloom (64%) are under it. Cutthroats (40 HP) fall to any big hit by design.

Not covered: Essences that add damage (Heartseeker, Coup de Grace and others) push a hit over the line again; that is the point of a build, but check it in play. Stormcaller Arc Lightning and Trapper numbers were not computed.
