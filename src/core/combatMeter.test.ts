// Combat meter: per-hero damage dealt, damage taken, healing and kills for the current fight, kept after it ends until the next one starts.
import { describe, expect, it } from 'vitest';
import { data, Place } from './combatTestKit';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { DamageTag, kNoUnit } from './eventBus';
import { CombatMeter, damageSource } from './combatMeter';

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
    sim.getBus().subscribe('HealApplied', (ev) => { healed += ev.effectiveAmount; });
    sim.getBus().subscribe('Restored', (ev) => { const t = sim.getUnit(ev.target)!; if (!t.enemy && !t.summon) healed += ev.amount; });
    sim.getBus().subscribe('Absorbed', (ev) => { if (!sim.getUnit(ev.target)!.enemy) healed += ev.amount; });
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
    for (const r of rows) {   // the segments of a bar add up to its number
      expect(Object.values(r.dealtParts).reduce((a, b) => a + b, 0)).toBeCloseTo(r.dealt, 6);
      expect(Object.values(r.healingParts).reduce((a, b) => a + b, 0)).toBeCloseTo(r.healing, 6);
    }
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

describe('combat meter sources', () => {
  it('names the segment of a hit', () => {
    expect(damageSource({ tags: DamageTag.Auto }, false)).toBe('basic');
    expect(damageSource({ tags: DamageTag.Ability, ability: 'AimedShot' }, false)).toBe('ability');
    expect(damageSource({ tags: DamageTag.Ability, ability: 'Riposte' }, false)).toBe('passive');
    expect(damageSource({ tags: DamageTag.Ability | DamageTag.Card }, false)).toBe('essence');
    expect(damageSource({ tags: DamageTag.Thorns }, false)).toBe('thorns');
    expect(damageSource({ tags: DamageTag.Auto }, true)).toBe('summon');
  });

  it('counts a soaked hit as healing for whoever gave the shield, and a potion for the drinker', () => {
    const { sim, f } = setup();
    const m = new CombatMeter();
    m.watch(sim);
    sim.startFight();
    const other = sim.getUnits().find((u) => !u.enemy && u.id !== f)!.id;
    const foe = sim.getUnits().find((u) => u.enemy)!.id;
    const t = sim.mutableUnit(f)!;
    t.mercyShield = 1000;
    t.shieldBy = other;
    sim.dealDamage(foe, f, 1, DamageTag.Auto);
    const giver = m.rowsBy('healing').find((r) => r.unit === other)!;
    expect(giver.healingParts.shield).toBeGreaterThan(0);
    expect(m.rowsBy('healing').find((r) => r.unit === f)!.taken).toBe(0);
    sim.getBus().raise('HealApplied', { source: kNoUnit, target: f, effectiveAmount: 7, kind: 'potion' });
    expect(m.rowsBy('healing').find((r) => r.unit === f)!.healingParts.potion).toBe(7);
  });

  it('counts bleed and poison for the hero who caused them, and Embers as damage taken', () => {
    const { sim, f } = setup();
    const m = new CombatMeter();
    m.watch(sim);
    sim.startFight();
    const foe = sim.getUnits().find((u) => u.enemy)!.id;
    sim.getBus().raise('RawDamage', { source: f, target: foe, amount: 12 });
    sim.getBus().raise('RawDamage', { source: kNoUnit, target: f, amount: 5 });
    const row = m.rowsBy('dealt').find((r) => r.unit === f)!;
    expect(row.dealtParts.essence).toBe(12);
    expect(row.taken).toBe(5);
  });
});
