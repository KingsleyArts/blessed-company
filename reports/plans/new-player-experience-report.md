# New-player experience: final report (Dec 9, branch `beta`)

Commits: `4eff6bc` (core), `ea041c4` (UI and review fixes), plus a final commit with the Training tip suppression, the pacing soak and this report. Nothing has been pushed.

## 1. What was built

### Basic class kits (data: `art/roster/roster.xlsx` → `data/*.csv`)
Each class has a basic attack, one auto-cast active ability, one shared class passive, and one personal passive for each of its four characters. There is no threat or aggro, no manual activation and no Miracles.

| Class | Active (fires by itself) | Class passive (positional) |
|---|---|---|
| Fighter | Shield Brace: 30% less damage for 4 s, cast only with an enemy in reach | **Shield Wall**: allies on the hexes next to him take 15% less damage |
| Healer | **Soothing Wave**: heals the whole party, cast only once an ally is below 70% (12 s cooldown) | Lingering Remedy (unchanged) |
| Caster | **Mana Burst**: slows enemies around the target by 30% for 2 s, then area damage | Overcharge (area 0.6) |
| Archer | **Pinning Shot**: slows the weakest enemy in reach by 50% for 2 s, then a 2.2× hit | **Steady Aim**: +20% damage while no enemy stands next to her |
| Rogue | **Shadowstep**: leaps beside the weakest enemy within 3 hexes, then a 2.5× strike | Momentum (now refers to Shadowstep) |

Personal passive **Least Effort (Ilan)** became positional: +35% damage while no ally stands next to him.

Engine additions in `src/core/combatSim.ts`:
- Effect types `Slow` and `Leap`.
- The `Aura` passive trigger, which refreshes quietly every 0.25 s.
- Selectors `AdjacentAllies`, `SelfIfNoEnemyAdjacent`, `SelfIfNoAllyAdjacent`, `AllAlliesIfOneLow` and `LeapTarget`.

All of these are deterministic and use no RNG.

Placement shows a light-blue ring on each hero covered by Shield Wall. Under every hero whose passive depends on position, it shows the passive's state: green while it works, grey with the reason while it does not.

### Party slots
- 3 slots at the start.
- The 4th slot unlocks permanently on **clearing Floor 3** (reaching Floor 4). It is saved and never more than 4.
- The 3-slot cap applies everywhere: roster, `setParty`, `autoParty`, run start and the UI.
- The locked 4th slot is shown before it is earned, with "Clear Floor 3" on the party bar and in the Recruit tab.
- When it is earned it is announced three ways: a HUD toast at the moment it happens, a line on the results card, and a saved Office notice that stays until dismissed.

### Training expedition (`data/TutorialData.csv`)
A 5-room curated floor with the fixed starter party Bram, Elowen and Liriel. Enemies are at ×0.8 strength, with no Elites, shop or reinforcements.

| Room | Title | Teaches |
|---|---|---|
| 1 | First Steps | Placement, intent arrows |
| 2 | Guard the Caster | Enemies attack the closest hero, protection |
| 3 | Shield Wall | Adjacency; the gauge is pre-filled to teach buffs |
| 4 | Pick Your Targets | Priorities |
| 5 | Final Test | Finishing a run |

Door rewards come from the table and teach room rewards.

The coach panel shows a tip for each phase: placing, fighting, and after the fight. A lost fight never ends Training. The panel explains why the party lost (who fell first and what to change), and **Try Again** replays the room from placement at full health with the gauge kept.

**Update (Dec 9, director): two Trainings.** A new company owns only the Training party (3 heroes, 3 slots). Finishing Training 1 brings Fenna and Nadira into the company; it pays no permit. Training 2 (Stage 2 rows of the Tutorial sheet, three rooms) follows: the Office card walks the player through swapping a newcomer into the party, and Begin Training 2 waits until the party holds someone who was not in Training 1. Finishing Training 2 grants the permit (the free recruit) and opens recruitment. Save v5 adds `training2=1`. There is no death penalty between expeditions. The paragraph below describes the original single Training; read "Training" there as "both Trainings" for the permit.

Finishing Training grants the first recruitment permit, which opens recruitment. It pays **once**, whether Training is finished, skipped, or both. Training pays no Faith, XP, best floor, Renown or permanent gear, and is never saved mid-run. Skip Training (two taps) gives the same start.

### Recruitment (`data/ProgressionData.csv`)
- **Renown** comes from rooms (1), Elites (2), floors cleared (5), new deepest floors (5), bosses (10) and victory (10). Renown turns into **permits**: the first permit costs 20 Renown, and each later one costs 8 more than the last.
- **Standard recruitment** costs 1 permit and shows 3 distinct, eligible, unowned candidates, preferring different classes. The offer is seeded from the save's own seed and roll count, and is saved the moment it is drawn, so reloading or abandoning cannot reroll it. Unpicked candidates go back to the pool. When fewer than 3 heroes remain, it offers everyone left; with none left, it is refused gracefully.
- **Direct hire** costs 3 permits for exactly the hero you want. It waits until any open offer is settled.
- **Optional pool staging:** the `UnlockFloor` and `Weight` columns exist and are validated. All 15 recruits are eligible from the start (UnlockFloor 0, Weight 1).
- **Recruit tab** shows:
  - Permits, Renown progress, company count and slot status.
  - The offer: art, class, passive name and text.
  - Every hero's state: owned, available, or locked with a reason.
  - Two-tap confirmation before spending permits, then a feedback line ("Kestra joined the company!").
- The Heroes tab's hire button uses the same direct hire.

### Save v4 and migration (`src/core/metaSave.ts`)
- New keys are written only when they differ from the default.
- A v3 save that has played (best floor, XP or recruits) is migrated as follows:
  - Training is marked done, with its permit.
  - The 4th slot unlocks if Floor 3 was already cleared.
- A blank v3 save, or a genuine new game, starts clean and enters Training.
- Saved offers are cleaned of unknown or already-hired ids.
- A progress reset gets a new seed.

## 2. Design decisions and reasons
- **The Rogue starter is Nadira (female).** The brief listed a male Rogue but also said to use existing designated starters. Nadira was already the Rogue starter by an earlier decision, so she is kept. The other four starters match the brief. To change it, edit the Recruitment sheet's Starter column.
- **Training party is Fighter, Healer and Caster.** That covers protection, healing and a fragile damage dealer to protect, which is what rooms 2–3 teach. The Archer and Rogue starters join right after Training.
- **Slot 4 opens on clearing Floor 3.** It is a mid-term goal visible from the first Office visit, and it comes after the player has learned the 3-hero game.
- **Class-targeted recruitment was dropped.** Each class has only 3 recruits, so a class pick would be nearly a direct hire. Direct hire covers that need honestly.
- **Renown rewards achievement, not time.** An expedition that clears nothing earns nothing, and dying is not punished beyond that.
- **Test starts earn no Renown.** That covers `?floor=N`, the shop test room and debug runs.
- **Soothing Wave cooldown went from 16 s to 12 s.** It now waits for a low ally instead of firing on cooldown.

## 3. Validation (what was actually tested)

**Automated (all pass):**
- Full Vitest suite: 846 passed, 2 skipped. `npm run build` and `npm run lint` are clean.
- 29 new tests in `src/core/newPlayer.test.ts`:
  - Every kit mechanic (Shield Wall in and out of range, Steady Aim, Least Effort, Soothing Wave waiting, both slows, Shadowstep) and every class's active firing in a real fight.
  - Slots: cap, unlock once, Training lock.
  - Offers: distinct, saved, no reroll, unpicked returned, low and empty pool.
  - Direct hire, Renown into permits, Training paid once, save round-trip and v3 migration.
  - The Training run end to end: floor shape, retry, completion pays only the permit, skip, abandon pays nothing, no permanent gear.
  - Renown on a normal run, and the review-fix regressions.
- Code review by a subagent (`reports/reviews/new-player-core-review.md`): 0 BLOCKING, 2 MAJOR, 8 MINOR. Both MAJORs and six MINORs were fixed and tested.
- **Pacing soak** (Auto bot, 3 saves × 25 expeditions, enemy ×1.1, `reports/plans/new-player-pacing-soak.txt`):
  - Owned heroes: 6 after Training, 7 by expedition 1–2, 8 by 5, 9–10 by 10, 11 by 15, 13–15 by 25. That matches 5–7 during the intro and slowing after.
  - Renown per expedition: 1–31, typically 14–20.
  - The 4th slot opened on 1 of 3 saves (expedition 14). The bot never spends Faith, so it reaches Floor 3–4 far less often than a player who buys upgrades. Treat that slot timing as pessimistic and **estimated**.

**Browser (in-app browser, fresh save, 800×600):**
- Checked:
  - New Game → Office welcome card.
  - The fixed Training party and the locked 4th slot ("Clear Floor 3").
  - The Recruit tab locked before Training.
  - Begin Training → room 1 placement tip, with intent arrows and the Shield Wall label.
  - The fight tip and the room-cleared door tip.
  - Room 2 placement tip and the Shield Wall ring.
  - A forced wipe → failure panel with specific advice → a real click on **Try Again** → placement again at full health.
  - Training completed → results card → Office notice.
  - Recruit tab: two-tap standard recruitment → three candidates → two-tap hire → feedback line, company 6 of 20, the draw button disabled for lack of permits.
- **Limits:**
  - The app window was not in view, so frames were throttled. I advanced the game by calling the run manager's tick from the console, and auto-played rooms 3–5. Those rooms were not checked visually.
  - A normal expedition after Training, the slot-4 toast and the Renown results card were checked headless only, not in the browser.
  - No manual hands-on play happened. That needs you.

## 4. Known issues and follow-ups
- **Auto does not confirm placement after the first room.** With placement mode on (the live game), Auto waits at every fight room's Start Fight. This is existing behaviour, not changed here.
- Continue on an old in-progress run saved with 4 heroes keeps its 4 heroes until that run ends. This is a one-time grandfathering.
- Outside hex mode, Mana Burst's slow radius differs from its damage radius. The live game uses hex mode, so it is unaffected.
- On a narrow 800×600 screen the coach panel covers part of the portrait strip. It has a Hide button.

## 5. Editing and maintenance
- **Kits, passives, characters, recruitment columns, progression and Training rooms:** edit `art/roster/roster.xlsx`, then run:
  - `python tools/roster/roster_workbook.py import`
  - `npm run data`
  - `npm test`

  The workbook validates every dropdown and value. Run `python tools/roster/roster_workbook.py upgrade` once on any older copy of the workbook to add the new sheets.
- **Progression sheet:**
  - Slots: `StartingPartySlots`, `MaxPartySlots`, `FourthSlotFloor`.
  - Costs: `PermitCostStandard`, `PermitCostDirect`, `OfferSize`.
  - Training: `TutorialPermits`, `TutorialParty`, `TutorialEnemyMult`.
  - Renown: `RenownPer*`, `RenownBase`, `RenownStep`.
- **Tutorial sheet:** one row per room, with Enemies (`|` separated), DoorRewards, the four tip texts and GaugeAfter.
- **Recruitment sheet:**
  - `UnlockFloor` holds a recruit back until the best floor reaches it.
  - `Weight` sets the odds of appearing in an offer.
  - `Starter` and `DefaultParty` work as before.
- **Re-running the pacing soak:** copy `reports/plans/new-player-pacing-soak.test.ts.txt` to `src/core/__scratch/pacing.test.ts`, then run `npx vitest run src/core/__scratch/pacing.test.ts --silent=false`.

## 6. Cost audit
**Measured:**
- At report time this session used 71% of its 400k context (≈286k tokens; messages ≈224k).
- The plan's 5-hour window was 47% used, and the weekly all-models window was 72%. Both are account-wide, not this task alone.
- The code-review subagent used 147k tokens, 46 tool calls and 4.7 minutes.

No dollar figures are available on this plan (no extra usage spent: $0.00).

**Estimated** (from the work, not metered):
- **Most expensive steps:**
  1. Reading `runManager.ts`, `combatSim.ts`, `temple.ts` and `overlay.ts` in large slices before editing. This was the bulk of the message tokens, and the earlier part of the session ran out of context once.
  2. The review subagent (≈147k, measured above).
  3. Debugging four kit tests with scratch fights. Most turned out to be test-setup problems, plus one real parser bug: Slow and Leap were silently parsed as Damage.
  4. The browser session (screenshots ≈1–2k tokens each, about 15 taken).
- **Compute:** the full test suite takes about 2 minutes. The pacing soak takes about 1 minute of CPU (75 headless expeditions).
- **Cheaper next time:** grep-targeted reads instead of 100+ line slices, and one combined kit-debug script instead of rerunning per failure.
