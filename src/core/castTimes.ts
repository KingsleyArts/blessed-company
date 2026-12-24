// CastTimes.h port: the shipped cast-time and windup table (director, Nov 18). Core tests leave CombatConfig's tables empty
// (instant actions); the combat scene calls installShippedCastTimes. ALL NUMBERS ARE PLACEHOLDERS to tune with the soak.
import type { CombatConfig } from './combatSim';
import { kBasicClasses } from './characters';
import { ADV } from './advancedTune';

export function installShippedCastTimes(cfg: CombatConfig): void {
  // Auto actions of the melee classes and enemies, by unit name: a short windup inside the attack-speed interval.
  cfg.autoWindups = new Map([
    ['Warrior', 0.3], ['Barbarian', 0.3], ['Assassin', 0.15],
    ['Grunt', 0.3], ['Cutthroat', 0.3], ['Brute', 0.5], ['Archer', 0.5], ['Shaman', 0.6], ['Champion', 0.4],   // the Cutthroat swings like the Grunt (DRAFT)
  ]);
  // Casters (director, Nov 21): Arcane Shot (Mage) and Searing Light (Priestess) have NO attack timer. They cast back to back and
  // the cast time is the only limit; AttackSpeed shortens it. DRAFT cast times in seconds at the class's base AttackSpeed; each
  // landing is scaled by cast time x base AttackSpeed (Mage 2.0 x 0.7 = 1.4x damage, Priestess 1.6 x 0.8 = 1.28x damage and heal),
  // so DPS and healing per second stay what ClassData says and only the chunkiness changes.
  cfg.autoCastTimes = new Map([['Mage', 2.0], ['Priest', 1.5], ['Summoner', 1.5]]);
  // Spirit Bolt (director Nov 22) casts like Arcane Shot. DRAFT 1.5 s x base AttackSpeed 0.9 = 1.35x of the Summoner's lower Damage 8
  // (about 10.8 per bolt, 7.2 per second against the Mage's 22.4 and 11.2), since the Summoner is a healer.
  // Arcane Shot and Searing Light's bolt fly to the target (DRAFT speed, world units per second); Searing Light's heal lands instantly.
  cfg.projectileUnits = ['Mage', 'Priest', 'Summoner'];
  cfg.projectileSpeed = 1400.0;
  // Abilities, by ability name. Rage and GroupHeal stay instant: Rage is a buff,
  // and GroupHeal fires in the gap between a caster's auto casts (an ability never starts during another cast).
  cfg.abilityCastTimes = new Map([
    ['Fireball', 1.2], ['Execute', 0.4], ['GreaterSpirit', 2.0],   // Cleave has none: it takes a swing (CombatConfig swingAbilities)
    ['CrushingBlow', 1.8],   // the Brute's telegraph (director Nov 22): long enough to answer with Divine Shield
    // Goblin Champion (boss: eliteWindupFactor 1.5 stretches these, so Crushing Strike shows 1.8 s and Sweeping Cleave 1.5 s). DRAFT.
    ['CrushingStrike', 1.2], ['SweepingCleave', 1.0],
    // Dungeon specials (director Dec 23, DRAFT).
    ['WarChant', 1.0], ['PackHowl', 0.8], ['WebShot', 0.8], ['RootSlam', 1.5], ['SpiritBloom', 1.2], ['GraspingRoots', 1.2], ['FireBurst', 1.2], ['TailSweep', 1.5], ['FireBreath', 1.5],
  ]);
  if (ADV.aimedShotCast > 0) cfg.abilityCastTimes.set('AimedShot', ADV.aimedShotCast);   // Sharpshooter (data/AdvancedTuneData.csv)
  // The five basic classes of the roster (data/BasicClassData.csv, from the roster workbook): windup, cast time and projectile by class id.
  for (const k of kBasicClasses) {
    if (k.AutoWindup > 0) cfg.autoWindups.set(k.Class, k.AutoWindup);
    if (k.AutoCastTime > 0) cfg.autoCastTimes.set(k.Class, k.AutoCastTime);
    if (k.Projectile && !cfg.projectileUnits.includes(k.Class)) cfg.projectileUnits.push(k.Class);
  }
  // Recovery after a Champion swing ability lands: it cannot start its next swing for this long (seconds). DRAFT.
  cfg.abilityRecovery = new Map([['CrushingStrike', 1.0], ['SweepingCleave', 0.8]]);
}

/** The Nov 18 table exactly as the C++ build ships it: the golden combat fixtures (spec-tests/combat, built from CombatSim.h) were recorded
 *  with it, so combatScenario.ts installs THIS one. Never edit it without regenerating the fixtures (tools/golden/build_combat_golden.ps1). */
export function installLegacyCastTimes(cfg: CombatConfig): void {
  cfg.autoWindups = new Map([
    ['Warrior', 0.3], ['Barbarian', 0.3], ['Assassin', 0.15], ['Mage', 0.4], ['Priest', 0.4],
    ['Grunt', 0.3], ['Brute', 0.5], ['Archer', 0.5], ['Shaman', 0.6],
  ]);
  cfg.abilityCastTimes = new Map([
    ['GroupHeal', 1.5], ['Fireball', 1.2], ['Execute', 0.4], ['GreaterSpirit', 2.0],
  ]);
}
