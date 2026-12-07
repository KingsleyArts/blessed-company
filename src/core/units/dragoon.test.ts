// The Dragoon (docs/gdd.md, design sheet Assignment_6/dragoon): Piercing Reach (a thrust also hits one enemy directly behind the target for 35%) and
// Dragon Dive (a 1 s leap to the farthest enemy: 250% on it, 100% on enemies close by, untargetable in the air, not cast with no enemy).
import { describe, expect, it } from 'vitest';
import { CombatSim, defaultCombatConfig } from '../combatSim';
import { DamageTag, type DamageDealt } from '../eventBus';
import { pierceVictim, farthestFrom, thrustFrame } from '../lance';
import { StatId } from '../statResolver';
import { CHECK, Dummy, Freeze, NEAR, Place, StepSeconds, StepTicks, data } from '../combatTestKit';

/** A Dragoon at the origin with plain, frozen, undefended dummies at the given x/y spots; every DamageDealt is recorded. */
function setup(spots: [number, number][], extraParty: string[] = []) {
  const s = new CombatSim(data, 1, defaultCombatConfig());
  const d = s.addPartyUnit('Dragoon');
  const mates = extraParty.map((c) => s.addPartyUnit(c));
  const enemies = spots.map(([x, y]) => Dummy(s, 'Grunt', x, y));
  for (const id of [d, ...mates, ...enemies]) Freeze(s, id);
  for (const id of enemies) s.mutableUnit(id)!.stats.setBase(StatId.DefensePercent, 0);
  s.mutableUnit(d)!.stats.setBase(StatId.CritChance, 0);
  Place(s, d, 0, 0);
  mates.forEach((m, i) => { s.mutableUnit(m)!.stats.setBase(StatId.CritChance, 0); Place(s, m, -400, -300 + i * 300); });
  const hits: DamageDealt[] = [];
  s.getBus().subscribe('DamageDealt', (ev) => hits.push(ev));
  s.startFight();
  return { s, d, mates, enemies, hits };
}
const readyDive = (s: CombatSim, d: number): void => { s.mutableUnit(d)!.abilityTimer = 10; };
const dmg = (s: CombatSim, d: number): number => s.getUnit(d)!.stats.get(StatId.Damage);

describe('Dragoon data', () => {
  it('has the design sheet rows', () => {
    const row = data.findClassRow('Dragoon')!;
    CHECK(row, 'class row');
    expect(row.RoleTag).toBe('MeleeDPS');
    expect(row.AutoActionId).toBe('LanceThrust');
    expect(row.AbilityId).toBe('DragonDive');
    expect(row.PassiveId).toBe('PiercingReach');
    NEAR(row.BaseStats.HP, 200, 1e-9);
    NEAR(row.AttackRange, 180, 1e-9);
    expect(data.findAbility('DragonDive')!.Cooldown).toBe(10);
    NEAR(data.findEffect('DragonDive_1')!.Value, 2.5, 1e-9);
    NEAR(data.findEffect('DragonDive_2')!.Value, 1.0, 1e-9);
    expect(data.findEffect('DragonDive_1')!.TargetSelector).toBe('FarthestEnemy');
    expect(data.findEffect('DragonDive_2')!.TargetSelector).toBe('AreaAroundDiveTarget');
    NEAR(data.findEffect('DragonDive_2')!.Duration, 200, 1e-9);
  });
});

describe('Piercing Reach geometry', () => {
  const from = { x: 0, y: 0 };
  const target = { x: 150, y: 0 };
  it('measures along and across the thrust line', () => {
    const f = thrustFrame(from, target, { x: 300, y: 30 })!;
    NEAR(f.along, 150, 1e-9);
    NEAR(Math.abs(f.across), 30, 1e-9);
    expect(thrustFrame(from, from, { x: 5, y: 5 })).toBeUndefined();
  });
  it('picks an enemy directly behind the target, not beside it, in front of it, behind her or too far', () => {
    const behind = { x: 300, y: 20 };
    expect(pierceVictim(from, target, [behind], 250, 100)).toBe(behind);
    expect(pierceVictim(from, target, [{ x: 150, y: 200 }], 250, 100)).toBeUndefined();   // beside the target
    expect(pierceVictim(from, target, [{ x: 80, y: 0 }], 250, 100)).toBeUndefined();   // in front of it
    expect(pierceVictim(from, target, [{ x: -100, y: 0 }], 250, 100)).toBeUndefined();   // behind her
    expect(pierceVictim(from, target, [{ x: 450, y: 0 }], 250, 100)).toBeUndefined();   // past the line's length
    expect(pierceVictim(from, target, [{ x: 300, y: 80 }], 250, 100)).toBeUndefined();   // outside the line's width
    expect(pierceVictim(from, target, [target], 250, 100)).toBeUndefined();   // the target itself
  });
  it('takes the nearest one behind the target and follows the thrust direction', () => {
    const near = { x: 280, y: 0 }, far = { x: 380, y: 0 };
    expect(pierceVictim(from, target, [far, near], 250, 100)).toBe(near);
    const diag = { x: 100, y: 100 };
    const behindDiag = { x: 200, y: 200 };
    expect(pierceVictim(from, diag, [behindDiag, { x: 200, y: 0 }], 250, 100)).toBe(behindDiag);
  });
  it('farthestFrom returns the enemy farthest away, the first on a tie', () => {
    const a = { x: 300, y: 0 }, b = { x: 0, y: -700 }, c = { x: 0, y: 700 };
    expect(farthestFrom(from, [a, b, c])).toBe(b);
    expect(farthestFrom(from, [])).toBeUndefined();
  });
});

describe('Piercing Reach in a fight', () => {
  it('a Lance Thrust also hits the enemy directly behind its target for 35%', () => {
    const { s, d, enemies, hits } = setup([[150, 0], [300, 0], [150, 300], [-250, 0]]);
    const [front, behind, beside, back] = enemies;
    StepSeconds(s, 1.05);
    const first = hits.find((h) => h.source === d && h.target === front && (h.tags & DamageTag.Auto) !== 0 && (h.tags & DamageTag.Pierce) === 0);
    CHECK(first, 'the thrust landed on the target');
    NEAR(first!.amount, dmg(s, d), 1e-6);
    const pierce = hits.filter((h) => h.source === d && (h.tags & DamageTag.Pierce) !== 0);
    expect(pierce.length).toBe(1);
    expect(pierce[0].target).toBe(behind);
    NEAR(pierce[0].amount, dmg(s, d) * 0.35, 1e-6);
    for (const id of [beside, back]) expect(hits.some((h) => h.target === id)).toBe(false);
  });
  it('hits nothing extra with nobody behind the target, and never more than one enemy', () => {
    const lone = setup([[150, 0], [150, 250]]);
    StepSeconds(lone.s, 1.05);
    expect(lone.hits.filter((h) => (h.tags & DamageTag.Pierce) !== 0).length).toBe(0);
    const row = setup([[150, 0], [300, 0], [400, 20]]);
    StepSeconds(row.s, 1.05);
    expect(row.hits.filter((h) => (h.tags & DamageTag.Pierce) !== 0).map((h) => h.target)).toEqual([row.enemies[1]]);
  });
  it('still reaches behind a target the thrust killed', () => {
    const { s, d, enemies, hits } = setup([[150, 0], [300, 0]]);
    s.mutableUnit(enemies[0])!.hp = 1;
    StepSeconds(s, 1.05);
    CHECK(!s.getUnit(enemies[0])!.alive, 'the front enemy died');
    expect(hits.some((h) => h.source === d && h.target === enemies[1] && (h.tags & DamageTag.Pierce) !== 0)).toBe(true);
  });
  it('only the Dragoon pierces', () => {
    const s = new CombatSim(data, 1, defaultCombatConfig());
    const w = s.addPartyUnit('Warrior');
    const a = Dummy(s, 'Grunt', 150, 0), b = Dummy(s, 'Grunt', 300, 0);
    for (const id of [w, a, b]) Freeze(s, id);
    Place(s, w, 0, 0);
    const hits: DamageDealt[] = [];
    s.getBus().subscribe('DamageDealt', (ev) => hits.push(ev));
    s.startFight();
    StepSeconds(s, 1.05);
    expect(hits.filter((h) => (h.tags & DamageTag.Pierce) !== 0).length).toBe(0);
  });
});

describe('Dragon Dive', () => {
  it('leaps to the farthest enemy', () => {
    const { s, d, enemies } = setup([[300, 0], [900, 100], [600, -200]]);
    readyDive(s, d);
    expect(s.castActives(d)).toEqual(['DragonDive']);
    expect(s.getUnit(d)!.diveTarget).toBe(enemies[1]);
    CHECK(s.getUnit(d)!.airborne, 'airborne');
    StepSeconds(s, 1.1);
    const u = s.getUnit(d)!;
    CHECK(!u.airborne, 'landed');
    const t = s.getUnit(enemies[1])!;
    CHECK(Math.hypot(u.x - t.x, u.y - t.y) < 100, 'she stands beside the dive target');
  });
  it('lands after 1 s for 250% on the target and 100% on the others close by, once each', () => {
    const { s, d, enemies, hits } = setup([[300, 0], [1100, 0], [1000, 100], [1000, -100], [100, 500]]);
    const [near, far, closeA, closeB, distant] = enemies;
    readyDive(s, d);
    expect(s.castActives(d)).toEqual(['DragonDive']);
    StepTicks(s, 29);
    CHECK(s.getUnit(d)!.airborne, 'still in the air at 29 ticks');
    expect(hits.some((h) => h.ability === 'DragonDive')).toBe(false);
    StepTicks(s, 2);
    CHECK(!s.getUnit(d)!.airborne, 'down after 31 ticks');
    const dive = hits.filter((h) => h.ability === 'DragonDive' && h.source === d);
    const byTarget = (id: number) => dive.filter((h) => h.target === id);
    expect(byTarget(far).length).toBe(1);
    NEAR(byTarget(far)[0].amount, 2.5 * dmg(s, d), 1e-6);
    for (const id of [closeA, closeB]) {
      expect(byTarget(id).length).toBe(1);
      NEAR(byTarget(id)[0].amount, 1.0 * dmg(s, d), 1e-6);
    }
    expect(byTarget(near).length).toBe(0);
    expect(byTarget(distant).length).toBe(0);
    for (const h of dive) CHECK((h.tags & DamageTag.Ability) !== 0, 'tagged as an ability hit');
  });
  it('is ready again after its 10 s cooldown and not before', () => {
    const { s, d } = setup([[900, 0]]);
    s.mutableConfig().autoActives = false;   // only the hand casts below
    readyDive(s, d);
    expect(s.castActives(d)).toEqual(['DragonDive']);
    StepSeconds(s, 1.1);
    expect(s.castActives(d)).toEqual([]);
    StepSeconds(s, 9.5);
    expect(s.castActives(d)).toEqual(['DragonDive']);
  });
  it('cannot be targeted or hit while she is in the air', () => {
    const { s, d, mates, enemies } = setup([[900, 0], [-100, 200]], ['Warrior']);
    // a real attacker: give the second enemy damage and let it stand near both heroes
    const attacker = enemies[1];
    s.mutableUnit(attacker)!.stats.setBase(StatId.Damage, 10);
    readyDive(s, d);
    s.castActives(d);
    StepTicks(s, 5);
    const u = s.getUnit(d)!;
    CHECK(u.airborne, 'in the air');
    const hpBefore = u.hp;
    expect(s.dealDamage(attacker, d, 5, DamageTag.Auto)).toBe(0);   // nothing lands
    expect(u.hp).toBe(hpBefore);
    expect(s.getUnit(attacker)!.target).not.toBe(d);   // the enemy picks someone else
    expect(s.getUnit(attacker)!.target).toBe(mates[0]);
    StepSeconds(s, 1.1);
    CHECK(!u.airborne, 'landed');
    CHECK(s.dealDamage(attacker, d, 5, DamageTag.Auto) > 0, 'a landed Dragoon can be hit again');
  });
  it('with no one else to target, enemies drop her as a target in the air', () => {
    const { s, d, enemies } = setup([[900, 0], [-100, 200]]);
    s.mutableUnit(enemies[1])!.stats.setBase(StatId.Damage, 10);
    s.getUnit(enemies[1])!.target = d;
    readyDive(s, d);
    s.castActives(d);
    StepTicks(s, 3);
    expect(s.getUnit(enemies[1])!.target).toBe(-1);
  });
  it('is not cast with no enemy to reach, and stays ready', () => {
    const { s, d } = setup([]);
    readyDive(s, d);
    expect(s.castActives(d)).toEqual([]);
    expect(s.forceCastAbility(d)).toBe(false);
    const u = s.getUnit(d)!;
    CHECK(!u.airborne, 'not airborne');
    expect(u.abilityTimer).toBe(10);   // the cooldown did not start
  });
  it('does not dive on its own with the ability still cooling down', () => {
    const { s, d } = setup([[900, 0]]);
    StepSeconds(s, 5);
    CHECK(!s.getUnit(d)!.airborne, 'no dive before the cooldown');
    StepSeconds(s, 5.2);   // ready at 10 s: Auto casts it when ready
    expect(s.getUnit(d)!.abilityTimer).toBeLessThan(10);
  });
  it('lands where the dive target fell if it dies in the air, and still hits those close to that spot', () => {
    const { s, d, mates, enemies, hits } = setup([[1100, 0], [1000, 100], [100, 500]], ['Warrior']);
    const [target, closeBy, distant] = enemies;
    readyDive(s, d);
    s.castActives(d);
    StepTicks(s, 10);
    s.getUnit(target)!.hp = 1;
    s.dealDamage(mates[0], target, 1, DamageTag.Auto);   // the Warrior finishes it mid-leap
    CHECK(!s.getUnit(target)!.alive, 'target died in the air');
    StepSeconds(s, 1.1);
    const dive = hits.filter((h) => h.ability === 'DragonDive');
    expect(dive.some((h) => h.target === target)).toBe(false);
    expect(dive.filter((h) => h.target === closeBy).length).toBe(1);
    NEAR(dive.find((h) => h.target === closeBy)!.amount, dmg(s, d), 1e-6);
    expect(dive.some((h) => h.target === distant)).toBe(false);
    CHECK(!s.getUnit(d)!.airborne, 'landed');
  });
  it('builds enemy attention like her other damage', () => {
    const { s, d, enemies } = setup([[900, 0]]);
    readyDive(s, d);
    s.castActives(d);
    StepSeconds(s, 1.1);
    const dealt = 2.5 * dmg(s, d);
    CHECK(s.threatOn(enemies[0], d) >= dealt * 0.99, 'threat from the dive hit');
  });
});
