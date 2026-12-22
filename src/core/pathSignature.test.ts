// Summoner (Grand Familiar, Spirit Legion, Soul Convergence), Assassin (Phantom Assault, Death Sentence, Shadow Dance), Duelist
// (Perfect Counter, Blade Storm, Champion's Challenge), Sharpshooter (Piercing Horizon, Deadeye).
import { describe, expect, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig } from './combatSim';
import { data, Freeze, Hardy, Place } from './combatTestKit';
import { DamageTag, type UnitId } from './eventBus';
import { hexCenter } from './hexGrid';
import { kSignatures, signaturesOf } from './signature';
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
  sim.mutableUnit(h)!.attackTimer = -1e9;   // the hero only casts its signature
  const me = sim.mutableUnit(h)!;
  me.abilityId = '';
  me.extraAbilities = me.extraAbilities.filter((x) => x.id === me.signatureAbility);   // nothing else fires
  const casts: string[] = [];
  sim.getBus().subscribe('AbilityCast', (e) => casts.push(e.abilityId));
  sim.startFight();
  return { sim, h, mates, ids, casts };
};
const runFor = (sim: CombatSim, seconds: number): void => { const t0 = sim.getTime(); while (sim.getTime() - t0 < seconds && sim.getState() === FightState.Running) sim.step(); };
const spirits = (sim: CombatSim) => sim.getUnits().filter((u) => u.summon && u.alive && !u.removed);
const hp = (sim: CombatSim, ids: UnitId[]) => ids.map((id) => sim.getUnit(id)!.hp);

describe('the table', () => {
  it('every advanced class has three signatures', () => {
    for (const c of ['Summoner', 'Assassin', 'Duelist', 'Sharpshooter']) expect(signaturesOf(c).length, c).toBe(3);
    expect(kSignatures.size).toBe(30);
  });
});

describe('Summoner', () => {
  it('Grand Familiar: a great spirit for 12 s', () => {
    const { sim, casts } = setup('hlr_01', 'Summoner', 'grand_familiar', -3, [['Champion', 4]]);
    runFor(sim, 1.6);
    expect(casts).toContain('GrandFamiliar');
    const big = spirits(sim).filter((s) => s.spiritKind === 'familiar');
    expect(big.length).toBe(1);
    expect(sim.maxHp(big[0])).toBeCloseTo(300, 0);
    runFor(sim, 12);
    expect(spirits(sim).filter((s) => s.spiritKind === 'familiar').length).toBe(0);
  });
  it('Spirit Legion: four attackers that deal damage, then fade', () => {
    const { sim, ids, casts } = setup('hlr_01', 'Summoner', 'spirit_legion', -3, [['Grunt', 1], ['Grunt', 1, 1], ['Grunt', 2]]);
    const before = hp(sim, ids);
    runFor(sim, 6);
    expect(casts).toContain('SpiritLegion');
    expect(spirits(sim).filter((s) => s.spiritKind === 'legion').length).toBe(4);
    expect(hp(sim, ids).some((v, i) => v < before[i])).toBe(true);
    runFor(sim, 3);
    expect(spirits(sim).filter((s) => s.spiritKind === 'legion').length).toBe(0);
  });
  it('Soul Convergence: needs two spirits, then empowers them', () => {
    const one = setup('hlr_01', 'Summoner', 'soul_convergence', -3, [['Grunt', 4]]);
    runFor(one.sim, 1.6);
    expect(one.casts).not.toContain('SoulConvergence');
    const { sim, h, casts } = setup('hlr_01', 'Summoner', 'soul_convergence', -3, [['Grunt', 4]]);
    sim.mutableUnit(h)!.abilityId = 'GreaterSpirit';
    sim.mutableUnit(h)!.hp = sim.maxHp(sim.getUnit(h)!) * 0.4;   // someone to heal: the greater spirit is called
    sim.mutableUnit(h)!.abilityTimer = 99;
    runFor(sim, 3);
    expect(casts).toContain('SoulConvergence');
    expect(spirits(sim).every((s) => s.empowerLeft > 0)).toBe(true);
  });
});

describe('Assassin', () => {
  it('Phantom Assault: strikes three different enemies, weakest first', () => {
    const { sim, ids, casts } = setup('rog_01', 'Assassin', 'phantom_assault', -4, [['Grunt', 0], ['Grunt', 3], ['Grunt', 1, 3], ['Grunt', 3, -3]]);
    sim.mutableUnit(ids[0])!.hp = sim.maxHp(sim.getUnit(ids[0])!) * 0.5;
    const before = hp(sim, ids);
    runFor(sim, 4);
    expect(casts).toContain('PhantomAssault');
    expect(hp(sim, ids).filter((v, i) => v < before[i]).length).toBe(3);
  });
  it('Death Sentence: a marked enemy takes the blow 3 s later', () => {
    const { sim, ids, casts } = setup('rog_01', 'Assassin', 'death_sentence', -4, [['Grunt', 1], ['Grunt', 3]]);
    sim.mutableUnit(ids[1])!.hp = sim.maxHp(sim.getUnit(ids[1])!) * 0.3;
    const before = hp(sim, ids);
    runFor(sim, 1.6);
    expect(casts).toContain('DeathSentence');
    expect(sim.getUnit(ids[1])!.hp).toBe(before[1]);
    runFor(sim, 3);
    expect(sim.getUnit(ids[1])!.hp).toBeLessThan(before[1]);
    expect(sim.getUnit(ids[0])!.hp).toBe(before[0]);
  });
  it('Shadow Dance: guarded and quicker while hurt', () => {
    const { sim, h, casts } = setup('rog_01', 'Assassin', 'shadow_dance', -3, [['Grunt', 3]]);
    const spd = sim.getUnit(h)!.stats.get(StatId.AttackSpeed);
    sim.mutableUnit(h)!.hp = sim.maxHp(sim.getUnit(h)!) * 0.5;
    runFor(sim, 1.6);
    expect(casts).toContain('ShadowDance');
    expect(sim.getUnit(h)!.dmgReduction).toBeCloseTo(0.4, 5);
    expect(sim.getUnit(h)!.stats.get(StatId.AttackSpeed)).toBeGreaterThan(spd * 1.25);
  });
});

describe('Duelist', () => {
  it('Perfect Counter: blocks one heavy blow and strikes back, not a light one', () => {
    const { sim, h, ids, casts } = setup('rog_01', 'Duelist', 'perfect_counter', -1, [['Champion', 0]]);
    runFor(sim, 1.6);
    expect(casts).toContain('PerfectCounter');
    const max = sim.maxHp(sim.getUnit(h)!), foe = sim.getUnit(ids[0])!.hp;
    sim.dealDamage(ids[0], h, 0, DamageTag.Ability, max * 0.05);
    expect(sim.getUnit(h)!.hp).toBeLessThan(max);
    const hurt = sim.getUnit(h)!.hp;
    sim.dealDamage(ids[0], h, 0, DamageTag.Ability, max * 0.4);
    expect(sim.getUnit(h)!.hp).toBe(hurt);
    runFor(sim, 0.2);
    expect(sim.getUnit(ids[0])!.hp).toBeLessThan(foe);
    sim.dealDamage(ids[0], h, 0, DamageTag.Ability, max * 0.4);
    expect(sim.getUnit(h)!.hp).toBeLessThan(hurt);   // once per cast
  });
  it('Blade Storm: eight strikes over 2 s', () => {
    const { sim, ids, casts } = setup('rog_01', 'Duelist', 'blade_storm', -1, [['Grunt', 0]]);
    let strikes = 0;
    sim.getBus().subscribe('DamageDealt', (e) => { if (e.target === ids[0]) ++strikes; });
    runFor(sim, 6);
    expect(casts).toContain('BladeStorm');
    expect(strikes).toBe(8);
  });
  it('Champion\'s Challenge: she hits it harder and it hits her softer', () => {
    const { sim, h, ids, casts } = setup('rog_01', 'Duelist', 'champions_challenge', -3, [['Champion', 1]]);
    runFor(sim, 1.6);
    expect(casts).toContain('ChampionsChallenge');
    const foe = sim.getUnit(ids[0])!;
    expect(foe.duelLeft).toBeGreaterThan(6);
    expect(foe.duelOwner).toBe(h);
    expect(sim.getUnit(h)!.target).toBe(ids[0]);
    expect(foe.duelPartyAmt).toBeCloseTo(0.1, 5);
    const hit = (from: UnitId, to: UnitId): number => {
      const t = sim.mutableUnit(to)!, f = sim.mutableUnit(from)!;
      f.stats.setBase(StatId.CritChance, 0);
      t.passiveId = '';
      const was = t.hp; sim.dealDamage(from, to, 0, DamageTag.Ability, 10); const lost = was - t.hp; t.hp = was; return lost;
    };
    const dueled = [hit(h, ids[0]), hit(ids[0], h)];
    runFor(sim, 8);
    expect(sim.getUnit(ids[0])!.duelLeft).toBe(0);
    expect(dueled[0] / hit(h, ids[0])).toBeCloseTo(1.3, 2);   // harder while dueling
    expect(dueled[1] / hit(ids[0], h)).toBeLessThan(0.75);   // and softer back
  });
});

describe('Sharpshooter', () => {
  it('Piercing Horizon: hits the line, not the one beside it', () => {
    const { sim, ids, casts } = setup('arc_01', 'Sharpshooter', 'piercing_horizon', -4, [['Grunt', -1], ['Grunt', 1], ['Grunt', 3], ['Grunt', 0, 3]]);
    const before = hp(sim, ids);
    runFor(sim, 1.6);
    expect(casts).toContain('PiercingHorizon');
    for (let i = 0; i < 3; ++i) expect(sim.getUnit(ids[i])!.hp, `foe ${i}`).toBeLessThan(before[i]);
    expect(sim.getUnit(ids[3])!.hp).toBe(before[3]);
  });
  it('Deadeye: arms the next Aimed Shot', () => {
    const { sim, h, casts } = setup('arc_01', 'Sharpshooter', 'deadeye', -4, [['Champion', 3]]);
    runFor(sim, 1.6);
    expect(casts).toContain('Deadeye');
    expect(sim.getUnit(h)!.sureShot).toBeCloseTo(1.5, 5);
  });
});
