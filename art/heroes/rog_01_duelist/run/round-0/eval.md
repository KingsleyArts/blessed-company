# Evaluation: rog_01_duelist (Nadira the Duelist), round 0

The director approved sheet.png and the four directional sprites (thigh-highs, thin straight blade, never mirrored). Scores below are against the style guide; whether to reopen approved art is the director's call.

## design
SCORE: 80
REASON: D1 (-20): the sheet names Parry as the passive and omits Momentum, which the class keeps (data/ClassData.csv BasicRogue PassiveId, advancedClasses.test.ts:349, and the in-game hero panel shows Momentum, Parry and Ambush). Quoted ClassData, AdvancedClassData, AbilityData, effect and tune rows match what I grepped. D3 (new-class part) and D4 do not apply to an art-only stand-in. Look section present (D5).

## idle (left and right)
SCORE: 80
REASON: W1 (-20): the two facings do not keep the same colours. The left picture has silver blue-white hair, the right one pinkish white (mean light pixels RGB 198,194,202 against 218,190,188); it is visible at game size, and rog_01, the sheet and the portrait are pinkish white. Also under W1/design gear: in the right-facing picture the chest faces the viewer and the sword is on the viewer's right, so it is in her left hand with the teal wrap on that arm; design.md says right hand and wrap on the right forearm (no second deduction). F1-F4 pass (106x72 and 108x72, 0 partly transparent, 0 magenta; identical to the files in W). L2, L3, L5 pass. Compared with rog_01, warrior, mage and priest sprites (eval-sprites.png, eval-idle-zoom.png).

## ko (left and right)
SCORE: 70
REASON: W4 (-10): the KO pictures do not have the standing pictures' colours: KO left is pink-white while idle left is blue-white; KO right is blue-white while idle right is pink. W1 (-20): KO right hair is not her colour. 74x36 each (F3 ok), eyes closed, no wounds, 0 partly transparent. Compared with warrior, mage, priest and rog_01 KO (eval-ko-zoom.png).

## vfx: parry
SCORE: 88
REASON: X9 (-12): in frame 3 the two teal arcs are cut off by the cell on all four sides (28, 25, 18, 19 opaque pixels on the top, bottom, left and right edges), leaving flat unoutlined edges that the shipped effects do not have (eval-parry-frame3.png). check_assets: 624x100, 6 cells fit, 0 partly transparent, 8 colours, 0 magenta (X1-X3 pass). No glow, none needed beside basic_fighter_brace. Noted, not deducted: a few stray light pixels inside the arcs; small gold shards in frame 4.

## vfx: challenge
SCORE: 100
REASON: 720x120, fits, 0 partly transparent, 8 colours, 0 magenta. Centred within 1 px across frames. 120 px is under 2x72. Thrust, burst, crossed blades fit the ability (X8). Compares acceptably with basic_rogue_stab (eval-challenge.png). No glow. Its appearance in game is not confirmed (see integration).

## sheet
SCORE: 100
REASON: C1-C5 pass against character-sheet-reference.webp: waist-up, front/side/back, four expressions, 8 swatches, both weapons and the plume, three detail crops, white background, chest and midriff covered, same person.

## portrait (art and face)
SCORE: 100
REASON: art 581x1024 with transparency, 0 magenta; face 256x256 opaque, eyes in the upper half, crown not cut. Waist up, three-quarter, cel shading in line with mage_art and rog_01_art. The parrying dagger is not in view, which P2 permits ("weapon may be partly in view"). Partly transparent edge pixels on the art are allowed by P4.

## integration
SCORE: 80
REASON: I9 (-20): neither the Challenge strip nor the Parry strip was seen in the running game, and the party-bar blade covers the "Auto Party" button label at 1024x768.

- I1: pass. No new class; the look is keyed to rog_01 + Duelist only (heroArtId, tested).
- I2: pass. No data change; npm run data generates.
- I3: pass. No rule change (no src/core diff).
- I4: files load and the wiring reads correctly; sprites, face and art seen in game; no sign of hand edits (the four sprites match W byte for byte in pixels). The two strips and the KO pictures were not seen.
- I5: pass. npm run lint, npm run build, npm test (77 files, 1148 passed, 2 skipped). No existing test changed; heroArt.test.ts is new.
- I6: pass. fight --seed 7 --party Duelist,Warrior,Priest,Mage: attacks and "casts Challenge" at 10.00 s; Parry has no log line and shows as a halved hit (4.2) at 2.23 s. The CLI fights the generic Duelist row, not rog_01.
- I7: pass. No Phaser in src/core, docs/ untouched by the diff. .claude/agents has director edits not judged.
- I8: pass. manual-steps.md lists the on-screen checks and says nothing was seen.
- I9: partial.

### What I saw (dev server already on http://localhost:5173, in-app Browser pane)
- The pane had no save (Continue disabled). New Game, debug "Unlock all, ready to promote", promoted Nadira to Duelist.
- Heroes screen: new large art and face token; unpromoted she showed the old art. Recruit tab, save card and combat meter faces not checked.
- Party bar: right-facing sprite on its ring; the blade runs over "Auto Party".
- Fights (rooms 1-3): HUD face new; stands on her hex; right and left sprites both used, not mirrored; attacks; Challenge used (she steps with the blue leap impact, damage number appears, slot 4 cooldown resets). Briefly after a step she faced away from the nearby enemy until her next attack.
- Challenge strip: not seen in two casts captured frame by frame. The pane only advances the game when a screenshot is taken and other effects overlap, so this is unconfirmed, not a proven failure. Parry strip: not seen.
- KO pictures: she was never knocked out, so not checked.
- Console: no errors or warnings.

VERDICT: REFINE
Failing: design (80), idle (80), ko (70), parry strip (88), integration (80).
