// Ground zones (Dec 22) and the three signatures built on them: Divine Sanctuary, Suppressing Volley, Thunderhead.
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import { type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { signaturesOf } from './signature';
import { StatId } from './statResolver';

const at = (sim: CombatSim, id: UnitId, q: number, r = 0): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
const setup = (hero: string, path: string, sig: string, heroHex: number, foes: [string, number, number?][], extra: [string, number, number?][] = []) => {
  const c = defaultCombatConfig();
  c.hexMovement = true;
  c.heroPaths = new Map([[hero, path]]);
  c.heroSignatures = new Map([[hero, sig]]);
  const sim = new CombatSim(data, 2, c);
  const h = sim.addPartyUnit(hero);
  const mates = extra.map(([id]) => sim.addPartyUnit(id));
  const ids = foes.map(([name]) => sim.addEnemy(name, 3));
  at(sim, h, heroHex);
  extra.forEach(([, q, r], i) => at(sim, mates[i], q, r ?? 0));
  foes.forEach(([, q, r], i) => at(sim, ids[i], q, r ?? 0));
  for (const id of ids) { Freeze(sim, id); Hardy(sim, id, 30); sim.mutableUnit(id)!.attackTimer = -1e9; }
  sim.mutableUnit(h)!.attackTimer = -1e9;   // the hero only casts its signature
  for (const m of mates) Freeze(sim, m);
  sim.mutableUnit(h)!.abilityId = '';
  const casts: string[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
  sim.startFight();
  return { sim, h, mates, ids, casts };
};
const runFor = (sim: CombatSim, seconds: number): void => { const t0 = sim.getTime(); while (sim.getTime() - t0 < seconds && sim.getState() === FightState.Running) sim.step(); };

describe('zone signatures: the table', () => {
  it('three classes got theirs', () => {
    expect(signaturesOf('Priest').map((s) => s.id)).toContain('divine_sanctuary');
    expect(signaturesOf('Sharpshooter').map((s) => s.id)).toContain('suppressing_volley');
    expect(signaturesOf('Stormcaller').map((s) => s.id)).toContain('thunderhead');
  });
});

describe('Divine Sanctuary', () => {
  it('heals allies standing in it, not ones outside, and ends after 8 s', () => {
    const { sim, h, mates, casts } = setup('hlr_01', 'Priest', 'divine_sanctuary', -2, [['Grunt', 4]], [['ftr_01', -2, 1], ['cst_01', -5]]);
    sim.mutableUnit(h)!.stats.setBase(StatId.HealPower, 0);
    const near = sim.mutableUnit(mates[0])!, far = sim.mutableUnit(mates[1])!;
    const maxN = sim.maxHp(near), maxF = sim.maxHp(far);
    near.hp = maxN * 0.5; far.hp = maxF * 0.5;
    sim.mutableUnit(h)!.hp = sim.maxHp(sim.getUnit(h)!) * 0.5;
    runFor(sim, 0.2);
    expect(casts).toContain('DivineSanctuary');
    runFor(sim, 4);
    expect(near.hp).toBeGreaterThan(maxN * 0.5 + maxN * 0.04 * 3);   // about 4% a second for 4 s
    expect(far.hp).toBe(maxF * 0.5);
    const after = near.hp;
    runFor(sim, 6);
    const gain = near.hp - after;
    expect(gain).toBeLessThan(maxN * 0.04 * 5);   // 4 s were left, not 6+
  });
  it('does not fire with healthy allies', () => {
    const { sim, casts } = setup('hlr_01', 'Priest', 'divine_sanctuary', -2, [['Grunt', 4]], [['ftr_01', -2, 1]]);
    runFor(sim, 1);
    expect(casts).not.toContain('DivineSanctuary');
  });
});

describe('zones end', () => {
  it('when their owner falls, and with the fight', () => {
    const { sim, h, mates, casts } = setup('hlr_01', 'Priest', 'divine_sanctuary', -2, [['Grunt', 4]], [['ftr_01', -2, 1]]);
    const m = sim.mutableUnit(mates[0])!;
    m.hp = sim.maxHp(m) * 0.5; sim.mutableUnit(h)!.hp = sim.maxHp(sim.getUnit(h)!) * 0.5;
    runFor(sim, 1.2);
    expect(casts).toContain('DivineSanctuary');
    expect((sim as unknown as { zones: unknown[] }).zones.length).toBe(1);
    sim.mutableUnit(h)!.hp = 1e-12;
    sim.dealDamage(sim.getUnit(h)!.id === 0 ? 1 : 0, h, 1, 0, 1e6);
    runFor(sim, 0.1);
    expect((sim as unknown as { zones: unknown[] }).zones.length).toBe(0);
  });
});

describe('Suppressing Volley', () => {
  it('rains damage on a cluster over 4 s and weakens what stands in it', () => {
    const { sim, ids, casts } = setup('arc_01', 'Sharpshooter', 'suppressing_volley', -3, [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2, 0], ['Grunt', 6, -3]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp), dmg0 = ids.map((id) => sim.getUnit(id)!.stats.get(StatId.Damage));
    runFor(sim, 0.7);
    expect(casts).toContain('SuppressingVolley');
    expect(sim.getUnit(ids[0])!.stats.get(StatId.Damage)).toBeLessThan(dmg0[0] * 0.9);
    runFor(sim, 4);
    for (let i = 0; i < 3; ++i) expect(sim.getUnit(ids[i])!.hp, `foe ${i}`).toBeLessThan(hp0[i]);
    expect(sim.getUnit(ids[3])!.hp).toBe(hp0[3]);   // outside
    expect(sim.getUnit(ids[3])!.stats.get(StatId.Damage)).toBeCloseTo(dmg0[3], 5);
    runFor(sim, 3);
    expect(sim.getUnit(ids[0])!.stats.get(StatId.Damage)).toBeCloseTo(dmg0[0], 4);   // the weakness ended
    const hp = sim.getUnit(ids[0])!.hp;
    runFor(sim, 1);
    expect(sim.getUnit(ids[0])!.hp).toBe(hp);   // the rain ended
  });
});

describe('Thunderhead', () => {
  it('fires on 4 enemies, not 3, and bolts Shock them', () => {
    const three = setup('cst_01', 'Stormcaller', 'thunderhead', -4, [['Grunt', 1], ['Grunt', 3], ['Grunt', 5]]);
    runFor(three.sim, 1);
    expect(three.casts).not.toContain('Thunderhead');
    const { sim, ids, casts } = setup('cst_01', 'Stormcaller', 'thunderhead', -4, [['Grunt', 1], ['Grunt', 3], ['Grunt', 5], ['Grunt', 2, 3]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    runFor(sim, 7);
    expect(casts).toContain('Thunderhead');
    const hit = ids.filter((id, i) => sim.getUnit(id)!.hp < hp0[i]);
    expect(hit.length).toBeGreaterThan(1);   // random targets
    runFor(sim, 0.1);
    expect(ids.some((id) => sim.getUnit(id)!.shockLeft > 0)).toBe(true);   // the latest bolt's target is Shocked
  });
  it('is deterministic for a seed', () => {
    const run = (): number[] => { const s = setup('cst_01', 'Stormcaller', 'thunderhead', -4, [['Grunt', 1], ['Grunt', 3], ['Grunt', 5], ['Grunt', 2, 3]]); runFor(s.sim, 7); return s.ids.map((id) => Math.round(s.sim.getUnit(id)!.hp * 1000)); };
    expect(run()).toEqual(run());
  });
});
