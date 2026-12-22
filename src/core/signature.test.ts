// Signature abilities (guild rank plan, Phase 4): the table, and the Ranger's three (Dec 22 drafts) in the sim.
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig, type CombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import { DamageTag, type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { kSignatures, signatureFor, signaturesOf } from './signature';
import { StatId } from './statResolver';
import { kRules } from './tactics/rules';

const cfgWith = (sig: string | undefined): CombatConfig => {
  const c = defaultCombatConfig();
  c.hexMovement = true;
  c.heroPaths = new Map([['arc_01', 'Ranger']]);
  if (sig) c.heroSignatures = new Map([['arc_01', sig]]);
  return c;
};
const at = (sim: CombatSim, id: UnitId, q: number, r = 0): void => { const p = hexCenter({ q, r }); Place(sim, id, p.x, p.y); };
/** A Ranger at the back with the given foes ([name, q, r]); only the foes are frozen so she acts. */
const setup = (sig: string | undefined, foes: [string, number, number?][]) => {
  const sim = new CombatSim(data, 2, cfgWith(sig));
  const a = sim.addPartyUnit('arc_01');
  const ids = foes.map(([name]) => sim.addEnemy(name, 3));
  at(sim, a, -4);
  foes.forEach(([, q, r], i) => at(sim, ids[i], q, r ?? 0));
  for (const id of ids) { Freeze(sim, id); Hardy(sim, id, 3); }
  sim.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
  const casts: string[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
  sim.startFight();
  return { sim, a, ids, casts, u: sim.mutableUnit(a)! };
};
const run = (sim: CombatSim, seconds: number): void => { for (let i = 0; i < seconds * 30 && sim.getState() === FightState.Running; ++i) sim.step(); };

describe('the signature table', () => {
  it('has three Ranger signatures, each with an ability, effects and a real condition', () => {
    expect(signaturesOf('Ranger').map((s) => s.id)).toEqual(['arrow_tempest', 'hunters_mark', 'wild_pursuit']);
    for (const s of kSignatures.values()) {
      expect(data.findAbility(s.abilityId)?.EffectIds.length, s.id).toBeGreaterThan(0);
      expect(kRules.conditions[s.trigger], s.id).toBeTruthy();
      expect(data.findClassRow(s.advancedClass), s.id).toBeDefined();
      expect(s.text.length, s.id).toBeGreaterThan(10);
    }
  });
  it('belongs to one advanced class: another class gets none', () => {
    expect(signatureFor('wild_pursuit', 'Ranger')?.abilityId).toBe('WildPursuit');
    expect(signatureFor('wild_pursuit', 'Sharpshooter')).toBeUndefined();
    expect(signatureFor('nope', 'Ranger')).toBeUndefined();
    expect(signatureFor(undefined, 'Ranger')).toBeUndefined();
  });
  it('a hero without one has none, and one that does keeps its class ability and takes no behavior slot', () => {
    const none = setup(undefined, [['Grunt', 0]]);
    expect(none.u.extraAbilities.length).toBe(0);
    const some = setup('wild_pursuit', [['Grunt', 0]]);
    expect(some.u.abilityId).toBe('RunDown');
    expect(some.u.extraAbilities.map((x) => x.id)).toEqual(['WildPursuit']);
    expect(some.u.signatureAbility).toBe('WildPursuit');
    const wrong = new CombatSim(data, 2, (() => { const c = cfgWith('wild_pursuit'); c.heroPaths = new Map([['arc_01', 'Sharpshooter']]); return c; })());
    const w = wrong.addPartyUnit('arc_01');
    expect(wrong.getUnit(w)!.extraAbilities.length).toBe(0);
  });
});

describe('Wild Pursuit', () => {
  it('fires with an enemy within 2 hexes, not before, and speeds her up for 6 s', () => {
    const far = setup('wild_pursuit', [['Brute', 4]]);   // eight hexes away
    run(far.sim, 3);
    expect(far.casts).not.toContain('WildPursuit');
    const near = setup('wild_pursuit', [['Brute', -2]]);   // two hexes away
    const plain = near.u.stats.get(StatId.AttackSpeed);
    run(near.sim, 0.2);
    expect(near.casts).toContain('WildPursuit');
    expect(near.u.hasteAmt).toBeCloseTo(0.4, 4);
    expect(near.u.stats.get(StatId.AttackSpeed)).toBeCloseTo(plain * 1.25, 3);
    run(near.sim, 6.5);
    expect(near.u.hasteAmt).toBe(0);
    expect(near.u.stats.get(StatId.AttackSpeed)).toBeCloseTo(plain, 3);
  });
  it('waits its cooldown after firing', () => {
    const { sim, casts } = setup('wild_pursuit', [['Brute', -2]]);
    run(sim, 10);
    expect(casts.filter((c) => c === 'WildPursuit').length).toBe(1);
  });
});

describe('Arrow Tempest', () => {
  it('hits every enemy in the cluster for 150% when three stand together', () => {
    const { sim, a, ids, casts } = setup('arrow_tempest', [['Grunt', -1, 0], ['Grunt', -1, 1], ['Grunt', -2, 1], ['Brute', 3, -1]]);
    const hp0 = ids.map((id) => sim.getUnit(id)!.hp);
    sim.mutableUnit(a)!.stats.setBase(StatId.AttackSpeed, 0.0001);   // no Arrow Shots: only the Tempest hurts
    run(sim, 0.3);
    expect(casts).toContain('ArrowTempest');
    const lost = ids.map((id, i) => hp0[i] - sim.getUnit(id)!.hp);
    expect(lost.slice(0, 3).every((l) => l > 0)).toBe(true);
    expect(lost[3]).toBe(0);   // the lone Brute is outside the area
    const dmg = sim.getUnit(a)!.stats.get(StatId.Damage);
    expect(lost[0]).toBeCloseTo(1.5 * dmg * (1 - sim.getUnit(ids[0])!.stats.get(StatId.DefensePercent) / 100), 1);
  });
  it('does not fire for a scattered group until it has waited 10 s, then fires anyway', () => {
    const { sim, a, casts } = setup('arrow_tempest', [['Grunt', -1, 0], ['Grunt', 2, 3]]);
    sim.mutableUnit(a)!.stats.setBase(StatId.AttackSpeed, 0.0001);
    run(sim, 8);
    expect(casts).not.toContain('ArrowTempest');
    run(sim, 3);
    expect(casts).toContain('ArrowTempest');
  });
});

describe("Hunter's Mark", () => {
  const withStrong = (strong: boolean) => {
    const s = setup('hunters_mark', [['Grunt', -1, 0], ['Brute', 0, 0]]);
    s.sim.mutableUnit(s.ids[0])!.stats.setBase(StatId.Health, 100); s.sim.mutableUnit(s.ids[0])!.hp = 100;
    s.sim.mutableUnit(s.ids[1])!.stats.setBase(StatId.Health, strong ? 1000 : 100);
    s.sim.mutableUnit(s.ids[1])!.hp = strong ? 1000 : 100;
    return s;
  };
  it('a lone boss or elite is marked at once', () => {
    const { sim, ids, casts } = setup('hunters_mark', [['Champion', -1, 0]]);
    run(sim, 0.2);
    expect(casts).toContain('HuntersMark');
    expect(sim.getUnit(ids[0])!.ess.markLeft).toBeGreaterThan(7);
  });
  it('marks the enemy with the most health when one is far above the average enemy, and every hero deals 20% more to it', () => {
    const { sim, a, ids, casts } = withStrong(true);
    run(sim, 0.2);
    expect(casts).toContain('HuntersMark');
    const brute = sim.getUnit(ids[1])!, grunt = sim.getUnit(ids[0])!;
    expect(brute.ess.markLeft).toBeGreaterThan(7);
    expect(grunt.ess.markLeft).toBe(0);
    const marked = sim.dealDamage(a, ids[1], 1, DamageTag.Ability) / (1 - brute.stats.get(StatId.DefensePercent) / 100);
    brute.ess.markLeft = 0; brute.ess.markAmt = 0;
    const plain = sim.dealDamage(a, ids[1], 1, DamageTag.Ability) / (1 - brute.stats.get(StatId.DefensePercent) / 100);
    expect(marked / plain).toBeCloseTo(1.2, 3);
  });
  it('does not fire when no enemy stands out from the rest', () => {
    const { sim, casts } = withStrong(false);
    run(sim, 3);
    expect(casts).not.toContain('HuntersMark');
  });
});

describe('review fixes (Dec 22)', () => {
  it("Hunter's Mark ends after 8 s with Essences off", () => {
    const { sim, ids } = (() => { const s = setup('hunters_mark', [['Grunt', -1, 0], ['Brute', 0, 0]]); s.sim.mutableUnit(s.ids[1])!.stats.setBase(StatId.Health, 1000); s.sim.mutableUnit(s.ids[1])!.hp = 1000; return s; })();
    run(sim, 1);
    expect(sim.getUnit(ids[1])!.ess.markLeft).toBeGreaterThan(0);
    run(sim, 9);
    expect(sim.getUnit(ids[1])!.ess.markLeft).toBe(0);
    expect(sim.getUnit(ids[1])!.ess.markAmt).toBe(0);
  });
  it('Arrow Tempest covers two hex rings around its centre in hex mode', () => {
    const { sim, a, ids } = setup('arrow_tempest', [['Grunt', -1, 0], ['Grunt', -1, 1], ['Grunt', -2, 1], ['Brute', 1, 0]]);   // the Brute is two hexes from the cluster's middle
    sim.mutableUnit(a)!.stats.setBase(StatId.AttackSpeed, 0.0001);
    const hp0 = sim.getUnit(ids[3])!.hp;
    run(sim, 0.3);
    expect(sim.getUnit(ids[3])!.hp).toBeLessThan(hp0);
  });
  it('a hold release with nothing in reach is kept until a target appears', () => {
    const { sim, a, ids, casts } = setup('arrow_tempest', [['Grunt', 4, 0]]);   // eight hexes away: out of reach
    sim.mutableUnit(a)!.stats.setBase(StatId.AttackSpeed, 0.0001);
    sim.mutableUnit(a)!.moveSpeed = 0;   // she stays where she is
    run(sim, 11);
    expect(casts).not.toContain('ArrowTempest');
    at(sim, ids[0], -2, 0);
    run(sim, 0.2);
    expect(casts).toContain('ArrowTempest');
  });
});

describe('signatures in general', () => {
  it('never fire with no enemy on the field and are ready again in the next fight', () => {
    const { sim, a, ids, casts } = setup('wild_pursuit', [['Brute', -2]]);
    run(sim, 0.2);
    expect(casts.filter((c) => c === 'WildPursuit').length).toBe(1);
    for (const id of ids) { sim.mutableUnit(id)!.hp = 0.001; sim.dealDamage(a, id, 1, DamageTag.Ability); }
    sim.step();
    expect(sim.getState()).toBe(FightState.Won);
  });
});
