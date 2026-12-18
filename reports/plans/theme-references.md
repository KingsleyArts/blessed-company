# From divine staffing agency to adventurer's guild: reference list

Dec 18. Nothing is changed yet. Mark each row: keep the proposal, write your own, or "leave".

Direction (director, Dec 18): a plain adventurer's guild with next to no story. No goddess, no office.

Text was found by searching `src/`, `data/` and `index.html` for divine and office words. Words inside pictures and jokes that use none of those words can be missed, so a read-through in the game should follow.

## 1. Main terms

| # | Now | Proposed | Where it shows | Your call |
|---|---|---|---|---|
| T1 | Blessed Company (title) | Keep | title art, `index.html`, default save name (`saveSlots.ts:49`) | |
| T2 | Divine Staffing Agency | Remove the subtitle | title art | |
| T3 | Faith (currency) | Guild Marks | `hud.ts:628`, `temple.ts:503`, `uiText.ts`, `helpTips.ts:9`, promotion and unlock messages | |
| T4 | Miracle / Miracle Gauge | Command / Command Gauge | Essence text `cards.ts:162-163`, `sanctum.ts:12`, pause menu `pauseMenu.ts:23` | |
| T5 | Company Office | Guild Hall | `RunScene.ts`, `saveSlots.ts`, `runFlow.ts:663`, `runManager.ts:477`, `essenceSidebar.ts:16` | |
| T6 | Hero Training Department | Guild Hall | `temple.ts:499` | |
| T7 | "the Office" (in sentences) | "the Guild Hall" | `RunScene.ts:348-354`, `TutorialData.csv` | |
| T8 | Sanctum | Guild Upgrades | `temple.ts:416`, `runManager.ts:2184` | |
| T9 | Vows / Heat | Trials / keep Heat | `temple.ts:417`, `runManager.ts:2148` | |
| T10 | Recruitment permits | Recruitment letters | `temple.ts:672-705`, `roster.ts`, `runManager.ts:282` | |
| T11 | Hire / Direct hire | Recruit / Direct recruit | `temple.ts:669-818` | |
| T12 | Renown | Keep | already fits a guild | |
| T13 | Expedition Report | Keep | already fits a guild | |

## 2. Names of skills, buffs and Essences

| # | Now | Proposed | Where | Your call |
|---|---|---|---|---|
| N1 | Divine Smite | Smite | `BuffData.csv:6` | |
| N2 | Divine Shield | Guard Wall | `BuffData.csv:8`, `pauseMenu.ts:21` | |
| N3 | Divine Healing | Field Dressing | `BuffData.csv:11`, `pauseMenu.ts:21` | |
| N4 | "The goddess grants {buff}" (combat log) | "The company calls {buff}" | `combatSim.ts:1267` | |
| N5 | Opening Blessing | Head Start | `sanctum.ts:13` | |
| N6 | Blessed Brace (Essence) | Stalwart Brace | `cards.ts:252` | |
| N7 | Overtime (Essence) | Relentless | `cards.ts:166` | |
| N8 | Priestess (advanced class) | High Cleric | `AdvancedClassData.csv:4`, `heroSheet.ts:65` | |
| N9 | Priest, Holy Shield, Last Prayer, Searing Light | Keep | ordinary fantasy healer terms | |
| N10 | "stat blessings refunded as Faith" (old-save message) | "stat bonuses refunded as Guild Marks" | `metaSave.ts:333` | |

## 3. Art

| # | Picture | What is divine or office about it | Proposed | Your call |
|---|---|---|---|---|
| A1 | `ui/title_bg.webp` | "Divine Staffing Agency" banner, "Hero Placement Contract", briefcase, floating sky castle, halo lines | New picture: a guild hall exterior or the company setting out, same logo without the subtitle and chapel | |
| A2 | `ui/office_bg.webp` | executive chair, desk, binders, coffee mug, sky islands, three-figure staff logo | New picture: guild hall interior with a quest board and a long table | |
| A3 | `ui/temple_bg.webp` | cathedral with a goddess statue | New picture, or reuse A2 for both places | |
| A4 | `ui/astra.png` (host) | halo, gowns of a goddess, staff badge and clipboard | New character: a guild receptionist with a ledger | |
| A5 | Winged three-figure emblem | appears in A1, A2, A4 | New guild crest | |

Art is the large part of the work. A plain first step is to remove the host (A4) and use one new hall picture for A2 and A3.

## 4. Left alone
- Internal code names (`temple.ts`, `sanctum.ts`, `TempleGearCosts`, the `essence` field that holds Faith). Players never see them, and renaming them risks old saves.
- "Essence" and "Sigil": fantasy words that need no goddess.
- Testing and tuning menu labels.

## 5. Documents you own
`docs/gdd.md` and the other files in `docs/` describe the current theme. No edit is proposed here beyond your own, once the rows above are settled.

## Questions for you
1. Is "Blessed Company" still the name you want, now that nothing in the game blesses anyone?
2. Does the guild need a host character at all? Dropping A4 is the cheapest and fits "next to nothing in way of story".
