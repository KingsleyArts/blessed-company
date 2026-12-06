# Dragoon evaluation, round 0

## design
SCORE: 88
REASON: Broken: D4. 100 - 12 = 88.
- D1 ok: name, role (Melee DPS / MeleeDPS), Piercing Reach (one enemy directly behind, 35%), Dragon Dive (farthest enemy, 250% on it, 100% close by, untargetable in the air, 10 s) match docs/gdd.md; 1 s leap, threat rule and no cast without an enemy also match.
- D2 ok: the ClassData row has 21 fields for 21 header columns; the AbilityData row has the 6 columns; list and number formats match; new ids are marked.
- D3 ok: HP 130 (Assassin 80, tanks 220 and 250), Defense 15 (0, 25, 40), damage 15 x 1.0 = 15/s (Assassin 14 x 1.4 = 19.6; Warrior 6, Barbarian 9), MoveSpeed 340 (300 to 380), AttackRange 180 (melee 150). All marked DRAFT.
- D4 broken: the code list misses work the proposed effect rows need in src/core/combatSim.ts effectTargets.
  (a) DragonDive_2 uses the existing selector AreaAroundTarget with "Duration column = radius" 200. The current code for that selector ignores Duration (it uses cfg.areaRadius) and centres on u.target (the auto-attack target, or the closest enemy if that one is out of range), not on the dive's landing target. The sheet only says to exclude the primary enemy; it does not list reading the radius or re-centring, so the row would not do what its note says.
  (b) Selectors reached after the generic reach filter only see enemies within Range x abilityReachMult. The sheet asks for a new FarthestEnemy selector but does not say it must bypass that filter. This is part of the same D4 deduction.
- D5 ok: present tense, plain, "health", "enemy attention", "she", no exclamation marks.
To fix: add to "Code to add" that AreaAroundTarget (or a new selector) must centre on the dive target and use the row's radius of 200 without changing other users of the selector (Fireball_1), and that FarthestEnemy is not limited by AttackRange.

## idle
SCORE: 100
REASON: No rule broken (100 - 0). Compared with warrior_sprite, mage_sprite and priest_sprite.
- F1/F2: 82 x 72 RGBA; 3129 fully transparent, 2775 opaque, 0 partial pixels. No scenery or floor. F3: 72 px, in 57-75 (Warrior 63, Mage 65, Priest 69). F4: bounding box is the whole canvas; one connected component.
- L1: several shades on hair, plate, cloth and gold; detail density is level with the references.
- L2: head with hair and circlet runs from y=0 to the chin at about y=33, so head 34 px of 72 px total = 47%, in 40-50%. Small hands and feet.
- L3: 79% of edge pixels have luminance under 70 (mean 59); tinted dark outline (Mage 58%, Warrior 34%). L4: top light, muted, blue and gold accents.
- L5: three-quarters, turned right; both feet reach the bottom row (x 26-34 and 42-51). L6: no shadow or glow.
- L7: winged circlet and a long diagonal lance spanning nearly the full 82 px; distinct from the Warrior's broad sword.
- W1/W5: calm-faced woman, light plate, long lance, not heavy armour.
- Minor, not deducted: the accent averages RGB 72,59,119 (hue about 254), an indigo slightly toward violet; the plate is a lavender-tinted steel. Both still read as blue beside the Mage's purple. The lance head is broad and could be read as a spear. Two edge pixels have a magenta tint.

## ko
SCORE: 100
REASON: No rule broken (100 - 0). Compared with warrior_ko, mage_ko and priest_ko. L5 not judged.
- F1/F2: 74 x 39 RGBA; 1145 transparent, 1741 opaque, 0 partial. F3 (as KO): 39 px, in 30-54 (Warrior 39, Priest 41, Mage 43). F4: cropped tight, one connected component.
- L1/L3/L4: shading matches the idle and references; 62% of edge pixels under luminance 70 (mean 71; refs 23% to 84%).
- L2: head with circlet spans about y=0 to the chin at y=30, so about 30 px of 39 px total height (77%). This is a lying pose, so the 40-50% standing ratio does not apply; the head dominates in the same way as the three reference KOs.
- L6: no shadow. L7: winged circlet and the lance laid in front give a distinct silhouette.
- W4/W1/W5: lying down, eyes closed, same hair, circlet, steel-blue plate, blue cloth and lance; no blood.
- Minor, not deducted: the torso and legs are busier and harder to read than in warrior_ko; the lance shaft looks redder and plainer than a gold-brown idle shaft.

VERDICT: REFINE (failing: design)
