# Rules spec 02: Combat

Scope: everything that happens from the moment a fight room is built until the fight ends. The run around it (rooms, rewards, shop, revives) is in `01-run.md`; hero levels, gear, sockets and the Sanctum are in `03-meta.md`; full data tables are in `04-data.md`.

This describes the **live game**: the combat config built in `src/core/runManager.ts:775-809` on top of `defaultCombatConfig()` (`src/core/combatSim.ts:252-364`), with the run options of `liveRunManagerOptions` (`runManager.ts:269-271`) and placement on. Old modes that the code still holds for tests are listed once, in section 17, and are not specified.

Markers: **DRAFT** and **PLACEHOLDER** are the code's or the data's own labels for values not yet tuned. **OPEN** marks something this spec could not settle from the code; all OPEN items are collected in section 18.

Words:
- **Hero**: a party unit that is not a summon. **Enemy**: a unit on the other side.
- **Essence**: the in-run upgrade the player picks 1 of 3. In the code an Essence is called a **card** (`cards.ts`, `CardDeck`, `unit.cards`, `cardsOn`, `cardOut`, `ess...`). The code also has an older, unrelated "Essence sidebar" of stat ranks (`essenceConfig.ts`, `essenceApply.ts`, `ModSource.Essence`); see 2.3.
- **Hex spacing** `S`: distance between the centres of two neighbouring hexes = HexSize x sqrt(3) = 110 x 1.7320508 = **190.53** world units.
- **Next to / adjacent**: distance between the two units <= 1.25 x S (238.2). The slack allows for a unit that is mid-step (`combatSim.ts:3732`).
- **Within n hexes** (Essence rules): distance <= (n + 0.25) x S. **At least n hexes away**: distance >= (n - 0.5) x S (`combatSim.ts:1982-1983`).

Live heroes are the 20 roster characters. Each one is one of five basic classes (`BasicFighter`, `BasicHealer`, `BasicCaster`, `BasicArcher`, `BasicRogue` in `ClassData.csv`) plus one personal passive (`PassiveData.csv`, Kind `Personal`). The seven older classes in `ClassData.csv` (Warrior, Priest, Assassin, Barbarian, Summoner, Mage, Dragoon) and their abilities, passives and Essences cannot appear in a live party and are not specified here.

---

## 1. Time and the tick

- Combat runs on a fixed step: `dt = 1/30` s (in code: `combatSim.ts:254`). `time = tick x dt`.
- All randomness in a fight comes from one seeded stream per fight (crit rolls only, in the live game). Placement rolls use separate streams derived from the fight seed, so they never shift combat rolls. A fight with the same seed, party, enemies and inputs must play out the same.
- Units are processed in id order. Party ids come first (in party order), then enemies in spawn order, then anything spawned during the fight.

### 1.1 Order inside one tick (`combatSim.ts:989-1031`)

1. `tick += 1`; `time = tick x dt`.
2. **Waves**: any reinforcement wave whose time has come spawns now (section 11.4).
3. **Enrage** step check (section 11.3).
4. **Settle on hexes**: every unit that is not walking, and is not exactly on a free hex centre, is put on the nearest free hex centre (section 4.5).
5. **Timers**, for every living unit in id order (section 1.2).
6. **Delayed Essence effects** whose time has come run, then ground fields pulse (section 14.6).
7. **Act**, for every living unit that existed at the start of this step, in id order:
   1. If stunned: skip the rest (no moving, attacking or casting). See OPEN-1.
   2. Boss only: phase check (section 12.3).
   3. Pick or keep a target (section 5).
   4. An enemy casting a swing ability keeps its locked target (section 8.4).
   5. Move (section 4), unless it is an enemy locked in a swing-ability cast, or the boss casting Call Reinforcements.
   6. If a cast or windup is in progress: count it down; at zero it lands (sections 6.2, 8.2). A cast-bound caster (section 6.3) whose cast just landed tries an ability and then starts its next attack in this same tick.
   7. Otherwise, if the unit is not mid-step between hexes: boss tries Call Reinforcements; then try abilities (section 8.1); then, if still not casting, try a basic attack (section 6).
8. **Projectiles** fly; those that arrive deal their damage (section 6.4).
9. **End check** (section 16).

A unit that is walking between two hexes does not start attacks or abilities until it arrives.

### 1.2 Timers, per unit, in this order (`combatSim.ts:1694-1753`)

1. Timed stat modifiers count down; expired ones are removed.
2. Sigil timers (wounds, Second Wind, Rooted, Last Rally, Vanguard's Call; section 15).
3. Essence timers (stun, slow, hidden, poison, marks, Renewal, brace, Light Feet; section 14). See OPEN-1: this step only runs once the party owns at least one Essence.
4. Shield timer: when it reaches 0 the shield is removed.
5. Damage-taken reduction timer: when it reaches 0 the reduction is removed.
6. Enemy taunt timer.
7. Roster passives: internal cooldowns, Periodic, health-line and Aura triggers (section 9).
8. Health regen: `hp += HealthRegen x dt`, capped at max health.
9. **Potion belt** (section 10.4).
10. Group buff regen (heroes): `hp += regen x maxHealth x dt`, capped.
11. Attack timer: `attackTimer = min(attackTimer + dt, interval + dt)` where `interval = 1 / attackSpeedNow` (section 6.1). The timer can hold at most one tick more than one interval, so the remainder of a swing carries over but attacks never burst.
12. Ability cooldown timers: `timer = min(timer + dt x rate, cooldown)` with `rate = 1 + CooldownReduction + groupBuff.cooldown (heroes) + Overtime Essence (heroes)`. An ability is ready when `timer >= cooldown`. So "cooldown reduction" is a recharge-speed bonus: the effective cooldown is `cooldown / rate`.

The game layer steps the sim from real time with an accumulator at the chosen play speed, at most 128 steps per rendered frame (in code: `runManager.ts:277`).

---

## 2. Stats and modifiers

### 2.1 The resolver (`src/core/statResolver.ts`)

Every unit has one value per stat:

```
final = (base + sum of Flat) x (1 + sum of Percent) x (product of Multiplier)
then clamp to the stat's [min, max]
```

Percent values are fractions (0.20 = +20%). Multiplier values are factors (1.17 = x1.17). All Flat modifiers add together and all Percent modifiers add together regardless of source; the order they were added in does not matter. A modifier can be timed (removed when its seconds run out) or permanent. Each modifier carries a source tag so a whole source can be removed and re-applied.

Stats used in live combat:

| Stat | Meaning | Base for heroes | Base for enemies | Limits |
|---|---|---|---|---|
| Health | max health | `ClassData.csv` BaseHP | `EnemyData.csv` BaseHP | min 1 (in code: `combatSim.ts:1414`) |
| Damage | damage of one basic hit at scale 1 | BaseDamage | BaseDamage | none |
| AttackSpeed | attacks per second | BaseAttackPerSec | BaseAttackPerSec | min 0.05 (`combatSim.ts:1415`) |
| DefensePercent | defense points, 0 to 100 | BaseDefensePct | BaseDefensePct | capped at 90 when used (`combatSim.ts:276`) |
| Threat | weight for enemy targeting | BaseThreat (1 for all) | 0 | none |
| CritChance | 0 to 1 | 0 | 0 | 0 to 1 (`combatSim.ts:1416`) |
| CritFactor | crit damage multiplier | 1.5 | 1.5 | none; base in code: `combatSim.ts:282` |
| HealthRegen | health per second | 0 | 0 | none |
| CooldownReduction | recharge-speed bonus (1.2, item 12) | 0 | 0 | none |
| HealPower | heal bonus fraction | 0 | 0 | negative counts as 0 |
| Range | world units | AttackRange | AttackRange | **not used for reach in the live game** (reach is whole hexes, section 3.6) |

`StatDef.csv` describes the purchasable stats (which class may raise which); it is not read by the fight itself. See `03-meta.md`.

### 2.2 Modifier sources in the live game

| Source tag | Who | Kind | What | Number |
|---|---|---|---|---|
| ClassBase | all | base | the CSV base stats | `ClassData.csv`, `EnemyData.csv` |
| Level | heroes | Percent | Damage, Health, AttackSpeed per level above 1 | 0.02 / 0.03 / 0.005, in code: `heroLevel.ts:15` (see `03-meta.md`) |
| Level | heroes | Flat | unlocked tier 1 stats (Crit, Defense, Regen, Cooldown, Heal Power) per level; promotion branch mods | see `03-meta.md` |
| Gear | heroes | Percent | weapon level x bonus on Damage; armor level x bonus on Health | `GearProgressionData.csv` BonusPerLevel (0.05) |
| Essence | heroes | Percent or Flat | the old stat-rank sidebar | see 2.3 |
| FloorScaling | enemies | Multiplier | floor growth, enemy multiplier, vows | section 11.2 |
| Enrage | enemies | Percent | fight enrage; Champion phase 3 | sections 11.3, 12.3 |
| Buff | any | Percent, timed | abilities, passives and Essences that raise or lower a stat | `AbilityEffectData.csv` rows of type ApplyModifier |
| Sigil | heroes | Percent, timed | Last Rally and Vanguard's Call attack speed | `SigilData.csv` |

Group buffs, shop buffs, most Essences and most Sigils are **not** resolver modifiers. They are multipliers applied at fixed points of the damage, heal and speed formulas (sections 6.1, 7, 10).

Whenever a hero's max health changes from gear, level or the stat sidebar: if it rose, a living hero's current health rises by the same amount; if it fell, current health is clamped to the new max (`gearApply.ts:34-37`).

Buff refresh rule (`combatSim.ts:4339-4350`): when an ability or passive applies a stat modifier to a unit, it first removes the modifier the same caster's same ability already has on that same stat of that unit. So a re-cast refreshes and never stacks with itself; different abilities, or the same ability from different casters, do stack (their Percents add).

### 2.3 The stat-rank sidebar (code name "Essence")

`essenceApply.ts` pushes "ranks" of Damage, AttackSpeed, Health and so on into hero stats with source tag Essence (Percent for tier 0 stats, Flat for tier 1). In the live game in-run upgrades are Essence picks (code: cards), not these ranks; the hook still runs before every fight and after every pick but normally adds nothing. OPEN-2.

---

## 3. The room and the hex grid

### 3.1 Room

- The fight room is a rectangle **2400 x 1400** world units centred on the origin (in code: `combatSim.ts:266-267`). x grows to the East, y grows to the South.
- Doors are numbered 0 North, 1 East, 2 South, 3 West; -1 means "no door" (the first room of a floor) and is treated as West.

### 3.2 Hexes (`src/core/hexGrid.ts`)

- **Pointy-top** hexes in **axial** coordinates (q, r).
- Size (centre to corner): `PlacementData.csv` HexSize = **110** (PLACEHOLDER).
- Centre of (q, r): `x = 110 x sqrt(3) x (q + r/2)`, `y = 110 x 1.5 x r`. Rows are 165 apart; neighbours are 190.53 apart.
- Distance in hexes: `(|dq| + |dr| + |dq + dr|) / 2`.
- Neighbour order (this order decides ties in path search): (+1,0), (+1,-1), (0,-1), (-1,0), (-1,+1), (0,+1).
- World point to hex: standard cube rounding (`hexGrid.ts:26-35`).

### 3.3 Room grid

A hex belongs to the room when its centre is at least the margin inside the walls:

- Margin: `PlacementData.csv` EnemyEdgeMargin = **150** (PLACEHOLDER). So |x| <= 1050.
- Normal rows: |y| <= 550. That gives 7 rows (r = -3..3): 11 hexes in even rows, 12 in odd rows, **81 hexes**.
- **Wall rows**: one extra row against the top wall and one against the bottom wall is allowed when the row centre is at least `PlacementData.csv` WallRowGap = **30** (PLACEHOLDER) inside the wall, so |y| <= 670. That adds rows r = -4 and r = +4 (11 hexes each): **103 hexes**.
- During a fight units may stand on any of the 103 hexes (`combatSim.ts:3077`).

### 3.4 Party zone (`hexGrid.ts:71-83`)

The party places its heroes in the third of the room nearest the door it came through:

| Entry door | Zone: hex centres with | Wall rows included |
|---|---|---|
| North (0) | y <= -700 + 1400/3 | yes |
| East (1) | x >= 1200 - 2400/3 | no |
| South (2) | y >= 700 - 1400/3 | yes |
| West (3) or none | x <= -1200 + 2400/3 | no |

Enemies are snapped to hexes of the 81-hex grid that are **not** in the party zone.

### 3.5 Occupancy

- One unit per hex. A walking unit occupies the hex it is walking **to** from the moment the step starts (`combatSim.ts:3081-3088`).
- Summons do not occupy hexes (no summon exists in the live game).

### 3.6 Reach (`combatSim.ts:3068-3074`)

Reach is a whole number of hexes `n`, used as a distance of `n x S x 1.001`. A unit can hit a target when the distance between the two units' positions is no more than that.

| Unit | Reach in hexes | Source |
|---|---|---|
| Fighter, Rogue | 1 | `BasicClassData.csv` HexReach |
| Healer, Caster, Archer (hero) | 3 | `BasicClassData.csv` HexReach |
| Goblin Archer | 3 (PLACEHOLDER) | `PlacementData.csv` HexReachArcher |
| Shaman | 2 | `PlacementData.csv` HexReachShaman |
| Grunt, Cutthroat, Brute, Champion, War Banner | 1 | not listed, so 1 |

`ClassData.csv` / `EnemyData.csv` AttackRange, PreferredDistMin, PreferredDistMax are not used. RetreatDistance is used only by the hero Healer (section 4.3).

### 3.7 Terrain: off

Cover, High Ground and Embers exist in code and data but `PlacementData.csv` TerrainRoomChance = **0**, so no room ever has terrain. Do not build it. (If it returns: Cover -30% damage from attackers with reach of 2+ hexes, High Ground +1 hex reach for units with reach 2+, Embers 3% max health per second; all DRAFT in `PlacementData.csv`.)

---

## 4. Placement and movement

### 4.1 Building a fight room

1. The run layer supplies the enemy list, the floor number, the fight seed, the spawn pattern and an optional reinforcement wave (`01-run.md`).
2. **Flankers** (`placement.ts:70-80`): from floor `FlankerFromFloor` (2) on, each Grunt of the opening pack becomes a Cutthroat with chance `FlankerChance` (0.35), at most `FlankerMaxPerRoom` (2) per room. Never in Training and never in a Boss room. Waves keep their Grunts. All DRAFT, `PlacementData.csv`.
3. **Spawn pattern** (`placement.ts:83-93`): rolled by weight Front 50 / Pincer 30 / Scattered 20 (`SpawnFrontWeight`, `SpawnPincerWeight`, `SpawnScatterWeight`; Pincer only from floor `PincerFromFloor` = 1). Training and Boss rooms always use Scattered. DRAFT.
4. Each enemy of the opening pack gets a raw position by pattern (4.2), in list order; `slot` is its index in the pack.
5. Heroes get their default positions: the **rally point** for the entry door, spread along the wall.
   - Rally point: North (0, -700 + 250), East (1200 - 300, 0), South (0, 700 - 250), West (-1200 + 300, 0), none (-800, 0). In code: `combatSim.ts:772-783`, insets `:314-315`, default x `:283`.
   - Hero in party slot k is offset by `((k mod 4) - 1.5) x 250` along the wall (x for North/South doors, y for East/West). In code: `combatSim.ts:784-790`, spacing `:286`.
6. **Snap** (`runManager.ts:955-987`): enemies first, in unit order, each to the nearest free enemy hex (3.4); then heroes, in unit order, each to the nearest free party-zone hex.
7. **Placement pause** (4.4).

### 4.2 Spawn patterns (`placement.ts:108-117`)

Positions are given in a room frame laid over the room shrunk by the margin on every side (2100 x 1100): `depth` 0 at the party's wall to 1 at the far wall, `side` -1 to +1 across.

| Pattern | depth | side |
|---|---|---|
| Front | `min(0.97, 0.8 + 0.1 x floor(slot/5))` | `[0, 0.4, -0.4, 0.8, -0.8][slot mod 5]` |
| Pincer | `0.42 + 0.14 x (row mod 3)`, `row = floor(slot/2)` | `flank x (0.88 - 0.12 x floor(row/3))`, flank = +1 for even slots, -1 for odd |
| Scattered | random point: uniform in the room inside the margin, at least 900 from the party rally point and at least 170 from every enemy already placed; up to 40 tries, then a fallback opposite the rally point | in code: `combatSim.ts:4498-4526`, distances `:316-317` |

The numbers in the Front and Pincer rows are in code (`placement.ts:111-116`).

### 4.3 Movement during the fight

A unit either stands on a hex centre or is walking in a straight line from one hex centre to a neighbouring one.

**Where a unit wants to stand.** A unit "holds" on a hex when, standing on that hex's centre:

- Fighter, Rogue, and every melee enemy (role Melee or Tank): its target is within reach.
- Caster, hero Archer, goblin Archer: its target is within reach. They never back away from an enemy that reaches them.
- Shaman (enemy healer): if some other living enemy is hurt, the most hurt one (lowest health fraction) is within reach; if nobody else is hurt, its target is within reach.
- Hero Healer (`combatSim.ts:3036-3062`):
  1. Find the **heal priority**: among allies (herself included) below her heal threshold (60% health, `ClassData.csv` SmiteThreshold for BasicHealer), take the Fighter-role allies below 40% (in code: `combatSim.ts:274`) if there are any, otherwise all of them; of those, the lowest health fraction.
  2. Nobody needs healing: she holds when her attack target is within reach.
  3. The priority ally is within reach: she holds.
  4. Otherwise she wants to walk toward that ally, but only if the approach point (on the line from the ally to her, at 0.8 x reach from the ally, else at 0.97 x reach) is at least her RetreatDistance (500, `ClassData.csv`) from every enemy. If neither point is safe she holds and fights from where she is.

**Each decision** (`combatSim.ts:3103-3176`). A standing unit that is not casting decides every 0.25 s (in code: `combatSim.ts:269`), and immediately after finishing a step:

1. If it holds on its current hex: stay.
2. Otherwise run a breadth-first search over free room hexes from its own hex (neighbours in the order of 3.2). The first hex found where it would hold is the destination; take the first step of that path.
3. If no such hex can be reached: step to the free neighbouring hex whose centre is closest to the target, if that is closer than where it stands now.
4. If there is none either, the unit is **boxed out** (5.3).

**A step** takes `S / (MoveSpeed x (1 - slow))` seconds. MoveSpeed is world units per second from `ClassData.csv` / `EnemyData.csv`. The destination hex is reserved at once. The unit's position is interpolated linearly along the step. A unit with MoveSpeed 0 (War Banner) never moves.

There is no separation push between units in the live game; hexes keep them apart.

### 4.4 The placement pause

Every fight room pauses before the fight (`runManager.ts:1619-1624`), with enemies already standing on their hexes.

- The player may move any living hero to any hex of the party zone; if another hero stands there the two swap (`runManager.ts:990-1007`).
- The game shows **intent lines**: for each enemy, the hero it would attack first from where everyone stands now (5.1, without the sticky rule); for each hero, the enemy it would pick first (5.2). Also which positional passives (Shield Wall, Steady Aim, Least Effort) would be on.
- The fight starts when the player presses Start Fight. With Auto on, the default formation is confirmed at once.

At fight start: shop buffs and the potion belt are loaded into the fight, `FightStarted` is raised (fight-start passives fire, section 9), units are settled on hexes, and fight-start Essences apply (14.6).

### 4.5 Settling on hexes (`combatSim.ts:3178-3204`)

Used at fight start and at the top of every tick. Any living unit that is not walking and is more than 1 world unit from a hex centre, or shares its hex, or is outside the room grid, is moved to the nearest free hex centre (units processed in id order; the first unit on a hex keeps it). This is how wave enemies, called goblins, the War Banner and leaping heroes end up on hexes.

---

## 5. Targeting

Each unit has one target. A hero's possible targets are the living enemies. An enemy's possible targets are the living heroes that are not hidden (a hidden hero, from the Rogue's Vanish Essence, is skipped while any other hero is visible).

### 5.1 Enemies (`combatSim.ts:2836-2900`)

For each hero compute the **pull**:

```
weight = max(0.1, hero Threat stat x hero ThreatMultiplier)      (ClassData.csv; both are 1 for every basic class)
if the enemy is a flanker (EnemyData.csv TargetRule = Backline) and the hero is a Fighter:
    weight x= FlankerFrontlinePull                                 (PlacementData.csv, 0.25, DRAFT)
pull = weight / max(1, distance to the hero)
```

The enemy picks the highest pull. Ties: the hero it has the most accumulated threat on (5.4), then the lower id.

With equal weights this is simply **the nearest hero**; a Cutthroat treats a Fighter as four times farther away than he is.

**Sticky**: once an enemy has a living, targetable target it keeps it until that target dies, becomes hidden, or the enemy gives it up because it is boxed out (5.3). It does not re-evaluate every tick.

### 5.2 Heroes (`combatSim.ts:2902-2971`)

Checked in this order every tick:

1. **Enemy taunt**: if any enemy's taunt is running (Brute Taunt, 11.1), the hero must target the nearest taunting enemy. This overrides the sticky rule for as long as the taunt lasts. When it ends the hero keeps that enemy as its (sticky) target.
2. **Objective**: if an objective enemy is alive (the War Banner, 12.3), target the nearest objective. This also overrides stickiness.
3. **Sticky**: keep the current target while it is alive.
4. Otherwise: the **nearest** enemy.

Every live hero uses the "Closest" rule. The other target priorities and the ability trigger modes in the data (`AllowedTargetTypes`, `AllowedTriggerModes`) are never set by the live game.

### 5.3 Boxed out: giving a target up (`combatSim.ts:3154-3163`)

When a unit can find no hex to attack from and no free neighbouring hex closer to its target, it counts 0.25 s of "stuck" per movement decision. At 1.0 s (in code: `combatSim.ts:41`) it drops the target and will not pick that unit again for 3.0 s (3 x the same constant), unless it is the only possible target. Any successful step resets the stuck count.

### 5.4 Threat (kept, but only a tie-break)

Each enemy keeps a threat number per hero: damage dealt to it x the hero's Threat stat x ThreatMultiplier x the ability's ThreatMultiplier (`AbilityData.csv`, 1 for all live abilities); and every non-lifesteal heal adds 0.25 x the amount healed to every living enemy's number for the healer (in code: `combatSim.ts:271`). In the live game threat is used only to break exact ties in 5.1. A port may keep it for that purpose only.

---

## 6. Basic attacks

### 6.1 Attack speed now

```
attackSpeedNow = AttackSpeed stat
               x Essence speed multipliers (heroes; section 14.5)
               x (1 - slow)                      if slowed
               x (1 + groupBuff.attackSpeed)     (heroes)
interval = 1 / attackSpeedNow
```

### 6.2 Timer-based attackers (Fighter, Rogue, hero Archer, all enemies)

When the unit is free to act (1.1 step 7.7) and `attackTimer >= interval` and its target is alive and within reach:

1. If the unit has a ready **swing ability** (enemies only, 8.4), that starts instead and uses up this swing (`attackTimer -= interval`).
2. Otherwise `attackTimer -= interval`, and the attack **winds up** for the unit's windup time. Bosses multiply their windup by 1.5 (in code: `combatSim.ts:301`).
3. During the windup the unit does not move. The attack timer keeps running, so as long as the windup is shorter than the interval the attack rate is exactly AttackSpeed.
4. When the windup ends: if the target is dead the attack fizzles and the swing is refunded (`attackTimer += interval`, capped as in 1.2). Otherwise the hit launches at scale 1.
5. Launch: a unit with a projectile fires one (6.4); any other unit deals its damage now (section 7) with the tag Auto.

A unit only ever attacks its own target. It never swings at a bystander.

Windup seconds (all PLACEHOLDER/DRAFT):

| Unit | Windup | Source |
|---|---|---|
| Fighter | 0.3 | `BasicClassData.csv` AutoWindup |
| Rogue | 0.15 | `BasicClassData.csv` AutoWindup |
| Archer (hero) | 0.3 | `BasicClassData.csv` AutoWindup |
| Grunt, Cutthroat | 0.3 | in code: `castTimes.ts:8-11` |
| Brute, goblin Archer | 0.5 | in code: `castTimes.ts:8-11` |
| Shaman | 0.6 (attack and heal) | in code: `castTimes.ts:8-11` |
| Champion | 0.4 x 1.5 = 0.6 | in code: `castTimes.ts:8-11` |
| War Banner | none | deals 0 damage (OPEN-9) |

### 6.3 Cast-bound attackers (Healer, Caster)

These have **no attack timer**. They cast back to back; the cast time is the only limit.

```
castTime  = AutoCastTime x baseAttackSpeed / attackSpeedNow
castPower = AutoCastTime x baseAttackSpeed            (fixed; not changed by attack speed)
```

- `AutoCastTime`: `BasicClassData.csv` (Healer 1.5, Caster 2.0, DRAFT). `baseAttackSpeed`: `ClassData.csv` BaseAttackPerSec (Healer 0.8, Caster 0.7).
- So at base stats the Healer casts every 1.2 s at power 1.2, and the Caster every 1.4 s at power 1.4. Damage and healing per second match the class's Damage x AttackSpeed.
- The cast starts when the target is alive and within reach. The unit does not move while casting. If the target is dead when the cast ends, nothing happens and the next cast can start in the same tick.
- When a cast lands, a ready ability is tried first, then the next attack starts, all in the same tick.
- For the Healer's **heal** cast, `attackSpeedNow` is the bare AttackSpeed stat (no Essence speed, slow or group-buff factor). For her damage cast it is the full value of 6.1. See OPEN-8.

### 6.4 Projectiles (`combatSim.ts:3636-3651`)

Healer, Caster and hero Archer attacks are projectiles (`BasicClassData.csv` Projectile). Speed **1400** world units per second (in code: `castTimes.ts:21`, DRAFT).

- The projectile starts at the attacker's position and homes on its target each tick.
- It lands when the remaining distance is no more than one tick of travel (46.7 units). Damage is computed then (section 7), using the attacker's stats at that moment and the scale and tags fixed at launch.
- If the target dies first the projectile is removed and deals nothing.
- Goblin Archers and Shamans have no projectile: their hit lands when the windup ends.

### 6.5 The Healer's basic action (`combatSim.ts:3274-3306`)

Each time she is free to act:

1. Heal priority (4.3 step 1). If that ally is within reach: heal it.
2. Else if a priority ally exists and she is walking to it: do nothing this tick.
3. Else (she is holding because no approach is safe, or nobody is on the priority list): heal the most hurt ally below 60% that is within reach, if any.
4. If she has someone to heal: cast **Mend**. Cast time per 6.3. When it lands, the target must be alive and below full health or it fizzles. Heal base = `8 x 1.3 x castPower` = 8 x 1.3 x 1.2 = **12.48**, then the heal formula of section 10.1. (8 is the heal unit, in code: `combatSim.ts:34`; 1.3 is `AbilityEffectData.csv` HealerMend_1 Value.)
5. Otherwise she attacks her target with a **mote of light**: a projectile for `castPower x Damage` (1.2 x 4 = 4.8 at base), tagged Auto and Smite.

---

## 7. Damage

One function deals all normal damage (`combatSim.ts:1289-1362`). Inputs: source, target, `scale`, tags, and an optional fixed base.

Tags: **Auto** (a basic attack), **Ability**, **Smite** (the Healer's mote), **Card** (an extra hit added by an Essence; it never triggers on-hit effects again), **Thorns** (reflected damage).

### 7.1 Steps, in order

Let `dmg` start as below; every later step multiplies or subtracts.

| # | Step | Rule |
|---|---|---|
| 0 | Target check | Dead target: nothing happens. |
| 1 | Base | `dmg = scale x source Damage stat`. For a health-share blow (8.5): `dmg = share x target max health` instead. |
| 2 | Essence, outgoing | Only for hero sources against enemies. Multiply by every applicable factor of section 14.2 (each is `1 + bonus`, all multiply together). Boss Slayer and Exposing Cuts are applied here too. |
| 3 | Sigil, outgoing | Party sources: Hunter's Mark on the target, Opening Strike, Last Rally, Vanguard's Call (section 15). |
| 4 | Party damage buffs | Hero source: `x (1 + shopBuff.damage) x (1 + groupBuff.damage)`. |
| 5 | Party guard buffs | Hero target: `x (1 - shopBuff.guard) x (1 - groupBuff.guard)`. Each is capped at 0.75. |
| 6 | Crit | `chance = clamp(source CritChance + groupBuff.crit (hero source) + Composure Essence, 0, 1)`. Roll once from the fight's random stream (no roll is drawn when chance is 0). A Deadeye-armed arrow always crits. On a crit: `x (CritFactor + Deadeye bonus)`; if CritFactor <= 0 use 1.5. |
| 7 | Defense | `def = clamp(target DefensePercent + groupBuff.defense (hero target) + Rooted Sigil (hero target), 0, 90)`; `x (1 - def/100)`. Cap in code: `combatSim.ts:276`. |
| 8 | Sigil, incoming | Hero target: Bulwark Stone, own and the best adjacent ally's (section 15). |
| 9 | Damage-taken reduction | If the target has a reduction running: `x (1 - min(0.95, reduction))`. One slot per unit (7.2). Cap in code: `combatSim.ts:277`. |
| 10 | Essence, incoming | Hero target: Brace Together, Wide Wall, Hold the Line, Slip Away (14.3). |
| 11 | Warding Start | The ward (party Essence) absorbs first: `soak = min(dmg, ward)`; both go down by it. |
| 12 | Shield | The unit's shield absorbs next: `soak = min(dmg, shield)`. If this empties a Lingering Remedy shield, Backlash may fire (14.4). |
| 13 | Clamp | `applied = min(dmg, target health)`. If `applied <= 0`: stop, nothing else happens (no events, no on-hit effects). |
| 14 | Saving Grace | If the blow would kill a hero and a Healer's Saving Grace is unused: the blow leaves the hero at 1 health (14.4). |
| 15 | Apply | `health -= applied`. Then the Saving Grace heal lands. |
| 16 | Events | "Damage dealt" then "damage taken" are announced. Listeners, in order: roster passives (every-Nth-attack, on-hit-taken; section 9), threat, damage totals, **lifesteal** (10.3). |
| 17 | Death | If health <= 0 (tolerance 1e-9): the target dies (7.4). |
| 18 | On-hit effects | Essence on-hit effects (14.4), then Sigil on-hit effects (section 15). Skipped for hits tagged Card. |

Steps 2 to 10 are all multiplications, so their relative order only matters for the crit roll (it happens after steps 2-5 and uses the same stream). Steps 11 to 18 must keep this order.

Enemies have CritChance 0, so the crit roll never draws for them.

### 7.2 The damage-taken reduction slot (`combatSim.ts:4323-4326`)

A unit has **one** reduction value with one timer. When an effect applies a reduction of value `v` for `d` seconds:

- A running reduction that is stronger than `v` stays; the new one is ignored.
- A running reduction equal to `v`: the timer becomes the longer of the two.
- Otherwise the slot becomes `v` for `d` seconds.

So Shield Brace (30%), Shield Wall (15%), Rooftop Roll (50%) and the Champion's banner (60%) never multiply with each other; the strongest wins.

### 7.3 Raw damage

Poison (Envenomed), Backlash, Sigil wounds, Chain Spark and the instant Smite buff use **raw damage**: `applied = min(amount, health)`, subtracted directly. No defense, no reductions, no shields, no crit, no events, no on-hit effects, no lifesteal. It is added to the damage totals and can kill (`combatSim.ts:1824-1832`).

### 7.4 Death (`combatSim.ts:1588-1622`)

In order: mark dead, health 0; Sigil on-kill effects (Chain Spark, Hunter's Mark moving, Last Rally); group buff Spoils of War heal (13); the unit's cast is cancelled; if it was a boss, every enemy it called (reinforcements and banner) dies too; kill counters; "unit died" is announced (roster passives on-kill and on-ally-fall fire here); for an enemy "enemy killed" is announced (the run layer pays for the kill); Essence on-kill effects (14.4).

---

## 8. Abilities

### 8.1 Automatic casting

Every hero has one active ability (`ClassData.csv` AbilityId). It casts **by itself** as soon as all of these hold (`combatSim.ts:3991-4028`):

1. The unit is free to act and not casting.
2. The cooldown is ready (`timer >= Cooldown`, `AbilityData.csv`).
3. The ability's **first effect row** finds at least one target (8.3). If not, the ability stays ready and is tried again next tick.

Then the cooldown timer is set to 0 and:

- If the ability has a cast time (8.2): the cast starts and the effects apply when it ends.
- Otherwise the effects apply now, in `Order` (`AbilityEffectData.csv`).

The player can also tap a hero to cast its ready ability at once (same checks; it interrupts a basic windup or basic cast, which is refunded if the ability went off). It never interrupts an ability cast.

**Cooldowns between rooms**: a living hero's cooldown timers carry over from one fight to the next (live setting `holdCooldowns`). At the first fight of a run all timers start at 0, i.e. a full cooldown away, unless an Essence or passive says otherwise.

### 8.2 Cast times

Cast seconds are in code (`castTimes.ts:24-29`), not in a CSV. The five hero abilities have **no cast time**: they are instant. Only enemy swing abilities have one (8.4). Bosses multiply cast times by 1.5 (in code: `combatSim.ts:301`).

When a cast ends, the first effect row is checked again; with no valid target the ability **fizzles** and its cooldown is refunded in full (timer set to ready).

### 8.3 Effect rows

An ability is a list of rows in `AbilityEffectData.csv`: `EffectType`, `TargetSelector`, `Stat`, `Value`, `Duration`. Rows apply in `Order`. Each row picks its own targets when it applies.

Target selectors used in the live game:

| Selector | Targets |
|---|---|
| Self | the caster |
| SelfIfEnemyInRange | the caster, but only if an enemy is within `max(own reach, 450)` world units (450 in code: `runManager.ts:797`, DRAFT). For a passive it is always the caster. See OPEN-6. |
| AllAllies | every living unit on the caster's side (not summons) |
| AllAlliesIfOneLow | every ally, but only if at least one ally is below the health share in the row's Duration column (0.7) |
| AdjacentAllies | allies next to the caster, not the caster |
| SelfIfNoEnemyAdjacent | the caster if no enemy is next to it |
| SelfIfNoAllyAdjacent | the caster if no ally is next to it |
| AttackTarget | the caster's current target, if alive |
| TriggerUnit | the unit that set a passive off (attacker, hurt ally, healed ally). An enemy must be within 1.5 x the caster's reach |
| WeakestEnemy | the enemy within the caster's reach with the lowest current health (first found on a tie) |
| AreaAroundTarget | needs an enemy within reach. Centre = the caster's target if alive and within reach, else the nearest enemy within reach. Targets = every enemy within the area radius of the centre unit's position (centre included) |
| AreaAroundSelf | every enemy (for an enemy caster: every hero) within the area radius of the caster |
| CurrentTarget | the unit the cast was locked on when it began; it must be alive and within 1.5 x reach when the cast ends |
| LeapTarget | see Shadowstep, 8.6 |

**Area radius in hexes** (`combatSim.ts:1795-1802`): an area is `n` hex rings, used as a distance of `n x S x 1.001`. `n` = 1 for every ability except Sweeping Cleave = 2 (`PlacementData.csv` AbilityHexRadiusSweepingCleave). The radius numbers in the `Duration` column of area Damage rows (200, 300, 380) are **not used**.

Effect types used in the live game:

| Type | What it does |
|---|---|
| Damage | each target takes a hit of `scale = Value` through section 7, tagged Ability. For a health-share ability see 8.5 |
| Heal | each target is healed `Value x 8` through section 10.1 |
| ApplyModifier | by `Stat`: `DamageTakenReduction` sets the reduction slot (7.2) to Value for Duration seconds; `Lifesteal` sets the unit's lifesteal to Value for Duration seconds (one slot; a new one overwrites); `Taunt` on an enemy caster makes the whole party target it for Duration seconds; any real stat name adds a timed Percent modifier of Value (may be negative) with the refresh rule of 2.2 |
| Shield | each target's shield becomes `max(current, Value x its max health)` and its timer `max(current, Duration)` (10.2) |
| Slow | each target is slowed (8.7) by Value for Duration seconds |
| Leap | Shadowstep's jump (8.6) |
| ReduceCooldown | the target's active ability timer advances by Value seconds, at most to ready (99 = ready now) |

### 8.4 Swing abilities (enemies)

Crushing Blow (Brute), Crushing Strike and Sweeping Cleave (Champion) "ride the swing": when the enemy is about to make a basic attack (6.2 step 1) and one of them is ready, it starts instead.

- **First use**: at spawn the ability's timer is set so it becomes ready `5 + 2 x k` seconds later, where `k` is the number of enemies of the same name already in the fight (in code: `combatSim.ts:353-354`, `:878`). So a pack of Brutes does not swing together. After that it follows its cooldown.
- **Lock**: the target is locked when the cast starts. For the whole cast the enemy keeps that target and does not move.
- **Cast time** (the telegraph): Crushing Blow 1.8 s; Crushing Strike 1.2 x 1.5 = 1.8 s; Sweeping Cleave 1.0 x 1.5 = 1.5 s (in code: `castTimes.ts:26-28`, PLACEHOLDER/DRAFT).
- **Landing**: a CurrentTarget blow needs the locked hero alive and within 1.5 x reach; otherwise it fizzles and the cooldown is refunded.
- **Recovery** (Champion only): after the blow lands, `attackTimer -= recovery`: Crushing Strike 1.0 s, Sweeping Cleave 0.8 s (in code: `castTimes.ts:37`, DRAFT).
- Only one cast at a time; the second ability waits for the next swing.

### 8.5 Crushing Blow as a health share

Crushing Blow does not use the Brute's Damage. Its base is

```
dmg = CrushingBlowHealthShare x HeavyBlowsVow x target max health
```

`PlacementData.csv` CrushingBlowHealthShare = **0.25** (PLACEHOLDER). HeavyBlowsVow is the Heavy Blows vow multiplier (1 without the vow; `03-meta.md`). Then steps 2 to 18 of section 7 apply as usual (defense, reductions, shields). Floor scaling and enrage do not change it, because it never reads the Brute's Damage. The `Value` 8 in row CrushingBlow_1 is not used.

### 8.6 The five hero abilities

All values from `AbilityData.csv` (Cooldown) and `AbilityEffectData.csv` (rows named `<Ability>_n`).

| Class | Ability (id) | Cooldown | Casts when | Effect |
|---|---|---|---|---|
| Fighter | Shield Brace (`ShieldBrace`) | 12 s | an enemy is within max(reach, 450) units | Damage-taken reduction 0.30 for 4 s on himself |
| Healer | Soothing Wave (`SoothingWave`) | 12 s | any ally is below 70% health | Heals every ally for `1 x 8` (section 10.1) |
| Caster | Mana Burst (`ManaBurst`) | 10 s | an enemy is within reach (3 hexes) | Centre on her target (or nearest enemy in reach). Row 1: slow 0.30 for 2 s on every enemy within 1 hex ring of the centre. Row 2: 1.6 x Damage to the same area. The centre is fixed by row 1, so a kill cannot move it |
| Archer | Pinning Shot (`PinningShot`) | 9 s | an enemy is within reach (3 hexes) | On the weakest enemy in reach: slow 0.50 for 2 s, then 2.2 x Damage. (Instant, not a projectile.) |
| Rogue | Shadowstep (`Backstab`) | 8 s | a valid leap target exists | Leap, then 2.5 x Damage on that enemy |

**Shadowstep leap** (`combatSim.ts:3734-3761`, `:4381-4399`): candidates are enemies within 3 hexes (`Backstab_1` Duration) that are either already next to the Rogue or have at least one free room hex beside them. Pick the lowest current health. If she is not already adjacent she moves instantly to the free hex beside the target that is nearest to her. The enemy becomes her target (and any "gave it up" block is cleared). The damage row then hits her target.

### 8.7 Slow and stun

- **Slow** `v` for `d` seconds: `v` is clamped to 0..0.9 and **halved against a boss**. One slot per unit: if already slowed, the strength becomes the larger of the two and the time left the longer of the two. A slowed unit's attack speed and step speed are both multiplied by `(1 - v)`.
- **Stun** for `d` seconds (**halved against a boss**): the unit's current cast or windup is cancelled and it does nothing for the duration; a longer stun replaces a shorter one.
- See OPEN-1 for a timer bug that affects both.

---

## 9. Roster passives

Each hero has two passives from `PassiveData.csv`: its class passive (Kind `Class`) and its personal passive (Kind `Personal`, `Owner` = character id; the character list is in `04-data.md`). A passive is a **trigger** plus effect rows in `AbilityEffectData.csv` whose `AbilityId` is the passive id. State resets every fight.

Firing rule (`combatSim.ts:3476-3491`): a passive fires only if its owner is alive, its internal cooldown is 0, and its **first row** finds a target. Then the internal cooldown (`InternalCooldown` column, seconds) starts and all rows apply in order. If the first row finds no target, nothing happens and the cooldown is not spent.

| Trigger | Fires when | TriggerValue |
|---|---|---|
| FightStart | the fight starts | unused |
| EveryNthAttack | the owner's basic attack deals damage (> 0) to an enemy; extra hits from Essences do not count. Count N hits, fire, reset | N |
| OnHitTaken | an enemy deals damage to the owner; the attacker is the trigger unit | unused |
| OnKill | the owner lands a killing blow on an enemy | unused |
| OnAllyFall | another hero dies | unused |
| OnHealGiven | the owner heals someone else for more than 0; that ally is the trigger unit | unused |
| OnAbilityCast | the owner casts its active ability | unused |
| Periodic | every N seconds of fight time | N seconds |
| WhileBelowHealth | while the owner's health fraction is below the line: re-applied just before its rows run out, so the buff holds and never stacks | the line |
| AllyBelowHealth | another hero's health fraction crosses below the line (it must rise above the line before it can trigger again for that hero); that ally is the trigger unit | the line |
| Aura | re-checked every N seconds; its rows are short timed effects, so the passive is "on" while its first row keeps finding a target | N seconds (0.25) |

### 9.1 Class passives

| Class | Passive | Trigger | Effect |
|---|---|---|---|
| Fighter | Shield Wall | Aura 0.25 s | Allies next to the Fighter get damage-taken reduction 0.15 for 0.5 s (so it holds while they stay adjacent, and drops within 0.5 s of leaving). Uses the single reduction slot (7.2) |
| Healer | Lingering Remedy | OnAbilityCast | After Soothing Wave: every ally gets a shield of 5% of its max health for 4 s |
| Caster | Overcharge | EveryNthAttack 4 | Every 4th Spark Bolt that lands: 0.6 x Damage (tag Ability) to the target and every enemy within 1 hex ring of it |
| Archer | Steady Aim | Aura 0.25 s | While no enemy is next to the Archer: +20% Damage (Percent modifier, 0.5 s, refreshed) |
| Rogue | Momentum | OnKill | Shadowstep becomes ready at once |

### 9.2 Personal passives

All numbers from the `AbilityEffectData.csv` rows named after the passive ("roster workbook" values).

| Id (owner) | Trigger, cooldown | Effect |
|---|---|---|
| ShieldForTheCompany (ftr_01) | AllyBelowHealth 0.4, 10 s | That ally gets a shield of 15% of its max health for 5 s |
| Riposte (ftr_02) | OnHitTaken, 3 s | 0.8 x Damage to the attacker if it is within 1.5 x her reach |
| BrawlersBlood (ftr_03) | WhileBelowHealth 0.5 | +35% AttackSpeed and lifesteal 0.15, each for 1 s, held while below the line |
| BarFight (ftr_04) | OnAbilityCast | 0.8 x Damage to every enemy within 1 hex ring of her (needs at least one) |
| GentleTonic (hlr_01) | OnHealGiven, 4 s | The healed ally gets a shield of 6% of its max health for 4 s |
| Triage (hlr_02) | AllyBelowHealth 0.3, 10 s | Heals that ally `2 x 8` |
| LastPrayer (hlr_03) | OnAllyFall, 999 s (once a fight) | Heals every ally `2 x 8` |
| PreciseIncision (hlr_04) | EveryNthAttack 3 | 1.2 x Damage to his target |
| EagerSpark (cst_01) | FightStart | Mana Burst is ready |
| ProdigysProof (cst_02) | OnKill | Mana Burst comes 3 s closer |
| Foretold (cst_03) | Periodic 10 s | Every ally +10% AttackSpeed for 4 s |
| LeastEffort (cst_04) | Aura 0.25 s | While no ally is next to him: +35% Damage (0.5 s, refreshed) |
| HuntersRush (arc_01) | OnKill | +40% AttackSpeed for 4 s |
| RallyingPresence (arc_02) | FightStart | Every ally +10% Damage for 8 s |
| PatientShot (arc_03) | EveryNthAttack 4 | 1.0 x Damage to the weakest enemy in reach |
| Ricochet (arc_04) | EveryNthAttack 5 | 0.8 x Damage to the target's area (1 hex ring around her target) |
| Ambush (rog_01) | FightStart | +50% Damage for 4 s |
| SnackBreak (rog_02) | OnKill | Heals herself `1.5 x 8` |
| DisarmingSmile (rog_03) | EveryNthAttack 4 | Her target: -25% Damage for 3 s |
| RooftopRoll (rog_04) | OnHitTaken, 8 s | Damage-taken reduction 0.50 for 1.5 s (applies from the next hit) |

The Healer's mote counts as a basic attack for EveryNthAttack.

---

## 10. Healing, shields, lifesteal, potions

### 10.1 Heal formula (`combatSim.ts:1368-1403`)

```
amount    = base x (1 + max(0, healer HealPower))
            x (1 + shopBuff.heal)                      if the healer is on the party side
            x (1 + Blessed Brace bonus)                if the target is a bracing Fighter with that Essence
effective = min(amount, target max health - target health)
```

If `effective <= 0` nothing happens. Otherwise health rises by `effective` and "heal applied" is announced. Listeners, in order: roster passives (on-heal-given), healing threat (5.4), healing totals. Then the Lifeward Sigil (section 15).

The heal unit is **8** (in code: `combatSim.ts:34`, DRAFT, no CSV home): a Heal row heals `Value x 8`.

A **raw heal** (lifesteal-like Essences, Sigils, Saving Grace) skips the first formula line: it is just clamped to missing health, announced, and passed to Lifeward.

### 10.2 Shields

Each unit has **one shield**: an amount and a timer (code name `mercyShield`).

- Granting a shield of size `s` for `d` seconds: `amount = max(amount, s)`, `timer = max(timer, d)`. Shields do not add up. See OPEN-10.
- It absorbs damage at step 12 of section 7.
- When the timer ends the shield is removed.
- All hero shields and wards are removed when the fight ends.
- The party Essence Warding Start is a separate pool (the "ward") that absorbs before the shield and has no timer.

### 10.3 Lifesteal

After a unit deals damage (section 7 step 16): `steal = its lifesteal slot (Brawler's Blood) + groupBuff.lifesteal (heroes)`. If `steal > 0` and it is alive, it heals itself `damage x steal` through the heal formula of 10.1 (so Heal Power and the shop heal buff apply). Lifesteal heals add no threat.

### 10.4 The potion belt (`combatSim.ts:1728-1735`)

The party carries a number of potion charges (bought in the shop; `01-run.md`). The check runs in each hero's timer step (1.2 item 9), heroes in id order:

- If charges > 0 and the hero is alive and `health < PotionBelow x max health`: one charge is used and the hero is healed `min(PotionHeal x max health, missing health)`.
- `EconomyData.csv` PotionBelow = **0.35**, PotionHeal = **0.4** (both PLACEHOLDER).
- No Heal Power, no cooldown, automatic. Several heroes can each use a charge in the same tick.
- Charges left after the fight go back to the run.

---

## 11. Enemies

### 11.1 Types (`EnemyData.csv`; every stat is a PLACEHOLDER or DRAFT)

| Enemy | Role | HP | Damage | Attacks/s | Defense | Move speed | Reach | Behaviour |
|---|---|---|---|---|---|---|---|---|
| Grunt | Melee | 110 | 8 | 1.0 | 0 | 280 | 1 | Walks to its target and attacks |
| Cutthroat | Melee, flanker | 80 | 9 | 1.2 | 0 | 380 | 1 | As a Grunt, but a Fighter pulls it at 0.25 (5.1), so it goes for the backline |
| Brute | Tank | 320 | 6 | 0.6 | 10 | 220 | 1 | **Brute Taunt**: cooldown 12 s, first cast 12 s into the fight, instant; the whole party must target it for 3 s (5.2). **Crushing Blow**: cooldown 12 s, first at 5 s (+2 s per earlier Brute), 1.8 s telegraph, 25% of the target's max health (8.4, 8.5) |
| Archer | Ranged | 100 | 3 | 0.6 | 0 | 240 | 3 | Walks until its target is within 3 hexes, then shoots; never backs away |
| Shaman | Healer | 180 | 4 | 0.8 | 0 | 240 | 2 | See below |
| Champion | Tank, boss | 190 | 2.7 | 0.5 | 10 | 200 | 1 | Section 12 |
| War Banner | Melee | 300 | 0 | 0.1 | 0 | 0 | 1 | Never moves; deals no damage; the party's objective in Champion phase 3 |

**Shaman** (`combatSim.ts:3274-3304`): each time its attack timer is ready,

1. If it is the **last enemy alive** it attacks (it does not heal itself).
2. Otherwise find the most hurt living enemy (lowest health fraction among those below max health, itself included). If that unit is below 85% health (in code: `combatSim.ts:273`): if it is within reach, heal it (after the 0.6 s windup; the target must still be alive and hurt); if it is out of reach, wait.
3. Otherwise attack its target if within reach.

Shaman heal = `8 x 0.25 x damageScale` (`AbilityEffectData.csv` ShamanHeal_1 Value 0.25; `damageScale` from 11.2), then the heal formula of 10.1 without the party factors.

### 11.2 Floor scaling (`combatSim.ts:856-867`)

```
floors      = max(0, floor - 1)
healthScale = EnemyMult x FloorGrowth^floors x (boss: BossHealthMult)
damageScale = EnemyMult x FloorGrowth^floors x (boss: BossDamageMult)
```

Each is one Multiplier modifier on Health and on Damage.

- `FloorGrowth` = **1.17** per floor (`EnemyScalingData.csv` FloorGrowth). Floor 10 = 1.17^9 = 4.108.
- `EnemyMult` = **1.1** in the live game (in code: `src/game/params.ts:42`, the `mult` start parameter), x `ProgressionData.csv` TutorialEnemyMult (0.8) in Training. OPEN-3.
- `BossHealthMult` / `BossDamageMult` = 1 in a normal run (debug tools change them).
- Vows (`03-meta.md`) add more Multiplier modifiers: enemy AttackSpeed (all enemies), Health (bosses; see OPEN-4), Damage (Brute and Champion).
- Attack speed, defense, move speed and reach do not scale with the floor.

### 11.3 Enrage (`combatSim.ts:1680-1692`)

From **45 s** into a fight, and every **5 s** after, every living enemy's Damage gets a Percent bonus of `0.10 x step` (step 1 at 45 s, step 2 at 50 s, and so on; the bonus is replaced, not added). Enemies that spawn later get the current step at once. In code: `combatSim.ts:255-257`. Health-share blows (8.5) are not affected.

### 11.4 Reinforcement waves

A room may carry one wave (`01-run.md`): a list of enemies that appears a set number of seconds into the fight (6 to 12 s, in code: `runConfig.ts:77-78`). Wave enemies are built for the room's floor, get the current enrage step, are placed at a Scattered random point (4.2) and are snapped to free hexes on the same tick. The fight cannot be won while a wave is still pending.

---

## 12. The boss: Goblin Champion

Floor 10's Boss room holds the Champion alone (`runManager.ts:394`). Every number here is **DRAFT** (`championConfig.ts`, `castTimes.ts`); the stat row is `EnemyData.csv` Champion. Placement pattern is Scattered; no flankers.

### 12.1 Attacks

| Attack | Cooldown (`AbilityData.csv`) | Telegraph | Effect | Recovery |
|---|---|---|---|---|
| Axe swing | 0.5 per second | 0.6 s windup | 1 x Damage | none |
| Crushing Strike | 14 s | 1.8 s | 7 x Damage on the locked hero | 1.0 s |
| Sweeping Cleave | 11 s | 1.5 s | 2.5 x Damage on every hero within 2 hex rings | 0.8 s |

Both specials are swing abilities (8.4); first uses at 5 s into the fight for each (they cannot overlap, so the second waits for the next swing). Slows and stuns on the Champion are halved (8.7).

### 12.2 Call Reinforcements (`championConfig.ts:10-17`, `combatSim.ts:4195-4237`)

- Triggers when the Champion's health first falls to **70%** and to **40%** of max. Each threshold fires once; one hard hit that crosses both gives one call now and the second call as soon as there is room.
- A call needs room: `called goblins alive + 3 <= 4` (the cap). Otherwise it waits.
- The Champion stands still and casts for **1.5 s** (not multiplied by the boss factor), then **Grunt, Grunt, Archer** appear around it, 220 units away, at angles `0.6 + n x 2pi/3` radians, then snap to hexes.
- Called goblins are built as enemies of floor `max(1, bossFloor - 4)` (floor 6) and behave as normal enemies.
- When the Champion dies, every goblin it called and its banner die with it.

### 12.3 Phases (`championConfig.ts:22-24`, `combatSim.ts:4140-4186`)

| Phase | Starts at | Change |
|---|---|---|
| 1 | start | none |
| 2 | health <= 70% | Crushing Strike and Sweeping Cleave cooldowns x 0.7. Crushing Strike no longer locks the Champion's own target: it locks the hero within 1.5 x reach with the **least max health** |
| 3 | health <= 40% | A **War Banner** appears at the Champion's position + 160 on y (then snaps to a hex), built for floor 6. While the banner lives the Champion's damage-taken reduction slot is held at **0.60**. The banner is an objective: every hero targets it first (5.2). Every **8 s** in phase 3 the Champion's Damage gains a further **+10%** Percent (adds to fight enrage) |

Each phase starts once. The banner does not count toward the reinforcement cap. OPEN-9.

---

## 13. Group buffs and shop buffs in combat

How buffs are offered, paid for and how long they last is in `01-run.md`. `BuffData.csv` holds the amounts (all PLACEHOLDER). An offer's strength is `Amount x tier` with tier Small 0.6 / Standard 1.0 / Great 1.5 (in code: `buffs.ts:24`). Running timed buffs of the same kind add up.

Timed group buffs (they apply to heroes only):

| Buff (Kind) | Standard amount | Hook |
|---|---|---|
| Battle Fury (Damage) | 0.20 | section 7 step 4 |
| Quickened Blades (AttackSpeed) | 0.20 | 6.1 |
| Keen Edge (Crit) | 0.15 | added to crit chance, step 6 |
| Hastened Spirits (Cooldown) | 0.30 | added to the cooldown recharge rate, 1.2 item 12 |
| Stone Skin (Defense) | 20 points | added to defense, step 7 (total still capped at 90) |
| Warding Light (Guard) | 0.15 | step 5; the summed guard is capped at 0.75 (in code: `buffs.ts:84`) |
| Gentle Mending (Regen) | 0.015 | share of max health per second, 1.2 item 10 |
| Spoils of War (KillHeal) | 0.15 | when an enemy dies, every living hero gains `amount x that enemy's max health`, capped at max health (no heal event) |
| Vampiric Edge (Lifesteal) | 0.10 | added to lifesteal, 10.3 |

Instant group buffs (`combatSim.ts:1236-1265`):

| Buff | Standard amount | Effect |
|---|---|---|
| Divine Smite | 0.20 | Every living enemy loses `amount x its max health` as raw damage (7.3). Only during a fight |
| Divine Shield | 0.30 | Every living hero's shield becomes `max(current, amount x max health)` for at least 20 s (in code: `buffs.ts:30`). Only during a fight |
| Divine Healing | 0.35 | Every living hero is healed `amount x max health` (clamped; no Heal Power). Also usable between fights. Refused if nobody is hurt |

Shop buffs (bought from the goblin shopkeeper, `01-run.md`) give three numbers for the fight: `damage` (step 4), `guard` (step 5, capped 0.75) and `heal` (10.1).

---

## 14. Essences in combat

Rules common to all Essences:

- An Essence belongs to a basic class (every hero of that class in the party has it), or to the party.
- **Ranks**: I, II, III. Every number below is the **Rank III** value. The rank factor `R` is **0.5 / 0.75 / 1.0** (in code: `cards.ts:259`); where a formula shows `x R`, multiply by it. Numbers without `R` do not change with rank.
- All Essence numbers are **DRAFT** and live in code: `cards.ts:52-82` (table `ESS`) and `cards.ts:32-50` (table `CARD_NUM`, for the older party Essences). There is no CSV yet.
- Which Essences are offered, rarity, exclusions and rank-ups are in `01-run.md`.
- "Extra hit" means a hit through section 7 with the given scale and the extra tag Card, so it triggers no on-hit effects, no every-Nth counters and no Opening Strike.

### 14.1 Hooks

| Hook | When |
|---|---|
| Fight start | after "fight started" (4.4) |
| Launch | a basic attack leaves the hero (6.2 step 5, 6.3) |
| Outgoing | section 7 step 2 |
| Incoming | section 7 step 10 |
| On hit | section 7 step 18, for the hero's own hits not tagged Card |
| On kill | 7.4, last |
| On cast | when the ability is cast, before its rows apply |
| After cast | after all its rows applied |
| Speed | in `attackSpeedNow` (6.1) |
| Tick | 1.2 item 3 |

### 14.2 Outgoing damage multipliers (hero source, enemy target)

All multiply together. "Auto" = the hero's own basic attack.

| Essence (id) | Class | Applies to | Multiplier |
|---|---|---|---|
| Stinging Mote (`h_stinging_mote`) | Healer | the mote | 1 + 0.5 x R |
| Focused Spark (`c_focused_spark`) | Caster | Auto | 1 + 0.08 x R x stacks (14.4) |
| Far Sight (`c_far_sight`) | Caster | Auto, target at least 3 hexes away | 1 + 0.20 x R |
| Arcane Distance (`c_arcane_distance`) | Caster | Auto and Mana Burst, while no enemy is within 2 hexes of her | 1 + 0.20 x R |
| Hammer and Anvil (`s_anvil`) | Caster (needs Fighter) | Mana Burst, target next to a Fighter | 1 + 0.20 x R |
| Crippling Shot (`a_crippling_shot`) | Archer | Auto, target slowed | 1 + 0.20 x R |
| Eagle Eye (`a_eagle_eye`) | Archer | Pinning Shot, target at least 3 hexes away | 1 + 0.20 x R |
| Finishing Shot (`a_finishing_shot`) | Archer | Pinning Shot, target below 40% health | 1 + 0.5 x R |
| Covering Fire (`s_covering_fire`) | Archer (needs Fighter) | Auto, target is attacking a Fighter | 1 + 0.20 x R |
| Spotter (`s_spotter`) | Archer (needs Healer) | Auto, target hit by a Healer's mote in the last 3 s | 1 + 0.20 x R |
| Slowed Prey (`s_slowed_prey`) | Archer (needs Caster) | Auto, target still slowed by Mana Burst | 1 + 0.20 x R |
| Flanking Cuts (`r_flanking_cuts`) | Rogue | Auto, another hero is next to the target | 1 + 0.20 x R |
| Opening Cuts (`r_opening_cuts`) | Rogue | Auto, the first 3 / 4 / 5 hits (by rank) on a new target | 1.25 |
| Fortified Flank (`s_fortified_flank`) | Rogue (needs Fighter) | Auto, target next to a Fighter | 1 + 0.20 x R |
| Cutthroat (`s_cutthroat`) | Rogue (needs Caster) | Auto, target still slowed by Mana Burst | 1 + 0.20 x R |
| Long Shadow (`r_long_shadow`) | Rogue | Shadowstep | 1 + 0.20 x R |
| Coup (`r_coup`) | Rogue | Shadowstep, target below 40% health | 1 + 0.5 x R |
| Killing Spree (`r_killing_spree`) | Rogue | Shadowstep | 1 + 0.20 x R x spree stacks (max 3) |
| Shadow Pin (`s_shadow_pin`) | Rogue (needs Archer) | Shadowstep, target pinned by Pinning Shot | 1 + 0.30 x R |
| Shoulder to Shoulder (`f_shoulder_to_shoulder`) | Fighter | any hit by a hero standing next to a Fighter who has it (not the Fighter himself; counted once) | 1 + 0.10 x R |
| Exposing Cuts (`f_exposing_cuts`) | Fighter | any hit on a target with expose stacks | 1 + step x stacks (14.4) |
| Marked Prey (`a_marked_prey`) | Archer | any hero's hit on a marked target | 1 + mark (0.06 x R) |
| Tight Formation (`tight_formation`) | Party | any hero hit | 1 + 0.04 x R x min(2, heroes next to the attacker) |
| Elite Hunters (`elite_hunters`) | Party | target is an Elite | 1 + 0.20 x R (OPEN-4) |
| First Strike (`first_strike`) | Party | fight time < 3 s | 1 + 0.20 x R |
| Boss Slayer (`boss_slayer`) | Party | target is a boss | 1 + 0.25 x R |

Crit: **Composure** (`a_composure`, Archer): +0.10 x R crit chance while Steady Aim is on. **Deadeye** (`a_deadeye`): see 14.4.

### 14.3 Incoming damage multipliers (hero target)

| Essence (id) | Rule | Multiplier |
|---|---|---|
| Brace Together (`f_brace_together`) | the target stands next to a Fighter whose Shield Brace is up (not the Fighter himself); best of several | 1 - 0.20 x R |
| Wide Wall (`f_wide_wall`) | the target is not next to the Fighter but within 2 hexes; best of several | 1 - wall x 0.66 x R, where wall = Shield Wall's value incl. Phalanx |
| Hold the Line (`f_hold_the_line`) | the Fighter has 2 or more heroes next to him | 1 - 0.10 x R (also 1% of max health per second regen, not ranked) |
| Slip Away (`r_slip_away`) | within 3 s of the Rogue's kill | 1 - 0.30 x R |

These multiply with each other and are separate from the reduction slot (7.2).

### 14.4 Triggered and changed effects, by class

**Fighter**

| Essence (id) | Effect |
|---|---|
| Pommel Strike (`f_pommel_strike`) | On hit (Auto): every 4th hit stuns the target 1 s x R |
| Sweeping Cut (`f_sweeping_cut`) | On hit (Auto): the nearest other enemy next to the Fighter takes an extra hit, 0.5 x R |
| Exposing Cuts (`f_exposing_cuts`) | On hit (Auto): target gains 1 expose stack (max 5), timer 6 s (refreshed); step = 0.04 x R. All stacks drop when the timer ends |
| Second Breath (`f_second_breath`) | On hit (Auto) while braced: raw heal 2% x R of max health |
| Measured Pace (`f_measured_pace`) | Speed: x (1 + 0.10 x R x heroes next to him) |
| Long Brace (`f_long_brace`) | Shield Brace lasts 2 s x R longer |
| Shield Slam (`f_shield_slam`) | On cast: every enemy next to him takes 1.0 x R x Damage (Ability, Card) and is slowed 0.30 for 2 s |
| Spiked Shield (`f_spiked_shield`) | While braced, an enemy whose hit damages him takes 0.2 x R x his Damage back (Thorns, Card) |
| Unbreakable (`f_unbreakable`) | On cast: shield of 20% x R of max health for the brace's duration. If any shield is left when the brace ends: Shield Brace comes 3 s closer |
| Phalanx (`f_phalanx`) | Shield Wall's 0.15 becomes 0.15 + 0.05 x R |
| Guardian's Oath (`f_guardians_oath`) | An adjacent ally below 30% health gets max(wall value, 0.15 + 0.15 x R) instead |
| Blessed Brace (`s_blessed_brace`, needs Healer) | Heals on the bracing Fighter x (1 + 0.30 x R) (10.1) |

**Healer**

| Essence (id) | Effect |
|---|---|
| Steady Hands (`h_steady_hands`) | Mend's base x (1 + 0.20 x R) on a target below 40% health |
| Close Care (`h_close_care`) | Mend and Soothing Wave base x (1 + 0.20 x R) on an ally next to the Healer (not herself) |
| Splash Mend (`h_splash_mend`) | After Mend: the most hurt ally next to the target is healed base x 0.5 x R |
| Renewal (`h_renewal`) | After Mend: the target also receives base x 0.3 x R over 4 s, as one heal per second (10.1 each) |
| Remedy Touch (`h_remedy_touch`) | After Mend: shield of 3% x R of max health for 4 s on the target, at most once per 4 s per ally. Counts as a Lingering Remedy shield |
| Stinging Mote (`h_stinging_mote`) | On hit (mote): slow 0.20 for 1.5 s (plus the multiplier in 14.2) |
| Watchful Eye (`h_watchful_eye`) | Soothing Wave's 70% line becomes 70% + 10% x R |
| Calming Tide (`h_calming_tide`) | On cast: every enemy next to any hero is slowed 0.30 x R for 3 s |
| Second Tide (`h_second_tide`) | 2 s after the cast: every ally is healed again, `1 x 8 x 0.5 x R` |
| Brimming Wave (`h_brimming_wave`) | Soothing Wave's overheal on an ally becomes a shield: min(overheal, 0.10 x R x max health) for 4 s |
| Tidal Surge (`h_tidal_surge`) | On cast: every ally +0.20 x R AttackSpeed (Percent) for 5 s |
| Mana Tide (`s_mana_tide`, needs Caster) | On cast: every Caster's Mana Burst comes 2 s x R closer |
| Thick Remedy (`h_thick_remedy`) | Lingering Remedy's 5% becomes 5% + 3% x R |
| Long Remedy (`h_long_remedy`) | Lingering Remedy lasts 4 s x R longer |
| Backlash (`h_backlash`) | When an enemy's hit uses up a Lingering Remedy shield: that enemy takes raw damage = the shield's size when granted x 1.0 x R |
| Field Medic (`s_field_medic`, needs Rogue) | Speed: a Rogue holding this Healer's Lingering Remedy shield attacks x (1 + 0.20 x R) |
| Saving Grace (`h_saving_grace`) | Once per fight per Healer: a hero who would die is left at 1 health, then raw-healed 30% x R of max health |

**Caster**

| Essence (id) | Effect |
|---|---|
| Forked Spark (`c_forked_spark`) | On hit (Auto): the nearest other enemy next to the target takes an extra hit, 0.6 x R |
| Focused Spark (`c_focused_spark`) | Launch: same target as the last bolt: stacks +1 (max 5); a new target: stacks = 0 |
| Static (`c_static`) | On hit (Auto): target static stacks +1 (max 3, 2 s); slow = 0.10 x R x stacks for 2 s |
| Quick Study (`c_quick_study`) | Speed: x (1 + 0.15 x R) |
| Wide Burst (`c_wide_burst`) | After cast: enemies in the second hex ring around Mana Burst's centre (beyond ring 1, within ring 2) take 1.6 x Damage x 1.0 x R |
| Afterburst (`c_afterburst`) | 1.5 s after the cast: enemies within 1 ring of the same point take 1.6 x Damage x 0.7 x R |
| Mana Rift (`c_mana_rift`) | After cast: a field at the centre, 1 ring, for 4 s; once per second each enemy inside takes 1.6 x Damage x 0.3 x R |
| Binding Burst (`c_binding_burst`) | Mana Burst's slow becomes 0.30 + 0.15 x R, for 3 s |
| Cascade (`c_cascade`) | On kill by Mana Burst: on the next tick every enemy within 1 hex of where it died takes 1.6 x Damage x 0.8 x R |
| Quick Charge (`c_quick_charge`) | Overcharge fires every 3rd bolt (one rank only) |
| Overload (`c_overload`) | Overcharge's 0.6 becomes 0.6 + 0.30 x R |
| Grounding Charge (`c_grounding_charge`) | Overcharge's hits slow 0.20 for 2 s x R |
| Feedback (`c_feedback`) | Each Overcharge: Mana Burst comes 1 s x R closer |
| Spellweave (`c_spellweave`) | After Mana Burst, the next 2 / 3 / 4 bolts (by rank) each set off Overcharge |
| Grounded Shield (`s_grounded_shield`, needs Fighter) | An Overcharge hit on an enemy next to a Fighter gives that Fighter a shield of 4% x R of max health for 4 s |

**Archer**

| Essence (id) | Effect |
|---|---|
| Double Nock (`a_double_nock`) | On hit (Auto): every 5th hit, an extra hit on the same target, 1.0 x R |
| Piercing Arrow (`a_piercing_arrow`) | On hit (Auto): the nearest enemy directly behind the target (up to 1.5 x S past it, within 0.5 x S of the line) takes an extra hit, 0.6 x R |
| Marked Prey (`a_marked_prey`) | On hit (Auto): target marked 0.06 x R for 4 s |
| Quick Draw (`a_quick_draw`) | Speed: x (1 + 0.15 x R) |
| Crippling Shot (`a_crippling_shot`) | On hit (Auto): slow 0.15 for 1.5 s |
| Deep Pin (`a_deep_pin`) | Pinning Shot's slow lasts 2 s x R longer |
| Nailed Down (`a_nailed_down`) | Pinning Shot stuns 1 s x R first; the slow's duration is extended by the same time |
| Volley (`a_volley`) | After cast: the next weakest enemy in Pinning Shot's reach takes 2.2 x Damage x 0.8 x R |
| Finishing Shot (`a_finishing_shot`) | On kill by Pinning Shot: it comes 3 s closer (plus 14.2) |
| Eagle Eye (`a_eagle_eye`) | Pinning Shot reaches 1 hex farther (plus 14.2) |
| Steadier Aim (`a_steadier_aim`) | Steady Aim's 0.20 becomes 0.20 + 0.10 x R |
| Unshaken (`a_unshaken`) | Steady Aim stays on for 2 s x R after an enemy becomes adjacent |
| Light Feet (`a_light_feet`) | Tick: when an enemy is next to the Archer and the hop is off cooldown, she moves instantly to a free neighbouring hex that is next to no enemy (the one farthest from the adjacent enemies). Cooldown 8 / 7 / 6 s by rank. Not while casting an ability or stunned |
| Deadeye (`a_deadeye`) | Launch, while Steady Aim is on: every 4th arrow is armed. An armed arrow always crits and adds 0.5 x R to the crit factor |

**Rogue**

| Essence (id) | Effect |
|---|---|
| Envenomed (`r_envenomed`) | On hit (Auto): poison stacks +1 (max 3); damage per second = stacks x 0.10 x R x this hit's damage; 4 s, refreshed. Raw damage every tick |
| Flurry (`r_flurry`) | On hit (Auto): every 5th hit, an extra hit on the same target, 1.0 x R |
| Blood Thief (`r_blood_thief`) | On hit (Auto): raw heal 0.06 x R x damage dealt |
| Vanish (`r_vanish`) | After Shadowstep: hidden (cannot be targeted, 5) for 1 s x R |
| Hamstring (`r_hamstring`) | After Shadowstep: target slowed 0.40 x R for 3 s |
| Twin Shadows (`r_twin_shadows`) | After Shadowstep: the weakest other enemy next to the target takes 2.5 x Damage x 0.8 x R |
| Long Shadow (`r_long_shadow`) | Shadowstep reaches 4 hexes (plus 14.2) |
| Shadow Pin (`s_shadow_pin`) | Shadowstep picks a pinned enemy first (plus 14.2) |
| Adrenaline (`r_adrenaline`) | On kill: +0.20 x R AttackSpeed (Percent) for 4 s |
| Near Miss (`r_near_miss`) | An enemy she hit in the last 3 s is killed by someone else: Shadowstep comes 4 s x R closer |
| Slip Away (`r_slip_away`) | On kill: 3 s of the multiplier in 14.3 |
| Killing Spree (`r_killing_spree`) | On kill by Shadowstep: spree stacks +1 (max 3), kept for the fight |
| Shadow Dance (`r_shadow_dance`) | After Momentum fires, the next Shadowstep also leaps on to a second valid enemy and hits it for 2.5 x Damage x 1.0 x R |

### 14.5 Speed multipliers (part of `attackSpeedNow`, 6.1)

Measured Pace, Quick Study, Quick Draw, Field Medic (above), and the party Essences **Skirmish Line** (`skirmish_line`: a hero with no hero next to it, x (1 + 0.06 x R)) and **Rally** (`rally`: after the first hero falls in a fight, every hero x (1 + 0.20 x R) for the rest of it).

### 14.6 Party Essences and timing helpers

| Essence (id) | Effect |
|---|---|
| Warding Start (`warding_start`) | Fight start: every living hero gets a ward of 8% x R of max health (10.2) |
| Veteran Tactics (`veteran_tactics`) | Fight start: each hero's cooldown timer is raised to at least 0.25 x R of its cooldown |
| Mender's Instinct (`menders_instinct`) | Fight start: each Healer's ability timer is raised to at least R x its cooldown (ready at Rank III); for a Healer it replaces Veteran Tactics |
| Overtime (`overtime`) | Cooldown recharge rate +0.35 x R (1.2 item 12) |
| Second Wind (`second_wind`) | When a room is won: every living hero gains 8% x R of max health |
| Tight Formation, Elite Hunters, First Strike, Boss Slayer | 14.2 |
| Skirmish Line, Rally | 14.5 |
| Fortune's Edge, Gauge Surge | retired: never offered, no effect |

**Delayed effects** (Second Tide, Afterburst, Cascade) run in step 6 of the tick once their time has come, and only if the caster is still alive. **Fields** (Mana Rift) pulse once per full second in the same step. Both are cleared when the fight ends.

---

## 15. Sigils in combat

A Sigil is a permanent passive in a hero's weapon or armor socket (`03-meta.md`). `SigilData.csv` gives Value, Value2, Value3 (all DRAFT). The main value grows with the sigil's rank: `v = Value x (1 + SigilRankGrowth x (rank - 1))` (`GearProgressionData.csv` SigilRankGrowth 0.05, max rank 10). `v2`, `v3` are Value2, Value3 unscaled, except Bulwark Stone's `v2`, which scales like `v`. "Rank 10" means the top-rank extra is on. A hero carries at most one copy of a type.

| Sigil | Slot | Hook | Rule |
|---|---|---|---|
| Severing Edge | Weapon | on hit (not Card/Thorns hits) | Counts the hero's hits on one enemy (a new enemy resets the count). Every `v2`-th (4th) hit opens a **wound**: `v (0.03) x target max health` raw damage per second for `v3` (4) s, applied every tick. A new wound replaces the hero's existing wound on that enemy. Rank 10: up to 3 wounds from this hero on one enemy; after that the one with the least time left is replaced |
| Chain Spark | Weapon | on kill | When this hero's hit kills an enemy: the nearest other enemy within `v2` (2) hexes x 1.05 of the dead one takes `v (0.5) x the killing blow's applied damage` as raw damage. Rank 10: it jumps once more from that enemy. A kill by raw damage does not arc |
| Hunter's Mark | Weapon | on hit / step 3 | The first enemy this hero damages each fight is marked: it takes `x (1 + v)` (0.08) from every party unit. Several marks on one enemy: the highest counts. Rank 10: when the marked enemy dies the hero may mark again |
| Opening Strike | Weapon | step 3 | The hero's first hit each fight (not Card/Thorns) deals `x (1 + v)` (0.6). Rank 10: that hit also stuns for `v2` (1) s |
| Vanguard's Call | Weapon | tick / step 3 | "Holds" while no living ally is both nearer to the hero's nearest enemy than the hero is and within 0.5 x S of the straight line from the hero to that enemy. While it holds: damage `x (1 + v)` (0.10). Rank 10: also +`v3` (0.10) AttackSpeed (Percent) while it holds |
| Bulwark Stone | Armor | step 8 | The wearer takes `x (1 - v)` (0.08). A hero next to a wearer takes `x (1 - v2)` (0.04; x2 at rank 10); with several wearers adjacent the best one counts. Both can apply to the same hit |
| Second Wind | Armor | tick | Once per fight, when health <= `v3` (0.25) of max: raw-heals `v (0.30) x max health` spread evenly over `v2` (3) s. Rank 10: also a shield of 15% of max health for 3 s (in code: `combatSim.ts:2144`) |
| Rooted | Armor | tick / step 7 | After the hero has not moved for `v2` (2) s: +`v` (12) defense points. Any movement resets the timer. Rank 10: while rooted, slows on the hero are removed every tick |
| Last Rally | Armor | on death of an ally | When a hero next to the wearer dies: for `v2` (6) s the wearer deals `x (1 + v)` (0.15) damage and has +`v` AttackSpeed (Percent). A second fall refreshes, it does not stack. Rank 10: also raw-heals `v3` (0.10) x max health |
| Lifeward | Armor | after any heal on the wearer | The nearest other living hero gets a shield of `v (0.25) x the health actually healed` for `v2` (3) s (x2 at rank 10), but only if that is bigger than the shield it has; then it replaces it (amount and timer) |

Sigil state resets every fight.

---

## 16. Fight end

Checked at the end of every tick, in this order (`combatSim.ts:1624-1635`):

1. No hero alive: **Wiped**.
2. No enemy alive and no wave pending: **Won**.
3. Fight time >= 1800 s (in code: `combatSim.ts:258`): **Timed out** (a guard; treated as not won).

On end: projectiles, fields and delayed effects are removed; all hero shields and wards are removed; "fight ended" is announced.

Before the next fight (`combatSim.ts:1048-1169`): enemies are removed. For each hero: health carries over; fallen heroes stay fallen (revives are in `01-run.md`); target, casts, timed buffs, reductions, slows, stuns, passive state, Essence state, Sigil state and threat are cleared; ability cooldown timers are kept for living heroes; positions go back to the rally slots (4.1). The Second Wind party Essence applies when the room was won.

---

## 17. Live config and dormant switches

### 17.1 Live values that differ from the code defaults (`runManager.ts:775-809`)

| Setting | Live value | Meaning |
|---|---|---|
| `enemyStatMult` | 1.1 (x 0.8 in Training) | 11.2 |
| `hexMovement` | on | sections 3-5 |
| `randomEnemySpawn` | on | spawn patterns, 4.2 |
| cast times (`installShippedCastTimes`) | on | windups, casts, projectiles (6, 8.2) |
| `swingAbilities` | CrushingBlow, CrushingStrike, SweepingCleave | 8.4 |
| `percentBlows` | CrushingBlow = 0.25 | 8.5 |
| `tauntCastRange` | 450 | SelfIfEnemyInRange, 8.3 |
| `holdCooldowns` | on | 8.1 |
| `autoActives` | on | 8.1 |
| `lastHealerAttacks` | on | Shaman, 11.1 |
| `healerSmitesWhenIdle` | on | Healer, 4.3 and 6.5 |
| `bossReinforce`, `bossPhases` | set | section 12 |
| vows | from the save | 11.2 |
| run options | roster heroes, Essence picks, shop, permanent gear, gear choice, treasure chests; placement on | `01-run.md` |

### 17.2 Switches that are off or have no effect in the live game (kept for tests; do not build)

| Switch or feature | State in the live game |
|---|---|
| `threatTargeting` (tank picks its lowest-threat enemy) | off |
| Hero Taunt; `swingRedirect` (a Taunt pulls a Crushing Blow) | set, but no live hero has Taunt, so it never happens |
| `swingBodyguard` | off |
| Free movement: separation push, kiting, preferred distance bands, `abilityReachMult`, radius columns in world units | replaced by hexes |
| Miracle Gauge and Miracles | not used; group buffs replaced them |
| Terrain (Cover, High Ground, Embers) | off (`TerrainRoomChance` 0) |
| Trigger modes other than OnCooldown; target priorities other than Closest | never set |
| `rangedBacklinePull`, `retargetMargin` | 1.0 / unused with sticky targets |
| Fortitude, DeathDefy and the other tier 2-3 stats in `StatDef.csv` | never set (all -1) |
| Legacy heroes and everything keyed to them: Warrior, Priest, Assassin, Barbarian, Summoner, Mage, Dragoon; Execute sequence, Bloodrush, Dragon Dive, spirits, Mercy, Arcane Momentum, Flanker, Steel Arc, Primal Fury, and their Essences in `CARD_NUM` | not in any live party |
| Elite flag on enemies | no enemy has it (OPEN-4) |

---

## 18. OPEN: contradictions and unclear points

| # | Where | Issue |
|---|---|---|
| OPEN-1 | `combatSim.ts:1003`, `:1701`, `:2692-2694` | Stun, slow and hidden timers only count down, and stun only stops a unit, when the party owns at least one Essence (`cardsOn`). With no Essence yet (the first rooms of every run), Mana Burst's and Pinning Shot's 2 s slows **never expire** for the rest of the fight, and a rank 10 Opening Strike stun cancels the cast but does not hold the enemy. This looks like a bug. Recommended for the port: always run these timers. Needs the director's decision because it changes early-run balance |
| OPEN-2 | `runManager.ts:723`, `:1889` | The old stat-rank sidebar is still pushed into fights and `buyStat` still exists. Is there any live way to buy those ranks, or should the port drop the hook? (see `01-run.md`) |
| OPEN-3 | `runManager.ts:267` vs `src/game/params.ts:42` | The options default says enemy multiplier 1.3 ("shipped"); the game starts with 1.1 unless the `mult` parameter is given. This spec uses 1.1 |
| OPEN-4 | `EnemyData.csv` IsElite | No enemy row is an Elite, so nothing in a fight is ever "elite": the Elite Hunters Essence does nothing, the elite-health vow only affects the boss, and the 1.5 x windup factor only affects the boss. Elite rooms differ only by their pack (`01-run.md`). Intended? |
| OPEN-5 | `AbilityData.csv` notes vs `castTimes.ts:26-28` | Notes say Crushing Blow casts 1.5 s (code 1.8), Crushing Strike 1.8 s (code 1.2 x 1.5 = 1.8), Sweeping Cleave windup 1.4 s (code 1.0 x 1.5 = 1.5). The `ShamanHeal_1` note says heals scale by 1.08 per floor (code: the damage scale, 1.17). The Champion note says about 1850 health on floor 10 (at 1.17 and x1.1 it is about 859). `CrushingBlow_1` Value 8 is unused. This spec follows the code |
| OPEN-6 | `AbilityData.csv` ShieldBrace note vs `runManager.ts:797` | The note says Shield Brace casts "only with an enemy in reach" (1 hex, 190 units). The code uses max(reach, 450), a setting made for the old Warrior Taunt, so the Fighter braces when an enemy is about 2 hexes away. Which is intended? |
| OPEN-7 | `PlacementData.csv`, `BasicClassData.csv`, `castTimes.ts` | Reach, windups and cast times are split across two CSVs and code. Cast times, recovery, projectile speed, the heal unit (8), enrage, the 85% Shaman line, the 40% low-tank line and all Essence numbers have no CSV home |
| OPEN-8 | `combatSim.ts:3461-3465` | The Healer's heal cast ignores Essence speed bonuses, slows and the attack-speed group buff; her damage cast uses them. Intended or an oversight? |
| OPEN-9 | `combatSim.ts:4173-4174`, `:3071` | The War Banner appears at the Champion's y + 160 "toward the party", which is only toward the party when it entered from the South. Also the banner gets reach 1 and "attacks" for 0 damage every 10 s (harmless; a port can make it inert) |
| OPEN-10 | `combatSim.ts:2165-2168`, `:4361-4362` | Shields take the larger amount **and** the longer timer independently, so a tiny long shield extends a big short one. Lifeward instead replaces both. Is one rule wanted? |
| OPEN-11 | `combatSim.ts:3451`, `:4161` | The Champion's phase 2 cooldown factor is stored per ability name for the life of the run's combat object and is never reset. Harmless with one boss per run; a port should store it on the boss |
| OPEN-12 | `cards.ts` text vs `combatSim.ts:3792` | Watchful Eye's text says 75% / 78% / 80%; the code gives 75% / 77.5% / 80% |
| OPEN-13 | `combatSim.ts:1593` | Spoils of War heals without a heal event, so it does not trigger Lifeward, Gentle Tonic or healing totals, unlike every other heal. Intended? |
| OPEN-14 | section 9.2, RooftopRoll | "When hit, takes 50% less": the reduction starts after the triggering hit has already landed in full. Intended? |
