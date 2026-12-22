// Second Dawn, Astral Convergence (Priestess), Chain Storm, Stormbind (Stormcaller), Meteorfall, Arcane Overload, Mana Singularity (Mage).
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import { type UnitId } from './eventBus';
import { hexCenter, hexDistance, worldToHex } from './hexGrid';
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
  for (const m of mates) Freeze(sim, m);
  sim.mutableUnit(h)!.attackTimer = -1e9;
  sim.mutableUnit(h)!.abilityId = '';
  const casts: string[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
  sim.startFight();
  return { sim, h, mates, ids, casts };
};
const runFor = (sim: CombatSim, seconds: number): void => { const t0 = sim.getTime(); while (sim.getTime() - t0 < seconds && sim.getState() === FightState.Running) sim.step(); };

describe('the table', () => {
  it('Priestess, Stormcaller and Mage have their sets', () => {
    expect(signaturesOf('Priest').map((s) => s.id).sort()).toEqual(['astral_convergence', 'divine_sanctuary', 'second_dawn']);
    expect(signaturesOf('Stormcaller').map((s) => s.id).sort()).toEqual(['chain_storm', 'stormbind', 'thunderhead']);
    expect(signaturesOf('Mage').map((s) => s.id).sort()).toEqual(['arcane_overload', 'mana_singularity', 'meteorfall']);
  });
});

describe('Second Dawn', () => {
  it('heals and shields only the allies under 35%, when one is under 25%', () => {
    const { sim, h, mates, casts } = setup('hlr_01', 'Priest', 'second_dawn', -3, [['Grunt', 4]], [['ftr_01', -2], ['cst_01', -4]]);
    const low = sim.mutableUnit(mates[0])!, ok = sim.mutableUnit(mates[1])!, mid = sim.maxHp(ok) * 0.3;
    ok.hp = mid;   // under 35% but not under 25%: shielded too once it fires
    runFor(sim, 1.6);
    expect(casts).not.toContain('SecondDawn');   // nobody under 25% yet
    low.hp = sim.maxHp(low) * 0.2;
    const hurt0 = low.hp;
    runFor(sim, 1.6);
    expect(casts).toContain('SecondDawn');
    expect(low.hp).toBeGreaterThan(hurt0 + sim.maxHp(low) * 0.55);
    expect(low.mercyShield).toBeGreaterThan(sim.maxHp(low) * 0.14);
    expect(ok.hp).toBeGreaterThan(mid + sim.maxHp(ok) * 0.55);
    expect(sim.getUnit(h)!.mercyShield).toBe(0);   // she was healthy
  });
});

describe('Astral Convergence', () => {
  it('raises damage for allies within 3 hexes, not farther', () => {
    const { sim, h, mates, casts } = setup('hlr_01', 'Priest', 'astral_convergence', -3, [['Grunt', 4], ['Grunt', 4, 1]], [['ftr_01', -2], ['cst_01', -3, 4]]);
    const near = sim.getUnit(mates[0])!, far = sim.getUnit(mates[1])!;
    const n0 = near.stats.get(StatId.Damage), f0 = far.stats.get(StatId.Damage);
    runFor(sim, 1.6);
    expect(casts).toContain('AstralConvergence');
    expect(near.stats.get(StatId.Damage)).toBeGreaterThan(n0 * 1.15);
    expect(sim.getUnit(h)!.stats.get(StatId.Damage)).toBeGreaterThan(0);
    expect(far.stats.get(StatId.Damage)).toBeCloseTo(f0, 5);
    expect(sim.getUnit(h)!.stats.get(StatId.HealPower)).toBeCloseTo(0.2, 4);
    runFor(sim, 9);
    expect(near.stats.get(StatId.Damage)).toBeCloseTo(n0, 4);
    expect(sim.getUnit(h)!.stats.get(StatId.HealPower)).toBeCloseTo(0, 4);
  });
});

describe('Chain Storm', () => {
  it('needs 3 scattered enemies; hits every one and Shocks it', () => {
    const clumped = setup('cst_01', 'Stormcaller', 'chain_storm', -5, [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2]]);
    runFor(clumped.sim, 1.6);
    expect(clumped.casts).not.toContain('ChainStorm');
    const { sim, ids, casts } = setup('cst_01', 'Stormcaller', 'chain_storm', -5, [['Grunt', 0, -4], ['Grunt', 1, 3], ['Grunt', 5, 0]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    runFor(sim, 1.6);
    expect(casts).toContain('ChainStorm');
    ids.forEach((id, i) => { expect(sim.getUnit(id)!.hp).toBeLessThan(hp0[i]); expect(sim.getUnit(id)!.shockLeft).toBeGreaterThan(0); });
  });
});

describe('Stormbind', () => {
  it('fires on 3 Shocked enemies: holds and strikes only the Shocked', () => {
    const { sim, ids, casts } = setup('cst_01', 'Stormcaller', 'stormbind', -5, [['Grunt', 0, -4], ['Grunt', 1, 3], ['Grunt', 5, 0], ['Grunt', 3, -3]]);
    runFor(sim, 1.6);
    expect(casts).not.toContain('Stormbind');
    for (const id of ids.slice(0, 3)) sim.mutableUnit(id)!.shockLeft = 10;
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    const stunSeen = new Map<number, number>();
    for (let i = 0; i < 90; ++i) { sim.step(); for (const id of ids) stunSeen.set(id, Math.max(stunSeen.get(id) ?? 0, sim.getUnit(id)!.stunLeft)); }
    expect(casts).toContain('Stormbind');
    for (const id of ids.slice(0, 3)) { expect(stunSeen.get(id)!).toBeGreaterThan(1); expect(sim.getUnit(id)!.hp).toBeLessThan(hp0[ids.indexOf(id)]); }
    expect(sim.getUnit(ids[3])!.hp).toBe(hp0[3]);
  });
});

describe('Meteorfall', () => {
  it('lands a second after it is called, on the cluster only', () => {
    const { sim, ids, casts } = setup('cst_01', 'Mage', 'meteorfall', -3, [['Grunt', 0], ['Grunt', 0, 1], ['Grunt', 1], ['Grunt', 0, -4]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    runFor(sim, 1.6);
    expect(casts).toContain('Meteorfall');
    runFor(sim, 1.5);
    for (let i = 0; i < 3; ++i) expect(sim.getUnit(ids[i])!.hp, `foe ${i}`).toBeLessThan(hp0[i]);
    expect(sim.getUnit(ids[3])!.hp).toBe(hp0[3]);
  });
});

describe('Arcane Overload', () => {
  it('speeds the Mage and its abilities for 7 s', () => {
    const { sim, h, casts } = setup('cst_01', 'Mage', 'arcane_overload', -4, [['Grunt', 3], ['Grunt', 3, 1]]);
    const u = sim.getUnit(h)!, a0 = u.stats.get(StatId.AttackSpeed), c0 = u.stats.get(StatId.CooldownReduction);
    runFor(sim, 1.6);
    expect(casts).toContain('ArcaneOverload');
    expect(u.stats.get(StatId.AttackSpeed)).toBeGreaterThan(a0 * 1.3);
    expect(u.stats.get(StatId.CooldownReduction)).toBeGreaterThan(c0 + 0.3);
    runFor(sim, 9);
    expect(u.stats.get(StatId.AttackSpeed)).toBeCloseTo(a0, 4);
    expect(u.stats.get(StatId.CooldownReduction)).toBeCloseTo(c0, 4);
  });
});

describe('Mana Singularity', () => {
  it('pulls scattered enemies together, then hits them all', () => {
    const { sim, ids, casts } = setup('cst_01', 'Mage', 'mana_singularity', -2, [['Grunt', 0], ['Grunt', 3, -1], ['Grunt', -3, 1], ['Grunt', 0, 3]]);
    const spread = (): number => { let s = 0; for (const a of ids) for (const b of ids) s += hexDistance(worldToHex(sim.getUnit(a)!.x, sim.getUnit(a)!.y), worldToHex(sim.getUnit(b)!.x, sim.getUnit(b)!.y)); return s; };
    const before = spread(), hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    runFor(sim, 1.6);
    expect(casts).toContain('ManaSingularity');
    expect(spread()).toBeLessThan(before);
    ids.forEach((id, i) => expect(sim.getUnit(id)!.hp, `foe ${i}`).toBeLessThan(hp0[i]));
    const cells = new Set(ids.map((id) => `${worldToHex(sim.getUnit(id)!.x, sim.getUnit(id)!.y).q},${worldToHex(sim.getUnit(id)!.x, sim.getUnit(id)!.y).r}`));
    expect(cells.size).toBe(ids.length);   // nobody stacked on one hex
  });
});
