# Project Guild: development plan (draft, Dec 24, 2026)

"Project Guild" is a working codename. The public name is not chosen yet.

## 1. The game

A party auto-battler roguelite. You run an adventurers' guild, send a party of three or four into a dungeon, place them on a hex grid and choose their behaviors, Essences and signature abilities. Combat then runs on its own.

**Pillars**
1. **The party is yours.** Who goes, where they stand and how they behave decide the fight.
2. **Fights you can read.** You can see why you won or lost.
3. **Each expedition differs.** Rooms and Essences change what the party does.
4. **The guild grows.** Ranks, advanced classes and signatures carry between expeditions.

**First release content:** the first dungeon (Goblin Cave) and the last (Dragon's Sanctum).

## 2. Technical setup

| Item | Plan |
|---|---|
| Engine | Current Unreal Engine 5 release, locked at the start of production |
| Project | `ProjectGuild`, C++ with Blueprints, started from the Top Down template |
| Source control | Git with Git LFS for assets, Unreal `.gitignore`, a new repository |
| Rules | Rewritten in C++ as their own module with no rendering code, fixed 30 steps a second, seeded randomness |
| Data | CSV files imported as DataTables, each with a unique row name column |
| Presentation | Actors and UMG read the rules module's events; they never decide outcomes |
| Tests | Unreal automation tests for the rules, ported from the existing tests |
| Builds | A packaged build at the end of every milestone |
| Platforms | Windows first, mobile after. Unreal 5 has no built-in web browser export |

**Folders:** `Content/ProjectGuild/` with `Characters`, `Maps`, `UI`, `VFX`, `Audio`, `Data`; `Source/ProjectGuild` (presentation) and `Source/ProjectGuildRules` (rules).

**Clean start:** only rules, data and needed art are brought over. Search everything for earlier project names before it goes in, and leave the old title art, logo and theme behind.

## 3. Gray box standard

- UE mannequins (Manny and Quinn) for every hero and enemy.
- Told apart by a colored material per side and role, a name tag, and scale (elite 1.25x, boss 2x).
- Level Prototyping shapes for the room; a visible hex grid.
- Stock animations: idle, run, attack, cast, hit, fall.
- Simple shapes for attack warnings; floating damage numbers and health bars.
- No final art, music or effects until the vertical slice.

## 4. Milestones

Each milestone ends with a packaged build, your playtest, and a decision to go on.

| # | Milestone | What gets built | Done when |
|---|---|---|---|
| M0 | Setup | Project, repository, folders, data import, test runner | An empty build packages and one test passes |
| M1 | One fight | Goblin Cave room, hex placement, 4 heroes against Grunts, an Archer and a Brute, attacks, one ability each, Crushing Blow | The fight is readable, meets its length target and you find it worth watching |
| M2 | One expedition | Floors, doors, rooms, Essences, chests, gear, all Goblin Cave enemies, the Goblin Champion | A full Goblin Cave run plays start to finish |
| M3 | Guild | Guild Hall, roster, recruiting, levels, ranks, advanced classes, behaviors, signatures, saving | A company can grow across several expeditions |
| M4 | Vertical slice | Final art direction for one room, two heroes, two enemies and the main screens | One minute of play looks like the finished game |
| M5 | Dragon's Sanctum | Its enemies, attacks and the Ancient Dragon | Both dungeons play, with a test start for the Sanctum |
| M6 | Alpha | All planned features, mostly placeholder art allowed | No missing features; outside testers can finish a run |
| M7 | Beta | Final art, sound, tutorial, settings, performance | No new features; known bugs are minor |
| M8 | Release | Store page, demo, launch build, fixes | Released |

## 5. Tuning

Proposed fight lengths, for your approval:

| Fight | Length |
|---|---|
| Normal room | 20 to 30 s |
| Elite room | 40 to 60 s |
| Boss | 90 to 120 s |

1. Set enemy health until fights last the right time.
2. Set enemy damage until the party is in real danger.
3. Only then check how many tries a dungeon takes.
4. Playtest decides; a test bot only compares one change with another.

Existing numbers are placeholders.

## 6. Hooks for the social media plan

| Stage | What there is to show | Angle |
|---|---|---|
| M0 to M2 | Gray box clips | Building in the open: "placing the party changes the fight" |
| M3 | Behaviors and recruiting | "Your adventurers, your rules" |
| M4 | First final art | Reveal: name, key art, before and after against gray box |
| M5 | The Ancient Dragon | Boss clips, Dragon's Breath |
| M6 | Outside testing | Playtest sign-ups |
| M7 | Store page and demo | Trailer, wishlists |
| M8 | Launch | Launch trailer, patch notes |

- **Before any public post:** choose and trademark check the name, and check the codename is not read as the title.
- **Gray box posts:** label them as early work in progress.
- **AI-made assets:** keep the asset register current; stores such as Steam ask for disclosure.

## 7. Risks

| Risk | What we do |
|---|---|
| The C++ rules behave differently from the current ones | Port the tests with the rules, one system at a time |
| Fights are hard to read with many units | Settle camera, warnings and health bars in M1 |
| Scope grows before the loop is fun | M1 and M2 must pass before guild features |
| Art takes longer than code | Vertical slice sets the cost per character before production |

## 8. Decisions needed

1. **Rules:** rewrite in C++ (recommended), or run the current code alongside Unreal.
2. **Platform:** Windows first (recommended), or mobile first.
3. **Fight lengths:** the table in section 5 (recommended), or your own.
4. **Art direction:** needed before M4, not before.
5. **Where the project lives:** `C:\dev\ProjectGuild` (recommended), or elsewhere.

## Not in the first release

Dungeons 2 to 5, signature mastery, switched-off behaviors, and new classes.
