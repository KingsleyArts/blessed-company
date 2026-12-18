# Blessed Company hero art style guide (any hero or advanced class)

Generalised from `Assignments/Assignment_7/style-guide.md`. `H` is the class being made; its approved design sheet is `art/heroes/H/design.md`.

For a new hero that must sit beside the ones in the game. Part 1 covers sprites, part 2 VFX, part 3 character design and portraits, part 4 the written design, part 5 integration.
Sources: the shipped sprites in `public/assets/heroes/` and `public/assets/enemies/` (measured and viewed), `reports/assets/sprite_reference.webp` (the style target for characters; its UI and names are not used), `reports/assets/register.md`, `docs/gdd.md`, `src/game/BootScene.ts`.

## Part 1: Pixel sprites

### Reference images
Every generation gets at least two shipped sprites of the same kind attached (hero for a hero, goblin for an enemy). Where words and the references disagree, the references win.

### Format (checked by script on the finished sprite)
| Id | Rule |
|---|---|
| F1 | PNG with a transparent background. No scenery, frame, text, UI or floor. |
| F2 | Hard pixel edges: every pixel is fully opaque or fully transparent. No blur or smooth gradient edge. |
| F3 | Height by kind: hero 57-75 px, regular goblin 75-91 px, Goblin Champion about 128 px, KO pose 30-54 px. |
| F4 | Cropped tight to the figure. One figure per file. |

The game draws these with nearest-neighbour filtering, so the pixels stay square on screen.
A generator returns a large picture. It must be asked for a flat, single-colour background, then have that removed and be reduced to game size with hard pixels before scoring.

### Look (judged by eye at 4x, beside the references)
| Id | Rule |
|---|---|
| L1 | Detailed pixel art with several shades per material. Not flat vector, not a smooth painting, not a very low-colour 8-bit style. |
| L2 | Chibi proportions: the head with hair or headgear is about 40-50% of the height; short body and limbs, small feet and hands. |
| L3 | A dark outline, tinted toward the neighbouring colour, separates the figure from a dark cave floor. |
| L4 | Soft light from above; darker undersides. Muted, warm colours with one or two accent colours. No neon. |
| L5 | Standing pose seen from the front or three-quarters, turned slightly to the right, feet on one baseline. An asymmetrical design has a separate left-facing and right-facing sprite, each in its combat pose with the main weapon forward; neither is a mirror of the other. |
| L6 | No baked ground shadow or glow (spirits are the exception). |
| L7 | Readable at game size: the weapon or role object and the headgear or hair make a distinct silhouette. |

### Who is who
| Id | Rule |
|---|---|
| W1 | Heroes are human, calm-faced, in tidy fantasy gear. Each keeps its colours: Warrior silver-white hair, steel armour, red cape, long sword. Barbarian long red hair, brown leather and fur, great axe. Assassin white hair, brown skin, dark leather, teal scarf, two daggers. Mage lilac hair, large purple hat, purple robe. Priestess white and gold hood, sun halo, brown skin, dark hair. Summoner green hair with flowers, white and green dress. Any other class takes its look and colours from the `Look` section of its design sheet, distinct from every class above. |
| W2 | Enemies are goblins: olive-green skin, long pointed ears, yellow eyes, open snarling mouths, crude brown leather, wood, bone and spiked iron. Archer blue hood and bow. Brute red crest, shoulder plate, banded club. Shaman horned skull headdress and red feathers. Goblin Champion the largest, skull pauldron, red banners, great axe. |
| W3 | Spirits are mint-green foxes with flame-like tails; the Greater Spirit is larger, with a gold ring. |
| W4 | KO pose: lying down, same colours and gear. Heroes have eyes closed; goblins may have tongues out or crossed eyes. No blood or wounds. For heroes, match the Warrior, Mage and Priestess KO sprites (added Dec 5, 2026). |
| W5 | Nothing modern or science fiction, no real brands, teen-appropriate. |

### Sprite scoring
Every sprite starts at 100. Subtract once per rule broken, and give the reason.
- L1, L2, W1, W2, W3: 20 each (it would not read as Blessed Company)
- F1, F2, F3, L3, L5, L7: 12 each
- F4, L4, L6, W4, W5: 10 each

A sprite is **accepted** at 90 or more. The reason names what was compared against which reference.

### Known differences in the shipped art
- The Assassin, Barbarian and Summoner sprites and KO poses, the enemy KO poses, the Champion and the spirits have some partly transparent pixels, against F2. New sprites follow F2.
- `register.md` marks the Assassin and Barbarian sprites as stand-ins, and they are thinner and more detailed than the Warrior, Mage and Priestess. Prefer those three as hero references.

## Part 2: VFX (ability effects)
VFX are short effects played by the game for an ability: horizontal strips of equal frames, loaded like `kExecuteStrips` in `src/game/executeFxAssets.ts`. They are made on flat magenta (#FF00FF) and finished by `tools/make_vfx.py`.

The default is hard and flat. A soft glow is allowed only under the "Glow" rule below.

| Id | Rule | Points |
|---|---|---|
| X1 | Full alpha clipping: every pixel of the effect itself is fully opaque or fully transparent. The only partly transparent pixels allowed are glow pixels (rule X10). | 20 |
| X2 | Hard edges: the outline is crisp, with no blur, feathering, soft shadow or gradient on the effect itself. | 20 |
| X3 | Solid colours only: every area of the effect is one flat colour, at most 8 colours per strip including the outline, no dithering, no texture noise. The glow adds one colour. | 20 |
| X4 | No haze, smoke, dust, mist or sparks. Nothing but an allowed glow extends past the outline. | 20 |
| X5 | Colours come from the hero: the colours named in the design sheet, a white highlight, with one dark outline colour. A glow uses the effect's lightest colour or a lighter blue. | 12 |
| X6 | Equal frame cells, 3-12 frames, effect centred on the same point in every frame so playback does not jitter. | 12 |
| X7 | Reads at game size: no larger than 2x the hero sprite height; the shape changes clearly from frame to frame. | 12 |
| X8 | Fits the ability: it appears where the GDD says the ability acts (at the target, the landing spot or the line of the thrust), and shows nothing the ability does not do. | 12 |
| X9 | Looks like it belongs with the existing effects: put the preview beside the effect already in the game with the most similar job (for example `execute_slash.png` or `taunt_mark.png`) and compare weight, size and finish. | 12 |
| X10 | Glow: a soft glow is allowed only when X9 fails without it. It is a halo of at most 6 px outside the outline, one colour, never inside the outline, never crossing into the next frame, never smoke or haze. The effect itself stays solid and hard-edged. A glow added when X9 already passes is a violation. | 12 |

### Glow
1. Make the effect without glow first and judge X9 on the preview.
2. If it looks flat or out of place beside the existing effects, render again with `make_vfx.py ... --glow <px>` (6 at most) and judge it again.
3. Evaluators check glow with `check_assets.py --glow <px>`: the count of partly transparent pixels beyond the glow must be 0.

### VFX audit (every run, before drawing anything)
For each ability and the basic attack in the design sheet, search `src/game/executeFxAssets.ts`, `src/game/BootScene.ts`, `src/game/unitView.ts` and `public/assets/fx/` for an effect tied to that ability, and write down one of: `has VFX` (file and the code that plays it), `needs VFX` (what it must show), or `no VFX needed` (a reason). Only the `needs VFX` rows are drawn. Drawing an effect that already exists, or skipping a missing one, breaks X8. For each row that needs an effect, note which existing effect it will be compared with (X9).

## Part 3: Character design and portraits
The character sheet is a design aid kept with the run. It is not shipped. The shipped files are the portrait `<class>_art.webp` and the face `<class>_face.webp`, which the Heroes screen shows (`src/ui/temple.ts`, `src/game/hud.ts`).

### Character sheet (reference: `refs/character-sheet-reference.webp`)
Copy its layout and rendering, not its outfit.
| Id | Rule | Points |
|---|---|---|
| C1 | Layout: a large waist-up view on the left; full-body turnaround (front, side, back) in a row; four face expressions; 6-8 colour swatches; the weapon and one accessory drawn separately; a few detail crops. White background. | 12 |
| C2 | Rendering: clean anime cel shading, thin dark line, soft two-tone shadows, gold trim details. | 20 |
| C3 | The same person in every view, matching the approved sprite and the design sheet Look section. | 20 |
| C4 | Teen-appropriate (game rule): clothing and armour cover chest and midriff; no exposed cleavage, no exaggerated anatomy, no revealing cut-outs. The reference sheet's outfit is not copied. | 20 |
| C5 | Gear and weapon as in the design sheet. | 12 |

### Portrait (the art and face files)
| Id | Rule | Points |
|---|---|---|
| P1 | Anime style matching the character sheet and the shipped heroes' `_art.webp` files in `refs/`: the same line weight, cel shading and finish. | 20 |
| P2 | Waist up: from the top of the head (headgear included) to the belt line. Nothing cut through the face, and no legs. Hands and the weapon may be partly in view. | 20 |
| P3 | Same person as the sprite and the character sheet (C3). | 20 |
| P4 | `_art.webp`: 1024 px tall, 450-620 px wide, transparent background, no magenta fringe, frame or text. A soft anti-aliased edge is fine here. | 12 |
| P5 | `_face.webp`: 256x256, opaque, head and shoulders, eyes in the upper half, crown and chin not cut off. | 12 |
| P6 | Teen-appropriate (C4). | 20 |
| P7 | Facing: three-quarter or front, looking toward the viewer or slightly right, like the other heroes. | 10 |

### Portrait audit (every run)
Check `public/assets/heroes/<class>_art.webp` and `<class>_face.webp`, and that `src/ui/temple.ts` and `src/game/BootScene.ts` can load them for this class. If either file is missing, make the character sheet, then the portrait from it. If both exist, reuse them and do not generate.

## Part 4: Design sheet rules

| Id | Rule | Points |
|---|---|---|
| D1 | Name, role, passive and active match `docs/gdd.md` exactly, including every number. | 20 |
| D2 | Has every column of `data/ClassData.csv` and `data/AbilityData.csv` needed for this hero, in the same units and formats. New ids are marked as new. | 20 |
| D3 | An existing class quotes its data rows unchanged. A new class has values within the range of the existing heroes for its role, all marked DRAFT. | 20 |
| D4 | Lists what code must be added for mechanics the game does not have yet, naming existing files to change. | 12 |
| D5 | Player-facing skill text matches `src/core/cards.ts` voice: present tense, plain, "health" not HP, no threat or Taunt, "Essence" never "card", no exclamation marks. The design sheet also has a `Look` section: body, hair, outfit, weapon and 4-6 colours. | 12 |

## Part 5: Integration rules (the hero works in the game)
Judged by running commands, not by reading the report.
| Id | Rule | Points |
|---|---|---|
| I1 | The hero is in every list that makes a class exist and be selectable (`kAllHeroes`, `kHeroOrder`, `kHeroSpriteClasses`, `kHeroKoClasses`, label and colour tables) and is locked or unlocked as the design sheet says. | 20 |
| I2 | The data rows in `data/*.csv` match the design sheet, and `npm run data` generates without error. | 20 |
| I3 | Every mechanic in the class's design sheet works as written, shown by Vitest tests that pass. An art-only stand-in changes no rules. | 20 |
| I4 | Sprite, KO, face, art and each VFX strip are loaded and played at the right moment in `BootScene.ts`, `unitView.ts` or the existing fx code, using the files as the tools wrote them (no hand edits to the images). | 20 |
| I5 | `npm test`, `npm run lint` and `npm run build` all pass when the evaluator runs them. A change to an existing test is allowed only where it counts or lists heroes, and each is listed. | 20 |
| I6 | `npm run fight` with the class in the party runs, and its log shows the basic attack, passive and active. | 12 |
| I7 | `src/core/` has no Phaser import, `docs/` and `.claude/` are not edited by the build, and nothing is hard-coded that belongs in a CSV. | 12 |
| I8 | `manual-steps.md` lists every step a person still has to do. Anything not listed must work without one. | 10 |
| I9 | In the running game (`blessed-dev`): the class is shown where the game shows it, with its face and large art, can be added to the party, and a fight shows the attack and the active with their effects, with no console errors. | 20 |
The files go straight into the game's own folders; nothing is copied or renamed by hand afterwards.

## Scoring
Every item starts at 100. Subtract once per rule broken, and give the reason. Items: `design` (D), `idle` and `ko` (Part 1), each VFX strip (X), `sheet` (C), `portrait` (P, both files), `integration` (I). A sprite or VFX item has its own score. Accepted at 90 or more. The set is accepted when every item is.
