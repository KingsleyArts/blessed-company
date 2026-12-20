# Asset register (DRAFT, Nov 18)

CLAUDE.md: third-party assets are recorded here with their source and licence; AI tools are not sourced assets but are still listed.
Rows marked **DIRECTOR TO FILL** are facts only you know; nothing below was guessed.

| Asset | Where in the repo | Source / author | Licence (as shipped with the asset) | Used in the build? | Notes |
|---|---|---|---|---|---|
| Goblin grunt sprite sheet (18 frames: hurt, walk, attack, idle, dead, left and right) | `Assets/Sprites/goblin_grunt.png`; sliced frames `Assets/Sprites/goblin_grunt/`; imported `Content/Art/Goblin/` | **DIRECTOR TO FILL** (who drew or generated it, and with which tool) | **DIRECTOR TO FILL** | Yes (Goblin Grunt enemy) | The slicing and import scripts are ours: `scripts/slice_goblin_sheet.py`, `scripts/import_goblin_sprites.py`. If any AI image tool made the sheet, list the tool and date here. |
| Fantasy Quest and Dungeon Music Pack (Cinnamon Shops): "Into the Depths", "No Turning Back" in use | `Assets/Fantasy Quest & Dungeon Music Pack/`; imported `Content/Audio/Music/` | Cinnamon Shops | Pack `License.txt`: commercial and non-commercial use in games allowed; modifying allowed; no reselling or redistributing the raw files; attribution optional but appreciated ("Music by Cinnamon Shops") | Yes (two loops) | Put the credit line in the game's credits and the submission text. The raw `.wav` files must not ship as loose files. |
| Low Poly Dungeon Asset Pack v1.3 (Miguel Lobo) | `Assets/Low Poly Dungeon Pack/` | Miguel Lobo, mlobo.itch.io (bought) | Pack `Info.txt`: personal and commercial use; no reselling or redistributing the pack; credit appreciated | **No, not imported yet** | Candidate for the goblin cave rooms (Environment, Props, Textures). Record here when imported. |
| Unreal Engine basic shapes (plane, cube, sphere) and `BasicShapeMaterial` | engine content (`/Engine/BasicShapes/`) | Epic Games | Unreal Engine EULA | Yes (room floors and walls, placeholder units) | |
| Paper2D plugin (flipbook sprites) | engine plugin | Epic Games | Unreal Engine EULA | Yes | Enabled in the `.uproject`. |

## AI tools used on the project

| Tool | Used for | Notes |
|---|---|---|
| Claude (Anthropic): Claude Code | code, tests, build and import scripts, review reports, design drafts | Agent and MCP configuration is pre-jam material and is declared, not hidden (CLAUDE.md). |
| OpenAI Codex CLI (built-in image generation, ChatGPT plan) | the 20 roster character design sheets (Phase One), their idle and KO sprites and portraits, and the five shared basic-class VFX strips (Phase Two, Dec 9) | Every sprite and portrait is made from the director-approved sheet in `art/roster/work/`; prompts, raw images and logs are kept in `art/roster/assets/<id>/`. Finished by the repo's own tools (`tools/roster/roster_assets.py`, `tools/roster/roster_vfx.py`, `Assignments/Assignment_7/tools/`). Listed per file in the Asset Registry sheet of `art/roster/roster.xlsx`. |
| OpenAI Codex CLI (built-in image generation, ChatGPT plan) | Nadira's Duelist look (Dec 18): reference sheet, left and right idle and KO sprites, portrait and face, Parry and Challenge effect strips (`rog_01_duelist*` in `public/assets/`) | Made from the director-approved `art/heroes/rog_01_duelist/sheet.png`; prompts, raw images and logs in `art/heroes/rog_01_duelist/run/`. |
| **DIRECTOR TO FILL** | any image, audio or text tool used for the sprite sheet, music, names or store text | |

## Phaser build (Nov 19)

Nothing licensed is committed to this repo. `npm run assets` (`scripts/copy-assets.ts`) copies from the Unreal reference repo into the gitignored
`public/assets/vendor/`, and the game runs without it (cube goblins, no music).

| Asset | Copied to | How | Notes |
|---|---|---|---|
| Goblin grunt frames (18 PNGs) | `public/assets/vendor/goblin_grunt/` | copied as-is | Source and licence still **DIRECTOR TO FILL** (row above). |
| "Into the Depths", "No Turning Back" | `public/assets/vendor/music/*.wav` | converted by the script: mono, 22.05 kHz, 16-bit (about 7 MB each, down from 27-28 MB) | A modified copy, which the pack licence allows. A dev server or a static build serves these files to the browser, so for a public build check that this does not count as redistributing the raw files. MP3/OGG would be smaller still; no encoder is installed, and adding one as a dependency was not done. |

### Committed in this repo

| Asset | Where | Source / author | Licence | Used in the build? | Notes |
|---|---|---|---|---|---|
| Temple background (temple interior with the goddess statue and a seated priestess) | `public/assets/ui/temple_bg.webp` (1672×941, 434 KB) | Supplied by the director on Nov 19. Who made it and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Yes (Temple screen background) | Committed because the director supplied it for the game. If an AI image tool made it, list the tool in the AI tools table. |
| Title screen art (title, "Divine Staffing Agency" subtitle, New Game / Continue / Settings / Quit painted in) | `public/assets/ui/title_bg.webp` (1671×941, 339 KB) | Supplied by the director on Nov 19. Who made it and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Yes (title screen; invisible tap areas over the painted buttons) | The button labels are part of the image, so changing a label means new art. If an AI image tool made it, list the tool in the AI tools table. |
| Dungeon enemy sprites (25: Infested Forest, Forgotten Crypt, Arcane Ruins, Dragon's Sanctum, Sunken Temple) | `art/enemies/lineups/*.webp`; cut to `public/assets/enemies/*_sprite.png` | Supplied by the director on Dec 20. Who made them and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Yes (dungeon enemies) | Cut and scaled by `art/enemies/slice_lineups.py`; no other edits. |
| Hero character sheets: Warrior, Mage, Priestess, Assassin, Barbarian, Summoner (turnaround, faces, weapons, details) | `reports/assets/heroes/<class>_sheet.webp` (1536×1024 each) | Supplied by the director on Nov 19. Who made them and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Source only | The originals the hero art below is cut from; kept for the pixel sprites still to come. |
| Hero portraits and large illustrations (6 heroes) | `public/assets/heroes/<class>_face.webp` (256×256), `<class>_art.webp` (the sheet's large left illustration, white background removed, about 480–600×1024) | Cut by the orchestrator from the director's character sheets (Nov 19–20) | Same as the sheets: **DIRECTOR TO FILL** | Yes (Temple Heroes screen: portrait grid, large hero frame) | The only edits are crops, a resize and background removal. |
| Party chibi pixel sprites | `public/assets/heroes/<class>_sprite.png` (about 72 px tall) | Warrior, Mage, Priestess, Summoner: cut from the director's sprite reference (`reports/assets/sprite_reference.webp`), background removed, reduced to 72 px and drawn with hard pixels. Assassin and Barbarian: **stand-ins** reduced from their sheet turnarounds, because the reference has no chibi for them | Same as the sources: **DIRECTOR TO FILL** | Yes (Heroes screen party slots) | Replace them with drawn sprites when they exist. The reference's fourth chibi (pale, white hair, dark armour) doesn't match the Assassin sheet, so it isn't used. |
| Knocked-out sprites: Warrior, Mage, Priestess | `public/assets/heroes/{warrior,mage,priest}_ko.png` | Supplied by the director on Dec 5. Who made them and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Yes (combat, when a hero is knocked out) | Cut from one image, reduced to 12% with hard edges. |
| Enemy sprite sheet: Archer, Brute, Shaman | `reports/assets/enemies/enemy_sheet.webp` (2172×724) | Supplied by the director on Nov 20. Who made it and with which tool: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Source only | The original the enemy sprites below are cut from. |
| Enemy pixel sprites: Archer, Brute, Shaman | `public/assets/enemies/<name>_sprite.png` (75, 91 and 80 px tall) | Cut by the orchestrator from the director's sheet (Nov 20): background and enclosed background pockets removed, reduced 7.5× with hard-edged transparency | Same as the sheet: **DIRECTOR TO FILL** | Yes (combat: one still sprite per enemy, moved in code) | The thin bowstring is lost in the reduction. |
| Cave tile set, first round: floor A/B/C, wall top, doorway, rubble trim, prop sheet (8 images, two identical) | `reports/assets/env/cave/*_source.webp` | Supplied by the director on Nov 20 (made with ChatGPT image generation). Who made it: **DIRECTOR TO FILL** | **DIRECTOR TO FILL** | Source only | The wall front face (asset 4) first came through as a copy of the floor C image; the director resent it on Nov 20 (`wall_face_source.webp`). No mood reference was sent. |
| Cave room textures and props | `public/assets/env/cave/`: `floor_a/b/c.png`, `wall_top.png`, `wall_face.png` (112×112), `doorway.png` (104×104), `trim.png` (200×23, white background removed), `prop_boulder/rocks/stalagmite/torch/bones/mushrooms.png` (prop sheet reduced 10×) | Cut by the orchestrator from the director's cave images (Nov 20): crops, resizes, background removal | Same as the sources: **DIRECTOR TO FILL** | Yes (Goblin Cave rooms: floor, walls, doorway, trim along the wall bases, props, wall torches) | The wall face is drawn once from the top of each full-height wall to the floor and repeats sideways. The low curb uses the wall-top texture. |
| In-run HUD mockup | `reports/assets/run_hud_mockup.webp` | Supplied by the director on Nov 21 | Reference only | No | The style target for the in-run HUD. The HUD is drawn in code; no pieces of this image are used in the game. The hero portraits shown in the HUD are the existing `<class>_face.webp` files. |
| Heroes screen mockup | `reports/assets/heroes_mockup.webp` | Supplied by the director on Nov 19 | Reference only | No | The layout target for the Heroes tab. |
| Pixel sprite reference | `reports/assets/sprite_reference.webp` | Supplied by the director on Nov 19 | **DIRECTOR TO FILL** | Partly (four chibis cut for the party slots) | The style target for the game's sprites. Its UI and names are not used. |
| Load Save Data mockup | `reports/assets/load_save_mockup.webp` | Supplied by the director on Nov 19 | Reference only | No | The layout target for the save-slot screen; its character portraits and slot pictures are not used. |
| Temple menu mockup | `reports/assets/temple_mockup.webp` | Supplied by the director on Nov 19 | Reference only | No | The layout target for the Temple screen. |

## Open items
1. Fill the two **DIRECTOR TO FILL** rows (sprite sheet source and licence, other AI tools).
2. Confirm every row's licence allows distribution inside a packaged game (the music and low-poly packs forbid redistributing the raw files, which a cooked build does not do).
3. Trademark check on the game name before packaging (name and every in-game text: CLAUDE.md "no trademarks or third-party names").
