// Director Nov 29: every other floor has the gold goblin's Shop room; buying spends run gold, Auto never buys, the stock survives a save.
import { describe, expect, it } from 'vitest';
import { data } from './combatTestKit';
import { CombatSim } from './combatSim';
import { RoomType, defaultConfig, generate, isBossFloor } from './floorGenerator';
import { FightResult } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';
import { parseRunSave, serializeRunSave } from './runSave';

const shopCfg = { ...defaultConfig(), shopEvery: 2, tutorialFloor: 0 };   // the live game's rules: no tutorial floor

describe('Shop rooms in the floor generator', () => {
  it('are off by default', () => {
    for (let seed = 1; seed <= 20; ++seed) for (let f = 1; f <= 9; ++f) {
      expect(generate(seed, f).nodes.some((n) => n.type === RoomType.Shop)).toBe(false);
    }
  });
  it('are offered at one depth of every other non-boss floor as a choice, never first, never last, empty, never holding the crystal', () => {
    let floors = 0, withShop = 0;
    for (let seed = 1; seed <= 40; ++seed) for (let f = 1; f <= 12; ++f) {
      const fl = generate(seed, f, shopCfg);
      const shops = fl.nodes.filter((n) => n.type === RoomType.Shop);
      const wanted = f % 2 === 0 && !isBossFloor(f, shopCfg);
      if (!wanted) expect(shops.length, `seed ${seed} floor ${f}`).toBe(0);
      else { floors++; if (shops.length > 0) withShop++; }
      expect(new Set(shops.map((s) => s.depth)).size).toBeLessThanOrEqual(1);
      for (const s of shops) {
        expect(s.isStart).toBe(false);
        expect(s.pack.size).toBe(0);
        expect(s.hasCrystal).toBe(false);
        expect(s.depth).toBeLessThan(fl.routeLength);
        expect(fl.nodes[s.parent].next.length).toBeGreaterThan(1);   // a choice, not a forced door
      }
      expect(generate(seed, f, shopCfg).nodes.map((n) => n.type)).toEqual(fl.nodes.map((n) => n.type));
    }
    expect(withShop / floors).toBeGreaterThan(0.8);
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
    // the seven fixed slots; some floors add an eighth, a Sigil for gold (Phase 8, sigils.test.ts)
    expect(stock.slice(0, 7).map((s) => s.kind)).toEqual(['weapon', 'armor', 'essence', 'rankUp', 'buff', 'buff', 'potion']);
    expect(stock.slice(0, 7).map((s) => s.currency)).toEqual(['gold', 'gold', 'gems', 'gems', 'gems', 'gems', 'gems']);
    expect(stock.slice(7).every((s) => s.kind === 'sigil' && s.currency === 'gold')).toBe(true);
    flow.grantGems(100);
    expect(rm.buyShopItem(0)).toBe(true);
    expect(flow.getRun().gold).toBe(500 - stock[0].price);
    expect(rm.getShopStock()[0].sold).toBe(true);
    expect(rm.buyShopItem(0)).toBe(false);   // already sold
    expect(flow.getPendingGear().length).toBe(1);
    expect(flow.getPendingGear()[0].sure).toBeUndefined();   // shop gear rolls the same chance as found gear (director Dec 14)
    const gems = flow.getGems();
    expect(rm.buyShopItem(2)).toBe(true);
    expect(flow.getGems()).toBe(gems - stock[2].price);
    expect(flow.getRun().gold).toBe(500 - stock[0].price);   // Essence costs gems, not gold
    expect(flow.getDeck().pending).toBe(1);
    flow.getRun().gold = 1;
    expect(rm.buyShopItem(1)).toBe(false);   // too dear
    expect(flow.getRun().gold).toBe(1);
  });
  it('perks cost gems, last the run, stack with a rising price, and survive a save (director Dec 8)', () => {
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
    expect(flow.getBuffs()).toEqual([{ id, name: expect.any(String), stacks: 1 }]);
    const cp = flow.checkpoint();
    const back = parseRunSave(serializeRunSave({ flow: cp, units: [], gauge: 0 }));
    expect(back?.flow.buffs).toEqual([[id, 1]]);
    expect(back?.flow.gems).toBe(flow.getGems());
    const t = flow.buffTotals();
    expect(t.damage + t.guard + t.heal).toBeGreaterThan(0);
    expect(rm.getShopStock()[4].price).toBeGreaterThan(stock[4].price);   // the next stack costs more
  });
  it('potions fill the belt, which the sim spends when a hero falls low', () => {
    const rm = shopRun();
    const flow = rm.getFlow();
    const shop = flow.currentFloor().nodes.find((n) => n.type === RoomType.Shop)!;
    flow.getRun().currentNode = shop.id;
    flow.openShop();
    flow.grantGems(100);
    expect(rm.buyShopItem(6)).toBe(true);
    expect(flow.getPotions()).toBe(flow.config().potionsPerBuy);
    const back = parseRunSave(serializeRunSave({ flow: flow.checkpoint(), units: [], gauge: 0 }));
    expect(back?.flow.potions).toBe(flow.getPotions());
    const sim = new CombatSim(data, 5);
    const w = sim.addPartyUnit('Warrior');
    sim.addEnemy('Grunt', 1);
    sim.startFight();
    sim.potions = 2;
    sim.mutableUnit(w)!.hp = sim.maxHp(sim.getUnit(w)!) * 0.2;
    sim.step();
    expect(sim.potions).toBe(1);
    expect(sim.getUnit(w)!.hp).toBeGreaterThan(sim.maxHp(sim.getUnit(w)!) * 0.5);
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
  it('shows idle until the crystal room is cleared, then ready, then charges for the delay before the floor changes', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.onFightFinished(FightResult.Won);
    const cp = flow.checkpoint();
    const cn = flow.currentFloor().nodes.find((n) => n.hasCrystal && n.type === RoomType.Combat)!.id;
    cp.currentNode = cn;
    cp.crystalFound = true;
    cp.floorKills = 0;
    expect(flow.restore(cp)).toBe(true);   // the crystal room is not cleared yet: its fight starts
    expect(rm.crystalInfo()?.state).toBe('idle');
    flow.onFightFinished(FightResult.Won);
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

describe('tuning menu: start inside a Shop room', () => {
  it('skips the first fight, opens the shop with gems and gold, and is never saved', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ shop: true }));
    rm.armShopRoom();
    rm.startNewRun();
    expect(rm.inShop()).toBe(true);   // the panel stays shut until the player taps the Shop button
    expect(rm.shopOpen()).toBe(false);
    expect(rm.getFlow().getGems()).toBeGreaterThan(0);
    expect(rm.getFlow().fightPending()).toBe(false);
    expect(rm.getRunSave()).toBeUndefined();
  });
});
