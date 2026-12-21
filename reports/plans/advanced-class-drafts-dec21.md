# Advanced class drafts (Dec 21): Ranger, Trapper and Stormcaller signatures, Priestess against Oracle

Drafts for your review. Every number is DRAFT, picked in line with the built classes (Aimed Shot 300%, Snare Trap 150%, Arc Lightning 180%, Soothing Wave every 7 s). Nothing is built. Part of the plan in `guild-rank-progression-plan.md` (section 16a). Warrior is confirmed as the defensive Fighter branch, so it takes the Guardian signatures.

Rules every draft follows (from the brief): automatic activation with a default trigger, no behavior slot, the standard active stays useful, S-rank mastery adds an effect instead of only numbers. Names near known game terms are marked (rename check).

---

## 1. Ranger: a full build (a candidate for the Archer's second path, to compare with the Trapper)

**Role.** The mobile archer. The Sharpshooter shoots one far target from where it stands; the Trapper holds ground; the Ranger moves, keeps its range and runs down whatever is hiding at the back.

| | Archer | Sharpshooter | Trapper | **Ranger** |
|---|---|---|---|---|
| Health | 120 | 130 | 140 | 125 |
| Damage | 10 | 13 | 11 | 10 |
| Attacks per second | 1.0 | 1.0 | 1.0 | 1.15 |

**Kept from the Archer** (as promotion always does): Arrow Shot, the class passive (Steady Aim), name and personal passive.

**Active: Run Down** (replaces Pinning Shot; cooldown 8 s).
Picks the enemy farthest from the enemy line's front (the one hanging back: healer, archer, shaman, else the farthest). The Ranger steps up to 3 hexes toward a firing spot within reach of it and looses 3 arrows at it for 75% each (225% in all). The target is then fully Quarried (see the passive). If it is already in reach the Ranger does not move.
*Why it differs:* Aimed Shot is one 300% shot that ignores Defense from where the Sharpshooter stands; Run Down is lighter, moves, and sets up the following shots.

**Passive: Relentless.** Each Arrow Shot in a row at the same target adds 6% damage for the next, up to 5 stacks (+30%). Changing target loses the stacks. Run Down sets the stacks to the maximum on its target.
*Why:* it rewards staying on one target, so Run Down's chase is the reason to use it, and the Focus an ally's target behavior and Finish the wounded work well with it.

**Keeps its range.** The Ranger prefers to stand at the far edge of its reach and steps back one hex when an enemy comes within 2 hexes (once every 3 s). This is movement, not a behavior, and the Hold the front type behaviors still apply.

**Signature abilities** (the brief's Ranger library; one chosen at A rank; none takes a slot):

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Arrow Tempest** | Rains arrows on a 2-hex area around the enemy with the most enemies near it: 150% damage to every enemy there, once | 3 or more enemies within 2 hexes of one enemy (the same condition as Save for clusters); fires anyway after 10 s waiting if 2 are near | 25 s | Leaves the area as thorny ground for 4 s: enemies inside are slowed 30% |
| **Marked Quarry** *(brief: Hunter's Mark; rename check)* | Marks the most dangerous enemy (boss, else elite, else the one with the most health): the whole party deals 20% more damage to it for 8 s | A boss or elite is in the room, else the first time an enemy has more than 150% of the party's average hit points | 20 s | When the marked enemy dies, the mark moves to the next most dangerous enemy for the time left |
| **Wild Pursuit** | For 6 s the Ranger moves 40% faster and attacks 25% faster, and Relentless stacks never fall when she steps | Fires when the nearest enemy is within 2 hexes of the Ranger, or when the Ranger has no target in reach | 22 s | The first Arrow Shot after each step crits |

**What is new to build.** A stack counter on a unit (Relentless): small. Moving to a firing spot: the code already has Challenge's step to a target. Marks: exists as Marked Prey's damage-taken effect. Temporary speed bonus: an existing modifier effect. Thorny ground and "mark transfers" are the only new effect kinds; both are mastery, so they come last.

---

## 2. Trapper: three signature abilities

The Trapper is still provisional. Its passive Cornered (25% more damage to slowed or held enemies) is the reference: each signature creates slowed or held enemies in a different way.

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Web of Snares** (opening lockdown) | Lays up to 5 traps at once in a line across the hexes between the front line and the enemies; each holds for 1.5 s and slows its neighbors. It ignores the 2-trap limit and the traps vanish after 10 s | The nearest enemy is within 6 hexes and no trap is lying yet (so it opens the fight); also again when 4 or more enemies are advancing together | 30 s | A sprung trap also makes the enemy bleed for 10% of its health over 3 s |
| **Powder Keg** (pack burst) | Sets one large trap under the thickest group: when sprung, every enemy within 2 hexes takes 250% damage and is held 1 s | 3 or more enemies within 2 hexes of one another; it is placed on that spot at once | 24 s | Leaves the ground burning for 3 s: 40% damage per second to enemies on it |
| **Safe Ground** (rescue) | Rings the hero with the least health with tripwires for 8 s: any enemy stepping next to that hero is held 2 s and takes 100% damage | An ally falls below 40% health with an enemy within 2 hexes of them (the Emergency healing condition) | 28 s | The protected hero also takes 20% less damage while the ring lasts |

Strategies: an opening wall, a pack punisher, a back-row guard. They also fit the role in the Dec 16 design ("protects the back row").

**Weakness kept honest.** All three need enemies to walk into them; against ranged enemies that stay at range the Trapper stays weak (the Dec 16 note). That is why Safe Ground triggers on danger and not on enemy position.

**New to build.** Trap objects on hexes (already needed for Snare Trap), many at once, a large trap with an area, a persistent ring. No other new effect kinds.

### Ranger and Trapper side by side (for the comparison you asked for)

| | Ranger | Trapper |
|---|---|---|
| Answer to | enemies hiding at the back, scattered targets | enemies pushing at the back row |
| Needs from the enemy | nothing (works against ranged enemies) | enemies that walk into traps |
| Overlap with Sharpshooter | some (kills priority back-row targets) but sustained, not one heavy shot | none |
| Overlap with other classes | Assassin (finishing) in the pursuit idea | Duelist (holds the strongest) in Safe Ground |
| Build cost | low (speed, stacks, an existing step) | high (traps are a new object type) |
| Signature spread | area / mark / mobility | opening control / pack burst / rescue |
| Weakness | fragile when caught (125 health) | does nothing if nobody steps in |

---

## 3. Stormcaller: three signature abilities

Identity (built Dec 16): Arc Lightning jumps between spread-out enemies; Shock makes an enemy take 10% more damage from every hero; the Storm Front essence rewards 3 or more Shocked enemies. The Mage is the clump specialist, so the Stormcaller's signatures work on spread or on Shocked enemies.

| Signature | What it does (DRAFT) | Automatic trigger | Cooldown | S-rank mastery |
|---|---|---|---|---|
| **Thunderhead** (sustained zone) | Calls a storm over the room for 6 s: every 0.75 s a bolt hits a random enemy for 60% damage and Shocks it | 4 or more enemies in the room, else 2 or more Shocked | 28 s | The cloud follows the largest group, and Shock lasts 2 s longer while it is up |
| **Chain Storm** (spread burst) | One lightning chain hits every enemy in the room once, up to 6, for 120% each, and Shocks them all | Enemies are scattered: no enemy has 2 others within 2 hexes (the opposite of Save for clusters), with at least 3 enemies alive | 25 s | The chain ends by returning to the target and hitting it again for 120% |
| **Stormbind** (control) | Every Shocked enemy is held in place for 1.5 s and takes 100% damage | 3 or more enemies are Shocked | 26 s | Held enemies are also Shocked for 2 s longer and slowed 30% after the hold |

Strategies: constant pressure, a big opening or reset against spread packs, and a lock on the Shock engine. They stack on the existing pieces (Shock, Storm Front, Arc Lightning's jumps) and none repeats the Mage's Meteorfall.

**New to build.** A recurring random-target bolt effect for 6 s (Thunderhead), a hit-all-enemies effect (Chain Storm), a hold on all Shocked units (Stormbind; hold exists). The condition "enemies scattered" is a small addition next to FoesClustered.

---

## 4. Priestess against Oracle

**DECIDED Dec 21 by the director: option B.** The Priestess takes Divine Sanctuary, Second Dawn and Astral Convergence. Sacred Covenant, Foresight and Threads of Fate are parked; no Oracle class.

Built Priestess (`AdvancedClassData`): health 150, Healing Chorus (one great heal to the whole party every 7 s, 1.88 x the base heal), passive: healing past full health becomes a shield. Built Healer paths: Priestess and Summoner. The Oracle is only in the brief ("preventive support, buffs, battlefield utility"; no stats, active or passive yet).

| | Priestess (built) | Oracle (brief only) |
|---|---|---|
| Role | Reactive group healer; the overheal shield already prevents some damage | Prevent damage and strengthen allies before they are hurt |
| Signature 1 | **Divine Sanctuary**: an area of sustained healing for nearby allies | **Foresight**: shield an endangered ally against an anticipated powerful attack |
| Signature 2 | **Second Dawn**: strong emergency heal for a critically hurt ally | **Astral Convergence**: temporarily improve the combat strength of nearby allies |
| Signature 3 | **Sacred Covenant**: bless one ally with protection and extra healing received | **Threads of Fate**: link allies so incoming damage is shared |
| Strategy it asks for | Keep healers alive and pack allies | Spot the dangerous attacks and spread damage |
| Build cost | Low: area heal over time, big heal (the Emergency healing rule exists), a bless (a modifier) | Foresight needs a way to tell a powerful attack is coming (enemy casts have a wind-up in the sim, so possible); Threads needs a new damage-sharing effect |
| Overlap | Sacred Covenant overlaps Foresight (both protect one ally) and the passive's shield | Foresight overlaps the Priestess shield passive |
| Fit with the Summoner (the other built Healer path) | Distinct (Summoner is the spirit and damage path) | Distinct |

Findings:
1. **Overlap is one ability**: Sacred Covenant and Foresight both protect one ally; the Priestess's overheal shield already does a mild version.
2. **Astral Convergence is the only new strategy** in the Oracle's three: a party-wide buff. Divine Sanctuary and Second Dawn are healing both ways.
3. **Threads of Fate is the costly one**: a new damage-sharing effect, and it may fight the "protect the weak" style behaviors.
4. **The Oracle has no built class, so choosing it means adding an eleventh class or replacing Summoner or Trapper.**

Switch options (not a decision, for you to pick):

| Option | Priestess gets | Oracle's | Effect |
|---|---|---|---|
| **A. Keep as mapped** | Divine Sanctuary, Second Dawn, Sacred Covenant | all three parked | No change to built classes (recommended if you want no new class) |
| **B. Swap one in** (my recommendation) | Divine Sanctuary, Second Dawn, **Astral Convergence** in place of Sacred Covenant | Foresight, Threads of Fate, Sacred Covenant parked for later | Three clearly different strategies (sustain, emergency, amplify); drops the overlap; no new class; no new damage-sharing work |
| **C. Foresight in** | Divine Sanctuary, Second Dawn, **Foresight** in place of Sacred Covenant | the others parked | Keeps the "prevent damage" idea and builds on the shield passive; needs a wind-up check on enemy attacks |
| **D. Build the Oracle** | as mapped | all three on a new class | Adds an eleventh class with stats, active and passive to design; it competes with the Summoner for the Healer's second place unless the Summoner moves to the Caster as the brief had it (retiring the Stormcaller) |

---

## Open points

- Names to check against the no-trademark rule: Hunter's Mark (renamed Marked Quarry here), Wild Pursuit, Arrow Tempest, Powder Keg, Chain Storm are fine as plain words; Shadow Dance, Blade Storm and Death Defiance (other classes) are still flagged in the plan.
- The Archer's second path is the Trapper (provisional) or the Ranger: decide after you compare section 1 and 2.
- Stat numbers, cooldowns and percentages are drafts and will move after the lab measurements.
