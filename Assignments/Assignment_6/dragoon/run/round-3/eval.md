# Dragoon evaluation, round 3

## design
SCORE: 100
REASON: No rule from D1 to D5 found broken. 100 - 0 = 100.
- D1: Name, Melee DPS role, Piercing Reach (one enemy directly behind the target, 35%) and Dragon Dive (farthest enemy, 250% on it, 100% close by, untargetable in the air, 10 s, 1 s leap, normal threat, not cast with no enemy) match `docs/gdd.md`.
- D2: The ClassData row has all 21 columns and the AbilityData row all 6, with `|` lists and the same units. New ids are marked new. The basic attack and passive have no AbilityData row, as with FastMelee and Flanker.
- D3: HP 130 (Assassin 80, Barbarian 220, Warrior 250), Defense 15 (0, 25, 40), Damage 15 x 1.0 = 15 per second (Assassin 14 x 1.4 = 19.6), MoveSpeed 340 (300 to 380), Range 180 (melee 150, GDD asks for slightly longer). All marked DRAFT.
- D4: Nine items of code, asset and test work name the files to change, and nothing is claimed as working. Whether those files exist, and what they contain, was not checked (outside this evaluation's inputs). The AbilityEffectData columns were not checked for the same reason.
- D5: Present tense, plain, "she", "health"/"enemy attention" wording where used, no HP, threat or exclamation marks in the player-facing text. The skill entries run to two or three sentences where `cards.ts` uses short card lines; no D rule is broken by that.

## idle
SCORE: 100
REASON: No F, L or W rule found broken. 100 - 0 = 100.
- F1/F2/F4: transparent background, 0 partly transparent pixels, 3441 fully transparent and 2463 fully opaque, bounding box equals the 82x72 canvas, one connected figure.
- F3: 72 px tall, inside 57-75 (Warrior 63, Mage 65, Priestess 69). It is the tallest of the four.
- L2: total 72 px. Head with winged crown, from the crest tip (y 0) to the chin (about y 34), is about 34 px: 34/72 = 47%, inside 40-50%. The body below the chin is about 38 px. Its legs show more than on the Warrior, Mage and Priestess, so it reads a little taller and slimmer, but still chibi.
- L1: 2360 colours in 2463 opaque pixels (Warrior 2141/2160, Mage 2429/2487). Hair, plate and cloth each have several shades.
- L3: 66% of edge pixels have luminance under 60 (Warrior 31%, Mage 55%, Priestess 0%). Blue and brown tinted outline separates it well.
- L4: lit from above, accents blue and gold, not neon. Mean saturation 0.45 against 0.37-0.40 for the three references. The royal blue ribbons are cooler and stronger than anything on them, but this is the GDD's deep blue accent.
- L5/L6: three-quarters turned right, both boots on the bottom row (y 71), no shadow or glow.
- L7/W1: winged crown, blonde braid and a long diagonal lance with a broad head give a distinct silhouette, unlike the Warrior's sword. Calm face, woman, steel-blue breastplate, deep blue accent, light armour. Sleeves and leggings are dark navy, so the "light steel-blue" shows mainly on the breastplate, crown and lance head.
- W5: nothing modern or branded.

## ko
SCORE: 90
REASON: 100 - 10 (W4) = 90.
- W4 (-10): lying prone, head to the right, eyes closed, same crown, braid, blue ribbon, plate and lance, no blood. This matches the Warrior, Mage and Priestess KO poses except for the weapon. The lance is a ruler-straight horizontal bar across almost the whole 74 px width, laid under the body and hands with a dark gap along most of its length. It reads as a ledge or floor line rather than a dropped weapon. The Warrior KO tucks its sword under the hand at a slight angle, so weapon and body read as one pose.
- F1/F2/F4: 0 partly transparent pixels, 1181 transparent and 1853 opaque, tight 74x41 crop, one connected component.
- F3: 41 px, inside 30-54 (Warrior 39, Mage 43, Priestess 41). L5 not judged.
- L2: total 41 px. Head with crown, crest tip (y 0) to chin (about y 30), is about 30 px: 30/41 = 73%. A lying pose compresses total height, and the three reference KO heads are similarly dominant, so no deduction.
- L1/L3/L4/L6: 1707 colours, 49% of edge pixels under luminance 60 (Warrior 34%, Mage 78%, Priestess 19%), mean saturation 0.47 against 0.36-0.41, no baked shadow. No deduction. The lance shaft is flatter in shading than the rest, and the legs and boots at the left are blocky and harder to read than the head.
- L7/W1/W5: crown and blonde hair keep the identity clear; colours match the idle sprite.

VERDICT: ACCEPTED
