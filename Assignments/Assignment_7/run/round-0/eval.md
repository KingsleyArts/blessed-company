# Evaluation, round 0, Dragoon

Evaluator checked the repository and the running game itself. Commands I ran: `python A/tools/check_assets.py` (sprites, KO, strip with `--glow 0`, references), `npm run lint` (exit 0), `npm run build` (exit 0), `npm test` (57 files, 828 passed, 2 skipped, exit 0), `npm run fight -- --seed 7 --party Dragoon,Warrior,Priest,Mage --enemies Grunt,Grunt,Brute --floor 2` (WIN in 18.43 s, party alive 4). Crops kept in this folder: `eval-sprites.png`, `eval-fx.png`, `eval-portraits.png`, `eval-faces.png`.

## design
SCORE: 95
REASON: Read `design.md` against `docs/gdd.md` lines 35-44 and the CSV rows now in `data/`. D1 passes: name, role (Melee DPS), Piercing Reach 35% directly behind, Dragon Dive 250% / 100% close by, untargetable in the air, 10 s, 1 s leap, threat as normal damage, no cast without an enemy, all match. D2 passes: `ClassData.csv` row has every column, ids marked new, the three AbilityEffect rows are in. D3 passes: HP 130 (Assassin 80, Barbarian 220, Warrior 250), defense 15% (0 / 25 / 40), 15 x 1.0 = 15 per second (Assassin 19.6), all marked DRAFT. D4 passes: the code list names real files and it matches what was built (`combatSim.ts`, `roster.ts`, `heroSheet.ts`, `BootScene.ts`, `heroMotion.ts`, `temple.ts`). D5: voice is present tense, "she", no exclamation marks, "enemy attention" is not used (the text says "draws enemy attention"), but the skill text carries the numbers 250%, 100%, 35%, which the file `heroSheet.ts` says to avoid; the numbers do match the GDD. 100 - 5 (D5, half marks, numbers in text against the repo's own comment) = 95.

## idle
SCORE: 96
REASON: `dragoon_sprite.png` 82x72, partly transparent pixels 0, 2360 colours, magenta 0. F1-F4 pass: 72 px is inside 57-75 (Warrior 63, Mage 65, Priest 69, Assassin 72), hard edges, tight crop, one figure. Viewed at 4x beside Warrior, Mage and Priest (`eval-sprites.png`): same detailed shading and tinted dark outline (L1, L3), chibi head with winged headband about 45% of height (L2), warm steel blue with deep blue and gold accents (L4), no baked shadow (L6), lance and winged headband give a clear silhouette (L7), W1 matches the GDD look (light steel-blue plate, not heavy). L5: she faces front and the lance slants down to the right; the figure is turned less to the right than the Warrior. 100 - 4 (L5 pose is nearly frontal, mild) = 96. The sprite is wider (82) than the others because of the lance.

## ko
SCORE: 96
REASON: `dragoon_ko.png` 74x41, partly transparent 0, 1707 colours, magenta 0; F3 passes (30-54), F2 passes. Beside the Warrior KO (71x39, 1446 colours), Mage and Priest KO: lying down, eyes closed, same colours and gear, lance lies along the ground, no blood (W4, W5). L3 and L7 pass. 100 - 4 (the lance extends past the body so the pose is wider than the other KO poses, a mild L7 readability loss) = 96.

## dragoon_dive_impact
SCORE: 94
REASON: `check_assets.py ... --glow 0`: 636x120, 6 frames of 106x120 (fits 6 x 106), partly transparent 0 (X1 passes), 8 opaque colours (X3 passes, 8 is the limit), magenta 0. X2 hard edges pass. X4: frame 6 has small detached crescent shards; they are solid outlined shapes and match the shards in `searing_impact.png`, so I do not call them sparks. X5 passes: steel blue, deep blue, white, dark blue outline (no gold, not required). X6: equal cells, burst centred on 53,60. X7: 120 px is under 2 x 72 = 144, and the shape changes each frame (star, bigger star, star in ring, ring with petals, ring, shards). X8: it plays at the landing spot on the target; seen in the game at the Shaman's feet when she landed (a blue star burst). X9: beside `searing_impact.png` (`eval-fx.png`) it has the same outlined-burst vocabulary and similar finish, but it is lighter and a little smaller and flatter than the Searing impact, which has three tones and a thick brown outline. No glow was added and I judge none was needed (X10 pass, glow 0 px). 100 - 6 (X9, half marks: the impact is visibly lighter than the 250% landing deserves next to Searing Light) = 94.
Audit check: `audit.md` marks Lance Thrust and Piercing Reach `no need` (no other melee auto attack or passive has a strip; `unitView.ts` has no such strip) and Dragon Dive `needs VFX`; `grep` shows no earlier effect for DragonDive and the new one is loaded in `BootScene.ts` via `kDiveStrips` and played by `drawDive`. The audit matches the repository.

## sheet
SCORE: 97
REASON: `run/round-0/sheet_raw.png` (1536x1024, design aid, not shipped). C1: large waist-up on the left, front/side/back turnaround, four expressions, seven swatches, lance and winged headband drawn separately, four detail crops, white background. C2: clean anime cel shading, thin line, gold trim. C3: same woman as the sprite (blonde, winged blue headband, steel-blue plate with deep blue, blue scarf, blue-shaft lance). C4: plate covers chest, shoulders and legs, no exposed midriff or cleavage. C5: light plate, lance. 100 - 3 (C1: the detail crops are four, the layout puts the weapon beside the swatches rather than below; very small) = 97.

## portrait
SCORE: 95
REASON: `dragoon_art.webp` 468x1024 RGBA (alpha 0-255, transparent background, magenta pixels 0; P4 passes, 450-620 wide). `dragoon_face.webp` 256x256 RGB opaque (P5 passes; eyes in the upper half, head and shoulders, headband wings and chin are not cut off). Viewed beside the Warrior, Mage and Priest art and faces (`eval-portraits.png`, `eval-faces.png`): same anime cel shading and line weight (P1), same woman as sprite and sheet (P3, P6 covered), three-quarter view looking toward the viewer (P7). P2: from the headband to the belt and the top of the skirt, no legs, hands and lance in view; the lance tip is cut at the top edge of the art, which is allowed ("lance may be partly in view"). Deduction: 100 - 5 (P2, the crop runs a little below the belt line into the skirt and the lance point is clipped at the top) = 95.

## integration
SCORE: 96
REASON: Per rule:
- I1 pass (20): `kAllHeroes` and `kHeroOrder` (`roster.ts`, `kAllHeroes` ends in Dragoon), `kHeroSpriteClasses` and `kHeroKoClasses` (`heroMotion.ts`), face list in `BootScene.ts`, class colour (`draw.ts` `[0.35,0.55,0.78]`, `temple.ts` `#3f6fa8`), sprite height 72, hud tuning lists. Not in `kLockedHeroes` (`['Barbarian','Summoner']`); she was selectable in the game.
- I2 pass: `ClassData.csv`, `AbilityData.csv`, `AbilityEffectData.csv` rows equal the design sheet; `npm run data` ran inside `npm test` and `npm run build` with no error ("6 tables").
- I3 pass: `src/core/units/dragoon.test.ts` has 47 tests (Piercing Reach geometry and in a fight, farthest target, 250%/100%, 1 s leap, 10 s cooldown, untargetable window, no cast without an enemy), all in the 828 passing.
- I4 pass: sprite, KO, face and art load (seen in game); the strip is loaded and set to NEAREST in `BootScene.ts`, defined in `executeFxAssets.ts` with the line the tool printed, and played on `DiveFx land` in `unitView.ts`. The files are the tool outputs (no hand edits seen).
- I5 pass: lint 0, build 0, test 0 (828 passed, 2 skipped). Existing tests changed: `heroSheet.test.ts`, `run.test.ts`, `runManager.test.ts`, `statResolver.test.ts`, all listing or counting heroes, and all named in `code-notes.md`.
- I6 pass: fight log shows "Dragoon#0 attacks Grunt#5 ... hits for 15.0", "Piercing Reach: Grunt#4 is behind Grunt#5 ... hits Grunt#4 for 5.2" (35% of 15 = 5.25), "leaps at Brute#6" at 10.00 s, "casts DragonDive" and a 33.8 ability hit at 11.00 s. The log names her basic attack "attacks", as for the other heroes.
- I7 pass: `grep -ri phaser src/core` finds only comments saying "no Phaser imports"; `.claude/` has no change; `docs/gdd.md` is in the baseline as already modified by the director and still says "not yet built" (listed in manual-steps item 7). Piercing fraction/length/width and `diveSeconds` are set in `defaultCombatConfig()` in code, like the other passives (`flankerBonus`, `momentum` in `runManager.ts`); the dive radius is in the CSV. Not counted against her.
- I8 pass: `manual-steps.md` lists reload, the Heroes screen check, the draft values, the missing upgrades/cards/gear, auto-cast behaviour and the GDD edit. One thing not listed: in the in-game party bar her ability button shows the same four-point star icon as the Mage's, not a Dragoon icon. It works, so no deduction.
- I9 mostly pass (see below): 20 - 4 = 16 for what I could not see.
Arithmetic: no rule is broken in I1-I8; I9 loses 4 because the mid-air arc, the KO pose and the thrust animation were not seen in the game. 100 - 4 = 96.

### Game check (I9, `blessed-dev`, started by me on port 5173, in-app browser, fresh slot 3, New Game)
- Company Office, Heroes screen: Dragoon listed last in "Choose a hero" with her face tile (blonde, winged headband), not locked. Selecting her showed the large art (blonde woman, blue scarf, steel-blue plate, lance), stats Health 130, Damage 15, Attack Speed 1.00/s, Defense 15%, and the three skills with the design text. "Add to Party" put her in slot 4 (standing sprite shown in the party bar); "Begin Expedition" started Floor 1, Goblin Cave, with Warrior, Mage, Priest, Dragoon.
- Fight (Auto on, 2x and 4x): her sprite stands with the others at about the same size; her health stays 130/130; her damage numbers appear. I read the sim through `window.bcGame` to confirm `airborne` became true at about 18 s of wall time, then `Dragoon` landed on the Shaman; I took a screenshot during the landing and saw the blue star burst at the Shaman's feet next to the Mage's purple bloom and the Priest's green effect, with a damage number of 114 beside it. I did not capture a frame of her at the top of the arc.
- Console: only the Vite and Phaser start lines; no errors or warnings (`read_console_messages` with `onlyErrors` returned none).
- Not confirmed: the screenshot of the mid-air arc, the KO pose in the game (she never fell), and the Lance Thrust attack animation up close.

## Summary
design 95, idle 96, ko 96, dragoon_dive_impact 94, sheet 97, portrait 95, integration 96. Every item is 90 or more.

VERDICT: ACCEPTED
