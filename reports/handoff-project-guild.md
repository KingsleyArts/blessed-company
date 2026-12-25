# Project Guild handoff (December 25, 2026)

Paste everything below into a new session. Open the session in `C:\dev\ProjectGuild` so its `.mcp.json` (Unreal editor tools) loads.

---

We are building Project Guild (placeholder name), an adventurers' guild party auto-battler roguelite, in Unreal Engine 5.9. It is a port of my earlier Phaser game. I am the director and have the final say.

Read these first:
- `C:\dev\ProjectGuild\Docs\plan.md` (milestones M0 to M8) and `README.md`
- `C:\Users\chukw\.claude\projects\C--dev\memory\MEMORY.md` and the files it lists (my standing decisions; a session in the project folder does not load them by itself)
- `C:\dev\blessed-company\CLAUDE.md` for how I like work run, and `src\core\` plus `data\*.csv` there as the source of truth for rules still to port

Where things stand:
- M0 is done. M1 ("One fight", Goblin Cave in gray box) phases 1 and 2 are built and committed: hex room, four heroes against three Grunts, an Archer and a Brute, one ability each, Crushing Blow warning, hero placement with enemy intent lines, Start and Again.
- M1 is not signed off. It is done only when I find the fight readable and worth watching.
- Last checks: 6 automated tests passed; the Goblin Cave fight lasts 21.6 s (target for a normal fight 20 to 30 s); the packaged build works.
- Open observation: placement barely changes the result (healer in front: 56% party health left; other line-ups: 72 to 73%), because enemies all go for the nearest hero. I have not decided what to do about it.
- Not yet checked: the white hit flash on screen. No second reviewer has read the code.
- `C:\dev\ProjectGuild` has no GitHub remote yet, so it exists only on this computer.

Rules to keep:
- The old name ("Blessed Company", "Tower of the Lost") must not appear in any Unreal project file.
- Never remove the enemy intent lines; they are a load-bearing part of combat.
- How-to text belongs only in the tutorial, not on regular game screens.
- Essences are never called "cards". No threat, aggro or Taunt. No rarity, stars or gacha. No enemy special picks out the weakest hero. A feature that does not work gets switched off.
- Teen-appropriate, English only, no trademarks. Tunable values live in CSVs. Record third-party assets and AI tools in the asset register.
- Big changes go in phases: built, tested, committed and shown to me before the next one. Ask before design or value changes, with multiple-choice questions, recommended option first. Push only when I ask.
- The first and last dungeons (Goblin Cave, Dragon's Sanctum) are all the port needs to start.

Tools:
- `Scripts\dev.ps1 -Task build|import|map|test|package`. Close the Unreal editor before compiling.
- The engine is at `C:\Users\chukw\Epic Games\UE_5.9`.
- Packaged game: `C:\dev\ProjectGuild\Packaged\Windows\ProjectGuild.exe`. Clicking inside it needs full-screen computer control.
