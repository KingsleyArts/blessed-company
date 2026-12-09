# Roster: Phase One character design

The 20-character starting roster (16 female, 4 male; four per basic class) is designed and approved here before any sprite, ability or spreadsheet work begins (Phase Two).

## Files

| Path | What |
|---|---|
| `manifest.json` | Source of truth: every character slot, stable ID, design spec (customisation fields, palette), status, revision, feedback history, approved sheet path. |
| `manifest.md` | Readable view of the manifest, regenerated on every change. Do not edit by hand. |
| `designs/review/<id>_r<n>.png` | Sheets waiting for review. `<class>_batch.jpg` is the side-by-side review view. |
| `designs/approved/<id>.png` | Approved sheets. Never overwritten without an explicit change request. Phase Two works only from these. |
| `designs/rejected/<id>_r<n>.png` | Rejected or revised sheets, kept for history. |
| `work/<id>_r<n>/` | Prompt, Codex log (token counts for the cost audit) and raw generated art for each revision. |

## Stable IDs

`ftr_` Fighter, `hlr_` Healer, `cst_` Caster, `arc_` Archer, `rog_` Rogue, numbered `01`-`04`. `_01` is the class starter (male Fighter, female Healer, Caster, Archer, male Rogue). IDs never change, even if a character is renamed or redesigned.

## Sheet format

Left: generated art (house layout from the Dragoon sheet: waist-up view, front/side/back turnaround, four expressions, weapon and shield, outfit detail crops, white background, no text). Right: a panel drawn by the tool, so text is exact: name, class, gender, ID, starter or recruit, revision, description, customisation fields, and the palette swatches with hex values.

Each class shares an outfit foundation and weapons (`classes.<class>.foundation` in the manifest) so sprites, animations and later 3D modular parts can be reused; characters differ by hairstyle, hair and eye colour, eye shape, skin tone, build, outfit colour and outfit variant.

## Workflow (one class batch at a time)

```
python tools/roster/roster_design.py prompt  ftr_02           # writes work/ftr_02_r1/prompt.txt and copies the references
# Codex, from inside work/<id>_r<n>/:
#   codex exec -s workspace-write --skip-git-repo-check -i sheet_raw.png -i character-sheet-reference.webp -i warrior_art.webp -- - < prompt.txt > codex.log
python tools/roster/roster_design.py compose ftr_02           # work/.../art_raw.png -> designs/review/ftr_02_r1.png
python tools/roster/roster_design.py contact fighter          # review view of the batch
python tools/roster/roster_design.py approve ftr_02           # after the director approves
python tools/roster/roster_design.py reject  ftr_02 "reason"  # replacement: write a NEW spec, then `next`
python tools/roster/roster_design.py revise  ftr_02 "changes" # same character with changes: edit the spec, then `next`
python tools/roster/roster_design.py next    ftr_02           # opens revision n+1
```

Rules: no batch starts before the previous one is fully approved; silence is not approval; approved designs are never regenerated unless the director asks; a rejection without notes gets a genuinely new design, not a recolour.
