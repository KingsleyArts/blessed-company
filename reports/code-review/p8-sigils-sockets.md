# Code review: Sockets and Sigils (Phase 8) and the Dec 16 working-tree fixes

Scope:
1. Phase 8, commits `25c2781` to `a01b01d`: `sigils.ts`, the sigil and socket paths in `runManager.ts`, `runFlow.ts`, `combatSim.ts`, `metaSave.ts`, `runSave.ts`, `gearUpgrade.ts`, and columns 5 and 6 in `src/ui/temple.ts`.
2. The uncommitted changes in `src/core` on Dec 16.

Lenses: rules, correctness. Intent: `reports/plans/gear-and-sockets-draft.md` sections 4 and 5, the later dated director notes in code comments, and the three CSV files. "Test" means proved with a throwaway Vitest file, since deleted. The full suite was not run because another run was in progress.

## Verdict

**Send back** for one MAJOR (Severing Edge). No BLOCKING findings. The working-tree fixes have no findings and can merge.

## Findings

| # | Severity | What happens | Where | Suggested fix | Proof |
|---|---|---|---|---|---|
| 1 | MAJOR | **Severing Edge loses its count whenever the hero hits another enemy.** The text says "every 4th hit on the same enemy", but the hero keeps one counter that resets when a different enemy is hit. Area damage therefore works against the sigil. Liriel (`cst_01`) over 60 s opened 10 wounds on one enemy, but 6 with a second or third enemy next to it; counting per enemy would give 13 and 16. Ricochet (`arc_04`) fell from 19 to 12 (21 and 23 expected). Twenty hits on each of two enemies in turn opened none. | `combatSim.ts:2088-2089` (`hitOn`, `hitCount`) | Keep the count on the enemy, by attacker id (as `wounds` is). It then also clears with the enemy. | Test |
| 2 | MINOR | **Lifeward ignores potions and the Group Heal buff.** The text says "heals this hero receives". A potion that healed 120 and a Group Heal that healed 90 gave the ally no shield. Both add health directly and skip `lifeward()`. | `combatSim.ts:1242`, `1733` | Call `this.lifeward(u, heal)` in both places, or narrow the text. | Test |
| 3 | MINOR | **Lifeward can shorten a shield.** An ally with a 2-point shield and 18 s left got a 2.5-point Lifeward shield, and the timer dropped to 3 s. | `combatSim.ts:2054` | Use `Math.max(near.mercyLeft, ...)`, as `essShield` does. | Test |
| 4 | MINOR | **The Office shows a gear bonus no hero has.** With a class track at 24, the card reads "Damage +120%. Level 24/24", but each hero's piece stops at level 20 (+100%). The in-run drop message uses the same sum. | `runManager.ts:2020` and `640` | Cap the shown bonus at the band cap and say the extra levels pay for sockets. | Test (card), reading (message) |
| 5 | MINOR | **"Tap to place a sigil" can do nothing.** Nadira holds the company's only weapon sigil. The second Rogue's empty socket still offers Change; the tap succeeds and the socket stays empty. | `runManager.ts:492` | Offer Change only if the socket is filled or `nextSigilFor(key)` is not empty; otherwise say which hero has the sigil. | Test |
| 6 | MINOR | **Merge offers a pure loss.** A rank 1 sigil is offered a rank 10 spare: "can be merged in: rank 10". The result is one rank 10 sigil where the player had that and a rank 1. | `sigils.ts:202` `mergeSourceFor` | Skip spares already at the top rank. | Test |
| 7 | MINOR | **An armed Merge stays armed.** Tap Merge once, play an expedition, return: the card still says Confirm, so one tap merges. `reloadMeta` (save slots) does not clear it either. | `runManager.ts:566`, `2073` | Clear `armedMerge` in `flowStart` and `reloadMeta`. | Test (run), reading (slots) |
| 8 | MINOR, testing menu | **The shop test room writes to the real save.** With 0 Faith, a sigil was bought with the room's free 300 gold and kept. Gear bought there also takes the permanent path. | `runManager.ts:391` `noPayout`, `716`, `1279` | Treat the shop test room as a no-payout run, including `setPermanentGear(undefined)`. The sigil would then not be on sale there, so a test stub is needed if the director wants to see it. | Test (sigil), reading (gear) |
| 9 | MINOR, testing menu | **The floor 10 debug loadout loses its gear on a capped save.** Class level 20 plus the loadout's 8 still gives level 20, because `heroGear` applies the band cap to the sum. | `runManager.ts:544` | Apply `heroGearLevel` to the saved level, then add the run's dungeon levels. | Test |
| 10 | MINOR, rule | **Tunable values in code.** Second Wind's rank 10 shield (15%, 3 s) is in `combatSim.ts` and typed into the CSV text. The 3-wound limit, the two arcs and the doubled Bulwark and Lifeward values are also only in code. CLAUDE.md says every tunable value lives in `data/*.csv`. | `combatSim.ts:2148`, `2092`, `2114`, `2067`, `2054` | Add a rank 10 value column or two to `SigilData.csv` and fill the text from it. | Reading |

## Questions for the director

1. **Chain Spark and overkill.** The arc uses the damage that landed, not the size of the blow: a 200-damage hit on an enemy with 5 health arcs for 2.5 (test). Should it use the full blow?
2. **Severing Edge on bosses.** Wounds take a share of max health with no boss reduction, while stuns and slows are halved on bosses. At rank 10 with three wounds that is about 13% of max health per second. Intended?
3. **Opening Strike's stun on bosses** lasts 0.5 s, but the text says 1 s. Change the text?
4. **Wound and arc damage** does not appear in the damage meter, the run report or floating numbers, and makes no threat. A 124-damage loss showed as 4 (test). Essence poison uses the same path. Keep it?
5. **Opening a socket** is permanent, costs 4 levels and takes one tap, while Merge takes two. Add a confirm?
6. **A classmate's socket can be free.** Once the class reaches 24, a second hero opens a socket and stays at 20. This follows from the per-hero rule; confirm it is wanted.
7. **The GDD does not mention Sigils or sockets.** The draft plan and code comments are the only source.

## Checked and correct

- **Effects against text:** Opening Strike, Hunter's Mark, Second Wind and Severing Edge's three wounds have the right rank 10 values and effects (test). Bulwark Stone, Rooted, Last Rally, Vanguard's Call and Chain Spark's second arc match by reading.
- **State between fights:** `prepareNextFight` clears all sigil state and the attack speed modifiers, and keeps the sigils (test). `reviveUnit` does the same reset (reading).
- **Essences:** no sigil effect depends on `cardsOn` now that stun and slow timers are outside it.
- **Saves:** a resumed run does not count rooms twice, and a sigil bought in the shop stays sold after a resume (test). Purchase, sigil and run save are written in the same call.
- **Debug and Training runs:** the floor 10 debug boss gave no sigil, boss clear or rank progress (test). Training is blocked by the same `noPayout` check (reading).
- **Abandoning** a run neither adds nor removes sigil progress (test).
- **Sockets and the cap:** level cost, class cap, per-hero level, the sure range and the second socket agree across `sigils.ts`, `gearUpgrade.ts` and `runFlow.ts`.
- **Old saves:** class-keyed sockets give back their 4 levels, and single sigils become copy 1 (test).
- **Randomness:** drops use their own saved stream, and the shop roll comes from the run seed and floor. Neither touches the gear, card or combat streams.
- **Summons and enemies:** summons carry no sigils, do not trigger Last Rally and get no Bulwark share, but do benefit from Hunter's Mark. Enemies never use sigil effects.
- **Working-tree changes (by reading):** stun, slow and hide timers; Training door rewards taken from the parent room; a shop sigil no longer also grants an Essence pick; the gauge restore; the Epic Essence list; the Training tip while walking in; the rank 10 text; the result card label.

## Re-review (Dec 16, uncommitted fixes)

By reading only: no tests were run for this pass. Scope: the fixes in `combatSim.ts`, `sigils.ts`, `runManager.ts` and `SigilData.csv`, their tests, and the trial fees in `liveSoak.ts` and `scripts/soak.ts`.

**Verdict: merge**, once the test run in progress passes. No BLOCKING or MAJOR findings remain. All ten findings are fixed; four new MINORs.

| # | Status | Note |
|---|---|---|
| 1 | Fixed | The count is on the enemy by attacker id, and goes with it at the end of the fight. |
| 2 | Fixed | Potions and Group Heal both call `lifeward()`. See 13. |
| 3 | Fixed | The longer time is kept only while a shield is up, so a used-up shield's leftover time is not reused. |
| 4 | Fixed | The card and the drop message share `gearBonusPct`. |
| 5 | Fixed | Change appears only when a tap does something, and the card says why otherwise. |
| 6 | Fixed | The rule is in `canMergeSigils`, so the Office, an explicit `mergeSigil(copy, from)` and the soak bot all follow it. |
| 7 | Fixed | Cleared on a new run, a resume and a save slot change. |
| 8 | Fixed | Nothing from the test room is paid or saved. As expected, it no longer sells a sigil. See 11 and 12. |
| 9 | Fixed | The saved level is capped, then run-only levels are added. Normal runs have none, so they are unchanged. |
| 10 | Fixed | Values match the old ones. "Twice" and "doubles" are still words in three texts; the CSV notes say so. |

### New findings

| # | Severity | What happens | Where | Suggested fix |
|---|---|---|---|---|
| 11 | MINOR, testing menu | With the no-shop Vow on, the shop test room cannot open, so an ordinary run starts instead. `shopDebugRun` is now already set, so that whole run silently pays and saves nothing. Before the fix it paid. | `runManager.ts:698`, `708`, `1289` | Add `this.shopDebugRun` to the `setShopMode` condition, next to `debugRun`. |
| 12 | MINOR, testing menu | The results card after the shop test room shows the previous expedition's "Hero XP" and level-ups, because no XP is awarded and `lastXp` is never cleared. The floor 10 debug run already had this. | `runManager.ts:716`, `1800`, `1840` | Reset `lastXp` in `flowStart`, beside `lastRenown`. |
| 13 | MINOR | Group Heal also works outside a fight. Used during placement on a hurt Lifeward hero, it now gives the ally a shield that carries into the fight (3 s, or 6 s at rank 10). After a win it leaves a shield value on the ally until the next fight is prepared, although `endFight` clears shields on purpose. | `combatSim.ts:1247` | Call `lifeward()` there only while the fight is running. |
| 14 | MINOR, trial tool | A fee trial differs from the fee 0 baseline in more than the fee: with either fee set, the bot also equips before the Sanctum and moves sigils from benched heroes. The comparison mixes these effects. | `liveSoak.ts:128-131`, `201` | Compare against a run with a token fee of 1, or add a switch for the behaviour alone. |

### Trial fees at 0

With both fees at 0 the bot takes the same actions in the same order as before, and the soak's printed mode line is unchanged. The fees are charged only by the bot; the game has no fee.

The soak pin in `liveSoak.test.ts` was re-recorded (`F3 F2 F3 F2 F3 F3 F5 F9` to `F3 F1 F1 F2 F3 F3 F5 F7`). The fee code does not explain that. The likely cause is the timer fix: without an Essence, slows on enemies never wore off before, which made early fights easier. I did not test this; confirm the cause before accepting the new pin, and tell the director if early runs really are harder.
