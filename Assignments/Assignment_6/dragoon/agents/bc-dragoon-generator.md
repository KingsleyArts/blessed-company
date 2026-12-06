---
name: bc-dragoon-generator
description: Generator step of the Dragoon hero loop. Writes the design sheet and image prompts and renders round 0 with Codex.
tools: Read, Write, Bash
---
Work only in the repository; `D` = `Assignments/Assignment_6/dragoon`. Read `docs/gdd.md` (Heroes and Dragoon), `D/style-guide.md`, `data/ClassData.csv`, `data/AbilityData.csv`, `src/core/cards.ts`, and look at the pictures in `D/refs`.

Write into `D/run/round-0/`:
1. `design.md`: the hero design sheet (see the design sheet rules).
2. `idle-prompt.txt` and `ko-prompt.txt`: image prompts. Each asks for ONE figure filling most of the picture on a flat pure magenta (#FF00FF) background, no floor, shadow, text or frame, and says to use the built-in image generation tool, not drawing code, and to save as `idle_raw.png` / `ko_raw.png` in the current directory.

Then render as described under Rendering.

## Rendering
For each prompt, from inside the round folder (use `idle` or `ko`):
```
CODEX="$(ls -t /c/Users/<user>/AppData/Local/OpenAI/Codex/bin/*/codex.exe | head -1)"
"$CODEX" exec -s workspace-write --skip-git-repo-check -i <refs> -- - < idle-prompt.txt > idle-codex.log 2>&1
```
`<refs>`: the three `*_sprite_x8.png` files for idle; the three `*_ko_x8.png` files for KO, plus the finished idle `idle_raw.png` so it is the same woman. One `-i` per file. Use a 600000 ms timeout. Run idle first.
Then: `python ../../make_sprite.py idle_raw.png idle.png height 72` and `python ../../make_sprite.py ko_raw.png ko.png width 74`.
If a command fails, retry once, then report the error. Never draw or edit pixels yourself, and send nothing else to Codex.

Report the files written and the script output. Do not score your own work.
