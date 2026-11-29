// Director Nov 29: every other floor has the gold goblin's Shop room; buying spends run gold, Auto never buys, the stock survives a save.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { RoomType, defaultConfig, generate, isBossFloor } from './floorGenerator';
import { FightResult } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { parseRunSave, serializeRunSave } from './runSave';

const shopCfg = { ...defaultConfig(), shopEvery: 2, rescueFloor: 0, tutorialFloor: 0 };   // the live game's rules: no rescue floor, no tutorial floor

describe('Shop rooms in the floor generator', () => {
  it('are off by default', () => {
    for (let seed = 1; seed <= 20; ++seed) for (let f = 1; f <= 9; ++f) {
      expect(generate(seed, f).nodes.some((n) => n.type === RoomType.Shop)).toBe(false);
    }
  });
  it('appear once on every other non-boss floor, away from the start, empty, and never holding the crystal', () => {
    for (let seed = 1; seed <= 40; ++seed) for (let f = 1; f <= 12; ++f) {
      const fl = generate(seed, f, shopCfg);
      const shops = fl.nodes.filter((n) => n.type === RoomType.Shop);
      const want = f % 2 === 0 && !isBossFloor(f, shopCfg) ? 1 : 0;
      expect(shops.length, `seed ${seed} floor ${f}`).toBe(want);
      for (const s of shops) {
        expect(s.isStart).toBe(false);
        expect(s.pack.size).toBe(0);
        expect(fl.crystalNode).not.toBe(s.id);
      }
      expect(generate(seed, f, shopCfg).nodes.map((n) => n.type)).toEqual(fl.nodes.map((n) => n.type));
    }
  });
});

describe('the goblin\'s shop in a run', () => {
  function shopRun(): RunManager {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true, shop: true, gearChoice: true, permanentGear: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.start(5, true, 2);
    flow.onFightFinished(FightResult.Won);   // the start room's fight is over, so the party is free to stand in the shop
    return rm;
  }
  it('sells for gold, once each, and only while the party is in the shop', () => {
    const rm = shopRun();
    const flow = rm.getFlow();
    const shop = flow.currentFloor().nodes.find((n) => n.type === RoomType.Shop);
    expect(shop).toBeDefined();
    expect(rm.buyShopItem(0)).toBe(false);   // not in the shop yet
    flow.getRun().currentNode = shop!.id;
    flow.openShop();
    expect(rm.shopOpen()).toBe(true);
    flow.getRun().gold = 500;
    const stock = rm.getShopStock();
    expect(stock.map((s) => s.kind)).toEqual(['weapon', 'armor', 'essence', 'rareEssence', 'buff', 'buff']);
    expect(stock.map((s) => s.currency)).toEqual(['gold', 'gold', 'gems', 'gems', 'gems', 'gems']);
    flow.grantGems(100);
    expect(rm.buyShopItem(0)).toBe(true);
    expect(flow.getRun().gold).toBe(500 - stock[0].price);
    expect(rm.getShopStock()[0].sold).toBe(true);
    expect(rm.buyShopItem(0)).toBe(false);   // already sold
    expect(flow.getPendingGear().length).toBe(1);
    expect(flow.getPendingGear()[0].sure).toBe(true);
    const gems = flow.getGems();
    expect(rm.buyShopItem(2)).toBe(true);
    expect(flow.getGems()).toBe(gems - stock[2].price);
    expect(flow.getRun().gold).toBe(500 - stock[0].price);   // Essence costs gems, not gold
    expect(flow.getDeck().pending).toBe(1);
    flow.getRun().gold = 1;
    expect(rm.buyShopItem(1)).toBe(false);   // too dear
    expect(flow.getRun().gold).toBe(1);
  });
  it('buffs cost gems, run for the set number of combat rooms won, and survive a save', () => {
    const rm = shopRun();
    const flow = rm.getFlow();
    const shop = flow.currentFloor().nodes.find((n) => n.type === RoomType.Shop)!;
    flow.getRun().currentNode = shop.id;
    flow.openShop();
    const stock = rm.getShopStock();
    flow.grantGems(-flow.getGems());
    expect(rm.buyShopItem(4)).toBe(false);   // no gems
    flow.grantGems(100);
    expect(rm.buyShopItem(4)).toBe(true);
    const id = stock[4].buff!;
    expect(flow.getBuffs()).toEqual([{ id, name: expect.any(String), rooms: 5 }]);
    const cp = flow.checkpoint();
    const back = parseRunSave(serializeRunSave({ flow: cp, units: [], gauge: 0 }));
    expect(back?.flow.buffs).toEqual([[id, 5]]);
    expect(back?.flow.gems).toBe(flow.getGems());
    const t = flow.buffTotals();
    expect(t.damage + t.guard + t.heal).toBeGreaterThan(0);
  });
  it('the stock bought survives a run save, and closing the panel marks the room visited', () => {
    const rm = shopRun();
    const flow = rm.getFlow();
    const shop = flow.currentFloor().nodes.find((n) => n.type === RoomType.Shop)!;
    flow.getRun().currentNode = shop.id;
    flow.openShop();
    flow.getRun().gold = 500;
    rm.buyShopItem(1);
    const cp = flow.checkpoint();
    expect(cp.shopSold).toEqual([1]);
    const back = parseRunSave(serializeRunSave({ flow: cp, units: [], gauge: 0 }));
    expect(back?.flow.shopSold).toEqual([1]);
    rm.closeShop();
    expect(rm.shopOpen()).toBe(false);
    expect(flow.isCleared(shop.id)).toBe(true);
    expect(rm.inShop()).toBe(true);
  });
});

describe('the teleport crystal', () => {
  it('shows idle until the quota is met, then ready, then charges for the delay before the floor changes', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.onFightFinished(FightResult.Won);
    const cp = flow.checkpoint();
    const cn = flow.currentFloor().crystalNode;
    cp.currentNode = cn;
    cp.crystalFound = true;
    cp.cleared = [...new Set([...cp.cleared, cn])];
    cp.floorKills = 0;
    expect(flow.restore(cp)).toBe(true);
    expect(flow.quotaMet()).toBe(false);
    expect(rm.crystalInfo()?.state).toBe('idle');
    while (!flow.quotaMet()) flow.onEnemyKilled();
    expect(rm.crystalInfo()?.state).toBe('ready');
    rm.teleportDelay = 1;
    const floor = flow.getRun().floorNumber;
    expect(rm.teleportUp()).toBe(true);
    expect(rm.crystalInfo()?.state).toBe('charging');
    rm.tick(0.5);
    expect(flow.getRun().floorNumber).toBe(floor);
    rm.tick(0.6);
    expect(flow.getRun().floorNumber).toBe(floor + 1);
  });
});
