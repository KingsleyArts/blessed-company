// Combat meter: per-hero damage dealt, damage taken, healing and kills for the current fight, kept after it ends until the next one starts.
import { describe, expect, it } from 'vitest';
import { data, Place } from './combatTestKit';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { CombatMeter } from './combatMeter';

const setup = () => {
  const sim = new CombatSim(data, 3, defaultCombatConfig());
  const f = sim.addPartyUnit('ftr_01'), h = sim.addPartyUnit('hlr_01'), c = sim.addPartyUnit('cst_01');
  const g1 = sim.addEnemy('Grunt', 1), g2 = sim.addEnemy('Grunt', 1);
  Place(sim, f, 300, 300); Place(sim, h, 220, 340); Place(sim, c, 220, 260); Place(sim, g1, 520, 290); Place(sim, g2, 540, 330);
  return { sim, f, h, c };
};
const finish = (sim: CombatSim): void => { for (let i = 0; i < 30 * 120 && sim.getState() === FightState.Running; i++) sim.step(); };

describe('combat meter', () => {
  it('lists every hero and totals the fight from the combat events', () => {
    const { sim, f } = setup();
    const m = new CombatMeter();
    m.watch(sim);
    expect(m.hasData()).toBe(false);
    let dealt = 0, taken = 0, healed = 0, kills = 0;
    sim.getBus().subscribe('DamageDealt', (ev) => { if (!sim.getUnit(ev.source)!.enemy) dealt += ev.amount; });
    sim.getBus().subscribe('DamageTaken', (ev) => { if (!sim.getUnit(ev.target)!.enemy) taken += ev.amount; });
    sim.getBus().subscribe('HealApplied', (ev) => { if (ev.source >= 0) healed += ev.effectiveAmount; });
    sim.getBus().subscribe('EnemyKilled', () => { kills++; });
    sim.startFight();
    expect(m.isLive()).toBe(true);
    finish(sim);
    expect(sim.getState()).toBe(FightState.Won);
    expect(m.isLive()).toBe(false);
    const rows = m.rowsBy('dealt');
    expect(rows.map((r) => r.hero).sort()).toEqual(['cst_01', 'ftr_01', 'hlr_01']);
    const sum = (k: 'dealt' | 'taken' | 'healing' | 'kills') => rows.reduce((a, r) => a + r[k], 0);
    expect(sum('dealt')).toBeCloseTo(dealt, 6);
    expect(sum('taken')).toBeCloseTo(taken, 6);
    expect(sum('healing')).toBeCloseTo(healed, 6);
    expect(sum('kills')).toBe(kills);
    expect(kills).toBe(2);
    expect(rows[0].dealt).toBeGreaterThanOrEqual(rows[1].dealt);
    expect(m.rowsBy('taken')[0].unit).toBe(f);   // the Fighter stands in front
  });

  it('keeps the last fight after it ends and resets only when a new fight starts', () => {
    const a = setup();
    const m = new CombatMeter();
    m.watch(a.sim);
    a.sim.startFight();
    finish(a.sim);
    const before = m.rowsBy('dealt').map((r) => r.dealt);
    expect(before.some((v) => v > 0)).toBe(true);
    const b = setup();
    m.watch(b.sim);
    expect(m.rowsBy('dealt').map((r) => r.dealt)).toEqual(before);   // a new sim alone does not clear it
    b.sim.startFight();
    expect(m.rowsBy('dealt').every((r) => r.dealt === 0)).toBe(true);
    const c = setup();
    c.sim.startFight();
    m.watch(c.sim);   // first seen mid-fight: it adopts that fight
    expect(m.isLive()).toBe(true);
    finish(c.sim);
    expect(m.rowsBy('dealt')[0].dealt).toBeGreaterThan(0);
    m.watch(b.sim);
    b.sim.getBus().raise('FightStarted', { fightIndex: 9 });
    b.sim.getBus().raise('DamageDealt', { source: b.f, target: 3, amount: 50, crit: false, tags: 0 });
    expect(m.rowsBy('dealt')[0].dealt).toBe(50);   // watched again: counted once, not twice
    b.sim.getBus().raise('FightStarted', { fightIndex: 10 });
    a.sim.getBus().raise('DamageDealt', { source: a.f, target: 3, amount: 50, crit: false, tags: 0 });
    expect(m.rowsBy('dealt').every((r) => r.dealt === 0)).toBe(true);   // the old sim no longer counts
  });
});
