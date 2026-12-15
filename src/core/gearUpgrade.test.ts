import { describe, expect, it } from 'vitest';
import { bandCap, bandStart, bossRewardRolls, guaranteedLevel, kDefaultGearUpgrade as C, upgradeChance, upgradeLands } from './gearUpgrade';

describe('gear upgrade chance', () => {
  it('is guaranteed up to the floor range and falls past it', () => {
    expect(guaranteedLevel(3)).toBe(3);
    expect(upgradeChance(0, 1)).toBe(1);           // reaching level 1 on floor 1
    expect(upgradeChance(1, 1)).toBeCloseTo(0.6);   // reaching level 2 on floor 1
    expect(upgradeChance(2, 1)).toBeCloseTo(0.36);
    expect(upgradeChance(2, 3)).toBe(1);
  });
  it('recovers on deeper floors and never reaches zero below the cap', () => {
    expect(upgradeChance(5, 2)).toBeLessThan(upgradeChance(5, 5));
    expect(upgradeChance(5, 6)).toBe(1);
    expect(upgradeChance(bandCap(1) - 1, 1)).toBe(C.minChance);
  });
  it('dungeon bands (director Dec 14): 20 levels each, 5% a level, nothing past the dungeon cap', () => {
    expect(C.levelsPerDungeon).toBe(20);
    expect(C.bonusPerLevel).toBeCloseTo(0.05);
    expect(bandStart(1)).toBe(0);
    expect(bandCap(1)).toBe(20);
    expect(bandStart(2)).toBe(20);
    expect(bandCap(2)).toBe(40);
    expect(upgradeChance(20, 10, C, 1)).toBe(0);   // dungeon 1 fills only its own band
    expect(upgradeChance(20, 1, C, 2)).toBe(1);   // dungeon 2's first floor: sure up to 21
    expect(upgradeChance(21, 1, C, 2)).toBeCloseTo(0.6);
    expect(guaranteedLevel(3, C, 2)).toBe(23);
    expect(upgradeChance(40, 10, C, 2)).toBe(0);
  });
  it('rolls against the chance, per member for the boss reward', () => {
    expect(upgradeLands(1, 1, 0.59)).toBe(true);
    expect(upgradeLands(1, 1, 0.6)).toBe(false);
    expect(bossRewardRolls([0, 10, 10], 10, [0.99, 0.99, 0.0])).toEqual([true, false, true]);
  });
});
