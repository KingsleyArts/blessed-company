// Gameplay Laboratory: the numbers a test fight can change, with the values the fight would otherwise have. The values are read off a real
// test fight (hero level, floor and enemy multiplier applied), so nothing here repeats the stat maths.
import type { CombatData } from './combatData';
import { characterById, kBasicClasses } from './characters';
import { dungeonById, dungeonCast } from './dungeon';
import { skillOf } from './heroSheet';
import { kLabEncounters, labFloor, normalizeLab, type LabConfig } from './labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { StatId } from './statResolver';

/** `seconds`: a cast time, stored as typed (LabConfig.castTimes) and not as a multiplier, so an instant ability can be given one. */
export interface LabNumber { key: string; value: number; max?: number; whole?: boolean; seconds?: boolean }
export interface LabNumberRow { /** A hero row's class, an enemy row's name: what the number keys end in. */ id: string; /** The unit the values were read from (the sprite size is its own). */ unit: string; name: string; enemy: boolean; size?: LabNumber;   // size is filled in by the game, which owns the sprites
   /** Set for an enemy the picked encounter does not field: the floor its values were read at. */ otherFloor?: number;
   health?: LabNumber; damage?: LabNumber; healBelow?: LabNumber; range?: LabNumber; attackCast?: LabNumber; healCast?: LabNumber; cooldowns: (LabNumber & { ability: string; cast?: LabNumber })[] }

/** One row per hero class in the party and per enemy type any lab encounter fields (director, Dec 20: the picked encounter's alone hid the rest),
 *  as shipped: the configuration's own number changes are left out. */
export function labNumberRows(data: CombatData, config: LabConfig, enemyMult: number): LabNumberRow[] {
  const base = normalizeLab(config);
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(enemyMult));
  // No placement pause: the fight begins at once, with levels applied, and is read before it takes a step.
  rm.startLab({ ...base, numbers: {}, castTimes: {}, features: { positioning: false, intents: false, wagers: false, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false } });
  const sim = rm.getSim()!;
  const enc = kLabEncounters.find((e) => e.id === base.encounter)!;
  const site = dungeonById(base.dungeon);
  const cast = (names: readonly string[]): string[] => dungeonCast(site, names);
  const enemies = [...new Set(kLabEncounters.flatMap((e) => cast([...e.enemies, ...e.waveEnemies])))];
  // An enemy this encounter does not field is read at the floor it does fight on (the first encounter's that has it, unless a floor is set).
  const otherFloors = new Map<string, number>();
  for (const n of enemies) {
    if (cast(enc.enemies).includes(n)) continue;
    const own = cast(enc.waveEnemies).includes(n) ? enc : kLabEncounters.find((e) => cast([...e.enemies, ...e.waveEnemies]).includes(n))!;
    const floor = labFloor({ ...base, encounter: own.id });
    if (own !== enc) otherFloors.set(n, floor);
    sim.addEnemy(n, floor);   // not in this fight, or its wave has not arrived
  }
  const rows: LabNumberRow[] = [];
  const seen = new Set<string>();
  for (const u of sim.getUnits()) {
    const cls = u.enemy ? undefined : characterById(u.name)?.Class;
    const key = cls ?? u.name;
    if (u.summon || u.removed || seen.has(key)) continue;
    seen.add(key);
    const cooldowns: LabNumberRow['cooldowns'] = [];
    for (const id of [u.abilityId, ...u.extraAbilities.map((x) => x.id)]) {
      const seconds = (id === u.abilityId && u.activeCooldown > 0 ? u.activeCooldown : data.findAbility(id)?.Cooldown ?? 0) * (sim.config().abilityCooldownMult.get(id) ?? 1);
      const name = data.findAbility(id)?.Name;
      // A hero's swing ability uses the attack's windup, so it has no cast time of its own.
      const swing = !u.enemy && sim.config().swingAbilities.includes(id);
      const cast = name && !swing ? { key: `ability:${name}`, value: sim.config().abilityCastTimes.get(name) ?? 0, seconds: true } : undefined;
      if (id !== '' && seconds > 0) cooldowns.push({ key: `cooldown:${id}`, ability: skillOf(id, 'ability').name.replace(/([a-z])([A-Z])/g, '$1 $2'), value: seconds, cast });
    }
    const attack = sim.attackCastOf(u);
    rows.push({
      attackCast: { key: `attack:${attack.key}`, value: attack.seconds, seconds: true },
      otherFloor: u.enemy ? otherFloors.get(u.name) : undefined,
      healCast: u.healer && !u.spiritHeals ? { key: `healcast:${attack.key}`, value: attack.seconds, seconds: true } : undefined,
      id: key, unit: u.name, name: kBasicClasses.find((c) => c.Class === cls)?.DisplayName ?? u.name, enemy: u.enemy, cooldowns,
      health: { key: `health:${key}`, value: sim.maxHp(u) },
      damage: { key: `damage:${key}`, value: u.stats.get(StatId.Damage) },
      range: { key: `range:${key}`, value: sim.hexReachOf(u), max: 6, whole: true },   // 6 is as far as the hex distance holds exactly
      // A share of the ally's health, shown in percent. Party healers only.
      healBelow: u.healer && !u.enemy ? { key: `heal:${key}`, value: u.smiteThreshold * 100, max: 100 } : undefined,
    });
  }
  // Heroes first; enemies in one order whatever the encounter.
  return rows.sort((a, b) => Number(a.enemy) - Number(b.enemy) || (a.enemy ? enemies.indexOf(a.id) - enemies.indexOf(b.id) : 0));
}
