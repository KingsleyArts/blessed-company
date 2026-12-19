import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { data } from './combatTestKit';
import type { EventName } from './eventBus';
import { defaultLabConfig, kLabEncounters, type LabConfig } from './labConfig';
import { LabMetrics, type LabReport } from './labMetrics';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';

// The control record for the behavior plan: every event of a set of test fights, with where each unit stood and whom it aimed at, as
// one short hash an encounter. With new systems switched off these must not move. Re-record them only when balance or a combat rule
// changes on purpose (the failure shows the new values).
// Events added later are left out on purpose, so adding one does not move the record.
const kEvents: EventName[] = ['FightStarted', 'FightEnded', 'AttackStarted', 'DamageDealt', 'DamageTaken', 'HealApplied', 'Absorbed',
  'Restored', 'RawDamage', 'AbilityCast', 'ExecuteFx', 'LeapFx', 'ChainFx', 'TrapFx', 'ParryFx', 'UnitDied', 'EnemyKilled', 'EnrageTick'];
const kSeeds = [1, 42, 977];

function recorder(): { watch(sim: CombatSim): void; tick(sim: CombatSim): void; add(text: string): void; hash(): string } {
  let hash = 2166136261;
  const add = (text: string): void => { for (let i = 0; i < text.length; ++i) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0; };
  return {
    add,
    watch: (sim) => { for (const name of kEvents) sim.getBus().subscribe(name, (ev) => add(`${name}${JSON.stringify(ev, round)}@${sim.getTime().toFixed(3)};`)); },
    tick: (sim) => { for (const u of sim.getUnits()) add(`${u.id},${u.x.toFixed(1)},${u.y.toFixed(1)},${u.target},${u.hp.toFixed(2)};`); },
    hash: () => hash.toString(16),
  };
}
const round = (_: string, v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

/** One lab fight per seed, looked at after every sim step. */
function labFights(over: Partial<LabConfig>): { hash: string; reports: LabReport[] } {
  const record = recorder();
  const reports: LabReport[] = [];
  for (const seed of kSeeds) {
    const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
    rm.startLab({ ...defaultLabConfig(), ...over, seed });
    const sim = rm.getSim()!;
    record.watch(sim);
    if (rm.isPlacing()) rm.confirmPlacement();
    for (let i = 0; i < 60000 && !rm.getLabResult(); ++i) { rm.tick(sim.config().dt); record.tick(sim); }
    const { metrics, ...result } = rm.getLabResult()!;   // fails here if a fight never ended
    record.add(JSON.stringify(result, round));
    reports.push(metrics!);
  }
  return { hash: record.hash(), reports };
}

/** The classes the lab cannot field (debug and advanced ones, spirits included), on hexes without it. */
function classFights(party: string[]): string {
  const record = recorder();
  for (const seed of kSeeds) {
    const cfg = defaultCombatConfig();
    cfg.hexMovement = true;
    const sim = new CombatSim(data, seed, cfg);
    for (const name of party) sim.addPartyUnit(name);
    for (const name of ['Grunt', 'Grunt', 'Archer', 'Shaman', 'Brute']) sim.addEnemy(name, 3);
    record.watch(sim);
    sim.startFight();
    while (!sim.finished()) { sim.step(); record.tick(sim); }
  }
  return record.hash();
}

const ids = (...list: string[]): LabConfig['heroes'] => list.map((id) => ({ id }));

describe('lab control record', () => {
  it('fights every encounter and class the same as recorded', () => {
    const now = {
      ...Object.fromEntries(kLabEncounters.map((e) => [e.id, labFights({ encounter: e.id }).hash])),
      fourHeroes: labFights({ encounter: 'mixed', heroes: ids('ftr_01', 'hlr_01', 'arc_01', 'rog_01') }).hash,
      casterAndRogue: labFights({ encounter: 'cutthroat', heroes: ids('ftr_02', 'cst_01', 'rog_01') }).hash,
      debugClasses: classFights(['Warrior', 'Priest', 'Summoner', 'Barbarian']),
      moreClasses: classFights(['Assassin', 'Mage', 'Stormcaller', 'Duelist']),
      advancedRanged: classFights(['Warrior', 'Priest', 'Sharpshooter', 'Trapper']),
    };
    expect(now).toEqual({
      melee: '7ac5a87a', swarm: 'f5b81b0c', ranged: '1df6b25e', mixed: '6fb87b0b', shaman: 'c96f014e', cutthroat: 'bbd9f52e',
      reinforced: 'dacd5651', elite: 'de40d2b', fourHeroes: '3d8bed5e', casterAndRogue: '5d30a8f2', debugClasses: '35b7c005',
      moreClasses: '99894c60', advancedRanged: '1938bf39',
    });
  }, 120_000);

  it('fights the same with the behavior switches on and nothing equipped', () => {
    const features = { ...defaultLabConfig().features, heroTactics: true, enemyTactics: true };
    for (const e of kLabEncounters) expect(labFights({ encounter: e.id, features }).hash, e.id).toBe(labFights({ encounter: e.id }).hash);
  }, 120_000);

  it('equips behaviors by class and enemy name, each side only with its switch on', () => {
    const tactics = { BasicFighter: ['a'], 'Grunt#2': ['b'] };
    const equipped = (heroTactics: boolean, enemyTactics: boolean): [string, readonly string[]][] => {
      const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
      rm.startLab({ ...defaultLabConfig(), tactics, features: { ...defaultLabConfig().features, heroTactics, enemyTactics } });
      return [...rm.getSim()!.config().tactics];
    };
    expect(equipped(false, false)).toEqual([]);
    expect(equipped(true, false)).toEqual([['ftr_01', ['a']]]);
    expect(equipped(false, true)).toEqual([['Grunt#2', ['b']]]);
  });

  it('measures each hero and the enemies, the same on a replay', () => {
    const a = labFights({ encounter: 'mixed' }).reports;
    expect(labFights({ encounter: 'mixed' }).reports).toEqual(a);
    for (const metrics of a) {
      expect(metrics.heroes.length).toBe(3);
      expect(metrics.heroes.reduce((sum, h) => sum + h.dealt, 0)).toBeGreaterThan(0);
      for (const h of metrics.heroes) { expect(h.moving).toBeGreaterThanOrEqual(0); expect(h.moving).toBeLessThanOrEqual(1); }
      expect(metrics.enemyMoving).toBeGreaterThan(0);
    }
  });

  it('counts leaving a living target, and walking only when the unit really moves', () => {
    const sim = new CombatSim(data, 1, defaultCombatConfig());
    const hero = sim.getUnit(sim.addPartyUnit('Warrior'))!;
    const first = sim.addEnemy('Grunt', 1), second = sim.addEnemy('Grunt', 1);
    const metrics = new LabMetrics(sim);
    hero.target = first;
    metrics.sample();
    hero.target = second;
    hero.x += 40;
    metrics.sample();
    hero.hexStepLeft = 1;   // halfway through a step and held there
    metrics.sample();
    sim.getUnit(second)!.alive = false;
    hero.target = first;
    metrics.sample();
    const [row] = metrics.report().heroes;
    expect(row.switches).toBe(1);
    expect(row.moving).toBeCloseTo(0.25, 6);
  });
});
