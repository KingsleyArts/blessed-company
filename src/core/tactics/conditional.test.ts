// Conditional target behaviors (director Dec 22): they apply only sometimes, so the behaviors under them in the column are reached.
import { describe, expect, it } from 'vitest';
import { eligibleList } from '../behaviorPool';
import { rankOfLevel } from '../rank';
import { kTactics } from './data';
import { pickByTactics } from './resolve';
import { kRules, type TacticContext, type TacticUnit } from './rules';

const u = (id: number, x: number, hpShare = 1, extra: Partial<TacticUnit> = {}): TacticUnit => ({ id, enemy: false, hp: 100 * hpShare, x, y: 0, healer: false, archer: false, target: -1, ...extra });
const ctx = (foes: TacticUnit[], allies: TacticUnit[] = []): TacticContext => {
  const self = u(99, 0);
  return { self, foes, allies, maxHp: () => 100, distance: (a) => Math.abs(a.x - self.x), ranged: () => false, alone: (a, h) => !foes.some((o) => o !== a && Math.abs(o.x - a.x) <= h), hexes: (a, b) => Math.abs(a.x - b.x) };
};
const pick = (ids: string[], c: TacticContext) => pickByTactics(ids.map((i) => kTactics.get(i)!), 'target', c, kRules)?.tactic;

describe('conditional behaviors', () => {
  it('exist, on the hero side and only for the classes that use them', () => {
    for (const id of ['finish_weak', 'straggler', 'break_pack', 'guard_back_line']) { expect(kTactics.get(id)?.side).toBe('hero'); expect(kTactics.get(id)?.channels).toEqual(['target']); }
    const F = rankOfLevel(1);
    expect(eligibleList('BasicHealer', F)).toEqual(['stay_near', 'emergency_heal']);
    expect(eligibleList('BasicRogue', F)).toEqual(expect.arrayContaining(['finish_weak', 'straggler', 'guard_back_line']));
    expect(eligibleList('BasicFighter', F)).toContain('guard_back_line');
    expect(eligibleList('BasicCaster', F)).toEqual(expect.arrayContaining(['finish_weak', 'break_pack']));
  });

  it('Finish the weak applies only while an enemy is below the line, then the next behavior is reached', () => {
    const hurt = [u(1, 5, 0.8), u(2, 8, 0.2), u(3, 3, 0.9)];
    expect(pick(['finish_weak', 'finish_wounded'], ctx(hurt))).toBe('finish_weak');
    expect(kRules.selectors.NearestBelow(ctx(hurt), 30, 0)?.id).toBe(2);
    const healthy = [u(1, 5, 0.8), u(2, 8, 0.5)];
    expect(kRules.selectors.NearestBelow(ctx(healthy), 30, 0)).toBeUndefined();
    expect(pick(['finish_weak', 'finish_wounded'], ctx(healthy))).toBe('finish_wounded');
  });

  it('Pick off the straggler applies only while an enemy stands apart', () => {
    expect(kRules.selectors.NearestAlone(ctx([u(1, 2), u(2, 3), u(3, 12)]), 2, 0)?.id).toBe(3);
    expect(kRules.selectors.NearestAlone(ctx([u(1, 2), u(2, 3), u(3, 4)]), 2, 0)).toBeUndefined();
  });

  it('Break up the pack picks the most crowded enemy of a pack of three (the nearest on a tie) and nothing otherwise', () => {
    const pack = [u(1, 4), u(2, 5), u(3, 6), u(4, 20)];
    expect(kRules.selectors.MostCrowded(ctx(pack), 3, 2)?.id).toBe(1);
    expect(kRules.conditions.FoesClustered(ctx(pack), 3, 2)).toBe(true);
    const spread = [u(1, 4), u(2, 9), u(3, 15), u(4, 20)];
    expect(kRules.conditions.FoesClustered(ctx(spread), 3, 2)).toBe(false);
    expect(pick(['break_pack', 'finish_wounded'], ctx(spread))).toBe('finish_wounded');
  });

  it('Guard the back line applies only while someone attacks the healer', () => {
    const healer = u(7, 1, 1, { healer: true });
    const attacker = u(1, 5, 1, { target: 7 });
    expect(kRules.selectors.WardAttacker(ctx([attacker, u(2, 3)], [healer]), 0, 0)?.id).toBe(1);
    expect(kRules.selectors.WardAttacker(ctx([u(2, 3, 1, { target: 99 })], [healer]), 0, 0)).toBeUndefined();
  });
});
