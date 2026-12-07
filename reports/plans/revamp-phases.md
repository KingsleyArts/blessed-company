# Beta revamp: phased plan (DRAFT for the director)

Beta starts on branch `beta` from the Phaser build tagged `beta-baseline`. One build only (no separate debug build). Each phase is built, tested (`npm run lint`, `npm run build`, `npm test`), committed and shown to the director before the next starts. Decisions come from the revamp notes; anything marked OPEN needs a director answer before that phase starts.

## Phase 1: Room-by-room floors (BUILT, awaiting director review)

Route generator (built): a tree of rooms by depth, 8 deep by default (Rooms tab setting). Room shapes are kept. Clearing a room opens its forward doorways, each marked with the room-type icon. The way you came is walled for good, there are no dead ends, and only the 8th room holds the crystal. Elites and shops are optional doors. A floor can generate up to about 90 rooms in the tree; the player walks 8.
- Rooms seal until cleared; the player chooses the next room; a floor ends after a set number of rooms.
- Crystal becomes cosmetic; the kill quota goes.
- Mini-map removed.
- Touches: `floorGenerator.ts`, `runManager.ts`, `runMapView.ts`, `RunScene.ts`, `data/` floor tables, the auto-run bot and tests.
- Built: every floor has 8 main rooms (`kRoomsPerFloor`); side dead-end rooms come on top (a floor can have none). The kill quota is gone: Ascend needs every main room cleared (Elite, Shop and side rooms are optional) plus the crystal room. Doors stay sealed during a fight. The Dungeon Map is replaced by a Rooms panel (one pip per required room); movement is the arrow pad.
- Not built yet: choosing between doors is still the old grid (up to four doors per room, backtracking allowed). A true one-way "choose the next room" route is a later step.
- Debug menu (dev server only; Title and Company Office settings): Rooms tab, rooms per floor 1-40.
- Balance note: the first-run bot reaches floor 2 less often (floor 1 is now 8 full rooms, not 5-8 with a 40% kill quota); the bot-distribution test numbers were re-recorded.
- OPEN: room types offered per choice.

## Phase 2: Elites and recovery rooms
- Optional elite doors, plus one forced, pre-marked elite per floor.
- Recovery rooms: revive one hero or heal the party.
- Free post-fight revive removed (lands in the same phase so revives are never missing).
- OPEN: elite reward, recovery room frequency.

## Phase 3: Temporary group buffs replace miracles
- Random buffs with random cost and duration (counted in rooms); no duplicate offers; a used buff is replaced by a different one.
- Miracle gauge and miracle UI removed.
- OPEN: buff cost currency, slots and limits.

## Phase 4: Shop
- Run-long group items; shop appears more often.
- Healing potions: heal X when a party member drops below Y%, Z uses.
- OPEN: price scale, potion numbers.

## Phase 5: Healing and character info
- Healing weaker (Group Heal cooldown); healer prioritises attacking more.
- Character info window becomes compact portraits and ability icons, tap for full info.

## Phase 6: Roster and death model
- Company roster with a last chance: a fallen hero is out for the rest of the run; returns injured and sits out one run if the party gets home; gone if the party wipes.
- OPEN: free and paid recruits, roster size, promotion level.

## Phase 7: Basic adventurers and promotion
- Fighter, healer, caster, rogue, archer upgrade into the current heroes. Needs approved base-class art (idle test made 2026-12-05, not approved).

## Phase 8: Gear and sockets
- Armor and weapon upgrades earlier; sacrifice levels for effect sockets.
- OPEN: socket cost, effect source.

## Phase 9: Tactical combat
- Unit abilities fire automatically; pause on entering a room to position; a button starts the fight; role-based target priority.
- Leaning only, not decided.

## Not scheduled
Story reduction, more dungeons and difficulty settings, rest of meta progression, goddess theme, and the 3D/Unity engine checkpoint (course releases 2026-12-22) are decided or opened separately. The checkpoint should happen before Phase 6.
