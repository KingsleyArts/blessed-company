import { describe, expect, it } from 'vitest';
import { characterClass } from './characters';
import { data, expectRecord } from './combatTestKit';
import { hexDistance } from './hexGrid';
import { kPlacement } from './placement';
import { kSocket } from './sigils';
import { kLiveRules } from './liveRules';
import { LiveSoakSession, makeLiveSoakParams, type LiveSoakRecord } from './liveSoak';

const floors = (rs: LiveSoakRecord[]): string => rs.map((r) => `F${r.results.floorReached}`).join(' ');

// Buffs and the shop are off in the game (director Dec 21); this test turns them on to see the whole live system work.
const withBuffs = { ...kLiveRules, features: { ...kLiveRules.features, buffs: true } };

describe('live soak (the game\'s own RunManager and options, director Dec 14)', () => {
  it('plays whole runs to the end, the same for the same seeds, and uses the live systems', () => {
    const a = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 8, shop: true, rules: withBuffs })).runAll();
    const b = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 8, shop: true, rules: withBuffs })).runAll();
    expect(floors(a)).toBe(floors(b));
    expect(a.every((r) => !r.stuck && !!r.results.outcome)).toBe(true);
    expect(a.reduce((n, r) => n + r.essencesTaken, 0)).toBeGreaterThan(0);
    expect(a.reduce((n, r) => n + r.buffsUsed, 0)).toBeGreaterThan(0);
    expect(a.reduce((n, r) => n + r.shopBuys, 0)).toBeGreaterThan(0);
    expect(a[a.length - 1].owned).toBeGreaterThan(5);   // recruitment between runs
    expectRecord('liveSoak.floors', floors(a));   // re-record (npm run rerecord) when balance or the bot changes on purpose
  });

  it('fights with the game\'s percentage Crushing Blow (the --legacy bot keeps the old flat one on purpose)', () => {
    const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1, shop: true }));
    s.rm.startNewRun(1);
    const cfg = s.rm.getSim()!.config();
    expect(cfg.swingAbilities).toContain('CrushingBlow');
    expect(cfg.percentBlows.get('CrushingBlow')).toBe(kPlacement.crushingBlowHealthShare);
  });

  it('keeps a shop sigil\'s price in gold when saving, and spends it when not', () => {
    const goldLeft = (save: boolean): { gold: number; price: number } => {
      const chance = kSocket.shopChance;
      kSocket.shopChance = 0;   // no sigil in stock: only the reserve decides
        try {
        const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1, saveForSigils: save, shop: true }));
        const rm = s.rm;
        rm.setParty(rm.autoParty());
        expect(rm.startRunWithFights(5)).toBe(true);
        const flow = rm.getFlow();   // a new run makes a new flow
        expect(flow.debugEnterShop()).toBe(true);
        flow.setSigilShop(() => true);
        flow.getRun().gold = 300;   // one gear buy would take it below next floor's 275 sigil
        rm.openShop();
        (s as unknown as { shop(): unknown }).shop();
      return { gold: flow.getRun().gold, price: flow.shopSigilPrice(flow.getRun().floorNumber + 1) };
      } finally { kSocket.shopChance = chance; }
    };
    const kept = goldLeft(true), spent = goldLeft(false);
    expect(kept.price).toBeGreaterThan(0);
    expect(kept.gold).toBeGreaterThanOrEqual(kept.price);
    expect(spent.gold).toBeLessThan(kept.gold);
  });

  it('places the Fighter nearer the enemies than the Healer, from the first fight', () => {
    const s = new LiveSoakSession(data, makeLiveSoakParams({ maxRuns: 1, shop: true }));
    const rm = s.rm;
    rm.setParty(rm.autoParty());
    rm.startNewRun(5);
    expect(rm.isPlacing()).toBe(true);   // the run's first fight
    (s as unknown as { place(): void }).place();
    const enemies = rm.placementEnemies();
    const near = (cls: string): number => {
      const h = rm.placementHeroes().find((x) => characterClass(x.name) === cls)!.hex;
      return Math.min(...enemies.map((e) => hexDistance(h, e)));
    };
    expect(near('BasicFighter')).toBeLessThan(near('BasicHealer'));
  });
});
