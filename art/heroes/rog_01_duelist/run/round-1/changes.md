# Round 1 changes: rog_01_duelist

Only the three findings named for this round. Sprites, KOs, sheet and portrait untouched (director undecided). No score changed, nothing committed.

| Finding | Change |
|---|---|
| design (D1): Momentum omitted | `design.md` (copied here) lists Momentum as the kept class passive, quotes its `PassiveData.csv` row and says what it does for the Duelist (test in `advancedClasses.test.ts`). |
| vfx parry (X9): frame 3 arcs flat | The flat edges were in the generated raw, so it was regenerated from the round-0 raw (`parry-prompt.txt`, `parry_raw.png`), asking to change only frame 3's arcs. Reprocessed with `make_vfx.py`: same file name, now 660x100 (cells 110x100, was 104x100), 8 colours, 0 partly transparent. `executeFxAssets.ts` frame size updated to match. The largest frame still touches its cell edges (make_vfx crops to it), but only with the dark outline at the curve's apex. The other frames were re-generated with the image, so they may differ by a few pixels. |
| integration (I9): blade over "Auto Party" | `src/ui/temple.ts`: `.pt-btns` is drawn above the party slots, so the blade tip passes behind the buttons. No image edited. Seen at 1024x768 in headless Edge (`partybar-1024x768.png`), Nadira in slot 4. |

Seen but not changed: at 1024x768 the "Begin Expedition" button runs past the right edge of the party bar, with or without the Duelist.
Not done: the Parry and Challenge strips were not watched in a running fight.
