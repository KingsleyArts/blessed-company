// Gameplay Laboratory: the numbers a test fight can change, with the values the fight would otherwise have. The values are read off a real
// test fight (hero level, floor and enemy multiplier applied), so nothing here repeats the stat maths.
import type { CombatData } from './combatData';
import { kBasicClasses, kCharacters } from './characters';
import { dungeonCast, kDungeons, kHomeDungeon, type Dungeon } from './dungeon';
import { skillOf } from './heroSheet';
import { kLabEncounters, labFloor, normalizeLab, type LabConfig } from './labConfig';
import { kAdvancedClasses, kPromotionLevel, type AdvancedClass } from './promotion';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { StatId } from './statResolver';

/** `seconds`: a cast time, stored as typed (LabConfig.castTimes) and not as a multiplier, so an instant ability can be given one. */
export interface LabNumber { key: string; value: number; max?: number; whole?: boolean; seconds?: boolean }
export interface LabNumberRow { /** 'heroes', or the id of the dungeon whose enemy this is. */ section: string; /** A promoted class's row: the basic class it comes from. */ base?: string; advanced?: boolean; /** A hero row's class, an enemy row's name: what the number keys end in. */ id: string; /** The unit the values were read from (the sprite size is its own). */ unit: string; name: string; enemy: boolean; size?: LabNumber;   // size is filled in by the game, which owns the sprites
   /** Set for an enemy the picked encounter does not field: the floor its values were read at. */ otherFloor?: number;
   health?: LabNumber; damage?: LabNumber; healBelow?: LabNumber; range?: LabNumber; attackCast?: LabNumber; healCast?: LabNumber; cooldowns: (LabNumber & { ability: string; cast?: LabNumber })[] }

/** Every number the lab can change, as shipped (the configuration's own changes are left out; hero level, floor and enemy multiplier applied):
 *  one set per basic class with its advanced classes beside it, then each dungeon's enemies. A hero row is a class, not a character. A basic
 *  class is read at the configured level (10 at most, where it stops being basic), an advanced class at it (10 at least, where it begins). */
const kOff = { positioning: false, intents: false, wagers: false, buffs: false, heroTactics: false, enemyTactics: false, reassess: false, heroLines: false, enemyLines: false, extraRow: false, movementTactics: false, holdHealerException: false, slots: false };
/** The first-listed home-dungeon enemies in the order every dungeon's list shows them. */
const kEnemyOrder = ['Grunt', 'Archer', 'Brute', 'Shaman', 'Cutthroat'];

export function labNumberRows(data: CombatData, config: LabConfig, enemyMult: number): LabNumberRow[] {
  const base = normalizeLab(config);
  const probe = (over: Partial<LabConfig>) => {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(enemyMult));
    // No placement pause: the fight begins at once, with levels applied, and is read before it takes a step.
    rm.startLab({ ...base, numbers: {}, castTimes: {}, features: kOff, ...over });
    return rm.getSim()!;
  };
  const rows: LabNumberRow[] = [];

  // ---- heroes: each probe is a test fight of up to four characters, read before it takes a step
  const classes = kBasicClasses.map((c) => c.Class);
  const people = (cls: string, n: number) => kCharacters.filter((c) => c.Class === cls)[n]?.Id;
  const pad = (ids: string[]): string[] => {   // a fight needs three different characters
    for (const c of kCharacters) if (ids.length < 3 && !ids.includes(c.Id)) ids.push(c.Id);
    return ids;
  };
  const chunk = <T,>(list: T[]): T[][] => { const out: T[][] = []; for (let i = 0; i < list.length; i += 4) out.push(list.slice(i, i + 4)); return out; };
  const unitOf = (sim: ReturnType<typeof probe>, id: string) => sim.getUnits().find((u) => u.name === id && !u.enemy)!;
  const basicRows = new Map<string, LabNumberRow>();
  for (const group of chunk(classes)) {
    const heroes = group.map((c) => people(c, 0));
    const sim = probe({ heroes: pad(heroes).map((id) => ({ id })), level: Math.min(base.level, kPromotionLevel), paths: {}, dungeon: kHomeDungeon.id });
    group.forEach((c, i) => basicRows.set(c, unitRow(data, sim, unitOf(sim, heroes[i]), c, kBasicClasses.find((k) => k.Class === c)?.DisplayName ?? c, 'heroes', {})));
  }
  const advancedRows = new Map<string, LabNumberRow>();
  const advancedAll = kAdvancedClasses.filter((a) => classes.includes(a.baseClass));
  const hero = (a: AdvancedClass): string => people(a.baseClass, a.order - 1) ?? people(a.baseClass, 0);
  for (const group of chunk([...advancedAll])) {
    const paths = Object.fromEntries(group.map((a) => [hero(a), a.id]));
    const sim = probe({ heroes: pad(group.map(hero)).map((id) => ({ id })), level: Math.max(base.level, kPromotionLevel), paths, dungeon: kHomeDungeon.id });
    for (const a of group) advancedRows.set(a.id, unitRow(data, sim, unitOf(sim, hero(a)), a.id, a.name, 'heroes', { advanced: true, base: a.baseClass }));
  }
  for (const c of classes) {
    rows.push(basicRows.get(c)!);
    for (const a of advancedAll.filter((x) => x.baseClass === c)) rows.push(advancedRows.get(a.id)!);
  }

  // ---- enemies: the test fight's own, so that the picked encounter's enemies stand in it; the others are added at the floor they fight on
  const sim = probe({});
  const enc = kLabEncounters.find((e) => e.id === base.encounter)!;
  const site = kDungeons.find((d) => d.id === base.dungeon) ?? kHomeDungeon;
  const cast = (d: Dungeon, names: readonly string[]): string[] => dungeonCast(d, names);
  const fielded = new Set(cast(site, enc.enemies));
  const list = (d: Dungeon): string[] => [...new Set(cast(d, kEnemyOrder))];
  const floors = new Map<string, number>(), away = new Set<string>();
  for (const d of kDungeons) {
    for (const n of list(d)) {
      if (d.id === site.id && fielded.has(n)) continue;
      const own = d.id === site.id && cast(d, enc.waveEnemies).includes(n) ? enc : kLabEncounters.find((e) => cast(d, [...e.enemies, ...e.waveEnemies]).includes(n)) ?? enc;
      floors.set(n, labFloor({ ...base, encounter: own.id }));
      if (own !== enc) away.add(n);
      // Each dungeon's own strength (the sim's configuration is read-only to everything but this read-out of a scratch fight).
      Object.assign(sim.config() as { dungeonHealthMult: number; dungeonDamageMult: number }, { dungeonHealthMult: d.healthMult, dungeonDamageMult: d.damageMult });
      sim.addEnemy(n, floors.get(n)!);   // not in this fight, or its wave has not arrived
      Object.assign(sim.config() as { dungeonHealthMult: number; dungeonDamageMult: number }, { dungeonHealthMult: 1, dungeonDamageMult: 1 });
    }
  }
  for (const d of kDungeons) {
    for (const n of list(d)) {
      const u = sim.getUnits().find((x) => x.enemy && x.name === n && !x.removed);
      if (!u) continue;
      const row = unitRow(data, sim, u, n, n, d.id, {});
      if (away.has(n)) row.otherFloor = floors.get(n);
      rows.push(row);
    }
  }
  return rows;
}

/** One unit's values as the fight shows them. */
function unitRow(data: CombatData, sim: ReturnType<RunManager['getSim']> & object, u: ReturnType<typeof sim.getUnits>[number], id: string, name: string, section: string, extra: { advanced?: boolean; base?: string }): LabNumberRow {
  const cooldowns: LabNumberRow['cooldowns'] = [];
  for (const aid of [u.abilityId, ...u.extraAbilities.map((x) => x.id)]) {
    // A promoted hero's own cooldown (data/AdvancedClassData.csv) takes the place of the ability's.
    const own = aid === u.abilityId && u.activeCooldown > 0 ? u.activeCooldown : data.findAbility(aid)?.Cooldown ?? 0;
    const seconds = own * (sim.config().abilityCooldownMult.get(aid) ?? 1);
    const aname = data.findAbility(aid)?.Name;
    // A hero's swing ability uses the attack's windup, so it has no cast time of its own.
    const swing = !u.enemy && sim.config().swingAbilities.includes(aid);
    const cast = aname && !swing ? { key: `ability:${aname}`, value: sim.config().abilityCastTimes.get(aname) ?? 0, seconds: true } : undefined;
    if (aid !== '' && seconds > 0) cooldowns.push({ key: `cooldown:${aid}`, ability: skillOf(aid, 'ability').name.replace(/([a-z])([A-Z])/g, '$1 $2'), value: seconds, cast });
  }
  const full = !extra.advanced;   // an advanced class shares its basic class's reach, attack time and heal rule
  const attack = sim.attackCastOf(u);
  return {
    section, ...extra, id, unit: u.name, name, enemy: u.enemy, cooldowns,
    attackCast: full ? { key: `attack:${attack.key}`, value: attack.seconds, seconds: true } : undefined,
    healCast: full && u.healer && !u.spiritHeals ? { key: `healcast:${attack.key}`, value: attack.seconds, seconds: true } : undefined,
    health: { key: `health:${id}`, value: sim.maxHp(u) },
    damage: { key: `damage:${id}`, value: u.stats.get(StatId.Damage) },
    range: full ? { key: `range:${id}`, value: sim.hexReachOf(u), max: 6, whole: true } : undefined,   // 6 is as far as the hex distance holds exactly
    // A share of the ally's health, shown in percent. Party healers only.
    healBelow: full && u.healer && !u.enemy ? { key: `heal:${id}`, value: u.smiteThreshold * 100, max: 100 } : undefined,
  };
}
