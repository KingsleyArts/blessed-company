// What the player reads on the found-gear panel, from the pieces the run really hands out (bought in the shop, found, boss reward).
import { describe, expect, it } from 'vitest';
import { data } from '../core/combatTestKit';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from '../core/runManager';
import { GearSlot } from '../core/temple';
import { gearChanceText, gearPanelChance, gearPanelTitle } from './gearPanel';

describe('the gear panel', () => {
  it('a shop piece reads "Bought" and 100%, even where found gear would roll low', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.startNewRun(5);
    expect(rm.getFlow().debugEnterShop()).toBe(true);
    const hero = rm.getFlow().getRun().party[0];
    rm.getMeta().gearLevels.set('BasicFighter.Weapon', 18);
    const i = rm.getShopStock().findIndex((x) => x.kind === 'weapon');
    expect(rm.buyShopItem(i)).toBe(true);
    const item = rm.getPendingGear()[0];
    expect(gearPanelTitle(item, rm.gearBonusPerLevel(), 0)).toBe('Bought a weapon upgrade (Damage +5%): which class gets it?');
    const rolled = rm.gearUpgradeChance(hero, GearSlot.Weapon);
    expect(rolled).toBeLessThan(0.5);
    expect(gearChanceText(gearPanelChance(item, rolled))).toBe('100%');
    rm.getMeta().gearLevels.set('BasicFighter.Weapon', 20);
    expect(gearChanceText(gearPanelChance(item, rm.gearUpgradeChance(hero, GearSlot.Weapon)))).toBe('at cap');
  });
  it('found gear shows its roll; a boss reward goes to everyone; waiting pieces are counted', () => {
    const found = { slot: GearSlot.Armor, suggested: 'ftr_01' };
    expect(gearPanelTitle(found, 0.05, 2)).toBe('Found an armor upgrade (Health +5%): which class gets it?  (2 more waiting)');
    expect(gearChanceText(gearPanelChance(found, 0.376))).toBe('38%');
    expect(gearChanceText(0.001)).toBe('1%');
    expect(gearPanelTitle({ ...found, party: true }, 0.05, 0)).toContain('Boss reward: every class\'s armor upgrades');
  });
});
