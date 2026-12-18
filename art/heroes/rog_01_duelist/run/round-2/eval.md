# Evaluation: rog_01_duelist (Nadira the Duelist), round 2

Scored: what changed since round 0, plus the integration checks not confirmed then. Other scores are carried over. Director-approved and not deducted: asymmetrical design never mirrored, thigh-highs, thin straight blade. There is no GDD entry; `data/` is the source.

## design
SCORE: 100
REASON: D1 is fixed. `design.md` lists Momentum as the kept class passive and Parry as the added one. Its Momentum row matches `data/PassiveData.csv`; the Challenge, Duelist and Parry tune rows match `data/`.

## idle (left and right)
SCORE: 100
REASON: W1 is fixed. Mean light-hair RGB is 199,196,204 left and 202,196,204 right (round 0: 198,194,202 and 218,190,188). Right facing is now a three-quarter back view: blade in her right hand, teal cuff on that arm, plume on her left shoulder, so it matches design.md. 106x72 and 103x72 (F3), 0 partly transparent, 0 magenta, pixel-identical to the files in W. Blade and gloves read silver and dark leather on both (eval-sprites.png). Coat navy differs slightly (51,48,79 left, 58,46,84 right), not visible as a colour change.
Judgement call: L5 says "front or three-quarters". I read the rear three-quarter as allowed. If L5 means front only, this is -12 (88).
The feet anchors (60.5/106, 43.5/103) match the installed pictures.

## ko (left and right)
SCORE: 100
REASON: W4 and W1 are fixed. Hair means 197,192,200 and 197,195,204, matching the standing pictures; coat, skin, teal and brown match within a few levels. 74x36 (F3), eyes closed, no wounds, 0 partly transparent, identical to W. Not seen in game (she was never knocked out).

## vfx: parry
SCORE: 100
REASON: X9 is fixed. 660x100, 6 cells of 110x100, centred within 1 px, 8 colours, 0 partly transparent, 0 magenta. Frame 3 arcs are now outlined curves; only dark outline pixels (13-15 per side) touch the cell edges, no teal or gold (eval-parry.png). Not seen in game.

## vfx: challenge
SCORE: 100 (carried; file unchanged in size and colour count)

## sheet
SCORE: 100 (carried)

## portrait
SCORE: 100 (carried)
Note, not scored: the sprites are now silver-white, while the portrait, face, sheet and rog_01 art are still pinkish white.

## integration
SCORE: 80
REASON: I9 (-20): neither the Parry strip nor the Challenge strip was seen in a live fight. This is unconfirmed, not a proven failure.

- I1: pass (carried; keyed to rog_01 + Duelist, tests pass).
- I2: pass. npm data generation runs; no data diff.
- I3: pass. No src/core diff.
- I4: pass by code and files. Both strips are loaded (BootScene.ts:55) and wired (Parry on ParryFx, Challenge on the first ability hit after the cast; AbilityCast is raised before the effects).
- I5: pass. npm run lint, npm run build, npm test (77 files, 1148 passed, 2 skipped).
- I6: pass. fight --seed 7 logs attacks, the halved parried hit at 2.23 s and "casts Challenge" at 10.00 s.
- I7: pass. No Phaser in src/core; docs/gdd_index.md is the director's baseline file.
- I8: pass (carried).
- I9: partial.

### Seen in the game (localhost:5173, Browser pane, existing test save)
- Save-slot card: promoted face.
- Combat meter: promoted face.
- In-run HUD face and the weapon-upgrade choice card: promoted face.
- Recruit tab: Nadira's face is small and dimmed; it looked like the promoted one, and temple.ts passes the promoted id. Low-confidence visual check.
- Party bar at 1024x768: right sprite on its ring, blade clear of the "Auto Party" label.
- Fight (room 4): right-facing sprite stands on its hex, attacks, and leaps (Challenge's leap impact seen).
- Challenge strip: not seen. The leap played but I did not see the gold ring on the target; my crop may have missed the target.
- Parry strip: not seen. She was rarely hit (Bram drew the enemies). The pane advances about one frame per screenshot, so I stopped trying.
- KO pictures: not seen; she was never knocked out.
- Console: no errors or warnings.

### Side effects of testing
I gave up the test save's expedition to reach the Temple (Run Over: 3 rooms, +15 Faith, +53 XP each). The promotion is intact. The game speed was left at 4x.

VERDICT: REFINE
Failing: integration (80). No art or code change is indicated; a person should watch one fight for the two strips and one knock-out.
