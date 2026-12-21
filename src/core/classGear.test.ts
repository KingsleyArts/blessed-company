import { parseRunSave, serializeRunSave } from './runSave';
import { describe, expect, it } from 'vitest';
import { kStarterIds } from './characters';
import { data } from './combatTestKit';
import { bandCap, kDungeonsOpen } from './gearUpgrade';
import { MemoryMetaStore, RunManager, liveRunManagerOptions } from './runManager';
import { makeMeta, serializeMeta } from './metaSave';
import { GearSlot, gearKey, gearOwner, migrateGearToClasses } from './temple';
import { StatId } from './statResolver';

const fighter = 'ftr_01', fighter2 = 'ftr_02', healer = 'hlr_01';

describe('class gear (director Dec 14)', () => {
  it('heroes of a class share its gear; other units keep their own', () => {
    expect(gearOwner(fighter)).toBe('BasicFighter');
    expect(gearKey(fighter, GearSlot.Weapon)).toBe(gearKey(fighter2, GearSlot.Weapon));
    expect(gearKey(fighter, GearSlot.Weapon)).not.toBe(gearKey(healer, GearSlot.Weapon));
    expect(gearKey('Warrior', GearSlot.Armor)).toBe('Warrior.Armor');
  });

  it('an old save moves each hero piece to the class at its best level, capped, and the move is idempotent', () => {
    const m = makeMeta();
    m.gearLevels.set(`${fighter}.Weapon`, 7);
    m.gearLevels.set(`${fighter2}.Weapon`, 31);
    m.gearLevels.set(`${healer}.Armor`, 4);
    m.gearLevels.set('Warrior.Weapon', 3);
    expect(migrateGearToClasses(m, 20)).toBe(true);
    expect(m.gearLevels.get('BasicFighter.Weapon')).toBe(20);
    expect(m.gearLevels.get('BasicHealer.Armor')).toBe(4);
    expect(m.gearLevels.get('Warrior.Weapon')).toBe(3);
    expect(m.gearLevels.has(`${fighter}.Weapon`)).toBe(false);
    expect(migrateGearToClasses(m, 20)).toBe(false);
  });

  it('the live game migrates on load, applies 5% a level and shows class gear in the Office', () => {
    const store = new MemoryMetaStore();
    const old = makeMeta();
    old.gearLevels.set(`${fighter}.Weapon`, 25);
    store.save(serializeMeta(old));
    const rm = new RunManager(data, store, { ...liveRunManagerOptions(1.1), shop: true });
    expect(rm.getMeta().gearLevels.get('BasicFighter.Weapon')).toBe(bandCap(kDungeonsOpen));
    expect(rm.gearBonusPerLevel()).toBeCloseTo(0.05);
    const items = rm.getTempleSnapshot().items.filter((i) => i.id.startsWith('Gear:'));
    expect(items.map((i) => i.label)).toContain('Fighter weapon');
    expect(items.find((i) => i.label === 'Fighter weapon')!.detail).toBe('Damage +100%. Level 20/20 (cap)');
    rm.skipTraining();
    rm.setParty(rm.autoParty());
    rm.startNewRun(3);
    const sim = rm.getSim()!;
    const f = sim.getUnits().find((u) => u.name === fighter)!;
    expect(f.stats.get(StatId.Damage) / f.stats.getBase(StatId.Damage)).toBeGreaterThan(1.99);   // +100% from 20 levels (plus level growth, 0 at level 1)
  });

  it('a piece for a capped class goes elsewhere; the boss reward levels each class once; capped gear is not for sale', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.setParty([fighter, healer, kStarterIds.find((id) => id.startsWith('cst'))!]);
    rm.startNewRun(3);
    const flow = rm.getFlow();
    const meta = rm.getMeta();
    meta.gearLevels.set('BasicFighter.Weapon', 20);
    (flow as unknown as { pendingGear: unknown[] }).pendingGear.push({ slot: GearSlot.Weapon, suggested: fighter });
    expect(rm.assignPendingGear(fighter)).toBe(false);   // capped while others can still gain
    expect(rm.assignPendingGear(healer)).toBe(true);
    (flow as unknown as { pendingGear: unknown[] }).pendingGear.push({ slot: GearSlot.Armor, suggested: fighter, party: true });
    const before = flow.getRun().party.map((c) => meta.gearLevels.get(gearKey(c, GearSlot.Armor)) ?? 0);
    expect(rm.assignPendingGear(fighter)).toBe(true);
    const after = flow.getRun().party.map((c) => meta.gearLevels.get(gearKey(c, GearSlot.Armor)) ?? 0);
    after.forEach((a, i) => expect(a - before[i]).toBeLessThanOrEqual(1));
    for (const c of flow.getRun().party) meta.gearLevels.set(gearKey(c, GearSlot.Armor), 20);
    expect((flow as unknown as { upgradeChanceFor(c: string, s: GearSlot): number }).upgradeChanceFor(healer, GearSlot.Armor)).toBe(0);
    const stock = flow.getShopStock();
    expect(stock.find((i) => i.kind === 'armor')!.sold).toBe(true);   // no class in the party can gain armor
    expect(stock.find((i) => i.kind === 'weapon')!.sold).toBe(false);
    // spend: the panel's way out when no class it shows can gain; a sure shop piece still stops at the cap
    (flow as unknown as { pendingGear: unknown[] }).pendingGear.push({ slot: GearSlot.Armor, suggested: healer, sure: true });
    expect(rm.assignPendingGear(healer)).toBe(true);   // every party class is capped for armor: assigning is allowed and gains nothing
    expect(meta.gearLevels.get(gearKey(healer, GearSlot.Armor))).toBe(20);
    (flow as unknown as { pendingGear: unknown[] }).pendingGear.push({ slot: GearSlot.Weapon, suggested: fighter });
    expect(rm.assignPendingGear(fighter)).toBe(false);
    expect(rm.assignPendingGear(fighter, true)).toBe(true);
    expect(meta.gearLevels.get(gearKey(fighter, GearSlot.Weapon))).toBe(20);
    expect(flow.getPendingGear().length).toBe(0);
  });

  it('a bought piece is a sure upgrade where found gear would roll (director Dec 15)', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.setParty([fighter, healer, kStarterIds.find((id) => id.startsWith('cst'))!]);
    rm.startNewRun(3);
    const flow = rm.getFlow();
    const meta = rm.getMeta();
    const chance = (c: string): number => (flow as unknown as { upgradeChanceFor(c: string, s: GearSlot): number }).upgradeChanceFor(c, GearSlot.Weapon);
    meta.gearLevels.set('BasicFighter.Weapon', 18);
    expect(chance(fighter)).toBeGreaterThan(0);
    expect(chance(fighter)).toBeLessThan(0.5);
    for (let i = 0; i < 2; i++) {
      (flow as unknown as { pendingGear: unknown[] }).pendingGear.push({ slot: GearSlot.Weapon, suggested: fighter, sure: true });
      expect(rm.assignPendingGear(fighter)).toBe(true);
    }
    expect(meta.gearLevels.get('BasicFighter.Weapon')).toBe(20);   // both landed; the cap still holds after
    expect(chance(fighter)).toBe(0);
  });

  it('with hero choice off, a bought piece goes straight to a hero who can gain and lands for sure', () => {
    for (let seed = 1; seed <= 12; ++seed) {
      const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), gearChoice: false, shop: true });
      rm.skipTraining();
      rm.setParty([fighter, healer, kStarterIds.find((id) => id.startsWith('cst'))!]);
      rm.startNewRun(seed);
      const meta = rm.getMeta();
      meta.gearLevels.set('BasicFighter.Weapon', 20);   // capped: the piece must pass the Fighter by
      meta.gearLevels.set('BasicHealer.Weapon', 18);    // found gear would rarely land here
      expect(rm.getFlow().debugEnterShop()).toBe(true);
      expect(rm.buyShopItem(rm.getShopStock().findIndex((i) => i.kind === 'weapon'))).toBe(true);
      expect(rm.getPendingGear().length).toBe(0);
      expect(meta.gearLevels.get('BasicFighter.Weapon')).toBe(20);
      expect(meta.gearLevels.get('BasicHealer.Weapon'), `seed ${seed}`).toBe(19);
    }
  });

  it('a bought piece waiting on the panel is still sure after a save and reload', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), { ...liveRunManagerOptions(1.1), shop: true });
    rm.skipTraining();
    rm.startNewRun(3);
    const flow = rm.getFlow();
    expect(flow.debugEnterShop()).toBe(true);
    expect(rm.buyShopItem(rm.getShopStock().findIndex((i) => i.kind === 'weapon'))).toBe(true);
    const back = parseRunSave(serializeRunSave({ flow: flow.checkpoint(), units: [], gauge: 0 }));
    expect(back?.flow.pendingGear).toEqual([{ slot: GearSlot.Weapon, suggested: flow.getPendingGear()[0].suggested, sure: true }]);
    expect(flow.restore(back!.flow)).toBe(true);
    expect(flow.getPendingGear()[0].sure).toBe(true);
  });
});
