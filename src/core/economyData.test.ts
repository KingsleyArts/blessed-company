import { describe, expect, it } from 'vitest';
import { EconomyData, PlacementData } from '../data/generated';
import { kDefaultAbilityHexRadius, kDefaultAbilityHexReach, kDefaultHexRange, defaultCombatConfig } from './combatSim';
import { kHexSize, kWallRowGap } from './hexGrid';
import { kPlacement } from './placement';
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
    expect(kPromotionFee).toBe(0);   // director Dec 21: no fee, the advanced class comes with the B rank
    expect([c.essencePerKill, c.essencePerRoom, c.potionBelow, c.potionHeal, t.gearBonusPerLevel]).toEqual([5, 10, 0.35, 0.4, 0.1]);
  });

  it('holds the combat and hex values the game had in code before the move (data/PlacementData.csv, Dec 15)', () => {
    expect([kHexSize, kWallRowGap, kPlacement.enemyEdgeMargin, defaultCombatConfig().enemyEdgeMargin, kPlacement.crushingBlowHealthShare]).toEqual([110, 30, 150, 150, 0.25]);
    expect(kDefaultHexRange).toEqual({ Mage: 3, Priest: 3, Summoner: 3, Archer: 3, Shaman: 2 });
    expect(kDefaultAbilityHexRadius).toEqual({ SweepingCleave: 2, ArrowTempest: 2, TitanCleave: 2, AegisDomain: 2, DivineSanctuary: 2, SuppressingVolley: 2, AstralConvergence: 3, Meteorfall: 2, ManaSingularity: 3 });
    expect(kDefaultAbilityHexReach).toEqual({ Execute: 1 });
    const keys = new Set((PlacementData as readonly Record<string, unknown>[]).map((r) => String(r.Key)));
    for (const k of ['HexSize', 'WallRowGap', 'EnemyEdgeMargin', 'CrushingBlowHealthShare', 'HexReachMage', 'HexReachPriest', 'HexReachSummoner', 'HexReachArcher',
      'HexReachShaman', 'AbilityHexRadiusSweepingCleave', 'AbilityHexReachExecute']) expect(keys.has(k), k).toBe(true);
  });

  it('has a row for every key the game reads', () => {
    const keys = new Set((EconomyData as readonly Record<string, unknown>[]).map((r) => String(r.Key)));
    for (const k of ['GoldCombat', 'GoldElite', 'GoldRoomMult', 'GoldBoss', 'GoldTreasure', 'GemsCombat', 'GemsElite', 'GemsBoss', 'GemsChest', 'ShopGearPrice',
      'ShopPriceGrowth', 'ShopGemEssence', 'ShopGemRareEssence', 'ShopGemBuff', 'PerkPriceStep', 'PerkMaxStacks', 'ShopGemPotion', 'PotionsPerBuy', 'PotionMax',
      'TempleGearCosts', 'StatUnlockCost', 'SanctumGaugeCosts', 'SanctumOpeningCosts', 'EpicEssenceUnlockCost', 'PromotionFee',
      'EssencePerKill', 'EssencePerRoom', 'PotionBelow', 'PotionHeal', 'TempleGearBonusPerLevel']) expect(keys.has(k), k).toBe(true);
  });

  it('falls back when a row is missing or malformed', () => {
    expect(econNum('NoSuchKey', 7)).toBe(7);
    expect(econList('NoSuchKey', [1, 2])).toEqual([1, 2]);
    expect(econList('SanctumOpeningCosts', [1, 2, 3], true)).toEqual([1, 2, 3]);   // wrong length for a fixed-size list
    expect(econNum('PotionBelow', 0)).toBe(0.35);   // CombatSim's own default reads the sheet too
  });
});
