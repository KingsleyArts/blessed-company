# Art audit: rog_01_duelist (Nadira the Duelist), round 1 (rows are the round-0 audit, before the files were installed)

Nadira's `rog_01_*` files stay as they are: she uses them while not promoted.

| Item | Evidence | Status |
|---|---|---|
| Idle sprites, left and right | No `public/assets/heroes/rog_01_duelist_sprite_left.png` / `_sprite_right.png` (only `rog_01_sprite.png`). `kHeroSpriteClasses` (`src/game/heroMotion.ts:107`) holds class names and `kCharacterIds`, no `rog_01_duelist`; search `_sprite_left` in `src/` finds nothing. Approved art: `art/heroes/rog_01_duelist/idle_left.png`, `idle_right.png`. | needs |
| KO sprites, left and right | No `rog_01_duelist_ko_left.png` / `_ko_right.png`. `kHeroKoClasses` (`heroMotion.ts:111`) has no `rog_01_duelist`. | needs |
| Hero-menu portrait and face | No `rog_01_duelist_art.webp` / `_face.webp`. `src/ui/temple.ts:723` builds `assets/heroes/<id lowercased>_<part>.webp` (lines 657, 744, 761); `src/game/BootScene.ts:30-31` loads faces for `kHeroSpriteClasses`. Neither switches to a promoted variant. | needs |
| Basic attack VFX: Twin Daggers | No strip in `executeFxAssets.ts`; `kBasicProjectiles` covers ranged classes only; `unitView.ts:198-209` plays the code lunge, hit flash and knock-back for every melee hit. Searched `TwinDaggers`, `twin daggers` in `src/game`: nothing. | no VFX needed (melee basic attacks in the game have none) |
| Class passive VFX: Momentum (kept by the Duelist) | `data/PassiveData.csv:6`: a kill makes the class ability ready again. No target and no damage; searched `Momentum` in `src/game`: no effect tied to it. | no VFX needed (cooldown reset only) |
| Personal passive: Ambush | `data/CharacterData.csv` rog_01; a timed damage bonus she already has unpromoted; searched `Ambush` in `src/game`: nothing. | no VFX needed |
| Advanced passive VFX: Parry | `unitView.ts:239, 580-581, 625-630`: `ParryFx` draws a single code arc, commented "Placeholder effects ... drawn as shapes until they have art". No strip in `public/assets/fx/`. | needs VFX: a blade catching a hit, a clash flash at the Duelist. Compare with `basic_fighter_brace.png` (defensive effect at self). |
| Active VFX: Challenge, the step | Effect `Leap` raises `LeapFx` (`combatSim.ts:4303`); `unitView.ts:236, 633-645` plays `fx/leap_impact.png`. | has VFX |
| Active VFX: Challenge, the strike and the challenge | No entry for `Challenge` in `kBasicClassFx` (`executeFxAssets.ts:39-45`); no file in `public/assets/fx/`. | needs VFX: a thrust hitting the challenged enemy, then a duel mark on it. Compare with `basic_rogue_stab.png`. |

Round 1: `design.md` now lists Momentum as a kept class passive. The Parry strip was redrawn (frame 3 only asked to change) and is now 660x100, 6 cells of 110x100.
