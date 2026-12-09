import { describe, expect, it } from 'vitest';
import { Rng } from './rng';
import { buffCost, kBuffPool, rollOffer, sumBuffs } from './buffs';

describe('group buffs', () => {
  it('has the 12-buff pool in three groups', () => {
    expect(kBuffPool.length).toBe(12);
    expect(new Set(kBuffPool.map((d) => d.group))).toEqual(new Set(['Offense', 'Defense', 'Sustain']));
  });
  it('costs scale with strength and duration and stay within the gauge', () => {
    const small = buffCost({ id: 'damage', power: 0, rooms: 1 }), big = buffCost({ id: 'damage', power: 2, rooms: 3 });
    expect(big).toBeGreaterThan(small);
    for (const d of kBuffPool) for (let p = 0; p < 3; ++p) for (let r = 1; r <= 3; ++r) { const c = buffCost({ id: d.id, power: p, rooms: r }); expect(c).toBeGreaterThanOrEqual(5); expect(c).toBeLessThanOrEqual(100); }
  });
  it('never offers a skipped id and runs dry gracefully', () => {
    const rng = new Rng(3);
    const skip = kBuffPool.slice(0, 11).map((d) => d.id);
    for (let i = 0; i < 20; ++i) expect(rollOffer(rng, skip)?.id).toBe(kBuffPool[11].id);
    expect(rollOffer(rng, kBuffPool.map((d) => d.id))).toBeUndefined();
  });
  it('sums timed buffs and ignores instant ones', () => {
    const e = sumBuffs([{ id: 'damage', power: 1, rooms: 2 }, { id: 'damage', power: 0, rooms: 1 }, { id: 'smite', power: 1, rooms: 1 }]);
    expect(e.damage).toBeCloseTo(0.2 + 0.12, 6);
  });
});

describe('heal on kill', () => {
  it('heals every hero for a share of the dead enemy\'s health, so bigger enemies heal more', async () => {
    const { CombatSim } = await import('./combatSim');
    const { data } = await import('./combatTestKit');
    const { noBuffEffects } = await import('./buffs');
    const heal = (enemy: string): number => {
      const sim = new CombatSim(data, 5);
      const w = sim.addPartyUnit('Warrior');
      const e = sim.addEnemy(enemy, 1);
      sim.startFight();
      sim.setBuffEffects({ ...noBuffEffects(), killHeal: 0.15 });
      sim.mutableUnit(w)!.hp = 10;
      const u = sim.getUnit(e)!;
      sim.dealDamage(w, e, sim.maxHp(u) * 5, 0);
      return sim.getUnit(w)!.hp - 10;
    };
    expect(heal('Brute')).toBeGreaterThan(heal('Grunt') * 1.5);
  });
});
