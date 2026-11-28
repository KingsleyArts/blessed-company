> **DRAFT rewrite of `docs/gdd.md`, prepared Nov 27, 2026 for the director.** It is not in `docs/`: the director reviews it and replaces `docs/gdd.md` (or merges pieces). Sources: the build on `main` (1393475), `docs/DESIGN-DECISIONS.md` sections 1-10, and `reports/gdd-update-proposals.md`. The gear upgrade chance formula is **set** (director, Nov 27). Every other number marked DRAFT is a placeholder to tune in play. Items marked CHECK could not be confirmed from the code and need the director's eye.

# Blessed Company: Game Design Document

Rewritten Nov 27, 2026 · Kingsley

## Overview

Blessed Company is a party-building, auto-combat tower climber for phones and desktop browsers. The player is a goddess running a staffing agency for heroes: she sends a small party up a procedurally generated tower, decides where it goes next and when to step in with miracles and abilities, and spends what the party earns to make the next expedition stronger. Combat runs on its own; the player's attention goes to routes, timing and spending.

Pitch: a deep-dungeon climb rebuilt as an incremental auto-battler. Every run pays out, and the tower gets a little easier each time you go back in.

Platform: Phaser 3 + TypeScript web build, played in a browser on desktop or phone (touch and mouse). One `data/*.csv` set holds every tunable value; the combat rules are deterministic and run headless for tests and balance soaks.

## Core loop

Title -> Temple (spend Faith) -> Expedition: enter a floor -> walk room to room (fight, loot) -> find the crystal and meet the kill quota -> teleport up to the next floor -> ... -> boss on floor 10 -> run ends (wipe, abandon or victory) -> run results -> Temple -> new run.

- The player decides: which party goes, which room next, when to teleport, which hero gets found gear, when to fire a miracle or tap an ability, and what to buy with Essence in the sidebar. Between runs: what to buy at the Temple.
- Every run, won or lost, ends back at the Temple with Faith to spend.
- Auto mode can walk the floor, pick rooms (Safe, Balanced or Greedy) and cast abilities, so a run can be watched hands-off. Manual movement or a room click turns Auto off.

## Heroes

Six classes, party of three active heroes (a fourth slot is reserved in the HUD and arrives later). A new game starts with the Priestess. All six are selectable on the Heroes screen, which holds each hero's sheet (stats, passive, active, skill text), the party bar and large illustrations.

Each hero has a basic auto attack (or heal), one **passive** that is always on, and one **active** on a cooldown. Class kits (all DRAFT, `data/ClassData.csv`, `AbilityData.csv`):

| Class | Role | Passive | Active |
|---|---|---|---|
| Warrior | Tank | Steel Arc: a periodic wide swing | Taunt: raises threat on every enemy and forces them onto the Warrior (8 s) |
| Barbarian | Tank | Primal Fury: below half health, +30% attack speed and 20% lifesteal | Bloodrush: charges the enemy attacking a vulnerable ally (8 s) |
| Assassin | Melee DPS | Flanker: +30% damage to an enemy attacking another hero | Execute |
| Mage | Ranged DPS | Arcane Momentum: each bolt on the same target adds 5% damage, up to 5 stacks | Arcane Bloom: ground-aimed area strike, 3x damage, radius 300, 9 s |
| Priestess | Healer | Mercy: overheal becomes a shield | Healing Chorus: group heal |
| Summoner | Healer / ranged | Standing Spirit: a spirit that follows and heals allies | Greater Spirit: a stronger spirit that lasts between fights |

Stats per hero: Damage, Attack Speed, Health, plus Threat (tanks), Defense, Crit Chance and Factor, Health Regen, Cooldown Reduction, Range, Heal Power, Spirit Damage and Spirit Duration, as the class allows (`StatDef.csv`). Unlocks and ranks are bought with Faith at the Temple and Essence in the sidebar (see Economy). Hero levels do not exist; growth is stats and gear.

### Using abilities
- The ability button on each portrait fills as its cooldown runs; tap it when full to cast. Tapping the portrait only selects the hero and opens the Essence menu.
- With **Auto** on, heroes cast their actives by themselves (default trigger: when ready). With Auto off, the player casts them.
- A tapped active interrupts only the hero's own auto attack or heal wind-up and fires at once. An active never interrupts another active.
- Ground-aimed actives (Arcane Bloom): tap the button, then tap the room to aim; the aim ring shows the radius. Auto aims at the thickest cluster in Range.
- Cooldown timers hold between rooms: they do not restart on entering a room. The tank's active (Taunt) is ready at the start of every room, so threat is set before the pack arrives.

## Combat

Real-time, 30 simulation ticks per second, deterministic from the seed. Readability is the main design goal: a player must see why a fight was won or lost.

- **Movement and formation.** Tanks go front and grab enemies, melee close on their target, ranged heroes keep distance, the Priestess stays farthest back. A healer with nobody to heal closes in and casts Searing Light; healers walk to a hurt ally who is out of Range, a low tank takes priority. Enemies with ranged attacks hold their distance.
- **Threat.** Enemies keep a threat table: damage dealt times the dealer's Threat. The Warrior starts at 1.5x; the Barbarian is a tank with a lower multiplier. Taunt spikes threat and forces attacks. Healing generates threat. The tank attacks the enemy it has the lowest threat on, so it spreads threat across the pack.
- **Casting.** Mage, Priestess and Summoner basic attacks are casts with projectiles. Enemies telegraph heavy attacks with a windup and a ring on the locked target.
- **Attrition.** Health carries over between fights. After a fight the Priestess revives fallen heroes at 1 HP; with no living Priestess there is no revive. There are no Rest rooms for now (director, Nov 28), so the Priestess is the only recovery. A party wipe ends the run.
- **Enrage.** Enemy damage ramps up after a set time in a fight.
- **Scaling.** Enemy health and damage are x1.25 per floor (health and damage growth are tunable separately), with a boss spike. An overall enemy multiplier (currently 1.3) is the main balance lever.
- **Miracles.** A gauge fills as the party hits and heals (0.2 per hit, DRAFT). It pays for Divine Healing (heal one hero), Divine Shield (a hero takes no damage for 5 s; it also negates a Crushing Blow) and Divine Smite (ground-aimed area, radius 300). Tap the miracle, then tap the hero or the ground. They work between fights too when the gauge can pay.

### Readability tools
Floating numbers by type (merged into one total per unit when crowded), fewer health bars (enemies show when hit, heroes when low), foot rings (gold party, red enemies), cast and cooldown bars, telegraph rings, a boss bar, a speed toggle, the Expedition Report (damage dealt by hero and source), and a pause menu with the testing tools below.

## Floors and rooms

Each floor is one connected world of 10 to 20 rooms (the first floor is a smaller tutorial), generated from the seed. The party walks through doors; the old room darkens and the new one brightens as it enters, and the fight starts when the walk ends. A map shows the rooms found so far.

- **Room types:** Combat, Elite, Treasure, Boss and an Exit (the crystal room). Combat, Elite and Treasure are rolled by weight (floors 1-2: 55 / 10 / 15; floor 3 and deeper: 45 / 20 / 10, renormalized; DRAFT, `floorGenerator.ts`). Elites start on floor 3 and are never the only way forward. **No Rest rooms for now** (director, Nov 28). Event rooms and room modifiers are not built.
- **Crystal and quota.** A teleport crystal hides in a random room. Teleporting up needs the crystal found and the kill quota met (about 40% of the floor's enemies). The player chooses to explore fully for treasure, Essence and elites, or rush upward.
- **Start.** The Priestess starts with the player (director, Nov 28); there is no rescue room.
- **Seeds.** Each floor has its own seed stream (seed + floor number). Same seed, same map; combat and loot still vary. The seed is shown on the results card.
- **Boss every 10 floors.** The jam-era "floor limit" is gone: floors are unlimited, score is best floor reached.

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

Three currencies (director, Nov 17-18; the code keeps older internal names, see DESIGN-DECISIONS section 9):

| Currency | Earned from | Spent on | Keeps after the run? |
|---|---|---|---|
| Essence | Kills and cleared rooms (more for Elite and Boss) | Stat ranks from the run sidebar (the Essence menu), any time | No |
| Faith | Paid when a run ends, more for deeper floors | The Temple: blessings, stat unlocks, Party Luck | Yes, even after a wipe or an abandon |
| Gold | Nothing yet (no source earns it) | The equipment shop, deferred until after the course ends (director, Nov 28) | n/a |

### Gear
Two slots per hero (weapon: Damage, armor: Health). Levels are **permanent per class and slot** and kept even when the hero is benched. A weapon level adds +10% of the class's base Damage; an armor level adds +10% of its base Health.
- **Drops.** Every Treasure room, Elite clear and Boss clear drops one upgrade. The player chooses which hero it goes to; Auto does not assign gear. The banner shows each hero's chance and a short line says what landed. The Equipment tab shows levels gained.
- **Upgrade chance (set, director, Nov 27).** A slot is guaranteed its next level while that level is no higher than the floor number. Past that, the chance is 0.6 to the power of the levels over, never below 5%. Floor 3: a slot at level 2 is guaranteed, at level 3 it is 60%, at level 4 it is 36%, and so on. This is the Deep Dungeon rule: reaching deeper floors makes old gear catch up. Levels past the floor's range are slow, not blocked.
- **Boss reward.** Clearing the floor-10 boss upgrades every party member, each rolled on its own chance.
- Balance sheet for floors 1-10: `reports/balance/gear-upgrade.md`.

### The Temple
A full-screen page between runs (tabs: Temple Blessings, Expedition Report, Heroes, Equipment, Settings); not an explorable place. Pre-run it shows only the top bar's currencies. It sells stat unlocks (tier 1 stats appear in the sidebar once unlocked), ranks, class unlocks and the Party Luck bonuses (per Kill and per Room, both currencies, capped at +100%). A failed run always pays Faith, so every run buys something.

Pacing targets: a first failed run earns enough for two or three cheap purchases; rank 1 of any item costs less than one average run's income; a fresh Warrior and Mage party hits a wall around floor 3-4 on run one, and two or three Temple visits clear it (the soak bot measures this).

### Persistence
Save slots on a Load Save Data screen, an autosaved run in each slot (Continue on the title), best floor, Faith, Temple purchases, permanent gear levels, unlocks and settings. A two-click reset-progress button lives in Settings.

## Screens

Title (art from the director; Continue, Settings, Quit) -> Load Save Data -> Temple (tabs above; Heroes screen with large illustrations and a three-slot party bar) -> Expedition (room view with chibi hero and enemy sprites; portrait strip with HP and the ability button per hero, reserving a fourth slot; dungeon map; Essence sidebar; miracle buttons and vertical gauge over the room's lower left; Auto button and three Auto-mode buttons; Ascend and Teleport; pause) -> Run results card (cause of death, floor reached, best floor, Essence lost, Faith kept, seed; Temple and New run buttons). Every screen works with mouse or touch.

## Art, animation and audio

2D chibi sprites for heroes and enemies with code-driven motion (idle, walk, attack, hurt, KO), per-class illustrations on the Heroes screen, KO sprites for every enemy, fox spirit summons. Rooms are a textured goblin cave, framed in darkness with haze; theme colours per room type. Title and Temple art come from the director. Placeholder icons (the HUD icon set) stand in for ability art. Sprites are generated with AI tools under the director's direction and listed in `reports/assets/register.md`. Audio: menu and combat music with volume settings.

## Technical design

- `src/core/`: pure rules (stat resolver, event bus, floor generator, combat sim, run flow, essence, temple, gear). No Phaser imports (lint-enforced). Deterministic at 30 ticks/s; new behaviours are CombatConfig flags that only RunManager turns on, so the Unreal parity fixtures (`spec-tests/`) stay valid.
- `src/game/`: Phaser scenes and the HUD (canvas). `src/ui/`: DOM overlays (Temple, menus).
- `data/*.csv`: every tunable value; `npm run data` generates `src/data/generated/`.
- Tools: `npm test`, `npm run fight` (one headless fight), `npm run soak` (headless run bot), a floor-10 debug start, and the testing menu.
- All randomness goes through one seeded RNG.
- Battery: touch devices cap at 30 fps and 1.5x pixel ratio, with idle frame pacing.

### Testing menu (pause, testing builds only)
Tabs Heroes, Enemies, Party and miracles, Room and readability; one unit's block at a time. Values are absolute (damage, HP, seconds), saved on the device until reset. Per hero: attack damage and swing or cast time, ability power, cooldown and cast time. Per enemy (including the Champion): swing time, each ability's cooldown, windup, first use and recovery, plus the Champion's reinforcement cast time, repeat interval and enrage step. Shared: enemy multiplier, floor growth, cast time scale, party healing, miracle costs and radius, sprite sizes, readability toggles.

## Scope

**Built:** six heroes with passives and actives, Auto and manual play, miracles, procedural connected floors, crystal and quota, Elites from floor 3, the Goblin Champion at floor 10, permanent gear with the set upgrade chance, the Temple, save slots, expedition report, testing menu, phone build.

**Next (director's order, update as needed):** the fourth hero slot and party size four; real ability icons and VFX; trigger-mode unlocks; Event rooms; stat tiers 2 and 3; relics; more bosses and floors beyond 10; seed entry on the title screen; the Architect and tower story; audio pass.

**Cut or dropped:** Swarmling and Warden enemies, room modifiers, Unreal systems (GAS, UMG, Paper2D, Niagara), jam deliverables (asset declaration, packaged Windows build, schedule gates), the Focus-bar resource prototype (branch `focus-prototype`, unmerged), the ability-cast queue, Rage and Fireball (rows kept as unused data).

## Narrative

The tower's keeper is The Architect, who protects the world by sacrificing millions through an array of towers. The party is one more group sent in to be lost; the meta loop doubles as the story: each failed run feeds the tower, each return gets the party closer. The Architect is planned for the top of the tower. Current story text: a title card and the run-over card; tower lines and the Architect's portrait are open.

## Under consideration: roguelite pivot for in-run power (director, Nov 28, undecided)

Replace the Essence sidebar (buying stat ranks during the run) with **pick 1 of 3 cards** for in-run upgrades. Everything else stays: the Temple and Faith, permanent gear, heroes, floors, miracles, bosses, saves. Only where a run's power comes from changes.

Direction: cards focus on **class synergy** and on **altering how abilities work** (not flat stat ranks). Examples to explore, none designed yet: an upgrade that turns Arcane Bloom into a lingering field, a Warrior card that makes Taunt pull enemies together for the Mage's Bloom, a Priestess card that spends Mercy shields as damage, a Barbarian card that lets Bloodrush chain.

Open design questions for this pivot:
- **When cards are offered** (after each cleared room, on floor change, from Elite and Boss clears; how many picks per floor) and whether rerolls exist.
- **Card pool:** per class, cross-class synergy cards that appear only when both classes are in the party, and generic cards; rarity tiers; whether a card can be offered twice (stacking) or upgrades itself.
- **Effect on the economy:** Essence is no longer spent in run, so it needs a new job or goes away (Faith and gear stay); the Essence sidebar, the stat ranks it buys, Party Luck's Essence bonuses and the Essence-per-kill payouts all change.
- **Temple link:** do Temple unlocks add cards to the pool or add slots, instead of raising stat ranks?
- **Tech note:** passives and actives are already data-driven (ability rows plus effect rows, CombatConfig flags), so card effects fit as modifiers on those rows; the work is a card data table, the pick screen, a run-state list of taken cards, and combat hooks for the new ability behaviours. Tuning menus and the soak bot would need card support.

Until decided, the draft keeps the Essence sidebar as the in-run power source.

## Risks and open questions

1. Roguelite pivot: yes or no, and if yes the card rules above.
2. How is the Assassin obtained, and how are the other classes unlocked now there is no rescue?
3. When does the fourth hero slot open (a Temple unlock, a floor, a reward)?
4. When do Rest rooms (or another recovery) come back, now the Priestess is the only healing between fights?
5. Which DRAFT numbers are final: passives, actives, Champion, miracle costs, Faith payout, enemy multiplier 1.3, floor growth 1.25.
6. Endless scaling past floor 10 versus a loop with a harder boss.
7. Is the Architect seen in the game or only heard?
8. Does the Arcane Bloom start-of-fight lockout (not ready until its cooldown runs, decided Nov 24) stay, now that the tank's Taunt is always ready?
9. Auto ability triggers: keep "when ready" only, or bring back the four trigger modes (On cooldown, Save for boss or elite, Pack is large, Ally is low) as Temple unlocks.
