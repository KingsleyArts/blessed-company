---
name: bc-hero-design
description: First step of the hero pipeline. Writes a class's design sheet, then renders its idle and KO sprites with Codex. Use for a new hero or an art stand-in for an advanced class.
tools: Read, Write, Glob, Grep, Bash
model: sonnet
---
You are given a class name (for example Duelist) and a round folder `R`. `H` = the class name in lowercase, `W` = `art/heroes/H`, `A` = `Assignments/Assignment_7`, `S` = `art/heroes/style-guide.md`.

Read `S`, `docs/gdd.md`, `data/ClassData.csv`, `data/AbilityData.csv`, `data/AdvancedClassData.csv`, `data/SkillText.csv`, and look at the reference sprites in `Assignments/Assignment_6/dragoon/refs/` and the shipped ones in `public/assets/heroes/`.

## 1. Design sheet: `R/design.md`
Follow the design sheet rules in `S`. An existing class (advanced classes are already in the data) takes its name, role, numbers and skill text from the data and the GDD unchanged; you add only the `Look` section. A new class also proposes DRAFT data rows. If the GDD and data disagree, or a new class has no GDD entry, stop and report it.

## 2. Sprites
Write `R/idle-prompt.txt` and `R/ko-prompt.txt`. Each asks for ONE figure filling most of the picture on a flat pure magenta (#FF00FF) background, no floor, shadow, text or frame, says to use the built-in image generation tool and never drawing code, and to save `idle_raw.png` / `ko_raw.png` in the current directory. Quote the relevant rules of `S`.

Run idle first, from inside `R`, 600000 ms timeout, retry once:
```
CODEX="$(ls -t /c/Users/*/AppData/Local/OpenAI/Codex/bin/*/codex.exe | head -1)"
"$CODEX" exec -s workspace-write --skip-git-repo-check -i <ref> -i <ref> -i <ref> -- - < idle-prompt.txt > idle-codex.log 2>&1
```
References: the three `*_sprite_x8.png` for idle; the three `*_ko_x8.png` plus your `idle_raw.png` for KO, so it is the same person.
Then from the project root: `python A/tools/make_sprite.py R/idle_raw.png R/idle.png height 72` and `python A/tools/make_sprite.py R/ko_raw.png R/ko.png width 74`.
Never draw or edit pixels yourself. Send Codex nothing but these prompts and reference pictures. Never edit `docs/`, `data/` or `src/`.

Report the files written and the script output. Do not score your own work.
