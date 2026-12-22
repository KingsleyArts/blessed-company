// Each hero's behavior pool (director Dec 21): two fixed starters, picks up to the rank's available count, eligibility by class and rank.
import { describe, expect, it } from 'vitest';
import { eligibleList, kStarters, learnable, poolOf, poolProblems } from './behaviorPool';
import { kBasicClassIds } from './characters';
import { xpForLevel } from './heroLevel';
import { LiveSoakSession, makeLiveSoakParams } from './liveSoak';
import { kRanks, rankOfLevel } from './rank';
import { data } from './combatTestKit';
import { makeMeta, parseMeta, serializeMeta } from './metaSave';
import { heroLevel, kLevelCapBase } from './heroLevel';
import { kPromotionFee, kPromotionLevel, promote, promotionRefusal } from './promotion';

const F = rankOfLevel(1);
const placed = () => {
  const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1 }));
  s.rm.setParty(s.rm.autoParty());
  s.rm.startNewRun(5);
  return s.rm;
};

describe('behavior pools', () => {
  it('has the approved starters and consistent data', () => {
    expect(poolProblems(kBasicClassIds)).toEqual([]);
    expect(Object.fromEntries(kStarters)).toEqual({
      BasicFighter: ['bodyguard', 'stay_near'], BasicCaster: ['finish_wounded', 'save_clusters'], BasicArcher: ['finish_wounded', 'stay_near'],
      BasicRogue: ['finish_wounded', 'focus_healers'], BasicHealer: ['stay_near', 'emergency_heal'],
    });
  });

  it('offers Bodyguard to tanks and damage dealers, Finish the wounded to damage dealers, Default to nobody as a behavior', () => {
    for (const c of ['BasicFighter', 'BasicCaster', 'BasicArcher', 'BasicRogue']) expect(eligibleList(c, F)).toContain('bodyguard');
    expect(eligibleList('BasicHealer', F)).not.toContain('bodyguard');
    for (const c of ['BasicCaster', 'BasicArcher', 'BasicRogue']) expect(eligibleList(c, F)).toContain('finish_wounded');
    expect(eligibleList('BasicFighter', F)).not.toContain('finish_wounded');
    expect(eligibleList('BasicHealer', F)).toEqual(['stay_near', 'emergency_heal']);   // a healer's list stays neutral between its two paths
    for (const c of kBasicClassIds) expect(eligibleList(c, F)).not.toContain('default');
  });

  it('never puts an enemy behavior in a pool, and never more in a pool than the rank\'s available count', () => {
    for (const c of kBasicClassIds) for (const r of kRanks) {
      const pool = poolOf(c, r, eligibleList(c, r));
      expect(pool.length).toBeLessThanOrEqual(r.available);
      expect(pool.length).toBeLessThanOrEqual(eligibleList(c, r).length);
      expect(pool.every((id) => !['hunter', 'executioner', 'opportunist', 'guardian'].includes(id))).toBe(true);
    }
  });

  it('opens picks as the rank rises (a pick needs a behavior left to learn)', () => {
    const f = (level: number, known: string[] = []) => learnable('BasicFighter', rankOfLevel(level), known);
    expect(f(1).pending).toBe(0);   // F: two available, both starters
    expect(f(3).pending).toBe(2);   // E: four available, two starters
    expect(f(3, ['guard_ally']).pending).toBe(1);
    expect(poolOf('BasicFighter', rankOfLevel(3), ['guard_ally', 'hold_front', 'focus_ally'])).toHaveLength(4);   // a third pick is over the rank's four
    expect(learnable('BasicHealer', rankOfLevel(3), []).pending).toBe(0);   // known gap: a healer has no more behaviors yet (five new ones are planned)
  });
});

describe('learning in a run', () => {
  it('lets the guild change behaviors after a run is abandoned in the middle of a fight', () => {
    const rm = placed();
    rm.abandonRun();
    rm.getMeta().heroXp.set('ftr_01', xpForLevel(3));
    expect(rm.behaviorsEditable()).toBe(true);
    expect(rm.learnBehavior('ftr_01', 'guard_ally')).toBe(true);
  });

  it('lets a hero learn up to its rank, between fights, and forget for free', () => {
    const rm = placed();
    expect(rm.heroPool('ftr_01')).toEqual(['bodyguard', 'stay_near']);
    expect(rm.learnBehavior('ftr_01', 'guard_ally')).toBe(false);   // F rank: no pick open
    rm.getMeta().heroXp.set('ftr_01', xpForLevel(3));   // E rank
    expect(rm.heroLearnable('ftr_01').pending).toBe(2);
    expect(rm.learnBehavior('ftr_01', 'finish_wounded')).toBe(false);   // not a tank behavior
    expect(rm.learnBehavior('ftr_01', 'guard_ally')).toBe(true);
    expect(rm.learnBehavior('ftr_01', 'guard_ally')).toBe(false);   // already known
    expect(rm.learnBehavior('ftr_01', 'hold_front')).toBe(true);
    expect(rm.learnBehavior('ftr_01', 'focus_ally')).toBe(false);   // no pick left
    expect(rm.heroPool('ftr_01')).toEqual(['bodyguard', 'stay_near', 'guard_ally', 'hold_front']);
    expect(rm.heroOrder('ftr_01')).toContain('guard_ally');
    expect(rm.heroOrder('ftr_02')).not.toContain('guard_ally');   // another Fighter has its own pool
    rm.setHeroTactic('ftr_01', 'guard_ally');
    expect(rm.heroActive('ftr_01')).toEqual(['guard_ally']);
    expect(rm.forgetBehavior('ftr_01', 'bodyguard')).toBe(false);   // a starter stays
    expect(rm.forgetBehavior('ftr_01', 'guard_ally')).toBe(true);
    expect(rm.heroActive('ftr_01')).toEqual([]);
    expect(rm.heroLearnable('ftr_01').pending).toBe(1);
    rm.setHeroTactic('ftr_01', 'hold_front');
    expect(rm.getSim()!.config().tactics.get('ftr_01')).toEqual(['hold_front']);
    rm.forgetBehavior('ftr_01', 'hold_front');
    expect(rm.getSim()!.config().tactics.has('ftr_01')).toBe(false);   // the pending fight loses it too
    const again = parseMeta(serializeMeta(rm.getMeta())).meta;
    expect(again.heroKnown.has('ftr_01')).toBe(false);   // both learned behaviors were given up
  });

  it('tells which behaviors a hero lost when it can no longer have them', () => {
    const rm = placed();
    rm.getMeta().heroTactics.set('hlr_01', ['bodyguard', 'default', 'stay_near']);   // a column from an older save: Bodyguard is not a healer behavior
    const notes = rm.takeBehaviorNotices();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('Bodyguard');
    expect(rm.getMeta().heroTactics.get('hlr_01')).toEqual(['default', 'stay_near']);
    expect(rm.takeBehaviorNotices()).toEqual([]);
  });

  it('collects the notices when a run starts', () => {
    const rm = placed();
    rm.getMeta().heroTactics.set('hlr_02', ['bodyguard', 'default']);
    rm.startNewRun(6);
    expect(rm.behaviorNotices.some((l) => l.includes('Bodyguard'))).toBe(true);
  });

  it('keeps an empty save and an older save working', () => {
    const m = parseMeta(serializeMeta(makeMeta())).meta;
    expect(m.heroKnown.size).toBe(0);
  });
});

describe('promotion with the rank (director Dec 21: B rank brings the advanced class, no fee)', () => {
  it('comes at the level the B rank starts and costs nothing', () => {
    expect(kPromotionLevel).toBe(10);
    expect(kPromotionFee).toBe(0);
    expect(kPromotionLevel).toBeLessThanOrEqual(kLevelCapBase);   // a hero stuck at the base cap must be able to reach the rank that promotes
    const m = makeMeta();
    expect(promotionRefusal(m, 'rog_01', 'Duelist', 9)).toBe('level too low');
    expect(m.gold).toBe(0);
    expect(promotionRefusal(m, 'rog_01', 'Duelist', 10)).toBe('');   // no Faith needed
    expect(promotionRefusal(m, 'rog_01', 'Sharpshooter', 10)).toBe('no such path');   // another class's path
    expect(promote(m, 'rog_01', 'Duelist', 10)).toBe('');
    expect(promote(m, 'rog_01', 'Assassin', 10)).toBe('already promoted');
    expect(m.gold).toBe(0);
  });

  it('opens the advanced class behaviors to a promoted hero only, keeps the rest, and drops what no longer fits with a notice', () => {
    const rm = placed();
    const m = rm.getMeta();
    m.heroXp.set('rog_01', xpForLevel(10));
    m.heroXp.set('rog_02', xpForLevel(10));
    expect(rm.heroRank('rog_01').id).toBe('B');
    expect(rm.heroPool('rog_01')).not.toContain('duel_toughest');
    expect(rm.learnBehavior('rog_01', 'guard_back_line')).toBe(true);   // a basic behavior learned before promotion
    rm.setHeroTactic('rog_01', 'guard_back_line');
    expect(promote(m, 'rog_01', 'Duelist', heroLevel(m, 'rog_01'))).toBe('');
    expect(promote(m, 'rog_02', 'Assassin', heroLevel(m, 'rog_02'))).toBe('');
    expect(heroLevel(m, 'rog_01')).toBe(10);   // level and rank are kept
    expect(rm.heroRank('rog_01').id).toBe('B');
    expect(rm.heroPool('rog_01')).toContain('guard_back_line');   // the compatible behavior stays
    expect(rm.heroActive('rog_01')).toEqual(['guard_back_line']);
    expect(rm.heroLearnable('rog_01').options).toContain('duel_toughest');
    expect(rm.heroLearnable('rog_01').options).not.toContain('strike_distracted');
    expect(rm.heroLearnable('rog_02').options).toContain('strike_distracted');
    expect(rm.heroLearnable('rog_02').options).not.toContain('duel_toughest');
    expect(rm.learnBehavior('rog_01', 'strike_distracted')).toBe(false);   // the other path's behavior
    expect(rm.learnBehavior('rog_01', 'duel_toughest')).toBe(true);
    rm.setHeroTactic('rog_01', 'duel_toughest');
    expect(rm.heroActive('rog_01')).toContain('duel_toughest');
    m.heroPath.delete('rog_01');   // the class no longer fits (a change of class)
    const notes = rm.takeBehaviorNotices();
    expect(notes.join()).toContain('Take on the toughest');
    expect(rm.heroPool('rog_01')).not.toContain('duel_toughest');
    expect(rm.heroPool('rog_01')).toContain('guard_back_line');
  });
});

describe('a save from before the Ranger', () => {
  it('turns a Trapper (a testing-build path) into a Ranger when it loads', () => {
    const m = makeMeta();
    m.heroPath.set('arc_01', 'Trapper');
    const text = serializeMeta(m);
    expect(parseMeta(text).meta.heroPath.get('arc_01')).toBe('Ranger');
  });
});
