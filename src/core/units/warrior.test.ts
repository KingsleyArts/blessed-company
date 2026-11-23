// Port of tests/units/warrior/tests.cpp: the Warrior as data/*.csv and DESIGN-DECISIONS 7 describe it. Taunt is the only
// ability; Cleave is disabled (rows kept, granted explicitly below so the AreaAroundSelf mechanism stays proven).
import { describe, it } from 'vitest';
import { CombatSim, FightState, defaultCombatConfig, runFightHeadless } from '../combatSim';
import { installShippedCastTimes } from '../castTimes';
import { DamageTag } from '../eventBus';
import { CHECK, Cls, EffectDuration, EffectValue, Freeze, NEAR, Place, StepSeconds, StepTicks, cloneData, data } from '../combatTestKit';

const Warrior = () => Cls('Warrior');
function dataWithCleave() {
  const d = cloneData();
  for (const r of d.classes) if (r.Name === 'Warrior') r.ExtraAbilityIds = ['Cleave'];
  d.findAbility('Cleave')!.EffectIds = ['Cleave_1', 'Cleave_2'];   // the flat threat row is kept and proven; the shipped Cleave is damage only (Nov 22)
  return d;
}

describe('units: Warrior', () => {
  it('WarriorRowKeepsTauntStatsAndThreat', () => {
    const w = Warrior();
    CHECK(w.RoleTag === 'Tank');
    CHECK(w.AbilityId === 'Taunt');
    NEAR(w.BaseThreat, 1.5, 1e-6);
    NEAR(w.ThreatMultiplier, 1.0, 1e-6);
    CHECK(w.AllowedStats.includes('Threat'));
    CHECK(w.AllowedStats.length === 14);
    const t = data.findAbility('Taunt');
    CHECK(t && t.EffectIds.join('|') === 'Taunt_3|Taunt_1|Taunt_2');   // director Nov 20: threat to highest +1, then the forced attack
    NEAR(EffectValue('Taunt_1'), 1, 1e-9);
    CHECK(w.ExtraAbilityIds.length === 0 && w.PassiveId === 'Cleave');   // Nov 23: Cleave is the passive Steel Arc, not a second ability slot
    const forced = data.findEffect('Taunt_3');
    CHECK(forced && forced.Type === 'ApplyModifier' && forced.Stat === 'Taunt' && forced.Duration > 0);
    CHECK(t && forced && t.Cooldown > forced.Duration);
  });
  it('CleaveWhenGrantedIsTheSecondAbilitySlotWithItsOwnTimer', () => {
    const c = data.findAbility('Cleave');
    CHECK(c && c.Cooldown > 0);
    const d = dataWithCleave();
    CHECK(d.findClassRow('Warrior')!.ExtraAbilityIds.length === 1);
    const s = new CombatSim(d, 1);
    const w = s.addPartyUnit('Warrior');
    const g = s.addEnemy('Grunt', 1);
    Place(s, w, 0, 0);
    Place(s, g, 100, 0);
    s.startFight();
    CHECK(s.forceCastAbility(w));
    CHECK(s.forceCastAbility(w, 'Cleave'));
    CHECK(!s.forceCastAbility(w, 'NoSuchAbility'));
  });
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
  it('TauntForcesAllEnemiesIncludingLaterSpawnsThenEnds', () => {
    const s = new CombatSim(data, 1);
    const w = s.addPartyUnit('Warrior');
    const m = s.addPartyUnit('Mage');
    for (let i = 0; i < 3; ++i) s.addEnemy('Grunt', 1);
    Freeze(s, w); Freeze(s, m);
    Place(s, w, -600, 0); Place(s, m, -300, 0);
    for (const u of s.getUnits()) if (u.enemy) { u.moveSpeed = 0; s.dealDamage(m, u.id, 1.0, DamageTag.Auto); }
    const dur = EffectDuration('Taunt_3');
    s.scheduleWave(1, ['Grunt'], 1);
    s.startFight();
    CHECK(s.forceCastAbility(w));
    StepTicks(s, 45);
    let enemies = 0;
    for (const u of s.getUnits()) if (u.enemy && u.alive) { ++enemies; CHECK(u.target === w); }
    CHECK(enemies === 4);
    StepTicks(s, Math.trunc(dur / s.config().dt) + 5);
    CHECK(s.getUnit(w)!.tauntEnemiesLeft === 0);
    // Director Nov 20: Taunt also raised the Warrior to the top of every threat table (+1), so when the forced attack ends the first
    // three enemies stay on the Warrior.
    for (const u of s.getUnits()) if (u.enemy && u.alive && u.id < 5) CHECK(u.target === w);
  });
  it('TauntCastsOnCooldownDuringARealFight', () => {
    const s = new CombatSim(data, 5);
    s.addPartyUnit('Warrior');
    s.addPartyUnit('Mage');
    for (let i = 0; i < 3; ++i) s.addEnemy('Grunt', 1);
    const times: number[] = [];
    s.getBus().subscribe('AbilityCast', (a) => { if (a.abilityId === 'Taunt') times.push(s.getTime()); });
    s.startFight();
    s.runToEnd();
    CHECK(times.length > 0);
    CHECK(times[0] < 6);
    const cd = data.findAbility('Taunt')!.Cooldown;
    for (let i = 1; i < times.length; ++i) CHECK(times[i] - times[i - 1] >= cd - 0.05);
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

  it('ActivesDoNotAutoCastUnlessAutoIsOn; castActives casts them by hand, off cooldown only (director Nov 23)', () => {
    const run = (auto: boolean): { s: CombatSim; w: number; casts: () => number } => {
      const cfg = defaultCombatConfig();
      cfg.autoActives = auto;
      const s = new CombatSim(cloneData(), 1, cfg);
      const w = s.addPartyUnit('Warrior');
      Freeze(s, w);
      Place(s, w, 0, 0);
      const g = s.addEnemy('Grunt', 1);
      Freeze(s, g);
      Place(s, g, 100, 0);
      s.mutableUnit(g)!.hp = 1e6;
      let n = 0;
      s.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === 'Taunt') n++; });
      s.startFight();
      return { s, w, casts: () => n };
    };
    const auto = run(true);
    StepSeconds(auto.s, 2);
    CHECK(auto.casts() >= 1);   // Auto on: the shipped behaviour
    const hand = run(false);
    StepSeconds(hand.s, 20);
    CHECK(hand.casts() === 0);   // Auto off: never, however long the fight
    CHECK(hand.s.castActives(hand.w).cast.join('|') === 'Taunt');
    CHECK(hand.casts() === 1);
    CHECK(hand.s.castActives(hand.w).cast.length === 0);   // on cooldown now
    StepSeconds(hand.s, data.findAbility('Taunt')!.Cooldown + 0.5);
    CHECK(hand.casts() === 1);   // still nothing by itself
    CHECK(hand.s.castActives(hand.w).cast.join('|') === 'Taunt');
    CHECK(hand.casts() === 2);
  });
  it('a hand cast ignores the Auto trigger mode but still needs an enemy in reach', () => {
    const cfg = defaultCombatConfig();
    cfg.autoActives = false;
    const s = new CombatSim(cloneData(), 1, cfg);
    const w = s.addPartyUnit('Warrior');
    Freeze(s, w);
    s.setTriggerMode(w, 'SaveForBossOrElite');   // would never fire against a lone Grunt on its own
    const g = s.addEnemy('Grunt', 1);
    Freeze(s, g);
    Place(s, w, 0, 0);
    Place(s, g, 3000, 0);
    s.startFight();
    CHECK(s.castActives(w).cast.length === 0);   // nothing in the Warrior's reach
    Place(s, g, 100, 0);
    CHECK(s.castActives(w).cast.join('|') === 'Taunt');
  });
  it('a tap during the swing windup interrupts it and the active goes at once', () => {
    const cfg = defaultCombatConfig();
    installShippedCastTimes(cfg);
    cfg.autoActives = false;
    const s = new CombatSim(cloneData(), 1, cfg);
    const w = s.addPartyUnit('Warrior');
    Freeze(s, w);
    Place(s, w, 0, 0);
    const g = s.addEnemy('Grunt', 1);
    Freeze(s, g);
    Place(s, g, 100, 0);
    s.mutableUnit(g)!.hp = 1e6;
    let n = 0;
    s.getBus().subscribe('AbilityCast', (e) => { if (e.abilityId === 'Taunt') n++; });
    s.startFight();
    let guard = 0;
    while (s.getUnit(w)!.castKind === 0 && guard++ < 300) s.step();   // run until the first swing windup begins
    CHECK(s.getUnit(w)!.castKind !== 0);
    const r = s.castActives(w);
    CHECK(!r.queued && r.cast.join('|') === 'Taunt' && n === 1);   // cast in the same tick, the windup is cancelled
    CHECK(s.getUnit(w)!.castKind !== 1 /* CastKind.Auto */ || s.getUnit(w)!.castLeft > 0);
    const again = s.castActives(w);
    CHECK(!again.queued && again.cast.length === 0);   // on cooldown: nothing to queue
  });
  it('a tap with nothing ready leaves the swing windup alone', () => {
    const cfg = defaultCombatConfig();
    installShippedCastTimes(cfg);
    cfg.autoActives = false;
    const s = new CombatSim(cloneData(), 1, cfg);
    const w = s.addPartyUnit('Warrior');
    Freeze(s, w);
    Place(s, w, 0, 0);
    const g = s.addEnemy('Grunt', 1);
    Freeze(s, g);
    Place(s, g, 100, 0);
    s.mutableUnit(g)!.hp = 1e6;
    s.startFight();
    CHECK(s.castActives(w).cast.join('|') === 'Taunt');   // spends the cooldown
    let guard = 0;
    while (s.getUnit(w)!.castKind === 0 && guard++ < 300) s.step();
    const before = { k: s.getUnit(w)!.castKind, left: s.getUnit(w)!.castLeft };
    const r = s.castActives(w);
    CHECK(r.cast.length === 0 && !r.queued);
    CHECK(s.getUnit(w)!.castKind === before.k && s.getUnit(w)!.castLeft === before.left);
  });
});
