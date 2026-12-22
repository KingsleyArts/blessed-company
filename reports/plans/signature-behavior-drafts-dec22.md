# Signature behaviors: draft (Phase 6), Dec 22, 2026

For the director to review. Nothing is built. Every number is DRAFT. Source: `guild-rank-progression-plan.md` sections 6 and 15 (the brief's own section 11 is not saved in the repo, so check this against it).

## What a signature behavior is
- Every signature already works on its own: it has a default trigger and picks its own target.
- A signature behavior changes **when** it fires or **whom** it aims at. It does not change damage, healing or duration.
- It takes one behavior slot, so it competes with the hero's other behaviors.
- It is tied to one signature. With a different signature chosen it cannot be equipped.
- A hero has one signature, so it can equip at most one of these.

## The rule each one has to pass
A signature behavior must be better in some fights and worse in others. If it wins everywhere it should become the default instead; if it never wins it should be cut.

## The ten (one per advanced class)

| Class, signature | Behavior | Default today | With the behavior | Gains | Costs |
|---|---|---|---|---|---|
| Warrior, Last Bastion | **Step in early** | An ally under 30% health | An ally under 50% health | Saves allies before a burst finishes them | Often spent before the real danger |
| Barbarian, Blood Frenzy | **Save the frenzy** | Under 70% health, or 12 s | A boss or elite present, or under 40% health | The damage window lands on what matters | Fewer casts in ordinary rooms |
| Priestess, Divine Sanctuary | **Ground for the front** | Under the Priestess | Under the most hurt front-line ally | Melee allies stand in it | The Priestess and back line are left out |
| Summoner, Spirit Legion | **Legion for the swarm** | 3 enemies | 5 enemies, or 20 s | Four spirits have enough to hit | Late or unused in small packs |
| Mage, Meteorfall | **Wait for the crowd** | 3 enemies close together | 4 close together, or 20 s | More enemies per cast | Fewer casts |
| Stormcaller, Stormbind | **Bind the casters** | 3 Shocked enemies | A Shocked enemy healer or archer | Holds the dangerous ones | Holds fewer enemies, deals less in total |
| Sharpshooter, Deadeye | **Keep it for the big one** | A boss, elite or healer alive | A boss or elite only, or 20 s | No shot wasted on a small healer | Healers live longer |
| Ranger, Hunter's Mark | **Mark the healer** | Boss, else elite, else most health | Enemy healer, else archer | The party removes support first | No bonus on the boss while a healer lives |
| Assassin, Death Sentence | **Sentence the back line** | An enemy under 35%, boss or elite first | A healer or archer under 50% | Removes ranged threats | 400% is not spent on the big target |
| Duelist, Perfect Counter | **Wait for the swing** | A boss, elite or outstanding enemy, or 10 s | Such an enemy within 1 hex | Armed when a heavy blow can actually land | No counter against ranged heavy hits |

"or 20 s" is a fallback: the signature fires anyway after waiting that long, so it is never lost.

## What has to be built
| Piece | Size |
|---|---|
| A `signature` behavior channel: a behavior may replace the signature's trigger, value, radius and fallback | Small (data columns already exist on behaviors) |
| A behavior may replace the signature's target selector (Divine Sanctuary, Hunter's Mark, Death Sentence) | Small to medium |
| Show it only to a hero holding that signature; drop it, with a notice, when the signature changes | Small |
| New conditions: boss or elite present; Shocked healer or archer; heavy enemy within 1 hex | Small |
| Lab: pick it like any behavior; compare with and without on the same seeds | Small |

## How it gets measured
For each one, in the lab: same heroes, 40 seeds, several packs, with and without. Report wins, hero health left and fight time. Keep it if it wins in at least one pack and loses in at least one other by a noticeable margin.

## Limits
- At S rank a hero has 5 slots and, today, few eligible behaviors in some classes (the Healer most of all), so these also help fill the pool.
- A behavior that always picks a target blocks the ones below it. These avoid that: they sit on their own channel and never touch the hero's normal targeting.
- Mastery (Phase 7) is separate and stacks with whichever behavior is equipped.

## Decisions for you (recommended first)
1. **How many?** (a) One per class, the ten above; (b) start with three to test the idea: Step in early, Ground for the front, Mark the healer; (c) one per signature, 30.
2. **How are they unlocked?** (a) Offered automatically when the signature is chosen at A rank, still using a slot; (b) a pick from the behavior pool like any other, using one of the pool places.
3. **Slot cost?** (a) Uses a behavior slot, as the rank plan says; (b) free, as a setting on the signature.
4. **Anything to change in the list?** (a) Build as drafted; (b) tell me which rows to change.

## Built and measured (Dec 22)
The director said to build all ten, with the recommended choices: offered automatically with the signature, using one behavior slot. `data/TacticData.csv` rows with a `Signature` column; tests in `src/core/signatureBehavior.test.ts`; comparison with `scripts/signatureBehaviorTrial.ts` (hero level 14, others 10, floor 6, enemy x1.1, eight packs, 40 seeds; no gear or Essences). Most packs are won every time, so health left and fight time carry most of the signal.

| Behavior | Measured | Passes the rule? |
|---|---|---|
| Mark the healer | Swarm wins 60% to 75%; boss with escort 0.8 s slower; a lone boss unchanged (with no healer or archer the mark is aimed as usual) | Yes |
| Bind the casters | Swarm health 68% to 58%; treant 0.6 s faster | Yes, mostly a cost |
| Ground for the front | Better everywhere (health +6 to +17; swarm wins 88% to 98%) | No: it should be the default |
| Step in early | Never worse, health +0 to +4 | No: never costs anything |
| Wait for the crowd | Never worse, up to 0.5 s faster | No: never costs anything |
| Save the frenzy | Swarm wins 98% to 88%; boss 0.5 s faster | Barely: almost only a cost |
| Legion for the swarm | Same or worse (often never fires before the fight ends) | No: only costs |
| Sentence the back line | Same or worse (boss 1.1 s slower) | No: only costs |
| Keep it for the big one | No measurable difference | No: Deadeye itself pays little, as Aimed Shot is first ready at about 10 s and fights last about that |
| Wait for the swing | No measurable difference | No: Perfect Counter rarely meets a heavy enough hit |

No values were tuned after measuring.

## Switched off (Dec 22)
The director: disable the ones not working, fix or remove them later. Shelter the back line, Legion for the swarm, Sentence the back line and Keep it for the big one have `Disabled` = true in `data/TacticData.csv`; their rules stay in the code and their tests are skipped. Six behaviors are on.

## Second pass (Dec 22, director: "make those changes")
1. **Divine Sanctuary** is now laid under the most hurt front-line ally by default.
2. **Deadeye** readies Aimed Shot when it is used. **Perfect Counter** blocks a hit of 10% of max health or more (was 25%).
3. Behaviors changed: Step in early became **Bastion for the back** (a ranged ally under 70%); Ground for the front became **Shelter the back line**; **Wait for the crowd** waits for 5 (was 4, no 20 s fallback); **Save the frenzy** fires under 60% (was 40%) or after 8 s; **Sentence the back line** is used as usual once no healer or archer is left.

Measured again (40 seeds, nine packs, floor 6; the ninth pack is three back-line divers and two archers).

| Behavior | Gains | Costs | Verdict |
|---|---|---|---|
| Mark the healer | Swarm wins 60% to 75%, divers 95% to 98% | Boss with escort 0.8 s slower | Keep |
| Bind the casters | Treant and mixed a little faster | Swarm health 68% to 58% | Keep |
| Wait for the crowd | Mixed 1.1 s faster | Divers health 72% to 60% | Keep |
| Save the frenzy | Boss 0.5 s faster | Swarm wins 98% to 93% | Keep |
| Bastion for the back | Divers health 53% to 56% | Other packs 0 to 3 points less health | Keep (small) |
| Wait for the swing | Boss with escort health +2 | Small pack health -2 | Keep (marginal) |
| Shelter the back line | None found | Almost no difference from the default (swarm wins 98% to 95%); with no hurt ranged ally both lay the ground on whoever is hurt | Cut or redesign |
| Legion for the swarm | None found | Often never fires | Cut or redesign |
| Sentence the back line | None found | Slightly slower | Cut or redesign |
| Keep it for the big one | None found | 1.3 s slower against healers | Cut or redesign |

The last four fail for one reason: fights last about 10 s, so a signature is used once, and aiming or waiting differently rarely beats using it at once. Timing and target changes were both tried.
