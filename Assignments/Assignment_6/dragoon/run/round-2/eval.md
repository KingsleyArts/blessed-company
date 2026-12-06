# Dragoon round 2 evaluation

## design
SCORE: 88

REASON: Broken rule: D5. Arithmetic: 100 - 12 = 88.

- D5 broken: the Lance Thrust text, "A melee thrust with a longer reach than a sword.", is a noun fragment with no verb, so it is not in present tense and does not match `src/core/cards.ts`, where each text is a full sentence saying what something does (for example "Spirit Bolt also hits a second enemy ..."). It also compares reach with "a sword", while the GDD compares it with the other melee heroes, who do not all use swords. Suggested wording: "She thrusts her lance, reaching slightly farther than the other melee heroes." The Piercing Reach and Dragon Dive texts follow the voice (present tense, "she", "enemy attention", no exclamation marks).
- D1 met: Dragoon, Melee DPS, Piercing Reach 35%, Dragon Dive 250% / 100%, untargetable in the air, 10 s, 1 s leap, threat and no-enemy rules all match `docs/gdd.md`.
- D2 met: the ClassData row has all 21 columns in header order and the AbilityData row has all 6; new ids are marked.
- D3 met: HP 130 (Assassin 80, Barbarian 220, Warrior 250); Defense 15 (0, 25, 40); Damage 15 (existing 6 to 16); 1.0 attacks/s (0.7 to 1.4); Move 340 (260 to 380); Range 180 against 150 for melee, which the GDD's "slightly longer reach" supports. All marked DRAFT.
- D4 met: code to add is listed with files, and nothing is claimed to work.
- Not verified (outside the files this evaluation reads): the AbilityEffectData columns, and the statements about files other than `cards.ts`.
- Not scored: the sheet's title says "round 1" in the round-2 folder.

## idle
SCORE: 80

REASON: Broken rule: W1. Arithmetic: 100 - 20 = 80.

- W1 broken: the GDD asks for light plate, "not heavy full armour". The figure is plated from neck to feet: large rounded pauldrons, breastplate, arm plates, gauntlets, hip plates, thigh and knee plates and armoured boots, with cloth only at the scarf, ribbon and tabard. At 4x and 8x it reads as full plate, with at least as much visible armour as `warrior_sprite.png`, the tank. Only the helmet is missing. The other W1 points are met: a human woman, calm face, steel blue with deep blue accent, long lance.
- F1, F2, F4 met: 82x72 RGBA, 3214 clear pixels, 0 partly transparent, bounding box equals the canvas, one connected figure.
- F3 met: 72 px, inside 57-75. It is taller than `warrior_sprite.png` (63), `mage_sprite.png` (65) and `priest_sprite.png` (69).
- L1 met: several shades on hair, steel and cloth (2537 colours; references 2141 to 2429).
- L2 met: head with headgear runs from y=0 to the chin at about y=35, so 35 px of 72 px = 49% (hair without the circlet wing, about 33/72 = 46%). This is at the top of the 40-50% band. The separated legs look longer than the lower bodies of the Mage and Priestess, which robes cover.
- L3 met: dark navy and brown outline; mean edge luminance 56/255, with 8.5% of edge pixels above 110.
- L4, L6 met: light from above, muted blue and gold, no ground shadow or glow. The blue is more saturated than the reference accents but not neon.
- L5 met: three-quarters turned right, boots on the bottom row.
- L7 met: the winged circlet and the diagonal lance give a clear silhouette.
- W5 met.
- To fix: keep a breastplate, one shoulder plate and greaves, and replace the rest with cloth or leather.

## ko
SCORE: 70

REASON: Broken rules: W1, W4. Arithmetic: 100 - 20 - 10 = 70.

- W1 broken: the same full-plate coverage as the idle sprite; arms, back, hips and legs are all armour.
- W4 broken: the gear does not match the idle sprite. The deep blue neck scarf and the long trailing ribbon, the main blue accent when standing, are gone. A blue, gold-edged shield-like panel appears on the shoulder or back that the idle sprite does not have. The `warrior_ko.png` reference keeps its red cape. The rest of W4 is met: lying down, eyes closed, no wounds or blood.
- F1, F2, F4 met: 74x35 RGBA, 0 partly transparent pixels, cropped tight, one connected figure.
- F3 met: 35 px, inside 30-54. It is low beside `mage_ko.png`, `priest_ko.png` and `warrior_ko.png` as shown in the comparison image.
- L1, L3, L4, L6 met: shaded materials, dark outline (mean edge luminance 70/255, 15% of edge pixels above 110), no baked shadow. The dark blue legs merge into one mass with little leg shape.
- L2 met: the head stays large in the chibi style, about 26 px of the 35 px lying height, comparable in manner to the reference KO poses. The height ratio is not meaningful for a lying pose.
- L5 not judged (KO).
- L7 met: the winged circlet and the lance lying in front are readable.

VERDICT: REFINE (design 88, idle 80, ko 70)
