import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { defaultLabConfig } from './labConfig';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { unitSheet } from './unitSheet';

describe('inspection sheet', () => {
  const rm = new RunManager(data, new MemoryMetaStore(), liveRunManagerOptions(1.1));
  const base = defaultLabConfig();
  rm.startLab({ ...base, features: { ...base.features, enemyTactics: true }, tactics: { 'Grunt#2': ['hunter'] } });
  const sim = rm.getSim()!;
  const sheets = sim.getUnits().map((u) => unitSheet(sim, data, u.id, base.level)!);

  it('shows heroes and enemies with their numbers and abilities', () => {
    expect(sheets.map((s) => s.name)).toEqual(['Bram', 'Elowen', 'Liriel', 'Grunt', 'Grunt', 'Brute', 'Archer', 'Shaman']);
    for (const s of sheets) {
      expect(s.hp, s.name).toBe(s.maxHp);
      expect([s.damage, s.attackSpeed, s.rangeHexes, s.moveSpeed].every((v) => v > 0), s.name).toBe(true);
      expect(s.skills.length, s.name).toBeGreaterThan(0);
      for (const skill of s.skills) expect(skill.name, s.name).not.toMatch(/PLACEHOLDER|_/);
    }
    expect(sheets[5]).toMatchObject({ enemy: true, classification: 'Tank', level: 'Floor 3' });
  });

  it('lists an enemy behavior under its own key', () => {
    expect(sheets.filter((s) => s.enemy).map((s) => [s.key, s.behaviors.map((b) => b.id)]).slice(0, 2)).toEqual([['Grunt#1', []], ['Grunt#2', ['hunter']]]);
    expect(unitSheet(sim, data, 99, 1)).toBeUndefined();
  });
});
