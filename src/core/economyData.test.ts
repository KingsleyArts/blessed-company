import { describe, expect, it } from 'vitest';
import { EconomyData } from '../data/generated';
import { econList, econNum } from './economyData';
import { kPromotionFee } from './promotion';
import { defaultRunConfig } from './runConfig';
import { kEssenceUnlockCost, kSanctum } from './sanctum';
import { defaultTempleConfig } from './temple';

describe('economy data (data/EconomyData.csv, economy review Dec 15)', () => {
  it('holds the values the game had in code before the move', () => {
    const c = defaultRunConfig();
    expect([c.goldCombat, c.goldElite, c.goldRoomMult, c.goldBoss, c.goldTreasure]).toEqual([10, 25, 1.5, 50, 15]);
    expect([c.gemsCombat, c.gemsElite, c.gemsBoss, c.gemsChest]).toEqual([2, 5, 10, 4]);
    expect([c.shopGearPrice, c.shopPriceGrowth, c.shopGemEssence, c.shopGemRareEssence, c.shopGemBuff]).toEqual([40, 0.1, 12, 20, 8]);
    expect([c.perkPriceStep, c.perkMaxStacks, c.shopGemPotion, c.potionsPerBuy, c.potionMax]).toEqual([0.25, 5, 6, 2, 6]);
    const t = defaultTempleConfig();
    expect(t.gearCosts).toEqual([150, 300, 600, 1200, 2400]);
    expect(t.statUnlockCost).toBe(300);
    expect(kSanctum.map((u) => [u.id, u.maxRank, u.costs])).toEqual([['Gauge', 5, [150, 300, 600, 1200, 2400]], ['Opening', 2, [500, 1500]]]);
    expect(kEssenceUnlockCost).toEqual({ common: 0, rare: 0, epic: 600 });
    expect(kPromotionFee).toBe(800);
  });

  it('has a row for every key the game reads', () => {
    const keys = new Set((EconomyData as readonly Record<string, unknown>[]).map((r) => String(r.Key)));
    for (const k of ['GoldCombat', 'GoldElite', 'GoldRoomMult', 'GoldBoss', 'GoldTreasure', 'GemsCombat', 'GemsElite', 'GemsBoss', 'GemsChest', 'ShopGearPrice',
      'ShopPriceGrowth', 'ShopGemEssence', 'ShopGemRareEssence', 'ShopGemBuff', 'PerkPriceStep', 'PerkMaxStacks', 'ShopGemPotion', 'PotionsPerBuy', 'PotionMax',
      'TempleGearCosts', 'StatUnlockCost', 'SanctumGaugeCosts', 'SanctumOpeningCosts', 'EpicEssenceUnlockCost', 'PromotionFee']) expect(keys.has(k), k).toBe(true);
  });

  it('falls back when a row is missing or malformed', () => {
    expect(econNum('NoSuchKey', 7)).toBe(7);
    expect(econList('NoSuchKey', [1, 2])).toEqual([1, 2]);
    expect(econList('SanctumOpeningCosts', [1, 2, 3], true)).toEqual([1, 2, 3]);   // wrong length for a fixed-size list
  });
});
