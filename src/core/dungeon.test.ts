import { describe, expect, it, vi } from 'vitest';
import { data } from './combatTestKit';
import { installShippedCastTimes } from './castTimes';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { kDungeons, kHomeDungeon } from './dungeon';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';

describe('dungeons', () => {
  it('name only enemies that exist', () => {
    for (const d of kDungeons) {
      const enemies = [d.melee, d.heavy, d.ranged, d.support, d.boss, ...d.bossMinions, ...(d.flanker ? [d.flanker] : [])];
      for (const name of enemies) {
        const row = data.findEnemy(name);
        expect(row, `${d.id}: ${name}`).toBeDefined();
        if (row!.Base !== '') expect(data.findEnemy(row!.Base), `${d.id}: base of ${name}`).toBeDefined();
      }
    }
    expect(kHomeDungeon.id).toBe('GoblinCave');
  });

  it('gives an enemy built on another its base\'s swing time and reach', () => {
    const brute = data.findEnemy('Brute')!;
    const variant = { ...brute, Name: 'TestBrute', Base: 'Brute' };
    data.enemies.push(variant);
    try {
      const cfg = defaultCombatConfig();
      installShippedCastTimes(cfg);
      cfg.hexMovement = true;
      cfg.vowHeavyBlows = 2;
      const sim = new CombatSim(data, 1, cfg);
      const a = sim.getUnit(sim.addEnemy('Brute', 1))!, b = sim.getUnit(sim.addEnemy('TestBrute', 1))!;
      expect([b.name, b.kit]).toEqual(['TestBrute', 'Brute']);
      expect(sim.hexReachOf(b)).toBe(sim.hexReachOf(a));
      expect(sim.attackCastOf(b)).toEqual(sim.attackCastOf(a));
      expect(b.stats.get(1)).toBe(a.stats.get(1));
    } finally { data.enemies.splice(data.enemies.indexOf(variant), 1); }
  });
});

describe('an expedition in each dungeon', () => {
  for (const d of kDungeons) {
    it(`reaches and ends the boss floor of ${d.name}`, () => {
      const session = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1, enemyMult: 0.02 }));
      session.rm.chooseDungeon(d.id);
      const names = new Set<string>();
      const flow = () => session.rm.getFlow();
      const spy = vi.spyOn(CombatSim.prototype, 'addEnemy');
      try {
        session.runAll();
        for (const c of spy.mock.calls) names.add(c[0]);
      } finally { spy.mockRestore(); }
      expect(flow().site.id).toBe(d.id);
      expect(flow().getResults().floorReached).toBe(d.floors);
      expect(names).toContain(d.boss);
      const mine = [d.melee, d.heavy, d.ranged, d.support, d.boss, d.flanker, 'WarBanner', 'HoardBrazier'];
      expect([...names].filter((n) => !mine.includes(n))).toEqual([]);
    }, 120000);
  }
});
