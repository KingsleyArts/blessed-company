# Blessed Company pixel sprite style guide

For new 2D sprites that must sit beside the ones in the game.
Sources: the shipped sprites in `public/assets/heroes/` and `public/assets/enemies/` (measured and viewed), `reports/assets/sprite_reference.webp` (the style target for characters; its UI and names are not used), `reports/assets/register.md`, `docs/gdd.md`, `src/game/BootScene.ts`.

## Reference images
Every generation gets at least two shipped sprites of the same kind attached (hero for a hero, goblin for an enemy). Where words and the references disagree, the references win.

## Format (checked by script on the finished sprite)
| Id | Rule |
|---|---|
| F1 | PNG with a transparent background. No scenery, frame, text, UI or floor. |
| F2 | Hard pixel edges: every pixel is fully opaque or fully transparent. No blur or smooth gradient edge. |
| F3 | Height by kind: hero 57-75 px, regular goblin 75-91 px, Goblin Champion about 128 px, KO pose 30-54 px. |
| F4 | Cropped tight to the figure. One figure per file. |

The game draws these with nearest-neighbour filtering, so the pixels stay square on screen.
A generator returns a large picture. It must be asked for a flat, single-colour background, then have that removed and be reduced to game size with hard pixels before scoring.

## Look (judged by eye at 4x, beside the references)
| Id | Rule |
|---|---|
| L1 | Detailed pixel art with several shades per material. Not flat vector, not a smooth painting, not a very low-colour 8-bit style. |
| L2 | Chibi proportions: the head with hair or headgear is about 40-50% of the height; short body and limbs, small feet and hands. |
| L3 | A dark outline, tinted toward the neighbouring colour, separates the figure from a dark cave floor. |
| L4 | Soft light from above; darker undersides. Muted, warm colours with one or two accent colours. No neon. |
| L5 | Standing pose seen from the front or three-quarters, turned slightly to the right, feet on one baseline. |
| L6 | No baked ground shadow or glow (spirits are the exception). |
| L7 | Readable at game size: the weapon or role object and the headgear or hair make a distinct silhouette. |

## Who is who
| Id | Rule |
|---|---|
| W1 | Heroes are human, calm-faced, in tidy fantasy gear. Each keeps its colours: Warrior silver-white hair, steel armour, red cape, long sword. Barbarian long red hair, brown leather and fur, great axe. Assassin white hair, brown skin, dark leather, teal scarf, two daggers. Mage lilac hair, large purple hat, purple robe. Priestess white and gold hood, sun halo, brown skin, dark hair. Summoner green hair with flowers, white and green dress. Dragoon (GDD): a woman in light steel-blue plate with a deep blue accent, holding a long lance; not heavy full armour. |
| W2 | Enemies are goblins: olive-green skin, long pointed ears, yellow eyes, open snarling mouths, crude brown leather, wood, bone and spiked iron. Archer blue hood and bow. Brute red crest, shoulder plate, banded club. Shaman horned skull headdress and red feathers. Goblin Champion the largest, skull pauldron, red banners, great axe. |
| W3 | Spirits are mint-green foxes with flame-like tails; the Greater Spirit is larger, with a gold ring. |
| W4 | KO pose: lying down, same colours and gear. Heroes have eyes closed; goblins may have tongues out or crossed eyes. No blood or wounds. For heroes, match the Warrior, Mage and Priestess KO sprites (added Dec 5, 2026). |
| W5 | Nothing modern or science fiction, no real brands, teen-appropriate. |

## Scoring (never pass/fail alone)
Every sprite starts at 100. Subtract once per rule broken, and give the reason.
- L1, L2, W1, W2, W3: 20 each (it would not read as Blessed Company)
- F1, F2, F3, L3, L5, L7: 12 each
- F4, L4, L6, W4, W5: 10 each

A sprite is **accepted** at 90 or more. The reason names what was compared against which reference.

## Known differences in the shipped art
- The Assassin, Barbarian and Summoner sprites and KO poses, the enemy KO poses, the Champion and the spirits have some partly transparent pixels, against F2. New sprites follow F2.
- `register.md` marks the Assassin and Barbarian sprites as stand-ins, and they are thinner and more detailed than the Warrior, Mage and Priestess. Prefer those three as hero references.

## Design sheet rules (for the written hero design)
| Id | Rule | Points |
|---|---|---|
| D1 | Name, role, passive and active match `docs/gdd.md` exactly, including every number. | 20 |
| D2 | Has every column of `data/ClassData.csv` and `data/AbilityData.csv` needed for this hero, in the same units and formats. New ids are marked as new. | 20 |
| D3 | Base values sit within the range of the existing heroes and suit a melee DPS in light plate: tougher than the Assassin, weaker than the tanks. All marked DRAFT. | 20 |
| D4 | Lists what code must be added for mechanics the game does not have yet, naming existing files to change. Nothing claimed as already working. | 12 |
| D5 | Player-facing skill text matches `src/core/cards.ts` voice: present tense, plain, "health" not HP, "enemy attention" not threat, pronoun "she", no exclamation marks. | 12 |
Same scoring: start at 100, subtract once per broken rule, give reasons, accepted at 90 or more.
