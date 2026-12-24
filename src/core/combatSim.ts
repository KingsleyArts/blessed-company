// CombatSim.h port: the engine-agnostic combat core. Fixed-step loop (1/30 s), damage and heal pipelines raising events through
// the EventBus, targeting, role movement with separation, data-driven ability effects, enrage, fight lifecycle,
// casts and windups, the Miracle Gauge and miracles, and a combat log. Deterministic for a given (data, seed, party, enemies, waves).
// Ported line by line from the Unreal reference; operation order is kept so seeded fights match the C++ build (spec-tests/combat).
import { applyClassBase } from './classData';
import type { CombatData } from './combatData';
import { CombatLog, LogKind, logEntry, type LogEntry } from './combatSupport';
import type { AbilityEffectRow, TargetType, TriggerMode } from './dataTypes';
import { DamageTag, EventBus, kNoUnit, type UnitId, type HealKind } from './eventBus';
import { MiracleGauge, defaultMiracleConfig, type MiracleConfig } from './miracleGauge';
import { noBuffEffects, kShieldSeconds, type BuffEffects, type BuffKind } from './buffs';
import { hypot } from './fmath';
import { hexCenter, hexDistance, hexKey, hexNeighbours, kHexSize, roomHexes, worldToHex, type Hex } from './hexGrid';
import { pierceVictim } from './lineBehind';
import { ADVE, CARD_NUM as N, ESS, cardRankFactor } from './cards';
import { kExecuteBase, kExecuteCombo, distributeStrikes, type ExecuteSeqConfig } from './executeSeq';
import { fmtF, padL } from './printf';
import { CombatRng, u64 } from './rng';
import { basicClassById, passiveById, type PassiveRow } from './characters';
import { econNum } from './economyData';
import { ADV } from './advancedTune';
import { Terrain, SpawnPattern, kPlacement, patternSpot } from './placement';
import { ModKind, ModSource, StatId, StatResolver, kInvalidModifier, type ModifierId } from './statResolver';
import { EnemyScalingData } from '../data/generated';
import { kTactics, type Tactic } from './tactics/data';
import { kPositionRules, type PositionUnit, type StepLimit } from './tactics/positions';
import { pickByTactics } from './tactics/resolve';
import { kRules, type TacticContext, type TacticRules } from './tactics/rules';
import { signatureFor, signatureOfAbility } from './signature';
import { lineFoes } from './tactics/rules';

/** data/EnemyScalingData.csv FloorGrowth: enemy Health and Damage growth per floor (director Dec 14: 1.17, was 1.25). */
export const kEnemyFloorGrowth = ((): number => {
  const r = (EnemyScalingData as readonly Record<string, unknown>[]).find((x) => String(x.Key) === 'FloorGrowth');
  const v = r === undefined ? NaN : Number(r.Value);
  return Number.isFinite(v) && v > 0 ? v : 1.17;   // fallback = the shipped value
})();

/** data/EnemyScalingData.csv DamageGrowth (optional): enemy Damage growth per floor when it differs from FloorGrowth (pacing trial); -1 = same as FloorGrowth. */
export const kEnemyDamageGrowth = ((): number => {
  const r = (EnemyScalingData as readonly Record<string, unknown>[]).find((x) => String(x.Key) === 'DamageGrowth');
  const v = r === undefined ? NaN : Number(r.Value);
  return Number.isFinite(v) && v > 0 ? v : -1.0;
})();

/** DESIGN-DECISIONS 3: the Priest's heal is 8 per cast; also the unit of Group Heal and the Shaman heal. DRAFT, no CSV home yet. */
export const kHealBase = 8.0;

const DBL_MAX = Number.MAX_VALUE;

/** Hex movement (director Dec 8): the distance between the centres of two neighbouring hexes. */
export const kHexSpacing = kHexSize * Math.sqrt(3);
/** Hex mode: seconds a unit may be boxed out of its target before it gives that target up. */
const kStuckGiveUpSeconds = 1.0;
/** Hex mode: area radius in whole hexes by ability id (a hex ring around the centre; anything not listed is 1). The testing menu changes each (CombatConfig.abilityHexRadius). Director Dec 8. */
export const kDefaultAbilityHexRadius: Readonly<Record<string, number>> = kPlacement.abilityHexRadius;   // data/PlacementData.csv
/** Hex mode: cast reach in whole hexes for abilities that reach past a plain swing's own reach by id (CombatConfig.abilityHexReach). Execute 1 (the old 1.6 x melee, 305 units, reached exactly the adjacent ring). */
export const kDefaultAbilityHexReach: Readonly<Record<string, number>> = kPlacement.abilityHexReach;   // data/PlacementData.csv
/** Reach in whole hexes for the units that shoot from a distance; any other unit reaches 1 (adjacent). Heroes 3 and the Shaman 2 (director Dec 8); the Archer is a placeholder at 3. The testing menu changes each (CombatConfig.hexRange). */
export const kDefaultHexRange: Readonly<Record<string, number>> = kPlacement.hexReach;   // data/PlacementData.csv

/** One roster passive on a unit: the row and what it has done this fight (reset by resetTransientState). */
export interface PassiveState {
  row: PassiveRow;
  /** EveryNthAttack: hits landed; Periodic: seconds since the last firing. */
  count: number;
  /** Seconds before it may fire again (InternalCooldown). */
  icd: number;
  /** OnceBelowHealth has fired this fight. */
  spent: boolean;
  /** AllyBelowHealth: allies already below the line (fires again only after they rise above it). WhileBelowHealth: seconds of buff left. */
  below: UnitId[];
  left: number;
}
const newPassiveState = (row: PassiveRow): PassiveState => ({ row, count: 0, icd: 0, spent: false, below: [], left: 0 });

export interface CombatConfig {
  dt: number;
  enrageStart: number;
  enrageStep: number;
  enrageBonusPerStep: number;
  runawayGuardSeconds: number;
  enemyStatMult: number;
  /** The dungeon's own enemy health and damage (data/DungeonData.csv), on top of enemyStatMult. */
  dungeonHealthMult: number;
  dungeonDamageMult: number;
  /** The dungeon's enemy attack rate; each hit's damage is divided by it, so damage per second stays and the hits get smaller and steadier (data/DungeonData.csv EnemyHaste). */
  dungeonHaste: number;
  /** Vows (director Nov 30): enemy attack speed, elite and boss health, Brute and Champion damage multipliers (Heavy Blows also scales the Crushing Blow's health share). */
  vowEnemyHaste: number;
  vowEliteHealth: number;
  vowHeavyBlows: number;
  floorScaling: number;
  /** Per-floor growth of enemy Health / Damage; a negative value means "same as floorScaling" (director Nov 22: tunable separately). */
  floorHealthScaling: number;
  floorDamageScaling: number;
  arenaW: number;
  arenaH: number;
  separation: number;
  goalInterval: number;
  goalHysteresis: number;
  smiteThreshold: number;
  allyLowThreshold: number;
  restHealPct: number;
  defenseCap: number;
  damageReductionCap: number;
  standoffFactor: number;
  boundFactor: number;
  retreatHoldFactor: number;
  spiritSpawnOffset: number;
  baseCritFactor: number;
  partySpawnX: number;
  enemySpawnX: number;
  reinforcementSpawnX: number;
  spawnSpacing: number;
  miracle: MiracleConfig;
  /** Seconds from commit to landing, keyed by unit name (auto action) or ability name. Missing key = instant. */
  autoWindups: Map<string, number>;
  abilityCastTimes: Map<string, number>;
  /** Cast-bound casters (director, Nov 21): unit name -> base cast time in seconds at the class's base AttackSpeed. A listed unit has NO
   *  attack timer: it casts back to back, the cast time is its only limit, AttackSpeed shortens it (base x baseAS / AttackSpeed), and each
   *  landing is scaled by base x baseAS so the class's DPS stays what ClassData says. castTimeScale 0 falls back to the timer. */
  autoCastTimes: Map<string, number>;
  /** Unit names whose auto lands as a projectile that flies to the target (see projectileSpeed). */
  projectileUnits: string[];
  /** World units per second; 0 = no flight time (the hit lands as the cast ends). */
  projectileSpeed: number;
  /** Testing-menu multipliers (default empty = x1): by unit name for the basic attack / heal's power and its speed, by ability name for the
   *  ability's power (damage, heal, buff strength, greater spirit damage) and its cooldown length. */
  autoPowerMult: Map<string, number>;
  autoSpeedMult: Map<string, number>;
  abilityPowerMult: Map<string, number>;
  abilityCooldownMult: Map<string, number>;
  /** Gameplay Laboratory: extra multipliers on one unit's total, by "health:<unit name>" or "damage:<unit name>"; "heal:<hero>" scales the health share a healer heals below; "range:<unit name>" scales the reach in hexes. Empty in the game. */
  unitStatMult: Map<string, number>;
  /** Equipped behaviors by unit, in priority order: "<name>#<n>" for the n-th unit of that name, else "<name>". Empty = none, the default AI. */
  tactics: Map<string, readonly string[]>;
  /** The behaviors that exist and the rules they are built from. */
  tacticBook: { tactics: ReadonlyMap<string, Tactic>; rules: TacticRules };
  /** Behaviors marked to reassess may leave a living target (the laboratory's switch). */
  tacticReassess: boolean;
  /** Positioning behaviors limit where their units step (the laboratory's switch). */
  tacticMovement: boolean;
  /** Hold the front does not wait while an enemy healer lives (a laboratory switch, on trial). */
  tacticHoldHealerException: boolean;
  /** Ability id -> multiplier on the caster's Range for finding its target (Execute reaches a little past melee). Empty = off. */
  abilityReachMult: Map<string, number>;
  /** Testing menu: ability cast time x, by ability name (only abilities with a cast time in abilityCastTimes). */
  abilityCastMult: Map<string, number>;
  /** Testing menu: a healer's Heal (not its Searing Light smite), by class name: heal amount x and cast speed x. The smite uses autoPowerMult and autoSpeedMult. */
  autoHealMult: Map<string, number>;
  autoHealSpeedMult: Map<string, number>;
  /** Laboratory: a healer's heal cast (or windup) in seconds, apart from its attack's, by the same key. Empty in the game. */
  autoHealCastTimes: Map<string, number>;
  /** A basic cast or windup (damage or heal) stops the moment its target dies, instead of running to the end (director Dec 19). */
  fizzleOnTargetDeath: boolean;
  eliteWindupFactor: number;
  tankMeleeFirstRange: number;
  /** Enemy targeting (director Dec 7, closer to an auto-battler): an enemy picks the hero with the best pull, which is a type weight over the distance: a ranged enemy pulls toward heroes who are not frontline by this factor, and a flanker (the Cutthroat) is pulled less by frontline heroes. */
  rangedBacklinePull: number;
  /** An enemy keeps its current target while that hero's pull is within this factor of the best (stops flip-flopping). */
  retargetMargin: number;
  /** Director Dec 8: units stand on hexes and walk hex to hex (a step takes the hex spacing over their MoveSpeed). Ranges are whole hexes, a ranged unit stands its ground instead of kiting, and units never overlap. Off for the old free movement. */
  hexMovement: boolean;
  /** Hex mode: reach in hexes by unit name (class or enemy); a name not listed uses kDefaultHexRange, else 1. */
  hexRange: Map<string, number>;
  /** Hex mode: area radius in hexes by ability id; an id not listed uses kDefaultAbilityHexRadius, else 1. */
  abilityHexRadius: Map<string, number>;
  /** Hex mode: cast reach in hexes by ability id; an id not listed keeps the unit's own reach (times abilityReachMult in the old mode). */
  abilityHexReach: Map<string, number>;
  /** Abilities whose Damage effect hits for this share of the TARGET's max health instead of the caster's Damage times the effect Value; defense and the other damage-taken steps still apply afterwards (director Dec 8: the Brute's Crushing Blow). */
  percentBlows: Map<string, number>;
  castTimeScale: number;
  partyHealMult: number;
  randomEnemySpawn: boolean;
  rallyInsetX: number;
  rallyInsetY: number;
  enemyMinRallyDistance: number;
  enemyMinSpacing: number;
  enemyEdgeMargin: number;
  areaRadius: number;
  /** Extra reach for a SelfIfEnemyInRange cast (Shield Brace): it fires when an enemy is within max(Range, this). 0 = the caster's Range (C++ parity). */
  selfCastRange: number;
  spiritHp: number;
  spiritDamage: number;
  spiritAttackPerSec: number;
  spiritMoveSpeed: number;
  spiritRange: number;
  greaterSpiritHp: number;
  greaterSpiritDamage: number;
  greaterSpiritAttackPerSec: number;
  greaterSpiritMoveSpeed: number;
  greaterSpiritRange: number;
  /** DRAFT healing spirits (healer Summoner): heal per spirit pulse = kHealBase x scale (x the owner's Spirit Damage stat as a flat bonus); pulses at the spirit's attack rate. */
  spiritHealScale: number;
  /** Bloodrush (the Barbarian's second ability): rush speed as a multiple of his move speed, the farthest enemy he will rush (world units), and the longest a rush may take before it gives up. */
  bloodrushSpeedMult: number;
  bloodrushRange: number;
  bloodrushMaxSeconds: number;
  /** A healing spirit that is already this close (world units) to its ideal spot (midway between the Summoner and the ally) does not move. */
  spiritHealIdleRadius: number;
  greaterSpiritHealScale: number;
  /** A greater spirit that outlives a won fight waits (duration and recast cooldown paused) for the next one. Off keeps the C++ parity behaviour. */
  greaterSpiritPersists: boolean;
  /** A party healer only holds position for an ally who needs a heal (below its smite threshold); otherwise it closes on its target to smite. */
  healerSmitesWhenIdle: boolean;
  /** An enemy healer that is the last enemy standing attacks instead of healing itself. */
  lastHealerAttacks: boolean;
  /** Abilities that ride the swing timer: when ready they replace the next melee auto (windup is the auto's, no cast time) instead of casting on their own. */
  swingAbilities: string[];
  /** Swing abilities whose locked target can change hands (see swingBodyguard): ability -> the share of the cast (0..1) during which that can happen. Absent/0 = the lock holds. */
  swingRedirect: Map<string, number>;
  /** Bodyguard (director Nov 29): a swing in this map that locks onto a hero who is not a frontline tank is taken by a tank standing within this many world units of that hero (the closest to that hero), during the same window as swingRedirect. Absent/0 = off. */
  swingBodyguard: Map<string, number>;
  /** The Assassin's Execute plays as a timed sequence (strikes land on their impact frames, see executeSeq.ts) instead of one instant hit. Off = instant (tests, soaks). */
  executeSequence: boolean;
  executeBase: ExecuteSeqConfig;
  executeCombo: ExecuteSeqConfig;
  /** Passive swing procs (Warrior Steel Arc): ability id -> every Nth own swing also applies the ability's effects. Empty keeps the C++ parity behaviour. */
  passiveSwingEvery: Map<string, number>;
  /** Barbarian Primal Fury: passive id -> health fraction below which the passive's effect rows apply (kept refreshed while below it). Empty = off. */
  lowHealthPassives: Map<string, number>;
  /** Assassin Flanker: extra damage fraction against an enemy that is attacking a different hero. 0 = off. */
  flankerBonus: number;
  /** True: a living hero's ability cooldown timers carry into the next room (only readyAtStartAbilities refill); false = every room restarts them (C++ parity). */
  holdCooldowns: boolean;
  /** Mage Arcane Momentum: each auto bolt on the same target as the last adds perStack damage, up to max stacks; a new target resets it. Undefined = off. */
  momentum?: { perStack: number; max: number };
  /** Promoted roster heroes (promotion.ts): hero id -> the advanced class it took. addPartyUnit builds such a hero from both class rows. */
  heroPaths: Map<string, string>;
  /** Hero id -> the signature it chose (signature.ts); ignored when it does not belong to the hero's advanced class. */
  heroSignatures: Map<string, string>;
  /** Priest Mercy: healing beyond what an ally is missing becomes a damage-absorbing shield. fraction of the overheal, capped at capFraction of the ally's max HP, lasting seconds. Undefined = off. */
  mercy?: { fraction: number; capFraction: number; seconds: number };
  /** Enemy swing abilities (Brute Crushing Blow): the first use is this many seconds into the fight, plus the stagger for each same-name enemy already on the field. */
  enemyOpenerSeconds: number;
  enemyOpenerStagger: number;
  /** Seconds a unit cannot start its next swing after one of these swing abilities lands (the Champion's recovery window). */
  abilityRecovery: Map<string, number>;
  /** Per swing ability: seconds into the fight of its first use (replaces enemyOpenerSeconds for that ability; the same-kind stagger still adds). */
  abilityOpener: Map<string, number>;
  /** Boss health and damage multipliers on top of floor scaling (debug and tuning; 1 = as drafted). */
  bossHealthMult: number;
  bossDamageMult: number;
  /** A boss that calls reinforcements (the Goblin Champion); undefined = none. */
  bossReinforce: BossReinforceConfig | undefined;
  /** A phased boss (the Goblin Champion); undefined = a single phase. */
  bossPhases: BossPhaseConfig | undefined;
  /** A boss that breathes over half the room at health marks (the Ancient Dragon); undefined = none. */
  bossBreath: BossBreathConfig | undefined;
  readyAtStartAbilities: string[];
  logCapacity: number;
}

/** Call Reinforcements: a boss casts it when its health first falls to each threshold (fraction of max, descending), and/or every intervalSeconds (0 = off).
 *  Never more than maxActive of its callers alive at once; a call that would exceed it waits until there is room. */
export interface BossReinforceConfig {
  hpThresholds: number[];
  intervalSeconds: number;
  enemies: string[];
  maxActive: number;
  castSeconds: number;
  /** The called goblins are built as an ordinary enemy this many floors shallower than the boss's floor (0 = the boss's own floor scaling). */
  floorsBelow: number;
}

/** Boss phases (the Goblin Champion): phase 2 below phase2At of its health, phase 3 below phase3At. Phase 2: its special abilities come round faster (cooldowns x cooldownMult) so
 *  they overlap, and Crushing Strike marks the hero in reach with the least max health. Phase 3: it raises a banner enemy it takes reduced damage behind until the banner falls,
 *  and its damage climbs every enrageEverySeconds. */
export interface BossBreathConfig {
  /** Health fractions, descending; each breathes once. */
  hpThresholds: number[];
  castSeconds: number;
  /** Share of each caught hero's maximum health, before defense. */
  healthShare: number;
}
export interface BossPhaseConfig {
  phase2At: number;
  phase3At: number;
  cooldownMult: number;
  markedStrike: boolean;
  bannerEnemy: string;
  bannerDamageReduction: number;
  enrageEverySeconds: number;
  enrageStep: number;
}

export function defaultCombatConfig(): CombatConfig {
  return {
    dt: 1.0 / 30.0,
    enrageStart: 45.0,
    enrageStep: 5.0,
    enrageBonusPerStep: 0.1,
    runawayGuardSeconds: 1800.0,
    enemyStatMult: 1.0,
    dungeonHealthMult: 1.0,
    dungeonDamageMult: 1.0,
    dungeonHaste: 1.0,
    vowEnemyHaste: 1.0,
    vowEliteHealth: 1.0,
    vowHeavyBlows: 1.0,
    floorScaling: kEnemyFloorGrowth,
    floorHealthScaling: -1.0,
    floorDamageScaling: kEnemyDamageGrowth,
    arenaW: 2400.0,
    arenaH: 1400.0,
    separation: 100.0,
    goalInterval: 0.25,
    goalHysteresis: 50.0,
    smiteThreshold: 0.85,
    allyLowThreshold: 0.4,
    restHealPct: 0.3,
    defenseCap: 90.0,
    damageReductionCap: 0.95,
    standoffFactor: 0.8,
    boundFactor: 0.9,
    retreatHoldFactor: 1.25,
    spiritSpawnOffset: 120.0,
    baseCritFactor: 1.5,
    partySpawnX: -800.0,
    enemySpawnX: 800.0,
    reinforcementSpawnX: 1100.0,
    spawnSpacing: 250.0,
    miracle: defaultMiracleConfig(),
    autoWindups: new Map(),
    abilityCastTimes: new Map(),
    autoCastTimes: new Map(),
    projectileUnits: [],
    projectileSpeed: 0.0,
    autoPowerMult: new Map(),
    autoSpeedMult: new Map(),
    abilityPowerMult: new Map(),
    abilityCooldownMult: new Map(),
    unitStatMult: new Map(),
    tactics: new Map(),
    tacticBook: { tactics: kTactics, rules: kRules },
    tacticReassess: false,
    tacticMovement: false,
    tacticHoldHealerException: false,
    abilityReachMult: new Map(),
    abilityCastMult: new Map(),
    autoHealMult: new Map(),
    autoHealSpeedMult: new Map(),
    autoHealCastTimes: new Map(),
    fizzleOnTargetDeath: false,
    eliteWindupFactor: 1.5,
    tankMeleeFirstRange: 300.0,
    rangedBacklinePull: 1.0,
    retargetMargin: 1.15,
    hexMovement: false,
    hexRange: new Map(),
    abilityHexRadius: new Map(),
    abilityHexReach: new Map(),
    percentBlows: new Map(),
    castTimeScale: 1.0,
    partyHealMult: 1.0,
    randomEnemySpawn: false,
    rallyInsetX: 300.0,
    rallyInsetY: 250.0,
    enemyMinRallyDistance: 900.0,
    enemyMinSpacing: 170.0,
    enemyEdgeMargin: kPlacement.enemyEdgeMargin,   // data/PlacementData.csv
    areaRadius: 300.0,
    selfCastRange: 0.0,
    spiritHp: 40.0,
    spiritDamage: 5.0,
    spiritAttackPerSec: 1.0,
    spiritMoveSpeed: 300.0,
    spiritRange: 150.0,
    greaterSpiritHp: 100.0,
    greaterSpiritDamage: 10.0,
    greaterSpiritAttackPerSec: 1.0,
    greaterSpiritMoveSpeed: 300.0,
    greaterSpiritRange: 150.0,
    spiritHealScale: 0.5,
    bloodrushSpeedMult: 2.5,
    bloodrushRange: 900.0,
    bloodrushMaxSeconds: 3.0,
    spiritHealIdleRadius: 80.0,
    greaterSpiritHealScale: 1.5,
    greaterSpiritPersists: false,
    healerSmitesWhenIdle: false,
    lastHealerAttacks: false,
    swingAbilities: [],
    swingRedirect: new Map(),
    swingBodyguard: new Map(),
    executeSequence: false,
    executeBase: kExecuteBase,
    executeCombo: kExecuteCombo,
    passiveSwingEvery: new Map(),
    lowHealthPassives: new Map(),
    flankerBonus: 0,
    holdCooldowns: false,
    heroPaths: new Map(),
    heroSignatures: new Map(),
    enemyOpenerSeconds: 5.0,
    enemyOpenerStagger: 2.0,
    abilityRecovery: new Map(),
    abilityOpener: new Map(),
    bossHealthMult: 1.0,
    bossDamageMult: 1.0,
    bossReinforce: undefined,
    bossPhases: undefined,
    bossBreath: undefined,
    readyAtStartAbilities: [],
    logCapacity: 4096,
  };
}

/** Deep-enough copy (the sim owns its config, as the C++ copies CombatConfig by value). */
export function cloneCombatConfig(c: CombatConfig): CombatConfig {
  return {
    ...c,
    miracle: { ...c.miracle },
    autoWindups: new Map(c.autoWindups),
    abilityCastTimes: new Map(c.abilityCastTimes),
    autoCastTimes: new Map(c.autoCastTimes),
    projectileUnits: [...c.projectileUnits],
    swingAbilities: [...c.swingAbilities],
    swingRedirect: new Map(c.swingRedirect),
    swingBodyguard: new Map(c.swingBodyguard),
    executeSequence: c.executeSequence,
    executeBase: c.executeBase,
    executeCombo: c.executeCombo,
    passiveSwingEvery: new Map(c.passiveSwingEvery),
    lowHealthPassives: new Map(c.lowHealthPassives),
    mercy: c.mercy ? { ...c.mercy } : undefined,
    heroPaths: new Map(c.heroPaths),
    heroSignatures: new Map(c.heroSignatures),
    abilityRecovery: new Map(c.abilityRecovery),
    abilityOpener: new Map(c.abilityOpener),
    bossReinforce: c.bossReinforce ? { ...c.bossReinforce, hpThresholds: [...c.bossReinforce.hpThresholds], enemies: [...c.bossReinforce.enemies] } : undefined,
    bossPhases: c.bossPhases ? { ...c.bossPhases } : undefined,
    bossBreath: c.bossBreath ? { ...c.bossBreath, hpThresholds: [...c.bossBreath.hpThresholds] } : undefined,
    autoPowerMult: new Map(c.autoPowerMult),
    hexRange: new Map(c.hexRange),
    abilityHexRadius: new Map(c.abilityHexRadius),
    abilityHexReach: new Map(c.abilityHexReach),
    percentBlows: new Map(c.percentBlows),
    autoSpeedMult: new Map(c.autoSpeedMult),
    abilityPowerMult: new Map(c.abilityPowerMult),
    abilityCooldownMult: new Map(c.abilityCooldownMult),
    unitStatMult: new Map(c.unitStatMult),
    tactics: new Map(c.tactics),
    tacticBook: c.tacticBook,
    abilityReachMult: new Map(c.abilityReachMult),
    abilityCastMult: new Map(c.abilityCastMult),
    autoHealMult: new Map(c.autoHealMult),
    autoHealSpeedMult: new Map(c.autoHealSpeedMult),
    autoHealCastTimes: new Map(c.autoHealCastTimes),
    readyAtStartAbilities: [...c.readyAtStartAbilities],
  };
}

export enum FightState { NotStarted, Running, Won, Wiped, TimedOut }
export const fightStateName = (s: FightState): string =>
  (['NotStarted', 'Running', 'WIN', 'WIPE', 'TIMEOUT'] as const)[s] ?? '?';

export enum Behavior { Frontline, Melee, Caster, Backline }
export enum CastKind { None, Auto, AutoHeal, Ability }

export interface ExtraAbility { id: string; timer: number }
/** A caster's auto in flight (the Mage's Arcane Shot): it homes on its target and lands the hit on arrival; a target that dies first
 *  takes the bolt with it (no damage). Not part of the golden fixtures: with projectileSpeed 0 none is ever made. */
export interface Projectile { id: number; source: UnitId; target: UnitId; x: number; y: number; scale: number; tags: number }
interface BuffRef { source: UnitId; stat: StatId; id: ModifierId; /** The ability or passive id that applied it. */ tag?: string }

/** A ground zone in play (combatSim placeZone). */
interface ZoneState { owner: UnitId; ability: string; mode: string; value: number; interval: number; x: number; y: number; radius: number; left: number; next: number }

export class Unit {
  id: UnitId = kNoUnit;
  name = '';
  enemy = false;
  summon = false;
  owner: UnitId = kNoUnit;
  healer = false;
  archer = false;
  /** A flanker (EnemyData TargetRule Backline): frontline heroes pull it far less, so it goes for the backline. */
  flanker = false;
  elite = false;
  boss = false;
  greater = false;
  weapon = false;
  hasWeaponSpirit = false;
  /** Healer-Summoner (ClassData AutoActionId SpiritBolt, director Nov 21): the Summoner fires its own bolt and its spirits heal allies
   *  instead of attacking. Set on the Summoner and copied to its spirits. */
  spiritHeals = false;
  /** A healing spirit is walking to its spot (see moveHealSpirit). */
  spiritWalking = false;
  retreating = false;
  smiteThreshold = 0.85;
  autoHealScale = 1.0;
  healFloorMult = 1.0;
  /** A party healer that has someone to heal but no safe way to reach them stands its ground and fights instead of shuffling (healerSmitesWhenIdle). */
  holdForHeal = false;
  /** When each ready ability (by id) began to be held back by an ability behavior; absent: not held. Cleared with the rest of the fight state. */
  holdSince = new Map<string, number>();
  allowedTargets: TargetType[] = [];
  allowedTriggers: TriggerMode[] = [];
  behavior = Behavior.Melee;
  stats = new StatResolver();
  hp = 0;
  x = 0;
  y = 0;
  moveSpeed = 0;
  /** Hex mode: the step in progress (seconds left of hexStepTotal, from one hex centre to the next, the destination already reserved). */
  hexStepLeft = 0;
  hexStepTotal = 0;
  hexFromX = 0;
  hexFromY = 0;
  hexToX = 0;
  hexToY = 0;
  prefMin = 0;
  prefMax = 0;
  retreat = 0;
  alive = true;
  removed = false;

  target: UnitId = kNoUnit;
  hasGoal = false;
  /** Hex mode: how long the unit has had a target it cannot get to (no free hex to attack it from), and the target it gave up on until blockedUntil. */
  stuckFor = 0;
  blockedTarget: UnitId = kNoUnit;
  /** Reassessment: when the current target was taken up, what each behavior's condition last listed, and those waiting to act. */
  targetSince = 0;
  sinceTarget: UnitId = kNoUnit;
  watched = new Map<string, number[]>();
  pendingSwitch = new Set<string>();
  /** Positioning: the hex just left, not to be stepped back to before `leftUntil`. */
  leftHex = '';
  leftUntil = 0;
  /** Positioning: when a foe was last within reach, and whether the position has been given up for this fight. */
  reachedAt = 0;
  positionGivenUp = false;
  blockedUntil = 0;
  goalX = 0;
  goalY = 0;
  goalTimer = 0;
  attackTimer = 0;
  abilityId = '';
  abilityTimer = 0;
  castKind = CastKind.None;
  castLeft = 0;
  castTotal = 0;
  castTarget: UnitId = kNoUnit;
  /** The swing's lock was handed to a bodyguard mid-cast: the caster walks to them if they are out of reach. */
  swingRedirected = false;
  castTags = 0;
  castHeal = 0;
  /** Power of the auto cast in progress (1 for everyone but a cast-bound caster). */
  castScale = 1;
  castAbility = '';
  castSlot = -1;
  /** An enemy a wager added: it takes no behavior and no number among its kind. */
  wagerExtra = false;
  /** The boss that called this enemy (Call Reinforcements); kNoUnit for ordinary enemies. */
  callerId: UnitId = kNoUnit;
  /** Debug counts for the laboratory, over this sim: casts whose bar filled with nothing left to land on, and cast bolts whose target died in flight. */
  fizzles = 0;
  lostBolts = 0;
  /** Boss: how many reinforcement calls it has made, the sim time of the last one (for the HUD flash), the next interval call, the floor it spawned on. */
  callCount = 0;
  lastCallAt = -1;
  nextCallAt = 0;
  reinforceStage = 0;
  /** Dragon's Breath: marks already used, and the half being breathed on (the side of the room's middle along x or y). */
  breathStage = 0;
  breathAxis: 'x' | 'y' = 'y';
  breathSign = 1;
  spawnFloor = 1;
  /** Sim time this unit appeared (reinforcement visuals). */
  spawnTime = 0;
  /** Boss phase (1 to 3), the sim time the current one began, and the next damage climb in phase 3. */
  phase = 1;
  phaseAt = 0;
  nextEnrageAt = 0;
  /** An enemy the party must break (the War Banner): every party unit goes for it first. */
  objective = false;
  extraAbilities: ExtraAbility[] = [];
  /** The class passive (ClassData PassiveId) and the swings this unit has made, for a passive that procs every Nth swing. */
  passiveId = '';
  swingCount = 0;
  /** A promoted roster hero: the advanced class it took (its stats, active and passiveId come from that class); '' otherwise. */
  advancedClass = '';
  /** The class whose basic attack tuning this hero uses when its advanced class brought its own attack (the Summoner); '' otherwise. */
  autoKit = '';
  /** A promoted hero's tuning of its advanced active (data/AdvancedClassData.csv): damage or healing multiplier, and cooldown in seconds (0 = AbilityData's). */
  activePower = 1;
  activeCooldown = 0;
  /** Stormcaller's Shock: seconds this enemy still takes more damage from every hero. */
  shockLeft = 0;
  /** Shock's strength on this enemy and the Stormcaller who put it there (Deep Shock, Live Wire). */
  shockAmt = 0;
  shockSrc: UnitId = kNoUnit;
  /** Duelist's Parry: seconds until the next parry, and whether the next hit is the stronger one a parry earned. */
  parryLeft = 0;
  parryCharged = false;
  /** Roster characters: the basic class (ClassData KitClass) whose tuning this unit uses in CombatConfig maps keyed by unit name; '' = its own name. */
  kit = '';
  /** An enemy's own sprite name ('' = its base's, or its own). */
  art = '';
  /** Roster passives (data/PassiveData.csv): the class passive and the personal passive, with their state for this fight. */
  passives: PassiveState[] = [];
  /** Primal Fury: seconds the refreshed bonus still has; Arcane Momentum: the last bolt's target and the stacks built on it. */
  furyLeft = 0;
  momentumTarget: UnitId = kNoUnit;
  momentumStacks = 0;
  /** Priest Mercy shield: damage it absorbs before health, and the seconds it has left. */
  mercyShield = 0;
  /** Who gave the running shield, for the combat meter only (no rule reads it). */
  shieldBy: UnitId = kNoUnit;
  mercyLeft = 0;
  trigger: TriggerMode = 'OnCooldown';
  targetTypes: TargetType[] = ['Closest'];

  dmgReduction = 0;
  dmgReductionLeft = 0;
  shieldLeft = 0;
  rageLifesteal = 0;
  rageLifestealLeft = 0;
  /** The signature ability this hero fires by its own condition (an id in extraAbilities), '' for none. */ signatureAbility = '';
  /** A signature's spirit: 'familiar' or 'legion' ('' for any other). It never outlives its fight. */ spiritKind: '' | 'familiar' | 'legion' = '';
  /** Soul Convergence: seconds left, and the extra share of damage and healing. */ empowerLeft = 0; empowerAmt = 0;
  /** Perfect Counter: seconds it stays armed, the counter-blow's Damage scale and the share of max health a blow must reach. */ counterLeft = 0; counterScale = 0; counterLine = 0;
  /** Champion's Challenge, held by the challenged enemy: the Duelist, seconds left, and the extra damage from the Duelist and from the others. */ duelOwner: UnitId = kNoUnit; duelLeft = 0; duelAmt = 0; duelPartyAmt = 0;
  /** Deadeye: the next Aimed Shot is a sure critical hit with this much extra damage (0: none). */ sureShot = 0;
  /** Wild Pursuit and its like: a share more move speed for `hasteLeft` seconds. */ hasteAmt = 0; hasteLeft = 0;
  /** Death Defiance: seconds nothing gets through, and whether it has been used this fight. */ defianceLeft = 0; defianceUsed = false;
  /** Bloodrush in progress: the enemy being rushed, seconds left before it gives up, its damage scale and the ability that started it. */
  rushTarget: UnitId = kNoUnit;
  rushLeft = 0;
  rushValue = 0;
  rushAbility = '';
  lifesteal = 0;
  buffRefs: BuffRef[] = [];
  fortitude = 0;
  lifeLeft = 0;

  damageFrom: number[] = [];

  damageDone = 0;
  healDone = 0;
  damageTaken = 0;
  kills = 0;

  /** Roguelite cards this hero has taken (ids) and the statuses cards use (all zero without cards). */
  cards = new Set<string>();
  /** Rank (1..3) of each card above; a missing entry is Rank III, full power (director Nov 29: ranks are 50% / 75% / 100%). */
  cardRanks = new Map<string, number>();
  /** Strength of the slow and of the Sundering stacks this unit carries, set by the card that applied them (0 = the card default). */
  slowAmt = 0;
  sunderStep = 0;
  stunLeft = 0;
  slowLeft = 0;
  hideLeft = 0;
  /** Ghost: the hidden hero this enemy was attacking; it goes back to that hero when the hide ends. */
  ghostFrom: UnitId = kNoUnit;
  /** Chain Rush: the hero whose Bloodrush hit this enemy, and until when its death still counts. */
  rushMarkBy: UnitId = kNoUnit;
  rushMarkUntil = 0;
  /** A spirit's share of a full spirit's strength (Twin Greaters' second spirit); scales its health, damage and healing. */
  spiritPower = 1;
  /** Twin Greaters' second spirit: enemies never target it. */
  noTarget = false;
  packLeft = 0;
  sunderStacks = 0;
  sunderLeft = 0;
  poisonStacks = 0;
  poisonDps = 0;
  poisonLeft = 0;
  poisonSrc: UnitId = kNoUnit;
  lastStandLeft = 0;
  lastStandUsed = false;
  floorSaveUsed = false;

  cardSwings = 0;
  gripStacks = 0;
  gripTarget: UnitId = kNoUnit;
  surgeShots = 0;
  furyForce = 0;
  mercyOwner: UnitId = kNoUnit;
  /** A second standing spirit (the Legion card). */
  second = false;
  /** Basic-class Essence state for this fight (reset with the unit's transient state). */
  ess = new EssState();
  /** Sigils in this hero's own gear sockets (Phase 8, director Dec 14): set between fights by applySigilsToSim. */
  sigils: SigilFx[] = [];
  /** Per-fight sigil state (reset with the other transient fields). */
  sg = new SigilState();
}

/** What the basic-class Essences track on a unit during one fight (all zero without Essences). */
/** One socketed sigil on a unit, its values already scaled by rank (sigils.ts). `top`: the rank-10 effect is open. */
/** `t` and `t2`: the rank-10 effect's own values (Rank10Value, Rank10Value2 in data/SigilData.csv). */
export interface SigilFx { id: string; v: number; v2: number; v3: number; top: boolean; t: number; t2: number }
export class SigilState {
  openingDone = false;
  stunPending = 0;
  markTarget: UnitId = kNoUnit;
  markUsed = false;
  /** On an enemy: extra damage it takes from the party (Hunter's Mark). */
  markedBonus = 0;
  /** On an enemy: hits taken from each hero with Severing Edge, so hitting others in between does not lose the count. */
  hitsFrom = new Map<UnitId, number>();
  /** On an enemy: Severing Edge wounds (damage per second, seconds left, from whom). */
  wounds: { src: UnitId; dps: number; left: number }[] = [];
  windUsed = false;
  regenLeft = 0;
  regenPerSec = 0;
  stillFor = 0;
  lastX = NaN;
  lastY = NaN;
  rallyLeft = 0;
  rallyBonus = 0;
  /** Vanguard's Call holds: no ally between this hero and the nearest enemy (set each tick). */
  vanguardOn = false;
  rallyMod: ModifierId = kInvalidModifier;
  /** Vanguard's Call at rank 10: the attack speed modifier while it holds. */
  vanguardMod: ModifierId = kInvalidModifier;
}

export class EssState {
  /** Every-Nth counters, by Essence id. */
  count = new Map<string, number>();
  braceLeft = 0; braceShield = false;
  /** Warding Start: its own shield, apart from Mercy-style shields, so it never stretches their timers; soaks first and lasts until broken or the fight ends. */
  ward = 0;
  /** Exposing Cuts on this enemy: its own stacks, apart from the Warrior's Sundering Blows, so the two never overwrite each other. */
  exposeStacks = 0; exposeLeft = 0; exposeStep = 0;
  /** Envenomed on this enemy: its own poison, apart from the Assassin's Poisoned Edges. */
  venomStacks = 0; venomDps = 0; venomLeft = 0; venomSrc: UnitId = kNoUnit;
  focusTarget: UnitId = kNoUnit; focusStacks = 0;
  openTarget: UnitId = kNoUnit; openHits = 0;
  hotLeft = 0; hotPerSec = 0; hotSrc: UnitId = kNoUnit; hotAcc = 0;
  staticStacks = 0; staticLeft = 0;
  markAmt = 0; markLeft = 0;
  /** Hit by the Healer's mote, slowed by Mana Burst, pinned by Pinning Shot: seconds left (synergies read them). */
  moteLeft = 0; burstSlowLeft = 0; pinLeft = 0;
  /** The Healer whose Lingering Remedy shield this unit carries, and its size when given. */
  remedyOwner: UnitId = kNoUnit; remedySize = 0; touchAt = -1e9;
  graceUsed = false; graceHeal = 0; graceFrom: UnitId = kNoUnit;
  weaveLeft = 0; deadeyeArmed = false;
  // Advanced-class Essences (Dec 16)
  /** High Ground: the enemies this hero's Arrow Shot has already hit. */ seen = new Set<UnitId>();
  /** Relentless (Ranger): Arrow Shots in a row at `relTarget`, each adding damage to the next. */ relStacks = 0; relTarget: UnitId = kNoUnit;
  /** Silencing Shot: seconds this enemy's abilities are stopped. */ silenceLeft = 0;
  /** Challenge: the enemy this Duelist challenged and the fight time its effects end. */ challengeId: UnitId = kNoUnit; challengeUntil = 0;
  hopCd = 0; freeAt = 0; regenAcc = 0;
  slipLeft = 0; spree = 0; danceArmed = false; danceNow = false;
  /** On an enemy: Rogue id -> when she last hit it (Near Miss). */
  rogueHits = new Map<UnitId, number>();
}

interface CardField { x: number; y: number; r: number; left: number; acc: number; src: UnitId; scale: number; heal: boolean; /** The damage's ability name (Arcane Bloom when unset). */ ability?: string }

export interface CauseOfDeath {
  valid: boolean;
  victim: UnitId;
  killer: UnitId;
  topSource: UnitId;
  topAmount: number;
  time: number;
  text: string;
}
const noDeath = (): CauseOfDeath => ({ valid: false, victim: kNoUnit, killer: kNoUnit, topSource: kNoUnit, topAmount: 0, time: 0, text: '' });

export interface WaveSpec {
  /** Added by a wager, not part of the encounter. */
  extra?: boolean;
  atSeconds: number;
  enemies: string[];
  floorNumber: number;
}

export interface AbilityCooldown { remaining: number; total: number; valid: boolean }

// std::hypot parity: see fmath.ts (Math.hypot is not correctly rounded).
const dist = (a: Unit, b: Unit): number => hypot(a.x - b.x, a.y - b.y);
/** std::lround: half away from zero. */
const lround = (v: number): number => (v < 0 ? -Math.round(-v) : Math.round(v));
/** C++ int division truncates toward zero. */
const idiv = (a: number, b: number): number => Math.trunc(a / b);


export class CombatSim {
  private readonly data: CombatData;
  private cfg: CombatConfig;
  private rng: CombatRng;
  private placementSeed: bigint;
  private entryDoor = -1;
  private log: CombatLog;
  private bus = new EventBus();
  private gauge: MiracleGauge;
  private units: Unit[] = [];
  private waves: WaveSpec[] = [];
  /** Enemy health multiplier from an accepted room wager; this fight only. */
  private wagerHealth = 1;
  private warnedEffects: string[] = [];
  private projectiles: Projectile[] = [];
  /** The AbilityData id of the ability whose damage is being dealt right now ('' outside one); carried on DamageDealt for the run report. */
  private damageAbility = '';
  /** True while a Damage row marked IgnoreDefense lands (Aimed Shot): the target's Defense does not reduce it. */
  private ignoreDefense = false;
  private nextProjectileId = 1;
  /** The point a repeated ground strike (Twin Bloom) lands on; undefined picks the thickest cluster. lastGround: the point the latest AreaAtPoint effect struck, for the AbilityCast event. */
  private groundPoint: { x: number; y: number } | undefined;
  /** Roguelite cards: party-wide card ids, whether any card is in play (the fast path), ground fields, delayed effects, and the Fury value multiplier. */
  private partyCards = new Set<string>();
  private partyRanks = new Map<string, number>();
  private cardsOn = false;
  private fields: CardField[] = [];
  private delayed: { at: number; run: () => void }[] = [];
  /** Ground zones (Dec 22): a timed area that ticks on the units inside it. See placeZone and tickZones. */
  private zones: ZoneState[] = [];
  /** Execute sequences in flight, by caster (one at a time per Assassin; a new cast waits for the old one to end). */
  private execSeqs = new Map<UnitId, { plan: UnitId[]; cancelled: boolean; endsAt: number }>();
  private effValueMult = 1.0;
  private effDamageMult = 1.0;
  private lastGround: { x: number; y: number } | undefined;
  /** Basic-class Essences: a hero has fallen this fight (Rally), Mana Burst's centre and Pinning Shot's target for the cast being resolved. */
  private essRallied = false;
  private essCentre: { x: number; y: number } | undefined;
  private essPinned: UnitId = kNoUnit;
  private forcingCast = false;
  private partyCount = 0;
  private enemySpawnCount = 0;
  /** Where the next fight's opening pack stands (placement pass, Dec 13); Scattered is the old random spot. */
  private spawnPattern: SpawnPattern = SpawnPattern.Scattered;
  /** The room's terrain hexes (hex key -> kind), set by the run for each fight; empty without terrain. */
  private terrain = new Map<string, Terrain>();
  private fightIndex = 1;
  private tick = 0;
  private time = 0;
  private enrageStartTick: number;
  private enrageStepTicks: number;
  private enrageStep = 0;
  private enemiesKilled = 0;
  private state = FightState.NotStarted;
  private firstDeath: CauseOfDeath = noDeath();

  constructor(data: CombatData, seed: bigint | number, config: CombatConfig = defaultCombatConfig()) {
    this.data = data;
    this.cfg = cloneCombatConfig(config);
    this.rng = new CombatRng(u64(seed) ^ 0xc0ffee5eedn);
    this.placementSeed = u64(seed) ^ 0x5ea7b1acen;
    this.log = new CombatLog(this.cfg.logCapacity);
    this.enrageStartTick = lround(this.cfg.enrageStart / this.cfg.dt);
    this.enrageStepTicks = Math.max(1, lround(this.cfg.enrageStep / this.cfg.dt));
    this.gauge = new MiracleGauge(this.cfg.miracle);
    this.subscribe();
  }

  // ---- setup ----
  /** The door the party came through: 0 North, 1 East, 2 South, 3 West, -1 none (West rally point). */
  setPartyEntry(entryDoor: number): void { this.entryDoor = entryDoor; }
  /** The opening pack's spawn pattern for the next fight (set before its enemies are added). */
  setSpawnPattern(p: SpawnPattern): void { this.spawnPattern = p; }
  getSpawnPattern(): SpawnPattern { return this.spawnPattern; }
  /** The room's terrain hexes for this fight. */
  setTerrain(t: ReadonlyMap<string, Terrain>): void { this.terrain = new Map(t); }
  getTerrain(): ReadonlyMap<string, Terrain> { return this.terrain; }
  /** The terrain under a unit (undefined: plain floor). */
  terrainUnder(u: Unit): Terrain | undefined { return this.terrain.size === 0 ? undefined : this.terrain.get(hexKey(worldToHex(u.x, u.y))); }
  partyEntry(): number { return this.entryDoor; }
  partyRallyPoint(): { x: number; y: number } {
    let x = this.cfg.partySpawnX;
    let y = 0.0;
    switch (this.entryDoor) {
      case 0: x = 0.0; y = -this.cfg.arenaH * 0.5 + this.cfg.rallyInsetY; break;
      case 1: x = this.cfg.arenaW * 0.5 - this.cfg.rallyInsetX; y = 0.0; break;
      case 2: x = 0.0; y = this.cfg.arenaH * 0.5 - this.cfg.rallyInsetY; break;
      case 3: x = -this.cfg.arenaW * 0.5 + this.cfg.rallyInsetX; y = 0.0; break;
      default: break;
    }
    return { x, y };
  }
  partySlotPosition(slot: number): { x: number; y: number } {
    const p = this.partyRallyPoint();
    const off = ((slot % 4) - 1.5) * this.cfg.spawnSpacing;
    if (this.entryDoor === 0 || this.entryDoor === 2) p.x += off;
    else p.y += off;
    return p;
  }

  addPartyUnit(className: string): UnitId {
    const row = this.data.findClassRow(className, this.cfg.heroPaths.get(className) ?? '');
    if (!row) return kNoUnit;
    const u = new Unit();
    u.id = this.units.length;
    u.name = className;
    applyClassBase(u.stats, row);
    u.stats.setBase(StatId.Range, row.AttackRange);
    u.moveSpeed = row.MoveSpeed;
    u.prefMin = row.PreferredDistMin;
    u.prefMax = row.PreferredDistMax;
    u.retreat = row.RetreatDistance;
    u.healer = row.RoleTag === 'Healer';
    u.abilityId = row.AbilityId;
    u.passiveId = row.AdvancedPassiveId ?? row.PassiveId;   // the passive the sim's own rules read: the advanced class's once promoted
    u.advancedClass = row.AdvancedClass ?? '';
    u.autoKit = row.AutoKit ?? '';
    u.activePower = row.ActivePower ?? 1;
    u.activeCooldown = row.ActiveCooldown ?? 0;
    u.kit = row.KitClass ?? '';
    for (const pid of [row.PassiveId, row.PersonalPassiveId ?? '']) {
      const p = pid !== '' ? passiveById(pid) : undefined;
      if (p) u.passives.push(newPassiveState(p));
    }
    for (const x of row.ExtraAbilityIds) u.extraAbilities.push({ id: x, timer: 0 });
    const sig = signatureFor(this.cfg.heroSignatures.get(className), u.advancedClass);   // a promoted hero's signature: one more ability, fired by its own condition
    if (sig && this.data.findAbility(sig.abilityId)) { u.extraAbilities.push({ id: sig.abilityId, timer: 0 }); u.signatureAbility = sig.abilityId; }
    this.initAbilityTimers(u);
    u.hasWeaponSpirit = this.abilitySummons(u.abilityId);
    for (const x of u.extraAbilities) if (this.abilitySummons(x.id)) u.hasWeaponSpirit = true;
    u.spiritHeals = u.hasWeaponSpirit && row.AutoActionId === 'SpiritBolt';
    if (row.SmiteThreshold > 0) u.smiteThreshold = Math.round(row.SmiteThreshold * 1e6) / 1e6; // float 0.85f -> 0.85
    else u.smiteThreshold = this.cfg.smiteThreshold;
    u.smiteThreshold = Math.min(1, u.smiteThreshold * (this.cfg.unitStatMult.get(`heal:${u.name}`) ?? 1));
    // A party healer's own heal scale from data (Heal effect on its AutoActionId; none = x1).
    for (const fx of this.data.effects) if (fx.Type === 'Heal' && row.AutoActionId !== '' && fx.AbilityId === row.AutoActionId && fx.Value >= 0) { u.autoHealScale = fx.Value; break; }
    u.allowedTargets = [...row.AllowedTargetTypes];
    u.allowedTriggers = [...row.AllowedTriggerModes];
    switch (row.RoleTag) {
      case 'Tank': u.behavior = Behavior.Frontline; break;
      case 'MeleeDPS': u.behavior = Behavior.Melee; break;
      case 'Healer': u.behavior = Behavior.Backline; break;
      default: u.behavior = Behavior.Caster; break;
    }
    if (row.AllowedTargetTypes.length) u.targetTypes = ['Closest'];
    this.finishUnit(u);
    const slot = this.partyCount++;
    const p = this.partySlotPosition(slot);
    u.x = p.x;
    u.y = p.y;
    this.units.push(u);
    u.hp = this.maxHp(u);
    this.logSpawn(u);
    return u.id;
  }


  /** Spawns an enemy with floor scaling (HP and damage x floorScaling^(floor-1) x enemyStatMult). */
  addEnemy(enemyName: string, floorNumber: number, reinforcement = false): UnitId {
    const row = this.data.findEnemy(enemyName);
    if (!row) return kNoUnit;
    const u = new Unit();
    u.id = this.units.length;
    u.name = enemyName;
    u.enemy = true;
    u.kit = row.Base;   // a variant takes its base's swing times, reach and rules
    u.art = row.Art;
    u.stats.setBase(StatId.Health, row.BaseStats.HP);
    u.stats.setBase(StatId.Damage, row.BaseStats.Damage);
    u.stats.setBase(StatId.AttackSpeed, row.BaseStats.AttackPerSec);
    u.stats.setBase(StatId.DefensePercent, row.BaseStats.DefensePct);
    u.stats.setBase(StatId.Range, row.AttackRange);
    const floors = Math.max(0, floorNumber - 1);
    const hpGrowth = this.cfg.floorHealthScaling >= 0.0 ? this.cfg.floorHealthScaling : this.cfg.floorScaling;
    const dmgGrowth = this.cfg.floorDamageScaling >= 0.0 ? this.cfg.floorDamageScaling : this.cfg.floorScaling;
    const hpScale = this.cfg.enemyStatMult * this.cfg.dungeonHealthMult * Math.pow(hpGrowth, floors) * (row.IsBoss ? this.cfg.bossHealthMult : 1.0);
    const scale = this.cfg.enemyStatMult * this.cfg.dungeonDamageMult * Math.pow(dmgGrowth, floors) * (row.IsBoss ? this.cfg.bossDamageMult : 1.0); // damage (and enemy heal) scale
    if (floorNumber > 1 || this.cfg.enemyStatMult !== 1.0 || this.cfg.dungeonHealthMult !== 1.0 || this.cfg.dungeonDamageMult !== 1.0 || (row.IsBoss && (this.cfg.bossHealthMult !== 1.0 || this.cfg.bossDamageMult !== 1.0))) {
      u.stats.addModifier(StatId.Health, ModKind.Multiplier, hpScale, ModSource.FloorScaling);
      u.stats.addModifier(StatId.Damage, ModKind.Multiplier, scale, ModSource.FloorScaling);
    }
    if (this.cfg.dungeonHaste !== 1.0) {
      u.stats.addModifier(StatId.AttackSpeed, ModKind.Multiplier, this.cfg.dungeonHaste, ModSource.FloorScaling);
      u.stats.addModifier(StatId.Damage, ModKind.Multiplier, 1.0 / this.cfg.dungeonHaste, ModSource.FloorScaling);
    }
    if (this.cfg.vowEnemyHaste !== 1.0) u.stats.addModifier(StatId.AttackSpeed, ModKind.Multiplier, this.cfg.vowEnemyHaste, ModSource.FloorScaling);
    if (this.cfg.vowEliteHealth !== 1.0 && (row.IsElite || row.IsBoss)) u.stats.addModifier(StatId.Health, ModKind.Multiplier, this.cfg.vowEliteHealth, ModSource.FloorScaling);
    if (this.cfg.vowHeavyBlows !== 1.0 && this.heavyHitter(this.kitKey(u))) u.stats.addModifier(StatId.Damage, ModKind.Multiplier, this.cfg.vowHeavyBlows, ModSource.FloorScaling);
    u.moveSpeed = row.MoveSpeed;
    u.prefMin = row.PreferredDistMin;
    u.prefMax = row.PreferredDistMax;
    u.retreat = row.RetreatDistance;
    u.abilityId = row.AbilityId;
    const kin = this.units.filter((x) => x.enemy && x.name === enemyName).length;
    // An enemy's own special (War Chant and the like) opens a few seconds in, like a swing ability.
    if (row.AbilityId !== '') u.abilityTimer = Math.max(0.0, this.cooldownOf(row.AbilityId) - (this.cfg.abilityOpener.get(row.AbilityId) ?? this.cfg.enemyOpenerSeconds) - this.cfg.enemyOpenerStagger * kin);
    // Swing abilities of an enemy (Crushing Blow) open a few seconds in, staggered by how many of its kind are already out so a pack does not swing together.
    const sameKind = this.units.filter((x) => x.enemy && x.name === enemyName).length;
    for (const x of row.ExtraAbilityIds) {
      if (!this.cfg.swingAbilities.includes(x)) continue;
      u.extraAbilities.push({ id: x, timer: Math.max(0.0, this.cooldownOf(x) - (this.cfg.abilityOpener.get(x) ?? this.cfg.enemyOpenerSeconds) - this.cfg.enemyOpenerStagger * sameKind) });
    }
    u.smiteThreshold = this.cfg.smiteThreshold;
    u.healFloorMult = scale;
    if (this.wagerHealth !== 1) u.stats.addModifier(StatId.Health, ModKind.Multiplier, this.wagerHealth, ModSource.FloorScaling);
    for (const fx of this.data.effects) {
      if (fx.Type === 'Heal' && row.AutoActionId !== '' && fx.AbilityId === row.AutoActionId && fx.Value >= 0) {
        u.autoHealScale = fx.Value;
        break;
      }
    }
    u.elite = row.IsElite;
    u.boss = row.IsBoss;
    u.spawnFloor = floorNumber;
    u.spawnTime = this.time;
    if (u.boss && this.cfg.bossReinforce && this.cfg.bossReinforce.intervalSeconds > 0.0) u.nextCallAt = this.time + this.cfg.bossReinforce.intervalSeconds;
    u.healer = row.RoleTag === 'Healer';
    u.archer = row.RoleTag === 'Ranged';
    u.flanker = row.TargetRule === 'Backline';
    switch (row.RoleTag) {
      case 'Ranged': u.behavior = Behavior.Caster; break;
      case 'Healer': u.behavior = Behavior.Backline; break;
      default: u.behavior = Behavior.Melee; break;
    }
    this.finishUnit(u);
    if (this.enrageStep > 0) {
      u.stats.addModifier(StatId.Damage, ModKind.Percent, this.enrageStep * this.cfg.enrageBonusPerStep, ModSource.Enrage);
    }
    const slot = this.enemySpawnCount++;
    const spot = this.cfg.randomEnemySpawn && !reinforcement ? patternSpot(this.spawnPattern, slot, this.entryDoor, this.cfg.arenaW, this.cfg.arenaH, this.cfg.enemyEdgeMargin) : undefined;
    if (spot) {
      u.x = spot.x;
      u.y = spot.y;
    } else if (this.cfg.randomEnemySpawn) {
      this.placeEnemyRandomly(u, slot, reinforcement);
    } else {
      u.x = reinforcement ? this.cfg.reinforcementSpawnX : this.cfg.enemySpawnX;
      u.y = ((slot % 5) - 2.0) * this.cfg.spawnSpacing;
    }
    this.units.push(u);
    u.hp = this.maxHp(u);
    this.logSpawn(u);
    return u.id;
  }

  /** Room wager: every enemy of this fight, those already out and those still to come, has `mult` times the health. */
  raiseEnemyHealth(mult: number): void {
    this.wagerHealth = mult;
    for (const u of this.units) {
      if (!u.enemy || !u.alive || u.removed) continue;
      u.stats.addModifier(StatId.Health, ModKind.Multiplier, mult, ModSource.FloorScaling);
      u.hp = this.maxHp(u);
    }
  }

  /** A staggered wave: enemies appear at atSeconds into the fight. */
  scheduleWave(atSeconds: number, enemies: string[], floorNumber: number, extra = false): void {
    this.waves.push({ atSeconds, enemies: [...enemies], floorNumber, extra });
  }

  startFight(): void {
    this.state = FightState.Running;
    this.tick = 0;
    this.time = 0.0;
    this.zones = [];
    this.note(`Fight ${this.fightIndex} begins`);
    this.bus.raise('FightStarted', { fightIndex: this.fightIndex });
    if (this.cfg.hexMovement) this.settleOnHexes();
    // Summoner weapon spirit: every living spirit-summoning party unit has its standard spirit from the first tick.
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const o = this.units[i];
      if (o.enemy || o.summon || !o.alive || !o.hasWeaponSpirit) continue;
      let has = false;
      let second = false;
      for (const s of this.units) if (s.weapon && s.alive && s.owner === o.id) { if (s.second) second = true; else has = true; }
      if (!has) this.spawnWeaponSpirit(o);
      if (o.cards.has('legion') && !second) this.spawnWeaponSpirit(o, true);
    }
    if (this.cardsOn) this.cardFightStart();
    for (const s of this.carriedSpirits) {   // a greater spirit left over from the last fight (resumes with what it had)
      const o = this.units[s.owner];
      this.resetTransientState(s);
      s.id = this.units.length;
      s.x = o.x + this.cfg.spiritSpawnOffset;
      s.y = o.y + this.cfg.spiritSpawnOffset;
      this.units.push(s);
      this.logSpawn(s);
    }
    this.carriedSpirits = [];
  }

  /** Casts the unit's ability now (primary, or a named slot), ignoring cooldown and trigger mode (tests, debug tools). */
  forceCastAbility(id: UnitId, abilityId?: string): boolean {
    const u = this.getUnit(id);
    if (!u || !u.alive) return false;
    if (abilityId === undefined || u.abilityId === abilityId) {
      return this.castAbility(u, abilityId ?? u.abilityId, -1, true);
    }
    const slot = u.extraAbilities.findIndex((x) => x.id === abilityId);
    return slot >= 0 ? this.castAbility(u, abilityId, slot, true) : false;
  }
  mutableUnit(id: UnitId): Unit | undefined { return this.getUnit(id); }

  /** Run-layer unlock hooks; party units only; false (no change) for a bad unit, an empty list or a value the class does not allow. */
  setTargetPriorities(id: UnitId, list: TargetType[]): boolean {
    const u = this.getUnit(id);
    if (!u || u.enemy || u.summon || list.length === 0) return false;
    if (u.allowedTargets.length) {
      for (const t of list) if (!u.allowedTargets.includes(t)) return false;
    }
    u.targetTypes = [...list];
    return true;
  }
  setTriggerMode(id: UnitId, mode: TriggerMode): boolean {
    const u = this.getUnit(id);
    if (!u || u.enemy || u.summon) return false;
    if (u.allowedTriggers.length && !u.allowedTriggers.includes(mode)) return false;
    u.trigger = mode;
    return true;
  }

  // ---- stepping ----
  step(): void {
    if (this.state !== FightState.Running) return;
    ++this.tick;
    this.time = this.tick * this.cfg.dt;
    this.spawnDueWaves();
    this.updateEnrage();
    if (this.cfg.hexMovement) this.settleOnHexes();
    for (let i = 0; i < this.units.length; i++) if (this.units[i].alive) this.tickTimers(this.units[i]);
    if (this.zones.length > 0) this.tickZones();
    if (this.cardsOn || this.delayed.length > 0) this.stepCards();
    const count = this.units.length; // summons created this tick act next tick
    for (let i = 0; i < count; i++) {
      const u = this.units[i];
      if (!u.alive) continue;
      if (u.weapon) this.syncWeaponSpirit(u);
      if ((this.cfg.tacticReassess || this.cfg.tacticMovement) && this.cfg.tactics.size > 0) this.watchTactics(u);
      if (this.cfg.tacticMovement) this.notePositionBusy(u);
      if (u.stunLeft > 0.0) continue;   // stunned: no moving, attacking or casting
      if (u.boss) this.updatePhase(u);
      const held = u.target;
      let cause = this.updateTarget(u);
      // An enemy swing ability (Crushing Blow) fixates its locked target for the whole cast: nothing can retarget or walk it away.
      this.redirectSwing(u);
      const fixated = this.fixatedOn(u);
      if (fixated) { u.target = fixated.id; cause = ''; }
      if (u.target !== held) this.announceTarget(u, held, cause);
      this.trySwitch(u);
      if (u.rushLeft > 0.0) { this.advanceRush(u); continue; } // a Bloodrush replaces movement, attacks and other casts
      if (u.summon && u.spiritHeals) this.moveHealSpirit(u);
      else if ((!fixated || (u.swingRedirected && dist(u, fixated) > this.rangeOf(u))) && !(u.castKind === CastKind.Ability && (u.castAbility === 'CallReinforcements' || u.castAbility === 'DragonsBreath'))) this.updateMovement(u);   // a boss calling its goblins stands still
      if (u.castKind !== CastKind.None) {
        this.advanceCast(u);
        // A cast-bound caster has no swing timer to wait on: the next cast (or a ready ability, which gets the gap first) starts on the
        // very tick the last one lands, so the cast time really is the whole cycle.
        if (u.alive && (u.castKind as CastKind) === CastKind.None && this.autoCastBase(u) > 0.0) {
          this.trySwitch(u);
          this.tryAbility(u);
          if (u.alive && (u.castKind as CastKind) === CastKind.None) this.tryAuto(u);
        }
      } else if (!(this.cfg.hexMovement && u.hexStepLeft > 0.0)) {   // hex mode: a unit that is walking between hexes does not attack until it arrives
        if (u.boss) this.tryBreath(u);
        if (u.boss) this.tryReinforce(u);
        if (u.castKind === CastKind.None) this.tryAbility(u);
        if (u.alive && u.castKind === CastKind.None) this.tryAuto(u);
      }
    }
    this.advanceProjectiles();
    this.separate();
    this.checkEnd();
  }

  /** Steps until the fight ends or maxTicks pass. Returns the final state. */
  runToEnd(maxTicks = 100000): FightState {
    while (this.state === FightState.Running && maxTicks-- > 0) this.step();
    return this.state;
  }

  // ---- lifecycle between fights ----
  /** Rest room: living units heal restHealPct of max HP, dead units revive at 1 HP. */
  restRoom(): number {
    for (const u of this.units) {
      if (u.enemy || u.summon || !u.alive) continue;
      u.hp = Math.min(this.maxHp(u), u.hp + this.cfg.restHealPct * this.maxHp(u));
    }
    return this.reviveDeadParty('Rest room revive');
  }
  /** Clears every transient combat field (goalTimer deliberately kept). Shared by prepareNextFight and reviveUnit. */
  resetTransientState(u: Unit): void {
    u.holdSince.clear();
    u.target = kNoUnit;
    u.hasGoal = false;
    u.attackTimer = 0.0;
    u.abilityTimer = 0.0;
    u.castKind = CastKind.None;
    u.castLeft = 0.0;
    u.hexStepLeft = 0.0;
    u.stuckFor = 0.0;
    u.blockedTarget = kNoUnit;
    u.blockedUntil = 0.0;
    u.targetSince = 0;
    u.sinceTarget = kNoUnit;
    u.leftHex = '';
    u.leftUntil = 0;
    u.reachedAt = 0;
    u.positionGivenUp = false;
    u.watched.clear();
    u.pendingSwitch.clear();
    u.dmgReduction = u.dmgReductionLeft = 0.0;
    u.shieldLeft = 0.0;
    u.mercyShield = u.mercyLeft = 0.0;
    u.swingCount = 0;
    u.furyLeft = 0.0;
    u.ghostFrom = u.rushMarkBy = kNoUnit;
    u.rushMarkUntil = 0;
    u.stunLeft = u.slowLeft = u.hideLeft = u.packLeft = u.sunderStacks = u.sunderLeft = u.slowAmt = u.sunderStep = 0;
    u.poisonStacks = u.poisonDps = u.poisonLeft = u.lastStandLeft = u.cardSwings = u.gripStacks = u.surgeShots = u.furyForce = 0;
    u.lastStandUsed = false;
    u.shockLeft = u.parryLeft = u.shockAmt = 0;
    u.shockSrc = kNoUnit;
    u.parryCharged = false;
    u.ess = new EssState();
    if (u.sg.rallyMod !== kInvalidModifier) u.stats.removeModifier(u.sg.rallyMod);   // Last Rally's speed ends with the fight
    if (u.sg.vanguardMod !== kInvalidModifier) u.stats.removeModifier(u.sg.vanguardMod);   // and Vanguard's Call's
    u.sg = new SigilState();
    u.momentumTarget = kNoUnit;
    for (let i = 0; i < u.passives.length; ++i) u.passives[i] = newPassiveState(u.passives[i].row);
    u.momentumStacks = 0;
    u.rageLifesteal = u.rageLifestealLeft = 0.0;
    u.hasteAmt = u.hasteLeft = 0.0;
    u.defianceLeft = 0.0; u.defianceUsed = false;
    u.counterLeft = u.counterScale = u.counterLine = u.empowerLeft = u.empowerAmt = u.duelLeft = u.sureShot = 0.0; u.duelOwner = kNoUnit;
    u.rushTarget = kNoUnit;
    u.rushLeft = 0.0;
    u.buffRefs = [];
    u.retreating = false;
    u.swingRedirected = false;
    for (const x of u.extraAbilities) x.timer = 0.0;
    this.initAbilityTimers(u);
    u.stats.removeBySource(ModSource.Buff);
    u.damageFrom = [];
    u.damageDone = u.healDone = u.damageTaken = 0.0;
    u.kills = 0;
  }
  /** Between-fight revive of one fallen party unit at maxHpFraction of its (reset) max HP. False if it is not a fallen party unit. */
  reviveUnit(id: UnitId, maxHpFraction: number, why: string): boolean {
    const u = this.getUnit(id);
    if (!u || u.enemy || u.summon || u.removed || u.alive) return false;
    this.resetTransientState(u);
    u.goalTimer = 0.0;
    for (const o of this.units) {
      if (o.target === id) o.target = kNoUnit;
    }
    u.alive = true;
    u.hp = Math.min(this.maxHp(u), maxHpFraction * this.maxHp(u));
    this.note(`${why}: ${this.label(u)} back at ${lround(u.hp)} HP`);
    return true;
  }
  private carriedSpirits: Unit[] = [];
  private greaterSpiritTimer(u: Unit): number | undefined {
    if (u.abilityId === 'GreaterSpirit') return u.abilityTimer;
    return u.extraAbilities.find((x) => x.id === 'GreaterSpirit')?.timer;
  }
  private setGreaterSpiritTimer(u: Unit, v: number): void {
    if (u.abilityId === 'GreaterSpirit') u.abilityTimer = v;
    else { const x = u.extraAbilities.find((e) => e.id === 'GreaterSpirit'); if (x) x.timer = v; }
  }
  /** Clears the last fight's enemies and summons; party HP carries over; party ids are renumbered 0..n-1; the log restarts. */
  prepareNextFight(): void {
    this.projectiles = [];
    const kept: Unit[] = [];
    const won = this.state === FightState.Won && this.cfg.greaterSpiritPersists;
    const spirits: Unit[] = [];   // greater spirits that outlive a won fight: their duration (and the Summoner's recast cooldown) just wait for the next one
    const newId = new Map<UnitId, UnitId>();
    for (const u of this.units) {
      if (u.summon && won && u.greater && !u.weapon && u.alive) spirits.push(u);
      if (u.enemy || u.summon) continue;
      newId.set(u.id, kept.length);
      u.id = kept.length;
      const gs = won && u.alive ? this.greaterSpiritTimer(u) : undefined;
      const held = this.cfg.holdCooldowns && u.alive ? [u.abilityTimer, ...u.extraAbilities.map((x) => x.timer)] : undefined;
      this.resetTransientState(u);
      if (gs !== undefined) this.setGreaterSpiritTimer(u, gs);
      if (held) {   // cooldowns wait between rooms; a ready-at-start ability is full again
        const ready = (id: string): boolean => this.cfg.readyAtStartAbilities.includes(id) || id === u.signatureAbility;
        if (!(u.abilityId !== '' && ready(u.abilityId))) u.abilityTimer = held[0];
        u.extraAbilities.forEach((x, i) => { if (!ready(x.id)) x.timer = held[i + 1]; });
      }
      const p = this.partySlotPosition(kept.length);
      u.x = p.x;
      u.y = p.y;
      kept.push(u);
    }
    this.units = kept;
    this.partyCount = this.units.length;
    this.carriedSpirits = [];
    for (const s of spirits) {
      const o = newId.get(s.owner);
      if (o === undefined || !this.units[o].alive) continue;
      s.owner = o;
      this.carriedSpirits.push(s);
    }
    this.waves = [];
    this.wagerHealth = 1;
    this.enemySpawnCount = 0;
    this.spawnPattern = SpawnPattern.Scattered;
    this.terrain = new Map();
    this.enrageStep = 0;
    this.firstDeath = noDeath();
    this.enemiesKilled = 0;
    ++this.fightIndex;
    this.state = FightState.NotStarted;
    this.tick = 0;
    this.time = 0.0;
    this.log.clear();
  }

  // ---- queries ----
  getState(): FightState { return this.state; }
  finished(): boolean { return this.state !== FightState.Running && this.state !== FightState.NotStarted; }
  tickCount(): number { return this.tick; }
  getTime(): number { return this.time; }
  getEnrageStep(): number { return this.enrageStep; }
  getEnemiesKilled(): number { return this.enemiesKilled; }
  config(): Readonly<CombatConfig> { return this.cfg; }
  /** The tuning menu changes live values (enemy stats apply to enemies spawned afterwards). */
  mutableConfig(): CombatConfig { return this.cfg; }
  getUnits(): readonly Unit[] { return this.units; }
  /** A hero's socketed sigils (Phase 8): replaces what it had. */
  setSigils(id: UnitId, fx: readonly SigilFx[]): void {
    const u = this.getUnit(id);
    if (!u) return;
    u.sigils = fx.map((f) => ({ ...f }));
    if (u.sg.vanguardMod !== kInvalidModifier) {   // re-socketed: Vanguard's Call's speed is put back by the next tick if it still applies
      u.stats.removeModifier(u.sg.vanguardMod);
      u.sg.vanguardMod = kInvalidModifier;
      u.sg.vanguardOn = false;
    }
  }
  /** Autos in flight (drawn by the scene); empty once the fight is over. */
  getProjectiles(): readonly Projectile[] { return this.projectiles; }
  primaryAbilityCooldown(id: UnitId): AbilityCooldown { return this.abilityCooldown(id, 0); }
  /** The cooldown of ability slot 0 (the primary) or 1.. (the extra abilities, in ClassData order); invalid when the unit has no such slot. */
  abilityCooldown(id: UnitId, slot: number): AbilityCooldown {
    const c: AbilityCooldown = { remaining: 0, total: 0, valid: false };
    const u = this.getUnit(id);
    if (!u) return c;
    const abilityId = slot === 0 ? u.abilityId : u.extraAbilities[slot - 1]?.id ?? '';
    const timer = slot === 0 ? u.abilityTimer : u.extraAbilities[slot - 1]?.timer ?? 0;
    if (abilityId === '') return c;
    const ab = this.data.findAbility(abilityId);
    if (!ab || !(ab.Cooldown > 0)) return c;
    c.valid = true;
    c.total = this.cooldownOf(abilityId, u);
    c.remaining = Math.max(0.0, c.total - timer);
    return c;
  }
  getUnit(id: UnitId): Unit | undefined {
    return id >= 0 && id < this.units.length ? this.units[id] : undefined;
  }
  maxHp(u: Unit): number { return u.stats.get(StatId.Health); }
  getBus(): EventBus { return this.bus; }

  // ---- Miracle Gauge and miracles ----
  getGauge(): MiracleGauge { return this.gauge; }
  /** Tests and debug aids only. */
  mutableGauge(): MiracleGauge { return this.gauge; }
  /** Group buffs (director Dec 8): what the running timed buffs add up to; set by the run manager whenever a buff starts or ends. */
  buffFx: BuffEffects = noBuffEffects();
  /** The party potion belt (director Dec 8): when a hero falls below `potionBelow` of max health a charge heals them `potionHeal` of it. The run manager loads and reads back `potions`. */
  potions = 0;
  potionBelow = econNum('PotionBelow', 0.35);   // data/EconomyData.csv; the run manager also sets both before each fight
  potionHeal = econNum('PotionHeal', 0.4);
  /** Charges spent this fight (for the log and tests). */
  potionsUsed = 0;
  setBuffEffects(fx: BuffEffects): void { this.buffFx = { ...fx }; }
  /** An instant buff: Smite hits every enemy for a share of its max health, Shield gives every hero an absorb, Healing heals every hero. False when it has nothing to act on. */
  applyInstantBuff(kind: BuffKind, amount: number): boolean {
    if (this.state !== FightState.Running && (kind !== 'GroupHeal' || (this.state !== FightState.Won && this.state !== FightState.NotStarted))) return false;   // Smite and Shield only in a fight; a heal also between fights
    const party = this.units.filter((u) => !u.enemy && !u.summon && !u.removed && u.alive);
    if (kind === 'GroupHeal') {
      if (!party.some((u) => u.hp < this.maxHp(u) - 1e-9)) return false;
      for (const u of party) {
        const heal = Math.min(amount * this.maxHp(u), this.maxHp(u) - u.hp);
        if (heal <= 0.0) continue;
        u.hp += heal;
        this.bus.raise('HealApplied', { source: kNoUnit, target: u.id, effectiveAmount: heal, kind: 'blessing' });
        if (this.state === FightState.Running) this.lifeward(u, heal);   // a heal between fights leaves no shield for the next one
      }
    } else if (kind === 'Shield') {
      if (party.length === 0) return false;
      for (const u of party) { if (amount * this.maxHp(u) >= u.mercyShield) u.shieldBy = kNoUnit; u.mercyShield = Math.max(u.mercyShield, amount * this.maxHp(u)); u.mercyLeft = Math.max(u.mercyLeft, kShieldSeconds); }
    } else if (kind === 'Smite') {
      const foes = this.units.filter((u) => u.enemy && !u.summon && !u.removed && u.alive);
      if (foes.length === 0 || this.state !== FightState.Running) return false;
      for (const t of foes) {
        const applied = Math.min(amount * this.maxHp(t), t.hp);
        t.hp -= applied;
        this.bus.raise('DamageDealt', { source: kNoUnit, target: t.id, amount: applied, crit: false, tags: DamageTag.Ability });
        this.bus.raise('DamageTaken', { target: t.id, source: kNoUnit, amount: applied, crit: false, tags: DamageTag.Ability });
        if (t.hp <= 1e-9) this.kill(t, kNoUnit);
      }
    } else return false;
    const e = this.makeEntry(LogKind.Ability, kNoUnit, kNoUnit, 0.0);
    e.text = `The goddess grants ${kind}`;
    this.log.add(e);
    return true;
  }
  getLog(): CombatLog { return this.log; }
  getFirstDeath(): Readonly<CauseOfDeath> { return this.firstDeath; }
  label(u: Unit | UnitId): string {
    if (typeof u === 'number') {
      const unit = this.getUnit(u);
      return unit ? this.label(unit) : 'none';
    }
    return `${u.name}#${u.id}`;
  }

  /** Post-fight summary: damage and healing per unit. */
  summaryText(): string {
    let out = '';
    for (const u of this.units) {
      if (u.removed) continue;
      out += `${padL(this.label(u), 12)} ${u.alive ? 'alive' : 'dead '} dmg ${fmtF(u.damageDone, 1)}  heal ${fmtF(u.healDone, 1)}  ` +
        `taken ${fmtF(u.damageTaken, 1)}  kills ${u.kills}  hp ${fmtF(u.hp, 1)}/${fmtF(this.maxHp(u), 1)}\n`;
    }
    return out;
  }

  // ---- the pipelines ----
  /** Damage pipeline: base -> crit -> attacker mods -> Defense % -> damage-taken reduction -> Fortitude (never below 1) -> apply -> events. */
  dealDamage(sourceId: UnitId, targetId: UnitId, scale: number, tags: number, baseOverride?: number): number {
    const src = this.getUnit(sourceId);
    const tgt = this.getUnit(targetId);
    if (!src || !tgt || !tgt.alive) return 0.0;
    if (tgt.shieldLeft > 0.0) return 0.0; // Divine Shield: no damage, no events
    if (tgt.lastStandLeft > 0.0) return 0.0; // a card's last stand: nothing gets through
    if (tgt.defianceLeft > 0.0) return 0.0; // Death Defiance: nothing gets through
    let dmg = baseOverride ?? scale * src.stats.get(StatId.Damage);
    if (this.cfg.flankerBonus > 0.0 && src.passiveId === 'Flanker' && tgt.enemy) {   // Flanker: more damage to an enemy busy with someone else
      const on = this.getUnit(tgt.target);
      const busy = !!on && on.alive && !on.enemy && on.id !== src.id;
      const opp = src.cards.has('opportunist') && (tgt.stunLeft > 0.0 || tgt.slowLeft > 0.0 || tgt.castKind !== CastKind.None);
      const bonus = src.cards.has('backstab') ? this.cfg.flankerBonus + (N.backstabBonus - this.cfg.flankerBonus) * this.rk(src, 'backstab') : this.cfg.flankerBonus;
      if (busy) dmg *= 1.0 + bonus;
      else if (opp) dmg *= 1.0 + bonus * this.rk(src, 'opportunist');
    }
    if (src.advancedClass !== '' && tgt.enemy) {   // the advanced classes of Dec 16 (data/AdvancedTuneData.csv)
      const own = (tags & (DamageTag.Auto | DamageTag.Ability)) !== 0 && (tags & DamageTag.Card) === 0;
      if (src.passiveId === 'LongSight' && own && (tags & DamageTag.Auto) !== 0) dmg *= 1.0 + this.advNum(src, 'sh_farther_still', ADVE.fartherStill, ADV.longSightPerHex) * Math.max(0, Math.round(dist(src, tgt) / kHexSpacing) - 1);   // Long Sight: more per hex beyond the first
      if (src.passiveId === 'Relentless' && own && (tags & DamageTag.Auto) !== 0) {   // Relentless: each Arrow Shot in a row at the same enemy adds damage to the next
        const e = src.ess;
        if (e.relTarget !== tgt.id) { e.relStacks = this.cardsOn && src.cards.has('ra_hold_the_line') ? Math.min(e.relStacks, Math.round(this.advList(src, 'ra_hold_the_line', ADVE.holdTheLine))) : 0; e.relTarget = tgt.id; }
        dmg *= 1.0 + this.advNum(src, 'ra_deep_quarry', ADVE.deepQuarry, ADV.relentlessPer) * e.relStacks;
        e.relStacks = Math.min(this.relentlessMax(src), e.relStacks + 1);
      }
      if (src.parryCharged && own) { src.parryCharged = false; dmg *= 1.0 + ADV.parryBonus; }   // Parry: the hit after a parry
      if (this.cardsOn && own && (tags & DamageTag.Auto) !== 0 && src.cards.has('sh_high_ground') && !src.ess.seen.has(tgt.id)) {   // High Ground: the first Arrow Shot at each enemy
        src.ess.seen.add(tgt.id);
        dmg *= 1.0 + ADVE.highGround * this.rk(src, 'sh_high_ground');
      }
    }
    if (tgt.counterLeft > 0.0 && src.enemy !== tgt.enemy && (tags & DamageTag.Thorns) === 0 && dmg >= tgt.counterLine * this.maxHp(tgt) - 1e-9) {   // Perfect Counter: the heavy blow is blocked and answered
      tgt.counterLeft = 0.0;
      const owner = tgt.id, foe = src.id, scale = tgt.counterScale;
      this.later(0.0, () => { const o = this.getUnit(owner); if (o && o.alive) this.signatureHit(o, foe, scale, 'PerfectCounter'); });
      this.bus.raise('ParryFx', { unit: tgt.id, attacker: src.id });
      return 0.0;
    }
    if (src.summon && src.empowerLeft > 0.0) dmg *= 1.0 + src.empowerAmt;   // Soul Convergence
    if (tgt.duelLeft > 0.0 && !src.enemy) dmg *= 1.0 + (src.id === tgt.duelOwner ? tgt.duelAmt : tgt.duelPartyAmt);   // Champion's Challenge
    if (src.enemy && src.duelLeft > 0.0 && src.duelOwner === tgt.id) dmg *= 1.0 - src.duelAmt;   // and the challenged enemy hits the Duelist softer
    const sure = src.sureShot > 0.0 && this.damageAbility === 'AimedShot' && (tags & DamageTag.Ability) !== 0 ? src.sureShot : 0.0;   // Deadeye
    if (sure > 0.0) { src.sureShot = 0.0; dmg *= 1.0 + sure; }
    if (tgt.shockLeft > 0.0 && tgt.enemy && !src.enemy) dmg *= 1.0 + (tgt.shockAmt > 0.0 ? tgt.shockAmt : ADV.shockBonus);   // Shock: more from every hero
    if (tgt.ess.markLeft > 0.0 && tgt.enemy && !src.enemy) dmg *= 1.0 + tgt.ess.markAmt;   // Marked Prey, Hunter's Mark: more from every hero (cards on or off)
    if (this.cardsOn) dmg = this.cardOut(src, tgt, dmg, tags);
    if (!src.enemy) dmg *= this.sigilOut(src, tgt, tags);
    if (!src.enemy && !src.summon) dmg *= (1.0 + this.partyBuff.damage) * (1.0 + this.buffFx.damage);
    if (!tgt.enemy) dmg *= (1.0 - this.partyBuff.guard) * (1.0 - this.buffFx.guard);
    let crit = false, parryHeal = 0.0;   // Unbroken's heal lands after the parried hit
    const composure = this.cardsOn && src.cards.has('a_composure') && this.aimOn(src) ? ESS.composureCrit * this.rk(src, 'a_composure') : 0.0;
    const critChance = Math.min(1.0, Math.max(0.0, src.stats.get(StatId.CritChance) + (!src.enemy && !src.summon ? this.buffFx.crit : 0.0) + composure));
    const deadeye = this.cardsOn && src.ess.deadeyeArmed && (tags & DamageTag.Auto) !== 0 && (tags & DamageTag.Card) === 0;   // Deadeye: a sure critical hit
    if (deadeye) src.ess.deadeyeArmed = false;
    const ownHit = this.cardsOn && (tags & DamageTag.Card) === 0;
    const heart = ownHit && this.damageAbility === 'AimedShot' && (tags & DamageTag.Ability) !== 0 && src.cards.has('sh_heartseeker');   // Heartseeker: Aimed Shot always crits
    if (sure > 0.0 || deadeye || heart || this.rng.chance(critChance)) {
      crit = true;
      const factor = src.stats.get(StatId.CritFactor);
      dmg *= (factor > 0.0 ? factor : this.cfg.baseCritFactor) + (deadeye ? ESS.deadeyeFactor * this.rk(src, 'a_deadeye') : 0.0) + (heart ? this.advList(src, 'sh_heartseeker', ADVE.heartseeker) : 0.0);
    }
    const def = Math.min(this.cfg.defenseCap, Math.max(0.0, tgt.stats.get(StatId.DefensePercent) + (!tgt.enemy && !tgt.summon ? this.buffFx.defense + this.rootedDefense(tgt) : 0.0)));
    if (!this.ignoreDefense) dmg *= 1.0 - def / 100.0;   // Aimed Shot ignores Defense
    if (!tgt.enemy && !tgt.summon) dmg *= this.sigilIn(tgt);
    if (tgt.dmgReduction > 0.0) dmg *= 1.0 - Math.min(this.cfg.damageReductionCap, tgt.dmgReduction);
    if (tgt.passiveId === 'Parry' && src.enemy && tgt.parryLeft <= 0.0 && tgt.stunLeft <= 0.0 && (tags & DamageTag.Thorns) === 0) {   // Parry: one hit cut every few seconds
      dmg *= 1.0 - ADV.parryCut;
      tgt.parryLeft = this.cardsOn ? this.advNum(tgt, 'du_quick_wrist', ADVE.quickWrist, ADV.parrySeconds) : ADV.parrySeconds;
      tgt.parryCharged = true;
      this.bus.raise('ParryFx', { unit: tgt.id, attacker: src.id });
      if (this.cardsOn && tgt.cards.size > 0) parryHeal = this.parryEssences(tgt, src);
    }
    if (this.terrain.size > 0 && (tags & (DamageTag.Thorns | DamageTag.Card)) === 0 && this.rangeOf(src) > this.cfg.tankMeleeFirstRange && this.terrainUnder(tgt) === Terrain.Cover) dmg *= 1.0 - kPlacement.coverRangedReduction;   // Cover: ranged hits land softer
    if (this.cardsOn) dmg = this.cardIn(tgt, dmg);
    if (tgt.fortitude > 0.0) dmg = Math.max(1.0, dmg - tgt.fortitude);
    if (tgt.ess.ward > 0.0) {   // Warding Start soaks first
      const soak = Math.min(dmg, tgt.ess.ward);
      tgt.ess.ward -= soak;
      dmg -= soak;
      if (soak > 0.0) this.bus.raise('Absorbed', { source: kNoUnit, target: tgt.id, amount: soak });
    }
    if (tgt.mercyShield > 0.0) {   // Priest Mercy: the shield soaks damage before health
      const soak = Math.min(dmg, tgt.mercyShield);
      tgt.mercyShield -= soak;
      dmg -= soak;
      this.bus.raise('Absorbed', { source: tgt.shieldBy, target: tgt.id, amount: soak });
      if (this.cardsOn && tgt.mercyShield <= 1e-9 && tgt.ess.remedyOwner !== kNoUnit) this.essShieldBroke(tgt, src);
    }
    let applied = Math.min(dmg, tgt.hp);
    if (applied <= 0.0) return 0.0;
    if (!tgt.enemy && applied >= tgt.hp - 1e-9 && this.defianceCheck(tgt)) { applied = Math.max(0.0, tgt.hp - 1.0); if (applied <= 0.0) return 0.0; }
    else if (this.cardsOn && !tgt.enemy && applied >= tgt.hp - 1e-9 && this.cardSurvive(tgt)) {
      applied = Math.max(0.0, tgt.hp - 1.0);
      if (applied <= 0.0) {   // already at 1 health: a Saving Grace heal still lands now
        if (tgt.ess.graceHeal > 0.0) { const g = this.getUnit(tgt.ess.graceFrom), amt = tgt.ess.graceHeal; tgt.ess.graceHeal = 0.0; if (g) this.rawHeal(g, tgt, amt); }
        return 0.0;
      }
    }
    tgt.hp -= applied;
    if (parryHeal > 0.0 && tgt.hp > 1e-9) this.rawHeal(tgt, tgt, parryHeal);
    if (tgt.ess.graceHeal > 0.0) {   // Saving Grace: the blow left 1 health; now the heal lands
      const g = this.getUnit(tgt.ess.graceFrom), amt = tgt.ess.graceHeal;
      tgt.ess.graceHeal = 0.0;
      if (g) this.rawHeal(g, tgt, amt);
    }
    if (src.passiveId === 'Shock' && tgt.enemy && (this.damageAbility === 'ArcLightning' || this.damageAbility === 'Overcharge') && tgt.hp > 1e-9) this.applyShock(src, tgt);   // set after the hit: Shock does not raise the hit that applies it
    this.bus.raise('DamageDealt', { source: sourceId, target: targetId, amount: applied, crit, tags, ability: this.damageAbility });
    this.bus.raise('DamageTaken', { target: targetId, source: sourceId, amount: applied, crit, tags });
    this.lastBlow = applied;
    this.blowVictim = tgt.id;
    if (tgt.hp <= 1e-9) this.kill(tgt, sourceId);
    this.blowVictim = kNoUnit;
    if (this.cardsOn) this.cardOnHit(src, tgt, applied, tags, scale);
    if (src.sigils.length > 0 && !src.enemy) this.sigilOnHit(src, tgt, tags);
    return applied;
  }

  /** Heal pipeline: base -> Heal Power -> (party) heal multiplier -> clamp to missing HP -> apply -> HealApplied. */
  /** Shop buffs on the party for this fight (director Nov 29): damage dealt, damage taken less, healing more. */
  partyBuff = { damage: 0, guard: 0, heal: 0 };
  /** A heal's size before it is clamped to missing health: Heal Power, the party multiplier and Blessed Brace. */
  private healAmount(src: Unit, tgt: Unit, baseHeal: number): number {
    let amount = baseHeal * (1.0 + Math.max(0.0, src.stats.get(StatId.HealPower)));
    if (!src.enemy) amount *= this.cfg.partyHealMult * (1.0 + this.partyBuff.heal);
    if (this.cardsOn && tgt.ess.braceLeft > 0.0 && tgt.cards.has('s_blessed_brace')) amount *= 1.0 + ESS.blessedBrace * this.rk(tgt, 's_blessed_brace');
    return amount;
  }
  /** Soothing Wave on one ally with Essences: Close Care, and Brimming Wave's overheal shield. */
  private essWaveHeal(u: Unit, targetId: UnitId, base: number): void {
    const t = this.getUnit(targetId);
    if (!t || !t.alive) return;
    if (u.cards.has('h_close_care') && t.id !== u.id && this.adjacent(u, t)) base *= 1.0 + ESS.closeCare * this.rk(u, 'h_close_care');
    const missing = this.maxHp(t) - t.hp, amount = this.healAmount(u, t, base);
    this.applyHeal(u.id, t.id, base);
    if (u.cards.has('h_brimming_wave') && amount > missing) this.essShield(t, Math.min(amount - missing, ESS.brimmingCap * this.rk(u, 'h_brimming_wave') * this.maxHp(t)) / this.maxHp(t), ESS.brimmingSeconds, u.id);
  }
  applyHeal(sourceId: UnitId, targetId: UnitId, baseHeal: number, kind: HealKind = this.inPassive ? 'passive' : 'ability'): number {
    const src = this.getUnit(sourceId);
    const tgt = this.getUnit(targetId);
    if (!src || !tgt || !tgt.alive) return 0.0;
    const amount = this.healAmount(src, tgt, baseHeal);
    const missing = this.maxHp(tgt) - tgt.hp;
    const effective = Math.min(amount, missing);
    const m = this.cfg.mercy && src.cards.has('overflowing_grace') ? { ...this.cfg.mercy, fraction: N.graceFraction * this.rk(src, 'overflowing_grace'), capFraction: N.graceCap * this.rk(src, 'overflowing_grace') } : this.cfg.mercy;
    if (m && src.passiveId === 'Mercy' && !tgt.enemy && amount > effective) {   // Mercy: the overheal becomes a shield
      const cap = m.capFraction * this.maxHp(tgt);
      tgt.mercyShield = Math.min(cap, tgt.mercyShield + (amount - Math.max(0.0, effective)) * m.fraction);
      tgt.mercyLeft = m.seconds;
      tgt.mercyOwner = src.id;
      tgt.shieldBy = src.id;
    }
    if (effective <= 0.0) return 0.0;
    if (this.cardsOn && tgt.cards.has('bonded_fury') && tgt.hp / this.maxHp(tgt) < 0.5) tgt.furyForce = N.furyExtend * this.rk(tgt, 'bonded_fury');
    tgt.hp += effective;
    this.bus.raise('HealApplied', { source: sourceId, target: targetId, effectiveAmount: effective, kind });
    this.lifeward(tgt, effective);
    return effective;
  }

  // ------------------------------------------------------------------ setup helpers
  private initAbilityTimers(u: Unit): void {
    const readyAtStart = (id: string): boolean => this.cfg.readyAtStartAbilities.includes(id);
    const cooldownOf = (id: string): number => this.cooldownOf(id);
    if (u.abilityId !== '' && readyAtStart(u.abilityId)) u.abilityTimer = this.cooldownOf(u.abilityId, u);
    for (const x of u.extraAbilities) if (readyAtStart(x.id) || x.id === u.signatureAbility) x.timer = cooldownOf(x.id);   // a signature is ready from the start: its condition decides when
  }

  private finishUnit(u: Unit): void {
    u.stats.setLimits(StatId.Health, 1.0, DBL_MAX);
    u.stats.setLimits(StatId.AttackSpeed, 0.05, DBL_MAX);
    u.stats.setLimits(StatId.CritChance, 0.0, 1.0);
    u.stats.setBase(StatId.CritFactor, this.cfg.baseCritFactor);
    for (const [kind, stat] of [['health', StatId.Health], ['damage', StatId.Damage]] as const) {
      const mult = this.cfg.unitStatMult.get(`${kind}:${u.name}`);
      if (mult !== undefined) u.stats.addModifier(stat, ModKind.Multiplier, mult, ModSource.FloorScaling);
    }
  }

  private logSpawn(u: Unit): void {
    const e = this.makeEntry(LogKind.Spawn, u.id, kNoUnit, this.maxHp(u));
    e.text = `${this.label(u)} spawns: HP ${fmtF(this.maxHp(u), 1)} Damage ${fmtF(u.stats.get(StatId.Damage), 1)} at (${fmtF(u.x, 0)}, ${fmtF(u.y, 0)})`;
    this.log.add(e);
  }

  private makeEntry(kind: LogKind, src: UnitId, tgt: UnitId, amount: number): LogEntry {
    return logEntry({ tick: this.tick, time: this.time, kind, source: src, target: tgt, amount });
  }
  private note(text: string): void {
    const e = this.makeEntry(LogKind.Note, kNoUnit, kNoUnit, 0.0);
    e.text = text;
    this.log.add(e);
  }

  // ------------------------------------------------------------------ listeners (subscription order matters: same as the C++)
  private subscribe(): void {
    const bus = this.bus;
    this.subscribePassives();
    // Miracle Gauge: party hits and party heals fill it (enemies and miracles do not).
    bus.subscribe('DamageDealt', (ev) => {
      const s = this.getUnit(ev.source);
      if (s && !s.enemy) this.gauge.addHit();
    });
    bus.subscribe('HealApplied', (ev) => {
      const s = this.getUnit(ev.source);
      if (s && !s.enemy) this.gauge.addHeal();
    });
    // Combat log.
    bus.subscribe('FightStarted', (ev) => {
      const e = this.makeEntry(LogKind.FightStart, kNoUnit, kNoUnit, 0.0);
      e.text = `FightStarted #${ev.fightIndex}`;
      this.log.add(e);
    });
    bus.subscribe('FightEnded', () => {
      const e = this.makeEntry(LogKind.FightEnd, kNoUnit, kNoUnit, 0.0);
      e.text = `FightEnded: ${fightStateName(this.state)}`;
      this.log.add(e);
    });
    bus.subscribe('AttackStarted', (ev) => {
      const e = this.makeEntry(LogKind.Attack, ev.attacker, ev.target, 0.0);
      e.text = `${this.label(ev.attacker)} attacks ${this.label(ev.target)}`;
      this.log.add(e);
    });
    bus.subscribe('DamageDealt', (ev) => {
      const e = this.makeEntry(LogKind.Damage, ev.source, ev.target, ev.amount);
      e.text = `${this.label(ev.source)} hits ${this.label(ev.target)} for ${fmtF(ev.amount, 1)}${ev.crit ? ' (crit)' : ''}${ev.tags & DamageTag.Ability ? ' [ability]' : ''}`;
      this.log.add(e);
    });
    bus.subscribe('HealApplied', (ev) => {
      const e = this.makeEntry(LogKind.Heal, ev.source, ev.target, ev.effectiveAmount);
      e.text = `${this.label(ev.source)} heals ${this.label(ev.target)} for ${fmtF(ev.effectiveAmount, 1)}`;
      this.log.add(e);
    });
    bus.subscribe('AbilityCast', (ev) => {
      const e = this.makeEntry(LogKind.Ability, ev.caster, kNoUnit, 0.0);
      e.text = `${this.label(ev.caster)} casts ${ev.abilityId}`;
      this.log.add(e);
    });
    bus.subscribe('UnitDied', (ev) => {
      const e = this.makeEntry(LogKind.Death, ev.unit, ev.killer, 0.0);
      e.text = `${this.label(ev.unit)} dies (killed by ${this.label(ev.killer)})`;
      this.log.add(e);
    });
    bus.subscribe('EnemyKilled', (ev) => {
      const e = this.makeEntry(LogKind.Kill, ev.killer, ev.enemy, 0.0);
      e.text = `EnemyKilled: ${this.label(ev.enemy)} (quota count ${this.enemiesKilled})`;
      this.log.add(e);
    });
    bus.subscribe('EnrageTick', (ev) => {
      const e = this.makeEntry(LogKind.Enrage, kNoUnit, kNoUnit, ev.damageBonus);
      e.text = `Enrage step ${ev.step}: enemy damage +${fmtF(ev.damageBonus * 100.0, 0)}%`;
      this.log.add(e);
    });

    // Summary counters and lifesteal.
    bus.subscribe('DamageDealt', (ev) => {
      const src = this.getUnit(ev.source);
      const tgt = this.getUnit(ev.target);
      if (src) src.damageDone += ev.amount;
      if (tgt) {
        tgt.damageTaken += ev.amount;
        if (ev.source >= 0) {
          while (tgt.damageFrom.length <= ev.source) tgt.damageFrom.push(0.0);
          tgt.damageFrom[ev.source] += ev.amount;
        }
      }
      const steal = src ? src.lifesteal + src.rageLifesteal + (!src.enemy && !src.summon ? this.buffFx.lifesteal : 0.0) : 0.0;
      if (src && src.alive && steal > 0.0) {
        this.applyHeal(src.id, src.id, ev.amount * steal, 'lifesteal');
      }
    });
    bus.subscribe('HealApplied', (ev) => {
      const src = this.getUnit(ev.source);
      if (src) src.healDone += ev.effectiveAmount;
    });
  }

  private countAliveEnemies(): number {
    let n = 0;
    for (const u of this.units) if (u.enemy && u.alive) ++n;
    return n;
  }

  // ------------------------------------------------------------------ death, end, enrage
  /** Quiet end of a summon. Spirits never raise UnitDied / EnemyKilled. */
  private retireSummon(s: Unit, how: string): void {
    if (!s.alive) return;
    if (this.cardsOn && how === 'fades away' && s.greater) this.cardSpiritBurst(s);
    s.alive = false;
    s.removed = true;
    s.hp = 0.0;
    s.target = kNoUnit;
    this.note(`${this.label(s)} ${how}`);
  }
  private retireSpiritsOf(ownerId: UnitId, how: string): void {
    for (const u of this.units) if (u.summon && u.alive && u.owner === ownerId) this.retireSummon(u, how);
  }

  /** Debug: kills a unit outright (the tuning menu's Kill all enemies); no source, so no damage pipeline. */
  debugKill(id: UnitId): void {
    const u = this.getUnit(id);
    if (u && u.alive) this.kill(u, kNoUnit);
  }

  private kill(victim: Unit, killer: UnitId): void {
    if (!victim.enemy) for (const e of this.units) if (e.ghostFrom === victim.id) e.ghostFrom = kNoUnit;   // Ghost: nobody to return to
    if (victim.summon) { this.retireSummon(victim, 'is destroyed'); return; }
    victim.alive = false;
    victim.hp = 0.0;
    this.sigilOnKill(victim, killer);
    if (victim.enemy && this.buffFx.killHeal > 0.0) for (const a of this.units) if (!a.enemy && !a.summon && !a.removed && a.alive) this.restore(a, this.buffFx.killHeal * this.maxHp(victim), 'blessing');
    victim.castKind = CastKind.None;
    victim.target = kNoUnit;
    if (!victim.enemy) this.retireSpiritsOf(victim.id, 'vanishes (its Summoner died)');
    if (victim.boss) for (const o of this.units) if (o.enemy && o.alive && o.callerId === victim.id) this.kill(o, kNoUnit);   // the called goblins break with their Champion
    const k = this.getUnit(killer);
    if (k) ++k.kills;
    if (victim.enemy) ++this.enemiesKilled;
    if (!victim.enemy && !victim.summon && !this.firstDeath.valid) {
      const fd = this.firstDeath;
      fd.valid = true;
      fd.victim = victim.id;
      fd.killer = killer;
      fd.time = this.time;
      let best = -1.0;
      for (let i = 0; i < victim.damageFrom.length; i++) {
        if (victim.damageFrom[i] > best) {
          best = victim.damageFrom[i];
          fd.topSource = i;
        }
      }
      fd.topAmount = Math.max(0.0, best);
      fd.text = `First to fall: ${this.label(victim)} at ${fmtF(this.time, 2)}s, killed by ${this.getUnit(killer) ? this.label(killer) : 'Embers'}; most damage from ${this.label(fd.topSource)} (${fmtF(fd.topAmount, 1)})`;
    }
    this.bus.raise('UnitDied', { unit: victim.id, killer, wasEnemy: victim.enemy });
    if (victim.enemy) this.bus.raise('EnemyKilled', { enemy: victim.id, killer });
    if (this.cardsOn) this.cardOnKill(victim, killer);
  }

  private checkEnd(): void {
    let partyAlive = 0;
    let enemiesAlive = 0;
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.enemy) ++enemiesAlive;
      else if (!u.summon) ++partyAlive;
    }
    if (partyAlive === 0) this.endFight(FightState.Wiped);
    else if (enemiesAlive === 0 && this.waves.length === 0) this.endFight(FightState.Won);
    else if (this.time >= this.cfg.runawayGuardSeconds) this.endFight(FightState.TimedOut);
  }

  private endFight(result: FightState): void {
    this.zones = [];
    this.state = result;
    for (const u of this.units) {
      if (u.summon && u.alive && !(result === FightState.Won && this.cfg.greaterSpiritPersists && u.greater && !u.weapon)) { u.alive = false; u.removed = true; }   // a greater spirit waits for the next fight
    }
    for (const p of this.projectiles) {   // the killing blow's step can leave bolts already aimed at the dead
      const src = this.getUnit(p.source);
      if (src && !this.getUnit(p.target)?.alive) ++src.lostBolts;
    }
    this.projectiles = [];
    this.fields = [];
    this.delayed = [];
    for (const u of this.units) if (!u.enemy) { u.mercyShield = u.mercyLeft = 0.0; u.ess.ward = 0.0; }   // Mercy shields end with the fight (no soak carried into the next room, nothing left to show)
    for (const [caster, seq] of this.execSeqs) if (!seq.cancelled) this.bus.raise('ExecuteFx', { caster, phase: 'end', combo: false, index: 0, target: kNoUnit, plan: [], cancelled: true, duration: 0 });
    this.execSeqs.clear();
    if (result === FightState.TimedOut) this.note('Fight hit the runaway guard (no one can win): TIMEOUT');
    this.bus.raise('FightEnded', { fightIndex: this.fightIndex, partyWon: result === FightState.Won });
    if (result === FightState.Wiped && this.firstDeath.valid) this.note(this.firstDeath.text);
  }

  private reviveDeadParty(why: string, fraction?: number): number {
    let n = 0;
    for (const u of this.units) {
      if (u.enemy || u.summon || u.alive) continue;
      u.alive = true;
      u.hp = fraction === undefined ? 1.0 : Math.max(1.0, fraction * this.maxHp(u));
      ++n;
      this.note(`${why}: ${this.label(u)} back at ${fraction === undefined ? '1 HP' : `${Math.round(fraction * 100)}% health`}`);
    }
    return n;
  }

  private spawnDueWaves(): void {
    for (let i = 0; i < this.waves.length;) {
      if (this.time + 1e-9 >= this.waves[i].atSeconds) {
        const w = this.waves[i];
        this.waves.splice(i, 1);
        this.note(`Reinforcement wave arrives (${w.enemies.length} enemies)`);
        for (const n of w.enemies) {
          const id = this.addEnemy(n, w.floorNumber, true);
          if (id === kNoUnit) this.note(`WARNING: unknown enemy '${n}' in a reinforcement wave was skipped`);
          else if (w.extra) this.getUnit(id)!.wagerExtra = true;
        }
      } else {
        ++i;
      }
    }
  }

  private updateEnrage(): void {
    if (this.tick < this.enrageStartTick) return;
    const step = idiv(this.tick - this.enrageStartTick, this.enrageStepTicks) + 1;
    if (step <= this.enrageStep) return;
    this.enrageStep = step;
    const bonus = step * this.cfg.enrageBonusPerStep;
    for (const u of this.units) {
      if (!u.enemy || !u.alive) continue;
      u.stats.removeBySource(ModSource.Enrage);
      u.stats.addModifier(StatId.Damage, ModKind.Percent, bonus, ModSource.Enrage);
    }
    this.bus.raise('EnrageTick', { step, damageBonus: bonus });
  }

  private tickTimers(u: Unit): void {
    const dt = this.cfg.dt;
    u.stats.tick(dt);
    if (u.sigils.length > 0 || u.sg.wounds.length > 0) this.sigilTick(u, dt);
    if (!u.alive) return;
    if (u.shieldLeft > 0.0) u.shieldLeft = Math.max(0.0, u.shieldLeft - dt);
    if (this.terrain.size > 0 && !u.objective && this.terrainUnder(u) === Terrain.Embers) this.cardRaw(kNoUnit, u, kPlacement.emberDamagePerSecond * this.maxHp(u) * dt);   // Embers burn whoever stands on them
    // Stun, slow and hide come from kits, passives and Sigils as well as Essences, so they count down whether or not the party owns an Essence.
    if (u.stunLeft > 0.0) u.stunLeft = Math.max(0.0, u.stunLeft - dt);
    if (u.slowLeft > 0.0) u.slowLeft = Math.max(0.0, u.slowLeft - dt);
    if (u.hideLeft > 0.0) {
      u.hideLeft = Math.max(0.0, u.hideLeft - dt);
      if (u.hideLeft <= 0.0) this.ghostReturn(u);
    }
    if (u.shockLeft > 0.0) { u.shockLeft = Math.max(0.0, u.shockLeft - dt); if (u.shockLeft <= 0.0) { u.shockAmt = 0.0; u.shockSrc = kNoUnit; } }
    if (u.parryLeft > 0.0) u.parryLeft = Math.max(0.0, u.parryLeft - dt);
    if (this.cardsOn) this.tickCards(u, dt);
    if (u.mercyLeft > 0.0) {
      u.mercyLeft -= dt;
      if (u.mercyLeft <= 0.0) {
        if (this.cardsOn && u.mercyShield > 0.0) this.cardMercyExpire(u);
        u.mercyShield = u.mercyLeft = 0.0;
        u.ess.remedyOwner = kNoUnit;
      }
    }
    if (u.dmgReductionLeft > 0.0) {
      u.dmgReductionLeft -= dt;
      if (u.dmgReductionLeft <= 0.0) u.dmgReduction = 0.0;
    }
    if (u.hasteLeft > 0.0) { u.hasteLeft -= dt; if (u.hasteLeft <= 0.0) u.hasteAmt = 0.0; }
    if (u.ess.silenceLeft > 0.0) u.ess.silenceLeft = Math.max(0.0, u.ess.silenceLeft - dt);   // Silencing Shot, Shield Breaker: ends on time with Essences off too
    if (u.defianceLeft > 0.0) u.defianceLeft = Math.max(0.0, u.defianceLeft - dt);
    if (u.counterLeft > 0.0) u.counterLeft = Math.max(0.0, u.counterLeft - dt);
    if (u.empowerLeft > 0.0) u.empowerLeft = Math.max(0.0, u.empowerLeft - dt);
    if (u.duelLeft > 0.0) u.duelLeft = Math.max(0.0, u.duelLeft - dt);
    if (u.ess.markLeft > 0.0) { u.ess.markLeft -= dt; if (u.ess.markLeft <= 0.0) { u.ess.markLeft = 0.0; u.ess.markAmt = 0.0; } }   // Marked Prey, Hunter's Mark: ends on time with Essences off too
    if (u.rageLifestealLeft > 0.0) {
      u.rageLifestealLeft -= dt;
      if (u.rageLifestealLeft <= 0.0) u.rageLifesteal = 0.0;
    }
    if (u.passiveId !== '' && u.alive && !u.summon) this.updateLowHealthPassive(u, dt);
    if (u.passives.length > 0 && u.alive && !u.summon && this.state === FightState.Running) this.tickPassives(u, dt);
    const regen = u.stats.get(StatId.HealthRegen);
    if (regen > 0.0) this.restore(u, regen * dt, 'regen');
    if (this.potions > 0 && !u.enemy && !u.summon && !u.removed && u.alive && this.state === FightState.Running && u.hp < this.potionBelow * this.maxHp(u)) {
      const heal = Math.min(this.potionHeal * this.maxHp(u), this.maxHp(u) - u.hp);
      --this.potions;
      ++this.potionsUsed;
      u.hp += heal;
      this.bus.raise('HealApplied', { source: kNoUnit, target: u.id, effectiveAmount: heal, kind: 'potion' });
      this.lifeward(u, heal);
      this.note(`A potion steadies ${u.name}`);
    }
    if (this.buffFx.regen > 0.0 && !u.enemy && !u.summon && u.alive) this.restore(u, this.buffFx.regen * this.maxHp(u) * dt, 'blessing');
    const interval = 1.0 / this.speedOf(u);
    // The timer may hold up to one tick beyond the interval so the remainder of a shot is carried; no burst.
    u.attackTimer = Math.min(u.attackTimer + dt, interval + dt);
    const cdr = 1.0 + u.stats.get(StatId.CooldownReduction) + (!u.enemy ? this.buffFx.cooldown : 0.0) + (this.cardsOn && !u.enemy && this.partyCards.has('overtime') ? N.overtimeCdr * this.partyRk('overtime') : 0.0);
    if (u.abilityId !== '') {
      const cd = this.cooldownOf(u.abilityId, u);
      const storm = this.cardsOn && u.cards.has('st_storm_front') && this.shockedCount() >= ADVE.stormFrontCount ? ADVE.stormFront * this.rk(u, 'st_storm_front') : 0.0;   // Storm Front
      if (u.ess.silenceLeft > 0.0) u.abilityTimer = Math.min(u.abilityTimer, Math.max(0.0, cd - dt));   // Silencing Shot: the ability waits
      else u.abilityTimer = Math.min(u.abilityTimer + dt * (cdr + storm), cd);
    }
    for (const x of u.extraAbilities) {
      const cd = this.cooldownOf(x.id);
      if (u.ess.silenceLeft <= 0.0) x.timer = Math.min(x.timer + dt * cdr, cd);
    }
    if (u.summon && !u.weapon) {
      u.lifeLeft -= dt;
      if (u.lifeLeft <= 0.0) this.retireSummon(u, 'fades away');
    }
  }


  // ------------------------------------------------------------------ roguelite cards (branch roguelite-cards)
  /** Gives a hero its cards (ids from cards.ts); an empty list clears them. Call again whenever a card is taken or a fight is built. */
  setCards(id: UnitId, ids: readonly string[], ranks?: ReadonlyMap<string, number>): void {
    const u = this.getUnit(id);
    if (!u) return;
    u.cards = new Set(ids);
    u.cardRanks = new Map(ranks ?? []);
    this.refreshCards();
  }
  /** Rank 1..3 of a card on a hero (Rank III, full power, when none is recorded). */
  private rankOf(u: Unit | undefined, id: string): number { return u?.cardRanks.get(id) ?? 3; }
  /** The share of full power a card has at its rank: 50% / 75% / 100%. */
  private rk(u: Unit | undefined, id: string): number { return cardRankFactor(this.rankOf(u, id)); }
  private partyRk(id: string): number { return cardRankFactor(this.partyRanks.get(id) ?? 3); }
  /** The best rank factor among the heroes holding a card (0 when none does): for cards that act through another hero's skill. */
  private bestRk(id: string): number { let b = 0; for (const o of this.units) if (!o.enemy && o.cards.has(id)) b = Math.max(b, this.rk(o, id)); return b; }
  /** Party-wide cards (owner '*'): the gauge ones change the Miracle Gauge's numbers right away. */
  setPartyCards(ids: readonly string[], ranks?: ReadonlyMap<string, number>): void {
    this.partyCards = new Set(ids);
    this.partyRanks = new Map(ranks ?? []);
    this.refreshCards();
    const g = this.gauge.mutableConfig(), base = this.cfg.miracle;
    const fill = this.partyCards.has('gauge_surge') ? 1.0 + N.surgeGauge * this.partyRk('gauge_surge') : 1.0;
    const cheap = this.partyCards.has('fortunes_edge') ? 1.0 - N.edgeDiscount * this.partyRk('fortunes_edge') : 1.0;
    g.fillPerHit = base.fillPerHit * fill;
    g.fillPerHeal = base.fillPerHeal * fill;
    g.costMult = base.costMult * cheap;
  }
  private refreshCards(): void { this.cardsOn = this.partyCards.size > 0 || this.units.some((u) => u.cards.size > 0); }
  /** A new floor: once-per-floor card saves are ready again. */
  cardNewFloor(): void { for (const u of this.units) u.floorSaveUsed = false; }
  /** A room was won: Second Wind. */
  cardRoomWon(): void {
    if (!this.partyCards.has('second_wind')) return;
    for (const u of this.units) if (!u.enemy && !u.summon && u.alive) u.hp = Math.min(this.maxHp(u), u.hp + N.windHeal * this.partyRk('second_wind') * this.maxHp(u));
  }
  private later(seconds: number, run: () => void): void { this.delayed.push({ at: this.time + seconds, run }); }
  /** An area ability's base radius: hex mode, a whole number of hexes (a hair over that many spacings, exact for units on hex centres); the old mode, the effect row's Duration column else areaRadius. */
  private baseRadius(abilityId: string, eff?: { Duration: number }): number {
    if (this.cfg.hexMovement) return this.hexRadiusOf(abilityId, 0);
    return eff && eff.Duration > 0 ? eff.Duration : this.cfg.areaRadius;
  }
  private hexRadiusOf(abilityId: string, extraHexes: number): number {
    const n = Math.max(1, Math.round(this.cfg.abilityHexRadius.get(abilityId) ?? kDefaultAbilityHexRadius[abilityId] ?? 1));
    return (n + extraHexes) * kHexSpacing * 1.001;
  }
  /** The radius with a card's widening multiplier applied. A multiplier is a fraction of a hex ring, so in hex mode any widening (above 1) adds one whole hex of radius instead (a x1.3 or x1.5 on one hex would otherwise reach no new hexes). */
  private scaledRadius(abilityId: string, eff: { Duration: number } | undefined, mult: number): number {
    if (this.cfg.hexMovement) return this.hexRadiusOf(abilityId, mult > 1.0 + 1e-9 ? 1 : 0);
    return this.baseRadius(abilityId, eff) * mult;
  }
  private areaMult(u: Unit, abilityId: string): number {
    if (!this.cardsOn) return 1.0;
    if (abilityId === 'ArcaneBloom' && u.cards.has('wide_bloom')) return 1.0 + (N.wideRadius - 1.0) * this.rk(u, 'wide_bloom');
    if (abilityId === 'Cleave' && u.cards.has('steel_storm')) return 1.0 + (N.steelStormRadius - 1.0) * this.rk(u, 'steel_storm');
    return 1.0;
  }
  private othersNear(from: Unit, skip: UnitId[], reach: number): Unit[] {
    return this.units.filter((f) => f.enemy && f.alive && !f.removed && !skip.includes(f.id) && dist(from, f) <= reach)
      .sort((a, b) => dist(from, a) - dist(from, b) || a.id - b.id);
  }
  // ---- advanced-class Essences (Dec 16; numbers in ADVE, cards.ts)
  /** The value of a by-rank list Essence on `u`. */
  private advList(u: Unit, id: string, list: readonly number[]): number { return list[Math.min(3, Math.max(1, this.rankOf(u, id))) - 1]; }
  /** A base number an Essence replaces: the Essence's value at its rank when `u` holds it, else `base`. */
  private advNum(u: Unit, id: string, list: readonly number[], base: number): number { return u.cards.has(id) ? this.advList(u, id, list) : base; }
  private shockedCount(): number { let n = 0; for (const o of this.units) if (o.enemy && o.alive && !o.removed && o.shockLeft > 0.0) ++n; return n; }
  /** Shock from `src` (a Stormcaller) on `tgt`; Deep Shock makes it stronger. */
  private applyShock(src: Unit, tgt: Unit): void {
    tgt.shockLeft = Math.max(tgt.shockLeft, ADV.shockSeconds);
    tgt.shockAmt = Math.max(tgt.shockAmt, this.cardsOn ? this.advNum(src, 'st_deep_shock', ADVE.deepShock, ADV.shockBonus) : ADV.shockBonus);
    tgt.shockSrc = src.id;
  }
  /** Live Wire: a Shocked enemy died, so the nearest enemy within reach is Shocked and hurt. Second Arrow: an Aimed Shot kill. */
  private advOnKill(victim: Unit, killer: Unit | undefined): void {
    if (!victim.enemy) return;
    if (killer && !killer.enemy && killer.cards.has('sh_second_arrow') && this.damageAbility === 'AimedShot' && this.blowVictim === victim.id) this.nearer(killer, this.advList(killer, 'sh_second_arrow', ADVE.secondArrow));
    const s = victim.shockLeft > 0.0 ? this.getUnit(victim.shockSrc) : undefined;
    if (!s || !s.alive || !s.cards.has('st_live_wire')) return;
    victim.shockLeft = 0.0;   // one wire per death
    const near = this.closestOf(victim, this.foes(s).filter((f) => f.id !== victim.id && f.alive && !f.removed && hypot(f.x - victim.x, f.y - victim.y) <= ADVE.liveWireHexes * kHexSpacing * 1.001));
    if (!near) return;
    const was = this.damageAbility;
    this.damageAbility = 'LiveWire';
    this.dealDamage(s.id, near.id, ADVE.liveWire * this.rk(s, 'st_live_wire'), DamageTag.Ability | DamageTag.Card);
    this.damageAbility = was;
    if (near.alive) this.applyShock(s, near);
  }
  /** Counter and Unbroken: the Duelist `d` just parried a hit from `attacker`. */
  private parryEssences(d: Unit, attacker: Unit): number {
    let heal = 0.0;
    if (d.cards.has('du_unbroken') && this.time < d.ess.challengeUntil) { const c = this.getUnit(d.ess.challengeId); if (c && c.alive) heal = ADVE.unbroken * this.rk(d, 'du_unbroken') * this.maxHp(d); }
    if (d.cards.has('du_counter') && attacker.alive) {
      const was = this.damageAbility, ign = this.ignoreDefense;
      this.damageAbility = 'Counter';
      this.ignoreDefense = false;
      this.dealDamage(d.id, attacker.id, ADVE.counter * this.rk(d, 'du_counter'), DamageTag.Ability | DamageTag.Card);
      this.damageAbility = was;
      this.ignoreDefense = ign;
    }
    return heal;
  }
  private cardStun(t: Unit, seconds: number): void {
    t.stunLeft = Math.max(t.stunLeft, t.boss ? seconds * 0.5 : seconds);
    this.interrupt(t);
    t.rushLeft = 0.0;
  }
  /** Damage that ignores defense and raises no events (poison, shockwaves, shield blasts). */
  private cardRaw(srcId: UnitId, tgt: Unit, amount: number): void {
    if (!tgt.alive || amount <= 0.0 || tgt.shieldLeft > 0.0 || tgt.lastStandLeft > 0.0 || tgt.defianceLeft > 0.0) return;
    let applied = Math.min(amount, tgt.hp);
    if (!tgt.enemy && applied >= tgt.hp - 1e-9 && this.defianceCheck(tgt)) applied = Math.max(0.0, tgt.hp - 1.0);   // Death Defiance also saves a hero from poison
    tgt.hp -= applied;
    tgt.damageTaken += applied;
    const s = this.getUnit(srcId);
    if (s) s.damageDone += applied;
    if (applied > 0.0) this.bus.raise('RawDamage', { source: srcId, target: tgt.id, amount: applied });
    if (tgt.hp <= 1e-9) this.kill(tgt, srcId);
  }
  private cardOut(src: Unit, tgt: Unit, dmg: number, tags: number): number {
    if (src.cards.size > 0) {
      if (src.cards.has('glass_cannon')) dmg *= 1.0 + N.glassDamage * this.rk(src, 'glass_cannon');
      if (src.cards.has('coup_de_grace') && this.damageAbility === 'Execute' && tgt.hp / this.maxHp(tgt) < N.coupThreshold) dmg *= 1.0 + (N.coupMult - 1.0) * this.rk(src, 'coup_de_grace');
      if (src.cards.has('pack_hunters') && tgt.packLeft > 0.0) dmg *= 1.0 + N.packBonus * this.rk(src, 'pack_hunters');
    }
    if (!src.enemy && tgt.boss && this.partyCards.has('boss_slayer')) dmg *= 1.0 + N.slayerBonus * this.partyRk('boss_slayer');
    if (tgt.sunderStacks > 0) dmg *= 1.0 + (tgt.sunderStep > 0 ? tgt.sunderStep : N.sunderStep) * tgt.sunderStacks;
    if (tgt.ess.exposeStacks > 0) dmg *= 1.0 + tgt.ess.exposeStep * tgt.ess.exposeStacks;
    return this.essOut(src, tgt, dmg, tags);
  }
  private cardIn(tgt: Unit, dmg: number): number {
    if (tgt.cards.has('glass_cannon')) dmg *= 1.0 + N.glassTaken;
    if (tgt.cards.has('bulwark_stance') && tgt.hp / this.maxHp(tgt) > N.bulwarkAbove) dmg *= 1.0 - N.bulwarkReduction * this.rk(tgt, 'bulwark_stance');
    if (!tgt.enemy && tgt.name === 'Warrior') {   // Spirit Link: a Greater Spirit takes a share of the Warrior's damage
      const link = this.units.find((o) => !o.enemy && !o.summon && o.cards.has('spirit_link'));
      const sp = link ? this.units.find((s) => s.summon && s.alive && s.greater && s.owner === link.id) : undefined;
      if (sp) {
        const share = dmg * N.linkShare * this.rk(link, 'spirit_link');
        dmg -= share;
        sp.hp -= share;
        if (sp.hp <= 1e-9) this.retireSummon(sp, 'is destroyed');
      }
    }
    return this.essIn(tgt, dmg);
  }
  /** A fatal blow on a hero with a last-stand card: true (the blow leaves 1 health). */
  private cardSurvive(tgt: Unit): boolean {
    if (tgt.cards.has('bloodied_banner') && !tgt.lastStandUsed) {
      tgt.lastStandUsed = true;
      tgt.lastStandLeft = N.lastStandSeconds * this.rk(tgt, 'bloodied_banner');
      if (tgt.abilityId !== '' && this.rankOf(tgt, 'bloodied_banner') >= 2) tgt.abilityTimer = this.cooldownOf(tgt.abilityId, tgt);
      return true;
    }
    if (tgt.cards.has('undying_fury') && this.rankOf(tgt, 'undying_fury') >= 3 && !tgt.floorSaveUsed) {
      tgt.floorSaveUsed = true;
      tgt.lastStandLeft = 1.0;
      return true;
    }
    if (!tgt.summon) {   // Saving Grace: once per fight a Healer turns a fall into a heal
      const h = this.units.find((x) => !x.enemy && !x.summon && x.alive && x.cards.has('h_saving_grace') && !x.ess.graceUsed);
      if (h) { h.ess.graceUsed = true; tgt.ess.graceHeal = ESS.graceHeal * this.rk(h, 'h_saving_grace') * this.maxHp(tgt); tgt.ess.graceFrom = h.id; return true; }
    }
    return false;
  }
  private cardSpeed(u: Unit): number {
    let m = 1.0;
    if (u.surgeShots > 0) m *= 1.0 + N.surgeSpeed * this.rk(u, 'mana_surge');
    if (u.gripStacks > 0) m *= 1.0 + N.gripStep * this.rk(u, 'frenzied_grip') * u.gripStacks;
    if (u.slowLeft > 0.0) m *= 1.0 - (u.slowAmt > 0 ? u.slowAmt : N.slowFraction);
    return m * this.essSpeed(u);
  }
  private cardLaunch(u: Unit, targetId: UnitId): void {
    this.essLaunch(u, targetId);
    if (u.cards.has('frenzied_grip')) {
      u.gripStacks = u.gripTarget === targetId ? Math.min(N.gripMax, u.gripStacks + 1) : 0;
      u.gripTarget = targetId;
    }
    if (u.surgeShots > 0) --u.surgeShots;
  }
  private cardAutoHeal(u: Unit, targetId: UnitId): void {
    const t = this.getUnit(targetId);
    if (t && u.cards.has('gentle_hands')) { t.dmgReduction = Math.max(t.dmgReduction, N.gentleReduction * this.rk(u, 'gentle_hands')); t.dmgReductionLeft = Math.max(t.dmgReductionLeft, N.gentleSeconds); }
  }
  private cardOnHit(src: Unit, tgt: Unit, applied: number, tags: number, scale: number): void {
    if (tags & DamageTag.Card) return;
    this.essOnHit(src, tgt, applied, tags, scale);
    const o = src.summon ? this.getUnit(src.owner) : src;
    if (!o || o.enemy || o.cards.size === 0 || !tgt.enemy) return;
    const c = o.cards;
    const extra = (to: Unit, fraction: number): void => { this.dealDamage(src.id, to.id, scale * fraction, tags | DamageTag.Card); };
    if (tags & DamageTag.Auto) {
      if (c.has('shield_bash') && ++o.cardSwings % N.shieldBashEvery === 0 && tgt.alive) this.cardStun(tgt, N.shieldBashSeconds * this.rk(o, 'shield_bash'));
      if (c.has('sundering_blows') && tgt.alive) { tgt.sunderStacks = Math.min(N.sunderMax, tgt.sunderStacks + 1); tgt.sunderLeft = N.sunderSeconds; tgt.sunderStep = N.sunderStep * this.rk(o, 'sundering_blows'); }
      if (c.has('piercing_bolt') || c.has('piercing_spirit_bolt')) { const n = this.othersNear(tgt, [tgt.id], N.pierceReach)[0]; if (n) extra(n, N.pierceFraction * this.rk(o, c.has('piercing_bolt') ? 'piercing_bolt' : 'piercing_spirit_bolt')); }
      if (c.has('chain_lightning') && ++o.cardSwings % N.chainBounceEvery === 0) { for (const n of this.othersNear(tgt, [tgt.id], 400).slice(0, this.rankOf(o, 'chain_lightning'))) extra(n, N.chainBounceFraction * this.rk(o, 'chain_lightning')); }
      if (c.has('searing_chain') && (tags & DamageTag.Smite)) { const n = this.othersNear(tgt, [tgt.id], 400)[0]; if (n) extra(n, 0.5 * this.rk(o, 'searing_chain')); }
      if (c.has('cleaving_swings')) { const n = this.othersNear(tgt, [tgt.id], 200)[0]; if (n) extra(n, N.cleaveFraction * this.rk(o, 'cleaving_swings')); }
      if (c.has('quick_hands') && o.alive && this.rng.chance(N.quickChance * this.rk(o, 'quick_hands'))) o.attackTimer = 1.0 / Math.max(1e-6, this.speedOf(o));
      if (c.has('poisoned_edges') && tgt.alive) {
        tgt.poisonStacks = Math.min(N.poisonMax, tgt.poisonStacks + 1);
        tgt.poisonDps = tgt.poisonStacks * N.poisonFraction * this.rk(o, 'poisoned_edges') * applied;
        tgt.poisonLeft = N.poisonSeconds;
        tgt.poisonSrc = o.id;
      }
    }
  }
  private cardOnKill(victim: Unit, killer: UnitId): void {
    const k = this.getUnit(killer);
    const o = k && k.summon ? this.getUnit(k.owner) : k;
    this.essOnKill(victim, o);
    this.advOnKill(victim, o);
    if (victim.enemy && victim.rushMarkBy !== kNoUnit && this.time <= victim.rushMarkUntil + 1e-9) {   // Chain Rush: the enemy a Bloodrush hit died soon after, by anyone's hand
      const b = this.getUnit(victim.rushMarkBy);
      if (b && b.alive && b.cards.has('chain_rush')) { const cd = this.cooldownOf(b.abilityId, b), left = Math.max(N.chainRushLeft, Math.max(0.0, cd - b.abilityTimer) * (1.0 - this.rk(b, 'chain_rush'))); b.abilityTimer = Math.max(b.abilityTimer, cd - left); }
    }
    if (victim.enemy && o && !o.enemy && o.cards.size > 0) {
      if (o.cards.has('soul_siphon') && o.alive) { const hurt = this.lowestHpAlly(o, true); if (hurt) this.restore(hurt, N.siphonFraction * this.rk(o, 'soul_siphon') * this.maxHp(hurt), 'essence', o.id); }   // the most hurt hero; a plain amount, no Heal Power
      if (o.cards.has('ghost')) {
        for (const e of this.units) if (e.enemy && e.alive && e.target === o.id) e.ghostFrom = o.id;   // they come back when the hide ends
        o.hideLeft = Math.max(o.hideLeft, N.ghostSeconds * this.rk(o, 'ghost'));
      }
      if (o.cards.has('coup_de_grace') && this.damageAbility === 'Execute') o.abilityTimer = this.cooldownOf(o.abilityId, o);
    }
    if (!victim.enemy && !victim.summon) {   // Last Rites: the first hero to fall each floor is raised again
      const pr = this.units.find((x) => !x.enemy && !x.summon && x.alive && x.id !== victim.id && x.cards.has('last_rites') && !x.floorSaveUsed);
      if (pr) { pr.floorSaveUsed = true; this.reviveUnit(victim.id, N.lastRitesHp * this.rk(pr, 'last_rites'), 'Last Rites'); }
    }
  }
  private cardOnCast(u: Unit, id: string): void {
    if (u.enemy || u.summon) return;
    this.essOnCast(u, id);
    const c = u.cards;
    if (id === 'GroupHeal') {
      const eff = this.sortedEffects('GroupHeal')[0];
      const base = (eff ? eff.Value : 1.0) * kHealBase * this.abilityPower('GroupHeal');
      const allies = this.allies(u).filter((a) => !a.summon);
      if (c.has('echoing_chorus')) this.later(N.echoDelay, () => { if (u.alive) for (const a of allies) this.applyHeal(u.id, a.id, base * N.echoFraction * this.rk(u, 'echoing_chorus'), 'essence'); });
      if (c.has('radiant_ward')) for (const a of allies) { const ward = N.wardShield * this.rk(u, 'radiant_ward') * this.maxHp(a); if (ward >= a.mercyShield) a.shieldBy = u.id; a.mercyShield = Math.max(a.mercyShield, ward); a.mercyLeft = N.wardSeconds; a.mercyOwner = u.id; }
      if (c.has('litany')) { const n = allies.filter((a) => a.hp / this.maxHp(a) < 0.5).length; u.abilityTimer += n * N.litanySeconds * this.rk(u, 'litany'); }
      if (c.has('sanctified_steel')) for (const a of allies) if (a.behavior === Behavior.Melee || a.behavior === Behavior.Frontline) a.stats.addModifier(StatId.AttackSpeed, ModKind.Percent, N.steelSpeed * this.rk(u, 'sanctified_steel'), ModSource.Buff, N.steelSeconds);
    } else if (id === 'ArcaneBloom') {
      const eff = this.sortedEffects('ArcaneBloom')[0];
      const p = this.lastGround;
      if (c.has('mana_surge')) u.surgeShots = N.surgeShots;
      if (!p || !eff) return;
      const r = this.scaledRadius('ArcaneBloom', eff, c.has('wide_bloom') ? 1.0 + (N.wideRadius - 1.0) * this.rk(u, 'wide_bloom') : 1.0);
      if (c.has('lingering_bloom')) this.fields.push({ x: p.x, y: p.y, r, left: N.lingerSeconds, acc: 0, src: u.id, scale: eff.Value * this.abilityPower('ArcaneBloom') * N.lingerFraction * this.rk(u, 'lingering_bloom'), heal: false });
      if (c.has('mending_bloom')) this.fields.push({ x: p.x, y: p.y, r, left: N.mendingSeconds, acc: 0, src: u.id, scale: N.mendingFraction * this.rk(u, 'mending_bloom'), heal: true });
      if (c.has('twin_bloom')) {
        const at = { x: p.x, y: p.y };
        this.later(N.twinDelay, () => { if (!u.alive) return; const saved = this.groundPoint; this.groundPoint = at; this.effDamageMult = this.rk(u, 'twin_bloom'); this.applyEffect(u, eff); this.effDamageMult = 1.0; this.groundPoint = saved; });
      }
    }
  }
  // ------------------------------------------------------------------ basic-class Essences (director Dec 12: the draft pool, as written)
  // Every number is in ESS (cards.ts). "Next to" is one hex (adjacent); "n hexes away" counts hex spacings with a little slack for units mid-step.
  private within(a: { x: number; y: number }, b: { x: number; y: number }, hexes: number): boolean { return hypot(a.x - b.x, a.y - b.y) <= (hexes + 0.25) * kHexSpacing; }
  private atLeast(a: Unit, b: Unit, hexes: number): boolean { return dist(a, b) >= (hexes - 0.5) * kHexSpacing; }
  /** Living heroes of a basic class (not summons). */
  private heroesOf(cls: string): Unit[] { return this.units.filter((o) => !o.enemy && !o.summon && o.alive && !o.removed && this.kitKey(o) === cls); }
  private nextToFighter(t: Unit): boolean { return this.heroesOf('BasicFighter').some((f) => this.adjacent(f, t)); }
  private heroesNextTo(u: Unit): number { return this.units.filter((o) => !o.enemy && !o.summon && o.alive && !o.removed && o.id !== u.id && this.adjacent(u, o)).length; }
  /** Value x power of an ability's first effect row of a type (0 when it has none). */
  private rowValue(abilityId: string, type: string): number { const e = this.sortedEffects(abilityId).find((x) => x.Type === type); return e ? e.Value * this.abilityPower(abilityId) : 0.0; }
  private essSlow(t: Unit, amount: number, seconds: number): void {
    if (!t.alive) return;
    const v = Math.min(0.9, Math.max(0.0, amount)) * (t.boss ? 0.5 : 1.0);
    t.slowAmt = t.slowLeft > 0.0 ? Math.max(t.slowAmt, v) : v;
    t.slowLeft = Math.max(t.slowLeft, seconds);
  }
  // ---- Sigils (Phase 8, director Dec 14; data/SigilData.csv) ----
  /** The last blow's damage, for Chain Spark. */
  private lastBlow = 0;
  /** The unit the blow in lastBlow landed on, while that blow is being resolved (a kill by poison or a wound has none). */
  private blowVictim: UnitId = kNoUnit;
  private arcing = false;
  private sig(u: Unit, id: string): SigilFx | undefined { return u.sigils.length > 0 ? u.sigils.find((f) => f.id === id) : undefined; }
  /** Damage a party unit deals: Opening Strike, Last Rally, and Hunter's Mark on the target. */
  private sigilOut(src: Unit, tgt: Unit, tags: number): number {
    let m = tgt.sg.markedBonus > 0.0 ? 1.0 + tgt.sg.markedBonus : 1.0;
    if (src.sigils.length === 0) return m;
    const os = this.sig(src, 'OpeningStrike');
    if (os && !src.sg.openingDone && (tags & (DamageTag.Thorns | DamageTag.Card)) === 0) {   // the hero's own first strike, not thorns or an Essence
      src.sg.openingDone = true;
      m *= 1.0 + os.v;
      if (os.top) src.sg.stunPending = os.v2;
    }
    if (src.sg.rallyLeft > 0.0) m *= 1.0 + src.sg.rallyBonus;
    if (src.sg.vanguardOn) { const vc = this.sig(src, 'VanguardsCall'); if (vc) m *= 1.0 + vc.v; }
    return m;
  }
  /** Vanguard's Call: no living ally (hero or summon) nearer the hero's nearest enemy and within half a hex of the line to it. */
  private vanguardHolds(u: Unit): boolean {
    let foe: Unit | undefined, best = Infinity;
    for (const f of this.units) {
      if (!f.enemy || !f.alive || f.removed) continue;
      const d = hypot(f.x - u.x, f.y - u.y);
      if (d < best) { best = d; foe = f; }
    }
    if (!foe) return false;
    const dx = foe.x - u.x, dy = foe.y - u.y, len2 = dx * dx + dy * dy;
    for (const a of this.units) {
      if (a === u || a.enemy || !a.alive || a.removed) continue;
      if (hypot(foe.x - a.x, foe.y - a.y) >= best) continue;
      const t = len2 > 0.0 ? Math.max(0.0, Math.min(1.0, ((a.x - u.x) * dx + (a.y - u.y) * dy) / len2)) : 0.0;
      if (hypot(a.x - (u.x + t * dx), a.y - (u.y + t * dy)) <= 0.5 * kHexSpacing) return false;
    }
    return true;
  }
  /** Lifeward: health this hero was healed also shields its nearest ally (a bigger shield is kept). */
  private lifeward(t: Unit, healed: number): void {
    const lw = t.sigils.length > 0 && !t.enemy ? this.sig(t, 'Lifeward') : undefined;
    if (!lw || healed <= 0.0) return;
    // Its own shield, not a Priest's: it replaces a smaller shield and takes no owner, so Mercy and Lingering Remedy Essences never see it.
    let near: Unit | undefined, best = Infinity;
    for (const a of this.units) {
      if (a === t || a.enemy || a.summon || !a.alive || a.removed) continue;
      const d = hypot(a.x - t.x, a.y - t.y);
      if (d < best) { best = d; near = a; }
    }
    if (!near) return;
    const size = lw.v * healed;
    if (size <= near.mercyShield) return;   // a bigger shield is kept as it is
    const seconds = lw.v2 * (lw.top ? lw.t : 1.0);
    near.mercyLeft = near.mercyShield > 0.0 ? Math.max(near.mercyLeft, seconds) : seconds;   // a running shield never gets shorter
    near.mercyShield = size;
    near.shieldBy = t.id;
    near.mercyOwner = kNoUnit;
    near.ess.remedyOwner = kNoUnit;
  }
  /** Damage a hero takes: Bulwark Stone (its own and the best adjacent ally's) and Rooted. */
  private sigilIn(tgt: Unit): number {
    let m = 1.0;
    const own = this.sig(tgt, 'BulwarkStone');
    if (own) m *= 1.0 - own.v;
    let ally = 0.0;
    for (const a of this.units) {
      if (a === tgt || a.enemy || a.summon || !a.alive || a.removed || a.sigils.length === 0) continue;
      const b = this.sig(a, 'BulwarkStone');
      if (b && this.adjacent(a, tgt)) ally = Math.max(ally, b.v2 * (b.top ? b.t : 1.0));
    }
    m *= 1.0 - ally;
    return Math.max(0.0, m);
  }
  /** Rooted: defense points once the hero has stood still long enough (capped with the rest of defense). */
  private rootedDefense(u: Unit): number {
    const r = u.sigils.length > 0 ? this.sig(u, 'Rooted') : undefined;
    return r && u.sg.stillFor >= r.v2 ? r.v : 0.0;
  }
  private sigilOnHit(src: Unit, tgt: Unit, tags: number): void {
    if (src.sg.stunPending > 0.0) { if (tgt.alive) this.cardStun(tgt, src.sg.stunPending); src.sg.stunPending = 0.0; }
    if (!tgt.enemy || (tags & (DamageTag.Thorns | DamageTag.Card)) !== 0) return;
    const hm = this.sig(src, 'HuntersMark');
    if (hm && !src.sg.markUsed && tgt.alive) {
      src.sg.markUsed = true;
      src.sg.markTarget = tgt.id;
      tgt.sg.markedBonus = Math.max(tgt.sg.markedBonus, hm.v);
    }
    const se = this.sig(src, 'SeveringEdge');
    if (se && tgt.alive) {
      const hits = (tgt.sg.hitsFrom.get(src.id) ?? 0) + 1;
      tgt.sg.hitsFrom.set(src.id, hits);
      if (hits % Math.max(1, Math.round(se.v2)) === 0) {
        const dps = se.v * this.maxHp(tgt);
        const mine = tgt.sg.wounds.filter((w) => w.src === src.id);
        if (se.top && mine.length < se.t) tgt.sg.wounds.push({ src: src.id, dps, left: se.v3 });
        else if (mine.length > 0) { const w = mine.reduce((a, b) => (a.left <= b.left ? a : b)); w.dps = dps; w.left = se.v3; }
        else tgt.sg.wounds.push({ src: src.id, dps, left: se.v3 });
      }
    }
  }
  private sigilOnKill(victim: Unit, killerId: UnitId): void {
    const k = this.getUnit(killerId);
    if (victim.enemy) {
      victim.sg.wounds = [];
      if (victim.sg.markedBonus > 0.0) {   // Hunter's Mark at rank 10: the mark moves on
        for (const a of this.units) {
          const hm = a.enemy ? undefined : this.sig(a, 'HuntersMark');
          if (hm?.top && a.sg.markTarget === victim.id) { a.sg.markUsed = false; a.sg.markTarget = kNoUnit; }
        }
      }
      const cs = k && !k.enemy ? this.sig(k, 'ChainSpark') : undefined;
      if (cs && !this.arcing && this.blowVictim === victim.id && this.lastBlow > 0.0) {
        this.arcing = true;
        const amount = cs.v * this.lastBlow;
        let from: Unit = victim;
        const hit: UnitId[] = [victim.id];
        for (let j = 0; j < (cs.top ? cs.t : 1); ++j) {
          const next = this.othersNear(from, hit, cs.v2 * kHexSpacing * 1.05)[0];
          if (!next) break;
          hit.push(next.id);
          this.cardRaw(k!.id, next, amount);
          from = next;
        }
        this.arcing = false;
      }
      return;
    }
    if (victim.summon) return;
    for (const a of this.units) {   // Last Rally: an adjacent ally fell
      if (a === victim || a.enemy || a.summon || !a.alive || a.removed) continue;
      const lr = this.sig(a, 'LastRally');
      if (!lr || !this.adjacent(a, victim)) continue;
      a.sg.rallyLeft = lr.v2;
      a.sg.rallyBonus = lr.v;
      if (a.sg.rallyMod !== kInvalidModifier) a.stats.removeModifier(a.sg.rallyMod);   // a second fall refreshes, it does not stack
      a.sg.rallyMod = a.stats.addModifier(StatId.AttackSpeed, ModKind.Percent, lr.v, ModSource.Sigil, lr.v2);
      if (lr.top) this.rawHeal(a, a, lr.v3 * this.maxHp(a));
    }
  }
  private sigilTick(u: Unit, dt: number): void {
    if (u.sg.wounds.length > 0) {
      for (const w of u.sg.wounds) { if (u.alive) this.cardRaw(w.src, u, w.dps * Math.min(dt, w.left)); w.left -= dt; }
      u.sg.wounds = u.sg.wounds.filter((w) => w.left > 1e-9);
    }
    if (!u.alive || u.sigils.length === 0) return;
    const sw = this.sig(u, 'SecondWind');
    if (sw && !u.sg.windUsed && u.hp / this.maxHp(u) <= sw.v3) {
      u.sg.windUsed = true;
      u.sg.regenLeft = sw.v2;
      u.sg.regenPerSec = sw.v * this.maxHp(u) / Math.max(0.1, sw.v2);
      if (sw.top) this.essShield(u, sw.t, sw.t2, u.id);
    }
    if (u.sg.regenLeft > 0.0) { this.rawHeal(u, u, u.sg.regenPerSec * Math.min(dt, u.sg.regenLeft)); u.sg.regenLeft -= dt; }
    const r = this.sig(u, 'Rooted');
    if (r) {
      const moved = Number.isNaN(u.sg.lastX) || Math.abs(u.x - u.sg.lastX) + Math.abs(u.y - u.sg.lastY) > 0.5;
      u.sg.stillFor = moved ? 0.0 : u.sg.stillFor + dt;
      u.sg.lastX = u.x; u.sg.lastY = u.y;
      if (r.top && u.sg.stillFor >= r.v2) u.slowLeft = 0.0;
    }
    if (u.sg.rallyLeft > 0.0) u.sg.rallyLeft = Math.max(0.0, u.sg.rallyLeft - dt);
    const vc = this.sig(u, 'VanguardsCall');
    if (vc) {
      const on = this.vanguardHolds(u);
      if (on !== u.sg.vanguardOn && vc.top) {   // rank 10: attack speed while it holds
        if (u.sg.vanguardMod !== kInvalidModifier) { u.stats.removeModifier(u.sg.vanguardMod); u.sg.vanguardMod = kInvalidModifier; }
        if (on) u.sg.vanguardMod = u.stats.addModifier(StatId.AttackSpeed, ModKind.Percent, vc.v3, ModSource.Sigil, 0.0);
      }
      u.sg.vanguardOn = on;
    }
  }
  /** Health put back outside the heal pipeline: clamped to max health, told only to the meter. */
  private restore(t: Unit, amount: number, kind: HealKind, by: UnitId = kNoUnit): void {
    const before = t.hp;
    t.hp = Math.min(this.maxHp(t), t.hp + amount);
    if (t.hp > before) this.bus.raise('Restored', { source: by, target: t.id, amount: t.hp - before, kind });
  }
  private essShield(t: Unit, fraction: number, seconds: number, by: UnitId): void {
    if (fraction * this.maxHp(t) >= t.mercyShield) t.shieldBy = by;
    t.mercyShield = Math.max(t.mercyShield, fraction * this.maxHp(t));
    t.mercyLeft = Math.max(t.mercyLeft, seconds);
  }
  /** Health added straight to a hero (no Heal Power): a share of max health, lifesteal and the like. */
  private rawHeal(src: Unit, t: Unit, amount: number): void {
    if (!t.alive || amount <= 0.0) return;
    const eff = Math.min(amount, this.maxHp(t) - t.hp);
    if (eff <= 0.0) return;
    t.hp += eff;
    this.bus.raise('HealApplied', { source: src.id, target: t.id, effectiveAmount: eff, kind: 'essence' });
    this.lifeward(t, eff);
  }
  private speedUp(t: Unit, fraction: number, seconds: number): void { t.stats.addModifier(StatId.AttackSpeed, ModKind.Percent, fraction, ModSource.Buff, seconds); }
  /** The hero's own ability comes `seconds` closer (never past ready). */
  private nearer(u: Unit, seconds: number): void { if (u.abilityId !== '') u.abilityTimer = Math.min(this.cooldownOf(u.abilityId, u), u.abilityTimer + seconds); }
  /** Steady Aim is on: no enemy next to the Archer (or Unshaken still holds it). */
  private aimOn(u: Unit): boolean {
    if (!this.foes(u).some((f) => !f.removed && !f.summon && this.adjacent(u, f))) return true;
    return u.cards.has('a_unshaken') && this.time - u.ess.freeAt <= ESS.unshaken * this.rk(u, 'a_unshaken') + 1e-9;
  }
  /** Shield Wall's strength for this Fighter (Phalanx raises it). */
  private wallValue(f: Unit): number { return this.rowValue('ShieldWall', 'ApplyModifier') + (f.cards.has('f_phalanx') ? ESS.phalanxAdd * this.rk(f, 'f_phalanx') : 0.0); }

  /** Outgoing damage from a hero. */
  private essOut(src: Unit, tgt: Unit, dmg: number, tags: number): number {
    if (src.enemy || !tgt.enemy) return dmg;
    const auto = (tags & DamageTag.Auto) !== 0 && (tags & DamageTag.Summon) === 0;
    const ab = this.damageAbility;
    const c = src.cards;
    const R = (id: string): number => this.rk(src, id);
    let m = 1.0;
    if (c.size > 0 && !src.summon) {
      // Healer
      if (auto && (tags & DamageTag.Smite) && c.has('h_stinging_mote')) m *= 1.0 + ESS.moteBonus * R('h_stinging_mote');
      // Caster
      if (auto && c.has('c_focused_spark')) m *= 1.0 + ESS.focusStep * R('c_focused_spark') * src.ess.focusStacks;
      if (auto && c.has('c_far_sight') && this.atLeast(src, tgt, ESS.farHexes)) m *= 1.0 + ESS.farBonus * R('c_far_sight');
      if ((auto || ab === 'ManaBurst') && c.has('c_arcane_distance') && !this.foes(src).some((f) => this.within(src, f, ESS.distanceHexes))) m *= 1.0 + ESS.distanceBonus * R('c_arcane_distance');
      if (ab === 'ManaBurst' && c.has('s_anvil') && this.nextToFighter(tgt)) m *= 1.0 + ESS.anvil * R('s_anvil');
      // Archer
      if (auto && c.has('a_crippling_shot') && tgt.slowLeft > 0.0) m *= 1.0 + ESS.crippleBonus * R('a_crippling_shot');
      if (ab === 'PinningShot' && c.has('a_eagle_eye') && this.atLeast(src, tgt, ESS.eagleHexes)) m *= 1.0 + ESS.eagleBonus * R('a_eagle_eye');
      if (ab === 'PinningShot' && c.has('a_finishing_shot') && tgt.hp / this.maxHp(tgt) < ESS.finishBelow) m *= 1.0 + ESS.finishBonus * R('a_finishing_shot');
      if (auto && c.has('s_covering_fire')) { const on = this.getUnit(tgt.target); if (on && on.alive && !on.enemy && this.kitKey(on) === 'BasicFighter') m *= 1.0 + ESS.coveringFire * R('s_covering_fire'); }
      if (auto && c.has('s_spotter') && tgt.ess.moteLeft > 0.0) m *= 1.0 + ESS.spotter * R('s_spotter');
      if (auto && c.has('s_slowed_prey') && tgt.ess.burstSlowLeft > 0.0 && tgt.slowLeft > 0.0) m *= 1.0 + ESS.slowedPrey * R('s_slowed_prey');
      // Rogue
      if (auto && c.has('r_flanking_cuts') && this.units.some((o) => !o.enemy && !o.summon && o.alive && o.id !== src.id && this.adjacent(o, tgt))) m *= 1.0 + ESS.flankBonus * R('r_flanking_cuts');
      if (auto && c.has('r_opening_cuts') && src.ess.openHits <= this.rankOf(src, 'r_opening_cuts') + 2) m *= 1.0 + ESS.openingBonus;
      if (auto && c.has('s_fortified_flank') && this.nextToFighter(tgt)) m *= 1.0 + ESS.fortifiedFlank * R('s_fortified_flank');
      if (auto && c.has('s_cutthroat') && tgt.ess.burstSlowLeft > 0.0 && tgt.slowLeft > 0.0) m *= 1.0 + ESS.cutthroat * R('s_cutthroat');
      if (ab === 'Backstab') {
        if (c.has('r_long_shadow')) m *= 1.0 + ESS.longShadowBonus * R('r_long_shadow');
        if (c.has('r_coup') && tgt.hp / this.maxHp(tgt) < ESS.coupBelow) m *= 1.0 + ESS.coupBonus * R('r_coup');
        if (c.has('r_killing_spree')) m *= 1.0 + ESS.spreeStep * R('r_killing_spree') * src.ess.spree;
        if (c.has('s_shadow_pin') && tgt.ess.pinLeft > 0.0) m *= 1.0 + ESS.shadowPin * R('s_shadow_pin');
      }
    }
    if (!src.summon) {   // Shoulder to Shoulder: a hero next to a Fighter who has it
      for (const f of this.heroesOf('BasicFighter')) if (f.id !== src.id && f.cards.has('f_shoulder_to_shoulder') && this.adjacent(f, src)) { m *= 1.0 + ESS.shoulderBonus * this.rk(f, 'f_shoulder_to_shoulder'); break; }
    }
    const P = this.partyCards;
    if (P.size > 0) {
      if (P.has('tight_formation') && !src.summon) m *= 1.0 + ESS.tightStep * this.partyRk('tight_formation') * Math.min(ESS.tightMax, this.heroesNextTo(src));
      if (P.has('elite_hunters') && tgt.elite) m *= 1.0 + ESS.eliteHunters * this.partyRk('elite_hunters');
      if (P.has('first_strike') && this.time < ESS.firstStrikeSeconds) m *= 1.0 + ESS.firstStrike * this.partyRk('first_strike');
    }
    return dmg * m;
  }

  /** Damage coming into a hero. */
  private essIn(tgt: Unit, dmg: number): number {
    if (tgt.enemy || tgt.summon) return dmg;
    let together = 0.0, wide = 0.0;
    for (const f of this.heroesOf('BasicFighter')) {
      if (f.id === tgt.id) continue;
      if (f.cards.has('f_brace_together') && f.ess.braceLeft > 0.0 && this.adjacent(f, tgt)) together = Math.max(together, ESS.braceTogether * this.rk(f, 'f_brace_together'));
      if (f.cards.has('f_wide_wall') && !this.adjacent(f, tgt) && this.within(f, tgt, 2)) wide = Math.max(wide, this.wallValue(f) * ESS.wideWallShare * this.rk(f, 'f_wide_wall'));
    }
    let m = (1.0 - together) * (1.0 - wide);
    if (tgt.cards.has('f_hold_the_line') && this.heroesNextTo(tgt) >= ESS.holdAllies) m *= 1.0 - ESS.holdReduction * this.rk(tgt, 'f_hold_the_line');
    if (tgt.ess.slipLeft > 0.0) m *= 1.0 - ESS.slipAway * this.rk(tgt, 'r_slip_away');
    return dmg * m;
  }

  /** A hit by a hero (or its summon) landed on an enemy; cardOnHit has already skipped Card hits. */
  private essOnHit(src: Unit, tgt: Unit, applied: number, tags: number, scale: number): void {
    // Spiked Shield: an enemy that hits a bracing Fighter takes a share of the Fighter's damage back (a Thorns hit, so it never triggers again).
    if (src.enemy && !tgt.enemy && src.alive && !src.removed && tgt.alive && tgt.ess.braceLeft > 0.0 && tgt.cards.has('f_spiked_shield')) {
      this.dealDamage(tgt.id, src.id, ESS.spikeFraction * this.rk(tgt, 'f_spiked_shield'), DamageTag.Thorns | DamageTag.Card);
    }
    if (src.enemy || !tgt.enemy) return;
    const auto = (tags & DamageTag.Auto) !== 0 && (tags & DamageTag.Summon) === 0;
    if (auto && (tags & DamageTag.Smite) && this.kitKey(src) === 'BasicHealer') tgt.ess.moteLeft = ESS.spotterSeconds;   // for the Archer's Spotter
    if (src.summon || src.cards.size === 0) return;
    const o = src, c = o.cards;
    const R = (id: string): number => this.rk(o, id);
    const extra = (to: Unit, fraction: number): void => { this.dealDamage(o.id, to.id, scale * fraction, tags | DamageTag.Card); };
    const every = (id: string, n: number): boolean => { const k = (o.ess.count.get(id) ?? 0) + 1; o.ess.count.set(id, k % n); return k % n === 0; };
    if (c.has('r_near_miss')) tgt.ess.rogueHits.set(o.id, this.time);
    if (auto) {
      // Fighter
      if (c.has('f_pommel_strike') && every('f_pommel_strike', ESS.pommelEvery) && tgt.alive) this.cardStun(tgt, ESS.pommelStun * R('f_pommel_strike'));
      if (c.has('f_sweeping_cut')) { const n = this.foes(o).filter((f) => f.id !== tgt.id && !f.removed && this.adjacent(o, f)).sort((a, b) => dist(o, a) - dist(o, b) || a.id - b.id)[0]; if (n) extra(n, ESS.sweepFraction * R('f_sweeping_cut')); }
      if (c.has('f_exposing_cuts') && tgt.alive) { const e = tgt.ess; e.exposeStacks = Math.min(ESS.exposeMax, e.exposeStacks + 1); e.exposeLeft = ESS.exposeSeconds; e.exposeStep = Math.max(e.exposeStep, ESS.exposeStep * R('f_exposing_cuts')); }
      if (c.has('f_second_breath') && o.ess.braceLeft > 0.0) this.rawHeal(o, o, ESS.breathHeal * R('f_second_breath') * this.maxHp(o));
      // Healer (the mote)
      if (c.has('h_stinging_mote') && (tags & DamageTag.Smite)) this.essSlow(tgt, ESS.moteSlow, ESS.moteSlowSeconds);
      // Caster
      if (c.has('c_forked_spark')) { const n = this.othersNear(tgt, [tgt.id], kHexSpacing * 1.25)[0]; if (n) extra(n, ESS.forkFraction * R('c_forked_spark')); }
      if (c.has('c_static') && tgt.alive) {
        tgt.ess.staticStacks = Math.min(ESS.staticMax, tgt.ess.staticStacks + 1);
        tgt.ess.staticLeft = ESS.staticSeconds;
        this.essSlow(tgt, ESS.staticStep * R('c_static') * tgt.ess.staticStacks, ESS.staticSeconds);
      }
      // Archer
      if (c.has('a_double_nock') && every('a_double_nock', ESS.nockEvery) && tgt.alive) extra(tgt, ESS.nockFraction * R('a_double_nock'));
      if (c.has('a_piercing_arrow')) {
        const behind = pierceVictim(o, tgt, this.foes(o).filter((f) => f.id !== tgt.id && !f.removed), kHexSpacing * 1.5, kHexSpacing);
        if (behind) extra(behind, ESS.pierceFraction * R('a_piercing_arrow'));
      }
      if (c.has('a_marked_prey') && tgt.alive) { tgt.ess.markAmt = Math.max(tgt.ess.markLeft > 0.0 ? tgt.ess.markAmt : 0.0, ESS.markBonus * R('a_marked_prey')); tgt.ess.markLeft = ESS.markSeconds; }
      if (c.has('a_crippling_shot')) this.essSlow(tgt, ESS.crippleSlow, ESS.crippleSeconds);
      // Rogue
      if (c.has('r_envenomed') && tgt.alive) {
        const e = tgt.ess;
        e.venomStacks = Math.min(ESS.envenomMax, e.venomStacks + 1);
        e.venomDps = e.venomStacks * ESS.envenomFraction * R('r_envenomed') * applied;
        e.venomLeft = ESS.envenomSeconds;
        e.venomSrc = o.id;
      }
      if (c.has('r_flurry') && every('r_flurry', ESS.flurryEvery) && tgt.alive) extra(tgt, ESS.flurryFraction * R('r_flurry'));
      if (c.has('r_blood_thief')) this.rawHeal(o, o, applied * ESS.bloodThief * R('r_blood_thief'));
    } else if (this.damageAbility === 'Overcharge') {
      if (c.has('c_grounding_charge')) this.essSlow(tgt, ESS.groundSlow, ESS.groundSeconds * R('c_grounding_charge'));
      if (c.has('s_grounded_shield')) for (const f of this.heroesOf('BasicFighter')) if (this.adjacent(f, tgt)) this.essShield(f, ESS.groundedShield * R('s_grounded_shield'), ESS.groundedSeconds, o.id);
    }
  }

  /** An enemy died (`o` is the hero credited, a summon's owner for its kills), or a hero fell. */
  private essOnKill(victim: Unit, o: Unit | undefined): void {
    if (!victim.enemy) {
      if (!victim.summon && this.partyCards.has('rally')) this.essRallied = true;
      return;
    }
    for (const [rid, at] of victim.ess.rogueHits) {   // Near Miss: an enemy the Rogue hit lately died to someone else
      const r = this.getUnit(rid);
      if (r && r.alive && r.id !== o?.id && this.time - at <= ESS.nearMissWindow + 1e-9 && r.cards.has('r_near_miss')) this.nearer(r, ESS.nearMiss * this.rk(r, 'r_near_miss'));
    }
    if (!o || o.enemy || o.cards.size === 0) return;
    const c = o.cards;
    const R = (id: string): number => this.rk(o, id);
    const ab = this.damageAbility;
    if (ab === 'ManaBurst' && c.has('c_cascade')) {
      const at = { x: victim.x, y: victim.y }, value = this.rowValue('ManaBurst', 'Damage') * ESS.cascadeFraction * R('c_cascade');
      this.later(0.0, () => {
        if (!o.alive) return;
        this.damageAbility = 'Cascade';
        for (const f of this.foes(o)) if (!f.removed && f.id !== victim.id && hypot(f.x - at.x, f.y - at.y) <= kHexSpacing * 1.25) this.dealDamage(o.id, f.id, value, DamageTag.Ability | DamageTag.Card);
        this.damageAbility = '';
      });
    }
    if (ab === 'PinningShot' && c.has('a_finishing_shot')) this.nearer(o, ESS.finishCdr);
    if (c.has('r_adrenaline')) this.speedUp(o, ESS.adrenaline * R('r_adrenaline'), ESS.adrenalineSeconds);
    if (c.has('r_slip_away')) o.ess.slipLeft = ESS.slipSeconds;
    if (ab === 'Backstab' && c.has('r_killing_spree')) o.ess.spree = Math.min(ESS.spreeMax, o.ess.spree + 1);
  }

  /** An ability is cast (before its effects land). */
  private essOnCast(u: Unit, id: string): void {
    const c = u.cards;
    const R = (k: string): number => this.rk(u, k);
    if (id === 'ShieldBrace') {
      const row = this.sortedEffects('ShieldBrace')[0];
      u.ess.braceLeft = (row ? row.Duration : 4.0) + (c.has('f_long_brace') ? ESS.longBrace * R('f_long_brace') : 0.0);
      if (c.has('f_unbreakable')) { this.essShield(u, ESS.unbreakableShield * R('f_unbreakable'), u.ess.braceLeft, u.id); u.ess.braceShield = true; }
      if (c.has('f_shield_slam')) {
        const outer = this.damageAbility;
        this.damageAbility = 'ShieldBrace';
        for (const f of this.foes(u).filter((x) => !x.removed && this.adjacent(u, x))) {
          this.dealDamage(u.id, f.id, ESS.slamFraction * R('f_shield_slam'), DamageTag.Ability | DamageTag.Card);
          this.essSlow(f, ESS.slamSlow, ESS.slamSlowSeconds);
        }
        this.damageAbility = outer;
      }
    } else if (id === 'SoothingWave') {
      const heroes = this.allies(u);
      if (c.has('h_calming_tide')) for (const f of this.foes(u)) if (!f.removed && heroes.some((h) => this.adjacent(h, f))) this.essSlow(f, ESS.calmingSlow * R('h_calming_tide'), ESS.calmingSeconds);
      if (c.has('h_second_tide')) {
        const base = this.rowValue('SoothingWave', 'Heal') * kHealBase * ESS.tideFraction * R('h_second_tide');
        this.later(ESS.tideDelay, () => { if (u.alive) for (const a of this.allies(u)) this.applyHeal(u.id, a.id, base, 'essence'); });
      }
      if (c.has('h_tidal_surge')) for (const a of heroes) this.speedUp(a, ESS.tidalSpeed * R('h_tidal_surge'), ESS.tidalSeconds);
      if (c.has('s_mana_tide')) for (const k of this.heroesOf('BasicCaster')) this.nearer(k, ESS.manaTide * R('s_mana_tide'));
    } else if (id === 'ManaBurst') {
      this.essCentre = undefined;
      if (c.has('c_spellweave')) u.ess.weaveLeft = this.rankOf(u, 'c_spellweave') + 1;
    } else if (id === 'PinningShot') {
      this.essPinned = kNoUnit;
    } else if (id === 'Backstab') {
      u.ess.danceNow = u.ess.danceArmed;
      u.ess.danceArmed = false;
    }
  }

  /** An ability's effects have all landed. */
  private essAfterCast(u: Unit, id: string): void {
    if (u.enemy || u.summon || u.cards.size === 0) return;
    const c = u.cards;
    const R = (k: string): number => this.rk(u, k);
    if (id === 'ManaBurst' && this.essCentre) {
      const p = { ...this.essCentre };
      const value = this.rowValue('ManaBurst', 'Damage');
      const row = this.sortedEffects('ManaBurst').find((e) => e.Type === 'Damage');
      const r1 = this.baseRadius('ManaBurst', row), r2 = this.cfg.hexMovement ? this.hexRadiusOf('ManaBurst', 1) : r1 * 2.0;
      const hitAt = (r: number, from = -1.0): Unit[] => this.foes(u).filter((f) => { const d = hypot(f.x - p.x, f.y - p.y); return !f.removed && d <= r && d > from; });
      if (c.has('c_wide_burst')) {
        this.damageAbility = 'ManaBurst';
        for (const f of hitAt(r2, r1)) this.dealDamage(u.id, f.id, value * ESS.wideBurstFraction * R('c_wide_burst'), DamageTag.Ability | DamageTag.Card);
        this.damageAbility = '';
      }
      if (c.has('c_afterburst')) {
        this.later(ESS.afterDelay, () => {
          if (!u.alive) return;
          this.damageAbility = 'ManaBurst';
          for (const f of hitAt(r1)) this.dealDamage(u.id, f.id, value * ESS.afterFraction * R('c_afterburst'), DamageTag.Ability | DamageTag.Card);
          this.damageAbility = '';
        });
      }
      if (c.has('c_mana_rift')) this.fields.push({ x: p.x, y: p.y, r: r1, left: ESS.riftSeconds, acc: 0, src: u.id, scale: value * ESS.riftFraction * R('c_mana_rift'), heal: false, ability: 'ManaRift' });
    } else if (id === 'PinningShot' && c.has('a_volley') && this.essPinned !== kNoUnit) {
      const pinned = this.essPinned;
      const next = this.pinReachFoes(u).filter((f) => f.id !== pinned).sort((a, b) => a.hp - b.hp || a.id - b.id)[0];
      if (next) {
        this.damageAbility = 'Volley';
        this.dealDamage(u.id, next.id, this.rowValue('PinningShot', 'Damage') * ESS.volleyFraction * R('a_volley'), DamageTag.Ability | DamageTag.Card);
        this.damageAbility = '';
      }
    } else if (id === 'Backstab') {
      const t = this.getUnit(u.target);
      const value = this.rowValue('Backstab', 'Damage');
      if (c.has('r_vanish')) u.hideLeft = Math.max(u.hideLeft, ESS.vanish * R('r_vanish'));
      if (t && t.alive && t.enemy && c.has('r_hamstring')) this.essSlow(t, ESS.hamstring * R('r_hamstring'), ESS.hamstringSeconds);
      if (t && t.enemy && c.has('r_twin_shadows')) {
        const n = this.foes(u).filter((f) => f.id !== t.id && !f.removed && hypot(f.x - t.x, f.y - t.y) <= kHexSpacing * 1.25).sort((a, b) => a.hp - b.hp || a.id - b.id)[0];
        if (n) {
          this.damageAbility = 'TwinShadows';
          this.dealDamage(u.id, n.id, value * ESS.twinShadows * R('r_twin_shadows'), DamageTag.Ability | DamageTag.Card);
          this.damageAbility = '';
        }
      }
      if (u.ess.danceNow && c.has('r_shadow_dance')) {   // Shadow Dance: on to a second enemy in reach
        u.ess.danceNow = false;
        const row = this.sortedEffects('Backstab')[0];
        const second = row ? this.leapVictim(u, row, t ? [t.id] : []) : undefined;
        if (second) {
          const near = this.adjacent(u, second);
          const spot = near ? undefined : this.leapSpot(u, second);
          if (spot) {
            this.bus.raise('LeapFx', { caster: u.id, fromX: u.x, fromY: u.y, x: spot.x, y: spot.y, target: second.id });
            u.x = spot.x; u.y = spot.y; u.hexStepLeft = 0.0; u.hexToX = spot.x; u.hexToY = spot.y;
          }
          if (near || spot) {
            u.target = second.id;
            u.hasGoal = false;
            this.damageAbility = 'ShadowDance';
            this.dealDamage(u.id, second.id, value * ESS.danceFraction * R('r_shadow_dance'), DamageTag.Ability | DamageTag.Card);
            this.damageAbility = '';
          }
        }
      }
    }
  }
  /** Enemies within Pinning Shot's reach (Eagle Eye adds a hex). */
  private pinReachFoes(u: Unit): Unit[] {
    const reach = this.pinReach(u);
    return this.foes(u).filter((f) => !f.removed && dist(u, f) <= reach);
  }
  private pinReach(u: Unit): number {
    const hexReach = this.cfg.hexMovement ? this.cfg.abilityHexReach.get('PinningShot') ?? kDefaultAbilityHexReach.PinningShot : undefined;
    const extra = this.cardsOn && u.cards.has('a_eagle_eye') ? 1 : 0;
    return hexReach !== undefined ? (Math.max(1, Math.round(hexReach)) + extra) * kHexSpacing * 1.001 : this.rangeOf(u) + extra * kHexSpacing;
  }

  /** A roster passive has fired (its effects have landed). */
  private essPassiveFired(u: Unit, id: string): void {
    if (u.cards.size === 0) return;
    if (id === 'Overcharge' && u.cards.has('c_feedback') && u.abilityId === 'ManaBurst') this.nearer(u, ESS.feedback * this.rk(u, 'c_feedback'));
    if (id === 'Momentum' && u.cards.has('r_shadow_dance') && u.abilityId !== '' && u.abilityTimer >= this.cooldownOf(u.abilityId, u)) u.ess.danceArmed = true;   // only when the cooldown cut left Shadowstep ready (Momentum is a 3 s cut since the Dec 17 pacing trial)
  }

  /** An ApplyModifier row's value for one target, changed by Essences (Shield Wall, Steady Aim). */
  private essModValue(u: Unit, eff: AbilityEffectRow, t: Unit, value: number): number {
    if (eff.AbilityId === 'ShieldWall') {
      let v = value + (u.cards.has('f_phalanx') ? ESS.phalanxAdd * this.rk(u, 'f_phalanx') : 0.0);
      if (u.cards.has('f_guardians_oath') && t.hp / this.maxHp(t) < ESS.guardianBelow) v = Math.max(v, eff.Value + ESS.guardianAdd * this.rk(u, 'f_guardians_oath'));
      return v;
    }
    if (eff.AbilityId === 'SteadyAim' && u.cards.has('a_steadier_aim')) return value + ESS.aimAdd * this.rk(u, 'a_steadier_aim');
    return value;
  }
  /** Ability values and durations Essences change (the same for every target of the row). */
  private essEffect(u: Unit, eff: AbilityEffectRow, value: number, duration: number): { value: number; duration: number } {
    const c = u.cards;
    if (c.size === 0) return { value, duration };
    if (eff.AbilityId === 'ShieldBrace' && c.has('f_long_brace')) duration += ESS.longBrace * this.rk(u, 'f_long_brace');
    if (eff.AbilityId === 'Challenge') {   // Duelist
      if (eff.Type === 'ApplyModifier' && c.has('du_called_out')) duration += ADVE.calledOut * this.rk(u, 'du_called_out');
      if (eff.Type === 'ApplyModifier' && eff.Stat === 'Damage' && c.has('du_disarm')) value = -this.advList(u, 'du_disarm', ADVE.disarm);
      const t = this.getUnit(u.target);
      if (eff.Type === 'Damage' && c.has('du_to_the_last') && t && t.hp / this.maxHp(t) > ADVE.toTheLastAbove) value *= 1.0 + ADVE.toTheLast * this.rk(u, 'du_to_the_last');
    }
    if (eff.AbilityId === 'RunDown' && c.has('ra_hail') && eff.Type === 'Damage') value = this.advList(u, 'ra_hail', ADVE.hail);   // Hail of Arrows
    if (eff.AbilityId === 'Overcharge' && eff.Type === 'Damage' && c.has('c_overload') && eff.Value > 0.0) value *= 1.0 + (ESS.overloadAdd * this.rk(u, 'c_overload')) / eff.Value;
    if (eff.AbilityId === 'LingeringRemedy' && eff.Type === 'Shield') {
      if (c.has('h_thick_remedy')) value += ESS.thickAdd * this.rk(u, 'h_thick_remedy');
      if (c.has('h_long_remedy')) duration += ESS.longRemedy * this.rk(u, 'h_long_remedy');
    }
    if (eff.Type === 'Slow' && eff.AbilityId === 'ManaBurst' && c.has('c_binding_burst')) { value = eff.Value + ESS.bindAdd * this.rk(u, 'c_binding_burst'); duration = ESS.bindSeconds; }
    if (eff.Type === 'Slow' && eff.AbilityId === 'PinningShot' && c.has('a_deep_pin')) duration += ESS.deepPin * this.rk(u, 'a_deep_pin');
    return { value, duration };
  }

  /** Mend's heal on its target, before Heal Power (Steady Hands, Close Care). */
  private essMendBase(u: Unit, t: Unit, base: number): number {
    if (u.cards.size === 0) return base;
    if (u.cards.has('h_steady_hands') && t.hp / this.maxHp(t) < ESS.steadyBelow) base *= 1.0 + ESS.steadyBonus * this.rk(u, 'h_steady_hands');
    if (u.cards.has('h_close_care') && t.id !== u.id && this.adjacent(u, t)) base *= 1.0 + ESS.closeCare * this.rk(u, 'h_close_care');
    return base;
  }
  /** After Mend healed `t` for `base` (before Heal Power): Splash Mend, Renewal, Remedy Touch. */
  private essAfterMend(u: Unit, t: Unit, base: number): void {
    const c = u.cards;
    if (c.size === 0) return;
    if (c.has('h_splash_mend')) {
      let best: Unit | undefined;
      for (const a of this.allies(u)) if (a.id !== t.id && this.adjacent(a, t) && a.hp < this.maxHp(a) - 1e-9 && (!best || a.hp / this.maxHp(a) < best.hp / this.maxHp(best))) best = a;
      if (best) this.applyHeal(u.id, best.id, base * ESS.splashFraction * this.rk(u, 'h_splash_mend'), 'essence');
    }
    if (c.has('h_renewal')) { t.ess.hotLeft = ESS.renewalSeconds; t.ess.hotPerSec = (base * ESS.renewalFraction * this.rk(u, 'h_renewal')) / ESS.renewalSeconds; t.ess.hotSrc = u.id; t.ess.hotAcc = 0.0; }
    if (c.has('h_remedy_touch') && this.time - t.ess.touchAt >= ESS.touchEvery - 1e-9) {
      t.ess.touchAt = this.time;
      this.essShield(t, ESS.touchShield * this.rk(u, 'h_remedy_touch'), ESS.touchSeconds, u.id);
      t.ess.remedyOwner = u.id;
      t.ess.remedySize = t.mercyShield;
    }
  }

  /** A Lingering Remedy shield on `t` was used up by a hit from `src` (Backlash). */
  private essShieldBroke(t: Unit, src: Unit): void {
    const h = this.getUnit(t.ess.remedyOwner);
    const size = t.ess.remedySize;
    t.ess.remedyOwner = kNoUnit;
    t.ess.remedySize = 0.0;
    if (h && h.alive && src.enemy && src.alive && h.cards.has('h_backlash')) this.cardRaw(h.id, src, size * ESS.backlashFraction * this.rk(h, 'h_backlash'));
  }

  /** Light Feet: the Archer hops one hex away from an enemy that reached her. */
  private essHop(u: Unit): void {
    if (!this.cfg.hexMovement || u.castKind === CastKind.Ability || u.stunLeft > 0.0) return;
    const foes = this.foes(u).filter((f) => !f.removed && !f.summon);
    const close = foes.filter((f) => this.adjacent(u, f));
    if (close.length === 0) return;
    const taken = this.hexTaken(u), room = this.hexRoom();
    let best: { x: number; y: number } | undefined, score = -Infinity;
    for (const h of hexNeighbours(worldToHex(u.x, u.y))) {
      const k = hexKey(h);
      if (!room.has(k) || taken.has(k)) continue;
      const p = hexCenter(h);
      if (foes.some((f) => hypot(f.x - p.x, f.y - p.y) <= kHexSpacing * 1.25)) continue;
      const s = Math.min(...close.map((f) => hypot(f.x - p.x, f.y - p.y)));
      if (s > score + 1e-9) { score = s; best = p; }
    }
    if (!best) return;
    this.bus.raise('LeapFx', { caster: u.id, fromX: u.x, fromY: u.y, x: best.x, y: best.y, target: kNoUnit });
    u.x = best.x; u.y = best.y; u.hexStepLeft = 0.0; u.hexToX = best.x; u.hexToY = best.y; u.hasGoal = false;
    u.ess.hopCd = ESS.lightFeet[this.rankOf(u, 'a_light_feet') - 1] ?? ESS.lightFeet[2];
    this.note(`${this.label(u)} Light Feet: steps away`);
  }

  /** Per-tick Essence timers on every unit. */
  private essTick(u: Unit, dt: number): void {
    const e = u.ess;
    if (e.moteLeft > 0.0) e.moteLeft = Math.max(0.0, e.moteLeft - dt);
    if (e.burstSlowLeft > 0.0) e.burstSlowLeft = Math.max(0.0, e.burstSlowLeft - dt);
    if (e.pinLeft > 0.0) e.pinLeft = Math.max(0.0, e.pinLeft - dt);
    if (e.staticLeft > 0.0) { e.staticLeft -= dt; if (e.staticLeft <= 0.0) { e.staticLeft = 0.0; e.staticStacks = 0; } }
    if (e.slipLeft > 0.0) e.slipLeft = Math.max(0.0, e.slipLeft - dt);
    if (e.hopCd > 0.0) e.hopCd = Math.max(0.0, e.hopCd - dt);
    if (e.hotLeft > 0.0) {   // Renewal: the heal over time lands once a second
      const step = Math.min(dt, e.hotLeft);
      e.hotLeft -= step;
      e.hotAcc += step;
      if (e.hotAcc >= 1.0 - 1e-9 || e.hotLeft <= 1e-9) { const src = this.getUnit(e.hotSrc); if (src && u.alive) this.applyHeal(src.id, u.id, e.hotPerSec * e.hotAcc, 'essence'); e.hotAcc = 0.0; }
    }
    if (u.enemy || u.summon || !u.alive || u.cards.size === 0) return;
    if (e.braceLeft > 0.0) {
      e.braceLeft -= dt;
      if (e.braceLeft <= 0.0) {
        e.braceLeft = 0.0;
        if (e.braceShield && u.mercyShield > 1e-9 && u.cards.has('f_unbreakable')) this.nearer(u, ESS.unbreakableCdr);   // Unbreakable: the shield held
        e.braceShield = false;
      }
    }
    if (u.cards.has('f_hold_the_line') && this.heroesNextTo(u) >= ESS.holdAllies) {
      e.regenAcc += ESS.holdRegen * this.maxHp(u) * dt;   // the 1% a second is fixed; only the damage cut scales with rank
      if (e.regenAcc >= 1.0) { this.rawHeal(u, u, e.regenAcc); e.regenAcc = 0.0; }
    }
    if (u.cards.has('a_unshaken') && !this.foes(u).some((f) => !f.removed && !f.summon && this.adjacent(u, f))) e.freeAt = this.time;
    if (u.cards.has('a_light_feet') && e.hopCd <= 0.0) this.essHop(u);
  }

  /** Attack speed from Essences (heroes only). */
  private essSpeed(u: Unit): number {
    if (u.enemy || u.summon) return 1.0;
    let m = 1.0;
    const c = u.cards;
    if (c.size > 0) {
      if (c.has('f_measured_pace')) m *= 1.0 + ESS.paceStep * this.rk(u, 'f_measured_pace') * this.heroesNextTo(u);
      if (c.has('c_quick_study')) m *= 1.0 + ESS.quickStudy * this.rk(u, 'c_quick_study');
      if (c.has('a_quick_draw')) m *= 1.0 + ESS.quickDraw * this.rk(u, 'a_quick_draw');
    }
    if (u.mercyShield > 0.0 && this.kitKey(u) === 'BasicRogue') {   // Field Medic: the Rogue under a Lingering Remedy shield
      const h = this.getUnit(u.ess.remedyOwner);
      if (h && h.cards.has('s_field_medic')) m *= 1.0 + ESS.fieldMedic * this.rk(h, 's_field_medic');
    }
    const P = this.partyCards;
    if (P.has('skirmish_line') && this.heroesNextTo(u) === 0) m *= 1.0 + ESS.skirmish * this.partyRk('skirmish_line');
    if (P.has('rally') && this.essRallied) m *= 1.0 + ESS.rally * this.partyRk('rally');
    return m;
  }

  /** At launch of a hero's basic attack: Focused Spark and Opening Cuts track the target; Deadeye counts shots. */
  private essLaunch(u: Unit, targetId: UnitId): void {
    const c = u.cards, e = u.ess;
    if (c.has('c_focused_spark')) { e.focusStacks = e.focusTarget === targetId ? Math.min(ESS.focusMax, e.focusStacks + 1) : 0; e.focusTarget = targetId; }
    if (c.has('r_opening_cuts')) { e.openHits = e.openTarget === targetId ? e.openHits + 1 : 1; e.openTarget = targetId; }
    if (c.has('a_deadeye') && this.aimOn(u)) {
      const k = (e.count.get('a_deadeye') ?? 0) + 1;
      e.count.set('a_deadeye', k % ESS.deadeyeEvery);
      if (k % ESS.deadeyeEvery === 0) e.deadeyeArmed = true;
    }
  }

  /** Execute as a sequence (director Nov 29): the cast lands, then each strike has a start and an impact time; damage is dealt at the impact, never by the view. */
  private startExecute(u: Unit, eff: AbilityEffectRow, value: number): void {
    const prev = this.execSeqs.get(u.id);
    if (prev && !prev.cancelled && prev.endsAt > this.time + 1e-9) {   // never two of one Assassin's sequences at once
      this.later(prev.endsAt - this.time, () => { if (u.alive) this.startExecute(u, eff, value); });
      return;
    }
    const combo = this.cardsOn && u.cards.has('blade_dance');
    const sc = combo ? this.cfg.executeCombo : this.cfg.executeBase;
    const marked = (combo ? this.foes(u).sort((a, b) => a.hp - b.hp || a.id - b.id) : this.effectTargets(u, eff)).slice(0, sc.maxTargets).map((t) => t.id);
    if (marked.length === 0) return;
    if (this.cardsOn && u.cards.has('shadowstep')) this.cardExecute(u, [marked[0]], 0, true);
    const seq = { plan: distributeStrikes(marked, sc.strikes.length), cancelled: false, endsAt: this.time + sc.duration };
    this.execSeqs.set(u.id, seq);
    const fx = (phase: 'start' | 'slash' | 'impact' | 'end', index: number, target: UnitId, cancelled = false): void =>
      this.bus.raise('ExecuteFx', { caster: u.id, phase, combo, index, target, plan: [...seq.plan], cancelled, duration: sc.duration });
    const alive = (id: UnitId): boolean => { const t = this.getUnit(id); return !!t && t.alive && !t.removed; };
    const cancel = (): void => { if (seq.cancelled) return; seq.cancelled = true; fx('end', 0, kNoUnit, true); };
    /** The enemy strike `i` should hit now: its own, else a marked survivor, else the weakest enemy left (and then it gets marked). */
    const validTarget = (i: number): UnitId => {
      if (alive(seq.plan[i])) return seq.plan[i];
      if (!sc.reassign) return kNoUnit;
      const next = seq.plan.find((id) => id !== kNoUnit && alive(id)) ?? this.foes(u).sort((a, b) => a.hp - b.hp || a.id - b.id)[0]?.id ?? kNoUnit;
      return next;
    };
    fx('start', 0, marked[0]);
    sc.strikes.forEach((st, i) => {
      this.later(st.start, () => {
        if (seq.cancelled) return;
        if (!u.alive) return cancel();
        const t = validTarget(i);
        if (t === kNoUnit) return cancel();
        seq.plan[i] = t;
        fx('slash', i, t);
      });
      this.later(st.impact, () => {
        if (seq.cancelled) return;
        if (!u.alive) return cancel();
        const t = validTarget(i);
        if (t === kNoUnit) return cancel();
        seq.plan[i] = t;
        this.damageAbility = 'Execute';
        const mult = combo ? this.advList(u, 'blade_dance', N.danceScale) : value;
        this.dealDamage(u.id, t, mult * st.damage, DamageTag.Ability);
        this.damageAbility = '';
        fx('impact', i, t);
      });
    });
    this.later(sc.duration, () => { if (this.execSeqs.get(u.id) === seq) { if (!seq.cancelled) fx('end', 0, kNoUnit); this.execSeqs.delete(u.id); } });
  }
  private cardExecute(u: Unit, ids: UnitId[], value: number, onlyStep = false): void {
    if (u.cards.has('shadowstep') && ids.length > 0) {
      const t = this.getUnit(ids[0]);
      if (t) {
        const d = Math.max(1.0, dist(u, t));
        u.x = t.x + ((t.x - u.x) / d) * 70.0;
        u.y = t.y + ((t.y - u.y) / d) * 70.0;
        this.clampToArena(u);
      }
    }
    if (onlyStep) return;
    if (u.cards.has('blade_dance')) {
      const weakest = this.foes(u).sort((a, b) => a.hp - b.hp || a.id - b.id).slice(0, N.danceHits);
      for (const f of weakest) this.dealDamage(u.id, f.id, this.advList(u, 'blade_dance', N.danceScale), DamageTag.Ability);
      return;
    }
    for (const id of ids) this.dealDamage(u.id, id, value, DamageTag.Ability);
  }
  private cardMercyExpire(u: Unit): void {
    const o = this.getUnit(u.mercyOwner);
    if (!o || !o.cards.has('martyrs_mercy')) return;
    const near = this.closestOf(u, this.units.filter((f) => f.enemy && f.alive && !f.removed));
    if (near) this.cardRaw(o.id, near, u.mercyShield * N.martyrFraction * this.rk(o, 'martyrs_mercy'));
  }
  /** Ghost: the hide is over, so every enemy that was attacking this hero when it hid goes back to it. */
  private ghostReturn(u: Unit): void {
    for (const e of this.units) {
      if (e.ghostFrom !== u.id) continue;
      e.ghostFrom = kNoUnit;
      if (e.alive && !e.removed && u.alive) e.target = u.id;
    }
  }
  private cardSpiritBurst(s: Unit): void {
    const o = this.getUnit(s.owner);
    if (!o || !o.cards.has('spirit_burst')) return;
    for (const f of this.units) if (f.enemy && f.alive && !f.removed && dist(s, f) <= N.burstRadius) this.dealDamage(s.id, f.id, N.burstFraction * this.rk(o, 'spirit_burst'), DamageTag.Ability | DamageTag.Summon | DamageTag.Card);
  }
  private cardWisp(s: Unit, owner: Unit): void {
    const near = this.closestOf(s, this.foes(owner));
    if (near) this.dealDamage(s.id, near.id, 0.5 * this.rk(owner, 'healing_wisp'), DamageTag.Summon | DamageTag.Card);
  }
  private tickCards(u: Unit, dt: number): void {
    if (u.packLeft > 0.0) u.packLeft = Math.max(0.0, u.packLeft - dt);
    if (u.lastStandLeft > 0.0) u.lastStandLeft = Math.max(0.0, u.lastStandLeft - dt);
    if (u.furyForce > 0.0) u.furyForce = Math.max(0.0, u.furyForce - dt);
    if (u.sunderLeft > 0.0) { u.sunderLeft -= dt; if (u.sunderLeft <= 0.0) { u.sunderLeft = 0.0; u.sunderStacks = 0; } }
    if (u.poisonLeft > 0.0) {
      u.poisonLeft -= dt;
      this.cardRaw(u.poisonSrc, u, u.poisonDps * dt);
      if (u.poisonLeft <= 0.0) { u.poisonLeft = 0.0; u.poisonStacks = 0; u.poisonDps = 0.0; }
    }
    const e = u.ess;
    if (e.exposeLeft > 0.0) { e.exposeLeft -= dt; if (e.exposeLeft <= 0.0) { e.exposeLeft = 0.0; e.exposeStacks = 0; e.exposeStep = 0.0; } }
    if (e.venomLeft > 0.0) {
      e.venomLeft -= dt;
      this.cardRaw(e.venomSrc, u, e.venomDps * dt);
      if (e.venomLeft <= 0.0) { e.venomLeft = 0.0; e.venomStacks = 0; e.venomDps = 0.0; }
    }
    if (u.cards.has('eternal_guardian') && this.units.some((s) => s.summon && s.alive && s.greater && s.owner === u.id)) u.abilityTimer = 0.0;
    this.essTick(u, dt);
  }
  private stepCards(): void {
    if (this.delayed.length > 0) {
      const due = this.delayed.filter((d) => d.at <= this.time + 1e-9);
      if (due.length > 0) {
        this.delayed = this.delayed.filter((d) => d.at > this.time + 1e-9);
        for (const d of due) d.run();
      }
    }
    if (this.fields.length === 0) return;
    for (const f of this.fields) {
      f.left -= this.cfg.dt;
      f.acc += this.cfg.dt;
      if (f.acc < 1.0 - 1e-9) continue;
      f.acc -= 1.0;
      const src = this.getUnit(f.src);
      if (!src || !src.alive) continue;
      if (f.heal) {
        for (const a of this.units) if (!a.enemy && !a.summon && a.alive && hypot(a.x - f.x, a.y - f.y) <= f.r) this.applyHeal(f.src, a.id, f.scale * this.maxHp(a), 'essence');
      } else {
        this.damageAbility = f.ability ?? 'ArcaneBloom';
        for (const e of this.units) if (e.enemy && e.alive && !e.removed && hypot(e.x - f.x, e.y - f.y) <= f.r) this.dealDamage(f.src, e.id, f.scale, DamageTag.Ability | DamageTag.Card);
        this.damageAbility = '';
      }
    }
    this.fields = this.fields.filter((f) => f.left > 0.0);
  }
  /** Fight start: Veteran Tactics and Mender's Instinct charge the cooldowns. */
  private cardFightStart(): void {
    this.fields = [];
    this.delayed = [];
    this.essRallied = false;
    const vet = this.partyCards.has('veteran_tactics') ? N.veteranCharge * this.partyRk('veteran_tactics') : 0.0;
    const mender = this.partyCards.has('menders_instinct');
    for (const u of this.units) {
      if (u.enemy || u.summon || !u.alive) continue;
      u.lastStandUsed = false;
      if (this.partyCards.has('warding_start')) u.ess.ward = ESS.wardingStart * this.partyRk('warding_start') * this.maxHp(u);   // lasts until it is broken
      if (vet <= 0.0 && !mender) continue;
      if (u.abilityId !== '') { const cd = this.cooldownOf(u.abilityId, u); u.abilityTimer = mender && u.healer ? Math.max(u.abilityTimer, cd * this.partyRk('menders_instinct')) : Math.max(u.abilityTimer, vet * cd); }
      for (const x of u.extraAbilities) x.timer = Math.max(x.timer, vet * this.cooldownOf(x.id));
    }
  }

  // ------------------------------------------------------------------ geometry
  private clampToArena(p: { x: number; y: number }): void {
    p.x = Math.min(this.cfg.arenaW * 0.5, Math.max(-this.cfg.arenaW * 0.5, p.x));
    p.y = Math.min(this.cfg.arenaH * 0.5, Math.max(-this.cfg.arenaH * 0.5, p.y));
  }

  /** Party -> living enemies; enemies -> living party units, summons only when no party unit is alive. */
  private foes(u: Unit): Unit[] {
    if (!u.enemy) return this.units.filter((o) => o.enemy && o.alive);
    let out = this.units.filter((o) => !o.enemy && !o.summon && o.alive);
    if (this.cardsOn) { const seen = out.filter((o) => o.hideLeft <= 0.0); if (seen.length) out = seen; }   // a hero a card has hidden is not targeted
    return out.length ? out : this.units.filter((o) => !o.enemy && o.summon && o.alive && !o.noTarget);
  }
  private allies(u: Unit): Unit[] {
    return this.units.filter((o) => o.alive && !o.summon && o.enemy === u.enemy);
  }
  private closestOf(from: Unit, list: Unit[]): Unit | undefined {
    let best: Unit | undefined;
    let bestD = 0.0;
    for (const c of list) {
      const d = dist(from, c);
      if (!best || d < bestD - 1e-9) { best = c; bestD = d; }
    }
    return best;
  }
  /** Lowest HP fraction ally (strictly hurt: below max). */
  private lowestHpAlly(u: Unit, includeSelf: boolean): Unit | undefined {
    let best: Unit | undefined;
    let bestFrac = 2.0;
    for (const a of this.allies(u)) {
      if (!includeSelf && a.id === u.id) continue;
      const frac = a.hp / this.maxHp(a);
      if (a.hp < this.maxHp(a) - 1e-9 && frac < bestFrac - 1e-12) { best = a; bestFrac = frac; }
    }
    return best;
  }

  // ------------------------------------------------------------------ targeting
  /** The locked target of an enemy's swing-ability cast in progress (config swingAbilities), else undefined. */
  private fixatedOn(u: Unit): Unit | undefined {
    if (!u.enemy || u.castKind !== CastKind.Ability || !this.cfg.swingAbilities.includes(u.castAbility)) return undefined;
    const t = this.getUnit(u.castTarget);
    return t && t.alive && !t.removed ? t : undefined;
  }
  /** An enemy's locked swing (config swingRedirect) can change hands early in its telegraph: a frontline tank standing near
   *  the marked hero steps in (config swingBodyguard). Later than the window the lock holds. */
  private redirectSwing(u: Unit): void {
    if (!u.enemy || u.castKind !== CastKind.Ability) { u.swingRedirected = false; return; }
    const window = this.cfg.swingRedirect.get(u.castAbility) ?? 0;
    if (window <= 0 || u.castTotal <= 0 || u.castTotal - u.castLeft > window * u.castTotal + 1e-9) return;
    const foes = this.foes(u);
    const cur = this.getUnit(u.castTarget);
    let to: Unit | undefined;
    const range = this.cfg.swingBodyguard.get(u.castAbility) ?? 0;
    if (range <= 0 || !cur || cur.behavior === Behavior.Frontline) return;
    for (const f of foes) {
      if (!f.alive || f.removed || f.summon || f.behavior !== Behavior.Frontline || dist(f, cur) > range) continue;
      if (!to || dist(f, cur) < dist(to, cur)) to = f;
    }
    if (!to || to.id === u.castTarget) return;
    u.castTarget = to.id;
    u.swingRedirected = true;
    this.note(`${this.label(u)}: ${u.castAbility} taken by ${this.label(to)} (bodyguard)`);
  }
  /** A hero's weight as a target before distance: a ranged enemy favours heroes who are not frontline, and a flanker is pulled less by frontline heroes. */
  private targetPull(enemy: Unit, f: Unit): number {
    let w = 1.0;
    if (this.rangeOf(enemy) > this.cfg.tankMeleeFirstRange && f.behavior !== Behavior.Frontline) w *= this.cfg.rangedBacklinePull;
    if (enemy.flanker && f.behavior === Behavior.Frontline) w *= kPlacement.flankerFrontlinePull;   // a Cutthroat walks past the tank
    return w;
  }
  /** The hero an enemy would pick: the best pull (nearest, once the role weights are even), ties to the lower id. No randomness, so the placement pause can show it. */
  private bestPull(u: Unit, foes: Unit[]): Unit {
    const pull = (f: Unit): number => this.targetPull(u, f) / Math.max(1.0, dist(u, f));
    let best = foes[0], bp = pull(best);
    for (const f of foes) {
      const p = pull(f);
      if (p > bp * (1.0 + 1e-9) || (p >= bp * (1.0 - 1e-9) && f.id < best.id)) { best = f; bp = p; }
    }
    return best;
  }
  /** Intent lines (director Dec 8): the hero each living enemy would attack first from where everyone stands now. */
  enemyIntents(): { enemy: UnitId; target: UnitId }[] {
    const out: { enemy: UnitId; target: UnitId }[] = [];
    for (const u of this.units) {
      if (!u.enemy || !u.alive || u.removed || u.objective) continue;
      const t = this.pickTarget(u, kNoUnit).id;
      if (t !== kNoUnit) out.push({ enemy: u.id, target: t });
    }
    return out;
  }
  /** Intent lines for the party: the foe each living hero would pick first from where everyone stands now (no change to real targets). For the
   *  preparation only: it asks for a fresh pick, which a fight in hex mode does not make once a target is held. */
  heroIntents(): { hero: UnitId; target: UnitId }[] {
    const out: { hero: UnitId; target: UnitId }[] = [], was = new Map<UnitId, UnitId>();
    for (const u of this.units) {
      if (u.enemy || !u.alive || u.removed || u.summon) continue;
      const t = this.pickTarget(u, kNoUnit).id;
      if (t !== kNoUnit) {
        out.push({ hero: u.id, target: t });
        was.set(u.id, u.target);   // a hero after it may follow its pick (Focus an ally's target), as in the fight, where picks are made in this order
        u.target = t;
      }
    }
    for (const [id, target] of was) { const u = this.getUnit(id); if (u) u.target = target; }   // the preview changes nothing
    return out;
  }
  /** Takes up the target pickTarget chooses; returns the behavior that chose it, '' for the default AI. */
  private updateTarget(u: Unit): string {
    const pick = this.pickTarget(u, u.target);
    u.target = pick.id;
    return pick.tactic;
  }

  /** Says a unit holds a new target, once it is settled for this step (leaps and taunts also move targets, without saying so). */
  private announceTarget(u: Unit, from: UnitId, cause: string, switched = false): void {
    if (u.target === kNoUnit) return;
    this.bus.raise('TargetChanged', { unit: u.id, from, to: u.target, cause, switched });
    if (cause) this.bus.raise('TacticFired', { unit: u.id, tactic: cause });
  }

  /** The key a unit's behaviors are equipped under: "<name>#<n>" for the n-th unit of its name. */
  tacticKey(id: UnitId): string {
    const u = this.getUnit(id);
    if (!u) return '';
    let n = 0;
    for (const o of this.units) if (o.name === u.name && o.enemy === u.enemy && !o.summon && !o.wagerExtra && o.id <= u.id) ++n;
    return `${u.name}#${n}`;
  }

  /** The behaviors this unit has equipped, in priority order. */
  private tacticsOf(u: Unit): Tactic[] {
    if (this.cfg.tactics.size === 0 || u.summon || u.wagerExtra) return [];
    const ids = this.cfg.tactics.get(this.tacticKey(u.id)) ?? this.cfg.tactics.get(u.name) ?? [];
    return ids.flatMap((id) => this.cfg.tacticBook.tactics.get(id) ?? []);
  }

  private tacticTarget(u: Unit, foes: Unit[]): { id: UnitId; tactic: string } | undefined {
    const equipped = this.tacticsOf(u);
    if (equipped.length === 0) return undefined;
    const hit = pickByTactics(equipped, 'target', this.tacticContext(u, foes), this.cfg.tacticBook.rules);
    return hit && { id: hit.unit.id, tactic: hit.tactic };
  }

  private tacticContext(u: Unit, foes: Unit[]): TacticContext<Unit> {
    const allies = this.units.filter((o) => o.enemy === u.enemy && o.alive && !o.removed && o !== u);
    const apart = (a: Unit, b: Unit): number => hexDistance(worldToHex(a.x, a.y), worldToHex(b.x, b.y));
    return {
      self: u, foes, allies,
      maxHp: (o: Unit) => this.maxHp(o),
      distance: (o: Unit) => dist(u, o),
      ranged: (o: Unit) => this.rangeOf(o) > this.cfg.tankMeleeFirstRange,
      alone: (o: Unit, hexes: number) => !this.units.some((a) => a !== o && a.enemy === o.enemy && !a.summon && a.alive && !a.removed && apart(a, o) <= hexes),   // a summon is not company
      hexes: apart,
    };
  }

  /** The foes a unit may go for: not the one it has just given up as unreachable. */
  private openFoes(u: Unit): Unit[] {
    const foes = this.foes(u);
    return u.blockedTarget !== kNoUnit && this.time < u.blockedUntil ? foes.filter((f) => f.id !== u.blockedTarget) : foes;
  }

  /** Hex steps to the nearest hex this unit would stop on for its current target; undefined if other units leave no way there. */
  private walkSteps(u: Unit): number | undefined {
    const room = this.hexRoom(), taken = this.hexTaken(u), here = worldToHex(u.x, u.y);
    const seen = new Set<string>([hexKey(here)]), limit = this.stepLimit(u);
    let ring: Hex[] = [here];
    for (let steps = 0; ring.length > 0; ++steps) {
      const next: Hex[] = [];
      for (const h of ring) {
        if (this.holdsAtHex(u, h)) return steps;
        for (const n of hexNeighbours(h)) {
          const k = hexKey(n);
          if (seen.has(k) || taken.has(k) || !room.has(k) || (limit && !limit(n))) continue;
          seen.add(k);
          next.push(n);
        }
      }
      ring = next;
    }
    return undefined;
  }

  /** The unit's positioning behaviors, in priority order. */
  private positionTactics(u: Unit): Tactic[] {
    return this.tacticsOf(u).filter((x) => x.channels.includes('position') && (x.side === 'both' || (x.side === 'enemy') === u.enemy));
  }

  /** A held unit is not idle while it casts, is stunned, has a foe within reach or, as a healer, has a hurt ally within reach. */
  private notePositionBusy(u: Unit): void {
    if (this.positionTactics(u).length === 0) return;
    const range = this.rangeOf(u);
    if (u.stunLeft > 0.0 || u.castKind !== CastKind.None || this.foes(u).some((f) => dist(u, f) <= range)
      || (u.healer && this.allies(u).some((a) => a.hp < this.maxHp(a) && dist(u, a) <= range))) u.reachedAt = this.time;
  }

  /** Where this unit's positioning behavior lets it step now; undefined = anywhere. */
  private stepLimit(u: Unit): StepLimit | undefined {
    if (!this.cfg.tacticMovement || !this.cfg.hexMovement) return undefined;
    const held = this.positionTactics(u);
    if (held.length === 0) return undefined;
    const noStepBack: StepLimit = (h) => !(this.time < u.leftUntil && hexKey(h) === u.leftHex);
    const free = (): StepLimit | undefined => (this.time < u.leftUntil ? noStepBack : undefined);   // the last step is still not undone
    if (u.positionGivenUp) return free();
    const idle = held[0].idleSeconds;
    if (idle > 0 && this.time - u.reachedAt > idle) { u.positionGivenUp = true; return free(); }   // for good, or it would walk back and forth
    const seen = (o: Unit): PositionUnit => {
      const target = this.getUnit(o.target), melee = this.rangeOf(o) <= this.cfg.tankMeleeFirstRange;
      return { hex: o.hexStepLeft > 0.0 ? worldToHex(o.hexToX, o.hexToY) : worldToHex(o.x, o.y), healer: o.healer, archer: o.archer, melee,
        inReach: !!target && target.alive && dist(o, target) <= this.rangeOf(o) };
    };
    const allies = this.units.filter((o) => o !== u && o.enemy === u.enemy && o.alive && !o.removed && !o.summon);
    const self = seen(u), friends = allies.map(seen), foes = this.foes(u).map(seen);
    for (const t of held) {   // the highest one with something to say now
      const limit = kPositionRules[t.position]?.(self, friends, foes, t.triggerValue, this.cfg.tacticHoldHealerException);
      if (limit) return (h) => limit(h) && noStepBack(h);
    }
    return free();
  }

  /** A unit held back by its position takes on whatever is already within reach instead. */
  private engageInReach(u: Unit): void {
    const range = this.rangeOf(u), current = this.getUnit(u.target);
    if (current && current.alive && dist(u, current) <= range) return;
    const near = this.closestOf(u, this.foes(u).filter((f) => dist(u, f) <= range));
    if (!near) return;
    const from = u.target;
    u.target = near.id;
    this.announceTarget(u, from, '');
  }

  /** A positioning behavior that also picks targets switches with the positioning switch alone, or it could not guard. */
  private reassesses(t: Tactic): boolean {
    return t.reassess && (this.cfg.tacticReassess || (this.cfg.tacticMovement && t.channels.includes('position')));
  }

  /** Notes which reassessing behaviors have just had their condition turn true. The first look only records what already holds,
   *  except for a guardian, which answers whoever is already on its ward. */
  private watchTactics(u: Unit): void {
    const equipped = this.tacticsOf(u).filter((t) => this.reassesses(t));
    if (equipped.length === 0) return;
    const ctx = this.tacticContext(u, this.openFoes(u));
    for (const t of equipped) {
      const now = this.cfg.tacticBook.rules.watches[t.reassessWhen]?.(ctx, t.reassessValue, t.triggerRadius) ?? [];
      const before = u.watched.get(t.id);
      const known = before ?? (t.channels.includes('position') ? [] : now);
      if (now.some((id) => !known.includes(id))) u.pendingSwitch.add(t.id);
      u.watched.set(t.id, now);
    }
  }

  /** Leaves a living target for a clearly better one. Waits while the unit is casting, between hexes or inside its commit time; once it can
   *  look, each waiting behavior gets one chance. */
  private trySwitch(u: Unit): void {
    // The commit time runs from any change of target, a leap's included.
    if (u.target !== u.sinceTarget) { u.sinceTarget = u.target; u.targetSince = this.time; }
    if (u.pendingSwitch.size === 0 || u.castKind !== CastKind.None || u.hexStepLeft > 0.0 || u.rushLeft > 0.0 || u.stunLeft > 0.0) return;
    const current = this.getUnit(u.target);
    if (!current || !current.alive || current.objective || this.fixatedOn(u)) return;
    const foes = this.openFoes(u);
    if (foes.length === 0) return;
    const ctx = this.tacticContext(u, foes), rules = this.cfg.tacticBook.rules;
    for (const t of this.tacticsOf(u)) {
      if (!t.channels.includes('target') || (t.side !== 'both' && (t.side === 'enemy') !== u.enemy) || !rules.conditions[t.trigger]?.(ctx, t.triggerValue, t.triggerRadius)) continue;
      const next = rules.selectors[t.selector]?.(ctx, t.triggerValue, t.triggerRadius);
      if (u.pendingSwitch.has(t.id) && this.time - u.targetSince >= t.commitSeconds - 1e-9) {
        u.pendingSwitch.delete(t.id);
        if (u.watched.get(t.id)?.length && next && next !== current && rules.better[t.selector]?.(ctx, next, current, t.triggerValue, t.switchMargin, t.triggerRadius)
          && this.switchTo(u, current, next, t)) return;
      }
      if (next) return;   // the highest behavior with a target of its own decides: nothing below it may take the unit elsewhere
    }
  }

  /** Takes up `next` if the unit can get there; false leaves it where it was. */
  private switchTo(u: Unit, current: Unit, next: Unit, t: Tactic): boolean {
    u.target = next.id;
    if (this.cfg.hexMovement) {
      const steps = this.walkSteps(u);
      const melee = this.rangeOf(u) <= this.cfg.tankMeleeFirstRange;
      if (steps === undefined || (melee && t.maxWalk > 0 && steps > t.maxWalk)) { u.target = current.id; return false; }
    }
    u.goalTimer = 0.0;
    u.stuckFor = 0.0;
    u.sinceTarget = next.id;
    u.targetSince = this.time;
    u.pendingSwitch.clear();
    this.note(`${this.label(u)} switches to ${this.label(next)} (${t.name})`);
    this.announceTarget(u, current.id, t.id, true);
    return true;
  }

  /** The behaviors a unit has equipped, for the view's icons. */
  equippedTactics(id: UnitId): readonly Tactic[] {
    const u = this.getUnit(id);
    return u ? this.tacticsOf(u) : [];
  }

  /** The one place a target is chosen, for the fight and for the preparation preview alike. Changes nothing. `current` is the target held
   *  now (kNoUnit for a fresh choice); `tactic` names the behavior that decided, '' for the default AI. */
  private pickTarget(u: Unit, current: UnitId): { id: UnitId; tactic: string } {
    const by = (f: Unit): { id: UnitId; tactic: string } => ({ id: f.id, tactic: '' });
    let foes = this.foes(u);
    if (foes.length === 0) return { id: kNoUnit, tactic: '' };
    if (u.blockedTarget !== kNoUnit && this.time < u.blockedUntil) {   // a target it could not reach: skip it for a while unless it is the only one
      const rest = foes.filter((f) => f.id !== u.blockedTarget);
      if (rest.length) foes = rest;
    }
    if (u.enemy) {
      // Position and unit type decide. Pull = type weight / distance; keep the current target while it is close to best.
      const pull = (f: Unit): number => this.targetPull(u, f) / Math.max(1.0, dist(u, f));
      let best = -1.0;
      for (const f of foes) best = Math.max(best, pull(f));
      const cur = foes.find((f) => f.id === current);
      if (cur && this.cfg.hexMovement) return by(cur);   // hex mode: stick with the target until it dies
      const chosen = this.tacticTarget(u, foes);
      if (chosen) return chosen;
      if (cur && pull(cur) * this.cfg.retargetMargin >= best - 1e-12) return by(cur);
      return by(this.bestPull(u, foes));
    }
    if (!u.summon) {   // an objective (the War Banner) comes first for everyone
      const goals = foes.filter((f) => f.objective);
      if (goals.length) return by(this.closestOf(u, goals)!);
    }
    if (this.cfg.hexMovement && !u.summon) {   // hex mode: stick with the target until it dies
      const cur = foes.find((f) => f.id === current);
      if (cur) return by(cur);
    }
    const chosen = this.tacticTarget(u, foes);
    if (chosen) return chosen;
    // Party priority list: first type with a valid enemy; remaining ties go to the closest.
    for (const tt of u.targetTypes) {
      let pool: Unit[] = [];
      switch (tt) {
        case 'Closest': pool = foes; break;
        case 'Weakest': {
          let lo = 1e18;
          for (const f of foes) lo = Math.min(lo, f.hp);
          pool = foes.filter((f) => f.hp <= lo + 1e-9);
          break;
        }
        case 'Strongest': {
          let hi = -1.0;
          for (const f of foes) hi = Math.max(hi, f.hp);
          pool = foes.filter((f) => f.hp >= hi - 1e-9);
          break;
        }
        case 'HealerFirst': pool = foes.filter((f) => f.healer); break;
        case 'ArcherFirst': pool = foes.filter((f) => f.archer); break;
      }
      if (pool.length) return by(this.closestOf(u, pool)!);
    }
    return by(this.closestOf(u, foes)!);
  }

  // ------------------------------------------------------------------ movement
  private static away(from: Unit, danger: Unit): { dx: number; dy: number } {
    let vx = from.x - danger.x;
    let vy = from.y - danger.y;
    let len = hypot(vx, vy);
    if (len < 1.0) { // exactly stacked: push along a fixed axis by side so it stays deterministic
      vx = from.enemy ? 1.0 : -1.0;
      vy = 0.0;
      len = 1.0;
    }
    return { dx: vx / len, dy: vy / len };
  }

  /** A goal point when the unit wants to move; undefined to hold position. */
  private computeGoal(u: Unit): { x: number; y: number } | undefined {
    const foes = this.foes(u);
    if (foes.length === 0) return undefined;
    let tgt = this.getUnit(u.target);
    if (!tgt || !tgt.alive) tgt = this.closestOf(u, foes)!;
    const range = this.rangeOf(u);
    const melee = u.behavior === Behavior.Frontline || u.behavior === Behavior.Melee;
    if (melee) {
      const d = dist(u, tgt);
      if (d <= range) return undefined; // engaged: stay
      const a = CombatSim.away(u, tgt);
      return { x: tgt.x + a.dx * range * this.cfg.standoffFactor, y: tgt.y + a.dy * range * this.cfg.standoffFactor };
    }
    // Ranged and healers: retreat from anything too close, then hold inside the preferred band.
    const nearest = this.closestOf(u, foes)!;
    const dn = dist(u, nearest);
    if (!this.cfg.hexMovement && u.retreat > 0.0 && dn < u.retreat) u.retreating = true;   // hex mode: a ranged unit stands its ground
    if (u.retreating && dn >= Math.max(u.prefMin, u.retreat)) u.retreating = false;
    if (u.retreating) {
      const a = CombatSim.away(u, nearest);
      const hold = Math.max(u.prefMin, u.retreat * this.cfg.retreatHoldFactor);
      const g = { x: nearest.x + a.dx * hold, y: nearest.y + a.dy * hold };
      this.clampToArena(g);
      if (hypot(g.x - u.x, g.y - u.y) < 5.0) u.retreating = false; // cornered against the arena edge
      else return g;
    }
    if (u.behavior === Behavior.Backline && !u.enemy && this.cfg.healerSmitesWhenIdle) {
      const g = this.partyHealerGoal(u, range);
      if (g !== 'smite') return g;   // otherwise nobody needs a heal: close on the target to cast Searing Light, below
    } else if (u.behavior === Behavior.Backline) {
      const hurt = this.lowestHpAlly(u, false);
      if (hurt && dist(u, hurt) > range) { // keep the lowest-HP ally inside Range
        const a = CombatSim.away(u, hurt);
        return { x: hurt.x + a.dx * range * this.cfg.standoffFactor, y: hurt.y + a.dy * range * this.cfg.standoffFactor };
      }
      // The party healer holds its position with nobody hurt; enemy healers keep the generic approach below.
      if (hurt || !u.enemy) return undefined;
    }
    const bound = u.prefMax > 0.0 && !this.cfg.hexMovement ? Math.min(u.prefMax, range) : range;
    const dt2 = dist(u, tgt);
    if (dt2 > bound) {
      const a = CombatSim.away(u, tgt);
      return { x: tgt.x + a.dx * bound * this.cfg.boundFactor, y: tgt.y + a.dy * bound * this.cfg.boundFactor };
    }
    return undefined;
  }

  /** Who the party healer works on: a Tank-role ally below the low-health threshold first, else the most hurt ally below her smite threshold,
   *  in Range or not (director, Nov 22). */
  private healPriority(u: Unit): Unit | undefined {
    // Emergency healing (behavior step 8): an equipped behavior on the healing channel names who comes first.
    const first = this.tacticsOf(u).some((x) => x.channels.includes('healing')) ? pickByTactics(this.tacticsOf(u), 'healing', this.tacticContext(u, this.foes(u)), this.cfg.tacticBook.rules) : undefined;
    if (first) return first.unit;
    const needy = this.allies(u).filter((a) => a.hp / this.maxHp(a) < u.smiteThreshold);
    const low = (a: Unit): boolean => a.behavior === Behavior.Frontline && a.hp / this.maxHp(a) < this.cfg.allyLowThreshold;
    const pool = needy.some(low) ? needy.filter(low) : needy;
    let hurt: Unit | undefined;
    for (const a of pool) if (!hurt || a.hp / this.maxHp(a) < hurt.hp / this.maxHp(hurt) - 1e-12) hurt = a;
    return hurt;
  }

  /** The party healer's goal. 'smite': nobody needs a heal. undefined: stay put (an ally in Range is being healed, or the ones out of Range
   *  cannot be reached without walking into the foes, so she fights from here: holdForHeal). Otherwise the spot that brings the most
   *  hurt ally into Range, never one inside her retreat distance of a foe (that is what made her shuffle between retreating and approaching). */
  private partyHealerGoal(u: Unit, range: number): { x: number; y: number } | undefined | 'smite' {
    u.holdForHeal = false;
    const hurt = this.healPriority(u);
    if (!hurt) return 'smite';
    if (dist(u, hurt) <= range) return undefined;
    const foes = this.foes(u);
    const away = CombatSim.away(u, hurt);
    for (const f of [this.cfg.standoffFactor, 0.97]) {   // comfortably inside Range first, then right at its edge
      const g = { x: hurt.x + away.dx * range * f, y: hurt.y + away.dy * range * f };
      this.clampToArena(g);
      if (u.retreat <= 0.0 || foes.every((e) => hypot(g.x - e.x, g.y - e.y) >= u.retreat)) return g;
    }
    u.holdForHeal = true;
    return undefined;
  }

  // ------------------------------------------------------------------ hex movement (director Dec 8)
  /** A unit's own reach in whole hexes, before Long Sight and High Ground. */
  hexReachOf(u: Unit): number {
    const k = this.kitKey(u);
    const own = this.cfg.hexRange.get(k) ?? kDefaultHexRange[k] ?? basicClassById(k)?.HexReach ?? 1;
    return Math.max(1, Math.round(own * (this.cfg.unitStatMult.get(`range:${u.name}`) ?? 1)));
  }
  /** How far a unit reaches. Hex mode: a whole number of hexes (kDefaultHexRange, the testing menu's hexRange, else 1), as a distance a hair over that many hex spacings, which holds exactly for units standing on hex centres up to 6 hexes. Summons and the old mode use the Range stat. */
  /** The enemy kinds the Heavy Blows vow strengthens. */
  private heavyHitter(kind: string): boolean { return kind === 'Brute' || kind === 'Champion'; }
  /** The name CombatConfig maps are keyed by: a roster character uses its basic class's tuning, an enemy variant its base's. */
  private kitKey(u: Unit): string { return u.kit !== '' ? u.kit : u.name; }
  /** The key for the basic attack's tuning (windup, cast time, projectile, testing multipliers): the advanced class when it brought its own attack. */
  private autoKey(u: Unit): string { return u.autoKit !== '' ? u.autoKit : this.kitKey(u); }
  private rangeOf(u: Unit): number {
    if (!this.cfg.hexMovement || u.summon) return u.stats.get(StatId.Range);
    let n = this.hexReachOf(u);
    if (u.passiveId === 'LongSight') n += Math.max(0, Math.round(ADV.longSightHexes));   // Sharpshooter: Long Sight
    if (n >= 2 && this.terrain.size > 0 && this.terrainUnder(u) === Terrain.HighGround) n += Math.max(0, Math.round(kPlacement.highGroundRangeBonus));   // High Ground: a ranged unit reaches further
    return n * kHexSpacing * 1.001;
  }
  private hexCells: Map<string, Hex> | undefined;
  private hexRoom(): Map<string, Hex> {
    if (!this.hexCells) this.hexCells = new Map(roomHexes(this.cfg.arenaW, this.cfg.arenaH, this.cfg.enemyEdgeMargin, kHexSize, true).map((h) => [hexKey(h), h]));
    return this.hexCells;
  }
  /** The hexes the units stand on or are walking into. `except` is left out. */
  private hexTaken(except?: Unit): Set<string> {
    const taken = new Set<string>();
    for (const o of this.units) {
      if (o === except || !o.alive || o.removed || o.summon) continue;
      taken.add(hexKey(o.hexStepLeft > 0 ? worldToHex(o.hexToX, o.hexToY) : worldToHex(o.x, o.y)));
    }
    return taken;
  }
  /** Would this unit stay put if it stood on `h`? (Its goal is empty there: its target, or the ally it heals, is in reach.) */
  private holdsAtHex(u: Unit, h: Hex): boolean {
    const x = u.x, y = u.y, hold = u.holdForHeal, goal = u.hasGoal;
    const c = hexCenter(h);
    u.x = c.x;
    u.y = c.y;
    const g = this.computeGoal(u);
    u.x = x;
    u.y = y;
    u.holdForHeal = hold;
    u.hasGoal = goal;
    return g === undefined;
  }
  /** The first hex of the shortest walk (round the other units) to a hex where the unit would stay put; undefined to stay. */
  private hexNextStep(u: Unit): Hex | undefined | null {
    const room = this.hexRoom(), here = worldToHex(u.x, u.y);
    if (this.holdsAtHex(u, here)) return undefined;
    const taken = this.hexTaken(u), limit = this.stepLimit(u);
    const prev = new Map<string, Hex | undefined>([[hexKey(here), undefined]]);
    const queue: Hex[] = [here];
    for (let qi = 0; qi < queue.length; ++qi) {
      const cur = queue[qi];
      for (const n of hexNeighbours(cur)) {
        const k = hexKey(n);
        if (prev.has(k) || taken.has(k) || !room.has(k) || (limit && !limit(n))) continue;
        prev.set(k, cur);
        if (this.holdsAtHex(u, n)) {
          let step = n;
          for (let p = prev.get(hexKey(step)); p && hexKey(p) !== hexKey(here); p = prev.get(hexKey(step))) step = p;
          return step;
        }
        queue.push(n);
      }
    }
    // Nowhere to stand within reach (all taken): close in on the target by any free neighbour that is nearer to it.
    const tgt = this.getUnit(u.target);
    if (!tgt || !tgt.alive) return undefined;
    let best: Hex | undefined, bd = dist(u, tgt) - 1e-6;
    for (const n of hexNeighbours(here)) {
      if (taken.has(hexKey(n)) || !room.has(hexKey(n)) || (limit && !limit(n))) continue;
      const c = hexCenter(n), d = hypot(c.x - tgt.x, c.y - tgt.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best ?? (limit ? undefined : null);   // null: boxed out, no way closer to the target; a positioning unit waits instead
  }
  private updateHexMovement(u: Unit): void {
    if (u.hexStepLeft > 0.0) {
      u.hexStepLeft -= this.cfg.dt;
      if (u.hexStepLeft <= 0.0) {
        u.hexStepLeft = 0.0;
        u.x = u.hexToX;
        u.y = u.hexToY;
        u.goalTimer = 0.0;   // choose the next step at once
      } else {
        const p = 1.0 - u.hexStepLeft / u.hexStepTotal;
        u.x = u.hexFromX + (u.hexToX - u.hexFromX) * p;
        u.y = u.hexFromY + (u.hexToY - u.hexFromY) * p;
      }
      return;
    }
    if (u.castKind !== CastKind.None || u.rushLeft > 0.0) return;
    u.goalTimer -= this.cfg.dt;
    if (u.goalTimer > 0.0) return;
    u.goalTimer = this.cfg.goalInterval;
    const next = this.hexNextStep(u);
    if (next === null) {
      // Boxed out of its target (every hex it could attack from is taken, or it is walled in): after a second give the target up and pick another.
      u.stuckFor += this.cfg.goalInterval;
      if (u.stuckFor >= kStuckGiveUpSeconds && u.target !== kNoUnit) {
        u.blockedTarget = u.target;
        u.blockedUntil = this.time + kStuckGiveUpSeconds * 3.0;
        u.target = kNoUnit;
        u.stuckFor = 0.0;
      }
      return;
    }
    u.stuckFor = 0.0;
    if (!next) { if (this.stepLimit(u)) this.engageInReach(u); return; }
    u.leftHex = hexKey(worldToHex(u.x, u.y));
    u.leftUntil = this.time + 1.0;
    const from = hexCenter(worldToHex(u.x, u.y)), to = hexCenter(next);
    const slow = u.slowLeft > 0.0 ? 1.0 - (u.slowAmt > 0 ? u.slowAmt : N.slowFraction) : 1.0;
    u.hexFromX = from.x;
    u.hexFromY = from.y;
    u.hexToX = to.x;
    u.hexToY = to.y;
    u.hexStepTotal = u.hexStepLeft = kHexSpacing / Math.max(1e-6, u.moveSpeed * slow * (1.0 + u.hasteAmt));
    u.x = from.x;
    u.y = from.y;
  }
  /** Puts every unit that is not walking on a free hex centre (spawns, waves, a rush, a pull): the first of two on one hex stays, the other goes to the nearest free hex. */
  private settleOnHexes(): void {
    const room = this.hexRoom();
    const movers = this.units.filter((u) => u.alive && !u.removed && !u.summon && u.rushLeft <= 0.0);
    const taken = new Set<string>();
    for (const o of this.units) if (o.alive && !o.removed && !o.summon && o.rushLeft > 0.0) taken.add(hexKey(worldToHex(o.x, o.y)));
    const loose: Unit[] = [];
    for (const u of movers) {
      if (u.hexStepLeft > 0.0) { taken.add(hexKey(worldToHex(u.hexToX, u.hexToY))); continue; }
      const h = worldToHex(u.x, u.y), c = hexCenter(h), k = hexKey(h);
      if (hypot(u.x - c.x, u.y - c.y) <= 1.0 && room.has(k) && !taken.has(k)) taken.add(k);
      else loose.push(u);
    }
    for (const u of loose) {
      let best: Hex | undefined, bd = DBL_MAX;
      for (const h of room.values()) {
        if (taken.has(hexKey(h))) continue;
        const c = hexCenter(h), d = (c.x - u.x) * (c.x - u.x) + (c.y - u.y) * (c.y - u.y);
        if (d < bd - 1e-9) { bd = d; best = h; }
      }
      if (!best) continue;
      taken.add(hexKey(best));
      const c = hexCenter(best);
      u.x = c.x;
      u.y = c.y;
      u.hasGoal = false;
    }
  }

  private updateMovement(u: Unit): void {
    if (u.moveSpeed <= 0.0) return;
    if (this.cfg.hexMovement && !u.summon) { this.updateHexMovement(u); return; }
    u.goalTimer -= this.cfg.dt;
    if (u.goalTimer <= 0.0) {
      u.goalTimer = this.cfg.goalInterval;
      const g = this.computeGoal(u);
      if (g) {
        this.clampToArena(g);
        if (!u.hasGoal || hypot(g.x - u.goalX, g.y - u.goalY) > this.cfg.goalHysteresis) {
          u.goalX = g.x;
          u.goalY = g.y;
          u.hasGoal = true;
        }
      } else {
        u.hasGoal = false;
      }
    }
    if (!u.hasGoal) return;
    const step = u.moveSpeed * (1.0 + u.hasteAmt) * this.cfg.dt * (u.slowLeft > 0.0 ? 1.0 - (u.slowAmt > 0 ? u.slowAmt : N.slowFraction) : 1.0);
    const vx = u.goalX - u.x;
    const vy = u.goalY - u.y;
    const len = hypot(vx, vy);
    if (len <= step) {
      u.x = u.goalX;
      u.y = u.goalY;
      u.hasGoal = false;
    } else {
      u.x += (vx / len) * step;
      u.y += (vy / len) * step;
    }
    this.clampToArena(u);
  }

  /** Keeps units from stacking: one deterministic pass per tick over all pairs. */
  private separate(): void {
    const minD = this.cfg.separation;
    for (let i = 0; i < this.units.length; i++) {
      const a = this.units[i];
      if (!a.alive || a.weapon || (this.cfg.hexMovement && !a.summon)) continue;   // hex mode: units hold their hexes
      for (let j = i + 1; j < this.units.length; j++) {
        const b = this.units[j];
        if (!b.alive || b.weapon || (this.cfg.hexMovement && !b.summon)) continue;
        let vx = b.x - a.x;
        let vy = b.y - a.y;
        let d = hypot(vx, vy);
        if (d >= minD) continue;
        const push = (minD - d) * 0.5;
        if (d < 1e-6) { vx = 0.0; vy = 1.0; d = 1.0; }
        a.x -= (vx / d) * push;
        a.y -= (vy / d) * push;
        b.x += (vx / d) * push;
        b.y += (vy / d) * push;
      }
    }
    for (const u of this.units) if (u.alive) this.clampToArena(u);
  }

  // ------------------------------------------------------------------ auto attack
  private tryAuto(u: Unit): void {
    if (u.summon && u.spiritHeals) { this.spiritHeal(u); return; } // a healing spirit pulses a heal instead of attacking
    if (u.hasWeaponSpirit && !u.spiritHeals) return; // the (damage) Summoner's weapon is its spirit
    const interval = 1.0 / this.speedOf(u);
    const bound = this.autoCastBase(u) > 0.0; // cast-bound casters have no swing timer: the cast time is the limit
    if (!bound && u.attackTimer < interval - 1e-9) return;
    const range = this.rangeOf(u);
    let tags: number = DamageTag.Auto;
    if (u.summon) tags |= DamageTag.Summon;
    if (u.healer && !u.spiritHeals) {
      // Smite rule: heal the lowest-HP ally while any is below the threshold, else smite.
      const alone = this.cfg.lastHealerAttacks && u.enemy && !this.allies(u).some((a) => a.id !== u.id);   // the last enemy: damage beats healing itself
      let hurt = alone ? undefined : this.lowestHpAlly(u, true);
      if (this.cfg.healerSmitesWhenIdle && !u.enemy) {
        // Heal the priority ally (low Tank, else the most hurt) when in Range; when out of Range she walks to them, and only when that is
        // not safe (holdForHeal) does she heal the most hurt ally in Range instead, or fight from where she stands.
        const pri = this.healPriority(u);
        if (pri && dist(u, pri) <= range) hurt = pri;
        else if (pri && !u.holdForHeal) return;   // on her way to them
        else {
          let best: Unit | undefined;
          for (const a of this.allies(u)) {
            if (a.hp / this.maxHp(a) >= u.smiteThreshold || dist(u, a) > range) continue;
            if (!best || a.hp / this.maxHp(a) < best.hp / this.maxHp(best) - 1e-12) best = a;
          }
          hurt = best;
        }
      }
      if (hurt && hurt.hp / this.maxHp(hurt) < u.smiteThreshold) {
        if (dist(u, hurt) > range) return; // waiting to get the ally into Range
        if (!bound) u.attackTimer -= interval;
        const own = this.cfg.autoHealCastTimes.get(this.autoKey(u));
        const healSeconds = own === undefined ? this.autoCastBase(u) : Math.max(0.1, own);   // a cast-bound heal needs a cast to pace it
        const power = (bound ? this.autoCastPower(u, healSeconds) : 1.0) * (this.cfg.autoHealMult.get(this.kitKey(u)) ?? 1.0);   // the Heal has its own tuning, apart from the smite's autoPower
        const healBase = kHealBase * u.autoHealScale * u.healFloorMult * power;
        const w = bound ? this.autoCastTime(u, healSeconds)
          : own === undefined ? this.autoWindup(u) : Math.max(0.0, this.cfg.castTimeScale) * own * (u.elite || u.boss ? this.cfg.eliteWindupFactor : 1.0);
        if (w > 0.0) { this.startCast(u, CastKind.AutoHeal, w, hurt.id, 0, healBase); return; }
        const hb = this.cardsOn ? this.essMendBase(u, hurt, healBase) : healBase;
        this.applyHeal(u.id, hurt.id, hb, 'basic');
        if (this.cardsOn) { this.cardAutoHeal(u, hurt.id); this.essAfterMend(u, hurt, hb); }
        return;
      }
      tags |= DamageTag.Smite;
    }
    let tgt = this.getUnit(u.target);
    if (!this.cfg.hexMovement && u.behavior === Behavior.Frontline && (!tgt || !tgt.alive || dist(u, tgt) > range)) {
      // The target is out of reach: attack any enemy in melee reach (u.target stays the preference). Hex mode: a unit only ever hits its own target.
      const reach = this.foes(u).filter((f) => dist(u, f) <= range);
      if (reach.length) tgt = this.closestOf(u, reach);
    }
    if (!tgt || !tgt.alive || dist(u, tgt) > range) return;
    if (!bound && this.cfg.swingAbilities.length > 0) {
      // A ready swing ability (Warrior Cleave) takes this swing: same timer and windup as a normal attack, then its own cooldown starts.
      for (let i = 0; i < u.extraAbilities.length; i++) {
        if (!this.cfg.swingAbilities.includes(u.extraAbilities[i].id)) continue;
        const lock = this.swingLock(u, u.extraAbilities[i].id, tgt);
        if (this.castAbility(u, u.extraAbilities[i].id, i, false, true, lock)) { u.attackTimer -= interval; return; }
      }
    }
    if (!bound) u.attackTimer -= interval;
    this.bus.raise('AttackStarted', { attacker: u.id, target: tgt.id });
    const w = bound ? this.autoCastTime(u) : this.autoWindup(u);
    u.castScale = (bound ? this.autoCastPower(u) : 1.0) * this.autoPower(u);
    if (w > 0.0) { this.startCast(u, CastKind.Auto, w, tgt.id, tags, 0.0); return; }
    this.launchAuto(u, tgt.id, u.castScale, tags);
  }

  /** A healing spirit's pulse: heals the most hurt ally for its owner (credit and Heal Power go to the Summoner). Nobody hurt: the
   *  pulse stays ready. */
  private spiritHeal(u: Unit): void {
    const owner = this.getUnit(u.owner);
    if (!owner || !owner.alive) return;
    const interval = 1.0 / u.stats.get(StatId.AttackSpeed);
    if (u.attackTimer < interval - 1e-9) return;
    const hurt = this.lowestHpAlly(owner, true);
    if (!hurt || hurt.hp / this.maxHp(hurt) >= owner.smiteThreshold) { this.spiritSmite(u, owner, interval); return; } // nobody needs healing: like the Priest, smite
    if (dist(owner, hurt) > this.rangeOf(owner)) return;
    u.attackTimer -= interval;
    const scale = (u.greater || u.spiritKind === 'familiar' ? this.cfg.greaterSpiritHealScale * this.abilityPower('GreaterSpirit') : this.cfg.spiritHealScale * this.abilityPower('SpiritHeal'));
    this.applyHeal(owner.id, hurt.id, (kHealBase * scale + Math.max(0.0, owner.stats.get(StatId.SpiritDamage))) * u.spiritPower * (u.empowerLeft > 0.0 ? 1.0 + u.empowerAmt : 1.0), 'summon');
    if (this.cardsOn && owner.cards.has('healing_wisp')) this.cardWisp(u, owner);
  }

  /** A healing spirit with everyone at or above the Summoner's smite threshold (85%) strikes her target instead (else the closest enemy in her
   *  Range), once per pulse, for the spirit's own Damage. Credit goes to the Summoner like the heal. */
  private spiritSmite(u: Unit, owner: Unit, interval: number): void {
    const range = this.rangeOf(owner);
    let tgt = this.getUnit(owner.target);
    if (!tgt || !tgt.alive || tgt.removed || !tgt.enemy || dist(owner, tgt) > range) {
      const reach = this.foes(owner).filter((f) => !f.removed && dist(owner, f) <= range);
      tgt = reach.length ? this.closestOf(owner, reach) : undefined;
    }
    if (!tgt) return;
    u.attackTimer -= interval;
    this.launchAuto(u, tgt.id, this.autoPower(owner), DamageTag.Auto | DamageTag.Summon | DamageTag.Smite);
  }

  /** True when any living hero (the Summoner herself included) is below the smite threshold, i.e. a heal is worth casting. */
  private someoneNeedsHealing(u: Unit): boolean {
    return this.units.some((o) => !o.enemy && !o.summon && o.alive && o.hp / this.maxHp(o) < u.smiteThreshold);
  }

  /** Bloodrush's target: the enemy closest to the Barbarian that is attacking a vulnerable ally (a ranged or back-line hero), else his normal
   *  target, else the closest enemy; only enemies within bloodrushRange. */
  private bloodrushTarget(u: Unit): Unit | undefined {
    const foes = this.foes(u).filter((f) => !f.removed && dist(u, f) <= this.cfg.bloodrushRange);
    if (foes.length === 0) return undefined;
    const current = this.getUnit(u.target);
    const normal = current && current.alive && foes.includes(current) ? current : undefined;
    let best: Unit | undefined;
    let bestD = 0.0;
    for (const f of foes) {
      const victim = this.getUnit(f.target);
      const vulnerable = !!victim && victim.alive && !victim.enemy && !victim.summon && (victim.behavior === Behavior.Backline || victim.behavior === Behavior.Caster);
      if (!vulnerable) continue;
      const d = dist(u, f);
      if (!best || d < bestD) { best = f; bestD = d; }
    }
    return best ?? normal ?? this.closestOf(u, foes);
  }
  /** One tick of a Bloodrush: close on the target at the rush speed and, in reach, hit it. A target that died or went away is replaced by the
   *  next best; with none left (or out of time) the rush ends and its cooldown is refunded. */
  private advanceRush(u: Unit): void {
    u.rushLeft -= this.cfg.dt;
    let t = this.getUnit(u.rushTarget);
    if (!t || !t.alive || t.removed) {
      t = this.bloodrushTarget(u);
      u.rushTarget = t ? t.id : kNoUnit;
    }
    if (!t || u.rushLeft <= 0.0) { this.endRush(u, true); return; }
    const reach = this.rangeOf(u);
    const d = dist(u, t);
    if (d <= reach) {
      this.damageAbility = u.rushAbility;
      if (this.cardsOn && u.cards.has('chain_rush')) { t.rushMarkBy = u.id; t.rushMarkUntil = this.time + N.chainRushWindow; }
      if (this.cardsOn && u.cards.has('rampage')) { for (let h = 0; h < N.rampageHits && t.alive; ++h) this.dealDamage(u.id, t.id, u.rushValue * this.advList(u, 'rampage', N.rampageScale), DamageTag.Ability); }
      else this.dealDamage(u.id, t.id, u.rushValue, DamageTag.Ability);
      this.damageAbility = '';
      if (this.cardsOn) {
        if (u.cards.has('dragged_under') && t.alive) this.cardStun(t, N.draggedSeconds * this.rk(u, 'dragged_under'));
        if (t.alive && this.units.some((o) => !o.enemy && o.cards.has('pack_hunters'))) t.packLeft = N.packSeconds;
      }
      this.endRush(u, false);
      return;
    }
    const step = Math.min(u.moveSpeed * this.cfg.bloodrushSpeedMult * this.cfg.dt, d - reach * 0.9);
    u.x += ((t.x - u.x) / d) * step;
    u.y += ((t.y - u.y) / d) * step;
    this.clampToArena(u);
  }
  private endRush(u: Unit, refund: boolean): void {
    const name = u.rushAbility;
    u.rushLeft = 0.0;
    u.rushTarget = kNoUnit;
    if (refund) this.setTimer(u, name === u.abilityId ? -1 : u.extraAbilities.findIndex((x) => x.id === name), this.cooldownOf(name, u));
  }

  /** A healing spirit sits midway between its Summoner and the ally it will heal next (the most hurt one); with nobody hurt (or the Summoner
   *  herself hurt) it sits beside the Summoner. Inside spiritHealIdleRadius of that spot it stays put, so switching targets does not make it
   *  shuffle. It never chases enemies. */
  private moveHealSpirit(s: Unit): void {
    const o = this.getUnit(s.owner);
    if (!o || !o.alive) return;
    const hurt = this.lowestHpAlly(o, true);
    const off = this.cfg.spiritSpawnOffset;
    const other = hurt && hurt.id !== o.id ? hurt : undefined;
    const tx = other ? (o.x + other.x) * 0.5 : o.x + off, ty = other ? (o.y + other.y) * 0.5 : o.y;
    const stop = this.cfg.spiritHealIdleRadius;
    const dx = tx - s.x, dy = ty - s.y;
    const d = hypot(dx, dy);
    // Leaving the idle radius starts a walk that carries on until the spirit is well inside it, so it settles instead of creeping.
    if (d <= stop * 0.25) s.spiritWalking = false;
    else if (d > stop) s.spiritWalking = true;
    if (!s.spiritWalking) return;
    const step = Math.min(s.moveSpeed * this.cfg.dt, d);
    s.x += (dx / d) * step;
    s.y += (dy / d) * step;
    this.clampToArena(s);
  }

  /** Testing-menu multipliers (see CombatConfig). */
  private autoPower(u: Unit): number { return u.summon ? 1.0 : this.cfg.autoPowerMult.get(this.autoKey(u)) ?? 1.0; }
  private speedOf(u: Unit): number { return u.stats.get(StatId.AttackSpeed) * (u.summon ? 1.0 : this.cfg.autoSpeedMult.get(this.autoKey(u)) ?? 1.0) * (this.cardsOn ? this.cardSpeed(u) : u.slowLeft > 0.0 ? 1.0 - (u.slowAmt > 0 ? u.slowAmt : N.slowFraction) : 1.0) * (!u.enemy && !u.summon ? 1.0 + this.buffFx.attackSpeed : 1.0); }
  private abilityPower(name: string): number { return this.cfg.abilityPowerMult.get(name) ?? 1.0; }
  /** Boss phase 2's cooldown speed-up per ability (separate from the testing menu's abilityCooldownMult, which the HUD rewrites every frame). */
  private phaseCooldown = new Map<string, number>();
  private cooldownOf(name: string, u?: Unit): number {
    const base = this.cooldownBase(name, u);
    return u && name === 'RunDown' && this.cardsOn && u.cards.has('ra_quick_draw') ? Math.max(1.0, base - this.advList(u, 'ra_quick_draw', ADVE.quickDraw)) : base;   // Quick Draw
  }
  private cooldownBase(name: string, u?: Unit): number { return (u && u.activeCooldown > 0.0 && name === u.abilityId ? u.activeCooldown : this.data.findAbility(name)?.Cooldown ?? 0.0) * (this.cfg.abilityCooldownMult.get(name) ?? 1.0) * (this.phaseCooldown.get(name) ?? 1.0) + (u && this.cardsOn && name === 'ArcaneBloom' && u.cards.has('wide_bloom') ? N.wideCooldown * this.rk(u, 'wide_bloom') : 0.0); }

  /** The unit's basic attack timing as the tables hold it, for the laboratory: a cast time (casters) or a windup, in seconds. */
  attackCastOf(u: Unit): { key: string; cast: boolean; seconds: number } {
    const key = this.autoKey(u), cast = this.cfg.autoCastTimes.has(key);
    return { key, cast, seconds: (cast ? this.cfg.autoCastTimes : this.cfg.autoWindups).get(key) ?? 0 };
  }
  /** The unit's base auto cast time when it is cast-bound right now (listed in autoCastTimes and the time scale is on), else 0. */
  private autoCastBase(u: Unit): number {
    if (u.summon || this.cfg.castTimeScale <= 0.0) return 0.0;
    const base = this.cfg.autoCastTimes.get(this.autoKey(u));
    return base !== undefined && base > 0.0 ? base : 0.0;
  }
  /** Seconds one auto cast takes now: base x (class base AttackSpeed / current AttackSpeed), so AttackSpeed upgrades act as cast speed. */
  private autoCastTime(u: Unit, healSeconds?: number): number {
    const baseAs = Math.max(1e-6, u.stats.getBase(StatId.AttackSpeed));
    const speed = healSeconds !== undefined ? u.stats.get(StatId.AttackSpeed) * (this.cfg.autoHealSpeedMult.get(this.kitKey(u)) ?? 1.0) : this.speedOf(u);
    return this.cfg.castTimeScale * (healSeconds ?? this.autoCastBase(u)) * baseAs / speed;
  }
  /** Damage and heal multiplier of a cast-bound auto: base cast time x class base AttackSpeed, so a longer base cast hits harder and the
   *  class's DPS (and healing per second) stays what ClassData says. Not scaled by AttackSpeed or by the testing time scale. */
  private autoCastPower(u: Unit, seconds = this.autoCastBase(u)): number {
    return seconds * Math.max(1e-6, u.stats.getBase(StatId.AttackSpeed));
  }
  /** An auto hit: a projectile when the unit is a projectile caster and flight time is on, else damage right now. */
  // ------------------------------------------------------------------ roster passives (data/PassiveData.csv: a trigger, then effect rows)
  /** The unit that set off the passive being applied (TriggerUnit), kNoUnit otherwise. */
  private passiveTrigger: UnitId = kNoUnit;
  private inPassive = false;
  private firePassive(u: Unit, p: PassiveState, trigger: UnitId = kNoUnit, quiet = false): void {
    if (!u.alive || u.removed || u.hp <= 0.0 || p.icd > 1e-9) return;   // hp 0: the killing blow's DamageDealt arrives before kill()
    const effects = this.passiveEffects(p.row.Id);
    if (effects.length === 0) return;
    const was = this.passiveTrigger, forcing = this.forcingCast, inside = this.inPassive;
    this.passiveTrigger = trigger;
    this.forcingCast = true;   // a passive's SelfIfEnemyInRange row never waits like a cast does
    this.inPassive = true;
    const restore = (): void => { this.passiveTrigger = was; this.forcingCast = forcing; this.inPassive = inside; };
    if (this.effectTargets(u, effects[0]).length === 0) { restore(); return; }   // nothing in reach: the cooldown is not spent
    p.icd = p.row.InternalCooldown;
    if (!quiet) this.note(`${this.label(u)} passive ${p.row.Name}`);
    for (const eff of effects) this.applyEffect(u, eff);
    restore();
    if (this.cardsOn) this.essPassiveFired(u, p.row.Id);
  }
  /** A passive's effect rows: every AbilityEffectData row whose AbilityId is the passive (passives have no AbilityData row). */
  private passiveEffects(id: string): AbilityEffectRow[] {
    let rows = this.passiveRows.get(id);
    if (!rows) this.passiveRows.set(id, (rows = this.data.effects.filter((e) => e.AbilityId === id).sort((a, b) => a.Order - b.Order)));
    return rows;
  }
  private readonly passiveRows = new Map<string, AbilityEffectRow[]>();
  /** WhileBelowHealth: how long one application lasts (its shortest row duration, 1 s for rows without one). */
  private passiveHold(id: string): number {
    let s = Infinity;
    for (const e of this.passiveEffects(id)) s = Math.min(s, e.Duration > 0.0 ? e.Duration : 1.0);
    return s === Infinity ? 1.0 : s;
  }
  private eachPassive(u: Unit | undefined, trigger: PassiveRow['Trigger'], fn: (p: PassiveState) => void): void {
    if (!u || u.enemy || u.summon || !u.alive || u.hp <= 0.0) return;
    for (const p of u.passives) if (p.row.Trigger === trigger) fn(p);
  }
  private subscribePassives(): void {
    const bus = this.bus;
    bus.subscribe('FightStarted', () => {
      for (const u of this.units) this.eachPassive(u, 'FightStart', (p) => this.firePassive(u, p));
    });
    bus.subscribe('DamageDealt', (ev) => {
      const s = this.getUnit(ev.source), t = this.getUnit(ev.target);
      if (!s || !t || ev.amount <= 0.0) return;
      if ((ev.tags & DamageTag.Auto) && !(ev.tags & (DamageTag.Summon | DamageTag.Card)) && t.enemy) {   // an Essence's extra hit is not an attack
        this.eachPassive(s, 'EveryNthAttack', (p) => {
          const over = p.row.Id === 'Overcharge' && this.cardsOn;
          if (over && s.ess.weaveLeft > 0) { --s.ess.weaveLeft; this.firePassive(s, p); return; }   // Spellweave: every bolt bursts
          const n = over && s.cards.has('c_quick_charge') ? ESS.quickChargeEvery : Math.max(1, Math.round(p.row.TriggerValue));
          if (++p.count >= n) { p.count = 0; this.firePassive(s, p); }
        });
      }
      if (s.enemy) this.eachPassive(t, 'OnHitTaken', (p) => this.firePassive(t, p, s.id));
    });
    bus.subscribe('UnitDied', (ev) => {
      const v = this.getUnit(ev.unit);
      if (!v) return;
      if (v.enemy) { const k = this.getUnit(ev.killer); this.eachPassive(k, 'OnKill', (p) => this.firePassive(k!, p, v.id)); return; }
      if (v.summon) return;
      for (const a of this.units) if (a.id !== v.id) this.eachPassive(a, 'OnAllyFall', (p) => this.firePassive(a, p, v.id));
    });
    bus.subscribe('HealApplied', (ev) => {
      if (ev.effectiveAmount <= 0.0 || ev.source === ev.target) return;
      const s = this.getUnit(ev.source);
      this.eachPassive(s, 'OnHealGiven', (p) => this.firePassive(s!, p, ev.target));
    });
    bus.subscribe('AbilityCast', (ev) => {
      const c = this.getUnit(ev.caster);
      if (c && ev.abilityId === c.abilityId) this.eachPassive(c, 'OnAbilityCast', (p) => this.firePassive(c, p));
    });
  }
  /** Per tick: internal cooldowns, Periodic, and the health-line triggers. */
  private tickPassives(u: Unit, dt: number): void {
    const frac = u.hp / this.maxHp(u);
    for (const p of u.passives) {
      if (p.icd > 0.0) p.icd = Math.max(0.0, p.icd - dt);
      const line = p.row.TriggerValue;
      switch (p.row.Trigger) {
        case 'Periodic':
          p.count += dt;
          if (p.count + 1e-9 >= Math.max(dt, line)) { p.count = 0.0; this.firePassive(u, p); }
          break;
        case 'OnceBelowHealth':
          if (!p.spent && frac < line) { p.spent = true; this.firePassive(u, p); }
          break;
        case 'WhileBelowHealth':   // re-applied just before its rows lapse, so the buff holds while below the line and never stacks
          p.left = Math.max(0.0, p.left - dt);
          if (frac < line && p.left <= dt + 1e-9) {
            this.firePassive(u, p);
            p.left = Math.max(dt, this.passiveHold(p.row.Id) - dt);
          }
          break;
        case 'Aura':   // positional passives: re-applied every TriggerValue seconds (0.25 when unset) while their first row finds a target
          p.left -= dt;
          if (p.left <= 1e-9) { p.left = line > 0.0 ? line : 0.25; this.firePassive(u, p, kNoUnit, true); }
          break;
        case 'AllyBelowHealth':
          for (const a of this.units) {   // no array per tick (this runs every tick for Bram, a starter)
            if (a.id === u.id || !a.alive || a.summon || a.enemy !== u.enemy) continue;
            const low = a.hp / this.maxHp(a) < line, was = p.below.includes(a.id);
            if (low && !was && p.icd <= 1e-9) { p.below.push(a.id); this.firePassive(u, p, a.id); }
            else if (!low && was) p.below = p.below.filter((x) => x !== a.id);
          }
          break;
        default: break;
      }
    }
  }

  /** A passive that procs every Nth swing (Steel Arc): on the Nth swing the passive's effects land with it (nothing close by, nothing happens). */
  private passiveSwing(u: Unit): void {
    let n = this.cfg.passiveSwingEvery.get(u.passiveId) ?? 0;
    if (n > 0 && u.cards.has('steel_storm') && this.rankOf(u, 'steel_storm') >= 3) n = N.steelStormEvery;   // the faster trigger is the Rank III payoff
    if (n <= 0 || u.summon) return;
    if (++u.swingCount % n !== 0) return;
    const effects = this.sortedEffects(u.passiveId);
    if (effects.length === 0 || this.effectTargets(u, effects[0]).length === 0) return;
    this.bus.raise('AbilityCast', { caster: u.id, abilityId: u.passiveId });
    const was = this.forcingCast;
    this.forcingCast = true;
    for (const eff of effects) this.applyEffect(u, eff);
    this.forcingCast = was;
  }

  /** Primal Fury: while the hero is below the passive's health fraction its effect rows are re-applied just before they lapse (the rows' short Duration), so they never stack. */
  private updateLowHealthPassive(u: Unit, dt: number): void {
    const base = this.cfg.lowHealthPassives.get(u.passiveId);
    if (base === undefined) return;
    if (u.furyLeft > 0.0) u.furyLeft = Math.max(0.0, u.furyLeft - dt);
    const price = u.cards.has('blood_price');
    const below = price ? base + (N.priceBelow - base) * this.rk(u, 'blood_price') : base;
    const frac = u.hp / this.maxHp(u);
    if (frac >= below - 1e-9 && !(u.furyForce > 0.0)) return;
    if (price && frac < below) u.hp = Math.max(1.0, u.hp - N.priceDrain * this.maxHp(u) * dt);
    if (u.cards.has('thick_skin')) { u.dmgReduction = Math.max(u.dmgReduction, N.thickReduction * this.rk(u, 'thick_skin')); u.dmgReductionLeft = Math.max(u.dmgReductionLeft, 0.6); }
    if (u.furyLeft > dt + 1e-9) return;
    const effects = this.sortedEffects(u.passiveId);
    if (effects.length === 0) return;
    this.effValueMult = u.cards.has('undying_fury') && frac < N.undyingBelow ? 1.0 + this.rk(u, 'undying_fury') : 1.0;
    for (const eff of effects) this.applyEffect(u, eff);
    this.effValueMult = 1.0;
    u.furyLeft = Math.max(...effects.map((e) => e.Duration));
  }

  private launchAuto(u: Unit, targetId: UnitId, scale: number, tags: number): void {
    if (this.cardsOn && u.cards.size > 0) this.cardLaunch(u, targetId);
    if (u.passiveId !== '') {
      this.passiveSwing(u);
      const m = this.cfg.momentum;
      if (m && u.passiveId === 'ArcaneMomentum') {   // Arcane Momentum: the same target again builds damage, a new one starts over
        const over = u.cards.has('overcharged_momentum');
        u.momentumStacks = u.momentumTarget === targetId || (over && u.momentumTarget !== kNoUnit) ? Math.min(over ? m.max + Math.round((N.overStacks - m.max) * this.rankOf(u, 'overcharged_momentum') / 3) : m.max, u.momentumStacks + 1) : 0;
        u.momentumTarget = targetId;
        scale *= 1.0 + m.perStack * u.momentumStacks;
      }
    }
    if (this.cfg.projectileSpeed > 0.0 && this.cfg.projectileUnits.includes(this.autoKey(u))) {
      this.projectiles.push({ id: this.nextProjectileId++, source: u.id, target: targetId, x: u.x, y: u.y, scale, tags });
      return;
    }
    this.dealDamage(u.id, targetId, scale, tags);
  }
  private advanceProjectiles(): void {
    if (this.projectiles.length === 0) return;
    const step = this.cfg.projectileSpeed * this.cfg.dt;
    const kept: Projectile[] = [];
    for (const p of this.projectiles) {
      const tgt = this.getUnit(p.target);
      if (!tgt || !tgt.alive || tgt.removed) { const src = this.getUnit(p.source); if (src) ++src.lostBolts; continue; } // the target died in flight: the bolt is lost
      const dx = tgt.x - p.x, dy = tgt.y - p.y;
      const d = hypot(dx, dy);
      if (d <= step) { this.dealDamage(p.source, p.target, p.scale, p.tags); continue; }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      kept.push(p);
    }
    this.projectiles = kept; // a landing hit launches nothing, so nothing is added while the loop runs
  }

  // ------------------------------------------------------------------ casts and windups
  private autoWindup(u: Unit): number {
    if (u.summon) return 0.0;
    const w = this.cfg.autoWindups.get(this.autoKey(u));
    if (w === undefined || w <= 0.0) return 0.0;
    return Math.max(0.0, this.cfg.castTimeScale) * w * (u.elite || u.boss ? this.cfg.eliteWindupFactor : 1.0);
  }
  private abilityCastTime(u: Unit, abilityName: string): number {
    if (u.summon) return 0.0;
    const w = this.cfg.abilityCastTimes.get(abilityName);
    if (w === undefined || w <= 0.0) return 0.0;
    const less = this.cardsOn && abilityName === 'AimedShot' && u.cards.has('sh_steady_breath') ? ADVE.steadyBreath * this.rk(u, 'sh_steady_breath') : 0.0;   // Steady Breath
    return Math.max(0.0, this.cfg.castTimeScale) * (less > 0.0 ? Math.max(0.1, w - less) : w) * (this.cfg.abilityCastMult.get(abilityName) ?? 1.0) * (u.elite || u.boss ? this.cfg.eliteWindupFactor : 1.0);
  }
  private startCast(u: Unit, kind: CastKind, seconds: number, target: UnitId, tags: number, heal: number): void {
    u.castKind = kind;
    u.castLeft = u.castTotal = seconds;
    u.castTarget = target;
    u.castTags = tags;
    u.castHeal = heal;
  }
  /** Counts the cast down; at zero the action lands against whatever is true NOW (a target that died meanwhile fizzles it). */
  private advanceCast(u: Unit): void {
    if (this.cfg.fizzleOnTargetDeath && (u.castKind === CastKind.Auto || u.castKind === CastKind.AutoHeal)) {
      const aim = this.getUnit(u.castTarget);
      if (!aim || !aim.alive || aim.removed) {   // fizzles now, so the next one can start on a new target
        const interval = 1.0 / this.speedOf(u);
        u.castKind = CastKind.None;
        u.castLeft = 0.0;
        ++u.fizzles;
        u.attackTimer = Math.min(u.attackTimer + interval, interval + this.cfg.dt);   // refunded
        return;
      }
    }
    u.castLeft -= this.cfg.dt;
    if (u.castLeft > 1e-9) return;
    const kind = u.castKind;
    u.castKind = CastKind.None;
    u.castLeft = 0.0;
    const interval = 1.0 / this.speedOf(u);
    const t = this.getUnit(u.castTarget);
    const targetOk = !!t && t.alive && !t.removed;
    if (kind === CastKind.Auto) {
      if (!targetOk) { ++u.fizzles; u.attackTimer = Math.min(u.attackTimer + interval, interval + this.cfg.dt); return; } // fizzle: refunded
      this.launchAuto(u, t!.id, u.castScale, u.castTags);
    } else if (kind === CastKind.AutoHeal) {
      if (!targetOk || t!.hp >= this.maxHp(t!) - 1e-9) { ++u.fizzles; u.attackTimer = Math.min(u.attackTimer + interval, interval + this.cfg.dt); return; }
      const hb = this.cardsOn ? this.essMendBase(u, t!, u.castHeal) : u.castHeal;
      this.applyHeal(u.id, t!.id, hb, 'basic');
      if (this.cardsOn) { this.cardAutoHeal(u, t!.id); this.essAfterMend(u, t!, hb); }
    } else if (kind === CastKind.Ability) {
      this.resolveAbilityCast(u);
    }
  }

  // ------------------------------------------------------------------ abilities (effects as data)
  private triggerAllows(u: Unit): boolean {
    switch (u.trigger) {
      case 'OnCooldown': return true;
      case 'SaveForBossOrElite':
        return this.units.some((o) => o.enemy && o.alive && (o.elite || o.boss));
      case 'PackIsLarge': return this.countAliveEnemies() >= 3;
      case 'AllyIsLow':
        return this.units.some((o) => !o.enemy && !o.summon && o.alive && o.hp / this.maxHp(o) < this.cfg.allyLowThreshold);
    }
    return true;
  }

  /** An ability behavior (step 8, Save for clusters) holds a ready damaging ability until its condition is true, and lets it go once it
   *  has waited `holdSeconds`, so no ability sits idle for good. The first equipped ability behavior decides. */
  /** A signature fires when its condition holds, or once it has waited ready for its HoldSeconds (0: never); never with no enemy on the field. */
  /** Death Defiance: the first blow that would kill a hero holding it, once per fight, leaves 1 health and nothing gets through for the ability's
   *  effect row's seconds (AbilityEffectData DeathDefiance_1). */
  private defianceCheck(u: Unit): boolean {
    if (u.signatureAbility !== 'DeathDefiance' || u.defianceUsed || !u.alive) return false;
    u.defianceUsed = true;
    const effects = this.sortedEffects('DeathDefiance');
    if (effects.length > 0) this.raiseAbilityCast(u, 'DeathDefiance', effects[0]);
    for (const eff of effects) this.applyEffect(u, eff);   // the row's Stat 'Defiance' sets defianceLeft
    return true;
  }
  private signatureAllows(u: Unit, abilityId: string): boolean {
    const own = signatureOfAbility(abilityId);
    const foes = this.foes(u).filter((f) => !f.removed);
    if (!own || foes.length === 0) return false;
    const b = this.signatureBehavior(u);
    const sig = b ? { trigger: b.trigger, triggerValue: b.triggerValue, triggerRadius: b.triggerRadius, holdSeconds: b.holdSeconds } : own;   // an equipped signature behavior says when
    if (this.cfg.tacticBook.rules.conditions[sig.trigger]?.(this.tacticContext(u, foes), sig.triggerValue, sig.triggerRadius)) { u.holdSince.delete(abilityId); return true; }
    if (sig.holdSeconds <= 0.0) return false;
    const since = Math.min(this.time, u.holdSince.get(abilityId) ?? this.time);
    u.holdSince.set(abilityId, since);
    if (this.time - since >= sig.holdSeconds - 1e-9) return true;   // the clock is cleared when the cast really starts (castAbility), so a release with nothing in reach is kept
    return false;
  }
  /** The equipped behavior made for this hero's chosen signature, if any. */
  private signatureBehavior(u: Unit): Tactic | undefined {
    const sig = signatureOfAbility(u.signatureAbility);
    return sig ? this.tacticsOf(u).find((x) => x.signature === sig.id) : undefined;
  }
  private tacticAllowsAbility(u: Unit, abilityId: string): boolean {
    const held = this.tacticsOf(u).find((x) => x.channels.includes('ability') && (x.side === 'both' || (x.side === 'enemy') === u.enemy));
    if (!held || !this.sortedEffects(abilityId).some((e) => e.Type === 'Damage')) return true;
    const foes = this.foes(u);
    if (foes.length === 0) return true;
    if (this.cfg.tacticBook.rules.conditions[held.trigger]?.(this.tacticContext(u, foes), held.triggerValue, held.triggerRadius)) { u.holdSince.delete(abilityId); return true; }
    const since = Math.min(this.time, u.holdSince.get(abilityId) ?? this.time);   // a clock left from a longer-gone fight never reads in the future
    u.holdSince.set(abilityId, since);
    if (this.time - since >= held.holdSeconds - 1e-9) { u.holdSince.delete(abilityId); return true; }
    return false;
  }

  /** A negative value is "not configured" (-1 = TBD in data): warns once and the effect is skipped. */
  private resolveValue(eff: AbilityEffectRow): { value: number; duration: number } | undefined {
    const value = eff.Value;
    let duration = eff.Duration;
    const needsDuration = eff.Type === 'ApplyModifier' || eff.Type === 'SpawnSummon';
    const spiritStat = eff.Type === 'SpawnSummon';
    // -1 means "not configured"; a roster passive may LOWER a stat with any other negative ApplyModifier value (Least Effort, Disarming Smile).
    const unset = eff.Type === 'ApplyModifier' ? value === -1 || (value < 0.0 && !passiveById(eff.AbilityId) && eff.AbilityId !== 'Challenge') : value < 0.0;
    if (unset || (needsDuration && duration < 0.0 && !spiritStat)) {
      this.warnNotConfigured(eff.Name);
      return undefined;
    }
    if (duration < 0.0) duration = 0.0;
    return { value, duration };
  }
  private warnNotConfigured(effectName: string): void {
    if (this.warnedEffects.includes(effectName)) return;
    this.warnedEffects.push(effectName);
    this.note(`WARNING: effect ${effectName} is not configured in data (-1): it does nothing`);
  }

  /** One hex apart (the next ring is 1.73 hex spacings away, so 1.25 leaves room for a unit that is mid-step). */
  private adjacent(a: Unit, b: Unit): boolean { return dist(a, b) <= kHexSpacing * 1.25; }
  /** Shadowstep's target and the hex she lands on: the weakest enemy in reach with a free hex beside it (the hex nearest her). */
  private leapVictim(u: Unit, eff: AbilityEffectRow, skip: readonly UnitId[] = [], strongest = false): Unit | undefined {
    const hexes = (eff.Duration >= 1.0 ? Math.round(eff.Duration) : 2) + (this.cardsOn && u.cards.has('r_long_shadow') ? 1 : 0);   // Long Shadow: a hex farther
    const reach = hexes * kHexSpacing * 1.001;
    const pinFirst = this.cardsOn && u.cards.has('s_shadow_pin');   // Shadow Pin: an enemy pinned by Pinning Shot comes first
    let best: Unit | undefined;
    for (const f of this.foes(u)) {
      if (f.removed || f.summon || skip.includes(f.id) || dist(u, f) > reach) continue;
      if (!this.adjacent(u, f) && !this.leapSpot(u, f)) continue;
      const pinned = pinFirst && f.ess.pinLeft > 0.0, bestPinned = pinFirst && !!best && best.ess.pinLeft > 0.0;
      if (strongest) { if (!best || f.hp > best.hp + 1e-9) best = f; continue; }   // Challenge picks the enemy with the most health
      if (!best || (pinned && !bestPinned) || (pinned === bestPinned && f.hp < best.hp - 1e-9)) best = f;
    }
    return best;
  }
  private leapSpot(u: Unit, t: Unit): { x: number; y: number } | undefined {
    if (!this.cfg.hexMovement) {   // free movement: just short of the target on her side
      const d = Math.max(1.0, dist(u, t)), off = Math.min(d, this.cfg.separation);
      return { x: t.x + ((u.x - t.x) / d) * off, y: t.y + ((u.y - t.y) / d) * off };
    }
    const taken = this.hexTaken(u), room = this.hexRoom();
    let best: Hex | undefined, bd = Infinity;
    for (const h of hexNeighbours(worldToHex(t.x, t.y))) {
      const k = hexKey(h);
      if (!room.has(k) || taken.has(k)) continue;
      const c = hexCenter(h), d = hypot(c.x - u.x, c.y - u.y);
      if (d < bd - 1e-9) { bd = d; best = h; }
    }
    return best ? hexCenter(best) : undefined;
  }
  private effectTargets(u: Unit, eff: AbilityEffectRow): Unit[] {
    const list = this.effectTargetsOf(u, eff);
    return this.inPassive ? list.filter((t) => t.hp > 0.0) : list;   // a passive set off by a killing blow never aims at the unit dying in it
  }
  private effectTargetsOf(u: Unit, eff: AbilityEffectRow): Unit[] {
    // A signature behavior with a selector of its own says whom (or where) its signature aims at.
    let sel = (eff.AbilityId === u.signatureAbility ? this.signatureBehavior(u)?.selector : '') || eff.TargetSelector;
    // Mark the healer with no healer or archer left: the mark is aimed as usual, so it is not lost.
    if ((sel === 'SupportFoe' || sel === 'SupportUnder50') && !this.foes(u).some((f) => f.alive && !f.removed && !f.summon && !f.objective && (f.healer || f.archer))) sel = eff.TargetSelector;
    const range = this.rangeOf(u);
    if (sel === 'Self') return [u];
    if (sel === 'SelfIfKinFallen') return this.units.some((o) => o !== u && o.enemy === u.enemy && o.name === u.name && !o.alive) ? [u] : [];   // Pack Fury
    const below = /^AlliesBelow(\d+)$/.exec(sel);
    if (below) return this.allies(u).filter((a) => a.hp / this.maxHp(a) * 100 < Number(below[1]));   // Second Dawn: allies under that share of health
    if (sel === 'ShockedEnemies') return this.foes(u).filter((f) => !f.removed && !f.summon && !f.objective && f.shockLeft > 0.0);   // Stormbind
    if (sel === 'SelfGround') { this.lastGround = { x: u.x, y: u.y }; return [u]; }   // a zone under the caster
    if (sel === 'SelfIfEnemyInRange') {
      // In OnCooldown mode only cast with an enemy inside the caster's Range; other trigger modes and forced casts skip it.
      if (this.forcingCast || (u.trigger !== 'OnCooldown')) return [u];
      const reach = Math.max(range, this.cfg.selfCastRange);
      for (const f of this.foes(u)) if (dist(u, f) <= reach) return [u];
      return [];
    }
    if (sel === 'AllAllies') return this.allies(u);
    if (sel === 'Kin') {   // Pack Howl: every unit of the caster's kind (the same shown name)
      const kind = (x: Unit): string => this.data.findEnemy(x.name)?.DisplayName || x.name;
      return this.allies(u).filter((a) => kind(a) === kind(u));
    }
    if (sel === 'FoeCluster') {   // Grasping Roots: the ground where most of the other side stands together, anywhere in the room
      const radius = this.hexRadiusOf(eff.AbilityId, 0), pool = this.foes(u).filter((f) => !f.removed && !f.summon && !f.objective);
      let best: Unit | undefined, bestN = 0;
      for (const c of pool) { const n = pool.filter((f) => hypot(f.x - c.x, f.y - c.y) <= radius).length; if (n > bestN) { best = c; bestN = n; } }
      if (!best) return [];
      this.lastGround = { x: best.x, y: best.y };
      return [best];
    }
    // Divine Sanctuary and its behavior (ground) and Bastion for the back (BackAlly): the most hurt ally of one group, the front line (melee, never
    // the caster) or those fighting from range. Ground goes to the most hurt ally of all when nobody in the group is under the signature's line.
    if (sel === 'FrontGround' || sel === 'BackGround' || sel === 'BackAlly') {
      const share = (a: Unit): number => a.hp / this.maxHp(a);
      const most = (list: Unit[]): Unit | undefined => list.reduce<Unit | undefined>((best, a) => (!best || share(a) < share(best) - 1e-9 ? a : best), undefined);
      const all = this.allies(u).filter((a) => !a.summon && a.alive), melee = sel === 'FrontGround';
      let t = most(all.filter((a) => (this.rangeOf(a) <= this.cfg.tankMeleeFirstRange) === melee && !(melee && a === u)));
      const line = (signatureOfAbility(u.signatureAbility)?.triggerRadius ?? 0) / 100;
      if (sel !== 'BackAlly' && (!t || share(t) >= line)) t = most(all) ?? t;
      t = t ?? u;
      if (sel !== 'BackAlly') this.lastGround = { x: t.x, y: t.y };
      return [t];
    }
    if (sel === 'SupportFoe' || sel === 'SupportUnder50') {   // Mark the healer, Sentence the back line: a healer, else an archer; the weakest of them
      const pool = this.foes(u).filter((f) => f.alive && !f.removed && !f.summon && !f.objective && (f.healer || f.archer) && (sel === 'SupportFoe' || f.hp / this.maxHp(f) < 0.5));
      let best: Unit | undefined;
      for (const f of pool) if (!best || (f.healer && !best.healer) || (f.healer === best.healer && f.hp < best.hp - 1e-9)) best = f;
      return best ? [best] : [];
    }
    if (sel === 'OwnSpirits') return this.units.filter((s) => s.summon && s.alive && !s.removed && s.owner === u.id);
    const real = (): Unit[] => this.foes(u).filter((f) => f.alive && !f.removed && !f.summon && !f.objective);
    if (sel === 'WeakestFoe') { let best: Unit | undefined; for (const f of real()) if (!best || f.hp < best.hp - 1e-9) best = f; return best ? [best] : []; }
    const under = /^FoeUnder(\d+)$/.exec(sel);
    if (under) {   // Death Sentence: a boss, else an elite, else the weakest, among those under that share of health
      const rank = (f: Unit): number => (f.boss ? 2 : f.elite ? 1 : 0);
      let best: Unit | undefined;
      for (const f of real()) if (f.hp / this.maxHp(f) * 100 < Number(under[1]) && (!best || rank(f) > rank(best) || (rank(f) === rank(best) && f.hp < best.hp - 1e-9))) best = f;
      return best ? [best] : [];
    }
    if (sel === 'BestLine') {   // Piercing Horizon: the ray that pierces the most enemies, the farthest on a tie; the row's Duration is its half-width in hexes
      const all = real();
      let best: Unit[] = [], far = 0.0;
      for (const end of all) {
        const line = lineFoes(u, end, all, eff.Duration);
        const d = dist(u, end);
        if (line.length > best.length || (line.length === best.length && d > far + 1e-9)) { best = line; far = d; }
      }
      return best.sort((a, b) => dist(u, a) - dist(u, b));
    }
    if (sel === 'DangerousFoe') {   // Hunter's Mark: a boss, else an elite, else the enemy with the most health
      let best: Unit | undefined;
      const rank = (f: Unit): number => (f.boss ? 2 : f.elite ? 1 : 0);
      for (const f of this.foes(u)) if (!f.removed && !f.summon && !f.objective && (!best || rank(f) > rank(best) || (rank(f) === rank(best) && f.hp > best.hp + 1e-9))) best = f;
      return best ? [best] : [];
    }
    if (sel === 'RunDownTarget') {   // Run Down: the enemy healer, else an archer, else the one farthest from the Ranger, among those it can reach by stepping
      const reach = this.rangeOf(u) + this.runDownHexes(u, eff) * kHexSpacing * 1.001;
      const hexes = this.runDownHexes(u, eff);
      const all = this.foes(u).filter((f) => !f.removed && !f.summon && dist(u, f) <= reach && this.chaseSpot(u, f, hexes) !== undefined);   // only one she can find a firing spot for
      const pool = all.some((f) => f.healer) ? all.filter((f) => f.healer) : all.some((f) => f.archer) ? all.filter((f) => f.archer) : all;
      let best: Unit | undefined;
      for (const f of pool) if (!best || dist(u, f) > dist(u, best) + 1e-9) best = f;
      return best ? [best] : [];
    }
    if (sel === 'ChallengeTarget') {   // Challenge: the enemy with the most health within the row's Duration in hexes
      const t = this.leapVictim(u, eff, [], true);
      return t ? [t] : [];
    }
    if (sel === 'AimedTarget') {   // Aimed Shot: a healer, then an archer, then the enemy with the most health, anywhere in the room (the closest breaks a tie)
      const all = this.foes(u).filter((f) => !f.removed && !f.summon);
      const pool = all.some((f) => f.healer) ? all.filter((f) => f.healer) : all.some((f) => f.archer) ? all.filter((f) => f.archer) : all;
      let best: Unit | undefined;
      for (const f of pool) if (!best || f.hp > best.hp + 1e-9 || (Math.abs(f.hp - best.hp) <= 1e-9 && dist(u, f) < dist(u, best) - 1e-9)) best = f;
      return best ? [best] : [];
    }
    if (sel === 'AttackTarget') {   // roster passives: the enemy the unit is attacking
      const t = this.getUnit(u.target);
      return t && t.alive && !t.removed && t.enemy !== u.enemy && (!u.enemy || dist(u, t) <= range) ? [t] : [];   // an enemy's (Web Shot) needs the hero in its range
    }
    if (sel === 'TriggerUnit') {   // roster passives: who set the trigger off (the attacker, the hurt or healed ally); striking back needs the attacker in reach
      const t = this.getUnit(this.passiveTrigger);
      if (!t || !t.alive || t.removed) return [];
      return t.enemy !== u.enemy && dist(u, t) > range * 1.5 ? [] : [t];
    }
    // Positional selectors (new-player session, Dec 9): "next to" is one hex (a little slack for units mid-step).
    if (sel === 'AdjacentAllies') return this.allies(u).filter((a) => a.id !== u.id && this.adjacent(u, a));
    if (sel === 'SelfIfNoEnemyAdjacent') return (this.cardsOn && u.cards.has('a_unshaken') ? this.aimOn(u) : !this.foes(u).some((f) => !f.removed && !f.summon && this.adjacent(u, f))) ? [u] : [];
    if (sel === 'SelfIfNoAllyAdjacent') return this.allies(u).some((a) => a.id !== u.id && this.adjacent(u, a)) ? [] : [u];
    if (sel === 'AllAlliesIfOneLow') {   // Soothing Wave: every ally, but only once one is below the row's Duration column (a health share; 0.7 when unset)
      const line = (eff.Duration > 0.0 && eff.Duration < 1.0 ? eff.Duration : 0.7) + (this.cardsOn && eff.AbilityId === 'SoothingWave' && u.cards.has('h_watchful_eye') ? ESS.watchfulAdd * this.rk(u, 'h_watchful_eye') : 0.0);
      const all = this.allies(u);
      return all.some((a) => a.hp / this.maxHp(a) < line) ? all : [];
    }
    if (sel === 'LeapTarget') {   // Shadowstep: the weakest enemy within the row's Duration in hexes (2 when unset) with a free hex beside it
      const t = this.leapVictim(u, eff);
      return t ? [t] : [];
    }
    if (sel === 'AlliesAroundSelf') {   // Aegis Domain: this unit and every ally within the ability's radius of it
      const radius = this.scaledRadius(eff.AbilityId, eff, 1.0);
      return this.allies(u).filter((a) => a === u || dist(u, a) <= radius);
    }
    if (sel === 'LowestAlly') {
      let best: Unit | undefined;
      for (const a of this.allies(u)) if (!best || a.hp / this.maxHp(a) < best.hp / this.maxHp(best) - 1e-9) best = a;
      return best ? [best] : [];
    }
    const foes = this.foes(u);
    if (sel === 'AllEnemies') return foes;
    if (sel === 'AreaAtPoint') {
      // Arcane Bloom: every enemy within the radius (Duration column) of a point on the ground. The caster
      // aims at the enemy in Range that has the most enemies around it.
      const radius = this.scaledRadius(eff.AbilityId, eff, this.areaMult(u, eff.AbilityId));
      let p = this.groundPoint;
      if (!p) {
        let bestN = 0;
        for (const c of foes) {
          if (dist(u, c) > range) continue;
          let n = 0;
          for (const f of foes) if (hypot(f.x - c.x, f.y - c.y) <= radius) ++n;
          if (n > bestN) { bestN = n; p = { x: c.x, y: c.y }; }
        }
        if (!p) return [];
      }
      if (this.cfg.hexMovement) { const hc = hexCenter(worldToHex(p.x, p.y)); p = { x: hc.x, y: hc.y }; }   // hex mode: the strike lands on a hex
      this.lastGround = p;
      return foes.filter((f) => hypot(f.x - p!.x, f.y - p!.y) <= radius);
    }
    if (sel === 'AreaAroundSelf') {
      // Warrior Cleave: every enemy within a radius of the CASTER (the effect row's Duration; <= 0 falls back to areaRadius).
      const radius = this.scaledRadius(eff.AbilityId, eff, this.areaMult(u, eff.AbilityId));
      return foes.filter((f) => dist(u, f) <= radius);
    }
    if (sel === 'CurrentTarget') {
      // The unit the swing was aimed at when it began (castTarget); it must still be alive and within a little more than reach when the bar fills.
      const t = this.getUnit(u.castTarget);
      return t && t.alive && !t.removed && dist(u, t) <= range * 1.5 ? [t] : [];
    }
    if (sel === 'RushTarget') {
      const t = this.bloodrushTarget(u);
      return t ? [t] : [];
    }
    const hexReach = this.cfg.hexMovement ? this.cfg.abilityHexReach.get(eff.AbilityId) ?? kDefaultAbilityHexReach[eff.AbilityId] : undefined;
    let reach = hexReach !== undefined ? Math.max(1, Math.round(hexReach)) * kHexSpacing * 1.001 : range * (this.cfg.hexMovement ? 1 : this.cfg.abilityReachMult.get(eff.AbilityId) ?? 1);
    if (eff.AbilityId === 'PinningShot' && this.cardsOn && u.cards.has('a_eagle_eye')) reach = Math.max(reach, this.pinReach(u));   // Eagle Eye: a hex farther
    const inRange = foes.filter((f) => dist(u, f) <= reach);
    if (inRange.length === 0) return [];
    if (sel === 'WeakestEnemy') {
      let best = inRange[0];
      for (const f of inRange) if (f.hp < best.hp - 1e-9) best = f;
      return [best];
    }
    if (sel === 'StrongestEnemy') {   // Shield Breaker: the enemy with the most health in reach (a boss or elite first)
      let best = inRange[0];
      const rank = (f: Unit): number => (f.boss ? 2 : f.elite ? 1 : 0);
      for (const f of inRange) if (!f.summon && !f.objective && !f.removed && (best.summon || best.objective || rank(f) > rank(best) || (rank(f) === rank(best) && f.hp > best.hp + 1e-9))) best = f;
      return [best];
    }
    if (sel === 'ClosestEnemy') return [this.closestOf(u, inRange)!];
    if (sel === 'ChainTarget') {   // Arc Lightning: the caster's target when it is in reach, else the closest enemy in reach
      const t = this.getUnit(u.target);
      return [t && t.alive && !t.removed && t.enemy !== u.enemy && dist(u, t) <= reach ? t : this.closestOf(u, inRange)!];
    }
    if (sel === 'AreaAroundTarget') {
      let centre = this.getUnit(u.target);
      if (!centre || !centre.alive || dist(u, centre) > range) centre = this.closestOf(u, inRange);
      if (!centre) return [];
      const c = centre;
      if (eff.AbilityId === 'ManaBurst') this.essCentre = { x: c.x, y: c.y };
      return foes.filter((f) => dist(c, f) <= this.baseRadius(eff.AbilityId, eff.Type === 'Slow' ? undefined : eff));   // a Slow row's Duration is seconds, not a radius
    }
    return [];
  }

  private static statFromName(n: string): StatId | undefined {
    switch (n) {
      case 'Damage': return StatId.Damage;
      case 'AttackSpeed': return StatId.AttackSpeed;
      case 'Health': return StatId.Health;
      case 'DefensePct':
      case 'DefensePercent': return StatId.DefensePercent;
      case 'CritChance': return StatId.CritChance;
      case 'CritFactor': return StatId.CritFactor;
      case 'HealthRegen': return StatId.HealthRegen;
      case 'CooldownReduction': return StatId.CooldownReduction;
      case 'Range': return StatId.Range;
      case 'HealPower': return StatId.HealPower;
      default: return undefined;
    }
  }

  private tryAbility(u: Unit): void {
    this.castAbility(u, u.abilityId, -1, false);
    for (let i = 0; i < u.extraAbilities.length && u.alive; i++) {
      if (this.cfg.swingAbilities.includes(u.extraAbilities[i].id)) continue;   // it waits for the swing (tryAuto)
      if (u.enemy) continue;   // an enemy's extra abilities are swing abilities only
      this.castAbility(u, u.extraAbilities[i].id, i, false);
    }
  }

  /** The cooldown timer of a slot: -1 the primary ability, otherwise the extraAbilities index (the C++ passes a reference). */
  private getTimer(u: Unit, slot: number): number {
    return slot >= 0 && slot < u.extraAbilities.length ? u.extraAbilities[slot].timer : u.abilityTimer;
  }
  private setTimer(u: Unit, slot: number, v: number): void {
    if (slot >= 0 && slot < u.extraAbilities.length) u.extraAbilities[slot].timer = v;
    else u.abilityTimer = v;
  }

  private sortedEffects(abilityId: string): AbilityEffectRow[] {
    const ab = this.data.findAbility(abilityId);
    const effects: AbilityEffectRow[] = [];
    if (ab) for (const id of ab.EffectIds) { const e = this.data.findEffect(id); if (e) effects.push(e); }
    return effects.sort((a, b) => a.Order - b.Order); // Array.prototype.sort is stable, like std::stable_sort
  }

  private castAbility(u: Unit, abilityId: string, slot: number, force: boolean, asSwing = false, lock: UnitId = kNoUnit): boolean {
    if (abilityId === '' || u.summon) return false;
    if (!force && u.enemy && u.ess.silenceLeft > 0.0) return false;   // Silencing Shot: no ability of any kind starts
    if (!force && u.castKind !== CastKind.None) return false; // already casting
    const ab = this.data.findAbility(abilityId);
    if (!ab || ab.EffectIds.length === 0) return false;
    if (!force) {
      if (this.getTimer(u, slot) < this.cooldownOf(abilityId, u) - 1e-9) return false;
      if (abilityId === u.signatureAbility) { if (!this.signatureAllows(u, abilityId)) return false; }   // its own condition, not the unit's trigger mode or a behavior's hold
      else {
        if (!this.triggerAllows(u)) return false;
        if (!this.tacticAllowsAbility(u, abilityId)) return false;
      }
      if (abilityId === 'GreaterSpirit' && u.spiritHeals && !this.someoneNeedsHealing(u)) return false; // a healing spirit is only worth calling when someone is hurt
    }
    const effects = this.sortedEffects(abilityId);
    if (effects.length === 0) return false;
    this.forcingCast = force;
    if (lock !== kNoUnit) u.castTarget = lock;   // CurrentTarget effects read it: the swing's target, locked now
    if (this.effectTargets(u, effects[0]).length === 0) { this.forcingCast = false; return false; } // nothing to hit: keep it ready
    this.setTimer(u, slot, 0.0);
    if (abilityId === u.signatureAbility) u.holdSince.delete(abilityId);
    // A party swing ability (Cleave) uses the weapon's windup; an enemy's (Crushing Blow) is a telegraph with its own cast time from the table.
    const own = this.abilityCastTime(u, ab.Name);
    const w = force ? 0.0 : asSwing ? (u.enemy && this.cfg.abilityCastTimes.has(ab.Name) ? own : this.autoWindup(u)) : own;
    if (w > 0.0) {
      // A cast time: the cooldown starts now, the effects land when the bar fills (resolveAbilityCast).
      this.forcingCast = false;
      this.startCast(u, CastKind.Ability, w, lock, 0, 0.0);
      u.castAbility = abilityId;
      u.castSlot = slot >= 0 && slot < u.extraAbilities.length ? slot : -1;
      return true;
    }
    this.raiseAbilityCast(u, ab.Name, effects[0]);
    for (const eff of effects) this.applyEffect(u, eff);
    this.forcingCast = false;
    if (this.cardsOn) this.essAfterCast(u, ab.Name);
    return true;
  }

  /** A ground zone: Stat is "<mode>@<seconds between ticks>" (Heal: Value x max health a second to allies inside; Damage: Value x the owner's Damage
   *  a second to enemies inside; Weaken: enemies inside deal Value less damage; Bolt: every tick one random enemy anywhere takes Value x Damage and is
   *  Shocked). Duration is its life. Its centre is where the effect's selector put the ground point (AreaAtPoint or SelfGround); its radius is the
   *  ability's hex rings (PlacementData AbilityHexRadius<Ability>). It ends early if its owner falls. */
  private placeZone(u: Unit, eff: AbilityEffectRow, value: number, duration: number): void {
    const [mode, every] = eff.Stat.split('@');
    const interval = Math.max(0.1, Number(every) || 0.5);
    const p = this.lastGround;
    if (!p || duration <= 0.0 || !['Heal', 'Damage', 'Weaken', 'Slow', 'Bolt'].includes(mode)) return;
    this.zones.push({ owner: u.id, ability: eff.AbilityId, mode, value, interval, x: p.x, y: p.y, radius: this.hexRadiusOf(eff.AbilityId, 0), left: duration, next: interval });
  }
  private tickZones(): void {
    const dt = this.cfg.dt;
    for (const z of this.zones) {
      const owner = this.getUnit(z.owner);
      if (!owner || !owner.alive) { z.left = 0.0; continue; }
      z.left -= dt; z.next -= dt;
      if (z.next > 1e-9) continue;
      z.next += z.interval;
      const inside = (t: Unit): boolean => t.alive && !t.removed && !t.summon && !t.objective && hypot(t.x - z.x, t.y - z.y) <= z.radius;
      if (z.mode === 'Heal') {
        for (const a of this.allies(owner)) if (inside(a)) this.rawHeal(owner, a, z.value * z.interval * this.maxHp(a) * (1.0 + Math.max(0.0, owner.stats.get(StatId.HealPower))));
      } else if (z.mode === 'Slow') {   // Grasping Roots: whoever stands inside is slowed until a little after the next tick
        for (const f of this.foes(owner).filter(inside)) { f.slowAmt = f.slowLeft > 0.0 ? Math.max(f.slowAmt, z.value) : z.value; f.slowLeft = Math.max(f.slowLeft, z.interval * 1.5); }
      } else if (z.mode === 'Damage' || z.mode === 'Weaken') {
        const outer = this.damageAbility;
        this.damageAbility = z.ability;
        for (const f of this.foes(owner).filter(inside)) {
          if (z.mode === 'Damage') this.dealDamage(owner.id, f.id, z.value * z.interval, DamageTag.Ability);
          else this.zoneWeaken(owner, f, z.value, z.interval * 1.5, z.ability);
        }
        this.damageAbility = outer;
      } else {   // Bolt
        const pool = this.foes(owner).filter((f) => f.alive && !f.removed && !f.summon && !f.objective);
        if (pool.length === 0) continue;
        const f = pool[this.rng.nextInt(pool.length)];
        const outer = this.damageAbility;
        this.damageAbility = z.ability;
        this.dealDamage(owner.id, f.id, z.value, DamageTag.Ability);
        this.damageAbility = outer;
        if (f.alive) this.applyShock(owner, f);
      }
    }
    this.zones = this.zones.filter((z) => z.left > 1e-9);
  }
  /** Suppressing Volley: the target deals `value` less damage for `seconds`, refreshed by each tick. */
  private zoneWeaken(owner: Unit, t: Unit, value: number, seconds: number, ability: string): void {
    for (let b = 0; b < t.buffRefs.length;) {
      if (t.buffRefs[b].source === owner.id && t.buffRefs[b].stat === StatId.Damage && (t.buffRefs[b].tag ?? '') === ability) { t.stats.removeModifier(t.buffRefs[b].id); t.buffRefs.splice(b, 1); } else ++b;
    }
    const mid = t.stats.addModifier(StatId.Damage, ModKind.Percent, -value, ModSource.Buff, seconds);
    t.buffRefs.push({ source: owner.id, stat: StatId.Damage, id: mid, tag: ability });
  }
  /** The ground zones alive now, for drawing. */
  zoneViews(): { x: number; y: number; radius: number; ability: string; enemy: boolean; left: number }[] {
    return this.zones.map((z) => ({ x: z.x, y: z.y, radius: z.radius, ability: z.ability, enemy: this.getUnit(z.owner)?.enemy ?? false, left: z.left }));
  }
  private raiseAbilityCast(u: Unit, abilityId: string, first: AbilityEffectRow): void {
    if ((first.TargetSelector === 'AreaAtPoint' || ((first.TargetSelector === 'SelfGround' || first.TargetSelector === 'FrontGround' || first.TargetSelector === 'BackGround') && !first.Stat.startsWith('Bolt'))) && this.lastGround) {   // a Bolt storm covers the whole room: no ring
      this.bus.raise('AbilityCast', { caster: u.id, abilityId, x: this.lastGround.x, y: this.lastGround.y, radius: this.baseRadius(abilityId, first) });
    } else this.bus.raise('AbilityCast', { caster: u.id, abilityId });
    if (this.cardsOn) this.cardOnCast(u, abilityId);
  }

  /** The cast bar filled: apply the effects to whoever is valid now; with nothing to hit it fizzles and the cooldown is refunded. */
  private resolveAbilityCast(u: Unit): void {
    if (u.castAbility === 'CallReinforcements') { this.spawnReinforcements(u); return; }
    if (u.castAbility === 'DragonsBreath') { this.breathe(u); return; }
    const ab = this.data.findAbility(u.castAbility);
    const effects = this.sortedEffects(u.castAbility);
    if (effects.length === 0 || !ab) return;
    this.forcingCast = false;
    if (u.castAbility === 'GreaterSpirit' && u.spiritHeals && !this.someoneNeedsHealing(u)) { ++u.fizzles; this.setTimer(u, u.castSlot, this.cooldownOf(u.castAbility, u)); return; } // everyone healed meanwhile: fizzles, refunded
    if (this.effectTargets(u, effects[0]).length === 0) { ++u.fizzles; this.setTimer(u, u.castSlot, this.cooldownOf(u.castAbility, u)); return; }
    this.raiseAbilityCast(u, ab.Name, effects[0]);
    for (const eff of effects) this.applyEffect(u, eff);
    if (this.cardsOn) this.essAfterCast(u, ab.Name);
    const rec = u.enemy ? this.cfg.abilityRecovery.get(u.castAbility) ?? 0.0 : 0.0;
    if (rec > 0.0) u.attackTimer -= rec;   // recovery: no swing for this long after the blow
  }

  /** The radius an area ability covers around its caster (the first effect's Duration column, else the shared area radius): the HUD draws it as a telegraph. */
  areaRadiusOf(abilityId: string): number {
    const e = this.sortedEffects(abilityId)[0];
    return this.scaledRadius(abilityId, e, this.cardsOn && abilityId === 'ArcaneBloom' && this.units.some((o) => !o.enemy && o.cards.has('wide_bloom')) ? 1.0 + (N.wideRadius - 1.0) * this.bestRk('wide_bloom') : 1.0);
  }

  // ------------------------------------------------------------------ boss phases (Goblin Champion)
  /** Who a swing ability locks onto: the swing's target, except a phase 2+ Crushing Strike marks the hero in reach with the least max health. */
  private swingLock(u: Unit, abilityId: string, tgt: Unit): UnitId {
    const pc = this.cfg.bossPhases;
    if (!pc || !pc.markedStrike || !u.boss || u.phase < 2 || abilityId !== 'CrushingStrike') return tgt.id;
    const reach = this.rangeOf(u) * 1.5;
    let best: Unit | undefined;
    for (const f of this.foes(u)) {
      if (f.summon || dist(u, f) > reach) continue;
      if (!best || this.maxHp(f) < this.maxHp(best) - 1e-9) best = f;
    }
    return best ? best.id : tgt.id;
  }
  private bannerAlive(boss: Unit): boolean {
    return this.units.some((o) => o.enemy && o.alive && o.objective && o.callerId === boss.id);
  }
  private updatePhase(u: Unit): void {
    const pc = this.cfg.bossPhases;
    if (!pc || !u.alive) return;
    const frac = u.hp / this.maxHp(u);
    if (u.phase < 2 && frac <= pc.phase2At + 1e-9) {
      u.phase = 2;
      u.phaseAt = this.time;
      for (const x of u.extraAbilities) this.phaseCooldown.set(x.id, (this.phaseCooldown.get(x.id) ?? 1.0) * pc.cooldownMult);   // kept apart from the tuning multipliers
      this.note(`${this.label(u)} enters phase 2`);
    }
    if (u.phase < 3 && frac <= pc.phase3At + 1e-9) {
      u.phase = 3;
      u.phaseAt = this.time;
      u.nextEnrageAt = this.time + pc.enrageEverySeconds;
      const id = this.addEnemy(pc.bannerEnemy, Math.max(1, u.spawnFloor - Math.max(0, this.cfg.bossReinforce?.floorsBelow ?? 0)), true);
      const b = this.getUnit(id);
      if (b) {
        b.callerId = u.id;
        b.objective = true;
        b.x = u.x;
        b.y = u.y + 160.0;   // toward the party, so it is in view and in reach
        this.clampToArena(b);
      }
      this.note(`${this.label(u)} enters phase 3 and raises its ${pc.bannerEnemy === 'HoardBrazier' ? 'brazier' : 'banner'}`);
    }
    if (u.phase >= 3) {
      if (this.bannerAlive(u)) { u.dmgReduction = pc.bannerDamageReduction; u.dmgReductionLeft = 0.2; }   // protected while the banner stands
      if (pc.enrageEverySeconds > 0.0 && this.time + 1e-9 >= u.nextEnrageAt) {
        u.nextEnrageAt += pc.enrageEverySeconds;
        u.stats.addModifier(StatId.Damage, ModKind.Percent, pc.enrageStep, ModSource.Enrage);
      }
    }
  }

  // ------------------------------------------------------------------ Dragon's Breath (Ancient Dragon)
  /** Starts a breath when a health mark is crossed. The half is chosen as it starts, and split across the line the party came in on, so where
   *  heroes are placed decides how many it catches. Nothing cancels it. */
  private tryBreath(u: Unit): void {
    const bc = this.cfg.bossBreath;
    if (!bc || !u.alive || u.castKind !== CastKind.None) return;
    const frac = u.hp / this.maxHp(u);
    let due = false;
    while (u.breathStage < bc.hpThresholds.length && frac <= bc.hpThresholds[u.breathStage] + 1e-9) { ++u.breathStage; due = true; }
    if (!due) return;
    u.breathAxis = this.entryDoor === 0 || this.entryDoor === 2 ? 'x' : 'y';
    const heroes = this.foes(u).filter((f) => !f.summon);
    u.breathSign = heroes.filter((f) => f[u.breathAxis] >= 0).length * 2 >= heroes.length ? 1 : -1;
    const w = Math.max(0.0, this.cfg.castTimeScale) * bc.castSeconds;
    u.castTarget = kNoUnit;
    u.castAbility = 'DragonsBreath';
    if (w > 0.0) {
      this.startCast(u, CastKind.Ability, w, kNoUnit, 0, 0.0);
      u.castAbility = 'DragonsBreath';
      u.castSlot = -1;
    } else {
      this.breathe(u);
    }
  }
  private breathe(u: Unit): void {
    const bc = this.cfg.bossBreath;
    if (!bc || !u.alive) return;
    this.bus.raise('AbilityCast', { caster: u.id, abilityId: 'DragonsBreath' });
    const outer = this.damageAbility;
    this.damageAbility = 'DragonsBreath';
    const caught = this.foes(u).filter((f) => (u.breathSign > 0 ? f[u.breathAxis] >= 0 : f[u.breathAxis] < 0));
    for (const f of caught) this.dealDamage(u.id, f.id, 1.0, DamageTag.Ability, bc.healthShare * this.maxHp(f));
    this.damageAbility = outer;
  }
  /** Stops a cast (a stun or a silence); Dragon's Breath cannot be stopped. */
  private interrupt(t: Unit): void {
    if (!(t.castKind === CastKind.Ability && t.castAbility === 'DragonsBreath')) t.castKind = CastKind.None;
  }

  // ------------------------------------------------------------------ boss reinforcements (Goblin Champion)
  private activeCallers(boss: Unit): number {
    let n = 0;
    for (const o of this.units) if (o.enemy && o.alive && !o.objective && o.callerId === boss.id) ++n;
    return n;
  }
  /** A boss starts Call Reinforcements when a health threshold is crossed (each only once) or its interval is up, with room under the cap. */
  private tryReinforce(u: Unit): void {
    const rc = this.cfg.bossReinforce;
    if (!rc || !u.boss || !u.alive || u.castKind !== CastKind.None || rc.enemies.length === 0 || u.ess.silenceLeft > 0.0) return;
    if (this.activeCallers(u) + rc.enemies.length > rc.maxActive) return;   // wait for room
    const frac = u.hp / this.maxHp(u);
    let due = false;
    while (u.reinforceStage < rc.hpThresholds.length && frac <= rc.hpThresholds[u.reinforceStage] + 1e-9) { ++u.reinforceStage; due = true; }   // a threshold fires once, however hard the hit that crossed it
    if (!due && rc.intervalSeconds > 0.0 && this.time + 1e-9 >= u.nextCallAt) due = true;
    if (!due) return;
    if (rc.intervalSeconds > 0.0) u.nextCallAt = this.time + rc.intervalSeconds;
    const w = Math.max(0.0, this.cfg.castTimeScale) * rc.castSeconds;
    u.castTarget = kNoUnit;
    if (w > 0.0) {
      this.startCast(u, CastKind.Ability, w, kNoUnit, 0, 0.0);
      u.castAbility = 'CallReinforcements';
      u.castSlot = -1;
    } else {
      this.spawnReinforcements(u);
    }
  }
  private spawnReinforcements(u: Unit): void {
    const rc = this.cfg.bossReinforce;
    if (!rc || !u.alive) return;
    let room = rc.maxActive - this.activeCallers(u);
    let n = 0;
    for (const name of rc.enemies) {
      if (room <= 0) break;
      const id = this.addEnemy(name, Math.max(1, u.spawnFloor - Math.max(0, rc.floorsBelow)), true);
      const e = this.getUnit(id);
      if (!e) continue;
      e.callerId = u.id;
      // They arrive around the boss, on the party's side of it.
      const a = (n * 2.0 * Math.PI) / Math.max(1, rc.enemies.length) + 0.6;
      e.x = u.x + Math.cos(a) * 220.0;
      e.y = u.y + Math.sin(a) * 220.0;
      this.clampToArena(e);
      ++n;
      --room;
    }
    ++u.callCount;
    u.lastCallAt = this.time;
    this.note(`${this.label(u)} calls reinforcements (${n})`);
  }

  private applyEffect(u: Unit, eff: AbilityEffectRow): void {
    const r = this.resolveValue(eff);
    if (!r) return;
    let { duration } = r;
    let slowValue = r.value;
    const powerMult = this.abilityPower(eff.AbilityId);
    // Power scales damage, heals and buff strength.
    let value = r.value * powerMult;
    if (this.effValueMult !== 1.0 && eff.Type === 'ApplyModifier') value *= this.effValueMult;
    if (u.activePower !== 1.0 && eff.AbilityId === u.abilityId && (eff.Type === 'Damage' || eff.Type === 'Heal' || eff.Type === 'Rush' || eff.Type === 'Chain')) value *= u.activePower;   // a promoted hero's own tuning of the active
    if (this.effDamageMult !== 1.0 && (eff.Type === 'Damage' || eff.Type === 'Chain')) value *= this.effDamageMult;
    const essOn = this.cardsOn && !u.enemy && !u.summon && u.cards.size > 0;
    if (essOn) {
      const e2 = this.essEffect(u, eff, eff.Type === 'Slow' ? r.value : value, duration);
      if (eff.Type === 'Slow') slowValue = e2.value; else value = e2.value;
      duration = e2.duration;
    }
    const baseValue = value;
    // Collect ids first: a target dying mid-loop must not break iteration.
    if (eff.Type === 'Strike' || eff.Type === 'Pull') this.lastGround = undefined;   // the point this row's selector just chose, never an old one
    if (eff.Type === 'Zone') { this.lastGround = undefined; this.effectTargets(u, eff); this.placeZone(u, eff, value, duration); return; }   // the ground point this row's selector just chose, never an old one
    const ids = this.effectTargets(u, eff).map((t) => t.id);
    switch (eff.Type) {
      case 'Damage': {
        const outerAbility = this.damageAbility;   // a passive's hit inside another ability's loop (Riposte during a Cleave) restores them
        this.damageAbility = eff.AbilityId;
        const outerIgnore = this.ignoreDefense;
        this.ignoreDefense = eff.Stat === 'IgnoreDefense';
        if (this.cfg.executeSequence && eff.AbilityId === 'Execute') this.startExecute(u, eff, value);
        else if (this.cardsOn && eff.AbilityId === 'Execute' && u.cards.size > 0) this.cardExecute(u, ids, value);
        else {
          // A blow by health share never reads the attacker's Damage, so the Heavy Blows vow (a Damage multiplier on Brutes and
          // Champions) raises the share itself (director Dec 14).
          const heavy = this.heavyHitter(this.kitKey(u)) ? this.cfg.vowHeavyBlows : 1.0;
          const share = this.cfg.percentBlows.get(eff.AbilityId);
          const pct = share === undefined ? undefined : share * heavy;
          for (const id of ids) {
            const t = pct !== undefined ? this.getUnit(id) : undefined;
            this.dealDamage(u.id, id, value, DamageTag.Ability, t ? pct! * this.maxHp(t) : undefined);
          }
        }
        this.ignoreDefense = outerIgnore;
        if (eff.AbilityId === 'AimedShot' && this.cardsOn && u.cards.has('sh_silencing_shot')) {   // Silencing Shot: the cast stops and the abilities wait
          const s = ADVE.silencing * this.rk(u, 'sh_silencing_shot');
          for (const id of ids) { const t = this.getUnit(id); if (t && t.alive && t.enemy) { this.interrupt(t); t.ess.silenceLeft = Math.max(t.ess.silenceLeft, t.boss ? s * 0.5 : s); } }
        }
        this.damageAbility = this.inPassive ? outerAbility : '';
        break;
      }
      case 'Chain': {   // Arc Lightning: the first enemy, then jump after jump to the nearest enemy not yet hit, each for a share of the hit before
        let cur = ids.length ? this.getUnit(ids[0]) : undefined;
        if (!cur) break;
        const outerAbility = this.damageAbility;
        this.damageAbility = eff.AbilityId;
        const longArc = this.cardsOn && u.cards.has('st_long_arc');
        const jumps = Math.round(ADV.arcJumps) + (longArc ? this.advList(u, 'st_long_arc', ADVE.longArcJumps) : 0);
        const falloff = this.cardsOn ? this.advNum(u, 'st_clean_current', ADVE.cleanCurrent, ADV.arcFalloff) : ADV.arcFalloff;
        let last: Unit | undefined;
        const reach = (Math.max(1, Math.round(ADV.arcJumpHexes)) + (longArc ? ADVE.longArcHexes : 0)) * kHexSpacing * 1.001, hit = new Set<UnitId>();
        const points = [{ x: u.x, y: u.y }];
        let scale = value;
        for (let j = 0; cur && j <= jumps; ++j) {
          const at = { x: cur.x, y: cur.y };
          last = cur;
          hit.add(cur.id);
          points.push(at);
          this.dealDamage(u.id, cur.id, scale, DamageTag.Ability);
          scale *= falloff;
          let next: Unit | undefined, bd = Infinity;
          for (const f of this.foes(u)) {
            if (hit.has(f.id) || f.removed) continue;
            const d = hypot(f.x - at.x, f.y - at.y);
            if (d <= reach && d < bd - 1e-9) { bd = d; next = f; }
          }
          cur = next;
        }
        if (last && last.alive && this.cardsOn && u.cards.has('st_thunderclap')) this.cardStun(last, ADVE.thunderclap * this.rk(u, 'st_thunderclap'));   // Thunderclap
        this.bus.raise('ChainFx', { caster: u.id, points });
        this.damageAbility = this.inPassive ? outerAbility : '';
        break;
      }
      case 'Advance': {   // Run Down: the Ranger steps up to Duration hexes to a firing spot within reach of the target and makes it her target
        const t = ids.length ? this.getUnit(ids[0]) : undefined;
        if (!t) break;
        const p = this.chaseSpot(u, t, this.runDownHexes(u, eff));
        if (!p) break;   // no firing spot: she stays and the next rows find no target
        if (p.x !== u.x || p.y !== u.y) {
          this.bus.raise('LeapFx', { caster: u.id, fromX: u.x, fromY: u.y, x: p.x, y: p.y, target: kNoUnit });
          u.x = p.x; u.y = p.y; u.hexStepLeft = 0.0; u.hexToX = p.x; u.hexToY = p.y;
        }
        u.target = t.id;
        u.blockedTarget = kNoUnit;
        u.hasGoal = false;
        this.note(`${this.label(u)} runs down ${this.label(t)}`);
        break;
      }
      case 'Mark':   // Hunter's Mark: every hero deals Value more to the target for Duration seconds (a stronger or longer mark is kept)
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t || !t.alive) continue;
          t.ess.markAmt = Math.max(t.ess.markLeft > 0.0 ? t.ess.markAmt : 0.0, value);
          t.ess.markLeft = Math.max(t.ess.markLeft, duration);
        }
        break;
      case 'HealPct':   // Second Dawn: Value x max health, at once
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive) this.rawHeal(u, t, value * this.maxHp(t) * (1.0 + Math.max(0.0, u.stats.get(StatId.HealPower)))); }
        break;
      case 'Shock':   // Chain Storm: the targets are Shocked (more damage from every hero)
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive && t.enemy) this.applyShock(u, t); }
        break;
      case 'Stun':   // Stormbind: the targets are held for Duration seconds (half for a boss)
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive && t.enemy) this.cardStun(t, duration); }
        break;
      case 'Strike': {   // Meteorfall: after Duration seconds Value x Damage lands on every enemy within the ability's hex rings of the point
        const p = this.lastGround;
        if (!p) break;
        const radius = this.hexRadiusOf(eff.AbilityId, 0), ability = eff.AbilityId, owner = u.id;
        this.delayed.push({ at: this.time + duration, run: () => {
          const o = this.getUnit(owner);
          if (!o || !o.alive) return;
          const outer = this.damageAbility;
          this.damageAbility = ability;
          for (const f of this.foes(o).filter((x) => hypot(x.x - p.x, x.y - p.y) <= radius)) this.dealDamage(owner, f.id, value, DamageTag.Ability);
          this.damageAbility = outer;
        } });
        break;
      }
      case 'Pull': {   // Mana Singularity: each enemy in the area moves up to Value hexes toward the point, onto a free hex
        const p = this.lastGround;
        if (!p || !this.cfg.hexMovement) break;
        const room = this.hexRoom(), steps = Math.max(1, Math.round(value));
        const order = ids.map((id) => this.getUnit(id)!).filter((t) => t && t.alive && t.enemy && !t.boss)   // a boss is not moved.sort((a, b) => hypot(a.x - p.x, a.y - p.y) - hypot(b.x - p.x, b.y - p.y));
        for (const t of order) {
          const here = worldToHex(t.x, t.y), taken = this.hexTaken(t);
          let best: Hex | undefined, bd = hypot(t.x - p.x, t.y - p.y) - 1e-9;
          for (const [k, h] of room) {
            if (taken.has(k) || hexDistance(here, h) > steps) continue;
            const c = hexCenter(h), d = hypot(c.x - p.x, c.y - p.y);
            if (d < bd) { bd = d; best = h; }
          }
          if (best) { const c = hexCenter(best); t.x = c.x; t.y = c.y; t.hexStepLeft = 0.0; t.hexToX = c.x; t.hexToY = c.y; t.blockedTarget = kNoUnit; t.hasGoal = false; }
        }
        break;
      }
      case 'Phantom': {   // Phantom Assault: steps to the weakest enemy and strikes it, then to the next, `Stat` enemies in all, Duration seconds apart
        const hit = new Set<UnitId>(), owner = u.id;
        const strike = (left: number): void => {
          const o = this.getUnit(owner);
          if (!o || !o.alive || o.stunLeft > 0.0) return;   // a stun breaks the chain
          const pool = this.foes(o).filter((f) => f.alive && !f.removed && !f.summon && !f.objective && !hit.has(f.id) && (this.adjacent(o, f) || !!this.leapSpot(o, f)));
          let t: Unit | undefined;
          for (const f of pool) if (!t || f.hp < t.hp - 1e-9) t = f;
          if (!t) return;
          hit.add(t.id);
          this.leapTo(o, t);
          this.signatureHit(o, t.id, value, eff.AbilityId);
          if (left > 1) this.later(duration, () => strike(left - 1));
        };
        strike(Math.max(1, Math.round(Number(eff.Stat) || 1)));
        break;
      }
      case 'Sentence': {   // Death Sentence: after Duration seconds the marked enemy takes Value x Damage
        const owner = u.id;
        for (const id of ids) this.later(duration, () => { const o = this.getUnit(owner); if (o && o.alive) this.signatureHit(o, id, value, eff.AbilityId); });
        break;
      }
      case 'Flurry': {   // Blade Storm: `Stat` strikes of Value x Damage at her target over Duration seconds
        const owner = u.id, n = Math.max(1, Math.round(Number(eff.Stat) || 1)), target = ids[0];
        if (target === undefined) break;
        for (let i = 0; i < n; ++i) this.later(duration * i / n, () => {
          const o = this.getUnit(owner);
          if (!o || !o.alive || o.stunLeft > 0.0) return;
          let t = this.getUnit(target);
          if (!t || !t.alive || t.removed) t = this.getUnit(o.target);
          if (t && t.alive && !t.removed && t.enemy !== o.enemy && dist(o, t) <= this.rangeOf(o) * 1.5) this.signatureHit(o, t.id, value, eff.AbilityId);
        });
        break;
      }
      case 'Line':   // Piercing Horizon: Value x Damage to every enemy on the ray, defense ignored when Stat says so
        this.ignoreDefense = eff.Stat === 'IgnoreDefense';
        for (const id of ids) this.signatureHit(u, id, value, eff.AbilityId);
        this.ignoreDefense = false;
        break;
      case 'Duel':   // Champion's Challenge: Value more from the Duelist (and Value less to her), for Duration seconds
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive) { t.duelOwner = u.id; t.duelLeft = duration; t.duelAmt = value; t.duelPartyAmt = 0.0; u.duelOwner = t.id; u.duelLeft = duration; u.duelAmt = value; } }
        break;
      case 'DuelParty':   // and Value more from the rest of the party
        for (const id of ids) { const t = this.getUnit(id); if (t && t.duelOwner === u.id) t.duelPartyAmt = value; }
        break;
      case 'Empower':   // Soul Convergence: the Summoner's spirits deal and heal Value more, and each is healed `Stat` of its health
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t || !t.alive) continue;
          t.empowerLeft = duration; t.empowerAmt = value;
          this.rawHeal(u, t, (Number(eff.Stat) || 0) * this.maxHp(t));
        }
        break;
      case 'Silence':   // Shield Breaker: the target's cast stops and its abilities wait for Duration seconds (half for a boss)
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive && t.enemy) { this.interrupt(t); t.ess.silenceLeft = Math.max(t.ess.silenceLeft, t.boss ? duration * 0.5 : duration); } }
        break;
      case 'Quarry':   // Run Down: the target is fully Quarried: Relentless starts at its most stacks
        for (const id of ids) { const t = this.getUnit(id); if (t && t.alive) { u.ess.relTarget = t.id; u.ess.relStacks = this.relentlessMax(u); } }
        break;
      case 'Rush': {
        // Bloodrush: the rush itself (advanceRush) moves him and lands the hit; this only starts it.
        if (ids.length === 0) break;
        u.rushTarget = ids[0];
        u.rushLeft = this.cfg.bloodrushMaxSeconds;
        u.rushValue = value;
        u.rushAbility = eff.AbilityId;
        this.bus.raise('AttackStarted', { attacker: u.id, target: ids[0] });
        break;
      }
      case 'Heal':
        for (const id of ids) {
          if (essOn && eff.AbilityId === 'SoothingWave') this.essWaveHeal(u, id, value * kHealBase);
          else this.applyHeal(u.id, id, value * kHealBase);
        }
        break;
      case 'ApplyModifier':
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t) continue;
          const value = essOn ? this.essModValue(u, eff, t, baseValue) : baseValue;
          if (eff.AbilityId === 'Challenge' && t.enemy && !u.enemy) { u.ess.challengeId = t.id; u.ess.challengeUntil = this.time + duration; }   // for Unbroken
          if (eff.Stat === 'DamageTakenReduction') {   // the stronger live reduction is kept (Shield Wall must not cut a Shield Brace short)
            if (t.dmgReductionLeft > 0.0 && t.dmgReduction > value + 1e-9) continue;
            t.dmgReductionLeft = t.dmgReductionLeft > 0.0 && Math.abs(t.dmgReduction - value) < 1e-9 ? Math.max(t.dmgReductionLeft, duration) : duration;
            t.dmgReduction = value;
          } else if (eff.Stat === 'Defiance') {   // Death Defiance: nothing gets through for Duration seconds
            t.defianceLeft = Math.max(t.defianceLeft, duration);
          } else if (eff.Stat.startsWith('Counter@')) {   // Perfect Counter: armed for Duration seconds; Value is the counter-blow
            t.counterLeft = duration; t.counterScale = value; t.counterLine = Number(eff.Stat.split('@')[1]) || 0.25;
          } else if (eff.Stat === 'SureShot') {   // Deadeye
            t.sureShot = value;
            if (t.abilityId === 'AimedShot') t.abilityTimer = this.cooldownOf(t.abilityId, t);   // the shot is ready at once, or short fights end first
          } else if (eff.Stat === 'MoveSpeed') {   // Wild Pursuit: a share more move speed for a while
            t.hasteAmt = Math.max(t.hasteLeft > 0.0 ? t.hasteAmt : 0.0, value);
            t.hasteLeft = Math.max(t.hasteLeft, duration);
          } else if (eff.Stat === 'Lifesteal') {
            t.rageLifesteal = value;
            t.rageLifestealLeft = duration;
          } else {
            const st = CombatSim.statFromName(eff.Stat);
            if (st !== undefined) {
              // An enemy special does not stack: a second Shaman's chant or wolf's howl replaces the first.
              const same = (b: { source: UnitId; stat: StatId; tag?: string }): boolean => (u.enemy || b.source === u.id) && b.stat === st && (b.tag ?? '') === eff.AbilityId;
              // Refresh by source, stat and ability: a recast replaces the caster's live buff on that stat from that ability (Celeste's
              // Steady Aim must not replace her own Rallying Presence).
              for (let b = 0; b < t.buffRefs.length;) {
                if (same(t.buffRefs[b])) {
                  t.stats.removeModifier(t.buffRefs[b].id);
                  t.buffRefs.splice(b, 1);
                } else {
                  ++b;
                }
              }
              const mid = t.stats.addModifier(st, st === StatId.CooldownReduction || st === StatId.HealPower ? ModKind.Flat : ModKind.Percent, value, ModSource.Buff, duration);   // cooldown reduction and heal power are flat shares (their base is 0)
              if (duration > 0.0) t.buffRefs.push({ source: u.id, stat: st, id: mid, tag: eff.AbilityId });
            } else {
              this.note(`ApplyModifier: unknown stat '${eff.Stat}' ignored`);
            }
          }
        }
        break;
      case 'Shield':   // roster passives: Value x the target's max health soaks damage for Duration seconds (a bigger shield is kept)
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t) continue;
          if (value * this.maxHp(t) >= t.mercyShield) t.shieldBy = u.id;
          t.mercyShield = Math.max(t.mercyShield, value * this.maxHp(t));
          t.mercyLeft = Math.max(t.mercyLeft, duration);
          if (this.cardsOn && eff.AbilityId === 'LingeringRemedy' && !u.enemy) { t.ess.remedyOwner = u.id; t.ess.remedySize = t.mercyShield; }
        }
        break;
      case 'Slow':   // Value = share of move and attack speed lost, for Duration seconds (a stronger or longer slow is kept)
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t || !t.alive) continue;
          let d = duration;
          if (essOn && eff.AbilityId === 'PinningShot' && u.cards.has('a_nailed_down')) { const hold = ESS.nailSeconds * this.rk(u, 'a_nailed_down'); this.cardStun(t, hold); d += hold; }   // Nailed Down: held first, then slowed
          const v = Math.min(0.9, Math.max(0.0, slowValue)) * (t.boss ? 0.5 : 1.0);
          t.slowAmt = t.slowLeft > 0.0 ? Math.max(t.slowAmt, v) : v;
          t.slowLeft = Math.max(t.slowLeft, d);
          if (this.cardsOn && !u.enemy) {
            if (eff.AbilityId === 'ManaBurst') t.ess.burstSlowLeft = Math.max(t.ess.burstSlowLeft, d);
            if (eff.AbilityId === 'PinningShot') { t.ess.pinLeft = Math.max(t.ess.pinLeft, d); if (this.essPinned === kNoUnit) this.essPinned = t.id; }
          }
        }
        break;
      case 'Leap': {   // Shadowstep: she is beside the target at once and makes it her target (the next rows strike it as AttackTarget)
        const t = ids.length ? this.getUnit(ids[0]) : undefined;
        if (!t) break;
        if (!this.adjacent(u, t)) {
          const p = this.leapSpot(u, t);
          if (!p) break;
          this.bus.raise('LeapFx', { caster: u.id, fromX: u.x, fromY: u.y, x: p.x, y: p.y, target: t.id });
          u.x = p.x;
          u.y = p.y;
          u.hexStepLeft = 0.0;
          u.hexToX = p.x;
          u.hexToY = p.y;
        }
        u.target = t.id;
        u.blockedTarget = kNoUnit;
        u.hasGoal = false;
        this.note(`${this.label(u)} steps to ${this.label(t)}`);
        break;
      }
      case 'ReduceCooldown':   // roster passives: the target's active ability comes Value seconds closer (99 = ready)
        for (const id of ids) {
          const t = this.getUnit(id);
          if (!t || t.abilityId === '') continue;
          t.abilityTimer = Math.min(this.cooldownOf(t.abilityId, t), t.abilityTimer + r.value);
        }
        break;
      case 'SpawnSummon':
        if (eff.Stat.startsWith('Familiar@')) { this.spawnSignatureSpirits(u, 'familiar', 1, duration, value, Number(eff.Stat.split('@')[1]) || 1); break; }
        if (eff.Stat.startsWith('Legion@')) { this.spawnSignatureSpirits(u, 'legion', Math.round(Number(eff.Stat.split('@')[1])) || 1, duration, value, value); break; }
        this.spawnSpirit(u, duration, eff.Stat === 'Greater');
        if (eff.Stat === 'Greater' && u.cards.has('twin_greaters')) this.spawnSpirit(u, duration, true, N.twinPower * this.rk(u, 'twin_greaters'), false, true);
        break;
    }
  }

  // ------------------------------------------------------------------ Run Down and Relentless (Ranger, director Dec 21)
  /** Relentless: the most stacks a Ranger can hold. */
  private relentlessMax(u: Unit): number { return this.cardsOn && u.cards.has('ra_second_wind') ? Math.round(this.advList(u, 'ra_second_wind', ADVE.secondWind)) : Math.round(ADV.relentlessMax); }
  /** The hexes Run Down may step (the row's Duration; Long Chase adds more). */
  private runDownHexes(u: Unit, eff: AbilityEffectRow): number { return this.cardsOn && u.cards.has('ra_long_chase') ? Math.round(this.advList(u, 'ra_long_chase', ADVE.longChase)) : Math.max(1, Math.round(eff.Duration)); }
  /** Where the Ranger stands to shoot `t`: where she is when already in range; else the free hex within `hexes` of her and within her range of `t` that costs her the least walking
   *  (the farther from `t` on a tie). Undefined when there is none. Free movement: straight toward `t`, short of her range. */
  private chaseSpot(u: Unit, t: Unit, hexes: number): { x: number; y: number } | undefined {
    const range = this.rangeOf(u), reach = hexes * kHexSpacing * 1.001;
    if (dist(u, t) <= range) return { x: u.x, y: u.y };
    if (!this.cfg.hexMovement) {
      const d = dist(u, t), step = Math.min(reach, d - range * 0.95);
      return step > 0.0 ? { x: u.x + ((t.x - u.x) / d) * step, y: u.y + ((t.y - u.y) / d) * step } : undefined;
    }
    const taken = this.hexTaken(u), room = this.hexRoom();
    let best: { x: number; y: number } | undefined, bm = Infinity, bt = -Infinity;
    for (const [k, h] of room) {
      if (taken.has(k)) continue;
      const c = hexCenter(h), m = hypot(c.x - u.x, c.y - u.y), d = hypot(c.x - t.x, c.y - t.y);
      if (m > reach || d > range) continue;
      if (m < bm - 1e-9 || (Math.abs(m - bm) <= 1e-9 && d > bt + 1e-9)) { bm = m; bt = d; best = c; }
    }
    return best;
  }

  /** Standard (capped at one: it is the weapon spirit) or greater spirit; a recast replaces the same kind. */
  private spawnSpirit(owner: Unit, dataDuration: number, greater: boolean, power = 1.0, replace = true, noTarget = false): void {
    if (!greater) {
      for (const o of this.units) {
        if (o.summon && o.alive && o.owner === owner.id && !o.greater && !o.spiritKind) { this.note('Standard spirit already present: cast ignored'); return; }
      }
    }
    if (replace) for (const o of this.units) {
      if (o.summon && o.alive && o.owner === owner.id && o.greater === greater) this.retireSummon(o, 'is replaced by a new cast');
    }
    const cfg = this.cfg;
    const s = new Unit();
    s.id = this.units.length;
    s.name = greater ? 'GreaterSpirit' : 'Spirit';
    s.summon = true;
    s.greater = greater;
    s.owner = owner.id;
    s.behavior = Behavior.Melee;
    s.spiritHeals = owner.spiritHeals;
    s.spiritPower = power;
    s.noTarget = noTarget;
    s.stats.setBase(StatId.Health, (greater ? cfg.greaterSpiritHp : cfg.spiritHp) * power);
    s.stats.setBase(StatId.Damage, ((greater ? cfg.greaterSpiritDamage : cfg.spiritDamage) + Math.max(0.0, owner.stats.get(StatId.SpiritDamage))) * (greater && !owner.spiritHeals ? this.abilityPower('GreaterSpirit') : 1.0) * power);
    s.stats.setBase(StatId.AttackSpeed, greater ? cfg.greaterSpiritAttackPerSec : cfg.spiritAttackPerSec);
    s.stats.setBase(StatId.Range, greater ? cfg.greaterSpiritRange : cfg.spiritRange);
    s.moveSpeed = greater ? cfg.greaterSpiritMoveSpeed : cfg.spiritMoveSpeed;
    s.lifeLeft = dataDuration + (greater ? Math.max(0.0, owner.stats.get(StatId.SpiritDuration)) : 0.0);
    if (s.lifeLeft <= 0.0) { this.note('WARNING: Spirit has no duration in data: not summoned'); return; }
    if (greater && owner.cards.has('eternal_guardian')) s.lifeLeft = 1.0e18;
    this.finishUnit(s);
    s.x = owner.x + cfg.spiritSpawnOffset;
    s.y = owner.y + (greater ? cfg.spiritSpawnOffset : 0.0);
    this.units.push(s);
    s.hp = this.maxHp(s);
    this.logSpawn(s);
    if (greater && this.cardsOn) this.cardSpiritBurst(s);   // Spirit Burst: on arrival as well as when it fades
  }

  /** A signature's own blow: Value x Damage, credited to its ability. */
  private signatureHit(u: Unit, target: UnitId, scale: number, ability: string): void {
    const outer = this.damageAbility;
    this.damageAbility = ability;
    this.dealDamage(u.id, target, scale, DamageTag.Ability);
    this.damageAbility = outer;
  }
  /** Puts `u` beside `t` (when it is not already there) and makes it its target. */
  private leapTo(u: Unit, t: Unit): void {
    if (!this.adjacent(u, t)) {
      const p = this.leapSpot(u, t);
      if (!p) return;
      this.bus.raise('LeapFx', { caster: u.id, fromX: u.x, fromY: u.y, x: p.x, y: p.y, target: t.id });
      u.x = p.x; u.y = p.y; u.hexStepLeft = 0.0; u.hexToX = p.x; u.hexToY = p.y;
    }
    u.target = t.id;
    u.blockedTarget = kNoUnit;
    u.hasGoal = false;
  }
  /** Grand Familiar (one big spirit that heals like the Summoner's own) and Spirit Legion (small spirits that attack). `health` and `damage`
   *  multiply the greater spirit's numbers for the familiar, the standard spirit's for the legion. A recast replaces the same kind. */
  private spawnSignatureSpirits(owner: Unit, kind: 'familiar' | 'legion', count: number, seconds: number, health: number, damage: number): void {
    for (const o of this.units) if (o.summon && o.alive && o.owner === owner.id && o.spiritKind === kind) this.retireSummon(o, 'is replaced by a new cast');
    const cfg = this.cfg, big = kind === 'familiar', off = cfg.spiritSpawnOffset;
    for (let i = 0; i < count && seconds > 0.0; ++i) {
      const s = new Unit();
      s.id = this.units.length;
      s.name = big ? 'GreaterSpirit' : 'Spirit';
      s.summon = true;
      s.spiritKind = kind;
      s.owner = owner.id;
      s.behavior = Behavior.Melee;
      s.spiritHeals = big && owner.spiritHeals;
      s.stats.setBase(StatId.Health, (big ? cfg.greaterSpiritHp : cfg.spiritHp) * health);
      s.stats.setBase(StatId.Damage, ((big ? cfg.greaterSpiritDamage : cfg.spiritDamage) + Math.max(0.0, owner.stats.get(StatId.SpiritDamage))) * damage);
      s.stats.setBase(StatId.AttackSpeed, big ? cfg.greaterSpiritAttackPerSec : cfg.spiritAttackPerSec);
      s.stats.setBase(StatId.Range, big ? cfg.greaterSpiritRange : cfg.spiritRange);
      s.moveSpeed = big ? cfg.greaterSpiritMoveSpeed : cfg.spiritMoveSpeed;
      s.lifeLeft = seconds;
      this.finishUnit(s);
      s.x = owner.x + off * (i % 2 === 0 ? 1 : -1);
      s.y = owner.y + off * (i < 2 ? 1 : -1);
      this.units.push(s);
      this.clampToArena(s);
      s.hp = this.maxHp(s);
      this.logSpawn(s);
    }
  }

  // ------------------------------------------------------------------ Summoner weapon spirit
  private abilitySummons(abilityId: string): boolean {
    const ab = this.data.findAbility(abilityId);
    if (!ab) return false;
    return ab.EffectIds.some((id) => this.data.findEffect(id)?.Type === 'SpawnSummon');
  }
  /** Copies the Summoner's resolved Damage (+ Spirit Damage), AttackSpeed, Range, crit stats each tick; fixed offset from it. */
  private syncWeaponSpirit(s: Unit): void {
    const o = this.getUnit(s.owner);
    if (!o || !o.alive) return;
    if (s.spiritHeals) { // a healing spirit moves by itself (moveHealSpirit); only the pulse rate follows the Summoner
      s.stats.setBase(StatId.AttackSpeed, this.speedOf(o) * (o.cards.has('bonded_spirit') ? 1.0 + N.bondShare * this.rk(o, 'bonded_spirit') : 1.0));
      // The smite it throws when nobody needs healing: the spirit's own Damage (CombatConfig spiritDamage, DRAFT 5) plus Spirit Damage.
      s.stats.setBase(StatId.Damage, this.cfg.spiritDamage + Math.max(0.0, o.stats.get(StatId.SpiritDamage)));
      s.stats.setBase(StatId.CritChance, o.stats.get(StatId.CritChance));
      s.stats.setBase(StatId.CritFactor, o.stats.get(StatId.CritFactor));
      return;
    }
    s.stats.setBase(StatId.Damage, (o.stats.get(StatId.Damage) + Math.max(0.0, o.stats.get(StatId.SpiritDamage))) * this.autoPower(o));
    s.stats.setBase(StatId.AttackSpeed, this.speedOf(o) * (o.cards.has('bonded_spirit') ? 1.0 + N.bondShare * this.rk(o, 'bonded_spirit') : 1.0));
    s.stats.setBase(StatId.Range, o.stats.get(StatId.Range));
    s.stats.setBase(StatId.CritChance, o.stats.get(StatId.CritChance));
    s.stats.setBase(StatId.CritFactor, o.stats.get(StatId.CritFactor));
    s.x = o.x + this.cfg.spiritSpawnOffset;
    s.y = o.y + (s.second ? 90 : 0);
    this.clampToArena(s);
  }
  private spawnWeaponSpirit(owner: Unit, second = false): void {
    const s = new Unit();
    s.id = this.units.length;
    s.name = 'Spirit';
    s.summon = true;
    s.weapon = true;
    s.second = second;
    s.spiritHeals = owner.spiritHeals;
    s.owner = owner.id;
    s.behavior = Behavior.Melee;
    s.moveSpeed = owner.spiritHeals ? this.cfg.spiritMoveSpeed : 0.0;
    s.lifeLeft = 1.0e18;
    s.stats.setBase(StatId.Health, this.cfg.spiritHp);
    this.finishUnit(s);
    this.units.push(s);
    if (owner.spiritHeals) { s.x = owner.x + this.cfg.spiritSpawnOffset; s.y = owner.y; } // healing spirits then move by themselves
    this.syncWeaponSpirit(s);
    s.hp = this.maxHp(s);
    this.logSpawn(s);
  }

  /** Random enemy position: a pure function of (seed, fight number, spawn number); never touches the combat stream. */
  private placeEnemyRandomly(u: Unit, slot: number, reinforcement: boolean): void {
    const mul = (a: bigint, b: bigint): bigint => BigInt.asUintN(64, a * b);
    const r = new CombatRng(
      this.placementSeed ^ mul(BigInt(this.fightIndex), 0x9e3779b97f4a7c15n) ^ mul(BigInt(slot + 1), 0xd1b54a32d192ed03n) ^
        (reinforcement ? 0xabcdef12345n : 0n),
    );
    const { x: rx, y: ry } = this.partyRallyPoint();
    const hx = this.cfg.arenaW * 0.5 - this.cfg.enemyEdgeMargin;
    const hy = this.cfg.arenaH * 0.5 - this.cfg.enemyEdgeMargin;
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = (r.nextDouble() * 2.0 - 1.0) * hx;
      const y = (r.nextDouble() * 2.0 - 1.0) * hy;
      if (hypot(x - rx, y - ry) < this.cfg.enemyMinRallyDistance) continue;
      let clear = true;
      for (const o of this.units) {
        if (!o.enemy || o.removed) continue;
        if (hypot(x - o.x, y - o.y) < this.cfg.enemyMinSpacing) { clear = false; break; }
      }
      if (!clear) continue;
      u.x = x;
      u.y = y;
      return;
    }
    const off = ((slot % 5) - 2.0) * this.cfg.spawnSpacing;
    u.x = Math.max(-hx, Math.min(hx, -rx));
    u.y = Math.max(-hy, Math.min(hy, -ry));
    if (this.entryDoor === 0 || this.entryDoor === 2) u.x = Math.max(-hx, Math.min(hx, u.x + off));
    else u.y = Math.max(-hy, Math.min(hy, u.y + off));
  }
}

// ---------------------------------------------------------------------------------------------
// Headless helper: one whole fight at maximum speed (soak runs, parity checks, instant mode).
// ---------------------------------------------------------------------------------------------
export interface FightReport {
  state: FightState;
  ticks: number;
  seconds: number;
  enemiesKilled: number;
  partyAlive: number;
  firstDeath: CauseOfDeath;
  logText: string;
  summary: string;
}

export function runFightHeadless(
  data: CombatData, seed: bigint | number, party: string[], enemies: string[], floorNumber = 1, waves: WaveSpec[] = [],
  cfg: CombatConfig = defaultCombatConfig(),
): FightReport {
  const sim = new CombatSim(data, seed, cfg);
  for (const p of party) sim.addPartyUnit(p);
  for (const e of enemies) sim.addEnemy(e, floorNumber);
  for (const w of waves) sim.scheduleWave(w.atSeconds, w.enemies, floorNumber);
  sim.startFight();
  sim.runToEnd();
  return {
    state: sim.getState(),
    ticks: sim.tickCount(),
    seconds: sim.getTime(),
    enemiesKilled: sim.getEnemiesKilled(),
    partyAlive: sim.getUnits().filter((u) => !u.enemy && !u.summon && u.alive).length,
    firstDeath: { ...sim.getFirstDeath() },
    logText: sim.getLog().toText(),
    summary: sim.summaryText(),
  };
}
