// The Fighter signatures (Dec 22 drafts): Barbarian Blood Frenzy, Titan Cleave, Death Defiance; Warrior Last Bastion, Aegis Domain, Shield Breaker.
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import { DamageTag, type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { signaturesOf } from './signature';
import { StatId } from './statResolver';

const at = (sim: CombatSim, id: UnitId, q: number, r = 0): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
/** A Fighter on `path` with `sig` at hex 0, an optional Priest ally at hex -2, and the foes ([name, q, r]); foes are frozen and sturdy. */
const setup = (path: string, sig: string, foes: [string, number, number?][], ally = false) => {
  const c = defaultCombatConfig();
  c.hexMovement = true;
  c.heroPaths = new Map([['ftr_01', path]]);
  c.heroSignatures = new Map([['ftr_01', sig]]);
  const sim = new CombatSim(data, 2, c);
  const f = sim.addPartyUnit('ftr_01');
  const p = ally ? sim.addPartyUnit('hlr_01') : -1;
  const far = ally ? sim.addPartyUnit('cst_01') : -1;
  const ids = foes.map(([name]) => sim.addEnemy(name, 3));
  at(sim, f, 0);
  if (ally) { at(sim, p, -2); at(sim, far, -5); }
  foes.forEach(([, q, r], i) => at(sim, ids[i], q, r ?? 0));
  for (const id of ids) { Freeze(sim, id); Hardy(sim, id, 3); }
  const casts: string[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
  sim.startFight();
  return { sim, f, p, far, ids, casts, u: sim.mutableUnit(f)! };
};
const run = (sim: CombatSim, seconds: number): void => { for (let i = 0; i < seconds * 30 && sim.getState() === FightState.Running; ++i) sim.step(); };

describe('the Fighter signature table', () => {
  it('each Fighter path has three, each backed by data', () => {
    expect(signaturesOf('Barbarian').map((s) => s.id)).toEqual(['blood_frenzy', 'titan_cleave', 'death_defiance']);
    expect(signaturesOf('Warrior').map((s) => s.id)).toEqual(['last_bastion', 'aegis_domain', 'shield_breaker']);
  });
});

describe('Barbarian', () => {
  it('Blood Frenzy: faster and harder while hurt, and it ends on time', () => {
    const { sim, f, ids, casts, u } = setup('Barbarian', 'blood_frenzy', [['Grunt', 1]]);
    Hardy(sim, ids[0], 40);   // the fight outlasts the frenzy
    run(sim, 0.5);
    expect(casts).not.toContain('BloodFrenzy');   // healthy: waits
    const base = u.stats.get(StatId.AttackSpeed);
    u.hp = sim.maxHp(u) * 0.5;
    run(sim, 0.2);
    expect(casts).toContain('BloodFrenzy');
    expect(sim.getUnit(f)!.stats.get(StatId.AttackSpeed)).toBeGreaterThan(base * 1.2);
    sim.mutableUnit(f)!.hp = sim.maxHp(u);
    const t0 = sim.getTime();
    while (sim.getTime() - t0 < 8.0 && sim.getState() === FightState.Running) sim.step();
    expect(sim.getUnit(f)!.stats.get(StatId.AttackSpeed)).toBeLessThan(base * 1.1);   // the +35% has ended (he is above half health, so Primal Fury is off)
  });
  it('Blood Frenzy also fires after waiting 12 s ready', () => {
    const { sim, f, ids, casts } = setup('Barbarian', 'blood_frenzy', [['Grunt', 1]]);
    Hardy(sim, f, 20); Hardy(sim, ids[0], 20);
    run(sim, 11);
    expect(casts).not.toContain('BloodFrenzy');
    run(sim, 2);
    expect(casts).toContain('BloodFrenzy');
  });
  it('Titan Cleave: fires on 3 enemies within 2 hexes and hits all of them; not on 2', () => {
    const two = setup('Barbarian', 'titan_cleave', [['Grunt', 1], ['Grunt', 1, 1]]);
    run(two.sim, 0.5);
    expect(two.casts).not.toContain('TitanCleave');
    const { sim, ids, casts } = setup('Barbarian', 'titan_cleave', [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2, -1], ['Grunt', 6]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    run(sim, 0.3);
    expect(casts).toContain('TitanCleave');
    for (let i = 0; i < 3; ++i) expect(sim.getUnit(ids[i])!.hp, `foe ${i}`).toBeLessThan(hp0[i]);
    expect(sim.getUnit(ids[3])!.hp).toBe(hp0[3]);   // six hexes away
  });
  it('Death Defiance: the fatal blow leaves 1 health, nothing gets through for 5 s, once per fight', () => {
    const { sim, f, ids, casts, u } = setup('Barbarian', 'death_defiance', [['Grunt', 3]]);
    sim.mutableUnit(ids[0])!.stats.setBase(StatId.Damage, 0);   // only the test's own blows land
    u.hp = 5;
    sim.dealDamage(ids[0], f, 1, DamageTag.Auto, 500);
    expect(sim.getUnit(f)!.alive).toBe(true);
    expect(sim.getUnit(f)!.hp).toBeCloseTo(1, 5);
    expect(casts).toContain('DeathDefiance');
    expect(sim.dealDamage(ids[0], f, 1, DamageTag.Auto, 500)).toBe(0);
    run(sim, 5.5);
    expect(sim.getUnit(f)!.alive).toBe(true);
    sim.dealDamage(ids[0], f, 1, DamageTag.Auto, 500);
    expect(sim.getUnit(f)!.alive).toBe(false);   // used up
  });
  it('Death Defiance is ready again in the next fight', () => {
    const { sim, f, ids, u } = setup('Barbarian', 'death_defiance', [['Grunt', 3]]);
    u.hp = 5; sim.dealDamage(ids[0], f, 1, DamageTag.Auto, 500);
    expect(u.defianceUsed).toBe(true);
    sim.mutableUnit(f)!.hp = 100;
    run(sim, 0.1);
    (sim as unknown as { resetTransientState(x: unknown): void }).resetTransientState(u);
    expect(u.defianceUsed).toBe(false);
    expect(u.defianceLeft).toBe(0);
    expect(sim.mutableUnit(f)!.signatureAbility).toBe('DeathDefiance');
  });
});

describe('Warrior', () => {
  it('Last Bastion: a barrier and less damage for the ally under 30%', () => {
    const { sim, p, casts } = setup('Warrior', 'last_bastion', [['Grunt', 3]], true);
    run(sim, 0.5);
    expect(casts).not.toContain('LastBastion');
    const ally = sim.mutableUnit(p)!;
    ally.hp = sim.maxHp(ally) * 0.2;
    run(sim, 0.2);
    expect(casts).toContain('LastBastion');
    expect(ally.mercyShield).toBeGreaterThan(sim.maxHp(ally) * 0.39);
    expect(ally.dmgReduction).toBeCloseTo(0.3, 5);
  });
  it('Aegis Domain: allies within 2 hexes take 25% less; one farther away does not', () => {
    const { sim, p, f, far, casts } = setup('Warrior', 'aegis_domain', [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2, -1]], true);
    run(sim, 0.3);
    expect(casts).toContain('AegisDomain');
    expect(sim.getUnit(p)!.dmgReduction).toBeCloseTo(0.25, 5);
    expect(sim.getUnit(f)!.dmgReduction).toBeCloseTo(0.25, 5);
    expect(sim.getUnit(far)!.dmgReduction).toBe(0);
  });
  it('Shield Breaker: hits the sturdiest enemy, silences it for 2 s (and the silence ends with Essences off), and marks it', () => {
    const { sim, ids, casts } = setup('Warrior', 'shield_breaker', [['Grunt', 0, 1], ['Brute', 1]]);
    sim.mutableUnit(ids[1])!.stats.setBase(StatId.Health, 1000); sim.mutableUnit(ids[1])!.hp = 1000;
    const hp0 = sim.getUnit(ids[1])!.hp, grunt0 = sim.getUnit(ids[0])!.hp;
    run(sim, 0.3);
    expect(casts).toContain('ShieldBreaker');
    expect(sim.getUnit(ids[1])!.hp).toBeLessThan(hp0);
    expect(sim.getUnit(ids[0])!.hp).toBe(grunt0);
    expect(sim.getUnit(ids[1])!.ess.silenceLeft).toBeGreaterThan(1);
    expect(sim.getUnit(ids[1])!.ess.markLeft).toBeGreaterThan(5);
    run(sim, 2.5);
    expect(sim.getUnit(ids[1])!.ess.silenceLeft).toBe(0);
  });
});
