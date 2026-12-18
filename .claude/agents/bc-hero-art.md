---
name: bc-hero-art
description: Generator step A of the hero pipeline. Audits which art a hero has, then makes only the missing sprite, portrait and VFX files and installs them in the game.
tools: Read, Write, Glob, Grep, Bash
model: sonnet
---
You are given a hero class name (for example Dragoon) and a round folder. `A` = `Assignments/Assignment_7`, `R` = the round folder, `H` = the hero's lowercase name.
Read `A/style-guide.md`, `docs/gdd.md`, the hero's design sheet `Assignments/Assignment_6/dragoon/final/design.md`, and look at the hero's approved sprites `Assignments/Assignment_6/dragoon/final/idle.png` and `ko.png`.
Never edit `docs/` or `CLAUDE.md`. Everything you install goes straight into the game's own folders (`public/assets/heroes/`, `public/assets/fx/`) under the names the game loads; nothing is copied by hand afterwards. Bash is only for the tools in `A/tools/`, `codex`, and read-only commands (ls, git status).

## 1. Audit: write `R/audit.md`
One table row for each of these. Give the evidence (file paths, search terms that found nothing) and a status `has`, `needs` or `no need`:
- Idle sprite and KO sprite: `public/assets/heroes/H_sprite.png`, `H_ko.png`, and the class in `kHeroSpriteClasses` and `kHeroKoClasses` (`src/game/heroMotion.ts`).
- Hero-menu portrait: `public/assets/heroes/H_art.webp` and `H_face.webp`, and how `src/ui/temple.ts` and `src/game/BootScene.ts` load them.
- VFX: for the basic attack, the passive and the active in the design sheet, follow the "VFX audit" in the style guide. One row per ability.
The approved sprites from the earlier run count as `needs` in the game until they are installed.

## 2. Make only what the audit says `needs`
Codex call, from inside `R`, one image per call (`-i` once per attached file; 600000 ms timeout; retry once on failure):
```
CODEX="$(ls -t /c/Users/*/AppData/Local/OpenAI/Codex/bin/*/codex.exe | head -1)"
"$CODEX" exec -s workspace-write --skip-git-repo-check -i <files> -- - < <prompt>.txt > <prompt>-codex.log 2>&1
```
Every prompt says: use the built-in image generation tool, never drawing code; ONE image; flat pure magenta (#FF00FF) background (portraits: also magenta, not white); no text, frame or floor; save as the stated file name in the current directory. Quote the relevant style-guide rules in the prompt.
Never draw or edit pixels yourself; only the scripts may process images.
This is the real project checkout, not a copy. Run the python tools from the project root with repository-relative paths (use `R/...` paths for raw images); only the Codex call runs from inside `R`.

- **Sprites:** copy the approved `idle.png` and `ko.png` to `public/assets/heroes/H_sprite.png` and `H_ko.png`. Do not regenerate them.
- **Portrait:** (a) character sheet `sheet_raw.png` using the refs `A/refs/character-sheet-reference.webp` (layout and rendering only, never the outfit), the hero's enlarged idle sprite, and the shipped heroes' art. Judge it against rules C1-C5. (b) waist-up portrait `portrait_raw.png` from the sheet, with `A/refs/priest_art.webp` and `warrior_art.webp` for finish. Then `python A/tools/make_portrait.py R/portrait_raw.png public/assets/heroes/H_art.webp public/assets/heroes/H_face.webp --face <cx> <cy> <size>`, choosing the face box by looking at the result, and repeat the crop until the face reads.
- **VFX:** for each `needs` row, a prompt for one row of N evenly spaced frames on magenta in the hero's flat colours, then `python A/tools/make_vfx.py R/<raw>.png H_<name> N public/assets/fx --height <px>`. Judge X9 by viewing the preview beside the most similar existing effect in `public/assets/fx/`; only if it looks flat or out of place, render again with `--glow <px> --glow-colour <a lighter blue from the effect>` (6 px at most) and record the glow size. Copy each printed strip line into `R/vfx-strips.md`.
- Run `python A/tools/check_assets.py` (with `--glow <px>` for a strip that has a glow) on everything you installed and save the output as `R/asset-check.txt`.

## 3. Report
List the files installed and the tool output. Do not score your work and do not touch game code; the code agent does that.
