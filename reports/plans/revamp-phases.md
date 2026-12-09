# Beta revamp: phased plan (DRAFT for the director)

Beta starts on branch `beta` from the Phaser build tagged `beta-baseline`. One build only (no separate debug build). Each phase is built, tested (`npm run lint`, `npm run build`, `npm test`), committed and shown to the director before the next starts. Decisions come from the revamp notes; anything marked OPEN needs a director answer before that phase starts.

## Phase 1: Room-by-room floors (BUILT, awaiting director review)

Route generator (built): a tree of rooms by depth, 8 deep by default (Rooms tab setting, 1-10). Room shapes are kept. Every room before the last has two or three doors on, so there is always a choice. Clearing a room opens its forward doorways, each marked with the room-type icon. The way you came is walled for good. Once the 7th room is entered every exit is a dead end holding the crystal, whatever its room type. The floor grows with the doors (a floor can hold several hundred rooms; only the route walked is entered). Elites and shops are optional doors.
- Rooms seal until cleared; the player chooses the next room; a floor ends after a set number of rooms.
- Crystal becomes cosmetic; the kill quota goes.
- Mini-map removed.
- Touches: `floorGenerator.ts`, `runManager.ts`, `runMapView.ts`, `RunScene.ts`, `data/` floor tables, the auto-run bot and tests.
- Built (HUD): the Rooms panel and the arrow pad are gone. A small "Room 3/8" plate sits under the top bar; moving is by the doorway markers or the arrow keys / WASD. The room fills the whole screen under the top bar with the HUD drawn over it, and Ascend is a button at the bottom centre.
- Debug menu (dev server only; Title and Company Office settings): Rooms tab, rooms per floor 1-40.
- Balance note: the first-run bot's floor distribution changed; the bot-distribution test numbers were re-recorded.
- OPEN: room types offered per choice.

## Phase 2: Reward rooms, elites and recovery rooms (BUILT, awaiting director review)
Director Dec 7: rooms are framed like Hades. Each door shows the reward behind it before the party goes in, and every room is a fight unless noted. An Essence room is chosen as a room that gives an Essence, not as gold that happens to include one.
- Rewards on a door: Gold, Essence, Gear, Recovery, Shop. Recovery and Shop are the only rooms with no fight. Chest rooms are gone from the generator: the old gold chest is a Gear room, silver and copper chests are Essence rooms (copper is a rank-up).
- Elite is a modifier on a fighting room, shown as a red ring round the reward icon: tougher pack, double reward (twice the gold, two gear pieces, a rarer Essence offer: rare bonus 0.45 against 0.15).
- One pre-marked Elite door on every route, somewhere in the middle of the floor (30 to 70 percent of the depth); other Elites roll as before (floor 2 up, capped per route). Rolled and forced Elites are never under another Elite and always leave a normal fight beside them.
- Recovery rooms (type Rest, no fight): the party picks one of: revive one fallen hero at half health, or heal every living hero by half. About 1 in 5 doors where allowed (not before room 3, not in the last room, never the only door); Auto waits for the player.
- Free post-fight revive removed from the game (live game, auto-run bot and bot sim). The Exit-room revive after a boss stays.
- Rewards are rolled on their own random stream, so map shapes and packs do not move. Gold rooms pay 1.5 x the old combat gold and other rooms pay no gold (placeholder `goldRoomMult`, the reward weights 35/25/20/20 and the recovery and heal fractions of 0.5 are all PLACEHOLDERS for playtest).
- Balance note: soak and bot distributions were re-recorded. A party with no Priestess now dies on floor 1 in the live Auto test, because nothing revives a fallen hero except a recovery room.
- Left dormant, not removed: the chest sequence in the run manager and scene (chest mode off, no chest rooms generated), the `postWinRevive` sim function and the FragileFaith vow that switches it off, and the Treasure room type.
- OPEN: whether to strip the dormant chest, post-fight revive and FragileFaith code; Gear room reward strength (now one piece, as the old gold chest).

## Phase 3: Group buffs replace miracles (BUILT, awaiting director review)
- The Miracle Gauge stays, as the buff spender (no other currency). Three buffs are on offer at a time from a pool of 12; tap a slot (or Q, E, R) any time to use it. Up to 3 timed buffs run at once; a used buff is replaced by a different one (never a duplicate of an offered or running one). Duration is counted in rooms.
- Pool (data/BuffData.csv, placeholders): Offense: Damage up, Attack speed up, Crit chance up, Cooldown speed up, Smite (instant, share of each enemy's health). Defense: Defense up, Shield (instant absorb, 20 s), Guard (less damage taken). Sustain: Regen, Group heal (instant), Heal on kill, Lifesteal.
- Each offer rolls a strength tier (Small 0.6, Standard 1.0, Great 1.5) and, for timed buffs, 1 to 3 rooms. Cost = amount x tier x rooms x the buff's cost factor, 5 to 100 gauge.
- Code: `src/core/buffs.ts`, `buffFx` in the sim, offers and running buffs in `RunManager` (own Rng stream, saved in run saves). The three miracles, Smite aiming and the held-shield logic are removed. Tuning: "Buff gauge costs x" and gauge fill per hit remain; the Smite radius row is gone.
- Not yet checked in the browser (the pane needed a save slot overwritten); unit tests, lint, build pass.

## Phase 4: Shop (BUILT, awaiting director review)
- The Shop door can appear on every non-boss floor (was every other floor); it is still an optional door, never first or last.
- Gold buys the two gear upgrades only (they persist between runs). Everything else costs gems (in-run): Essence (12), Rank Up (20), two run-long perks and potions. Prices rise 10% per floor except potions and perks.
- Perks replace the three-room buffs: Might (+5% damage), Ward (-5% damage taken), Vigor (+8% healing) per stack, lasting the whole run, up to 5 stacks, base 8 gems and +25% of that per stack owned. Two of the three are on offer per floor, rotating.
- Potion belt: 6 gems buys 2 charges (belt holds 6). When a hero falls below 35% health a charge heals them 40% of max health, automatically. The belt is saved with the run. Placeholders in `RunConfig` (`shopGemPotion`, `potionsPerBuy`, `potionMax`, `potionBelow`, `potionHeal`, `perkPriceStep`, `perkMaxStacks`).

## Phase 5: Healing and character info (BUILT, awaiting director review)
- Healing weaker (Group Heal cooldown); healer prioritises attacking more.
- Character info window becomes compact portraits and ability icons, tap for full info.
- Built: the right-hand Heroes panel is gone. The portrait strip (face, ability icon and cooldown bar, health) is the always-on hero info; tapping a portrait opens the full panel (skills, gear, cards or Essence stats) over the right of the room, closed by its X, a tap outside, the same portrait or Escape. Priest: Group Heal cooldown 10 s to 18 s, and she heals only when an ally is below 60% health (was 85%), so she smites more. Placeholder numbers pending playtest (data/AbilityData.csv, data/ClassData.csv).

## Health and targeting rebalance (Dec 7, auto-battler direction)
- Built: hero health closer to a Team Fight Tactics spread: Warrior 300, Barbarian 270, Dragoon 200, Priest 150, Assassin and Summoner 140, Mage 130 (placeholders; enemy health untouched).
- Built: enemies pick a target by position and unit type, not by damage threat. Pull = Threat stat x class multiplier (a tank is 1.5) divided by distance; a ranged enemy pulls toward heroes who are not frontline by 1.5; an enemy keeps its target while it is within 15% of the best (`rangedBacklinePull` and `retargetMargin` in CombatConfig). Taunt still overrides. The damage threat table is still filled (the hero tank rule and the Bodyguard read it).
- Removed: the Priest rescue fight (floor 2 rescue room, mid-fight join, rescue config). The Priestess is in the party from the start, which is how the game already ran.

## Phase 6: Roster, collecting and the death model (PLANNING, rethought Dec 9)
Director: the old plan (roster of 8, random recruits) would lock a player out of heroes for good, so acquisition is redesigned first. 5 basic classes, 2 advanced classes each, 15 collectable heroes in all.
- No roster cap. Only the party of 4 is capped; everyone else sits on a bench.
- Heroes are individuals, not one-time class unlocks (director Dec 9: "never a class you own" ran dry after three recruits). Basic classes can be recruited again and again, so duplicates are allowed. Each Company Office visit offers 3 random basic classes; the player chooses one and pays Faith; a reroll costs Faith; a "Special order" buys a named basic class at a higher price, so luck never blocks a goal.
- Advanced classes are the collection: a basic hero is promoted into one of its two advanced classes (the player chooses the branch) once that hero meets a milestone. Promotion converts the hero. A collection log tracks the 10 advanced classes. Needs approved base-class art (Phase 7).
- Fresh save: one basic Fighter is owned; the first visit offers 3 random basic classes and the player takes 2 free; the first run goes out with three basics.
- Free basic recruit: if no one on the roster can go out, the office offers a level 1 adventurer for free, so a run can always start.
- Death: a fallen hero can be revived in a Recovery room (stays). Heroes still down when the party gets home return injured and sit out the next run. A hero lost in a wipe is gone; a basic one is replaced by recruiting another, an advanced one by promoting a new hero.
- OPEN: what a wipe costs (how many heroes are lost), Faith prices for recruits, rerolls and special orders, the promotion milestone.

## Phase 7: Basic adventurers and promotion
- Fighter, healer, caster, rogue, archer upgrade into the current heroes. Needs approved base-class art (idle test made 2026-12-05, not approved).

## Phase 8: Gear and sockets
- Armor and weapon upgrades earlier; sacrifice levels for effect sockets.
- OPEN: socket cost, effect source.

## Phase 9: Tactical combat (steps 1 to 3 BUILT: hex grid, placement pause, distance targeting, intent lines and hex-to-hex movement; awaiting director review)
- Director Dec 8: threat cannot be solved without starting positions, so this phase starts with the grid.
- Built: every fighting room has a pointy-top hex grid (`src/core/hexGrid.ts`, hex size 110, 25 hexes in the party zone). When the party has entered a fight room the game pauses: enemies stand on their hexes, the party's zone (the third of the room nearest the entry door) is lit, heroes are dragged (or clicked) onto free zone hexes, and Start Fight begins the fight. Placement only: once the fight runs, units move freely as before. (Dec 8: the Auto button is gone, so every fighting room pauses.)
- Headless runs, tests and the soak bot do not place (`setPlacementMode`, off by default; the live game turns it on), so soak pins did not move.
- Placeholders: hex size, margin from the walls (enemyEdgeMargin), the one-third zone, enemies snapped to the nearest free hex outside the zone.
- Step 2 BUILT (director Dec 8): distance-based targeting and intent lines. Enemies and tanks pick the nearest hero (Threat stat and class multipliers are now 1.0 for every class, `rangedBacklinePull` 1.0, ties broken by threat then unit id with no randomness). Threat is still tracked and still bends the pull if a multiplier is raised, and the old tank rule is kept behind `threatTargeting` (off). Taunt is not part of the design (it is being replaced). At the placement pause a red arrow runs from each enemy to the hero it would attack first, live as heroes are moved (`CombatSim.enemyIntents`).
- Step 2 also: Steel Arc is damage only (its text no longer says it holds attention) and the Warrior's base damage rose 6 to 9 (Barbarian level, under Mage 11/s, Dragoon 15/s, Assassin 20/s). Soak pins moved: temple run 1 now reaches floor 3 (was run 5); no-buy mean floor about the same.
- Step 3 BUILT (director Dec 8): hex-to-hex movement (`CombatConfig.hexMovement`, on in the live game and the soak bot, off by default so older tests are unchanged). Units stand on hex centres and walk one hex at a time (a step takes the hex spacing, 190.5 units, over the unit's MoveSpeed, so Assassin 0.5 s, Warrior 0.6 s, Mage 0.7 s, Champion 0.95 s); they do not attack while mid-step. Pathing is a shortest walk round the other units to a hex from which the unit would stay put under the old goal rules (target in reach, or the ally a healer works on). Ranged units stand their ground: no retreat, no preferred band. Reach is whole hexes: melee 1, Mage, Priestess, Summoner and Archer 3, Shaman 2 (the Archer 3 is a placeholder; every unit has a Reach (hexes) row in the tuning menu, `CombatConfig.hexRange`). Spawns, waves, rushes, dives and pulls settle onto free hexes; summons and spirits still move freely and do not block.
- Step 3 balance: the soak bot does worse than with free movement (no-buy runs: mean floor 2.1, was 2.8; 7 of 40 end on floor 1, was 2). Ranged heroes lose their long reach (Mage 900 to 3 hexes, about 570) and the kiting that protected them. The other bots (run and essence tests) still use free movement, so their pins did not change.
- Sticky targets (director Dec 8): in hex mode every unit keeps its target until it dies (heroes were re-picking the closest foe each tick and enemies had a 15% margin, so targets flipped as units stepped). Taunt and objectives still override; summons keep their own rules. Balance: no-buy soak now F1 x19 F2 x16 F3 x5 (was F1 x7 F2 x23 F3 x9 F4 x1); temple soak F1 x18 F2 x15 F3 x7, first floor-3 run is run 16 (was 3). Locking onto far targets hurts the bot; the intent line shows the first target only.
- Opening eased (director Dec 8): the live game's enemy health and damage multiplier default 1.3 to 1.1 (`params.ts`; still the `mult` URL param and a tuning row). Soak at 1.1 (no-buy): F1 x7 F2 x17 F3 x15 F4 x1, the same floor 1 loss rate as before sticky targets. Soak and test defaults stay 1.3 so pins did not move. It scales every floor, not only floor 1 (placeholder).
- Hero intent lines (director Dec 8): at the placement pause a blue arrow runs from each hero to the enemy it would attack first (`CombatSim.heroIntents`), beside the red enemy arrows (purple where a hero and an enemy aim at each other); a test checks they match the targets taken at fight start.
- Auto removed (director Dec 8): the Auto button and its three mode buttons are gone from the HUD. Heroes cast their abilities automatically from the start (`autoActives` always on in the run; a tap on an ability still casts it). Every combat room pauses for placement and Start Fight begins it. `RunManager.setAuto` stays only as the headless room-walking driver for tests.
- Bystander swings removed (director Dec 8): an old Frontline rule let a hero hit any enemy in reach while its own target was out of reach (a Warrior walked at a Brute, then hit the Archer). In hex mode a unit only ever attacks its own target.
- Wall row (director Dec 8): entering from the top or bottom, the party zone gains one more row against that wall (centre 30 units inside it, `kWallRowGap`, placeholder). The row exists on both walls in the room grid so units can walk there; enemies still spawn on the old rows, and side entries are unchanged.
- Attack-slot cap DROPPED (director Dec 8): hex adjacency already limits melee to 6 around a target, and the intent lines show ganging up at placement, so being ganged up on is a placement skill. Reconsider only if play shows enemies stacking on a backline unit.
- Ability areas in hexes (director Dec 8): in hex mode every area ability covers a whole number of hexes (`abilityHexRadius`: 1 for Steel Arc, Arcane Bloom, Rage and Dragon Dive, 2 for the Champion's Sweeping Cleave; the old 300/200 radii were the same ring, the old 380 Sweep was a mixed ring), and a ground-aimed Bloom lands on a hex centre. Execute reach is whole hexes (`abilityHexReach`, default 1, same as the old 1.6 x melee). Tuning rows: a radius row under each ability's strength row, and Execute reach (hexes). Divine Smite was later removed with the miracles (Phase 3). Temple soak moved one run (F1 x18 F2 x15 F3 x7).
- Bodyguard off (director Dec 8): the live game no longer sets `swingBodyguard`, so a Brute's Crushing Blow stays on the hero it was aimed at instead of jumping to a nearby Warrior. The rule is still in the sim, off by default (old tests use it). Other Dec 8 decisions: role priority stays closest for everyone, Taunt is left until it is replaced, Archer reach stays 3.
- Crushing Blow by health share (director Dec 8): with the bodyguard gone, the Brute's Crushing Blow hits for a share of the target's max health (`CombatConfig.percentBlows`, PLACEHOLDER 25%, a tuning row on the Brute), then defense and the other damage-taken steps apply. At 25%: Warrior (300 health, 40% defense) takes 45 (15% of his health), Mage 32, Assassin 35, Priest 37 (25%). No one-shots at any depth; health gear no longer helps against it, defense does. No floor growth (OPEN). The Champion's Crushing Strike keeps its flat damage (OPEN).
- Review fixes (Dec 8, code-review pass on the Phase 9 core changes): a unit boxed out of its target (every hex it could attack from is taken) gives that target up after 1 s and picks another, skipping it for 3 s, so sticky targets cannot leave a Warrior idle; and a card that widens an area ability (Wide Bloom, Steel Storm) adds one whole hex of radius in hex mode (the x1.3 and x1.5 reached no new hexes). Left open from the review (minor): the soak bot does not use the live percentage Crushing Blow, a stale step after a manual dive or rush, an unsnapped unit when placement runs out of hexes, hex tunables not yet in the CSV files, a detached comment and a dead Execute reach setting.
- Still to do: event re-targeting, role-based target priority, unit abilities firing automatically, retuning for the harder opening.

## Not scheduled
Story reduction, more dungeons and difficulty settings, rest of meta progression, goddess theme, and the 3D/Unity engine checkpoint (course releases 2026-12-22) are decided or opened separately. The checkpoint should happen before Phase 6.
