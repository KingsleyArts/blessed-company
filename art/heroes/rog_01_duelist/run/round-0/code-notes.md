# Code notes: rog_01_duelist, round 0

Art and effects only. No change to `src/core/`, `data/`, `docs/` or CLAUDE.md. No image edited. Nothing committed. No existing test changed.

| File | Why |
|---|---|
| `src/game/heroMotion.ts` | `kPromotedLooks` (rog_01 + Duelist), `promotedLook`, `heroArtId`, `sideArt`, feet anchors 60.5/106 (left) and 38.5/108 (right) |
| `src/game/unitView.ts` | Promoted sprite and KO by facing, never flipped, standing picture anchored on the feet (KO centred); Parry plays its strip and the code arc is removed (ParryFx has no other user) |
| `src/game/executeFxAssets.ts` | `kDuelistStrips`; Parry (on the Duelist) and Challenge (on the struck enemy) entries |
| `src/game/BootScene.ts` | Loads the left/right sprites, KOs and face; NEAREST for those and the two strips |
| `src/game/hud.ts`, `src/ui/meterView.ts` | Face follows the promotion |
| `src/game/RunScene.ts`, `src/game/saveSlots.ts` | Meter face; save-slot card face read from that slot's own progress |
| `src/ui/temple.ts` | Face tokens, large art, and party-bar sprite (right-facing, centred on the feet) follow the promotion |
| `src/game/heroArt.test.ts` | New: who gets the look, side choice, files exist, anchors |

The two effects are class effects: any hero promoted to Duelist shows them. The sprite, KO, portrait and face are rog_01 only.

Run: `npm run data`, `npm run test:fast` (1131 passed, 2 skipped), `npm test` (1148 passed, 2 skipped), `npm run lint`, `npm run build`, all clean.
`fight.txt`: the headless CLI takes class rows, so it fights the generic `Duelist` row (not rog_01 with her class passives). Attack and Challenge are logged; Parry has no log line and shows as the halved hit at 2.23 s.
