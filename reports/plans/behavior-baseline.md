# Lab baseline: fights with no behaviors

Default lab setup (three heroes, level and floor as shipped), default starting hexes, seeds 1 to 20 per encounter. Regenerate with `npm run lab-baseline -- --out reports/plans/behavior-baseline.md`.

| Encounter | Won | Seconds | Heroes standing | Damage dealt | Damage taken | Healing | Hero target changes | Enemy target changes | Heroes walking | Enemies walking |
|---|---|---|---|---|---|---|---|---|---|---|
| Small melee pack | 20/20 | 11.2 | 3.0 of 3 | 182 | 98 | 2 | 0.0 | 0.0 | 24% | 41% |
| Melee swarm | 20/20 | 20.6 | 3.0 of 3 | 363 | 301 | 155 | 0.0 | 0.0 | 12% | 29% |
| Ranged line | 20/20 | 18.1 | 3.0 of 3 | 309 | 224 | 113 | 0.0 | 0.0 | 17% | 19% |
| Mixed goblin formation | 20/20 | 41.9 | 2.8 of 3 | 684 | 413 | 352 | 0.0 | 0.0 | 8% | 19% |
| Shaman escort | 14/20 | 29.1 | 2.1 of 3 | 553 | 442 | 221 | 0.0 | 0.0 | 12% | 23% |
| Cutthroat ambush | 19/20 | 23.0 | 1.1 of 3 | 282 | 537 | 87 | 0.0 | 0.0 | 13% | 27% |
| Reinforcements | 19/20 | 33.3 | 2.6 of 3 | 562 | 416 | 295 | 0.0 | 0.0 | 10% | 18% |
| Brute pair | 0/20 | 30.0 | 0.0 of 3 | 505 | 716 | 277 | 0.0 | 0.0 | 9% | 13% |
