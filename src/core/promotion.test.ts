import { describe, expect, it } from 'vitest';
import { unrealTauntData as data } from './combatTestKit';
import { kLevelCapBase, kLevelCapPromoted, heroLevel, xpForLevel } from './heroLevel';
import { MemoryMetaStore, RunManager } from './runManager';
import { makeMeta, metaEquals, parseMeta, serializeMeta } from './metaSave';
import { branchesOf, kPromotionFee, kPromotionLevel, promote, promotionRefusal } from './promotion';

describe('promotion', () => {
  it('every playable class has exactly two branches with distinct ids', () => {
    for (const c of ['Warrior', 'Mage', 'Priest', 'Assassin']) {
      const b = branchesOf(c);
      expect(b.length, c).toBe(2);
      expect(b[0].id).not.toBe(b[1].id);
    }
    expect(branchesOf('Barbarian')).toEqual([]);
  });

  it('needs level 10, the fee and an unpromoted hero; it charges once', () => {
    const m = makeMeta();
    m.gold = 5000;
    expect(promotionRefusal(m, 'Warrior', 'Bulwark', 9)).toBe('level too low');
    expect(promotionRefusal(m, 'Warrior', 'Nope', 10)).toBe('no such branch');
    m.gold = kPromotionFee - 1;
    expect(promotionRefusal(m, 'Warrior', 'Bulwark', 10)).toBe('not enough Faith');
    m.gold = 1000;
    expect(promote(m, 'Warrior', 'Bulwark', 10)).toBe('');
    expect(m.gold).toBe(1000 - kPromotionFee);
    expect(promote(m, 'Warrior', 'Vanguard', 10)).toBe('already promoted');
    expect(m.heroPath.get('Warrior')).toBe('Bulwark');
    expect(parseMeta(serializeMeta(m)).meta.heroPath.get('Warrior')).toBe('Bulwark');
    expect(metaEquals(parseMeta(serializeMeta(m)).meta, m)).toBe(true);
  });

  it('promotion lifts the level cap from 10 to 20 and banked XP counts at once', () => {
    const m = makeMeta();
    m.heroXp.set('Mage', xpForLevel(15));
    expect(heroLevel(m, 'Mage')).toBe(kLevelCapBase);
    m.gold = 800;
    promote(m, 'Mage', 'Arcanist', 10);
    expect(heroLevel(m, 'Mage')).toBe(15);
    m.heroXp.set('Mage', 1e9);
    expect(heroLevel(m, 'Mage')).toBe(kLevelCapPromoted);
  });

  it('the Heroes tab promotion flow: locked until level 10, then the branch changes the sheet stats', () => {
    const rm = new RunManager(data, new MemoryMetaStore());
    const sheet = (): ReturnType<RunManager['getHeroes']>[number] => rm.getHeroes().find((h) => h.className === 'Warrior')!;
    const hp = (): number => parseFloat(sheet().stats.find((s) => s.key === 'Health')!.value);
    rm.getMeta().gold = 5000;
    expect(sheet().promotion.canPromote).toBe(false);
    expect(rm.templeBuy('Promote:Warrior:Bulwark')).toBe(false);
    rm.getMeta().heroXp.set('Warrior', xpForLevel(kPromotionLevel));
    expect(sheet().promotion.canPromote).toBe(true);
    const before = hp();
    expect(rm.templeBuy('Promote:Warrior:Bulwark')).toBe(true);
    expect(sheet().promotion.chosen).toBe('Bulwark');
    expect(sheet().promotion.canPromote).toBe(false);
    expect(hp()).toBeGreaterThan(before);
    expect(rm.getMeta().gold).toBe(5000 - kPromotionFee);
    expect(rm.templeBuy('Promote:Warrior:Vanguard')).toBe(false);
  });
});
