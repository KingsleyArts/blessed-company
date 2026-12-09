// Port of tests/combat/tests.cpp, part 3 (random placement, Miracle Gauge and miracles, cast times, tank target rules).
import { describe, it } from 'vitest';
import { installShippedCastTimes } from './castTimes';
import { CastKind, CombatSim, FightState, defaultCombatConfig, kHealBase } from './combatSim';
import { DamageTag, type UnitId } from './eventBus';
import { MiracleGauge, defaultMiracleConfig } from './miracleGauge';
import { noBuffEffects } from './buffs';
import { CHECK, EffectValue, Freeze, NEAR, Place, data, oldAbilityData } from './combatTestKit';

const H = (x: number, y: number): number => Math.sqrt(x * x + y * y);

describe('combat: random enemy placement', () => {
  it('RandomEnemyPlacementKeepsAwayFromTheRallyPointAndEachOther', () => {
    const c = defaultCombatConfig();
    c.randomEnemySpawn = true;
    for (let door = -1; door < 4; ++door) {
      let n = 0;
      let ok = true;
      for (let seed = 1; seed <= 150; ++seed) {
        const s = new CombatSim(data, seed, c);
        s.setPartyEntry(door);
        s.addPartyUnit('Warrior');
        for (let i = 0; i < 5; ++i) s.addEnemy(i === 4 ? 'Archer' : 'Grunt', 1);
        s.addEnemy('Grunt', 1, true);
        const r = s.partyRallyPoint();
        const e = s.getUnits().filter((u) => u.enemy);
        CHECK(e.length === 6);
        for (let i = 0; i < e.length; ++i) {
          if (Math.abs(e[i].x) > c.arenaW * 0.5 - c.enemyEdgeMargin + 1e-9) ok = false;
          if (Math.abs(e[i].y) > c.arenaH * 0.5 - c.enemyEdgeMargin + 1e-9) ok = false;
          if (H(e[i].x - r.x, e[i].y - r.y) < c.enemyMinRallyDistance - 1e-9) ok = false;
          for (let j = 0; j < i; ++j) if (H(e[i].x - e[j].x, e[i].y - e[j].y) < c.enemyMinSpacing - 1e-9) ok = false;
          ++n;
        }
      }
      CHECK(ok, `door ${door}`);
      const a = new CombatSim(data, 1, c);
      const b = new CombatSim(data, 2, c);
      a.setPartyEntry(door); b.setPartyEntry(door);
      a.addEnemy('Grunt', 1); b.addEnemy('Grunt', 1);
      CHECK(a.getUnit(0)!.x !== b.getUnit(0)!.x || a.getUnit(0)!.y !== b.getUnit(0)!.y);
      CHECK(n === 150 * 6);
    }
  });
  it('RandomEnemyPlacementIsReproducibleAndPerFight', () => {
    const c = defaultCombatConfig();
    c.randomEnemySpawn = true;
    const positions = (seed: number, fights: number): number[] => {
      const out: number[] = [];
      const s = new CombatSim(data, seed, c);
      s.setPartyEntry(3);
      s.addPartyUnit('Warrior');
      for (let f = 0; f < fights; ++f) {
        if (f > 0) s.prepareNextFight();
        s.addEnemy('Grunt', 1);
        s.addEnemy('Grunt', 1);
        for (const u of s.getUnits()) if (u.enemy && !u.removed) out.push(u.x, u.y);
      }
      return out;
    };
    CHECK(JSON.stringify(positions(7, 3)) === JSON.stringify(positions(7, 3)));
    CHECK(JSON.stringify(positions(7, 3)) !== JSON.stringify(positions(8, 3)));
    const p = positions(7, 2);
    CHECK(p.length === 8);
    CHECK(p[0] !== p[4] || p[1] !== p[5]);
    const x = new CombatSim(data, 3);
    const y = new CombatSim(data, 3);
    x.addPartyUnit('Warrior'); y.addPartyUnit('Warrior');
    x.addEnemy('Grunt', 1); y.addEnemy('Grunt', 1);
    x.runToEnd(); y.runToEnd();
    CHECK(x.getTime() === y.getTime());
  });
});

describe('combat: Miracle Gauge and miracles', () => {
  it('MiracleGaugeFillsCapsSpendsAndResets', () => {
    const c = defaultMiracleConfig();
    const g = new MiracleGauge(c);
    NEAR(g.value(), 0, 1e-9);
    CHECK(!g.canAfford(30) && !g.spend(30));
    for (let i = 0; i < 120; ++i) g.addHit();   // 36 at 0.3 per hit
    NEAR(g.value(), 120 * c.fillPerHit, 1e-9);
    CHECK(g.canAfford(30) && !g.canAfford(50));
    CHECK(g.spend(30));
    NEAR(g.value(), 120 * c.fillPerHit - 30, 1e-9);
    for (let i = 0; i < 500; ++i) g.addHit();
    NEAR(g.value(), c.capacity, 1e-9);
    NEAR(g.fraction(), 1, 1e-9);
    g.reset();
    NEAR(g.value(), 0, 1e-9);
  });
  it('MiracleGaugeFillsOnlyFromPartyActions', () => {
    const sim = new CombatSim(data, 11);
    const w = sim.addPartyUnit('Warrior');
    sim.addPartyUnit('Mage');
    const g = sim.addEnemy('Grunt', 1);
    sim.startFight();
    NEAR(sim.getGauge().value(), 0, 1e-9);
    sim.dealDamage(w, g, 0.1, DamageTag.None);
    NEAR(sim.getGauge().value(), sim.config().miracle.fillPerHit, 1e-9);
    const before = sim.getGauge().value();
    sim.dealDamage(g, w, 0.1, DamageTag.None);
    NEAR(sim.getGauge().value(), before, 1e-9);
    sim.mutableUnit(w)!.hp = 10;
    sim.applyHeal(w, w, 5);
    NEAR(sim.getGauge().value(), before + sim.config().miracle.fillPerHeal, 1e-9);
    NEAR(sim.config().miracle.fillPerHeal, 0, 1e-12);
  });
  it('GroupBuffsAffectDamageDefenseAndInstantEffects', () => {
    const sim = new CombatSim(data, 14);
    const w = sim.addPartyUnit('Warrior');
    const g = sim.addEnemy('Grunt', 1);
    sim.startFight();
    const hpBefore = (): number => sim.getUnit(g)!.hp;
    let h0 = hpBefore();
    sim.dealDamage(w, g, 0.1, DamageTag.None);
    const plain = h0 - hpBefore();
    sim.setBuffEffects({ ...noBuffEffects(), damage: 0.5 });
    h0 = hpBefore();
    sim.dealDamage(w, g, 0.1, DamageTag.None);
    CHECK(h0 - hpBefore() > plain * 1.2 || sim.getUnit(g)!.hp <= 0);
    sim.setBuffEffects(noBuffEffects());
    // Smite: a share of every enemy's max health.
    const g2 = sim.addEnemy('Grunt', 1);
    const m2 = sim.maxHp(sim.getUnit(g2)!);
    CHECK(sim.applyInstantBuff('Smite', 0.2));
    NEAR(sim.getUnit(g2)!.hp, m2 * 0.8, 1e-6);
    // Shield: an absorb on every hero; group heal needs someone hurt.
    CHECK(!sim.applyInstantBuff('GroupHeal', 0.3));
    CHECK(sim.applyInstantBuff('Shield', 0.3));
    CHECK(sim.getUnit(w)!.mercyShield > 0);
    sim.mutableUnit(w)!.hp = 10;
    CHECK(sim.applyInstantBuff('GroupHeal', 0.3));
    CHECK(sim.getUnit(w)!.hp > 10);
  });
});

function stepsToFirstDamageFrom(s: CombatSim, src: UnitId): number {
  let hits = 0;
  s.getBus().subscribe('DamageDealt', (e) => { if (e.source === src) ++hits; });
  s.startFight();
  for (let i = 1; i <= 2000 && s.getState() === FightState.Running; ++i) {
    s.step();
    if (hits > 0) return i;
  }
  return -1;
}

describe('combat: cast times and windups', () => {
  it('MeleeWindupDelaysTheFirstSwingByTheWindup', () => {
    const run = (windup: number): number => {
      const cfg = defaultCombatConfig();
      if (windup > 0) cfg.autoWindups.set('Warrior', windup);
      const s = new CombatSim(data, 21, cfg);
      const w = s.addPartyUnit('Warrior');
      const g = s.addEnemy('Grunt', 1);
      Place(s, w, 0, 0); Place(s, g, 100, 0);
      Freeze(s, w); Freeze(s, g);
      return stepsToFirstDamageFrom(s, w);
    };
    const instant = run(0), slow = run(0.5);
    const dt = defaultCombatConfig().dt;
    CHECK(instant > 0 && slow > 0);
    CHECK(slow - instant >= Math.trunc(0.5 / dt) - 1);
    CHECK(slow - instant <= Math.trunc(0.5 / dt) + 2);
  });
  it('WindupFizzlesWhenTheTargetDiesFirstAndRefundsTheSwing', () => {
    const cfg = defaultCombatConfig();
    cfg.autoWindups.set('Warrior', 0.5);
    const s = new CombatSim(data, 22, cfg);
    const w = s.addPartyUnit('Warrior');
    const m = s.addPartyUnit('Mage');
    const g = s.addEnemy('Grunt', 1);
    const far = s.addEnemy('Grunt', 1);
    Place(s, w, 0, 0); Place(s, g, 100, 0); Place(s, m, -400, 0); Place(s, far, 3000, 0);
    Freeze(s, w); Freeze(s, g); Freeze(s, m); Freeze(s, far);
    let warriorHits = 0;
    s.getBus().subscribe('DamageDealt', (e) => { if (e.source === w) ++warriorHits; });
    s.startFight();
    for (let i = 0; i < 400 && s.getUnit(w)!.castKind === CastKind.None; ++i) s.step();
    CHECK(s.getUnit(w)!.castKind === CastKind.Auto);
    s.dealDamage(m, g, 1000, DamageTag.Auto);
    CHECK(!s.getUnit(g)!.alive);
    for (let i = 0; i < 40; ++i) s.step();
    CHECK(warriorHits === 0);
    CHECK(s.getUnit(w)!.castKind === CastKind.None);
  });
  it('AbilityCastTimeLandsLateAndStartsTheCooldownAtOnce', () => {
    const cfg = defaultCombatConfig();
    cfg.abilityCastTimes.set('GroupHeal', 1.5);
    const s = new CombatSim(data, 23, cfg);
    const p = s.addPartyUnit('Priest');
    const w = s.addPartyUnit('Warrior');
    const g = s.addEnemy('Grunt', 1);
    Place(s, p, 0, 0); Place(s, w, 100, 0); Place(s, g, 3000, 0);
    Freeze(s, p); Freeze(s, w); Freeze(s, g);
    s.mutableUnit(w)!.hp = 1;
    s.startFight();
    s.mutableUnit(p)!.abilityTimer = 18;
    s.step();
    CHECK(s.getUnit(p)!.castKind === CastKind.Ability);
    CHECK(s.getUnit(p)!.abilityTimer < 1);
    CHECK(s.getUnit(w)!.hp < 2);
    const amount = EffectValue('GroupHeal_1') * kHealBase;
    for (let i = 0; i < Math.trunc(1.5 / s.config().dt) + 2; ++i) s.step();
    CHECK(s.getUnit(w)!.hp >= 1 + amount - 1e-6);
    CHECK(s.getUnit(p)!.castKind === CastKind.None);
  });
  it('AbilityCastFizzlesWithNoTargetAndRefundsTheCooldown', () => {
    const cfg = defaultCombatConfig();
    cfg.abilityCastTimes.set('Fireball', 1.0);
    const s = new CombatSim(oldAbilityData, 24, cfg);
    const m = s.addPartyUnit('Mage');
    const w = s.addPartyUnit('Warrior');
    const g = s.addEnemy('Grunt', 1);
    const far = s.addEnemy('Grunt', 1);
    Place(s, m, 0, 0); Place(s, g, 300, 0); Place(s, w, -300, 0); Place(s, far, 3000, 0);
    Freeze(s, m); Freeze(s, g); Freeze(s, w); Freeze(s, far);
    s.startFight();
    s.mutableUnit(m)!.abilityTimer = 9;
    for (let i = 0; i < 20 && s.getUnit(m)!.castKind !== CastKind.Ability; ++i) s.step();
    CHECK(s.getUnit(m)!.castKind === CastKind.Ability);
    s.dealDamage(w, g, 1000, DamageTag.Auto);
    for (let i = 0; i < 40; ++i) s.step();
    CHECK(s.getUnit(m)!.castKind === CastKind.None);
  });
  it('ShippedCastTimesInstallAndTheDefaultStaysInstant', () => {
    const plain = defaultCombatConfig();
    CHECK(plain.autoWindups.size === 0 && plain.abilityCastTimes.size === 0);
    const shipped = defaultCombatConfig();
    installShippedCastTimes(shipped);
    // Nov 21: GroupHeal is instant (it fires between the Priestess's auto casts); Mage and Priest are cast-bound, not windups.
    CHECK(!shipped.abilityCastTimes.has('GroupHeal') && !shipped.abilityCastTimes.has('Taunt') && !shipped.abilityCastTimes.has('Rage'));
    NEAR(shipped.abilityCastTimes.get('Fireball')!, 1.2, 1e-9);
    CHECK(shipped.autoWindups.get('Warrior')! > 0 && shipped.autoWindups.get('Grunt')! > 0);
    CHECK(!shipped.autoWindups.has('Mage') && !shipped.autoWindups.has('Priest'));
    CHECK(shipped.autoCastTimes.get('Mage')! > 0 && shipped.autoCastTimes.get('Priest')! > 0);
    CHECK(shipped.projectileSpeed > 0 && shipped.projectileUnits.includes('Mage'));
  });
  it('TuningScalesCastTimesAndPartyHealing', () => {
    const cfg = defaultCombatConfig();
    cfg.abilityCastTimes.set('GroupHeal', 1.5);
    cfg.castTimeScale = 0;
    cfg.partyHealMult = 0.5;
    const s = new CombatSim(data, 25, cfg);
    const p = s.addPartyUnit('Priest');
    const w = s.addPartyUnit('Warrior');
    s.addEnemy('Grunt', 1);
    s.mutableUnit(w)!.hp = 1;
    s.startFight();
    s.mutableUnit(p)!.abilityTimer = 10;
    CHECK(s.forceCastAbility(p));
    NEAR(s.getUnit(w)!.hp, 1 + 0.5 * EffectValue('GroupHeal_1') * kHealBase, 1e-6);
    s.mutableConfig().castTimeScale = 2;
    NEAR(s.config().castTimeScale, 2, 1e-12);
  });
});

describe('combat: tank target rules', () => {
  it('WarriorHandlesMeleeFoesBeforeChasingArchers', () => {
    const s = new CombatSim(data, 26);
    s.mutableConfig().threatTargeting = true;   // the retained tank rule (director Dec 8: off in the shipped game)
    const w = s.addPartyUnit('Warrior');
    const m = s.addPartyUnit('Mage');
    const a = s.addEnemy('Archer', 1);
    const g = s.addEnemy('Grunt', 1);
    Place(s, w, 0, 0); Place(s, m, -300, 0); Place(s, a, 200, 0); Place(s, g, 1200, 0);
    Freeze(s, w); Freeze(s, m); Freeze(s, a); Freeze(s, g);
    s.startFight();
    s.step();
    CHECK(s.getUnit(w)!.target === g);
    s.dealDamage(m, g, 1e6, DamageTag.Auto);
    s.step();
    CHECK(s.getUnit(w)!.target === a);
  });
  it('WarriorGoesForAnArcherShootingAnAllyOnceMeleeFoesAreOnHim', () => {
    const s = new CombatSim(data, 27);
    s.mutableConfig().threatTargeting = true;   // the retained tank rule (director Dec 8: off in the shipped game)
    const w = s.addPartyUnit('Warrior');
    const m = s.addPartyUnit('Mage');
    const a = s.addEnemy('Archer', 1);
    const g = s.addEnemy('Grunt', 1);
    Place(s, w, 0, 0); Place(s, m, -300, 0); Place(s, a, -700, 0); Place(s, g, 500, 0);
    s.dealDamage(w, g, 1.0, DamageTag.Auto);
    s.dealDamage(m, a, 5.0, DamageTag.Auto);
    s.startFight();
    s.step();
    s.step();
    CHECK(s.getUnit(g)!.target === w);
    CHECK(s.getUnit(a)!.target === m);
    CHECK(s.getUnit(w)!.target === a);
  });
});
