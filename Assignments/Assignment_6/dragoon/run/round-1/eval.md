# Dragoon evaluation, round 1

## design
SCORE: 100
REASON: No rule broken (100 - 0).
- D1: name, role, passive (35%) and active (farthest enemy, 250%, 100%, untargetable, 10 s, 1 s leap, threat as damage, not cast with no enemy) match `docs/gdd.md`.
- D2: the ClassData row has all 21 columns and the AbilityData row all 6, with `|` lists and -1 kept. New ids are marked. The AbilityEffectData rows could not be checked against that file, which is outside my reading list. Weak point, not deducted: `DragonDive_2` stores a radius in the `Duration` column; the sheet says so openly.
- D3: HP 130 is between Assassin 80 and Barbarian 220 / Warrior 250. Defense 15 is between 0 and 25 / 40. Damage 15 x 1.0 = 15 per second (Assassin 14 x 1.4 = 19.6, Barbarian 9, Warrior 6); with a second target, 15 x 1.35 = 20.25, slightly above the Assassin. MoveSpeed 340 is between 300 and 380. Range 180 against 150 follows the GDD's "slightly longer". All marked DRAFT.
- D4: code to add is listed with file names, and nothing is claimed to work. The file names and the claims about existing code (such as `effectTargets`) were not verified.
- D5: present tense, plain, "she", "enemy attention", no exclamation marks.

## idle
SCORE: 80
REASON: 100 - 20 (W1) = 80.
- W1 broken: the GDD look is light steel-blue plate with a deep blue accent. The plate reads as mauve or lavender grey, not steel-blue: sampled plate pixels are RGB (149,127,158) and (175,151,168), where red is about equal to or above green and close to blue. By a rough hue count, only 9% of opaque pixels are blue and 73% fall in the red to red-brown range (including dark outlines). The large auburn hair dominates the figure, so at game size she reads as a red-brown hero, close to the Barbarian's long red hair, rather than the blue-accented one. The blue is confined mostly to the scarf, ribbons, tabard and gem, and leans violet. The lance, woman, light plate and calm face are correct.
- F1, F2, F4 pass: 82 x 72, transparent, 0 partly transparent pixels, tight bounding box, one connected figure.
- F3 pass: 72 px, within 57-75. It is taller than `warrior_sprite` (63), `mage_sprite` (65) and `priest_sprite` (69).
- L2 pass: head with hair and headgear, top to chin, is about 34 px of 72 px total = 47% (40-50%). The Warrior is about 29 of 63 = 46%. Hair hanging below the chin is not counted.
- L1, L4 pass: shading depth is comparable (2600 colours in 2775 pixels; Warrior 2141 in 2160), lit from above, muted.
- L3 pass: edge luminance mean 59, with 85% of edge pixels below 80. This is darker than `warrior_sprite` (mean 119).
- L5 pass: three-quarters, turned right, both boots on the bottom row.
- L6 pass: no shadow or glow.
- L7 pass: winged circlet and lance are distinct. Note: the lance crosses the body and is only moderately long (about 81 px tip to butt), less bold than the Warrior's sword.
- W5 pass.

## ko
SCORE: 70
REASON: 100 - 20 (W1) - 10 (W4) = 70. L5 not judged.
- W1 broken: same palette fault as idle. Plate is lavender grey, blue is about 7% of opaque pixels, red to red-brown about 77%.
- W4 broken: the eyes do not clearly read as closed. Hair covers much of the face, and the enlarged crop (`eval-ko-face.png`) shows only a small dark mark with no definite lid line. `warrior_ko`, `mage_ko` and `priest_ko` each show a clear closed-eye stroke. The body behind the head is also a jumble of hair, ribbon and armour pieces, where legs and torso are hard to make out; `warrior_ko` has a cleaner body and cape shape.
- F1, F2, F4 pass: 74 x 39, 0 partly transparent pixels, tight, one connected figure.
- F3 pass as a KO: 39 px, within 30-54 (Warrior KO 39, Priestess 41, Mage 43).
- L1, L3, L4, L6 pass: edge luminance mean 71, 73% below 80; no baked shadow.
- L2: not deducted; the lying head is large, as in the reference KO sprites.
- L7 pass: winged circlet and lance remain identifiable.
- W5 pass: no blood or wounds.

VERDICT: REFINE (failing: idle 80, ko 70; design passes at 100)
