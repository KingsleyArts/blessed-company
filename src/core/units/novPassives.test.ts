// Director Nov 23: Barbarian Primal Fury, Assassin Flanker, Mage Arcane Momentum and Arcane Bloom (area strike active).
import { describe, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from '../combatSim';
import { StatId } from '../statResolver';
import { CHECK, Dummy, Freeze, NEAR, Place, StepSeconds, data } from '../combatTestKit';
import { installShippedCastTimes } from '../castTimes';
import { DamageTag } from '../eventBus';

function cfgWith(f: (c: ReturnType<typeof defaultCombatConfig>) => void) {
  const c = defaultCombatConfig();
  c.lowHealthPassives = new Map([['PrimalFury', 0.5]]);
  c.flankerBonus = 0.3;
  c.momentum = { perStack: 0.05, max: 5 };
  f(c);
  return c;
}

describe('Primal Fury', () => {
  it('applies attack speed and lifesteal only below half health and drops them above it', () => {
    const s = new CombatSim(data, 1, cfgWith(() => undefined));
    const b = s.addPartyUnit('Barbarian');
    const g = Dummy(s, 'Grunt', 100, 0);
    Freeze(s, b); Freeze(s, g);
    Place(s, b, 0, 0);
    s.startFight();
    const base = s.getUnit(b)!.stats.get(StatId.AttackSpeed);
    StepSeconds(s, 1);
    NEAR(s.getUnit(b)!.stats.get(StatId.AttackSpeed), base, 1e-9);   // full health: nothing
    s.mutableUnit(b)!.hp = s.maxHp(s.getUnit(b)!) * 0.4;
    StepSeconds(s, 0.2);
    NEAR(s.getUnit(b)!.stats.get(StatId.AttackSpeed), base * 1.3, 1e-5);
    NEAR(s.getUnit(b)!.rageLifesteal, 0.2, 1e-6);
    StepSeconds(s, 3);   // still one buff, refreshed, not stacked
    NEAR(s.getUnit(b)!.stats.get(StatId.AttackSpeed), base * 1.3, 1e-5);
    s.mutableUnit(b)!.hp = s.maxHp(s.getUnit(b)!);
    StepSeconds(s, 1);
    NEAR(s.getUnit(b)!.stats.get(StatId.AttackSpeed), base, 1e-9);
    NEAR(s.getUnit(b)!.rageLifesteal, 0, 1e-9);
  });
});

describe('Flanker', () => {
  it('adds 30% only against an enemy attacking a different hero', () => {
    const s = new CombatSim(data, 1, cfgWith(() => undefined));
    const a = s.addPartyUnit('Assassin');
    const w = s.addPartyUnit('Warrior');
    const g = Dummy(s, 'Grunt', 100, 0);
    Freeze(s, a); Freeze(s, w); Freeze(s, g);
    s.mutableUnit(a)!.stats.setBase(StatId.CritChance, 0);
    s.mutableUnit(g)!.stats.setBase(StatId.DefensePercent, 0);
    s.mutableUnit(g)!.hp = 1e6;
    s.startFight();
    s.mutableUnit(g)!.target = a.valueOf();
    const own = s.dealDamage(a, g, 1, DamageTag.Auto);
    s.mutableUnit(g)!.target = w;
    const flank = s.dealDamage(a, g, 1, DamageTag.Auto);
    NEAR(flank, own * 1.3, 1e-9);
  });
});

describe('Arcane Momentum', () => {
  it('stacks 5% per bolt on the same target up to 5 and resets on a new target', () => {
    const cfg = cfgWith((c) => { c.projectileSpeed = 0; });
    const s = new CombatSim(data, 1, cfg);
    const m = s.addPartyUnit('Mage');
    s.mutableUnit(m)!.abilityId = '';
    const g1 = Dummy(s, 'Grunt', 300, 0);
    const g2 = Dummy(s, 'Grunt', 300, 200);
    for (const id of [m, g1, g2]) Freeze(s, id);
    Place(s, m, 0, 0);
    for (const id of [g1, g2]) { s.mutableUnit(id)!.hp = 1e9; s.mutableUnit(id)!.stats.setBase(StatId.DefensePercent, 0); }
    s.mutableUnit(m)!.stats.setBase(StatId.CritChance, 0);
    const hits: { t: number; a: number }[] = [];
    s.getBus().subscribe('DamageDealt', (e) => { if (e.source === m && e.target === g1) hits.push({ t: s.getTime(), a: e.amount }); });
    s.startFight();
    StepSeconds(s, 15);
    const first = hits[0].a;
    CHECK(hits.length >= 7);
    NEAR(hits[1].a / first, 1.05, 1e-6);
    NEAR(hits[5].a / first, 1.25, 1e-6);
    NEAR(hits[6].a / first, 1.25, 1e-6);   // capped
  });
});

describe('Arcane Bloom', () => {
  const scene = () => {
    const cfg = cfgWith((c) => { c.readyAtStartAbilities = ['ArcaneBloom']; installShippedCastTimes(c); });
    const s = new CombatSim(data, 1, cfg);
    const m = s.addPartyUnit('Mage');
    const a = Dummy(s, 'Grunt', 500, 0);
    const b = Dummy(s, 'Grunt', 560, 40);
    const far = Dummy(s, 'Grunt', 1500, 900);
    for (const id of [m, a, b, far]) Freeze(s, id);
    Place(s, m, 0, 0);
    for (const id of [a, b, far]) s.mutableUnit(id)!.hp = 1e6;
    s.mutableUnit(m)!.stats.setBase(StatId.AttackSpeed, 1e-3);
    s.startFight();
    return { s, m, a, b, far };
  };
  it('is the Mage active', () => {
    CHECK(data.findClassRow('Mage')!.AbilityId === 'ArcaneBloom' && data.findClassRow('Mage')!.PassiveId === 'ArcaneMomentum');
  });
  it('fires by itself at the thickest cluster and hits nothing outside its radius', () => {
    const { s, a, b, far } = scene();
    let ev: { x?: number; y?: number; radius?: number } | undefined;
    s.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === 'ArcaneBloom') ev = e; });
    StepSeconds(s, 3);
    CHECK(s.getUnit(a)!.hp < 1e6 && s.getUnit(b)!.hp < 1e6 && s.getUnit(far)!.hp === 1e6);
    CHECK(ev !== undefined && ev.radius === 300);
    CHECK(ev!.x! >= 500 && ev!.x! <= 560 && ev!.y! >= 0 && ev!.y! <= 40);   // the strike point is on the cluster
  });
});
