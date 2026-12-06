# Blessed Company: Game Design Document

Updated Dec 5, 2026, to match the current build. Where this file disagrees with `DESIGN-DECISIONS.md` or any other earlier document, this file wins. Numbers marked DRAFT are still being tuned. The jam-era GDD is in git history.

## Overview

Blessed Company is a party-building, auto-combat tower climber for phones and desktop browsers. The player is a goddess running a staffing agency for heroes: she sends a small party up a procedurally generated tower, decides where it goes next and when to step in with miracles and abilities, and spends what the party earns to make the next expedition stronger. Combat runs on its own; the player's attention goes to routes, timing and spending.

Pitch: a deep-dungeon climb rebuilt as an incremental auto-battler. Every run pays out, and the tower gets a little easier each time you go back in.

Platform: Phaser 3 + TypeScript web build, played in a browser on desktop or phone (touch and mouse). One `data/*.csv` set holds every tunable value; the combat rules are deterministic and run headless for tests and balance soaks.

## Core loop

Title -> Load Save Data -> Company Office (party, upgrades, vows) -> Expedition: walk room to room (fight, loot, pick Essences) -> find the crystal and meet the kill quota -> teleport to the next floor -> boss on floor 10 -> run results -> Company Office -> new run.

- The player decides which party goes, which room next, when to teleport, which Essence to take, which hero gets gear, what to buy at the shop, and when to use a miracle or ability. Between runs: gear, Sanctum unlocks, class upgrades and vows.
- A run ends on a party wipe, on giving up, or by clearing floor 10 (victory).
- Auto can walk the floor, pick rooms (Safe, Balanced or Greedy) and cast abilities. It stops for Essence picks and the shop.

## Heroes

Six classes in the current build, a seventh (the Dragoon) designed and not yet built, and a party of up to four. A new game starts with the Priestess. Barbarian and Summoner are locked until they are tuned. The other four are selectable on the Heroes screen, which holds each hero's sheet (stats, passive, active, skill text), the party bar and large illustrations.

Each hero has a basic auto attack (or heal), one **passive** that is always on, and one **active** on a cooldown. Class kits (all DRAFT, `data/ClassData.csv`, `AbilityData.csv`):

| Class | Role | Passive | Active |
|---|---|---|---|
| Warrior | Tank | Steel Arc: a periodic wide swing | Taunt: raises threat on every enemy and forces them onto the Warrior (8 s) |
| Barbarian | Tank | Primal Fury: below half health, +30% attack speed and 20% lifesteal | Bloodrush: charges the enemy attacking a vulnerable ally (8 s) |
| Assassin | Melee DPS | Flanker: +30% damage to an enemy attacking another hero | Execute |
| Mage | Ranged DPS | Arcane Momentum: each bolt on the same target adds 5% damage, up to 5 stacks | Arcane Bloom: ground-aimed area strike, 3x damage, radius 300, 9 s |
| Priestess | Healer | Mercy: overheal becomes a shield | Healing Chorus: group heal |
| Summoner | Healer / ranged | Standing Spirit: a spirit that follows and heals allies | Greater Spirit: a stronger spirit that lasts between fights |
| Dragoon (not yet built) | Melee DPS | Piercing Reach: each lance thrust also hits one enemy directly behind the target for 35% damage | Dragon Dive: leaps to the farthest enemy, landing for 250% damage on it and 100% on enemies close by; cannot be targeted while in the air (10 s) |

### Dragoon (designed Dec 5, 2026; all values DRAFT)
A female melee damage hero in light plate armor who fights with a lance. Look: steel-blue light plate, a deep blue accent, a long lance; no hero in the build uses blue as the main accent.
- **Role in a party:** reaches the back row. Dragon Dive goes after Archers and Shamans that the front line cannot get to, then she fights there until pulled back by her next target.
- **Basic attack:** Lance Thrust, a single melee strike with slightly longer reach than the other melee heroes.
- **Dragon Dive:** the leap takes 1 s. It generates threat as normal damage does. With no enemy to reach it is not cast.

Stats per hero: Damage, Attack Speed, Health, plus Threat (tanks), Defense, Crit Chance and Factor, Health Regen, Cooldown Reduction, Range, Heal Power, Spirit Damage and Spirit Duration, as the class allows (`StatDef.csv`). Growth comes from hero levels, gear, class upgrades and, within a run, Essences.

### Using abilities
- The ability button on each portrait fills as its cooldown runs; tap it when full to cast. Tapping the portrait selects the hero and shows their skills, including Essence changes.
- With **Auto** on, heroes cast their actives by themselves (default trigger: when ready). With Auto off, the player casts them.
- A tapped active interrupts only the hero's own auto attack or heal wind-up and fires at once. An active never interrupts another active.
- Ground-aimed actives (Arcane Bloom): tap the button, then tap the room to aim; the aim ring shows the radius. Auto aims at the thickest cluster in Range.
- Cooldown timers hold between rooms: they do not restart on entering a room. The tank's active (Taunt) is ready at the start of every room, so threat is set before the pack arrives.

### Levels and class upgrades (DRAFT)
- Every hero on an expedition earns XP, win or lose; benched heroes earn 25%.
- Levels give small growth in Damage, Health and Attack Speed. The cap is 10.
- At level 10 a hero can pay 800 Faith to take one of two class branches, which raises the cap to 20 and gives a stat boost.

## Combat

Real-time, 30 simulation ticks per second, deterministic from the seed. Readability is the main design goal: a player must see why a fight was won or lost.

- **Movement and formation.** Tanks go front and grab enemies, melee close on their target, ranged heroes keep distance, the Priestess stays farthest back. A healer with nobody to heal closes in and casts Searing Light; healers walk to a hurt ally who is out of Range, a low tank takes priority. Enemies with ranged attacks hold their distance.
- **Threat.** Enemies keep a threat table: damage dealt times the dealer's Threat. The Warrior starts at 1.5x; the Barbarian is a tank with a lower multiplier. Taunt spikes threat and forces attacks. Healing generates threat. The tank attacks the enemy it has the lowest threat on, so it spreads threat across the pack.
- **Casting.** Mage, Priestess and Summoner basic attacks are casts with projectiles. Enemies telegraph heavy attacks with a windup and a ring on the locked target.
- **Attrition.** Health carries over between fights. After a won fight a living Priestess revives fallen heroes at 30% health; with no living Priestess there is no revive. There are no Rest rooms for now (director, Nov 28), so the Priestess is the only recovery. A party wipe ends the run.
- **Enrage.** Enemy damage ramps up after 45 s of a fight, in steps every 5 s.
- **Scaling.** Enemy health and damage are x1.25 per floor (health and damage growth are tunable separately), with a boss spike. An overall enemy multiplier (currently 1.3) is the main balance lever.
- **Miracles.** A gauge fills as the party hits and heals (0.3 per hit, DRAFT). It pays for Divine Healing (heal one hero), Divine Shield (a hero takes no damage for 5 s; it also negates a Crushing Blow) and Divine Smite (ground-aimed area, radius 500). Tap the miracle, then tap the hero or the ground. They work between fights too when the gauge can pay.

### Readability tools
Floating numbers by type (merged into one total per unit when crowded), fewer health bars (enemies show when hit, heroes when low), foot rings (gold party, red enemies), cast and cooldown bars, telegraph rings, a boss bar, a 1x / 2x / 4x speed toggle, the Expedition Report (damage dealt by hero and source), and a pause menu.

## Essences

Essences are the in-run upgrades: pick 1 of 3. They change how abilities, passives and basic attacks work, or link two classes. Each is Common, Rare or Epic and has up to three ranks (a few have one).

- A pick comes from clearing a floor, clearing the boss, silver chests, and the shop. Copper chests and the shop offer rank-ups.
- Essences last for the run only.
- Epic Essences must be unlocked in the Sanctum before they can be offered.

## Floors and rooms

Each floor is one connected world of 10 to 20 rooms generated from the seed. The party walks through doors, and the fight starts when the walk ends. A map shows the rooms found so far.

- **Room types:** Combat, Elite, Treasure (a chest), Shop, Boss and Exit. Elites start on floor 3.
- **Chests:** each non-boss floor schedules silver (new Essence), copper (rank-up) and gold (gear) chests. Chests are guarded. A Shop floor has no silver chest.
- **Shop:** every other floor. Two gear upgrades for Faith; an Essence, a Rank Up and two temporary buffs for Gems. Buffs last 5 rooms.
- **Crystal and quota:** teleporting up needs the crystal found and the kill quota met.
- **Floors:** floor 10 is the boss floor and clearing it wins the run.
- **No Rest rooms** and no Event rooms.

## Enemies and bosses

| Enemy | Role | Notes |
|---|---|---|
| Grunt | Melee | Filler, appears everywhere |
| Archer | Ranged | Back row, shoots from distance |
| Brute | Tank, taunts | Crushing Blow: a 1.5 s telegraphed heavy hit on a locked target (red ring), 12 s cooldown, staggered openers; stands still until it lands. Divine Shield negates it |
| Shaman | Healer | Priority target; a lone Shaman attacks instead of healing itself |
| Goblin Champion | Boss (floor 10) | See below |
| War Banner | Objective | Phase 3 banner; never moves or attacks |

Elites are a normal pack plus one buffed unit. Archers and Shamans appear in packs by weight (`enemyWeights`).

### Goblin Champion (floor 10 boss, all DRAFT)
A single large enemy with a boss bar and telegraphs. **Crushing Strike**: heavy single-target blow on a locked target (14 s). **Sweeping Cleave**: wide axe sweep hitting every hero in the radius (11 s). **Call Reinforcements** at 70% and 40% health: goblins arrive in groups, never more than four of its callers alive.
- **Phase 2 (below 70%):** its special attacks come faster and overlap; Crushing Strike marks the hero with the least maximum health.
- **Phase 3 (below 40%):** it raises a War Banner and takes 60% less damage while the banner stands (the party must break it; Divine Smite helps), and its damage rises 10% every 8 s.

## Economy

| Currency | Earned from | Spent on | Keeps after the run? |
|---|---|---|---|
| Faith | Cleared rooms, chests and kills during a run | Shop gear; between runs, gear levels, Sanctum unlocks and class upgrades | Yes |
| Gems | Rooms won and chests | Shop Essences, rank-ups and buffs | No |

Vows raise the Faith and XP a run pays.

### Gear
Two slots per hero (weapon: Damage, armor: Health), permanent per class and slot. Each level adds 10% of the class's base stat. Gear comes from Elite clears, gold chests, the boss and the shop, and can be bought with Faith between runs. The player chooses which hero receives found gear.
- **Upgrade chance:** a level is guaranteed while it is no higher than the floor number. Past that the chance is 0.6 to the power of the levels over, never below 5%. Shop gear always succeeds.
- Clearing the boss upgrades every party member, each on their own chance.

### Company Office
A full-screen page between runs with tabs: Heroes, Equipment, Sanctum, Vows, Expedition Report and Settings.
- **Sanctum:** Deeper Gauge (larger miracle gauge), Opening Blessing (free Essence picks at the start), stat unlocks that then grow with hero level, and Epic Essence unlocks.
- **Vows:** optional difficulty modifiers unlocked by best floor (Hasted Foes, Iron Hide, No Shop, Heavy Blows, Fragile Faith). Each adds heat; heat raises Faith and XP, capped at double.

### Persistence
Save slots with an autosaved run in each, plus best floor, Faith, purchases, gear, hero XP, class upgrades, vows and settings. Settings has a two-tap reset-progress button.

## Screens

Title -> Load Save Data -> Company Office -> Expedition (room view; party strip with health and ability buttons; dungeon map; hero skill panel; miracle buttons and gauge; speed, Auto and Auto-mode buttons; pause) -> Run results card (cause of death, floor reached, rooms cleared, kills, Faith earned, best floor, hero XP; Company Office and New Run buttons). Every screen works with mouse or touch.

The run's seed is **not** shown to players on any screen.

## How-to-play help

Required. Draft wording is fine; the director edits it later.

- **How-to-play panel:** the Company Office must show a short how-to-play panel, 4 lines at most.
- **First-run tooltips:** the first time a player reaches each of these, a short dismissible tip must explain it: choosing the party, an Essence pick, miracles, and the crystal and kill quota. A dismissed tip does not return.

## Art, animation and audio

2D chibi sprites for heroes and enemies with code-driven motion (idle, walk, attack, hurt, KO), per-class illustrations on the Heroes screen, KO sprites for every enemy, fox spirit summons. Rooms are a textured goblin cave, framed in darkness with haze; theme colours per room type. Title and Company Office art come from the director. Placeholder icons (the HUD icon set) stand in for ability art. Sprites are generated with AI tools under the director's direction and listed in `reports/assets/register.md`. Audio: menu and combat music with volume settings.

## Technical design

- `src/core/`: pure rules, no Phaser imports (lint-enforced), deterministic at 30 ticks per second.
- `src/game/`: Phaser scenes and HUD. `src/ui/`: DOM menus.
- `data/*.csv`: tunable values; `npm run data` generates `src/data/generated/`.
- Touch devices cap at 30 fps and 1.5x pixel ratio.

## Debugging and testing tools

These are for development, not player features: all randomness runs from a seed that can be set with `?seed=N`; the tuning menu; the floor-10 start; headless `npm run fight` and `npm run soak`.

## Narrative

The player is a goddess running a staffing agency for heroes. The Architect, the tower's keeper, is an idea for later; no further story text is planned for the current build.

## Scope

**Cut or dropped:** in-run stat ranks (replaced by Essences), Rest rooms for now, Swarmling and Warden enemies, room modifiers, seed display and seed entry, Unreal systems and jam deliverables.

**Ideas, not requirements** (do not build until moved out of this list): Event rooms, trigger-mode choices for Auto, ability icons and effects, relics, more heroes and bosses, floors beyond 10, ability changes per class branch, target-priority lists, audio pass.
