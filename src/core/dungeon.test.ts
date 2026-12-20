import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { installShippedCastTimes } from './castTimes';
import { CombatSim, defaultCombatConfig } from './combatSim';
import { kDungeons, kHomeDungeon } from './dungeon';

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
