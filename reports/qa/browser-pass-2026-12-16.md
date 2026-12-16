# Browser pass with screenshots (Dec 16, 2026)

Build: `beta` at `16ebda1`, dev server, fresh save, 1280 x 720. Screenshots in `reports/qa/screens-2026-12-16/`.

**How it was driven.** The browser pane was hidden, so the page only drew a frame now and then. The game loop was stepped by hand at 60 fps from the console (`window.bcGame.loop.step`), which plays exactly like the real loop. Dragging heroes cannot be tested this way (no frames run between mouse events); click-to-place was used instead. The shop and socket checks used the dev-only debug shop run and one console edit (Fighter weapon set to 20 to reach a socket).

**Covered:** title, Office, Training 1 (all 5 rooms), Training 2 (party change and 3 rooms), placement, Essence picks, group buffs, the shop (all 8 slots), bought gear, buying a Sigil, Give up, the results card, Equipment, opening a socket, socketing a Sigil.

**Status, later on Dec 16.** Fixed: B1 to B4, T1 to T6, T8 and L1 to L8. Open: B5 (what "Faith Earned" should mean) and the rest of T7 (one name for the gauge). Seen fixed in the browser at 1280 x 720: B1, B2, T1, T2, L1, L2, L3, L4, L5, L6 and L7. The others are covered by tests or code only (B3, B4, T3 to T6, T8, L8). Phone size (812 x 375, landscape; portrait asks the player to turn the phone) was checked for the Office, Training placement, the shop and the Equipment tab: fine after two fixes (the pills covered the Floor plate; the shop labels touched the cards). Open on phones: the text on the three buff cards is too small to read.

## Bugs (rules)

| # | Severity | What happens | Where | Shot |
|---|---|---|---|---|
| B1 | MAJOR | **Buying a Sigil also grants a free Essence pick.** The Sigil branch is a separate `if`, so a Sigil purchase falls through to the final `else` (`grantPick(0.1)`). | `src/core/runFlow.ts:725-737` | 16 |
| B2 | MAJOR | **Training doors are shifted one room.** `TutorialData.csv` DoorRewards lists the doors out of each room, but the code reads the row of the room each door leads into. Training 1 room 2 offers Essence + gear (row 3) instead of gold + Essence; room 3 offers gold + Essence; Training 2 room 2 offers gold + gold. The tips describe the intended doors. | `src/core/runFlow.ts:590` (`rooms[n.depth - 1]`; should be the parent room's row) | 04, 12 |
| B3 | MAJOR | **Sigil rank-10 text shows a raw placeholder**: "Rank 10: Also +{v3}% attack speed". `sigilText` fills `{v}`, `{v2}` and `{v3}` only in the main text; `Rank10Text` is shown unfilled. | `src/core/sigils.ts:60-64`, `src/ui/temple.ts` | 18 |
| B4 | MINOR | The dev-only shop run says "no save" but pays +20 XP to each hero (seen in the Office after), and the bought gear level and Sigil land in the company's meta in memory (whether they reach the save was not checked). Testing builds only. | `runManager.ts` (`armShopRoom` / run end) | 17 |
| B5 | MINOR | The results card's "Faith Earned" is the gold left in the wallet (10 after spending 290 of a 300 debug grant), not what the run earned. The rules spec found the same in code (`runFlow.ts:1004`). | `runFlow.ts:1004` | 17 |

## Text and tips

| # | What | Where | Shot |
|---|---|---|---|
| T1 | Socket header says a Sigil "works for every hero of that class"; sockets are per hero since Dec 14, and the line under it says "Only this hero's weapon". | `src/ui/temple.ts:885` | 18 |
| T2 | Training 1 room 3 tip: "The blessing gauge is full. Tap a blessing at the top of the screen". The gauge was at 69 (not full), and the buffs are bottom-left. | `data/TutorialData.csv` (Stage 1 room 3) | 05 |
| T3 | Training 2 room 1 tip describes Nadira, but the player only has to add one newcomer; with Fenna added, Nadira is not in the party. | `data/TutorialData.csv` (Stage 2 room 1) | 11 |
| T4 | Training 1 room 2 tip: "Gold rooms pay Faith to spend in the Office", but Training pays no Faith. | TutorialData | 04 |
| T5 | "First Training complete. Step on the crystal…" appears on entering room 5, before its fight. | TutorialData room 5 (AfterTip shown at entry) | — |
| T6 | Room 1 tip says "Pick one" of the doors; room 1 has a single door. | TutorialData | — |
| T7 | The gauge has three names in the game: Miracle Gauge, blessing gauge, buffs. | Sanctum text, tips, help tip | — |
| T8 | "Give up" on the results card reads "Cause of Death: Abandoned Run". | results card | 17 |

## Layout

| # | What | Shot |
|---|---|---|
| L1 | The placement banner's hint text is too small to read at 1280 x 720. | 03 |
| L2 | The Training tip panel covers the third hero's portrait and part of Ascend. | 08 |
| L3 | Office bottom bar: "Training Party / Select up to 3 heroes for your next run" wraps one word per line, runs off the bar and over the first hero. | 10 |
| L4 | Shop cards: the potion, Might, Ward and Sigil text spills past the cards and over the prices; the weapon and armor titles are tiny; "ability-changing" splits mid-word. | 14 |
| L5 | The "Sigil bought" toast is drawn on top of the Room plate and the Essence panel title. | 16 |
| L6 | Equipment tiles cut most text off ("Bram's weapon: …", "+10%…"); the scroll arrow sits over a tile. | 19 |
| L7 | The run top bar shows Faith, potions and gems, but not run gold, which is what the shop spends (the shop panel itself shows it). | 13 |
| L8 | Victory and Run Over cards: the top bar behind shows "Floor -" and "Goblin Cave - -". | 09 |

## Works as intended

- Training 1 and 2 run end to end; Training 2's three steps check off and unlock Begin Training 2; the free recruit message shows after.
- Intent arrows update after a hero is moved; heroes fight and cast on their own.
- Essence pick panel (3 offers) after an Essence room.
- Group buffs: a buff is refused outside a fight ("Only in a fight"); Battle Fury applies ("3 rooms left") and a new offer replaces it.
- Shop: 8 slots on a Sigil floor with the expected prices (gear 40, Essence 12, Rank Up 20, perks 8, potions 6, Sigil 250); bought items show Sold.
- Bought gear (Dec 15 change): the panel reads "Bought a weapon upgrade" and 100% for every hero, and the level lands (Fighter weapon +1).
- Sigil purchase: the Sigil reaches the company (`VanguardsCall#1`).
- Sockets: a capped piece offers "Open a socket"; opening it raises the class cap to 24 and counts that hero's piece 4 levels lower; one tap places the only matching Sigil.

## Not covered

Dragging heroes (needs a visible pane), Recovery rooms, the boss, a real floor-by-floor shop visit, Recruit, Sanctum and Vows tabs, merging Sigil copies, touch layout.
