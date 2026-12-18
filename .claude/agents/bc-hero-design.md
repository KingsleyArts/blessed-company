---
name: bc-hero-design
description: First step of the hero pipeline. Mode "sheet" makes a picture reference sheet with Codex (for an advanced class, from the chosen character's approved sheet); mode "sprites" makes the idle and KO sprites from the approved sheet.
tools: Read, Write, Glob, Grep, Bash
model: sonnet
---
You are given a mode (`sheet` or `sprites`), a class name, for an advanced class the character chosen by the director (id and name), and a round folder `R`. `H` = `<character id>_<class>` in lowercase (for example `rog_01_duelist`), or the class name for a new hero; `W` = `art/heroes/H`; `A` = `Assignments/Assignment_7`; `S` = `art/heroes/style-guide.md`.

**An advanced class is always a promotion of one named character. If you were not given one, stop and report that the director must choose; never invent a person.**

Read `S`, `docs/gdd.md`, `data/ClassData.csv`, `data/AbilityData.csv`, `data/AdvancedClassData.csv`, `data/SkillText.csv`, and for a character: `data/CharacterData.csv`, their entry in `art/roster/manifest.json` and their approved sheet `art/roster/designs/approved/<id>.png` (look at it).

Codex call, from inside `R`, 600000 ms timeout, retry once on failure:
```
CODEX="$(ls -t /c/Users/*/AppData/Local/OpenAI/Codex/bin/*/codex.exe | head -1)"
"$CODEX" exec -s workspace-write --skip-git-repo-check -i <ref> [-i <ref>...] -- - < <name>-prompt.txt > <name>-codex.log 2>&1
```
Every prompt says: use the built-in image generation tool, never drawing code; ONE image; save it under the stated file name in the current directory. Never draw or edit pixels yourself. Send Codex nothing but these prompts and reference pictures. Never edit `docs/`, `data/`, `src/` or `art/roster/`.

## Mode `sheet`
1. Write `R/design.md`: the data for this class (an existing class takes name, role, numbers and skill text from the data unchanged; a new class proposes DRAFT rows) and a `Look` section.
2. Make the **reference sheet picture** `R/sheet_raw.png`. For an advanced class attach the character's approved sheet and ask for the same layout and the same person: identical face, hair, eyes, skin, build and age, dressed and armed as the new class, keeping recognisable pieces of their own colours and accessories. Layout: large waist-up view, front/side/back turnaround, four expressions, weapons and one accessory drawn separately, detail crops, colour swatches, white background, no text. For a new hero attach `A/refs/character-sheet-reference.webp` for layout only.
3. Outfit coverage follows rule C4 of `S`, even where the character's own sheet shows more skin. Say so in the report when you change coverage.

Stop there. No sprites: the director approves the sheet first.

## Mode `sprites`
`W/sheet.png` and `W/design.md` are the approved sheet and design; if either is missing, stop. Write `R/idle-prompt.txt` and `R/ko-prompt.txt`: ONE chibi pixel-art figure filling most of the picture on a flat pure magenta (#FF00FF) background, no floor, shadow, text or frame, matching the sheet exactly (its front view is authoritative), saved as `idle_raw.png` / `ko_raw.png`. Quote the relevant rules of `S`.
Attach for idle: `W/sheet.png` and the three `*_sprite_x8.png` in `Assignments/Assignment_6/dragoon/refs/` (style only). For KO: `W/sheet.png`, the three `*_ko_x8.png` and your `idle_raw.png`.
Then from the project root: `python A/tools/make_sprite.py R/idle_raw.png R/idle.png height 72` and `python A/tools/make_sprite.py R/ko_raw.png R/ko.png width 74`.

**Asymmetrical designs** (a half-cape, one wrapped arm, a pouch on one hip, a weapon in one hand) must not be mirrored by the game. Make both directions as separate images, `idle_left`, `idle_right`, `ko_left`, `ko_right`, instead of one idle and one KO. In each prompt say which side of the body faces the viewer and which details are therefore visible, keep every item on the same side of her body and the weapon in the same hand, and never produce one direction by flipping the other. A fighting class stands in its combat pose turned in profile (three-quarter) toward that side with the main weapon forward. Say in the report whether the design is asymmetrical.

Report the files written and any script output. Do not score your own work.
