# GDD update draft (Dec 16, 2026; for the director to edit into `docs/gdd.md`)

`docs/gdd.md` was last updated Dec 5. This draft brings it up to the `beta` branch as of Dec 16: Phase 8 (class gear, sockets, Sigils), the Dec 15 economy changes and the Dec 16 fixes are in. It follows the GDD's own sections. Each part says **Replace**, **Add** or **Remove**, and gives wording ready to paste. Numbers are DRAFT unless they say otherwise. Facts were checked against the rules spec (`reports/handoff/rules-spec/`), which was written from the code. Terrain hexes are left out on purpose: they are built but switched off (`TerrainRoomChance` 0).

Sources: the rules spec, the commit log since Dec 5, `reports/plans/revamp-phases.md`, `reports/plans/gear-and-sockets-draft.md`, `reports/balance/economy-review-2026-12-15.md` and `data/*.csv`.

**What changed in this draft since Dec 14:** Gear, Sockets and Sigils (new section under Economy), the Shop and Faith rows, floor scaling (1.17), Elites (corrected against the code: floor 3 and up, at most one per route), Epic Essence unlocks, Sanctum, Persistence, Scope.

---

## Header line
**Replace** "Updated Dec 5, 2026" with "Updated Dec 16, 2026".

## Overview
**Replace** the first paragraph's middle sentence with:

> She sends a small party up a procedurally generated tower, places it at the start of each fight, chooses which door to take next, and spends what the party earns to make the next expedition stronger. Combat and abilities run on their own; the player's attention goes to placement, routes and spending.

**Replace** the pitch with:

> Pitch: a tactical auto-battler climb. Place your heroes, watch the fight play out, pick your next room by its reward, and come back stronger. Every run pays out.

## Core loop
**Replace** with:

> Title -> Load Save Data -> Company Office (party, recruitment, upgrades, vows) -> Expedition: on entering each fight room the game pauses for placement, then the fight runs by itself -> pick the next door by the reward it shows (Gold, Essence, Gear, Recovery or Shop) -> after 8 rooms the floor is cleared and the party ascends -> boss on floor 10 -> run results -> Company Office -> new run.
>
> - The player decides which party goes, where each hero stands at the start of every fight, which door to take, which Essence to take, which class gets gear, what to buy at the shop, and when to spend the gauge on a group buff. Between runs: recruitment, sockets and Sigils, Sanctum unlocks and vows.
> - A run ends on a party wipe, on giving up, or by clearing floor 10 (victory). There is no death penalty: a hero who falls is back for the next expedition.
> - A new company plays two short Training expeditions first (see New-player flow).

## Heroes
**Replace** the opening paragraph and class table with:

> The company is a roster of 20 named heroes, four in each of five basic classes. A party is 3 heroes at the start; a fourth slot opens for good on clearing floor 3. A new company owns Bram (Fighter), Elowen (Healer) and Liriel (Caster); Fenna (Archer) and Nadira (Rogue) join after Training 1, and the rest are recruited (see Recruitment).
>
> Each hero has a basic attack (or heal), one active ability that fires by itself, the class passive, and one personal passive of their own. Kits live in `art/roster/roster.xlsx` and are imported into `data/CharacterData.csv`, `BasicClassData.csv`, `PassiveData.csv` and `SkillText.csv`.
>
> | Class | Reach (hexes) | Active (fires by itself) | Class passive |
> |---|---|---|---|
> | Fighter | 1 | Shield Brace: 30% less damage for 4 s, cast only with an enemy in reach | Shield Wall: allies on the hexes next to him take 15% less damage |
> | Healer | 3 | Soothing Wave: heals the whole party once an ally is below 70% (12 s) | Lingering Remedy |
> | Caster | 3 | Mana Burst: slows enemies round the target by 30% for 2 s, then area damage | Overcharge |
> | Archer | 3 | Pinning Shot: slows the weakest enemy in reach by 50% for 2 s, then a 2.2x hit | Steady Aim: +20% damage while no enemy stands next to her |
> | Rogue | 1 | Shadowstep: leaps beside the weakest enemy within 3 hexes, then a 2.5x strike | Momentum |
>
> | Class | Heroes (starter first) |
> |---|---|
> | Fighter | Bram, Kestra, Maren, Tamsin |
> | Healer | Elowen, Nerys, Solenne, Oren |
> | Caster | Liriel, Wren, Zahra, Ilan |
> | Archer | Fenna, Celeste, Kaya, Rook |
> | Rogue | Nadira, Lark, Vesper, Jory |
>
> Each hero carries a hidden gender tag (Male or Female) that only Essence text reads, to write he/him/his or she/her/hers.
>
> **Advanced classes.** The six earlier classes (Warrior, Barbarian, Assassin, Mage, Priestess, Summoner) and the Dragoon cannot be picked. They are planned as promotions of the basic classes (revamp Phase 7, not built).

**Replace** "Dragoon (not yet built)" with "Dragoon". It was added on Dec 6 with its lance, Dragon Dive and art, but it is not pickable now (see Advanced classes). If the Dragoon section stays, move it under a heading for the planned advanced classes. Also add: Dragon Dive lands in a 1-hex area.

### Using abilities
**Replace** the whole subsection with:

> Every active fires by itself when its condition is met; the player does not cast abilities. There is no Auto button. Area abilities cover whole hexes (radius 1 for most, 2 for the Champion's Sweeping Cleave). Cooldown timers hold between rooms.

### Levels and class upgrades
**Replace** with:

> - Every hero on an expedition earns XP, win or lose; benched heroes earn 25%. Each roster hero levels on their own.
> - Levels give small growth in Damage, Health and Attack Speed. The cap is 10; XP past it is banked.
> - **Class branches are on hold.** In the build, the level-10 branch (800 Faith, cap raised to 20, a stat boost) exists only for the Warrior, Mage, Priestess and Assassin. Those classes are no longer pickable, and the five basic classes have no branches. So no roster hero can take a branch, and every roster hero stops at level 10. OPEN: fold this into Phase 7 promotion (basic class -> advanced class at level 10), or give the basic classes branches of their own.

## Recruitment (new section, after Heroes)
**Add**:

> **Renown** is earned per run: 1 per room, 2 per Elite, 5 per floor cleared, 5 per new deepest floor, 10 per boss and 10 for victory. Renown turns into **permits**: the first costs 20 Renown, and each one after costs 8 more than the last (`data/ProgressionData.csv`).
> - **Standard recruitment** (1 permit): three different candidates the company does not own, preferring different classes. The offer is saved the moment it is drawn, so reloading cannot reroll it.
> - **Direct hire** (3 permits): exactly the hero you want.
> - The Office has a Recruit tab showing permits, Renown progress, the offer and every hero's state.
> - OPEN: a couple of permits from milestones (which milestones is undecided).

## New-player flow (new section, or fold into How-to-play help)
**Add**:

> - **Training 1:** five set rooms with Bram, Elowen and Liriel at 0.8x enemy strength. It covers placement and intent arrows, guarding the Caster, Shield Wall, picking targets, and finishing a run. A lost fight never ends Training: the coach explains who fell first and what to change, and Try Again replays the room. At the end, Fenna and Nadira join.
> - **Training 2:** the Office walks the player through changing the party (Begin Training 2 waits until the party holds a hero who was not in Training 1), then three short rooms.
> - Finishing both Trainings grants the first permit and opens recruitment. Skip Training gives the same start. Training pays no Faith, XP, best floor or Renown.
> - Rooms and tips are the `Stage` rows of `data/TutorialData.csv`.

## Combat
**Replace** the bullets for Movement, Threat, Attrition and Miracles. Keep Casting, Enrage and Scaling, with the change below.

> - **Hex grid.** Every fight room is a pointy-top hex grid. Units stand on hex centres and walk one hex at a time, round other units; they do not attack mid-step. Reach is whole hexes: melee 1, Healer, Caster and Archer 3, enemy Shaman 2. Ranged units stand their ground and do not kite.
> - **Placement.** On entering a fight room the game pauses. Enemies stand on their hexes; the party's zone is the third of the room nearest the entry door. The player drags or clicks heroes onto free zone hexes, then presses Start Fight. Placement shows:
>   - red arrows from each enemy to the hero it will attack first, and blue arrows from each hero to their first target (purple where two aim at each other), live as heroes move;
>   - a light-blue ring on each hero covered by a Fighter's Shield Wall, plus a fainter outer ring for the hexes Wide Wall adds;
>   - under every hero whose passive depends on position, its state: green while it works, grey with the reason while it does not.
> - **Targeting.** There is no threat or aggro. An enemy picks the hero with the strongest pull, which is its role weight divided by distance; ranged enemies lean toward the backline. Every unit keeps its target until it dies. A unit boxed out of its target for 1 s picks another. Heroes only ever attack their own target.
> - **Attrition.** Health carries over between fights. There is no free revive after a fight; Recovery rooms, healing and potions are the way back. The Exit-room revive after the boss stays. A party wipe ends the run.
> - **Group buffs (replace miracles).** The gauge fills as the party hits and heals. Three buffs are on offer at a time from a pool of 12 (`data/BuffData.csv`); tap one (or Q, E, R) to use it. Up to 3 timed buffs run at once, each lasting 1 to 3 rooms, and a used buff is replaced by a different one. Each offer rolls a strength tier (Small, Standard, Great), which sets its cost of 5 to 100 gauge.
>   - Offense: Battle Fury, Quickened Blades, Keen Edge, Hastened Spirits, Divine Smite.
>   - Defense: Stone Skin, Divine Shield, Warding Light.
>   - Sustain: Gentle Mending, Divine Healing, Spoils of War, Vampiric Edge.
> - **Heal on kill** is not always on. It is only the Spoils of War buff: while it runs, each enemy that dies heals every hero for a share of its health.

**Replace** in Scaling: "x1.25 per floor" -> "x1.17 per floor" (Dec 14: a party with gear in the middle of its band can reach floor 10). Also "currently 1.3" -> "currently 1.1 in the live game (soaks and tests still run at 1.3)".

**Add** to Readability tools:

> the combat Meter (a collapsible right-side tab: damage dealt, damage taken, healing and kills per hero), and the Heroes side tab under it with hero tabs along the bottom (only one side panel is open at a time).

## Essences
**Add** after the first paragraph:

> Each basic class has its own Essences, shared by every hero of that class, plus synergy Essences that link two classes and party Essences. The pool added on Dec 12 has 93: 76 class, 11 synergy and 6 party. Essences that stack a debuff keep their own counters (Exposing Cuts and Envenomed stack separately from Sundering Blows and Poisoned Edges).

**Replace** "Epic Essences must be unlocked in the Sanctum before they can be offered." with:

> Epic Essences must be unlocked in the Sanctum (600 Faith each) before they can be offered. The Sanctum lists the Epics of every class the company has a hero of, plus the party ones. A class can hold one Epic per run.

**Replace** "A pick comes from clearing a floor, clearing the boss, silver chests, and the shop. Copper chests and the shop offer rank-ups." with:

> A pick comes from Essence rooms (an Elite Essence room offers rarer ones), clearing the boss, and the shop. A rank-up Essence room and the shop offer rank-ups.

## Floors and rooms
**Replace** the section with:

> Each floor is a route of 8 rooms generated from the seed. Every room before the last has two or three doors, and each door shows the reward behind it. The way back is walled off. Clearing the 8th room clears the floor; Ascend is a button at the bottom of the screen. There is no mini-map, crystal hunt or kill quota.
>
> - **Rewards on a door:** Gold, Essence, Gear, Recovery and Shop. Recovery and Shop rooms have no fight; every other room does. Gold rooms pay 1.5x the old combat gold, and other rooms pay no gold. Reward weights are 35/25/20/20 (DRAFT).
> - **Elite** is a modifier on a fight room, shown as a red ring round the reward icon. It brings a tougher pack and a double reward. Elites start on floor 3, and a route holds at most one. Each floor tries to offer one between 30% and 70% of the way through, but a route can end up without one (OPEN, rules spec K7: guarantee it or not).
> - **Recovery rooms:** the party picks one of two: revive one fallen hero at half health, or heal every living hero by half. They are about 1 in 5 doors, never before room 3, never in the last room, and never the only door.
> - **Shop:** can appear on every non-boss floor, as an optional door that is never first or last.
> - Floor 10 is the boss floor, and clearing it wins the run.
> - No Event rooms.

## Enemies and bosses
**Add** this row to the table, after Grunt:

> | Cutthroat | Melee flanker | From floor 2, Grunts in a room's opening pack can be Cutthroats (35% each, at most 2 per room). Its pull toward a frontline hero is cut to 0.25x, so it walks past the tank for the backline. Purple-tinted goblin, 80 health, 9 damage, 1.2 attacks per second |

**Replace** the Brute's notes with:

> Crushing Blow: a 1.5 s telegraphed heavy hit on a locked target (red ring) for 25% of the target's max health, then defense. It stays on the hero it was aimed at. 12 s cooldown, staggered openers; the Brute stands still until it lands.

**Replace** "Divine Shield negates it" with:

> The Divine Shield buff gives each hero an absorb shield worth 30% of their max health at Standard strength (18% Small, 45% Great) for 20 s. A Crushing Blow is 25% of max health before defense, so a fresh Standard or Great shield soaks it whole and a Small one soaks most of it. Warding Light (less damage taken) also reduces it.

(The old miracle Divine Shield made a hero take no damage at all. That rule is still in the sim but nothing turns it on now.)

**Add** after the table:

> **Spawn patterns.** A room's opening pack stands in one of three layouts: **Front** (across the room from the party, weight 50), **Pincer** (two groups on the party's flanks, weight 30, from floor 1; placement shows "Pincer: enemies on both flanks") or **Scattered** (anywhere away from the party, weight 20). Training and boss rooms always use Scattered. Values are in `data/PlacementData.csv`.

## Economy
**Replace** the Gems row and the Shop text with:

> | Gems | Rooms won | Shop Essences, rank-ups, perks and potions | No |
>
> **Shop:** gold buys the two gear upgrades (40 each) and, on about 1 floor in 10, a Sigil (a flat 250). Gems buy an Essence (12), a Rank Up (20), perks and potions. Gear, Essence and Rank Up prices rise 10% per floor; the Sigil, perks and potions do not.
> - **Bought gear always lands**, up to the cap; found gear rolls its chance. Gear no class in the party can gain is not for sale.
> - **Perks** last the whole run and stack up to 5 times: Might (+5% damage), Ward (-5% damage taken) and Vigor (+8% healing). Each costs 8 gems plus 25% more per stack owned. Two of the three are on offer each floor.
> - **Potion belt:** 6 gems buy 2 charges, and the belt holds 6. When a hero falls below 35% health, a charge heals 40% of their max health automatically.

**Replace** in the Faith row: "Cleared rooms, chests and kills during a run" -> "Gold from a run's rooms, banked as it is earned; gold spent at the shop comes back out". Spent on -> "Sanctum upgrades, stat unlocks and Epic Essence unlocks". Gear levels cannot be bought with Faith.

**Replace** the whole Gear subsection with:

> ### Gear
> Gear belongs to the **class**, not the hero: each of the five classes has a weapon (Damage) and an armor (Health) that every hero of that class uses, so a new or benched hero is never behind. Levels are permanent, and each adds 5% of the class's base stat.
> - **Bands:** each dungeon adds 20 levels to the cap and fills only its own band. With one dungeon the cap is 20 (+100%).
> - **Where it comes from:** Gear rooms (two pieces from an Elite), the boss (every class in the party, each on its own chance) and the shop. The player picks which class gets a piece.
> - **Upgrade chance:** found gear lands for sure while the piece is at or below twice the floor number. Past that the chance is 0.6 to the power of the levels over, never below 5%. Bought gear always lands.
>
> ### Sockets and Sigils
> - **Sockets** belong to one hero's piece. At its cap, a piece can open one socket (a second from dungeon 3, not built). The hero's own piece then counts 4 levels less, and the class may climb 4 levels higher, so the hero climbs back to full strength.
> - **Sigils** are lasting passive effects, one per socket, for that hero only. Weapon Sigils are offensive, armor Sigils defensive or supportive. A hero cannot carry two of the same type. Moving one is free (OPEN: a Faith fee).
> - **Ranks:** a Sigil gains a rank for every 40 rooms its hero clears with it socketed, up to rank 10. Each rank adds 5% of its main value, and rank 10 opens a second effect.
> - **Copies:** every Sigil found is its own item, and spares stack in the collection. A spare can be merged into another of its type for its progress plus one rank (two taps to confirm).
> - **Where they come from:** the boss (sure on the first clear, 25% after), Elites (3%) and the shop. A drop is a type the company does not own yet, while there is one.
>
> | Weapon Sigil | Rank 1 | Rank 10 adds |
> |---|---|---|
> | Severing Edge | Every 4th hit on the same enemy opens a wound: 3% of its max health per second for 4 s | Wounds stack up to 3 |
> | Chain Spark | A kill arcs to the nearest enemy within 2 hexes for 50% of the killing blow | The arc can jump twice |
> | Hunter's Mark | The hero's first target each fight takes +8% damage from the whole party | The mark moves on when its target dies |
> | Opening Strike | The first hit of each fight deals +60% damage | It also stuns for 1 s |
> | Vanguard's Call | +10% damage while no ally stands between this hero and the nearest enemy | +10% attack speed while it holds |
>
> | Armor Sigil | Rank 1 | Rank 10 adds |
> |---|---|---|
> | Bulwark Stone | Takes 8% less damage; allies on adjacent hexes take 4% less | The allies' share doubles |
> | Second Wind | Once a fight, at 25% health, heals 30% of max health over 3 s | A shield of 15% of max health for 3 s |
> | Rooted | After 2 s without moving, +12 defense | Immune to slows while rooted |
> | Last Rally | When an adjacent ally falls, +15% damage and attack speed for 6 s | Heals 10% of max health |
> | Lifeward | Heals this hero receives shield the nearest ally for 25% of the heal, for 3 s | The shield lasts twice as long |
>
> Values: `data/SigilData.csv` and `data/GearProgressionData.csv`. Prices and rewards: `data/EconomyData.csv`.

**Remove** "Fragile Faith" if it appears anywhere else (it was removed Dec 8).

### Sanctum and vows
Unchanged except where a later change touches them:
- **Deeper Gauge:** **Replace** "larger miracle gauge" with "a larger gauge for group buffs" (the gauge now pays for buffs, not miracles). The in-game text still says "Miracle Gauge".
- **Stat unlocks** (`src/core/essenceConfig.ts`): each unlock grows with hero level for the classes that can use it. Defense, Health Regen and Cooldown Reduction cover every class; Crit Chance and Crit Factor cover Fighter, Caster, Archer and Rogue; Heal Power covers the Healer. Hidden (director Dec 14): Spirit Damage and Spirit Duration, since no basic class has spirits, and Range, since reach is counted in whole hexes and the Range stat does not change it.
- **Heavy Blows (vow):** unchanged in the GDD. It raises the Crushing Blow too: the blow's share of max health is multiplied by 1.3 under the vow (fixed Dec 14; it had stopped applying when the blow became a health share).
- Hasted Foes, Iron Hide, No Shop and Opening Blessing are unchanged. Epic Essence unlocks: see Essences.

### Company Office
**Add** a Recruit tab to the tab list. The Equipment tab shows class gear, each hero's sockets and the Sigil collection. Add that a Training card floats over the Office until both Trainings are done, and that owned heroes are listed first.

### Persistence
**Add**: party slots, permits, Renown, the open recruitment offer, recruited heroes, Training progress, class gear, sockets and Sigils are saved (save v5). Older saves move hero gear to its class.

## Screens
**Replace** the Expedition description with:

> Expedition (room view; Room n/8 plate; placement pause with Start Fight; gold, potion and gem counts in the top bar; portrait strip with health and ability cooldown; side tabs for the Meter and Heroes; buff slots and gauge; pause).

## Debugging and testing tools
**Add**: the tuning menu has a page per unit (heroes and enemies, the Cutthroat included), plus a Room and readability tab, and buttons to start on floor 10 or inside a Shop room.

## Scope
**Add** to Cut or dropped: threat and aggro, Taunt (disabled), manual ability activation, the Auto button, the three miracles (replaced by group buffs), the free post-fight revive, the Fragile Faith vow, the crystal and kill quota, chest rooms, gear levels per hero and bought with Faith, the mini-map, the Priest rescue fight, the attack-slot cap, and the bodyguard rule for Crushing Blow.

**Replace** "Rest rooms for now" with nothing: Recovery rooms are in.

**Add** to Ideas, not requirements:
- promotion of basic classes into the advanced classes (Phase 7);
- more dungeons, each with its own gear band and Sigil set (and a second socket from dungeon 3);
- terrain hexes (built, switched off until rooms show them and units stop on them).

---

## Director answers (Dec 14), now in the draft above
1. The old six classes and the Dragoon cannot be picked.
2. Class branches: explained under Levels and class upgrades (on hold; OPEN how they fit Phase 7).
3. Heal on kill is only part of the Spoils of War buff.
4. Divine Shield is an absorb shield, so it soaks a Crushing Blow (whole at Standard or Great strength).
5. Sanctum and vows change only where a later change contradicts them or makes them redundant: the Deeper Gauge wording, the stat unlocks (mapped to the basic classes; Spirit unlocks hidden), and Heavy Blows versus the Crushing Blow.

## Still OPEN for the director
- Faith fees for opening a socket and moving a Sigil, and shop price growth (trials in `reports/balance/economy-trials-2026-12-16.md`).
- Whether every route must offer an Elite (rules spec K7).
- The gauge's player-facing name. The game now says "Miracle Gauge" in the Sanctum and in Training, though it pays for buffs.
- How class branches fit Phase 7 promotion.
