# Behavior step 8: abilities and teamwork (Dec 21)

Built from `reports/plans/behavior-system-plan.md` step 8. Three of the four behaviors are in; Commander waits for the director's rule (the plan names it and nothing more).

| Behavior | Channel | Rule (all values DRAFT) | Data |
|---|---|---|---|
| Focus an ally's target | target | Goes for the enemy the nearest ally is attacking; with no ally holding a target it picks as its class normally does. The preparation lines follow the same order the fight picks in, so they match | `focus_ally` |
| Save for clusters | ability | A ready ability that damages waits until some enemy has 3 enemies within 2 hexes of it (itself counted), or all of them if fewer than 3 remain; it fires anyway after 8 s of waiting. Abilities that heal or shield are never held | `save_clusters`: TriggerValue 3, TriggerRadius 2, HoldSeconds 8 |
| Emergency healing | healing | The party healer goes first to whoever is below 35% health (the most hurt, herself included), ahead of the usual tank-first rule | `emergency_heal`: TriggerValue 35 |

New columns in `data/TacticData.csv`: `TriggerRadius` and `HoldSeconds`. New icons (drawn in code): burst, heart, focus. The lab and the Party column list the new behaviors with no further wiring.

## Measured (lab fights, 30 seeds each, enemy health x3 so the fights last; the first behavior of all three classes, Emergency healing on the healer only)

| Encounter | none | Focus an ally's target | Save for clusters | Emergency healing |
|---|---|---|---|---|
| Melee swarm | win 100%, health left 81% | 100%, 84% | 100%, 81% | 100%, 81% |
| Ranged line | 100%, 88% | 100%, 84% | 100%, 85% | 100%, 88% |
| Mixed goblins | 100%, 87% | 100%, 84% | 100%, 86% | 100%, 87% |
| Shaman escort | 100%, 80% | 100%, 83% | 100%, 78% | 100%, 80% |
| Cutthroat ambush | **10%**, 4% | **93%**, 42% | 13%, 3% | 10%, 4% |

Readings:
- **Focus an ally's target** is the strong one: against the Cutthroat ambush the three-hero party goes from winning 1 fight in 10 to 9 in 10 because all three kill the flanker together. It costs a few points of health in the ranged line and mixed fights, where focusing delays the archers' own picks.
- **Save for clusters** changes results a little (a few points of health either way) and leaves no idle ability: casts per fight stay within about 0.6 of a cast of the default, and every fight casts at least once (tested). The hold is rarely binding in the lab packs, because they stand close together; a spread pack would show more.
- **Emergency healing** changes almost nothing in these fights: the default healer already reaches whoever is low before they drop under 35%. It would matter with two heroes falling at once, which these lab packs rarely cause. Left in as asked; worth a second look when the Cutthroat or Brute fights are run with a healer under pressure.
- Unchanged: the control records and every earlier test (shard runs: 779 + 491 passed).

## Open

- **Commander** is not built: the plan lists it without a rule. Candidate: a unit whose target the whole party follows, which overlaps Focus an ally's target, so I would rather hear what you want it to be.

## Code review (Dec 21)

No BLOCKING. Two MAJOR fixed: the hold clock was never cleared between fights (now one clock per ability, cleared with the rest of a unit's fight state and never read as later than now), and summons counted as allies in the two selectors (Focus an ally's target and Emergency healing now skip them; Save for clusters ignores summons and objectives when counting a pack). Minors: the hold clock is per ability, so a unit's second ability has its own wait; the doc on `heroIntents` says the preview asks for a fresh pick and is for preparation only.
