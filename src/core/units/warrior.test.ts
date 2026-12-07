// The Warrior as data/*.csv describes it. It has no active ability for now (director Dec 7); Cleave is the Steel Arc passive.
import { describe, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig, runFightHeadless } from '../combatSim';
import { installShippedCastTimes } from '../castTimes';
import { DamageTag } from '../eventBus';
import { CHECK, Cls, EffectDuration, EffectValue, Freeze, NEAR, Place, StepSeconds, cloneData, data } from '../combatTestKit';

const Warrior = () => Cls('Warrior');
function dataWithCleave() {
  const d = cloneData();
  for (const r of d.classes) if (r.Name === 'Warrior') r.ExtraAbilityIds = ['Cleave'];
  d.findAbility('Cleave')!.EffectIds = ['Cleave_1', 'Cleave_2'];   // the flat threat row is kept and proven; the shipped Cleave is damage only (Nov 22)
  return d;
}

describe('units: Warrior', () => {
  it('CleaveHitsOnlyEnemiesInsideTheRadiusAndAddsThreatOnEach', () => {
    const s = new CombatSim(dataWithCleave(), 1);
    const w = s.addPartyUnit('Warrior');
    const a = s.addEnemy('Grunt', 1);
    const b = s.addEnemy('Grunt', 1);
    const far = s.addEnemy('Grunt', 1);
    const radius = EffectDuration('Cleave_1');
    Place(s, w, 0, 0);
    Place(s, a, 120, 0);
    Place(s, b, 0, radius - 5);
    Place(s, far, radius + 100, 0);
    s.startFight();
    CHECK(s.forceCastAbility(w, 'Cleave'));
    CHECK(s.getUnit(a)!.hp < s.maxHp(s.getUnit(a)!));
    CHECK(s.getUnit(b)!.hp < s.maxHp(s.getUnit(b)!));
    NEAR(s.getUnit(far)!.hp, s.maxHp(s.getUnit(far)!), 1e-9);
    CHECK(s.threatOn(a, w) > 0 && s.threatOn(b, w) > 0);
    NEAR(s.threatOn(far, w), 0, 1e-9);
    const dmg = s.maxHp(s.getUnit(a)!) - s.getUnit(a)!.hp;
    NEAR(s.threatOn(a, w), dmg * Warrior().BaseThreat * Warrior().ThreatMultiplier + EffectValue('Cleave_2'), 1e-9);
  });
  it('WarriorHoldsThePackAgainstAMageOverManySeeds', () => {
    let onMage = 0, onWarrior = 0, len = 0, wins = 0;
    const seeds = 30;
    for (let seed = 1; seed <= seeds; ++seed) {
      const s = new CombatSim(data, seed);
      const w = s.addPartyUnit('Warrior');
      const m = s.addPartyUnit('Mage');
      for (let i = 0; i < 3; ++i) s.addEnemy('Grunt', 1);
      s.getBus().subscribe('AttackStarted', (at) => {
        const u = s.getUnit(at.attacker);
        if (!u || !u.enemy || s.getTime() > 10) return;
        if (at.target === m) ++onMage;
        else if (at.target === w) ++onWarrior;
      });
      s.startFight();
      s.runToEnd();
      len += s.getTime();
      if (s.getState() === FightState.Won) ++wins;
    }
    CHECK(wins === seeds);
    CHECK(onWarrior > 0);
    CHECK(onMage <= 0.1 * (onMage + onWarrior));
    CHECK(len / seeds > 12);
  });
  it('WarriorFightsAreDeterministic', () => {
    for (const seed of [3, 17]) {
      const a = runFightHeadless(data, seed, ['Warrior', 'Mage'], ['Grunt', 'Grunt', 'Grunt']);
      const b = runFightHeadless(data, seed, ['Warrior', 'Mage'], ['Grunt', 'Grunt', 'Grunt']);
      CHECK(a.logText === b.logText);
    }
  });
  it('SteelArcRidesTheSwingAndAddsDamage (passiveSwingEvery): every 3rd swing, no swing is replaced and no cooldown is used', () => {
    const run = (on: boolean): { arcs: number; strikes: number; firstArc: number } => {
      const cfg = defaultCombatConfig();
      installShippedCastTimes(cfg);
      if (on) cfg.passiveSwingEvery = new Map([['Cleave', 3]]);
      const s = new CombatSim(cloneData(), 1, cfg);
      const w = s.addPartyUnit('Warrior');
      Freeze(s, w);
      Place(s, w, 0, 0);
      const g = s.addEnemy('Grunt', 1);
      Freeze(s, g);
      Place(s, g, 100, 0);
      s.mutableUnit(g)!.hp = 1e6;
      s.startFight();
      let arcs = 0, strikes = 0, firstArc = -1;
      s.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === 'Cleave') { arcs++; if (firstArc < 0) firstArc = s.tickCount(); } });
      s.getBus().subscribe('DamageDealt', (e) => { if (e.source === w && (e.tags & DamageTag.Auto) !== 0) strikes++; });
      StepSeconds(s, 12);
      return { arcs, strikes, firstArc };
    };
    const off = run(false), on = run(true);
    CHECK(off.arcs === 0);
    CHECK(on.strikes === off.strikes);   // the arc rides the swing: the normal strikes are untouched
    CHECK(on.arcs === Math.floor(on.strikes / 3));
    CHECK(on.firstArc > 0 && on.firstArc <= 105);   // the third swing, about 3 s in
  });

});
